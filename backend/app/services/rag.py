"""Persist numeric vectors, never pickle or deserialize executable objects."""

from collections import Counter
import json
import os
from zlib import crc32
import re
import numpy as np
from .vector_store import VectorStore


def embed(texts):
    # Stateless lexical hashing for small Render instances. No model downloads.
    if os.getenv("DEVINTEL_RETRIEVAL") == "lexical":
        vectors = np.zeros((len(texts), 1024), dtype=np.float32)
        for row, text in enumerate(texts):
            for token in re.findall(r"\w{3,}", text.lower()):
                vectors[row, crc32(token.encode()) % 1024] += 1
        return np.log1p(vectors)

    from .embedding import get_embeddings

    return get_embeddings(texts)


def chunks(path, text):
    lines = text.splitlines()
    start = 0
    while start < len(lines):
        end = start
        size = 0
        while (
            end < len(lines) and end - start < 45 and size + len(lines[end]) + 1 <= 1400
        ):
            size += len(lines[end]) + 1
            end += 1
        if end == start:
            for offset in range(0, len(lines[start]), 1400):
                yield dict(
                    file=path,
                    line=start + 1,
                    end=start + 1,
                    content=lines[start][offset : offset + 1400],
                )
            start += 1
        else:
            content = "\n".join(lines[start:end])
            if content.strip():
                yield dict(file=path, line=start + 1, end=end, content=content)
            start = (
                end - 3
                if end - start >= 12 and end < len(lines) and len(lines[end]) < 600
                else end
            )


def build(files, partial):
    docs = []
    for path, text in files:
        for doc in chunks(path, text):
            if len(docs) == 1800:
                partial = True
                break
            docs.append(doc)
        if partial and len(docs) == 1800:
            break
    if not docs:
        raise ValueError()
    vectors = embed([d["file"] + "\n" + d["content"] for d in docs])
    return (
        json.dumps({"partial": partial, "docs": docs}),
        vectors.astype("<f4").tobytes(),
    )


def restore(payload):
    data = json.loads(payload[0])
    docs = data["docs"]
    vectors = np.frombuffer(payload[1], dtype="<f4").reshape(len(docs), -1).copy()
    store = VectorStore(vectors.shape[1])
    store.add(vectors, docs)
    store.partial = data["partial"]
    store.terms = [
        set(re.findall(r"\w+", d["file"].lower() + " " + d["content"].lower()))
        for d in docs
    ]
    return store


STOP = set(
    "the this are is for how when where from why what with does which and can you tell explain work please show".split()
)


def retrieve(query, store):
    terms = set(re.findall(r"\w{3,}", query.lower())) - STOP
    vector = embed([query])[0]
    scores = {id(doc): score for score, doc in store.search(vector, k=30)}
    candidates = []
    for doc, words in zip(store.documents, store.terms):
        semantic = scores.get(id(doc), 0)
        hits = terms & words
        if not hits and (
            os.getenv("DEVINTEL_RETRIEVAL") == "lexical" or semantic < 0.28
        ):
            continue
        exact = sum(1 for term in hits if "_" in term)
        definition = any(
            name in hits
            for name in re.findall(
                r"\b(?:def|class|function|const|func)\s+(\w+)", doc["content"].lower()
            )
        )
        score = (
            semantic + len(hits) / max(len(terms), 1) + min(1, exact) + int(definition)
        )
        candidates.append((score, doc))
    counts = Counter()
    result = []
    for _, doc in sorted(candidates, key=lambda item: -item[0]):
        if counts[doc["file"]] >= 2:
            continue
        result.append({"id": len(result) + 1, **doc})
        counts[doc["file"]] += 1
        if len(result) == 5:
            break
    return result
