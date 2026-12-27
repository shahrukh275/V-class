# Repository audit — V-Class, December 2026

> **Historical audit note:** findings below describe the commit named in each section. Later changes add
> optional browser speech recognition/output and persisted launcher share definitions; these still do not
> provide bundled offline models, 3D/avatar identity, or remote audio/video.

> **Counts in this file are from the commit it audited and are kept as a record, not as current status.**
> The suites have grown since: as of `main` after ADR-037 the numbers are web 436 in 27 files, launcher 82,
> Rust 31, Python 29. `PROJECT_STATUS.md` is the current summary.

| Field | Value |
|---|---|
| Scope | The whole repository at commit `ff69c7c` (before this session’s changes) |
| Method | Read every source file named below, ran every suite, and drove the built app in Chromium |
| Rule | A row says “verified” only when a test or a browser run produced the evidence written next to it |

Toolchain in this container: `node 24.22.3`, `cargo 1.101.0`, `python 3.13.15`, no `go`, no `pkg-config`/WebKitGTK.

---

## 1. Area by area

| Area | Current state (verified) | Problems found | Action taken / recommended | Priority |
|---|---|---|---|---|
| Frontend | `apps/web` — React 18 + TS + Vite; teacher view `views/TeacherView.tsx`, student view `views/StudentView.tsx`, SVG board `components/Stage.tsx`, KaTeX maths rendering. 281 tests green before this session. | Two views were not fully separated in code: both mount the same `Classroom` and render the same `Stage`; only the panel set differs. No command editor existed. | **Taken:** added `components/CommandsPanel.tsx` (teacher only) and wired the command book into `TeacherView`. **Recommended:** split `StudentView` onto a read-only renderer component that never receives a mutable `Classroom` (P2). | P1 |
| Backend | No remote backend (by design, ADR-001). The “backend” today is `apps/desktop` (Node launcher: static server, SSE relay `relay.mjs`, store API `store-api.mjs`, AI proxy `ai-proxy.mjs`). | Teacher authority on the persisted class was implemented but **untested**. | **Taken:** `apps/desktop/tests/store-api.test.mjs` — 6 cases: LAN student refused, cross-origin refused, wrong token refused, teacher token accepted, loopback accepted, reads open. | P0 |
| Database | `crates/vclass-core` — Rust + SQLite (`sessions`, `session_events`, `audit`), JSON-RPC over stdio, 17 cargo tests. PostgreSQL schema in `infrastructure/database/schema/0001_init.sql` unused at runtime. | Custom commands had no store at all. Local SQLite and remote PostgreSQL ownership rules are documented but the remote side is unbuilt. | **Taken:** `command-store.ts` (versioned book, append-only history, packs; 12 tests) and, in milestone 14, the book **moved into `vclass-core`** (schema 2: `commands` + `command_history`, four wire ops, merge by version; 10 Rust + 10 web + 8 launcher tests) so it survives a browser reset. **Recommended:** replicate deletions with tombstones (P3); the remote PostgreSQL side stays unbuilt. | P1 |
| AI | `services/ai` (Python + SymPy, 29 pytest cases), reached through `/api/ai` on the teacher’s machine only. TS engine remains the offline default. | No LLM or bundled ASR. Browser/OS `speechSynthesis` is now an optional, host-dependent output path; no offline voice model ships. | **Recommended:** keep the allow-list discipline when an LLM arrives; the command registry is the model for “propose, never execute”. | P2 |
| Speech | `engine/intent.ts` — 41 spec sentences covered by tests, Bengali/English/mixed normalisation (`normaliseUtterance`), context-aware classification, destructive-action confirmation. Browser Speech API only. | **No way for a teacher to add their own phrasing** — the biggest product gap in the brief (Part 10, mandatory). Partial utterances (“আজকের লক্ষ্যটা” without “বলো”) do not match a command; only whole-alias or containment matches do. | **Taken:** the command registry + editor + tests (48 new tests). **Recommended:** a per-teacher ASR benchmark before partial matching is loosened (P2). | P0 |
| Security | Teacher publish token for `/api/sessions` writes, loopback + same-origin rule, AI proxy refuses non-loopback peers (`tests/ai-proxy.test.mjs`, 5 cases), student view has no mutation path. Share **sessions** the launcher owns and can revoke (`share-api.mjs`; 11 launcher + 11 web cases; browser run in `mvp-verification.md`). | *(milestone 16, fixed)* **The classroom stream was unauthenticated**: `GET /api/classroom/<room>/stream` answered `200 text/event-stream` to anyone who could reach the launcher, and the room name sat in the student's address bar. Share links were browser-checked payloads, so "Stop sharing" could not recall a copy. No accounts: teacher authority is still a token and a network boundary, not a person. | **Taken:** the stream now needs a share **ticket** (HMAC, per-room `HttpOnly` cookie, re-checked every heartbeat) and fails closed; `DELETE /api/share/:id` ends open viewers; the share id and the room are independent randoms so the capability never appears in the query. **Recommended:** accounts + per-student identity so a link can be revoked across launcher restarts (P1). | P0 |
| Realtime | SSE relay `relay.mjs` + `BroadcastChannel` for same-browser windows; ordered board snapshots with a per-room `seq`, teacher token for publish, student read-only, a single-publisher lease, and viewer authorization with `closeRoom()`/`roomStats()` (fail-closed default; 3 relay cases). | No event replay buffer on the SSE path, so a reconnecting student gets the latest snapshot and misses intermediate frames (acceptable: the board is state, not a stream). | **Taken:** publisher lease. **Recommended:** a short replay buffer if a lesson ever needs frame-accurate catch-up (P3). | P1 |
| Avatar | `engine/avatar*.ts` + SVG figure with a pose machine (idle/walk/write/erase/point/talk, facing board/students, drag). | 2D only; no 3D model. Browser speech output now drives the talk pose and mouth animation, but it is not an offline or measured lip-sync pipeline. | **Recommended:** Three.js + glTF milestone; the pose machine is already the right interface (`docs/03-architecture/stack-assessment-2026-12.md` §7). | P2 |
| Mathematics | `engine/math/*` (exact rationals, linear/quadratic, statistics) + `services/ai` (SymPy: cubics, calculus, pairs, substitution). Every SymPy answer is checked before it reaches the board. | Geometry, trigonometry and graphs are unimplemented. `MATH` without an input depends on the last equation, which is empty until the teacher dictates one (honest error message, no crash). | **Recommended:** geometry next; do not let commands name operations the engine lacks — the `MATH_OPS` allow-list already guards this). | P2 |
| Offline | App shell (PWA), bundled Bengali font, IndexedDB or SQLite sessions, autosave, resume, `--no-ai` path verified in a browser. | Commands were not persisted at all before this session, and then only in browser storage. | **Taken:** the book is local-first — the classroom file when the launcher runs, browser storage when it does not — and works with no network; export/import is a file, not a server call. | P0 |
| Deployment | `apps/desktop/server.mjs` launcher; `docs/05-infrastructure/`; no Windows installer, no Tauri build (no WebKitGTK here). | The brief’s Tauri target is unbuilt, and **there was no CI at all** (`GET /actions/workflows` → 0). | **Taken:** `.github/workflows/verify.yml` — four jobs (web: tsc + 330 tests + build; launcher: 17 node:test cases; Python: 29 pytest cases; Rust: 17 cargo cases), green on GitHub run `52071897653`. Two real portability bugs surfaced and were fixed on the way: this repository is a **sha256** git repository (checkout needs `init.defaultObjectFormat`), and `node --test "tests/**/*.test.mjs"` finds nothing on node 20 because globs are not expanded there. **Recommended:** Tauri packaging on a machine with the toolchain (ADR-019 says the same). | P2 |

