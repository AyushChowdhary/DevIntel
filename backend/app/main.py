"""DevIntel API. Each worker has independent admission limits and a shared WAL database."""

import asyncio
from collections import Counter, OrderedDict
from contextlib import asynccontextmanager, suppress
from hashlib import sha256
import os
from json import dumps as json_dumps
import sqlite3
from time import time, monotonic
from pathlib import Path
from uuid import UUID, uuid4
from zipfile import BadZipFile

import httpx
from fastapi import FastAPI, HTTPException, Header, Depends, Query
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field, ConfigDict

from app.services import github_loader as git, rag, llm
from app.storage import Database


def limit(name, default):
    return max(1, int(os.getenv("DEVINTEL_" + name, str(default))))


class Runtime:
    def __init__(self, path, client):
        self.db = Database(path)
        self.client = client
        self.stores = OrderedDict()
        self.ingests = asyncio.Semaphore(limit("INGEST", 1))
        self.models = asyncio.Semaphore(limit("MODEL", 2))
        self.provider = asyncio.Semaphore(limit("PROVIDER", 32))
        self.pending = limit("PENDING", 1024)
        self.per_session = limit("PER_SESSION", 16)
        self.active = Counter()
        self.total = 0
        self.slot_timeout = limit("WAIT_SECONDS", 10)
        self.locks = [asyncio.Lock() for _ in range(32)]

    async def store(self, identifier):
        async with self.locks[hash(identifier) % len(self.locks)]:
            store = self.stores.get(identifier)
            if store is None:
                payload = await asyncio.to_thread(self.db.snapshot, identifier)
                if payload is None:
                    return None
                store = await asyncio.to_thread(rag.restore, payload)
                self.stores[identifier] = store
                while len(self.stores) > 4:
                    self.stores.popitem(last=False)
            self.stores.move_to_end(identifier)
            return store

    @asynccontextmanager
    async def slot(self, resource):
        try:
            await asyncio.wait_for(resource.acquire(), self.slot_timeout)
        except TimeoutError:
            raise HTTPException(
                503, "Service busy. Retry shortly.", headers={"Retry-After": "3"}
            )
        try:
            yield
        finally:
            resource.release()


