# DevIntel

[Open DevIntel](https://devintel1.onrender.com/) · [Code review guide](https://devintel1.onrender.com/guide.html)

Use the start screen or **Add repository** to read a GitHub URL or a local folder. Press Cmd/Ctrl + K to focus search. Try a symbol name or an architecture question. Quick answer explains recognizable code patterns locally and links to the matching excerpts. It can miss context. Open matches to inspect source lines. For deeper answers, review the excerpts and choose Explain with your provider. With a configured model and server saving off, Ask directly sends up to five top matches along with your question. Ask, Debug and Review set the task for your selected model. Export session notes as Markdown from History before changing repositories or reloading.

## Studio

Press Ctrl or Cmd + Shift + K for Commands, or select a group in Studio.

| Group | How to use it |
| --- | --- |
| Plan | Enter a change in Autopilot, inspect matches and rehearse edits per file. Check the suggested tests and export a rollback checklist. Memory records file decisions. Save a snapshot manually to preserve progress. |
| Explore | Rotate Universe, follow one static import path in Replay, and compare architecture in Timeline against a saved revision or one of ten recent commits. Literal HTTP path matches are hints. No application code is executed. |
| Review | Health estimates triage effort and can check a GitHub revision every five minutes while open. Pull requests scans the first 100 changed files by PR number. Deploy uses user-provided rates. Verify checks citation references and inline names. Debate compares two independent model responses on identical inputs. |
| Learn | Try a reading path, explanation level, challenge, interview, podcast or voice question. Dictation depends on browser support and may use an external speech service. Playback needs an installed local English voice. Text alternatives are available. |

For a private GitHub import, use a repository-specific fine-grained token with Contents read access. PR review needs Pull requests read permission as well. The browser reads GitHub blobs directly. Reconnect after restoring a snapshot. Index only repositories you are allowed to analyze and review any source before sending it to a model.

Plan → Memory offers offline JSON note exchange and optional server-backed rooms. Anyone holding the invite can read and post up to 100 notes in the room. Each room expires after one hour and can be closed earlier by its creator. Notes are stored in SQLite and may disappear after deployment. Expired rooms are removed during cleanup or new room creation. Never include credentials or confidential material.

[Download the VS Code companion](https://devintel1.onrender.com/devintel.vsix) or build it with `python3 vscode/build.py`. Install from VSIX and run DevIntel: Open GitHub Project or DevIntel: Find Selected Symbol Locally.


After indexing, follow imports in **Map**, pick a role in **Learn**, locate stack frames in **Debug**, generate Markdown in **Docs** or practice explaining a file in **Interview**. **Risk** prioritizes review using callers and test signals. Its estimate cannot predict failures with certainty.

Use **Workspaces** to save an IndexedDB snapshot including source, recent searches, answers and progress on this browser. Save again after changes. Delete sensitive snapshots on shared devices. **Connect** searches an open project alongside a saved one and highlights possible API links. **Handoff** exports notes and checked findings. Save the checked evidence before switching revisions, then recheck its surrounding lines against the newer index. Review moved, missing or ambiguous matches manually.

## DevIntel Help

Open the robot button in the lower right. Quick help matches questions to a built-in product guide without a network request. Choose the AI tab for free-form help using your configured provider. It receives the current screen, workspace counts, product guide, your question and up to three preceding AI exchanges with that provider. DevIntel does not automatically attach repository contents or local help messages. Do not paste private material into chat.

Minimize to keep the conversation while navigating. Clear cancels pending requests and removes the tab's help thread. Refreshing also clears it. Help chat is separate from exported search notes.

## Investigate a change

1. In **Add repository**, choose a branch or commit and optionally a subfolder such as backend/app. A blank branch uses HEAD. The commit link identifies the snapshot. Refreshing reimports that scope and clears session history.
2. In **Impact**, select a file to inspect direct imports and potential downstream callers. Select an imported module to see direct and indirect callers. Select a caller to jump to its import line.
3. Search a symbol, then check up to five excerpts for your model. Pinned GitHub links open the matching line on the indexed commit. Export notes before switching repositories.

Impact uses static import patterns and a breadth-first traversal with cycle detection. It covers common Python and relative JS/TS imports. Dynamic references, aliases, multiline imports and omitted files can produce missing or incorrect matches. Verify changes with the project's tests.

## What runs where

The hosted React app performs keyword and identifier ranking inside your browser. GitHub imports resolve the default branch to a commit, read its recursive tree, then fetch up to 400 eligible files with six concurrent readers. The inclusive limit is 131,072 bytes (128 KiB) per file and 16 MiB total. Enable Large project for up to 3,000 files of up to 512 KiB each and 48 MiB combined. Use Open files to select individual local files. GitHub tree and blob links work for simple branches. For branches containing slashes use the repository root URL with a separate revision and path. Oversized files are excluded. GitHub rate limits and CORS can also affect imports. Use a local source folder for a smaller scope.

Search does not require credentials. On Render, Gemini, OpenAI and Claude requests pass through DevIntel with your provider key. Review the question, paths and up to five selected excerpts before sending. Keys stay in tab memory until disconnected or reloaded. Ollama connects directly from the browser to 127.0.0.1:11434 and requires an installed model and permission for the site origin. Filename filtering cannot detect all secrets. Exported notes can contain code.

## Run the standalone UI locally

Use Node 22.14 or newer in the Node 22 series.

```sh
cd frontend
npm ci
node --test workspace.test.js studio.test.js
npm run build
npm run dev
```

Open http://localhost:5173. To serve a production build, publish the frontend/dist directory on an HTTPS static host. Alternatively, from the repository root run:

```sh
docker build -t devintel-ui frontend
docker run --rm -p 127.0.0.1:8080:8080 devintel-ui
```

GitHub Actions runs tests and builds the UI on pushes and pull requests. Deployments are separate. Changes to GitHub do not automatically update the hosted app.

## Render deployment

The existing free Python services run the checked-in release under backend/web from either the root or backend directory. Run sh build-web.sh after frontend changes before committing. Render uses lexical FAISS vectors with identifier matching to fit the smaller instances. The full Docker build uses MiniLM. Render local SQLite data can disappear on restart or redeployment. Export important notes locally. The public endpoints have per-worker concurrency limits but no user accounts. Use only public code and never paste credentials in questions.

## Run the full stack

From the root, run `docker compose up --build` and open http://127.0.0.1:8000. The root Dockerfile builds the API-enabled frontend, runs both test suites and serves React from FastAPI. The named volume holds the SQLite database. The frontend-only Dockerfile and static deployment retain direct browser-to-Gemini requests.

For a native build use Node 22 and Python 3.13. From the repository root:

```sh
cd frontend
npm ci
VITE_DEVINTEL_API=true npm run build
cd ../backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-full.txt
DEVINTEL_UI=../frontend/dist sh start.sh
```

The full-stack UI keeps file search local and sends only the selected snippets, question and key through the same-origin answer API when generation is requested. Hosted Help AI uses /api/assistant. Ollama stays on loopback. The server indexes public repositories only when a client calls the semantic ingest API. A tab-scoped random session ID survives reload in sessionStorage. Treat it as a bearer credential. It is not a user account. Use the checkbox above the answer to opt into storing future questions and answers for the current project. **History → Load saved answers** retrieves saved items for that tab across projects. Delete saved history before closing the tab to remove saved answers and the session's server index association.

## API and storage

See http://127.0.0.1:8000/docs. Use a fresh UUIDv4 in X-DevIntel-Session-ID for each independent session. Supply X-Gemini-API-Key only for generation. Do not put secrets in URLs, questions or code excerpts.

| Endpoint | Behavior |
| --- | --- |
| GET /api/health | Checks the database and reports current worker activity and pending writes |
| POST /api/ingest | Send repo_url. Resolves public GitHub HEAD and builds or restores a commit-specific index |
| POST /api/rooms | Create, read, post to or close a short-lived shared review room |
| POST /api/assistant | Answer product questions from guide, screen context and conversation without saving to history |
| POST /api/search | Send q. Returns ranked excerpts and line ranges without Gemini |
| POST /api/query | Send q and optional save. Retrieves from the current index and calls Gemini |
| POST /api/debug | Send error, optional code and save. Returns answer and legacy result |
| POST /api/answer | Send mode, q, one to five sources with file, line and content, and optional save. No server index needed |
| GET /api/history | Returns up to 25 saved answers. Supply before with the last cursor for older rows |
| DELETE /api/history | Removes this session's request rows and detaches its index |

The original /ingest, /query and /debug routes remain available. The old heuristic score was removed. Check sources, cited, warning and partial instead. A valid citation ID confirms only that an excerpt exists. It cannot prove a generated statement is correct. On insufficient retrieval the server skips Gemini. Invalid citation IDs, empty generations and truncated replies are rejected.

The first semantic import downloads MiniLM. Imports read a public ZIP in memory without extracting or executing files. Limits are 24 MiB compressed, 30,000 archive entries, 400 source files, 128 KiB per file, 2 MB combined and 1,800 chunks. Check partial before relying on coverage. Up to 64 public snapshots with source and vectors remain on disk. Older indexes can be evicted. The worker caches four FAISS indexes. Session associations expire after 24 hours.

Generation records include a request ID, hashed session ID, operation, status, timestamp and processing duration. No key header is stored. Question and response content is off by default. Opted-in answers can contain code. Records expire after seven days or earlier when the rolling 100,000 request window fills. Cleanup runs on startup and roughly every ten minutes while running. SQLite storage is plaintext. Protect its directory, WAL files and backups.

## Operating limits

Use a single host with a persistent local disk. The Compose port binds to localhost. Before public exposure add TLS, account authentication, per-account rate limits, restricted access to documentation and health endpoints, and an ingress request limit. Session quotas alone do not prevent someone rotating IDs. Disable logging of headers and request bodies. Back up using SQLite's online backup API. Multiple replicas on separate hosts require shared transactional storage and a shared work queue.

| Variable | Default per worker |
| --- | --- |
| DEVINTEL_PENDING | 1024 active and waiting API requests |
| DEVINTEL_PER_SESSION | 16 concurrent requests |
| DEVINTEL_PROVIDER | 32 simultaneous provider calls |
| DEVINTEL_MODEL | 2 embedding operations |
| DEVINTEL_INGEST | 1 index build |
| DEVINTEL_WAIT_SECONDS | 10 seconds waiting per resource |
| WEB_CONCURRENCY | 1 process |
| DEVINTEL_DB | .cache/devintel.sqlite3, or /data/devintel.sqlite3 in Compose |
| GEMINI_MODEL | gemini-flash-latest |

POST bodies are capped at 64 KiB. Overload returns 429 or 503 with Retry-After. Provider calls have a 45-second total deadline and one retry for 502/503/504. Model capacity, memory and provider limits multiply across workers. Raising the waiting limit cannot increase the provider's quota. In-flight requests are not durable jobs. A successful response waits for the database commit.

## Reproduce the checks

From backend with the Python environment active:

```sh
python -m unittest -q test_api
python benchmark.py
python benchmark.py --requests 1000 --clients 1000
python benchmark.py --requests 2000 --clients 2000
DEVINTEL_PENDING=2048 python benchmark.py --requests 2000 --clients 2000
OMP_NUM_THREADS=1 TOKENIZERS_PARALLELISM=false python check_retrieval.py --load
```

The benchmark uses in-process ASGI with distinct simulated sessions, one short excerpt per request, a 25 ms fake Gemini service, and real SQLite commits with save enabled. It checks unique saved questions and response isolation. No sockets, TLS, external quota or live model generation are measured.

| Requests / clients | Admission limit | Saved | 429 responses | p95 across all responses |
| --- | ---: | ---: | ---: | ---: |
| 5,000 / 100 | 1,024 | 5,000 | 0 | 100.4 ms |
| 1,000 / 1,000 | 1,024 | 1,000 | 0 | 812 ms |
| 2,000 / 2,000 | 1,024 | 1,024 | 976 | 957 ms |
| 2,000 / 2,000 | 2,048 | 2,000 | 0 | 1,632.5 ms |

The separate retrieval test uses the real local model and FAISS on the API's own source. It simulates GitHub with a local archive, restarts the app, verifies cache restoration and checks the expected file among the top three hits for four questions. The optional load run repeats those questions with ten concurrent clients. The local run completed 1,000 retrievals in 4.34 seconds with a p95 of 46.9 ms on nine files and 30 chunks. These small synthetic workloads do not establish production capacity or general answer accuracy.

Do not commit .env files. Revoke any credentials previously committed to Git history.

## Reviewing a change

Index the target revision, open Changes and supply the earlier branch, tag or commit. For a local comparison choose the older folder with the same directory layout. The tab compares indexed text by path, including whitespace. It combines caller estimates from both snapshots and shows the first differing line. Before and After open the two sources. Renames and files crossing the eligibility limits can appear as additions or removals. Export the Markdown checklist before replacing the comparison or reloading. It includes paths and review status, without source text.

In Files, narrow the path and open Find text. Searches are literal, with optional case and whole identifier matching (ASCII letters, digits, underscores and dollar signs). Refine the query for more than 500 matching lines.