## 2. Top defects and missing capabilities, in the order they were fixed

| # | Finding (evidence) | Fix | Verified by |
|---|---|---|---|
| 1 | No teacher-defined commands anywhere in the codebase (`grep -r "custom command" apps/web/src` → nothing), although Part 10 of the brief calls it mandatory. | `engine/commands.ts` (schema, validation, matching, packs, defaults), `command-store.ts`, `components/CommandsPanel.tsx`, classroom integration. | `tests/commands.test.ts` (26), `tests/command-store.test.ts` (12), `tests/classroom-commands.test.ts` (10), browser run |
| 2 | A hostile or corrupted command record had no validator because the format did not exist. | `validateCommand` rejects unknown action kinds, short aliases, non-teacher roles, unreadable maths input, future schema versions; destructive commands are forced to confirm. | `tests/commands.test.ts` “rejects an action outside the allow-list”, “forces confirmation”, etc. |
| 3 | Teacher authority over saved classes was coded but never tested (`apps/desktop/store-api.mjs` `mayWrite`). | 6 launcher tests, including a LAN student and a cross-origin request. | `apps/desktop/tests/store-api.test.mjs` |
| 4 | `DEFAULT_COMMANDS` was shared by reference, so one `CommandBook` mutated the module constant and every later book saw it (found by the store tests on first run: history said `update` for a fresh command). | Every book gets a deep copy (`clone`, `defaultCommands()`), and `list()`/`get()` return copies. | `tests/command-store.test.ts` (all 12 pass from a clean module) |
| 5 | Ambiguous teacher speech was previously resolved by the first matching rule. | The registry reports `ambiguous` and the classroom asks rather than guessing; a tie never executes anything. | `tests/classroom-commands.test.ts` “asks instead of guessing” |
| 6 | The service worker cached every same-origin GET, so `/api/sessions` and (later) `/api/commands` could be frozen at their first response — a durable book that never updates. `Cache-Control: no-store` on the server does not help, because `caches.match()` ignores headers. | `/api/` bypasses the worker; `tests/service-worker.test.ts` pins the rule. | browser run: after clearing storage and caches, all 7 commands came back from the file |
| 7 | The launcher's core client matched replies by id only, so a `{"id":0,"error":"bad request: unknown variant commands_list"}` from an older `target/release` binary left every call waiting for its 5 s timeout. | The client fails the waiting call at once with the core's own error. | live run before rebuilding the release binary |
| 8 | The relay's CORS list omitted `x-vclass-publisher` from the allowed headers and `DELETE` from the allowed methods, which would block a cross-origin teacher page from publishing or deleting. | Both added. | reading the preflight contract; no browser was left broken by it |
| 9 | A stale second teacher tab kept publishing empty state over a live room, so a freshly opened student window showed a blank board (observed while verifying milestone 12). | One writer per classroom: the relay keeps a 10-second publisher lease (`x-vclass-publisher`, `relay.mjs`), refuses a second window with `409`, and the teacher's page stops publishing and says so in the activity list. | `apps/desktop/tests/relay.test.mjs` (6 cases) and a live run: same window `200`, rival `409` while the owner was active, rival `200` after the lease expired, then the old tab's publish refused (`seq` frozen) with the warning shown |

