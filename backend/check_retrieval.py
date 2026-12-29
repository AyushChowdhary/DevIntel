"""Use real local MiniLM and FAISS against this checkout; no Gemini calls."""

import sys, time
import asyncio, tempfile, zipfile, httpx
from io import BytesIO
from pathlib import Path
from uuid import uuid4
from app.main import create_app


async def test():
    archive = BytesIO()
    with zipfile.ZipFile(archive, "w") as z:
        for file in Path("app").rglob("*.py"):
            if "training" not in file.parts:
                z.write(file, "project/" + str(file))

    def mock(req):
        if req.url.host == "api.github.com":
            return httpx.Response(200, json={"sha": "a" * 40})
        assert req.url.host == "codeload.github.com"
        return httpx.Response(200, content=archive.getvalue())

    with tempfile.TemporaryDirectory() as tmp:
        headers = {"X-DevIntel-Session-ID": str(uuid4())}
        for cached in (False, True):
            app = create_app(Path(tmp) / "dev.db", httpx.MockTransport(mock))
            async with app.router.lifespan_context(app), httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://test",
                headers=headers,
            ) as c:
                if cached:
                    assert (
                        await c.post("/api/search", json={"q": "get_embeddings"})
                    ).status_code == 200
                r = await c.post(
                    "/ingest", json={"repo_url": "https://github.com/example/repo"}
                )
                print(r.status_code, r.text)
                assert r.json()["cached"] == cached
                cases = [
                    ("get_embedding_model", "embedding.py"),
                    ("normalize_repo_url", "github_loader.py"),
                    ("What happens when Gemini quota is exhausted?", "llm.py"),
                    ("Where is the SQLite database initialized?", "storage.py"),
                ]
                for q, path in cases:
                    hits = (await c.post("/api/search", json={"q": q})).json()[
                        "sources"
                    ]
                    print(q, [h["file"] for h in hits[:3]])
                    assert any(h["file"].endswith(path) for h in hits[:3])

                if cached and "--load" in sys.argv:
                    times = []

                    async def client(n):
                        for i in range(100):
                            q, path = cases[(n + i) % len(cases)]
                            start = time.perf_counter()
                            response = await c.post("/api/search", json={"q": q})
                            times.append(1000 * (time.perf_counter() - start))
                            assert response.status_code == 200, response.text
                            assert any(
                                d["file"].endswith(path)
                                for d in response.json()["sources"][:3]
                            )

                    start = time.perf_counter()
                    await asyncio.gather(*(client(i) for i in range(10)))
                    seconds = time.perf_counter() - start
                    print(
                        f"{len(times)} retrievals, {seconds:.2f}s, {len(times)/seconds:.1f}/s, p95 {sorted(times)[949]:.1f}ms"
                    )


if __name__ == "__main__":
    asyncio.run(test())
