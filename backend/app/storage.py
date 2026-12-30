"""Single-host WAL storage. The event loop waits for each batch commit."""

import asyncio
import json
import sqlite3
import time
from contextlib import closing
from pathlib import Path

SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS review_rooms(
 id TEXT PRIMARY KEY, owner TEXT, expires INTEGER, notes TEXT
);
CREATE TABLE IF NOT EXISTS snapshots(
 id TEXT PRIMARY KEY, created INTEGER, docs TEXT, vectors BLOB
);
CREATE TABLE IF NOT EXISTS sessions(
 owner TEXT PRIMARY KEY, snapshot TEXT REFERENCES snapshots(id) ON DELETE CASCADE, created INTEGER
);
CREATE INDEX IF NOT EXISTS by_snapshot ON sessions(snapshot);
CREATE TABLE IF NOT EXISTS requests(
 id TEXT PRIMARY KEY, owner TEXT, created INTEGER, operation TEXT,
 status INTEGER, duration_ms INTEGER, question TEXT, response TEXT
);
CREATE INDEX IF NOT EXISTS by_owner ON requests(owner,created DESC);
CREATE INDEX IF NOT EXISTS saved ON requests(owner,created DESC) WHERE response IS NOT NULL;
CREATE INDEX IF NOT EXISTS by_date ON requests(created);
"""
DAY = 86400


class Database:
    def __init__(self, path):
        self.path = Path(path)
        self.queue = asyncio.Queue(maxsize=2048)

    def connect(self):
        db = sqlite3.connect(self.path, timeout=5)
        db.execute("PRAGMA foreign_keys=ON")
        return db

    def init(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self.connect()) as db, db:
            db.executescript(SCHEMA)
            self.cleanup(db)

    def cleanup(self, db):
        now = int(time.time())
        db.execute("DELETE FROM review_rooms WHERE expires <= ?", (now,))
        db.execute("DELETE FROM requests WHERE created < ?", (now - 7 * DAY,))
        db.execute("DELETE FROM sessions WHERE created < ?", (now - DAY,))
        db.execute(
            "DELETE FROM snapshots WHERE id NOT IN (SELECT snapshot FROM sessions) AND created < ?",
            (now - DAY,),
        )

    def room(self, identifier, owner, action, note):
        now = int(time.time())
        with closing(self.connect()) as db, db:
            if action != "read":
                db.execute("BEGIN IMMEDIATE")
            if action == "create":
                db.execute("DELETE FROM review_rooms WHERE expires <= ?", (now,))
                count, owned = db.execute(
                    "SELECT count(*),sum(owner=?) FROM review_rooms", (owner,)
                ).fetchone()
                if count >= 256 or (owned or 0) >= 5:
                    return None
                db.execute("INSERT INTO review_rooms VALUES(?,?,?,?)",
                           (identifier, owner, now + 3600, "[]"))
            row = db.execute("SELECT owner,expires,notes FROM review_rooms WHERE id=? AND expires>?",
                             (identifier, now)).fetchone()
            if not row:
                return None
            creator = row[0] == owner
            if action == "close":
                if not creator:
                    return None
                db.execute("DELETE FROM review_rooms WHERE id=?", (identifier,))
                return {"closed": True}
            notes = json.loads(row[2])
            if action == "post":
                if len(notes) >= 100:
                    return {"full": True}
                notes.append(note)
                db.execute("UPDATE review_rooms SET notes=? WHERE id=?", (json.dumps(notes), identifier))
            return {"creator": creator, "expires": row[1], "notes": notes}

    def attach(self, owner, snapshot, payload=None):
        now = time.time()
        with closing(self.connect()) as db, db:
            if payload:
                db.execute(
                    "INSERT OR IGNORE INTO snapshots VALUES(?,?,?,?)",
                    (snapshot, now, *payload),
                )
            db.execute("UPDATE snapshots SET created=? WHERE id=?", (now, snapshot))
            db.execute(
                "INSERT OR REPLACE INTO sessions VALUES(?,?,?)", (owner, snapshot, now)
            )
            db.execute(
                "DELETE FROM snapshots WHERE id IN (SELECT id FROM snapshots ORDER BY created DESC,rowid DESC LIMIT -1 OFFSET 64)"
            )

    def lookup(self, owner):
        with closing(self.connect()) as db:
            row = db.execute(
                "SELECT snapshot FROM sessions WHERE owner=? AND created>=?",
                (owner, time.time() - DAY),
            ).fetchone()
            return row[0] if row else None

    def exists(self, identifier):
        with closing(self.connect()) as db:
            return (
                db.execute(
                    "SELECT 1 FROM snapshots WHERE id=?", (identifier,)
                ).fetchone()
                is not None
            )

    def snapshot(self, identifier):
        with closing(self.connect()) as db:
            return db.execute(
                "SELECT docs,vectors FROM snapshots WHERE id=?", (identifier,)
            ).fetchone()

    def history(self, owner, before):
        with closing(self.connect()) as db:
            rows = db.execute(
                """SELECT rowid,created,question,response FROM requests
                WHERE owner=? AND rowid<? AND created>=? AND response IS NOT NULL
                ORDER BY rowid DESC LIMIT 25""",
                (owner, before, time.time() - 7 * DAY),
            )
            return [
                dict(cursor=i, created=t, question=q, **json.loads(r))
                for i, t, q, r in rows
            ]

    def forget(self, owner):
        with closing(self.connect()) as db, db:
            db.execute("DELETE FROM requests WHERE owner=?", (owner,))
            db.execute("DELETE FROM sessions WHERE owner=?", (owner,))

    def write(self, batch, cleanup):
        with closing(self.connect()) as db, db:
            db.executemany("INSERT INTO requests VALUES(?,?,?,?,?,?,?,?)", batch)
            if batch:
                # Rowids increase in insertion order, including across worker processes.
                db.execute(
                    "DELETE FROM requests WHERE rowid <= (SELECT MAX(rowid)-100000 FROM requests)"
                )
            if cleanup:
                self.cleanup(db)

    async def record(self, row):
        result = asyncio.get_running_loop().create_future()
        await self.queue.put((row, result))
        await result

    async def writer(self):
        deadline = time.monotonic() + 600
        while True:
            try:
                first = await asyncio.wait_for(
                    self.queue.get(), timeout=max(0.01, deadline - time.monotonic())
                )
            except TimeoutError:
                first = None
            batch = [first] if first else []
            if batch:
                await asyncio.sleep(0.003)
                while len(batch) < 128 and not self.queue.empty():
                    batch.append(self.queue.get_nowait())
            clean = time.monotonic() >= deadline
            if clean:
                deadline = time.monotonic() + 600
            error = None
            try:
                await asyncio.to_thread(self.write, [row for row, _ in batch], clean)
            except sqlite3.Error as exc:
                error = exc
            for _, future in batch:
                if not future.done():
                    if error:
                        future.set_exception(error)
                    else:
                        future.set_result(None)
                self.queue.task_done()
