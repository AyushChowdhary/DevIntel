from contextlib import closing
import asyncio, json, sqlite3, tempfile, unittest
from pathlib import Path
from uuid import uuid4
from unittest.mock import patch
import httpx
from app.main import create_app
from app.services.rag import chunks


class API(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "requests.db"
        self.headers = {
            "X-DevIntel-Session-ID": str(uuid4()),
            "X-Gemini-API-Key": "test-key-never-save",
        }
        self.data = {
            "mode": "Review",
            "q": "what is returned?",
            "sources": [{"file": "a.py", "line": 8, "content": "return 42"}],
        }
        self.reply = "The function returns 42 [1]."
        self.code = 200
        self.finish = "STOP"
        self.calls = 0

        async def fake(req):
            self.calls += 1
            self.assertEqual(
                req.headers["x-goog-api-key"], self.headers["X-Gemini-API-Key"]
            )
            return httpx.Response(
                self.code,
                json={
                    "candidates": [
                        {
                            "finishReason": self.finish,
                            "content": {"parts": [{"text": self.reply}]},
                        }
                    ]
                },
            )

        self.app = create_app(self.path, httpx.MockTransport(fake))
        await self.enterAsyncContext(self.app.router.lifespan_context(self.app))
        self.client = await self.enterAsyncContext(
            httpx.AsyncClient(
                transport=httpx.ASGITransport(app=self.app),
                base_url="http://test",
                headers=self.headers,
            )
        )

    async def post(self, **extra):
        return await self.client.post("/api/answer", json={**self.data, **extra})

    async def test_help_is_separate_from_code_answers(self):
        self.reply = "Open Studio and choose Learn."
        data = dict(provider="Gemini", guide="Studio includes Learn", context="Overview",
                    conversation="user: Where can I start learning?")
        result = await self.client.post("/api/assistant", json=data)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["answer"], self.reply)
        self.assertEqual((await self.client.get("/api/history")).json(), [])
        invalid = await self.client.post("/api/assistant", json=dict(data, provider="Other"))
        self.assertEqual(invalid.status_code, 422)
        invalid = await self.client.post("/api/assistant", json=data, headers={"X-Gemini-API-Key": ""})
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(self.calls, 1)

    async def test_shared_review_rooms(self):
        other = {"X-DevIntel-Session-ID": str(uuid4())}
        async def room(action, code="", headers=None, note=""):
            return await self.client.post("/api/rooms", headers=headers,
                                          json=dict(action=action, invite=code, note=note))
        code = (await room("create")).json()["invite"]
        self.assertEqual((await room("read", "x"*43)).status_code, 404)
        self.assertEqual((await room("post", code, other, "review this")).status_code, 200)
        self.assertEqual((await room("read", code)).json()["notes"], ["review this"])
        self.assertEqual((await room("post", code, other, "")).status_code, 400)
        self.assertEqual((await room("close", code, other)).status_code, 404)
        self.assertEqual((await room("close", code)).status_code, 200)
        self.assertEqual((await room("read", code)).status_code, 404)
        self.assertEqual(self.calls, 0)

    async def test_private_by_default(self):
        r = await self.post()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["cited"], [1])
        self.assertNotIn("content", r.json()["sources"][0])
        with closing(sqlite3.connect(self.path)) as db, db:
            self.assertEqual(
                db.execute("SELECT question,response,status FROM requests").fetchone(),
                (None, None, 200),
            )
            self.assertNotIn("test-key-never-save", "".join(db.iterdump()))

    async def test_saved_history_isolated_and_deleted(self):
        await self.post(save=True)
        r = await self.client.get("/api/history")
        self.assertEqual(r.json()[0]["question"], self.data["q"])
        other = {"X-DevIntel-Session-ID": str(uuid4())}
        self.assertEqual(
            (await self.client.get("/api/history", headers=other)).json(), []
        )
        self.assertEqual((await self.client.delete("/api/history")).status_code, 200)
        self.assertEqual((await self.client.get("/api/history")).json(), [])

    async def test_expiry(self):
        await self.post(save=True)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("UPDATE requests SET created=0")
        self.assertEqual((await self.client.get("/api/history")).json(), [])
        self.app.state.rt.db.init()
        with closing(sqlite3.connect(self.path)) as db, db:
            self.assertEqual(
                db.execute("SELECT count(*) FROM requests").fetchone()[0], 0
            )

    async def test_invalid_citation_and_truncation(self):
        self.reply = "Unsupported [9]"
        self.assertEqual((await self.post()).status_code, 502)
        self.reply = "partial"
        self.finish = "MAX_TOKENS"
        self.assertEqual((await self.post()).status_code, 502)

    async def test_code_subscripts_are_not_references(self):
        self.reply = "Use items[0] or `[9]` as shown [1]."
        self.assertEqual((await self.post()).json()["cited"], [1])

    async def test_reject_key_in_prompt(self):
        self.assertEqual(
            (await self.post(q="Here is test-key-never-save", save=True)).status_code,
            400,
        )
        self.assertEqual(self.calls, 0)

    async def test_missing_citation_warns(self):
        self.reply = "Not enough information"
        self.assertTrue((await self.post()).json()["warning"])

    async def test_validation(self):
        self.assertEqual((await self.post(q=" ")).status_code, 422)
        self.assertEqual((await self.post(sources=[])).status_code, 422)
        self.assertEqual((await self.post(q="x" * 80000)).status_code, 413)
        self.assertEqual(self.calls, 0)

    async def test_retry_policy(self):
        self.code = 503
        self.assertEqual((await self.post()).status_code, 502)
        self.assertEqual(self.calls, 2)
        self.code = 429
        self.assertEqual((await self.post()).headers["retry-after"], "30")
        self.assertEqual(self.calls, 3)

    async def test_limit_and_recovery(self):
        rt = self.app.state.rt
        rt.per_session = 1
        r = await asyncio.gather(self.post(), self.post())
        self.assertEqual(sorted(item.status_code for item in r), [200, 429])
        self.assertEqual(rt.total, 0)
        self.assertFalse(rt.active)
        self.assertEqual((await self.post()).status_code, 200)

    async def test_no_session_no_provider(self):
        self.assertEqual(
            (await self.client.post("/query", json={"q": "test"})).status_code, 409
        )
        self.assertEqual(self.calls, 0)

    async def test_empty_retrieval_does_not_call_model(self):
        with patch.object(
            self.app.state.rt.db, "lookup", return_value="repo"
        ), patch.object(self.app.state.rt, "store") as store, patch(
            "app.services.rag.retrieve", return_value=[]
        ):
            store.return_value.partial = False
            r = await self.client.post("/debug", json={"error": "unknown"})
            self.assertEqual(r.json()["sources"], [])
            self.assertEqual(self.calls, 0)

    def test_chunk_locations_and_limits(self):
        text = "\n".join(["x"] * 55 + ["a" * 5000])
        docs = list(chunks("a.py", text))
        self.assertEqual(docs[1]["line"], 43)
        self.assertEqual(docs[-1]["end"], 56)
        self.assertTrue(all(len(d["content"]) <= 1400 for d in docs))


