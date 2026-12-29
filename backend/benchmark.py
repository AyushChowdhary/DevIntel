from contextlib import closing

"""Exercise the real ASGI, validation, generation, WAL and history path without API costs."""
import argparse, asyncio, httpx, json, sqlite3, tempfile, time
from pathlib import Path
from uuid import uuid4
from collections import Counter
from app.main import create_app


async def run(count, concurrency):
    inflight = peak = 0

    async def provider(req):
        nonlocal inflight, peak
        inflight += 1
        peak = max(inflight, peak)
        await asyncio.sleep(0.025)
        inflight -= 1
        content = json.loads(json.loads(req.content)["contents"][0]["parts"][0]["text"])
        task = content["task"].split(" — ")[1]
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"parts": [{"text": task + " [1]"}]}}]},
        )

    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "bench.db"
        app = create_app(path, httpx.MockTransport(provider))
        latencies = []
        statuses = Counter()
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:

            async def worker(n):
                headers = {
                    "X-DevIntel-Session-ID": str(uuid4()),
                    "X-Gemini-API-Key": "benchmark-only",
                }
                for i in range(n, count, concurrency):
                    start = time.perf_counter()
                    q = "Request " + str(i)
                    response = await client.post(
                        "/api/answer",
                        headers=headers,
                        json={
                            "mode": "Ask",
                            "q": q,
                            "save": True,
                            "sources": [
                                {
                                    "file": "api.py",
                                    "line": 1,
                                    "content": "def handler(): return True",
                                }
                            ],
                        },
                    )
                    latencies.append(1000 * (time.perf_counter() - start))
                    statuses[response.status_code] += 1
                    if response.status_code == 200:
                        assert response.json()["answer"] == q + " [1]"

            started = time.perf_counter()
            await asyncio.gather(*(worker(i) for i in range(concurrency)))
            elapsed = time.perf_counter() - started
        latencies.sort()
        with closing(sqlite3.connect(path)) as db, db:
            stored = db.execute(
                "SELECT count(distinct question) FROM requests WHERE response IS NOT NULL"
            ).fetchone()[0]
        print(
            json.dumps(
                dict(
                    requests=count,
                    clients=concurrency,
                    provider_peak=peak,
                    seconds=round(elapsed, 2),
                    successful_per_second=round(statuses[200] / elapsed, 1),
                    statuses=statuses,
                    stored=stored,
                    latency_ms={
                        p: round(latencies[int(p / 100 * (count - 1))], 1)
                        for p in [50, 95, 99]
                    },
                )
            )
        )
        assert stored == statuses[200]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--requests", type=int, default=5000)
    parser.add_argument("--clients", type=int, default=100)
    args = parser.parse_args()
    asyncio.run(run(args.requests, args.clients))