class Form(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Ingest(Form):
    repo_url: str = Field(min_length=10, max_length=500)


class Question(Form):
    q: str = Field(min_length=1, max_length=2000)
    save: bool = False


class Debug(Form):
    error: str = Field(min_length=1, max_length=2000)
    code: str = Field(default="", max_length=3000)
    save: bool = False


class Excerpt(BaseModel):
    file: str = Field(min_length=1, max_length=512)
    line: int = Field(ge=1, le=10000000)
    content: str = Field(min_length=1, max_length=1500)


class ReviewRoom(Form):
    action: str = Field(pattern="^(create|read|post|close)$")
    invite: str = Field(default="", max_length=64)
    note: str = Field(default="", max_length=800)


class Assistant(Form):
    provider: str = Field(pattern="^(Gemini|OpenAI|Claude)$")
    model: str = Field(default="", max_length=100, pattern=r"^[a-zA-Z0-9_.-]*$")
    guide: str = Field(min_length=1, max_length=20000)
    context: str = Field(max_length=800)
    conversation: str = Field(min_length=1, max_length=12000)


class Selected(Question):
    provider: str = Field(default="Gemini", pattern="^(Gemini|OpenAI|Claude)$")
    model: str = Field(default="", max_length=100, pattern=r"^[a-zA-Z0-9_.-]*$")
    mode: str = Field(pattern="^(Ask|Debug|Review)$")
    sources: list[Excerpt] = Field(min_length=1, max_length=5)


async def session(value: str = Header(alias="X-DevIntel-Session-ID")):
    try:
        uid = UUID(value)
        if uid.version != 4:
            raise ValueError()
    except ValueError:
        raise HTTPException(400, "Use a random UUIDv4 session ID.") from None
    return sha256(uid.bytes).hexdigest()


async def key(value: str = Header(alias="X-Gemini-API-Key")):
    if not 10 <= len(value) <= 256 or not all(32 < ord(c) < 127 for c in value):
        raise HTTPException(400, "Check your model API key.")
    return value


class BodyLimit:
    """Reject oversized bodies before JSON parsing, including chunked uploads."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)
        size = 0

        async def bounded():
            nonlocal size
            event = await receive()
            size += len(event.get("body", b""))
            if size > 65536:
                raise HTTPException(413, "Request exceeds 64 KiB.")
            return event

        await self.app(scope, bounded, send)


def create_app(path=None, transport=None, static=None):
    @asynccontextmanager
    async def lifespan(app):
        async with httpx.AsyncClient(
            transport=transport,
            timeout=httpx.Timeout(40, connect=5),
            limits=httpx.Limits(max_connections=80, max_keepalive_connections=40),
            trust_env=False,
        ) as client:
            rt = Runtime(
                path or os.getenv("DEVINTEL_DB", ".cache/devintel.sqlite3"), client
            )
            app.state.rt = rt
            await asyncio.to_thread(rt.db.init)
            worker = asyncio.create_task(rt.db.writer())
            try:
                yield
            finally:
                await rt.db.queue.join()
                worker.cancel()
                with suppress(asyncio.CancelledError):
                    await worker

    app = FastAPI(title="DevIntel", lifespan=lifespan)
    app.add_middleware(BodyLimit)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=os.getenv(
            "DEVINTEL_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(","),
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type", "X-DevIntel-Session-ID", "X-Gemini-API-Key"],
    )

    @app.exception_handler(sqlite3.Error)
    async def storage_error(request, exc):
        return JSONResponse(
            status_code=503, content={"detail": "Storage unavailable. Retry later."}
        )

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return JSONResponse(
            status_code=422,
            content={"detail": "Invalid input. Check required fields and lengths."},
        )

    async def admission(owner=Depends(session)):
        rt = app.state.rt
        if rt.total >= rt.pending or rt.active[owner] >= rt.per_session:
            raise HTTPException(
                429, "Too many outstanding requests.", headers={"Retry-After": "2"}
            )
        rt.total += 1
        rt.active[owner] += 1
        try:
            yield owner
        finally:
            rt.total -= 1
            rt.active[owner] -= 1
            if not rt.active[owner]:
                del rt.active[owner]

    @app.get("/health")
    @app.get("/api/health")
    async def health():
        rt = app.state.rt
        await asyncio.to_thread(rt.db.lookup, "health")
        return {
            "status": "ok",
            "revision": os.getenv("RENDER_GIT_COMMIT", "local")[:12],
            "retrieval": os.getenv("DEVINTEL_RETRIEVAL", "minilm"),
            "active": rt.total,
            "pending_writes": rt.db.queue.qsize(),
        }

    @app.post("/ingest")
    @app.post("/api/ingest")
    async def ingest(data: Ingest, owner=Depends(admission)):
        rt = app.state.rt
        try:
            url = git.normalize_repo_url(data.repo_url)
            async with rt.slot(rt.ingests):
                async with asyncio.timeout(60):
                    sha = await git.revision(rt.client, url)
                    identifier = url + "@" + sha
                    # Check durable state before reuse: another worker may have evicted the snapshot.
                    cached = await asyncio.to_thread(rt.db.exists, identifier)
                    store = await rt.store(identifier) if cached else None
                    cached = store is not None
                    archive = (
                        None if cached else await git.download(rt.client, url, sha)
                    )
                if not cached:
                    files, partial = await asyncio.to_thread(git.files_in, archive)
                    async with rt.slot(rt.models):
                        payload = await asyncio.to_thread(rag.build, files, partial)
                    await asyncio.to_thread(rt.db.attach, owner, identifier, payload)
                    store = await rt.store(identifier)
                else:
                    await asyncio.to_thread(rt.db.attach, owner, identifier)
                return {
                    "repository": url,
                    "revision": sha,
                    "cached": cached,
                    "partial": store.partial,
                    "files": len({d["file"] for d in store.documents}),
                    "chunks": len(store.documents),
                }
        except (ValueError, KeyError, BadZipFile):
            raise HTTPException(
                422,
                "Use a public GitHub repository with supported source and a ZIP under 24 MiB.",
            ) from None
        except (TimeoutError, httpx.HTTPError):
            raise HTTPException(
                502, "GitHub unavailable. Check URL or retry later."
            ) from None

    async def evidence(rt, owner, q):
        identifier = await asyncio.to_thread(rt.db.lookup, owner)
        store = await rt.store(identifier) if identifier else None
        if store is None:
            raise HTTPException(
                409, "Index missing or expired. Import the repository again."
            )
        async with rt.slot(rt.models):
            docs = await asyncio.to_thread(rag.retrieve, q, store)
        return docs, identifier, store.partial

    @app.post("/api/search")
    async def search(data: Question, owner=Depends(admission)):
        docs, revision, partial = await evidence(app.state.rt, owner, data.q)
        return {"sources": docs, "snapshot": revision, "partial": partial}

    async def run(owner, api_key, operation, question, save, sources=None, provider="Gemini", model=""):
        rt = app.state.rt
        started = monotonic()
        rid = uuid4().hex
        status = 500
        result = None
        try:
            snapshot = None
            partial = False
            if sources is None:
                sources, snapshot, partial = await evidence(rt, owner, question)
            if sources:
                async with rt.slot(rt.provider):
                    result = await llm.generate(
                        rt.client, api_key, operation + " — " + question, sources, provider, model
                    )
            else:
                result = {
                    "answer": "No relevant indexed evidence. Try a filename or exact symbol.",
                    "sources": [],
                    "cited": [],
                    "warning": "Insufficient context",
                }
            result.update(snapshot=snapshot, partial=partial, request_id=rid)
            if operation == "Debug":
                result["result"] = result["answer"]
            status = 200
            return result
        except HTTPException as exc:
            status = exc.status_code
            raise
        finally:
            persist = save and status == 200
            await rt.db.record(
                (
                    rid,
                    owner,
                    int(time()),
                    operation,
                    status,
                    int(1000 * (monotonic() - started)),
                    question if persist else None,
                    json_dumps(result) if persist else None,
                )
            )

    @app.post("/query")
    @app.post("/api/query")
    async def query(data: Question, owner=Depends(admission), api_key=Depends(key)):
        return await run(owner, api_key, "Ask", data.q, data.save)

    @app.post("/debug")
    @app.post("/api/debug")
    async def debug(data: Debug, owner=Depends(admission), api_key=Depends(key)):
        return await run(
            owner, api_key, "Debug", data.error + "\n" + data.code, data.save
        )

    @app.post("/api/rooms")
    async def review_room(data: ReviewRoom, owner=Depends(admission)):
        from secrets import token_urlsafe
        invite = token_urlsafe(32) if data.action == "create" else data.invite
        if len(invite) != 43 or (data.action == "post" and not data.note):
            raise HTTPException(400, "Check your invite or note.")
        room = await asyncio.to_thread(app.state.rt.db.room,
                                      sha256(invite.encode()).hexdigest(),
                                      owner, data.action, data.note)
        if room is None:
            if data.action == "create":
                raise HTTPException(429, "Room limit reached. Close an existing room or retry later.")
            raise HTTPException(404, "Room unavailable, expired or permission denied.")
        if room.get("full"):
            raise HTTPException(409, "Room full. Start another review room.")
        if data.action == "create":
            room["invite"] = invite
        return JSONResponse(room, headers={"Cache-Control": "no-store"})

    @app.post("/api/assistant")
    async def assistant(data: Assistant, owner=Depends(admission), api_key=Depends(key)):
        prompt = json_dumps({"product_guide":data.guide,"current_screen":data.context,
                             "conversation":data.conversation},ensure_ascii=False)
        rt = app.state.rt
        async with rt.slot(rt.provider):
            return await llm.generate(rt.client, api_key, prompt, [], data.provider,
                                      data.model, support=True)

    @app.post("/api/answer")
    async def selected(data: Selected, owner=Depends(admission), api_key=Depends(key)):
        docs = [dict(id=i, **d.model_dump()) for i, d in enumerate(data.sources, 1)]
        return await run(owner, api_key, data.mode, data.q, data.save, docs, data.provider, data.model)

    @app.get("/api/history")
    async def history(
        owner=Depends(admission), before: int = Query(2**63 - 1, gt=0, le=2**63 - 1)
    ):
        return await asyncio.to_thread(app.state.rt.db.history, owner, before)

    @app.delete("/api/history")
    async def forget(owner=Depends(admission)):
        if app.state.rt.active[owner] > 1:
            raise HTTPException(409, "Wait for active requests to finish.")
        await asyncio.to_thread(app.state.rt.db.forget, owner)
        return {"deleted": True}

    static = static or os.getenv("DEVINTEL_UI")
    if static:
        class WorkspaceFiles(StaticFiles):
            async def get_response(self, path, scope):
                response = await super().get_response(path, scope)
                # Vite fingerprints asset names. Always revalidate the entry point.
                response.headers["Cache-Control"] = (
                    "public, max-age=31536000, immutable"
                    if path.startswith("assets/") else "no-cache"
                )
                return response

        ui = GZipMiddleware(WorkspaceFiles(directory=static, html=True), minimum_size=1024, compresslevel=5)
        app.mount("/", ui, name="workspace")
    else:

        @app.get("/")
        async def home():
            return {"message": "DevIntel API is running."}

    return app


if os.getenv("RENDER") == "true":
    os.environ.setdefault("DEVINTEL_RETRIEVAL", "lexical")
    os.environ.setdefault(
        "DEVINTEL_UI", str(Path(__file__).resolve().parents[1] / "web")
    )
    os.environ.setdefault("DEVINTEL_PENDING", "128")
    os.environ.setdefault("DEVINTEL_PROVIDER", "8")
    os.environ.setdefault("DEVINTEL_ALLOWED_ORIGINS", "")
app = create_app()