## 3. Documentation reconciliation

| Document | Before | After this session |
|---|---|---|
| `README.md` | milestones 1–11 | updated with the command registry and the AI service |
| `AGENTS.md` | claimed 262 tests, 14 files | 339 web tests in 20 files, 25 launcher tests, 29 pytest, 28 cargo — plus the traps that cost time: the sha256 checkout, the node 20 test glob, the preferred `target/release` core binary, and the service worker's cache-first rule |
| `PROJECT_STATUS.md` | milestone 12 | milestone 13, with the command registry listed as implemented and tested |
| `docs/03-architecture/command-registry.md` | did not exist | describes the implemented schema, allow-list, matching and storage rules |
| `docs/06-delivery/mvp-verification.md` | milestone 12 | milestone 13 run appended, with what each check proved |

Nothing in this audit is a claim about hardware, Bengali ASR accuracy, capacity, or latency under load — those remain **NOT MEASURED** and are marked so wherever they appear.

## 3. Milestone 16 — the highest-priority defect closed this session

| # | Finding (evidence) | Why it mattered | Fixed by | Verified by |
|---|---|---|---|---|
| 1 | `curl http://127.0.0.1:12005/api/classroom/<room>/stream` → `200 text/event-stream`, no credential (`relay.mjs` handler wrote the stream before any check) | Any device on the classroom LAN could watch a lesson, and the room name was guessable/visible | `attachRelay({authorizeViewer})` with `requireViewerAuth = true` by default; the launcher passes `shares.authorizeViewer` | `apps/desktop/tests/relay.test.mjs` (deny by default, verdict honoured), `apps/web/tests/relay.test.ts` (401 without a ticket, 200 with one) |
| 2 | `share.ts` put mode/password-hash/expiry in the link; `SharePanel.stop()` only cleared local state | "Stop sharing" was advice, not control — every copy stayed valid forever | Launcher-owned sessions (`share-api.mjs`): scrypt password, expiry, revocation, `event: closed` on open streams | 11 launcher cases + browser run: revoke → student page shows *sharing ended*, reload → `403` |
| 3 | The room was derived from the share id (`room: 's_' + id`) | The credential was printed in the query string (Referer, logs, history) | Independent random room, id kept in the fragment only | `tests/share-server.test.ts` asserts the query never contains the share id |
| 4 | `TeacherView` read the relay settings once on mount | A share created after load published nothing — students saw an empty board | `onRelayConfigChange` + `relayRevision`, so the publisher follows the saved settings | Browser run: `relay live · #1` right after *Save relay*, before any reload |
| 5 | Password attempts were unlimited (`open` had no counter) | Offline brute force of a short classroom password | 8 attempts / 5 minutes per share+peer → `429` | `tests/share-api.test.mjs` "too many wrong passwords are stopped at the door" |

Still open at the end of this session, and not claimed: no accounts or per-student identity (a link is a
capability for the classroom, not a named person); a launcher restart ends every share; a cross-origin student
page cannot use the ticket cookie (same-origin LAN page is the documented path); no audit log of joins; no
WebRTC media (the board is SSE; voice/video remain unbuilt).