class ModelRoutes(unittest.IsolatedAsyncioTestCase):
    async def test_provider_selection(self):
        from app.services import llm
        docs = [dict(id=1, file="main.py", line=1, content="code")]
        async def fake(req):
            self.assertNotIn(b"provider-key",req.content)
            if req.url.host == "api.openai.com":
                self.assertEqual(req.headers["Authorization"], "Bearer provider-key")
                self.assertFalse(json.loads(req.content)["store"])
                return httpx.Response(200,json={"output":[{"type":"message","content":[{"type":"output_text","text":"Evidence [1]"}]}]})
            self.assertEqual(req.url.host, "api.anthropic.com")
            self.assertEqual(req.headers["x-api-key"],"provider-key")
            return httpx.Response(200,json={"content":[{"type":"text","text":"Evidence [1]"}]})
        async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as client:
            for provider in ["Claude","OpenAI"]:
                result=await llm.generate(client,"provider-key","task",docs,provider)
                self.assertEqual(result["cited"],[1])
                self.assertNotIn("content",result["sources"][0])

    def test_provider_allowlist(self):
        from app.main import Selected
        base=dict(mode="Ask",q="hello",sources=[dict(file="f",line=1,content="source")])
        with self.assertRaises(ValueError):
            Selected(**base,provider="Custom")
        with self.assertRaises(ValueError):
            Selected(**base,model="https://example.com")


class ArchiveSizeTests(unittest.TestCase):
    def test_inclusive_file_limit_and_filtered_paths(self):
        from io import BytesIO
        from zipfile import ZipFile
        from app.services.github_loader import files_in
        archive = BytesIO()
        with ZipFile(archive, "w") as z:
            z.writestr("repo/src/a.py", b"x" * 128000)
            z.writestr("repo/src/b.cjs", "é" * 65536)
            z.writestr("repo/src/c.py", b"x" * 131073)
            z.writestr("repo/Dockerfile", "FROM scratch")
            z.writestr("repo/private_key.json", "{}")
            z.writestr("repo/backend/web/assets/script.js", "bundle")
        files, partial = files_in(archive)
        self.assertTrue(partial)
        self.assertEqual([p for p,_ in files], ["src/a.py", "src/b.cjs", "Dockerfile"])
        self.assertEqual(len(files[1][1].encode()), 131072)


if __name__ == "__main__":
    unittest.main()
