# Decision Log (ADRs)

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Format | Context → Decision → Consequences → Rejected alternatives |
| Rule | A decision that is not here can be re-litigated by anyone at any time. That is expensive. Write it down. |

---

## ADR-001 — Modular monolith, not microservices

**Context.** The brief suggests ~14 services. The team is small; there are no measured bottlenecks.
**Decision.** Ship `api` (Go, modular monolith) + `rt` + `ai` + `media` + `web`.
**Consequences.** One deploy for business logic; failures are traceable; the split later is mechanical
because module boundaries are interface-based and tables are owned per module.
**Rejected.** 14 microservices (deploy/trace cost, distributed transactions for board writes);
single binary including Python (blocks GPU scheduling and adds 2 GB to every API container).

## ADR-002 — Stylized 3D avatar now, photoreal later (Tier B first)

**Context.** Photoreal personalized avatars need per-stream GPU and licence-clear weights; most popular
open pipelines depend on non-commercial face models (see licensing matrix).
**Decision.** MVP ships a stylized 3D avatar (Blender → glTF/VRM → Three.js) with full behaviour:
walk, point, write, erase, gaze, lip-sync. Tier C (neural head) and Tier D (MetaHuman Pixel Streaming)
are gated SKUs.
**Consequences.** Zero server GPU for avatar rendering; legally clean; every teaching behaviour is
demonstrable. Photoreal realism is a paid upgrade, not a launch blocker.
**Rejected.** Photoreal-first (cost + licence risk kills the schedule); 2D sprite avatar (cannot walk,
point, or write convincingly, and looks unserious for a paid product).

> **Correction (2026-12-27):** what actually ships in `apps/web` is a stylised **2D SVG figure**
> (`avatar-layer` with pose classes: idle, facing-students, writing, walking, legs/arms/marker), not the 3D
> glTF/Three.js avatar this ADR chose — see ADR-026 for what was decided in practice and why this ADR is
> left standing as the target rather than rewritten.

## ADR-003 — Two transports: LiveKit for media, WebSocket for board

**Context.** Board updates need ordered, reliable, persistable, replayable delivery. Media needs an SFU
with congestion control and simulcast.
**Decision.** LiveKit carries audio/video. `rt` (Go WebSocket) carries board/avatar/presence events with
`seq`, idempotency, and replay.
**Consequences.** Each transport does what it is good at. Cost: two connection paths to monitor — worth it.
**Rejected.** WebRTC data channels for the board (unordered/unreliable semantics, no server-side replay);
one giant WS for media (defeats SFU; every student stream from one process).

## ADR-004 — Board is an object model with a single writer

**Context.** "Erase ABC only", "move this diagram", undo/redo, and student sync all require identity and
order, not a shared pixel canvas.
**Decision.** Objects with stable IDs (`WB-######`), an append-only event log with DB-assigned `seq`,
periodic snapshots, and exactly one writer per session enforced by a lease.
**Consequences.** Selective operations and audit become possible; reconnect is trivial; no split-brain.
**Rejected.** CRDT/OT shared canvas (unnecessary complexity for one authoritative writer; harder to audit);
pixel-diff sync (no selective erase, no history, huge bandwidth).

## ADR-005 — Maths truth from SymPy, never from the LLM

**Context.** Bengali maths teaching requires correctness; LLMs produce plausible wrong algebra.
**Decision.** All symbolic work goes through SymPy behind an allow-listed adapter with per-request timeout.
Demonstration steps are validated for equivalence; invalid steps abort the demo. The LLM may narrate,
never compute or mutate.
**Consequences.** Correctness is testable; failures are explicit rather than silent.
**Rejected.** LLM-with-calculator-prompt (unverifiable, unbounded); a hosted CAS (paid API dependency,
data residency problem).

## ADR-006 — Commands are registry data; the LLM never executes

**Context.** Voice commands must be safe, auditable, and extendable per subject.
**Decision.** Versioned registry entries (aliases, slots, validation, engine, permission, confirmation).
Deterministic matching first; embedding/LLM only for intent *classification* with confidence gates.
`ai` only *proposes*; `api` commits.
**Consequences.** New subject = new pack. No path exists from model output to a board write without
validation.
**Rejected.** Free-form LLM → function-calling to arbitrary code (unbounded blast radius);
hard-coded `if/else` per phrase (unmaintainable in two languages).

## ADR-007 — Teacher authority = four independent gates

**Context.** Voice identification alone is spoofable; students share devices and rooms.
**Decision.** (1) authenticated session, (2) authorised device, (3) per-session control token,
(4) speaker verification. Plus a transport-level rule: student tracks are never subscribed by the AI service.
**Consequences.** "Student speech writes on the board" is impossible by construction, not by classification.
**Rejected.** Voiceprint as the primary gate (spoofable, fails for a hoarse teacher); diarization-only
approach (probabilistic).

## ADR-008 — Valkey instead of Redis

**Decision.** Valkey (BSD-3) for cache, rate limits, and leases.
**Consequences.** Same protocol, no licence-lineage questions, drop-in for tooling.
**Rejected.** Redis 8 (AGPL — acceptable, but no reason to take the question); Dragonfly (licence changed
mid-flight historically; avoid churn on a foundational store).

## ADR-009 — One writing region per session; no active-active board

**Context.** Multi-region is required eventually; distributed write conflict resolution for a live board
is a research problem.
**Decision.** A session is pinned to a home region; writes happen there. Other regions are read-only for
that session. Media can be regional per participant (SFU-to-SFU forwarding) later.
**Consequences.** Correctness guaranteed; failover is a session restart, not a merge.
**Rejected.** Active-active writes with CRDT merge (visual artifacts during a lesson are unacceptable and
explaining them to a teacher mid-class is worse).

## ADR-010 — Docker Compose until S3; no Kubernetes at launch

**Decision.** Compose for dev, pilot, and the first production node. Kubernetes only when multi-region +
per-tenant isolation justify it.
**Consequences.** One engineer can operate it. Cost stays near zero at low volume.
**Rejected.** K8s from day one (operational tax, control-plane cost, no benefit at 100 users).

## ADR-011 — Bengali TTS: IndicF5; explicit rejection of NC-licensed voices

**Decision.** `ai4bharat/IndicF5` (MIT) for Bengali; English via Kokoro/Piper.
**Consequences.** Commercial use is safe. GPU needed for live synthesis → sentence-level streaming and cache.
**Rejected.** `facebook/mms-tts-ben` (CC-BY-NC-4.0 — commercial use prohibited); `coqui/XTTS-v2`
(CPML non-commercial terms). Both rejected on licence, not quality.

## ADR-012 — PostgreSQL is the only system of record

**Decision.** Users, classrooms, board, events, consents, audit, billing all in PostgreSQL. JSONB for
flexible payloads; pgvector for embeddings; full-text search for MVP search.
**Consequences.** One backup/restore path, one consistency model, RLS for tenancy.
**Rejected.** MongoDB (second consistency model, no benefit); OpenSearch now (extra cluster for a feature
nobody has asked for); ClickHouse now (no analytics volume yet).

## ADR-013 — Recordings private by default, retention bounded

**Decision.** No public links; signed short-lived URLs; default retention 30 days (org-configurable up to
policy maximum); deletion is a first-class API with a proof report.
**Consequences.** Storage cost is bounded; minors' data exposure is minimised; a compliance question has a
pre-existing answer.
**Rejected.** Public share links (leak risk); unlimited retention (cost + legal exposure).

## ADR-014 — Bengali-first internationalisation from the first commit

**Decision.** No user-facing string literals. Message catalogues `bn` + `en` with typed keys; layout tested
for Bengali shaping (conjuncts, `।`, line height), not just translated at the end.
**Consequences.** Retrofitting i18n later is a month of work we will not do twice. Design must accommodate
longer Bengali strings from day one.
**Rejected.** English-first with a later translation pass (typography bugs and text overflow shipped as
"design").

## ADR-015 — Desktop shell: Tauri is the target, a local-server launcher is what ships today

**Context.** The specification asks for a Tauri 2 desktop app with a Rust core and SQLite. The container
used to build this repository has no Rust toolchain, no GTK/WebKit development packages, no `pkg-config`
and no display, so Tauri (and Electron) cannot be compiled, launched or verified here.

**Decision.** Keep the classroom as a pure-TypeScript web app that is fully functional offline, and ship
`apps/desktop/server.mjs`: a zero-dependency Node server that serves the built app from a folder on the
LAN, opens it in the browser, and relays the classroom state to students on the same network.

**Consequences.** Teachers get an offline classroom today, verified end to end. The web app stays the
single implementation of the UI, so a future Tauri wrapper reuses it unchanged instead of forking. What is
missing versus the specification: a Windows installer, a Rust core, and SQLite on disk (the browser keeps
sessions in IndexedDB).

**Rejected.** Claiming a Tauri build that was never compiled; shipping Electron without a display to verify
it; rewriting the UI for a shell that cannot be built here.

**Follow-up.** When a machine with Rust + WebKitGTK is available: wrap `apps/web/dist` in Tauri 2, keep the
relay in Rust or keep this Node launcher as the LAN option, and move session storage to SQLite.

## ADR-016 — Classroom relay over Server-Sent Events, not WebRTC, for the first LAN release

**Context.** Students must watch live from their own phones on the same network. The classroom state is a
small JSON document (board objects, teacher pose) updated a few times per second, not video.

**Decision.** The teacher window POSTs the authoritative snapshot to the relay with a token; students
subscribe with SSE (`event: state`). Only the latest snapshot matters, so the publisher is throttled and
coalesced, and a slow link drops intermediate frames instead of queueing them.

**Consequences.** No media server, no dependencies, works through a school firewall that allows HTTP.
Bandwidth is a few KB per update per student. There is no audio/video transport: lip-sync and voice are
rendered client-side by each student's browser, which is what Tier-B avatars are for.

**Rejected.** WebRTC + SFU now (a media server, TURN, and NAT work for a board that is JSON); WebSocket
(SSE reconnects by itself and is one-directional, which matches a read-only student view).

## ADR-017 — A small Rust core owns the classroom file; the launcher talks to it over stdio

**Context.** ADR-015 shipped the offline classroom without a Rust core and kept sessions in IndexedDB,
so a cleared browser profile, a second browser, or a different machine lost every saved class. Teachers
asked for a class that lives in a file next to the app. The Rust toolchain is present in this workspace
(`cargo` 1.9x), unlike when ADR-015 was written.

**Decision.** `crates/vclass-core` is a single binary that owns one SQLite file
(`sessions`, `session_events`, `audit`) and speaks JSON-RPC over stdio. `apps/desktop/store-api.mjs`
spawns it per request, exposes `/api/sessions` to the web app, and keeps the teacher's write token check
in front of every mutation. `apps/web/src/session-store.ts` is the client; `persist.ts` still falls back
to IndexedDB when `/api/health` reports no core, so the same build works as a plain static site.

**Consequences.** A saved class survives a cleared profile and can be copied as one file. Revisions are
monotonic per class, and `verify` recomputes the snapshot checksum plus a hash chain over the event rows,
so a hand-edited file is reported instead of loaded. Storage is synchronous and single-writer by
construction, which matches one teacher per classroom. Building requires a Rust toolchain; without one the
launcher prints that classes stay in the browser and works anyway.

**Rejected.** `better-sqlite3` in Node (native build per platform, prebuilds and a compiler for every
install, for a store the size of one classroom); IndexedDB only (loses the class with the profile);
running SQLite from the web app through OPFS (no file next to the app for a teacher to back up).

**Follow-up.** Wrap the same binary in Tauri when a machine with WebKitGTK is available; nothing in the
web app changes.

## ADR-018 — The Python AI service is an optional local sidecar, reached through the launcher

**Context.** The brief requires Python for AI/speech/mathematics and SymPy for mathematical truth
(ADR-005), while also requiring that the classroom work with no internet and no GPU. A mandatory Python
process would break the one-file, single-binary install; a *remote* AI service would break offline-first
and the "no cloud AI is mandatory" rule. Two further constraints showed up in this workspace: Tauri
cannot be built here (no `pkg-config`, no WebKitGTK), and a browser tab cannot always reach a second
loopback port.

**Decision.** `services/ai` is a small Python package (`sympy` as its only dependency) with a stdlib HTTP
server on `127.0.0.1`. The launcher starts it when Python and SymPy are present, refuses to start it
otherwise, and forwards `/api/ai/{health,math,intent}` to it **only for a peer on this machine**. The page
learns the address from `<meta name="vclass-ai" content="/api/ai">`; a service that is absent, slow, or
refusing simply leaves the TypeScript engine in charge.

**Consequences.**
- Offline teaching is untouched: the classroom, the board, autosave, and the everyday mathematics never
  call Python. Losing the service degrades the *range* of mathematics (calculus, cubics, pairs), not the
  class.
- Mathematics is now deterministic in two tiers: an exact rational engine in TypeScript for the shapes a
  lesson meets constantly, and SymPy for everything else. Both are validated — the local engine by its
  own tests, SymPy by substituting roots back and differentiating antiderivatives before answering.
- The escalation path is one-way and narrow: only an `UNKNOWN` sentence is offered, only a `MATH` action
  is accepted back, and the input must pass the same character and length rules the panel uses. The service
  proposes; the classroom still owns the board (ADR consequent of "no LLM mutates state").
- Security: no new port is exposed beyond loopback, students are refused at the proxy, and there is no
  CORS surface for other websites to use.

**Rejected.** Bundling Python into the installer now (adds ~80 MB and a platform matrix to a product that
has not shipped once); calling a hosted maths API (paid, online, data leaves the machine); running SymPy
through Pyodide in the browser (a 20–40 MB WASM download on first use and no reuse from the Rust/desktop
side); duplicating intent classification in Python as the primary path (two sources of truth for speech —
the service only offers a second opinion).

**Follow-up.** Wrap the same service in the Tauri sidecar when a build machine has the WebKit toolchain;
Windows packaging then ships CPython + SymPy as a sidecar, and nothing in the web app changes.

## ADR-019 — Tauri 2 is the packaging target; this container cannot build or verify it

**Context.** The brief lists Tauri 2 + React + TypeScript + Tailwind + shadcn/ui + Zustand + Rust + SQLite
as the desktop stack. This workspace has Node 24, Rust 1.101, Python 3.13 — and no `pkg-config`,
`webkit2gtk`, or GTK development headers, which Tauri needs to link on Linux. Adding a Tauri crate that
cannot compile would put a red `cargo test` in `main` and would be a claim I cannot verify.

**Decision.** The shipped offline shell stays the local-server launcher (ADR-015/ADR-017), which is
already a real installer-shaped product: `node apps/desktop/server.mjs` serves the built app, starts the
Rust core, and now the AI sidecar. The Tauri migration is specified, not faked: the same `dist/` becomes
`frontendDist`, `crates/vclass-core` and `services/ai` become sidecars, and `/api/*` routes move into
Tauri commands. No Tauri crate is committed until a machine can build it.

**Consequences.** Every claim in this repository is one that was built and run here. A reader of `main`
sees no half-configured desktop crate. The Windows-first release item in the brief stays open and is
tracked as such in the status document.

**Rejected.** Committing an unbuildable `tauri.conf.json` + crate (unverifiable, breaks `cargo test`);
switching to Electron (contradicts the brief's stack and gives up the Rust core's small footprint).

## ADR-020 — Mathematics escalation is paid for by one round trip, and only on a refusal

**Context.** Sending every dictation to SymPy would add latency to writing and make a missing service
visible during dictation. Sending nothing leaves calculus, cubics, and equation pairs unsupported.

**Decision.** The local engine is tried first, synchronously, for every operation it owns
(`solve`, `simplify`, `expand`, `factor`, `evaluate`, `mean`, `median`, `mode`). Only a refusal — or an
operation the local engine does not have at all — goes to `/api/ai/math`. The teacher's sentence follows
the same rule: the fast parser classifies it, and only an `UNKNOWN` result is offered to `/api/ai/intent`.

**Consequences.** Dictation and the common lesson maths keep zero added latency and work with the service
stopped. The teacher sees which engine answered (`AI service: SymPy on this machine` and
`last answer: SymPy`), and the activity log withdraws its first-pass "not understood" when the escalation
succeeds, so the log never claims a failure for an action that happened.

**Rejected.** Always-SymPy (latency and a hard dependency); never-SymPy (the brief's calculus and systems
would remain unimplemented); background prefetching of likely operations (speculative work for a machine
that may be a 4 GB classroom laptop).

## ADR-021 — Teacher commands are data, never code, and they live in a versioned book

**Context.** Part 10 of the brief makes teacher-defined voice commands mandatory, and Part 19 forbids the
AI from executing anything it invents. A teacher must be able to add “ব্র্যাকেট খুলে দাও” without a
programmer; a downloaded command pack must not be able to do anything a teacher could not do by hand.

**Decision.** A command is a record: bilingual names, aliases in three lanes (bn/en/mixed), and one
`action` from a **closed** set that maps to actions the classroom already implements
(`engine/commands.ts`). `validateCommand` is the single gate — it checks identity, aliases, modes, role,
parameters, and even that a `MATH` input parses. Destructive commands are forced to `needs_confirmation`.
The book (`command-store.ts`) is versioned per command, keeps an append-only history, copies the defaults
per book, and moves between teachers as a validated JSON pack where a newer local version always wins.

**Consequences.** No field exists in which code could be written, so prompt injection, pack tampering, or a
confused teacher cannot escalate beyond the classroom's own action list. A teacher's command wins over the
built-in phrases (it is an explicit instruction) and an equal-score tie asks instead of guessing. The book
lives in browser storage today: it works offline and survives reloads, but not a cleared profile — moving it
into `crates/vclass-core` is the named follow-up, which is why every read/write goes through one class.

**Rejected.** Executing generated code or a tiny DSL with loops/conditions (unbounded risk, no audit);
storing commands inside the board snapshot (they belong to the teacher, not the lesson); a server-side
registry now (no accounts yet, and offline is the product's core promise); fuzzy/prefix matching (fires on
ordinary teaching speech — needs a Bengali ASR benchmark first).

## ADR-022 — One publisher per classroom, with a visible refusal

**Context.** Two teacher windows on one room both held the token and both published; the last writer won, so a
stale tab could replace a live board with an empty one. Students saw the wrong class.

**Decision.** The relay keeps a per-room publisher lease: the page sends `x-vclass-publisher` (a per-tab id in
`sessionStorage`), and another id is refused with `409` while the lease is under 10 seconds old. The teacher's
page stops publishing on a refusal and writes the reason into the activity list, because a silently stopped
relay looks like a frozen class. Requests without the header keep working, so a manual or scripted publish is
still possible for debugging.

**Consequences.** The defect that produced a blank student board cannot recur between cooperating pages, and the
teacher is told what happened instead of discovering it. The lease is *not* the authority boundary — the token
is — because a client chooses its own id. A lesson continues locally after a refusal: losing the relay never
stops teaching.

**Rejected.** Last-write-wins with a warning only (the board is still corrupted); a lease tied to the socket
(addresses change behind a NAT); server-side sessions with logins (no accounts yet, and the launcher must work
with no configuration); refusing the *newest* window forever (a crashed tab would lock the classroom).

## ADR-023 — The teacher's book lives in the classroom file, and versions are its clock

**Context.** ADR-021 put teacher-defined commands in browser storage: durable across reloads, but gone when
the profile is cleared, and invisible to the same teacher on another device. The classroom file (SQLite in
`crates/vclass-core`) already holds the lesson; the command book belongs there too.

**Decision.** A new table `commands` (`command_id` primary key, `version`, `enabled`, `scope`, `body`, one
`updated_at`) plus `command_history` in schema version 2, with a migration that upgrades a v1 file in place
and refuses a file from a newer schema. Rust owns identity, size (16 KiB per record, 200 per write) and the
version rules; the app owns meaning, because `engine/commands.ts` is the only validator. The merge rule is
the one two devices can reason about: **newer version wins**, an identical record is `unchanged`, an *equal
version with different words* is refused (the teacher's stored words are never overwritten by a guess), and
a write that names a stale `expected_version` fails. Every accepted change is appended to
`command_history`. On the wire: `commands_list`, `commands_put`, `commands_delete`, `commands_history`; over
HTTP: `GET/POST /api/commands`, `DELETE /api/commands/:id`, `GET /api/commands/history` — teacher-only, since
the book is lesson material and the student page never asks for it.

**Consequences.** Clearing the browser (or opening the classroom on another device) brings the book back,
and a command created in the editor reaches the file within a second. Conflicts and refusals are *shown*
(“⚠ 1 সংঘাত / conflict: …”) rather than silently resolved; when no launcher is running the book simply stays
in the browser and the lesson continues. Deletions are not replicated (no tombstones), so a command deleted
on one device stays on another until it is deleted there — a documented limit, not an accident.

**Rejected.** Last-write-wins on the body (a stale window would erase the teacher's newest wording);
timestamps as the clock (device clocks disagree, and the version already moves on every content edit);
storing whole packs as one row (a single edit would rewrite the teacher's entire book and lose per-command
history); replicating deletes with tombstones now (needs a compaction story before it is safe).

## ADR-024 — A graph is sampled by the engine and stored as points, never re-evaluated on the board

**Context.** "এক্স স্কোয়ার বিয়োগ চার এর গ্রাফ আঁকো" has to become a real plot: axes, labelled ticks, and a
curve the teacher can then point at and erase. Three ways existed: let the renderer evaluate the function per
pixel, call the SymPy sidecar, or compute the curve in the exact engine and store the result with the object.

**Decision.** `engine/math/plot.ts` samples the curve at 241 points spaced 1/20 apart from −6 to 6 — rational
sample positions, so every value comes from `Frac` arithmetic and integer points are exact with no floating
point error at all — and the board object keeps the numbers (`plot: { expression, latex, pretty, xMin, xMax,
yMin, yMax, points }`). The renderer maps points to pixels and never evaluates mathematics. Only polynomials
up to degree 6 are accepted, because that is what `parseExpression` can verify; anything else is refused in
words ("cannot plot "1/x": …") instead of approximated. An equation (`x^2 = 4`) and an expression with no
variable are refused too. The window is framed for teaching: a quadratic is centred on its vertex (so
`x² − 4` shows both roots and the vertex in a ±6.4 band), a line always includes the origin.

**Consequences.** A restored lesson draws exactly the curve the teacher drew, a student window needs no maths
at all, and the payload is the curve (4.3 KB per graph, 241 points). Refusals are visible and specific. The
cost is that a plot does not re-render at another scale: zooming, a spoken x-range, and non-polynomial
functions are separate milestones, not silent approximations. `extractQuotedLabel` and `Board.findByLabel`
grew id support (`WB-000003`) so the ambiguity message ("say the object ID") is true.

## ADR-025 — A share link is a session the launcher can end, and the stream asks for a ticket

**Context.** Sharing was a payload the browser checked: mode, password hash and expiry travelled inside the
link, and "Stop sharing" only forgot the link locally. Worse, the classroom stream was unauthenticated — any
device that could reach the launcher could read `/api/classroom/<room>/stream`, and the room name was printed
in the student's address bar. Measured before the change: `curl http://127.0.0.1:12005/api/classroom/<room>/stream`
answered `200 text/event-stream` with no credential at all.

**Decision.** The launcher owns the share. `POST /api/share` (teacher-only) creates a session with an id, an
**independent random room**, mode, optional scrypt-hashed password and optional expiry. The student link
carries the room in the query and the id in the fragment — so the id never appears in `Referer`, server logs
or history. `POST /api/share/:id/open` trades the link (plus password) for a ticket:
`<share id>.<expiry>.<HMAC-SHA256(secret, id.expiry)>` in an `HttpOnly; SameSite=Lax; Path=/api` cookie named
per room. The relay's stream **fails closed**: with no `authorizeViewer` it refuses everything, and the
launcher always passes one. Every heartbeat re-checks the ticket, so revocation and expiry end open streams;
`DELETE /api/share/:id` also writes an `event: closed` frame and closes viewers immediately (`closed: n` back
to the teacher). Passwords are compared with `timingSafeEqual` over scrypt output, wrong attempts are counted
per share and peer (8 in 5 minutes → 429). In the initial implementation the registry was in memory; the
current persisted-share lifecycle is described below. The portable payload link remains for the no-launcher
case, labelled as unrevocable in the UI.

**Current implementation note (2026-12-27).** Share definitions now persist as a mode-0600 JSON sidecar
next to the classroom database. The per-process HMAC secret intentionally does not persist: restart closes
active streams and invalidates old cookies, while an unexpired original share link can issue a fresh ticket.

**Consequences.** "Stop sharing" is now true: the student's screen shows *শেয়ার বন্ধ / sharing ended* and a
reload gets `403`, while the teacher's own lesson continues (verified in Chromium). Nothing needs the
internet. Restart ends open streams; the original persisted share link can be rejoined. A cross-origin
student page cannot use the cookie (the LAN page served by the launcher is same-origin, which is the
documented path). Accounts, per-student identity and revocable
links across restarts belong to the remote backend phase.

## ADR-026 — What actually ships now, and how it differs from the requested stack

**Context.** `Languages.md`, `Instructions.md` and the ADRs describe a stack (Tauri 2, Tailwind, shadcn/ui,
Zustand, SQLx, Three.js avatar, LiveKit, PostgreSQL). An audit of the tree on 2026-12-27 shows several of
those are **targets, not software**, and two of them were described as shipped when they were not (the avatar,
and implicitly the UI stack). A repository whose documents overstate what runs is worse than an incomplete
one, so the difference is recorded here.

| Requested | What runs today | Why |
|---|---|---|
| Tauri 2 + Rust shell | `apps/desktop/server.mjs` — a zero-dependency Node launcher that serves `apps/web/dist` and prints a teacher token | ADR-015 / ADR-019: Tauri cannot be compiled or launched in this environment; the launcher is the same UI with a shell that could be wrapped later |
| Tailwind CSS + shadcn/ui | hand-written CSS in `apps/web/src/styles.css` (~300 lines), no utility framework | The design is two screens with a shared palette; a build-time CSS framework would add a toolchain without changing the output. Revisit if a third screen or a second contributor appears |
| Zustand | React `useSyncExternalStore` over the `Classroom` store | One writer, many readers is exactly what `useSyncExternalStore` is for; a state library would duplicate it |
| Rust + SQLx | `crates/vclass-core` with `rusqlite` (bundled SQLite), stdio protocol | SQLx is async and brings a runtime; the core is one synchronous append-only writer, so `rusqlite` is the smaller correct tool |
| Three.js avatar (ADR-002) | stylised **2D SVG** figure with pose classes and a marker hand | A lip-synced 3D head needs TTS first (there is no audio yet); the SVG figure already walks, points, writes and erases, and costs 0 ms of GPU. ADR-002 stays as the 3D target |
| LiveKit / WebRTC media | SSE for the board, nothing for audio/video | ADR-016: the board is text-first and must replay; media is unbuilt, so there is no SFU to justify |
| PostgreSQL | SQLite file via the Rust core | ADR-001: one classroom, one machine, no backend yet |

**Consequences.** The product is smaller than its own specification and every one of these choices is a
deliberate, reversible simplification — none of them blocks the classroom. The honest gaps (self-hosted ASR,
TTS, lip-sync, 3D, media transport, accounts, installer) are tracked in `PROJECT_STATUS.md` and are the
remaining milestones, in that order of value.

## ADR-027 — Electron carries the runtime; Tauri stays the target for a Rust-native build

**Status:** accepted (milestone 18), revisit when the classroom server moves to Rust.

The product requirement is a Windows installer that needs no Node.js, no browser and no server on the
teacher's machine. Two candidates:

- **Tauri 2** (recommended by the user, and by ADR-015): ~5 MB, uses the OS WebView, Rust backend. But it has
  no Node and no browser: the classroom server (`apps/desktop/server.mjs`, ~1,400 lines of HTTP/SSE/share
  logic, all tested) would have to be rewritten in Rust before a single lesson opens.
- **Electron 33**: ~90 MB compressed, bundles Chromium and Node. The existing server runs unmodified as a
  child process with `ELECTRON_RUN_AS_NODE=1`, so the installer ships working code on day one.

Chosen: Electron, because it converts an existing, tested classroom into an installable product without a
rewrite, and because a ~90 MB installer is acceptable when the alternative is months of Rust work before the
first installable build. Cost: bundle size, memory (~120 MB for the shell) and a second runtime to update.

Migration path kept open: the shell only knows how to start a process and load a URL. When the classroom
server becomes a Rust/Axum binary, the shell can be replaced by Tauri without touching the classroom code.

## ADR-028 — Hardware profiles change budgets, never features

**Status:** accepted (milestone 18).

Requested: one application that runs on 8, 16, 32 GB and up, on Core i3/i5/i7/i9 and Ryzen, with or without a
GPU. Rejected: separate editions, and "detect and hope" (shipping one build whose behaviour silently varies).

Chosen: `chooseProfile()` in `apps/desktop/system-info.mjs` maps RAM and cores to one of four profiles
(`low`, `balanced`, `high`, `advanced`) and returns **budgets the application can enforce** — board objects,
background tasks, whether a 3D avatar is allowed — plus the reasons, which the teacher can read.

Rules this encodes:

- RAM first, cores second: 32 GB ⇒ advanced; 16 GB with 8+ cores ⇒ high; 8 GB with 4+ cores (or 16 GB with
  fewer cores) ⇒ balanced; anything less ⇒ low.
- A GPU is **reported and never promoted over**: no shipped component uses one, so pretending otherwise would
  be a benchmark claim nobody has made.
- An unknown machine gets `low`, not a generous guess.
- The profile never disables the board, the classroom, the database or sharing: those are the promises.

Board-object budgets are enforced before every teacher-facing creation path, including copy and paste.
Restoring an existing board above the current profile's budget preserves its content but blocks further
additions. No profile has been measured on real i3/i5 hardware; that remains listed in `KNOWN_LIMITATIONS.md`.

## ADR-029 — Paint only the board a window can see

**Context.** A full board scrolls: after forty dictated lines, every line above the window was still
rendered on every paint. On the 8 GB target that is frames spent on pixels nobody can see.

**Decision.** `visibleObjects()` in `engine/board.ts` keeps the objects whose box intersects the visible
window plus a 120-unit margin, and `BoardLayer` maps over that list. The margin exists so a line never
pops in at the edge; the function is pure, so the rule is tested without a browser.

**Why not virtualise harder now** (split the SVG, or cache to a canvas bitmap): both add state that can
go stale when the board is transformed, and nothing has been measured on the target hardware yet. The
cull is the change that cannot be wrong: same content, fewer nodes.

**Still open.** `Board.live()` and the activity log still walk every object per call, and no frame time
has been measured. Both are in `KNOWN_LIMITATIONS.md`.

## ADR-030 — Move and resize an object with the pointer

**Context.** A teacher who placed a diagram slightly wrong could only erase it and say it again.
Selection existed (the dashed outline and its handles) but was decoration: nothing was draggable.

**Decision.** `BoardLayer` keeps a drag session in a ref — id, the pointer's last screen position, the
object's size at grab time, and whether it is a move or a resize. Each pointer move converts the screen
delta into board units with `boardDelta()` (the SVG is a scaled viewBox, so 100 px on a 640 px stage is
200 board units) and calls `classroom.moveObject` / `classroom.resizeObject`, which delegate to
`Board.moveBy` / `Board.resize`. Both go through `Board.update`, so every drag is one undo step and the
existing history rules apply unchanged.

**Rules encoded.** A zero-length drag is not a change and costs no undo step. A move is clamped so the
object can never leave the board. A resize grows from the top-left and refuses to go below 40×24, the
size at which text stops being readable.

**Not done.** Rotation, multi-select, copy/paste and colour still need a UI, and nothing here has been
measured on a weak machine with a large board.

## ADR-031 — File a class under its subject, level and chapter

**Context.** A teacher with sixty saved classes could find one only by the name they typed months ago.
The store kept a title and a timestamp, nothing else.

**Decision.** Schema 3 adds three label columns to `sessions` — `subject`, `level`, `chapter` — as a
forward-only migration step that `ALTER TABLE`s in place, so a v1 or v2 file keeps every class and simply
reports empty labels until the teacher fills them in. Each label is trimmed, whitespace-collapsed and
capped at 80 characters: they are labels, not storage. The launcher passes them through unchanged and
the lesson library searches name, subject, level and chapter together.

**Why three free-text fields and not a curriculum tree** (country → board → level → course → chapter):
a tree needs an editor, validation per country, and a decision about what happens when a teacher's board
is not in the list. Free text lets a Bangladeshi teacher write "নবম শ্রেণি" today and lets the tree be
built later from what teachers actually type.

**Not done.** No course entity, no filtering by a picker, no "same subject this week" view.

## ADR-032 — Say what a model needs before offering it

**Context.** The product promise is an offline Bengali teacher, and the honest position today is that no
model ships. The risk is a table of "supported" AI that no machine in the target market can run.

**Decision.** `models.ts` holds a candidate list — Silero VAD, Whisper tiny/small, a Sherpa-ONNX Bengali
transducer, MMS TTS Bengali, a small local LLM — each with an estimated size, an estimated memory need,
a Bengali quality that is *never* claimed better than "moderate", and a licence status. `recommendModels`
gives a model a quarter of the RAM left after Windows and the classroom take 3 GB, so an 8 GB laptop fits
the cheap recognisers and not Whisper small; 16 GB adds Whisper small; 32 GB adds the LLM. A model marked
non-commercial (MMS TTS is CC-BY-NC) is never recommended at any memory size.

**Why arithmetic rather than benchmarks.** Nothing here has been measured on the target hardware, and a
made-up benchmark is worse than a rule a teacher can check. The rule is named as arithmetic in the UI.

**Consequence to keep.** Every candidate is `installed: false` and the panel says no pack ships in this
build. A test fails if any candidate claims to be installed or if any is described as good at Bengali.

## ADR-033 — Turn, copy and colour on the board, each one undo step

**Context.** A teacher could move and resize an object (ADR-030) but not turn it, duplicate a worked
example, or mark one line in red while the class watched.

**Decision.** `Board.duplicate` clones content and style into a new id, offset and clamped to the board, and
`Board.rotate` keeps the angle in 0–359 so a long session cannot accumulate 7200°. `Classroom.copySelected`
and `Classroom.paste` are the same duplicate with a growing offset, so two pastes never land on each other.
`setInk` and `setHighlight` accept only `#rrggbb` — a colour string from anywhere else (a command, a
transcript) cannot carry a URL or an expression into the canvas — and return false instead of silently
doing nothing. Every operation goes through `Board.update`/`add`, so undo takes back exactly one change.

**UI.** A row under the stage acts on the selected object and says so when nothing is selected. The
keyboard does the same: Ctrl+C / Ctrl+V / Ctrl+D and `[` / `]` for a 15° turn, skipped while a text field
has focus.

**Not done.** No rotation by dragging a handle, no multi-object turn, no per-object font size UI.

## ADR-034 — A selection, not just one object

**Context.** ADR-033 let a teacher colour and turn the *first* selected object. A formula written in four
lines therefore needed four turns and four colours, and undo took four presses.

**Decision.** The selection is a list (`Classroom.selected`), and shift-click (`toggleSelection`) adds or
removes one object. `Board.updateMany` applies a patch to every selected object behind **one** history
snapshot, so `inkSelection`, `highlightSelection`, `rotateSelection` and `sizeSelection` each undo as one
gesture. Text size is clamped to 14–96 px: below that it cannot be read across a room, above it one word
fills the board. An empty selection changes nothing and pushes no history entry — a test pins that, because
a no-op undo step silently eats a teacher's real undo.

**Deliberately unchanged.** Dragging still moves one object: a group drag needs a shared frame of
reference, and that belongs with grouping, which does not exist yet.

**Not done.** No marquee (rubber-band) selection, no rotate handle, no alignment or distribution.

## ADR-035 — A rubber band selects what it touches

**Context.** Shift-click (ADR-034) made multi-select possible one object at a time. A teacher wrapping a
four-line solution had to click four times while the class watched.

**Decision.** Dragging on empty board draws a dashed rectangle (`BoardLayer`, state not a ref, because the
rectangle must follow the pointer). On release the rectangle becomes board units (`boardPoint`) and
`Classroom.selectInRect` selects every object that **touches** it (`rectsTouch`). Touching counts, not
containment: a band drawn around a block should bring its edge lines with it. A band released over empty
board clears the selection rather than keeping the old one, and a drag shorter than 6 board units in both
directions is treated as a click, not a selection.

**Why board units, not pixels.** The board is drawn at different sizes in a window, a projector and a
student device; a rectangle stored in pixels would mean something different on each.

**Not done.** No rotate handle, no group/ungroup, no add-to-selection band (shift + band), no alignment.

## ADR-036 — The teacher stands as tall as the board, built from human proportions

**Context.** The avatar was a 150×300 doll anchored by pixel numbers: on a 720-unit board it was less than
half the height of the board and its limbs did not follow human proportion, which is why it read as a
cartoon rather than a person standing at the board.

**Decision.** `engine/figure.ts` computes every joint from one number — the height — using the artistic
canon: seven and a half heads tall, shoulders about two head-widths, elbow between shoulder and hip, wrist
at the hip, knee at 5.4 heads. The avatar's height is now **the board's height** (`BOARD_HEIGHT`), and its
width follows from the same canon, so the figure fills the board and keeps its proportions on any screen.
The drawing gained a neck, ears, brows, a nose, a mouth, sloping shoulders, a collar, elbow-bent arms,
hands with a thumb, and a knee bend instead of rectangles.

**What this is not.** It is a stylised 2D SVG figure, not a photograph and not a 3D model. "Human
proportions" is arithmetic from an art canon, not a measurement of a real teacher, and no photorealistic
likeness is claimed or possible without a 3D pipeline (ADR-026 stands).

**Tests.** Five cases pin the canon: 7.5 heads, joint order head→foot, feet on the floor, shoulders wider
than waist, and identical proportions at double the height.

**Amended 2026-12-27.** The avatar box is **80% of `BOARD_HEIGHT`**, anchored on the floor (`y = BOARD_HEIGHT`)
and 36% as wide. At 100% the head left the board whenever the avatar stood anywhere above the floor — the
default `y = 560` produced a headless torso, and pointing at a high object clipped it further. The 80% box keeps
the head visible, leaves headroom above it, and still reads as a teacher standing at the board. Pointing now
keeps the feet on the floor instead of pinning them to the target's bottom.

## ADR-037 — Turning by hand, as one gesture

**Context.** Turning a formula was three buttons (±15°, 90°) or the bracket keys. A teacher standing at a
board reaches for the handle, not for a number.

**Decision.** `angleTo(centre, point)` gives degrees from a centre with 0 pointing up and clockwise
positive, normalised to 0–359. With exactly one object selected, the board draws a knob above it; dragging
the knob calls `onRotateStart` once, `onRotate(degrees)` on every move, then `onRotateEnd`.
`Classroom.setRotation` passes `record = false` to `Board.updateMany` after the first frame, so the whole
drag is **one** undo step instead of one per pointer move — the same trap ADR-034 closed for colours.

**Why absolute, not incremental.** Dragging from 10° to 350° the long way round would otherwise accumulate
error and leave the object at an angle the teacher never pointed at.

**Not done.** The knob exists only for a single object; a multi-selection still turns with the buttons.

## ADR-038 — Free models only, chosen by the machine, and the detector that needs no model

**Context.** Two product promises collide: "all AI inside the installer, no paid API" and "works on 8 GB
and on 32 GB alike". The honest way to hold both is to ship only models that cost nothing and to let the
hardware choose which of them may be resident.

**Decision.**

1. `engine/resources.ts` holds `FREE_MODEL_LADDER` — every entry free of charge, no key, no subscription —
   with the memory it needs while loaded. `planResident(ramGB)` picks the combination that fits both the
   **tier table** (8 GB → small, 16 GB → medium, 32 GB+ → large) and a **memory budget** of 45 % of RAM
   after a 2 GB Windows reserve. Speech in is planned before speech out, so a full budget never buys a
   voice at the cost of hearing the teacher. `nextToUnload` orders release: TTS, then the recognisers,
   then detection — losing voice output costs a lecture's colour, losing dictation costs the lesson.
2. `engine/vad.ts` is voice activity detection with **no model file at all**: frame RMS plus zero-crossing
   rate and a small state machine with a 180 ms minimum (a cough is not a sentence), a 500 ms hangover (a
   pause is not the end of dictation), and a 20 s ceiling for an open microphone. It decides *when* to
   send audio; it never guesses *what* was said.

**What this does not do.** No recogniser runs yet: no pack is bundled, so `planResident` states what a
machine *may* run and the app still hears nothing. The panel says that in the same breath as the plan.

**Tests.** 13 cases: the 8/16/32 GB table, budget arithmetic, never exceeding the budget at ten RAM sizes,
a 3 GB machine still getting detection, the unload order, and VAD behaviour on synthetic 16 kHz frames.

## ADR-039 — Hearing the room, without pretending to understand it

**Context.** The installed app had no microphone path at all: the only speech code was the browser Speech
API, and the Electron shell installed no permission handler, so `getUserMedia` would have been refused even
if something had asked for it.

**Decision.**

1. `electron/permissions.mjs` is a **pure decision** — media only, audio only, and only for a page on
   loopback that this launcher serves (`file://`, `127.0.0.1`, `localhost`, `[::1]`). The camera is refused
   because the classroom does not use it; every other permission is refused rather than inherited.
   `main.mjs` installs it as both the permission **request** and the permission **check** handler, so the
   answer is the same whether the page asks explicitly or queries first.
2. `engine/listen.ts` is the listening loop with the microphone **injected** as a `FrameSource`, so the
   behaviour is tested with scripted frames and no device: level, speaking, utterances, last speech length.
3. `VoicePanel` asks for the microphone, feeds the analyser's blocks to the listener, and shows the level,
   the speech light and the utterance count — with the sentence that no recogniser is installed, so a working
   meter can never be mistaken for a working transcriber.

**A packaging bug this found.** The launcher's own test suite refuses a module that `main.mjs` imports but
`build.files` does not package. `permissions.mjs` failed that test on the first run; without it the installed
app would have crashed at start with `ERR_MODULE_NOT_FOUND`. The file is now listed, and the suite is green
again (87 cases).

**What this is not.** Still no words. Nothing typed by voice reaches the board until a model ships; the
microphone work makes the front of that pipeline real and testable.

## ADR-040 — Aligning and distributing a selection

**Context.** A teacher could turn, colour, size and copy a selection (ADR-034), but could not line several
objects up. A column of equations written by voice arrives slightly ragged, and the only cure was dragging
each line by hand. "Alignment" stood in the known-limitations list as absent.

**Decision.**

1. `Board.align(ids, mode)` lines the chosen objects up on **their own bounding box** — left, centre,
   right, top, middle or bottom. Using the selection's box, not the whole board, means an alignment never
   drags a line off the edge, and a single object is a no-op rather than a jump to a board edge.
2. `Board.distribute(ids, axis)` gives even gaps between **three or more** objects: the outer two keep their
   edges and the rest move so the space between every neighbouring pair is equal. Two objects have nothing
   to distribute and are left alone.
3. Both go through `Board.updateMany`, so one undo takes the whole alignment back — the same rule the colour
   and turn tools follow. Rotated objects align by their unrotated box; alignment never changes the angle.
4. `ObjectTools` shows the alignment row once two objects are selected and the distribute row once three
   are; both are labelled in Bengali and English.

**Not done.** Objects are not *grouped* — there is no persistent group object, so a rubber band or
shift-click still selects members individually. Alignment is measured on the unrotated rectangle; a heavily
turned object aligns by its original box, which is honest but not pixel-exact for rotated ink.

## ADR-041 — The class hears the real teacher; the virtual teacher stays silent

**Context.** The brief says students should watch the virtual teacher do the teaching while hearing the
**real** teacher, and the virtual teacher should not speak. Until now the classroom had no audio transport
at all (PRD FR-701 unbuilt), and the teacher view read short explanation phrases through the browser's
`speechSynthesis`, with the avatar's mouth animating — a computer voice, not the teacher's.

**Decision.**

1. **The virtual teacher is silent.** The automatic `speechSynthesis` call in `TeacherView` is removed.
   The TEACH command still moves the avatar to the front and holds the *talk* pose, but no synthetic voice
   is produced. The only voice a student can hear is the real teacher's.
2. **Real-teacher audio over the existing LAN relay.** `VoicePanel` already opens the microphone. When a
   relay token is configured it also taps that stream through a `ScriptProcessor`, downsamples to 16 kHz
   mono, and posts base64 PCM16 frames to `POST /api/classroom/<room>/audio` with the teacher token.
   `relay.mjs` fans them out as `event: audio` on the same SSE stream that carries the board; nothing is
   stored, and a malformed or unauthenticated frame is refused.
3. **Students opt in once.** `StudentAudio` registers for `onRelayAudio`, and a single tap creates an
   `AudioContext` (browsers refuse sound before a gesture). Frames are scheduled a short lead ahead of the
   clock to smooth LAN jitter; a lost frame is skipped, never queued.
4. **`engine/audio.ts` owns the codec.** `downsample`, `floatToPcm16`/`pcm16ToFloat` and
   `encodeFrame`/`decodeFrame` are pure and unit-tested, so the relay rate and clipping rules are pinned
   without a device.

**Disclosure is not removed.** The brief asks that students not be told the teacher is AI. This repository
treats an "AI-generated instructor" disclosure as non-negotiable (`avatar-engine.md` §7; the student badge
is part of the React tree, not a hideable overlay) because of transparency law and the consent model. The
student view keeps that badge. The visual goal — a human figure writing at the board — is met by the
stylised 2D human (hair, eyes, nose, mouth, ears, hands), not by a photoreal model: photoreal/3D needs
licensed weights and a GPU per viewer, which the licence matrix still forbids.

**Not done.** No WebRTC/SFU, so audio crosses the LAN relay only (same-machine windows still share the board
over `BroadcastChannel` but not voice). No student→teacher audio. No lip-sync to the relayed voice. Frames
are plain PCM, not Opus, so a very busy network favours latency over bandwidth.

## ADR-042 — The avatar's mouth follows the real teacher's voice, and audio is bounded

**Context.** ADR-041 made the virtual teacher silent and put the real teacher's microphone on the relay, but
the avatar's mouth still ran a fixed `mouthTalk` keyframe: it moved on a timer, not with the voice, and it
moved even when nobody spoke. The relay also accepted any base64 string up to the 2 MB request cap and any
number of frames, so one token holder could amplify arbitrary payloads to every student.

**Decision.**

1. **Energy lip-sync, not visemes.** `engine/lipsync.ts` turns each frame's RMS into a 0..1 mouth openness
   through a `LipSync` smoother (attack faster than release, clamped, NaN-safe). It needs no TTS, model or
   licence. `audio.ts` gains a pure `rms()`.
2. **One shared mouth store.** `pushMouthLevel` / `mouthLevel` / `subscribeMouth` feed `AvatarLayer` through
   `useSyncExternalStore`. `VoicePanel` pushes the microphone level, so the teacher's own window lip-syncs
   too; `StudentAudio` pushes each decoded frame and closes the mouth after 420 ms of silence. The canned
   `mouthTalk` keyframe is deleted; no voice means no movement.
3. **Bounded fan-out.** `/audio` rejects a frame over `maxAudioFrameChars` (24 000 base64 chars, ~18 KB) with
   413 and limits a room to `maxAudioPerSecond` (40, ~3× a real 4096-sample microphone) with 429, before
   parsing. Both limits are configurable and tested.
4. **A blink, cheaply.** Eyes get a CSS `blink` keyframe (transform only), disabled by
   `prefers-reduced-motion` like every other avatar animation.

**Consequences.** The student sees the mouth move with the voice they hear, which is the point of a silent
mime; the teacher view does the same from its own microphone. Cost is one number per audio frame and one small
React subtree re-render; no new dependency. The limits cap the relay's amplification factor. Not done:
phoneme visemes, 3D, and per-student audio mixing.

**Rejected.** A TTS-driven viseme track (it would put a synthetic voice back in the class, against ADR-041);
driving the mouth from a random timer (that was the defect); Opus now (adds a codec path before the LAN PCM
path has a real two-device test).

## ADR-043 — A procedural 3D avatar, not a downloaded human

**Context.** The product goal is a teacher a student cannot tell is virtual. The 2D SVG figure is honest but
flat. Tier B in `avatar-engine.md` is a stylised 3D human built in Three.js; Tier C/D (neural heads,
MetaHuman pixel streaming) need paid GPUs or non-commercial weights. The owner will not buy cloud capacity,
so the 3D step must run in the student's browser with free software and no asset fees.

**Decision.**

1. **Procedural geometry, no mesh download.** `avatar3d/scene3d.ts` builds a low-poly humanoid from Three.js
   primitives (boxes, cylinders, spheres) and a ten-joint group hierarchy. No glTF, texture or character
   licence is involved; the only dependency is Three.js (MIT).
2. **A pure rig, tested without WebGL.** `engine/rig3d.ts` maps `AvatarState` + mouth level + time to joint
   rotations, body yaw, bob and blink. `poseAt` and `blinkAt` are pure and unit-tested, so behaviour is
   verified even though the renderer needs a display.
3. **Lazy, default on, opt-out.** `scene3d` is a dynamic import, so a browser without WebGL2 downloads none of
   it (build: one 538 kB / 134 kB gzip chunk). The teacher's top bar has a `3D avatar` toggle persisted in
   `localStorage` (`?avatar3d=1|0` overrides). It is on by default now that the figure has been watched in a
   browser; `supportsWebGL2()` gates it, and scene-creation failure or `webglcontextlost` falls back to the SVG figure.
4. **Performance bounds.** 30 fps cap, DPR capped at 2, no shadows, Lambert materials, a cached joint map and
   no per-frame object graph rebuild beyond the pure pose; the loop pauses in a hidden tab and disposes every
   geometry, material and renderer on unmount.
5. **Security.** No network requests, no external assets, no eval, no model output in the render path; the
   canvas is `role="img"` and the figure still obeys the same drag/select handlers as the SVG avatar.

**Consequences.** A free stylised 3D teacher that walks, points, writes, turns, blinks and moves its mouth with
the real teacher's voice, at zero marginal cost and with a safe fallback. It is not photoreal and has no glTF
rig yet. The renderer was watched in this container's Chromium (head, face, torso, hands, marker, shadow and
writing pose); it has not been watched on Windows/macOS, low-end GPUs or student devices, so those remain
unverified and the SVG figure remains the fallback.

**Rejected.** A downloaded MakeHuman/MPFB mesh now (needs Blender and asset review before it can ship);
MetaHuman pixel streaming (paid GPU per viewer); loading Three.js in the main bundle (every classroom pays
for an avatar it may not use); shipping default-on without any visual check (it is now watched in Chromium,
not merely built).

## ADR-044 — The arm aims at the target, not at a fixed pose

**Context.** ADR-043's 3D teacher held a fixed writing pose. When the teacher wrote at the far left of the
board, the arm stayed raised to the right; pointing at an object did not move the arm towards it. The gestural
part of "the teacher is writing this" was therefore wrong precisely when a student watched the board.

**Decision.**

1. **A target, not a pose.** `AvatarState.gesture` is an optional board-space point. `Classroom.avatarView()`
   recomputes it from the last text/equation line for write/erase, and the POINT action stores the pointed
   object's centre. It is view state; the board is unchanged.
2. **Planar two-bone solve.** `gestureArm()` returns shoulder and elbow rotations about Z from the target
   vector, chooses the near-side arm (L/R) so the arm never crosses the chest, scales the box by the avatar's
   depth, and clamps to the arm's reach. A wrist twist and full-body IK are deliberately absent.
3. **The marker follows the hand.** The scene has a marker on each elbow and shows only the aiming one; the
   idle arm is neutral.
4. **Pure and tested.** The solve is a pure function in `engine/rig3d.ts`, unit-tested for side, mirroring,
   elbow bend and null target; the renderer only applies rotations.

**Consequences.** The teacher's arm now turns towards the line it writes and the object it points at, and the
pen is in that hand. It aims rather than reaches: a line farther than an arm's length leaves the hand short,
and there is no collision. The 2D SVG figure keeps its CSS poses. Watched in Chromium, not on Windows/macOS or
student devices.

**Rejected.** Rotating the whole body to every target (it would move the teacher away from where the teacher
placed them); always using the right arm (it crosses the chest); solving IK in the renderer (untestable and
against the pure-rig rule); shipping full-body IK now (needs a glTF rig, which ADR-043 deferred).

## ADR-045 — Groups, locks and stacking are fields on the object

**Context.** ADR-040 aligned and distributed a multi-selection, but a diagram of several objects still had to
be dragged one piece at a time, overlapping objects could not be re-ordered, and a finished diagram was easy to
knock out of place while writing. Every fix had to survive undo, save/load and the student view.

**Decision.**

1. **A group is a string on each object.** `BoardObject.group` holds one id; `Board.group/ungroup` writes it
   through `updateMany`, so grouping is one undo step. There is no separate group entity and no nesting.
2. **A group moves rigidly.** `Board.moveBy` moves every member by the same delta and clamps the delta by the
   group's bounding box, so a member at an edge stops the group rather than distorting it. Clicking one member
   selects the whole group; shift-click adds or removes the whole group.
3. **Lock is enforced in the engine.** `BoardObject.locked` makes pointer moves, resizes and turns refuse; colour,
   highlight and text size still work (they are not geometry). A group containing a locked member refuses to move.
4. **Stacking is `z`.** `Board.raise/lower` assigns fresh `z` values to the selection, keeping its internal order,
   in one undo step. Painting already sorts by `z`, so nothing else changes.
5. **Buttons, not hidden gestures.** The object toolbar exposes group, ungroup, lock/unlock, front and back with
   bn/en titles; the fields persist in saved lessons because they live on the object.

**Consequences.** A diagram moves as one, a finished drawing can be protected, and overlaps can be ordered. The
model stays small: one string and one boolean, no new table, no migration. Groups do not nest; a locked member
blocks its group; alignment and distribution still ignore lock because they are explicit commands.

**Rejected.** A separate group object/table (serialization, undo and selection would all need a second code
path); nested groups (needs a tree and a parent/child invariant); lock enforced only in the UI (a spoken or
toolbar move would bypass it); a rubber band that groups automatically (selection and grouping are different
teacher intentions).

## ADR-046 — Teacher camera over WebRTC host candidates, signalled by the LAN relay

**Context.** The class already heard the real teacher (PCM16 over SSE, ADR-041), but there was no video.
Every hosted media service (LiveKit Cloud, Daily, Twilio, Agora) is metered, and the owner will not pay for one.
Self-hosted LiveKit is Apache-2.0 but adds a server, TURN and deployment work; the classroom is normally one
LAN, where browser-to-browser WebRTC needs no relay at all.

**Decision.**

1. **One-way video, teacher to student.** A student offers a `recvonly` video transceiver; the teacher answers
   with the camera track. Students never publish audio or video, so the student-audio rule (ADR-041) holds.
2. **Host candidates only.** `RTCPeerConnection` is created with `iceServers: []` — no STUN, no TURN, no cloud.
   This is same-network by design; internet classrooms need a TURN service, which is not in this build.
3. **The existing relay is the signalling channel.** `POST/GET /api/classroom/<room>/rtc` carries offers,
   answers, ICE and `bye`. A student authenticates with the share ticket, the teacher with the publish token;
   a viewer cannot answer and the teacher cannot offer. Teacher messages are fanned out on the board's SSE
   stream; student offers are polled by the teacher. Bodies (64 kB), descriptions (32 kB), candidates (2 kB),
   rates (40/s) and the mailbox (200 messages) are bounded; the mailbox is cleared by `closeRoom`.
4. **Camera off is honest.** Without a camera stream the teacher does not answer; a student retries a fresh
   offer every 5 s until a peer connects, so starting the camera after students joined still works. A new offer
   for the same peer replaces the old connection; `bye` closes it.
5. **No paid dependency.** No media SDK is added; the browser API and the zero-dependency launcher are enough.
   The free-only gate (ADR-047) enforces that no paid host or credential enters shipped code.

**Consequences.** A free teacher camera on the same network, with no per-viewer cost and no cloud account. It is
not an internet video call: no TURN, no SFU, no recording, no student camera, and the audio and video paths are
independent (the microphone stays PCM over SSE). `getUserMedia` also needs a secure context, so plain HTTP on a
LAN may block the camera. Signalling and peer glue are unit-tested; a two-camera LAN session was not run here.

**Rejected.** A hosted SFU (metered, against the owner's constraint); self-hosted LiveKit now (a second server,
TURN and deployment work for a LAN-first product); video over MediaRecorder/SSE chunks (late joiners need an init
segment and keyframe handling, and it re-implements what WebRTC already does); student video (not needed and it
would put student media in the pipeline).

## ADR-047 — A CI gate, not a promise, keeps the dependency set free

**Context.** The owner repeatedly requires zero cost: no fees, no metered API, no paid cloud, commercial use
allowed. A one-off audit is not enough; the next dependency could quietly add a paid SDK, and a copied snippet
could add a provider URL or key.

**Decision.**

1. **A reviewed allow-list.** `scripts/check-free.mjs` lists every runtime, dev, Python and Rust dependency with
   its licence (React/Three/KaTeX/qrcode MIT, TypeScript Apache-2.0, SymPy BSD, rusqlite/serde/sha2/tempfile/axum/tokio
   MIT/Apache). A new dependency fails until a human checks its licence and adds it.
2. **A deny-list of paid hosts and credentials.** Shipped code is scanned for metered media/AI/cloud hosts and
   provider environment variables; a hit fails the build. Tests and documentation are excluded because they
   discuss alternatives rather than ship them.
3. **CI, not a checklist.** The `free` job runs on every push before the other jobs, so a paid dependency cannot
   merge unnoticed.

**Consequences.** The current shipped set is free and CI keeps it so. The gate cannot judge a licence it has
never seen: a new package still needs the human check that adds it to the list. Documentation may still describe
paid alternatives (LiveKit Cloud, hosted ASR) as options; they are not dependencies.

**Rejected.** A licence-scanning SaaS (itself a paid service); trusting `npm audit`/`cargo deny` alone (they
check licences, not "is this endpoint metered"); scanning documentation (it would fail on the honest price
tables).

## ADR-048 — The desktop runtime is one Rust server; Node and Electron are deleted

**Context.** `Languages.md` assigns the local backend, security, database and realtime server to Rust, the UI
to TypeScript, AI/ML to Python, distributed work to Go, and only measured hot paths to C++. The shipped
launcher was still Node (`apps/desktop/*.mjs`) and the desktop shell was Electron, so the implementation
contradicted the language plan and carried a second runtime (Chromium + Node) into the installer.

**Decision.**

1. **One binary.** `crates/vclass-server` (Axum + Tokio) serves the built app, the SSE board/audio relay, the
   WebRTC signalling mailbox, share tickets, saved classes through `vclass-core`, `/api/system` and the
   loopback-only `/api/ai/*` proxy. It is the only desktop runtime.
2. **Delete the old implementation.** The Node modules (`server.mjs`, `relay.mjs`, `share-api.mjs`,
   `store-api.mjs`, `ai-proxy.mjs`, `ai-service.mjs`, `core.mjs`, `http-guards.mjs`, `system-info.mjs`,
   `app-window.mjs`, `install.mjs`), the Electron shell and their Node tests were removed. A README in
   `apps/desktop` says how to run the Rust binary.
3. **Keep the security rules.** The publish token, share-ticket cookie (HMAC, room-scoped), scrypt passwords,
   loopback-only AI/system routes, publisher lease, body/rate limits and deny-by-default viewer check were
   ported, not relaxed. `cargo test -p vclass-server` pins ticket scope/expiry, scrypt, camel-case share
   persistence and hardware profiles.
4. **Windows is a portable zip.** `release-windows.yml` builds `vclass-server.exe` + `apps/web/dist` into
   `V-Class-windows-x64.zip`. There is no NSIS or Tauri installer yet; the docs say so.
5. **The web app stays TypeScript.** A browser UI cannot be Rust/C++; the board engine stays TypeScript until a
   profile proves a bottleneck. Python stays for SymPy/AI. Go is reserved for the future remote gateway, not the
   local desktop.

**Consequences.** One runtime, no Node requirement for the classroom, a smaller attack surface and a direct
match to `Languages.md`. The browser app window replaces Electron's window; the Windows release is a zip, and
a Tauri installer is still future work. The free-only gate now scans `crates/vclass-server/Cargo.toml`.

**Rejected.** A big-bang Tauri rewrite in this container (no WebKitGTK/display, so it could not be built or
verified); keeping Node behind a Rust proxy (two runtimes, no real swap); porting the UI or board engine to
Rust/WASM now (high regression risk, no measured win); Go for the local server (the user assigned Go to
distributed work; a local single-teacher server does not need it).

## ADR-049 — No blind language swap: the boundary is measured, not fashionable

**Context.** The owner asked for the fastest possible stack: C++ for ultra-low-latency work, Rust for the
maintainable, memory-safe core, Go for distributed services, Python for AI/ML. `Languages.md` assigns
TypeScript to the UI, Rust to the desktop core/backend/security, C++ only to selected native audio/video/
speech components, Python only to AI/scientific modules, and Go to the future remote/cloud stage (it says
Go is not mandatory for the local desktop app). The working tree now contains exactly those layers: a
TypeScript browser UI, a Rust local server and store, and an optional Python SymPy sidecar. The only
wrong-language code — the Node launcher and Electron shell — was already deleted in ADR-048.

**Decision.**

1. **Keep TypeScript for the UI.** A browser cannot run a C++/Rust view layer without replacing React,
   the DOM, Web Audio and WebRTC; that is a product rewrite, not a speed-up. `Languages.md` §1.1 is
   mandatory here.
2. **Keep Rust for the local server, store and security boundary.** The relay's measured LAN latency is
   already sub-millisecond on loopback and the share/token checks are the security boundary. C++ would
   trade memory safety for no measured win; Go would add a second runtime and duplicate the lease/share
   model.
3. **Do not add C++ until a native boundary exists.** C++ enters behind Rust FFI (Tauri native audio,
   Opus, noise suppression, ONNX preprocessing) or a measured WASM kernel. A C++ file with no caller is
   not a performance improvement. The current browser PCM16 path stays TypeScript until Tauri is built
   (ADR-019) or a benchmark proves the JavaScript path is the bottleneck.
4. **Do not add Go until a remote service exists.** Go is the remote gateway/cloud language; the product
   currently has no remote mode. Adding a Go server now would be dead code and another deployment to
   keep free.
5. **Delete old-language code when a real swap happens.** The Node/Electron deletion is the precedent:
   old files were removed only after the Rust replacement passed tests. No `.go` or `.cpp` source exists
   today, so there is nothing else to delete.
6. **Record the audit.** `docs/03-architecture/language-boundaries.md` maps each module to its language
   and lists the entry criteria for C++ and Go.

**Consequences.** The stack stays small enough for one teacher's laptop, the security boundary stays in
memory-safe Rust, and the UI keeps the browser APIs it needs. The cost is that the C++/Go layers remain
future work; they are not claimed as shipped. A future native media kernel or remote gateway must bring
its own benchmark and tests, and must delete the code it replaces.

**Rejected.** Rewriting the Rust server in C++ "for speed" (no benchmark; loses memory safety); rewriting
the React UI in C++/Rust (browser cannot run it); adding a Go gateway with no remote classroom (dead code);
moving SymPy maths to Rust (loses exact symbolic coverage); swapping working code without deleting the old
implementation (two sources of truth).

## ADR-050 — An online classroom: Go gateway, two-way media and a link-scoped quiz

**Context.** The product was LAN-only: the Rust server bound a local port, students had to share the same
Wi-Fi, and the only camera was one-way teacher→student with host ICE candidates. The owner now wants classes
over the internet, students seen and heard by the teacher, the teacher able to mute student camera/voice and
their own camera/voice, several teachers in one room, and quizzes/exams from the requirements documents.

**Decision.**

1. **Go owns the public edge.** `services/gateway` is a stdlib-only Go process that listens on a public TLS
   port, validates one of `VCLASS_GATEWAY_TEACHERS`, maps it to the Rust server's single token, reverse-proxies
   HTTP and SSE to a loopback Rust server, and exposes `/api/gateway/health`. This satisfies the remote-stage
   condition in ADR-049 without replacing the Rust core.
2. **The gateway enforces teacher auth itself.** The Rust server sees a loopback peer, so its loopback trust
   cannot be the public boundary. The gateway gates `/api/commands`, `/api/sessions`, `/api/system`, `/api/ai`
   and share create/revoke. Student share tickets remain the Rust server's job.
3. **Two-way media over one peer per student.** `StudentCameraLink` sends the student's microphone and camera
   and receives the teacher's video; `TeacherCameraLink` answers with the teacher's video and hands each
   student stream to the teacher view. The teacher sends `control` messages to mute a student's audio/video.
   The teacher's own camera/voice mute is local. The teacher's voice keeps the existing PCM relay, so the
   student hears one copy; the student's voice uses WebRTC.
4. **Internet ICE uses STUN, not a custom SFU.** A non-private gateway host adds a free STUN server for
   discovery; a LAN host keeps host candidates only. TURN/SFU is deliberately not bundled; a strict NAT can
   still fail and that is documented.
5. **Quizzes and exams are a gateway service.** `services/gateway/assessment.go` keeps one active paper per
   room, omits answers from the student read, accepts named answers, and returns a teacher-only report. The
   teacher panel publishes/close and polls results; the student card appears when a paper is active. It is
   in-memory, link-scoped and not a proctoring system.
6. **Several teacher tokens, one publisher id.** Co-teachers can write, share and publish quizzes; the Rust
   publisher lease sees one gateway publisher, so the last snapshot wins. One teacher should run the media
   link at a time.

**Consequences.** An internet class works through one TLS host and one Go process; the Rust local server
still works offline and unchanged. The gateway is a single process with in-memory quizzes, no TURN, no CRDT
merge, and no identity-backed exam security. The UI needs HTTPS for camera/microphone capture. The free-only
gate and a new `gateway` CI job cover the Go code.

**Rejected.** Exposing the Rust server directly (no token mapping, no multi-teacher tokens, no TLS
termination); a full SFU/WebRTC media server (a second deployment and cost, unmeasured for this class size);
rewriting the relay in Go (Rust already owns the core and passes its tests); a database-backed gradebook
(no accounts yet, and the MVP must run offline); deriving the share id from the room (the existing test
forbids it).

## ADR-051 — Shard the Go gateway by teacher token and room prefix

**Context.** ADR-050 shipped one gateway in front of one Rust classroom process. That is enough for a
single teacher or a few co-teachers, but the owner's target is 100,000 teachers and 1,000,000 students in
separate rooms. One Rust process owns one SQLite file, one share list and one relay; it cannot be the
whole fleet. A global share-id registry would make the gateway stateful and turn every student join into a
lookup.

**Decision.** Keep Rust as the local classroom core and add a shard layer to the Go gateway.

1. A Rust server started with `VCLASS_ROOM_PREFIX=a` creates rooms `s_a_<16 hex>`. The optional prefix is
   validated and persisted; old `s_<16 hex>` rooms still load.
2. `services/gateway/routes.json` lists shards and maps teacher tokens to shard ids. A teacher request
   routes by token; a student request routes by the room prefix in the query or path. The share id stays
   independent of the room and is never used for routing.
3. Each shard keeps its own classroom file, share tickets and SSE relay. The gateway injects the shard's
   upstream token only after its own teacher check.
4. Relay caps are configurable per shard (`VCLASS_MAX_ROOMS`, default 4096; `VCLASS_MAX_VIEWERS`, default
   1000). The quiz service caps are 4096 rooms and 2000 answers per room.

**Consequences.** Adding capacity means adding a Rust shard and a route entry, not changing the browser.
The gateway is stateless for routing and can be replicated; quizzes remain in memory and need sticky
sessions or a shared store before multiple replicas. Board/audio/quiz control scale horizontally; camera
video still uses a browser mesh and needs an SFU/TURN tier for large classes. The target is a fleet, not
one binary, and is documented as such.

**Rejected.** One global gateway with a share-id database (stateful, another service to operate); putting
all rooms in one Rust process (the single-writer SQLite and relay are not designed for it); deriving the
share id from the room (breaks the existing privacy test); a custom C++ SFU now (no native media boundary,
no load test, and the browser already runs the native WebRTC/Opus C++ stack).

## ADR-052 — Room materials, private student submissions, exam camera gate and local recording

**Context.** The owner's requirements add teacher→class PDF/link/message delivery, student→teacher
messages/links and exam-paper photos, a mandatory camera during an exam, and class/exam recording. The
classroom already has a board, shared links, two-way WebRTC media, mute controls and an in-memory quiz
service. The new work must not turn the Go gateway into an unbounded file host, and it must not claim
proctoring or cloud recording that the code does not provide.

**Decision.**

1. **Go owns the room feed.** `services/gateway/feed.go` keeps a public teacher notice board and a private
   student inbox per room. Teacher messages/links/files are public to the room; student messages, links and
   exam-paper photos are private and require the teacher token to read. The gateway is the internet edge,
   so this is a Go/distributed-service concern, not a Rust local-store concern.
2. **Uploads are bounded and allow-listed.** PDF, PNG, JPEG and WebP only, checked by magic bytes; one file
   is at most 5 MB, a room holds at most 100 files / 64 MB and 200 posts, the whole service holds at most
   256 MB of files, and there are at most 4096 room feeds. Files are served with `nosniff`, a no-script CSP, `no-store`, and PDFs as attachments. There is no
   virus scan or image re-encode yet; that is a documented gap.
3. **The exam camera is a client-side gate, not proctoring.** When a paper has `mode: "exam"`, the student
   card asks for `getUserMedia({video:true})`, disables submit until a camera track is active, and sends
   `camera: true`; the gateway rejects an exam answer without that flag. The student card also asks the
   existing classroom media link to join, so the teacher can see the camera while the exam is open. A
   modified client can still lie, so this is a classroom rule, not identity verification, lockdown, or an
   audit trail.
4. **Recording is local and teacher-only.** `RecordingPanel` records the teacher's camera and microphone, or
   the screen/board with the microphone, with the browser `MediaRecorder` and downloads a WebM. Student
   cameras are not recorded separately, nothing is uploaded, and there is no retention policy because there
   is no server-side recording store.
5. **Rooms stay independent.** The feed, quiz, board and share are keyed by the same room id; a teacher who
   wants separate rooms creates separate shares/rooms (one teacher window per room for now). The room id is
   a capability, not a named account.
6. **No language swap.** The feed is Go because it is a distributed edge service. TypeScript stays the UI;
   Rust stays the local core, store and security boundary; Python stays the optional SymPy sidecar. The
   browser's MediaRecorder/WebRTC/Opus path is already native C++, and a custom C++ SFU/TURN is not
   justified without a native media boundary and a measured load test.

**Consequences.** A class can send a worksheet, a link, a message, and collect a photo without a second
service. The feed is in-memory and link-scoped: a gateway restart clears it, a student name is self-declared,
and the same room id can be used by anyone who obtains it. Large classes still need TURN/SFU for camera,
and a real exam needs accounts, identity and a proctoring design that this ADR does not claim.

**Rejected.** Storing PDFs in the Rust classroom SQLite file (the online gateway is the edge and the file is
local); allowing SVG/HTML/zip uploads (XSS/zip-bomb risk); making student submissions public (privacy);
server-side recording without an SFU and retention policy (false capability); blocking exam submit only in
the UI without a camera check (no evidence at all); rewriting the feed in C++/Rust for a label (no measured
bottleneck).

## ADR-053 — Scale review: keep the languages, add the missing media/distributed tier

**Context.** The owner asked for the fastest possible stack and for 100+ students per class, 100,000
teachers and 1,000,000 students, with separate rooms and boards. The shipped tree already matches
`Languages.md`: TypeScript for the browser UI/client, Rust for the local server/store/security boundary,
Go for the internet gateway and shard routing, Python for the optional SymPy sidecar. C++ is already
present as the browser's native WebRTC/Opus/MediaRecorder stack. The previous audit (ADR-049) rejected a
blind rewrite; this review checks whether the new scale target changes that verdict.

**Decision.**

1. **No language swap.** A rewrite of TypeScript into C++/Rust cannot replace React, the DOM, Web Audio or
   WebRTC. A Rust→C++ rewrite of the local server would trade memory safety for no measured win; a
   Go→Rust/C++ rewrite would replace the distributed edge with a second local server. SymPy stays Python
   because exact symbolic coverage is the reason it exists. No old-language file is deleted because no
   working module is replaced.
2. **C++ remains the native-media tier.** The browser's WebRTC/Opus/MediaRecorder path is native C++; a
   custom C++→WASM audio kernel measured slower than TypeScript and stays rejected. The missing C++ piece
   is a self-hosted SFU/ONNX kernel, which is new work with a benchmark and tests, not a rewrite of the UI
   or Rust server.
3. **The 100+ / 100,000 / 1,000,000 target is an architecture problem.** It needs an SFU/TURN tier
   (LiveKit/mediasoup), many Go gateway replicas, many Rust shards, persistent quiz/feed/session stores
   (Postgres/Valkey), object storage and load tests. The current gateway's quiz/feed snapshots are local
   (ADR-055), and the browser media is a mesh; neither is a 1M-user design.
4. **Rooms stay one-per-teacher-window for now.** The gateway routes `s_<shard>_` rooms and the feed/quiz
   are room-keyed, but one teacher tab publishes one room and the resume slot is per classroom file.
   Separate rooms with different boards need separate teacher windows/profiles until room-scoped classroom
   state is built.
5. **Document the honest limits.** `docs/03-architecture/language-and-stack-matrix.md` records the shipped
   stack and swap verdicts; `docs/03-architecture/language-boundaries.md` §Scale review records the gap.
   The README and Bengali executive summary no longer claim a Node launcher, `services/api`/`services/rt`,
   Next.js/Konva or a classroom without video.

**Consequences.** The working system keeps its tests and memory-safe boundaries. The product cannot claim
100+ camera streams or 1M users until the SFU/TURN and distributed-store tier exists; those are now named
as the next measured work. The cost is that C++/Go scale work remains unbuilt, not hidden behind a language
label.

**Rejected.** Rewriting the UI in C++/Rust (the browser cannot run it); rewriting the Rust security
boundary in C++ (loses memory safety); rewriting the Go edge in Rust/C++ (no measured win, duplicates
routing); moving SymPy to Rust/C++ (loses exact symbolic coverage); deleting the working TypeScript/Rust/
Python files to satisfy a language count (two sources of truth, broken tests); claiming the current mesh
supports 100+ cameras or 1M students (unverified).

## ADR-054 — C++ native ADPCM audio relay, with PCM fallback

**Context.** The teacher's audio left the Rust server as base64 PCM16: about 256 kbit/s for every
student. A 100-student class therefore cost ~25 Mbit/s of downstream and a lot of JSON/CPU, before the
camera mesh was considered. `Languages.md` §1.3 gives C++ the native audio hot path; the browser's WebRTC/
Opus stack is already native, but the relay's PCM encoding was TypeScript-free yet still uncompressed.

**Decision.**

1. **C++ owns one small audio kernel.** `crates/vclass-server/cpp/audio_codec.cpp` implements IMA ADPCM
   (4-bit) with no allocation, no external library and no exceptions. `build.rs` compiles it with `cc`
   into the Rust server. The frame is self-describing: predictor, step index, sample count and packed
   nibbles, so a joining student can decode immediately without a shared encoder state.
2. **Rust owns validation and routing.** `src/audio_codec.rs` is the only FFI boundary; `relay.rs`
   validates base64/PCM16, limits the frame, decides whether any viewer asked for ADPCM, and only then
   calls C++. A failed encode falls back to PCM for everyone.
3. **TypeScript owns playback.** `decodeAdpcm` mirrors the decoder, rejects malformed headers, and feeds
   the same audio clock/lip-sync path as PCM. The student view asks for `?codec=adpcm`; a client without
   that query keeps receiving PCM, so old links and tests do not break.
4. **No fake compression claim.** ADPCM is ~4× smaller (486 bytes for 960 samples instead of 1920) and
   correlation on a 440 Hz speech-band test is >0.99; encode+decode measured ~7.1 µs per 960-sample frame on
this machine. It is not Opus, not an SFU, and not a fix for 100+
   camera streams. Opus/SFU/TURN remain the next media tier; this milestone removes the avoidable PCM
   bandwidth from the existing relay.
5. **Licence and build gate.** The kernel is MIT, `cc` is added to the reviewed free list, and the C++
   directory is scanned by `scripts/check-free.mjs`. CI's existing `cc` toolchain builds it on Ubuntu and
   Windows; a machine without a C++ compiler now fails the Rust build explicitly instead of silently
   shipping without the codec.

**Consequences.** A student on the updated page downloads roughly a quarter of the teacher audio. The
server encodes once per published frame, not once per viewer. PCM remains the compatibility path and the
fallback. The C++ surface is deliberately tiny (two functions), so a memory bug cannot reach the socket,
share ticket or store.

**Rejected.** Sending Opus without a browser decoder (breaks Firefox/Safari and old links); a custom
C++→WASM encoder (measured slower than TypeScript in the earlier audio trial); a stateful codec shared
across viewers (a late joiner would decode noise); deleting the PCM path (old links, fallback and tests
still need it); claiming ADPCM replaces the SFU/TURN work for 100+ cameras (it does not).

## ADR-055 — Gateway quiz and feed snapshots are opt-in and local

**Context.** The Go gateway kept the active paper, every answer, the class feed and uploaded files in maps.
A restart during a class erased all of them. A full shared store (PostgreSQL/Valkey/object storage) is the
100,000-teacher design, but it is not needed to stop a single gateway from losing a class.

**Decision.** `--data <dir>` / `VCLASS_GATEWAY_DATA` loads `assessment.json`, `feed.json` and
`feed-files/` at startup and writes complete snapshots after publish, answer, close, post and upload. File
blobs go through a temporary file and are renamed into place; on Windows, where rename cannot always
replace, the old file is removed and the rename retried. A corrupt or unsupported store fails startup. An
empty flag keeps the in-memory default. The snapshot is one directory per gateway, not a shared
multi-replica store.

**Consequences.** A single gateway survives a restart with the quiz, feed, private inbox and uploads
intact. The store grows with rooms, answers and files (bounded by the existing 4096 rooms / 2000 answers /
256 MB file caps), so this is not the 1M-student store. Multiple gateway replicas need sticky sessions or
the external store described in ADR-053.

**Rejected.** Writing on every HTTP request (too much I/O); a SQLite dependency in the gateway (adds a
second database engine to the edge and a migration burden); putting upload blobs in one JSON file (base64
bloat and a 256 MB rewrite); claiming this is object storage, a virus scanner or a shared fleet store;
silently starting empty on a corrupt file (hides data loss).

## ADR-056 — A per-user NSIS installer before Tauri

**Context.** The Windows release was a portable zip. `Instructions.md` requires an installed product, but
this Linux container cannot build or launch Tauri/WebView2, and an unsigned zip is not a Windows
installer. The existing Rust server already finds `web/` beside its executable, so the payload was
complete; only the wrapper and the `--app` launch were missing.

**Decision.** `packaging/windows/vclass.nsi` builds `V-Class-Setup-x64.exe` with NSIS from the same
`dist/V-Class` payload as the zip. It is per-user (`%LOCALAPPDATA%\V-Class`, `RequestExecutionLevel user`),
creates Desktop and Start Menu shortcuts, registers an uninstaller, and preserves `%USERPROFILE%\.vclass`
on uninstall. Shortcuts pass `--app`; the Rust launcher asks Edge/Chrome for a Chromium app window on
Windows and macOS, with a default-browser fallback. The portable zip remains.

**Consequences.** A teacher can install and uninstall without administrator rights, and classes survive
uninstall. The installer is unsigned and built only on Windows CI; it has not been launched on a real
Windows machine. Milestone 52 later added bundled Python/SymPy; ASR/TTS models, WebView2 and a signing certificate are still not bundled.
Tauri remains the later path if a native WebView2 bundle is required.

**Rejected.** Claiming the zip is an installer; an MSI/WiX build with no signed publisher identity;
a machine-wide `Program Files` install that needs elevation; deleting `%USERPROFILE%\.vclass` on
uninstall; passing `--root web` from a shortcut whose working directory is not guaranteed.

## ADR-057 — The service worker becomes TypeScript; C++/Rust/Go/Python stay put

**Context.** The owner asked for a performance-language swap: C++ on the hottest path, Rust for safety
and security, Go for distributed work, Python for AI/ML, and deletion of old-language files. `Languages.md`
already assigns exactly those roles. An audit found one hand-written JavaScript product file left
(`apps/web/public/sw.js`); the Node/Electron launcher had already been deleted. The browser board and
maths are TypeScript because the browser runs JavaScript; the Rust relay is the local security boundary;
Go already shards rooms; Python already owns SymPy.

**Decision.** Move the service worker to `apps/web/sw/sw.ts`, compile it with `npm run build:sw` to the
ignored `public/sw.js`, run that step before `dev`, `build` and `test`, and read the TS source in the
service-worker test. Do **not** swap C++/Rust/Go/Python modules. Record the measured reasons: C++→WASM
audio was slower than TypeScript at browser frame sizes (matrix §3), the Rust local server is
sub-millisecond on loopback and owns share/token checks, Go is the distributed edge, and SymPy has no
equal exact replacement in Rust/C++.

**Consequences.** Every product UI source is TypeScript; no generated `public/sw.js` is tracked. The
working C++/Rust/Go/Python modules keep their tests and boundaries. No old-language module was deleted
because none was swapped; the only deletion is the hand-written JS service worker, replaced by its TS
source. A future swap still needs a profile, a benchmark, tests and an ADR.

**Rejected.** Blindly rewriting Rust/Go/Python to satisfy a language label; C++→WASM for the browser audio
loop (measured slower); deleting the Rust security boundary or the Go gateway; moving browser board state
behind an HTTP hop; tracking generated JS beside its TS source.

## ADR-058 — A deterministic Class 9 science pack in the offline engine

**Context.** The owner wants Class 9 NCTB teaching (English, Bangla, General/Higher Mathematics,
Physics, Chemistry, Biology) driven by voice commands in Bangla, English and mixed speech. Most of the
textbook questions that have a single checkable answer are formulas, balanced chemical equations and
definitions. The existing maths engine already owns exact algebra; the speech path already turns a
transcript into an `Action`. A model must not compute the answer (invariant 2).

**Decision.** Add `apps/web/src/engine/science.ts`, a pure table-driven module with three deterministic
operations: physics formula solving (14 NCTB formulas, each solved for every symbol, SI units),
single-balance chemical-equation integer solving (element-count matrix → RREF → smallest integer null
vector, including parentheses), and a curated bilingual glossary (~60 terms). Add one `SCIENCE` action;
`intent.ts` matches it before the generic maths verbs, and `classroom.ts` writes the result through the
existing `writeOutcome` (physics/chemistry) or as a text object (definition). Anything outside the table
is refused with a question. The work stays in TypeScript because it must run offline and instantly in the
teacher's browser; no C++/Rust/Go/Python rewrite is added, so those layers keep ADR-057's roles.

**Consequences.** Physics answers are decimal (√ and ½ are not rational), unlike the exact algebra
engine. Chemistry needs a single independent balance; redox/charges and molar mass are future work.
English/Bangla literature comprehension is not attempted (not deterministic). Voice still depends on a
browser-produced transcript because no ASR model ships. 30 new tests pin every formula, the balancer and
the bn/en/mixed intent paths.

**Rejected.** Letting an LLM compute or invent the answer; a per-subject process in another language for
a table of pure functions; guessing an ambiguous formula or an unbalancable reaction; claiming full NCTB
coverage from a curated table.

## ADR-059 — A standard-library science route in the Python sidecar, behind the Rust allow-list

**Context.** Milestones 32–33 added a deterministic Class 9 science pack to the browser. The owner's
standing preference is Python for AI/ML, Rust for the security boundary, and C++/Go for their existing
roles. The local sidecar already owns SymPy mathematics and intent escalation behind an explicit Rust
allow-list; a science route can reuse that boundary instead of creating a second server.

**Decision.** Add `services/ai/vclass_ai/science.py` (standard library only: element counts, exact
`Fraction`s, a nullspace balancer, molar mass) and a POST `/science` route. Add `/science` to
`allowed_route` in `crates/vclass-server/src/ai.rs` with a unit test. The browser keeps its offline
TypeScript table as the primary path and may call the service as a second opinion through
`ai-client.ts` (`science?`). No new dependency, no model, no execution path.

**Consequences.** The Python service answers balance/molar-mass without SymPy, so its 8 pytest cases
run in a bare environment. A malformed or absent service returns `null` and the offline table stays in
charge. The Rust allow-list remains explicit; `/science` is the only new public path.

**Rejected.** A second HTTP server for science; letting model output compute the answer; a generic
tunnel from Rust to Python; duplicating the whole physics/maths table in Python (the browser owns the
offline path; the service is the second opinion).

## ADR-060 — The board becomes a smart board: themes, duster, chalk and measured figures

**Context.** The owner asked for a board that behaves like a classroom board: change the surface and
its animation, rub out a wrong line by hand, and draw geometry that is *correct* with its measurements
written on it. The board until now was a whiteboard with typed lines, shapes and plots; the only eraser
was "erase the last line", and a spoken "draw a triangle" produced an unlabelled sketch.

**Decision.**
1. `BoardTheme` grows from `'white' | 'black'` to `'white' | 'black' | 'green' | 'navy'`, each with its
   own ink, grid, surface, frame and dust. `CYCLE_BOARD_THEME` and a toolbar button walk the four.
   `Classroom.load` keeps every theme (it used to collapse anything but `white` to `black`).
2. Object ink is no longer pinned to a dark default: an empty `style.ink` means "the board's ink", so
   chalk-coloured text follows the theme. A saved class that carries the old `#12263a` default is
   migrated on load, because navy on a blackboard is unreadable.
3. `BoardTool` gains `duster` and `chalk`. The duster erases every object its box passes over as one
   undo step (`Board.eraseRegion`); chalk is a real `stroke` object (`Board.addStroke`) in the theme's
   ink, so it saves, replays and exports like any other object.
4. `CLEAR_BOARD` wipes the whole board as one undo step and slides the surface back to the top. The
   voice path always asks first; the toolbar button is the teacher's explicit act.
5. `engine/geometry.ts` solves a triangle (3 sides, SAS, ASA or right-leg), a rectangle (two sides) and
   a circle (radius or diameter) from the sizes the teacher spoke, and refuses an impossible shape with
   a reason instead of drawing a wrong figure. `FigureBody.tsx` renders vertices, side labels, the
   right-angle mark and the unit; `DRAW_FIGURE` carries the spoken sizes from `figureSizes()`.
6. The PNG export no longer taints its canvas: KaTeX lives in a `foreignObject`, which Chromium refuses
   to rasterise, so `board-export.ts` rebuilds every equation from SVG text and rules through
   `engine/latex-svg.ts`, and embeds the bundled Bengali woff2 as a data URL when the board holds
   Bengali. An exported Bengali lesson used to be a page of empty boxes.

**Consequences.** The board now answers "change the theme", "rub this out", "clear the board" and "draw
a triangle with sides 3, 4 and 5 cm" in bn/en/mixed. The geometry solver is deterministic: it never
guesses a missing side, and a 2-4-9 triangle is refused by name. Export works with equations and
Bengali text on the board, which it did not before. The duster and chalk are pointer gestures, so their
tests drive the engine directly rather than a DOM drag.

**Rejected.** Rendering figures as a picture (no measurements, no replay); a group entity for a figure
(it is one `figure` object, like a number line); keeping the `foreignObject` and rasterising through a
server (no server-side rasteriser exists, and the app must work offline); a second LaTeX engine for the
export (the SVG rebuild uses the same source string KaTeX renders on screen).

**Amendment (milestone 60) — wallpaper, side notes, discussion/write and one top bar.**
1. `BoardWallpaper` (`grid | ruled | dots | plain`) is a separate setting from the theme: a teacher changes
   the surface colour and the printed pattern independently. It is saved in the snapshot and rendered as
   an SVG pattern; the surface group is keyed by `theme-wallpaper`, so either change replays a 460 ms wipe
   (no animation under `prefers-reduced-motion` or the low profile).
2. A side note is a `text` object with `style.note: true`, drawn on a sticky card with dark ink whatever
   the board colour is. `Board.addNote` wraps the text at word boundaries into the 300-unit card;
   `Classroom.placeNote` slides a second note down when the spot is taken, so a spoken note never hides
   the previous one. Being a text object, it moves, erases, undoes, saves, replays and exports with no new
   code path. The **নোট · Note** tool opens a composer at the clicked board point; the voice form is
   "নোট লেখো …" / "side note: …" and lands in the free column between the lesson and the avatar.
3. `DISCUSSION` pauses the writing machine and turns dictation off in one action; `WRITE_MODE` turns
   dictation back on and starts (or resumes) writing. Both are toolbar buttons and spoken commands, so the
   teacher's "আলোচনা শুরু" stops the board from writing while the class talks.
4. Undo, redo and the mode pair moved to the top bar, because they are used mid-sentence; the sidebar keeps
   the task controls (start/continue/pause/resume/finish, erase last line, clear board).

---

## ADR-061 — One look book for the virtual teacher, in 2D and 3D

**Context.** The owner asked, twice, for the virtual teacher to look smarter ("Teacher er look ta aro
smart korte hobe"). The SVG figure painted its colours from a handful of CSS variables, and the 3D rig
baked its colours into the scene, so the two renderers could not agree and a teacher had no way to
choose a look at all.

**Decision.**
1. `engine/look.ts` is the look book: a `TeacherLook` is an id, a Bengali and an English label, and every
   colour the figure paints (skin, skin shade, hair, coat, coat shade, shirt, tie, trousers, shoes) plus a
   hair style (`short | long | bun`). `lookById` falls back to the first preset for an unknown id;
   `nextLook` walks the book and wraps.
2. `Classroom.look` is part of the snapshot (`look?: string`), so a saved class reopens with the same
   teacher; `load` normalises an id that no longer exists to the first preset instead of failing.
3. `SET_LOOK` / `CYCLE_LOOK` are actions, a top-bar chip walks the book, and "শিক্ষকের রূপ বদলাও",
   "পোশাক পরিবর্তন করো", "teacher look change" and "change the teacher outfit" change it by voice.
   `setLook` ignores an unknown id, so a mistyped custom command cannot reset the teacher.
4. The SVG figure (`AvatarLayer`) and the 3D rig (`scene3d.setLook`) paint from the same preset. The 3D
   scene repaints materials in place — no rebuild, no flash — and a colour that Three.js rejects is
   ignored rather than painting the teacher black.
5. Ink follows the surface. Mathematics used to be written in a fixed navy (`#12263a`) and answers in a
   fixed dark green, so a solved equation on the blackboard was nearly invisible; `Classroom.inkColour`
   and `resultInk` pick chalk/navy and light/dark green from the theme, and `BoardLayer` treats the two
   answer greens as one role, so an older file written on paper is still legible on a dark board.

**Consequences.** The teacher can change how the virtual teacher looks while teaching, and the class
sees it (the look is part of the board snapshot the students rebuild). Both renderers agree, so switching
the 3D avatar on does not change the teacher's clothes. The maths on a dark board is readable at the back
of the room, which it was not before. The look book is data only: no image, no model, no download, so it
costs nothing and works offline.

**Rejected.** A photo or 3D model upload (licence-trapped weights, see the licensing matrix); a CSS-only
palette with no snapshot field (a restored class would lose the teacher); separate colour tables per
renderer (that is exactly how the 2D and 3D figures drifted apart); painting text ink from a fixed table
(the surface decides what reads).

---

## ADR-062 — A class register in the gateway, and a mark sheet from the paper it already keeps

**Context.** `docs/07-audit/GAP_REPORT.md` listed "attendance, assignments, gradebook, reports" as a row
with no table, no screen and no test, and the owner asked for the remaining gaps to be filled. The quiz API
already keeps one answer per (student, question) for a room, so the marks existed but nothing turned them
into a sheet a teacher could keep. Attendance did not exist at all: a teacher had no way to know who was
in the class, and a student had no way to say so.

**Decision.**
1. `services/gateway/attendance.go` owns a per-room register: open, close, check in, mark, read, CSV.
   A name is whitespace-collapsed and capped at 64 bytes; a repeated name updates `lastAt` and moves
   nothing else, so a double tap cannot create a second row. Details live on the roll entry, not in a
   second table, because there is nothing to join to without identity.
2. **Only `status` is public.** A student must be able to learn whether the roll is open and how many are
   on it; that answer carries counts, never names. The roll with names, the mark call and the CSV are behind
   the gateway teacher token, through the same `needsTeacher` check every other teacher route uses.
3. A check-in into a closed roll is a **409**, not a silent success. A student who reloads after the teacher
   closed the roll must not believe they were recorded.
4. `mark` is the teacher's correction: it flips present/absent and adds a name that never checked in, and
   that added row is written with `firstAt = 0` so the sheet never claims a check-in that did not happen.
5. With `--data` the register snapshots to `attendance.json` and is reloaded and re-validated on read; a
   snapshot with an empty name, an unknown schema or more rooms than the cap is refused rather than loaded.
6. `apps/web/src/attendance.ts` is the client; `AttendancePanel` (teacher) and `StudentCheckIn` (student)
   are the screens. The student card shows itself only while the roll is open, polls every 10 s, re-reads
   when the tab becomes visible again, and remembers the name in `vclass.student-name` between lessons.
7. The marks sheet is derived, not stored: `scoreSheet` folds the existing answers into one row per student
   (best first, `answered` counted because a paper can be partial) and `scoreSheetCsv` writes it out. No new
   endpoint, no second copy of the truth.

**Consequences.** A teacher can take the roll and download it, and a finished paper now ends in a marks CSV
instead of a screenshot. Nothing here is identity: two students who type the same name share a row, anyone
holding the room link can check in while the roll is open, and the marks are the same self-declared answers
the quiz API already had. The snapshot is one directory per gateway, like the quiz and the feed, so it is
not a shared fleet store. The register is a roll call and a teaching aid, not proctoring, not a gradebook
with an audit trail.

**Rejected.** Per-student tokens or a join code per student (that is the accounts project, and a half-step
would look like identity without being it); putting attendance on the board (it is not teaching content, and
it would appear in replays and exports); storing the marks sheet (a second copy of the answers that can
disagree with them); a public roll read so students could see each other's names (it leaks the class list to
anyone who guesses a room).

## ADR-063 — The illustrated teacher is the default, and the student screen is a room

**Context.** The owner tried the built build and said two things plainly: the virtual teacher on the
student page was too small and did not look like a person, and the student page itself did not feel like
being in a class. The 3D figure had been the default wherever WebGL2 existed (ADR-043), but it is a
low-poly mannequin with a Lit sphere for a head: at the size the student page drew it, the sphere was the
only thing a student could see. The 2D figure was better drawn but plainer: stick-thin limbs, a smiley
circle with no hair, and a sleeve that detached from the shoulder whenever the arm posed.

**Decision.**
1. **The 2D illustrated teacher is the default** (`avatar3d/flag.ts`, `vclass.avatar3d` starts false). The
   3D rig stays available behind the teacher's toggle and behind `?avatar3d=1`; a missing WebGL2 context or
   a lost context still falls back to the SVG figure.
2. The student view draws the teacher at **62 %** (`STUDENT_TEACHER_SCALE`), a figure standing by the board
   rather than a head filling it. The board keeps its 16:9 shape inside the window, so a wide screen
   letterboxes into a dark room instead of showing white paper margins.
3. The student page is a **room**: a top bar with the class name, a live pill and the clock; the board in a
   wooden frame with a border; a curtain with "waiting for the teacher" only while the board is empty —
   content on the board, from a relay or from a same-browser snapshot, is shown immediately.
4. The teacher may name the class (`title`, 60 characters) and its paper (`subject`, 40). Both live on the
   `Classroom`, travel in the snapshot, and are restored with a saved class. A student opening the link
   sees what they joined.
5. The drawn figure was rebuilt rather than retouched: tapered trouser legs with shoe soles, curved sleeves
   with cuffs and hands, hair that follows the hairline, a nose, and arm rotation pinned to the shoulder in
   user units (`transform-box: view-box`), so a raised writing arm stays attached to the body.

**Consequences.** The default student screen shows a teacher a student can recognise as a person and a board
they can read, with the class name above it. The 3D figure is no longer what a student sees unless the
teacher asks for it, so the earlier claim that 3D "replaces it by default" is no longer true and the docs
say so. Nothing here is photoreal and nothing here is a likeness of a real person: the style is flat
illustration, and the face is still a drawing, not a scan. Arm posing remains planar; there is no wrist IK.

**Rejected.** A photoreal talking head (licence-trapped by InsightFace-derived weights and a heavy model
download — see `docs/01-discovery/licensing-matrix.md`); deleting the 3D path (it is the start of the
avatar tier and the toggle already exists); drawing the teacher larger and cropping the board to make room
(a student loses the lesson); a bitmap illustration (it cannot follow the look book, the palette or the
mouth); deriving the share id from the room name to make the student link shorter (privacy, ADR-consistency
with the existing test that forbids the id in the query).

## ADR-064 — The teacher can stand as themselves, from their own photograph

**Context.** The owner asked for the virtual teacher to be "100/100 a real teacher". Every route to a
photoreal *generated* head is closed: Wav2Lip/SadTalker weights and InsightFace-derived models are licence
traps, cloud face services are paid per call, and a bundled GAN would be a multi-hundred-megabyte download
that this project has already refused. What is not closed is the teacher's own picture. A teacher is
allowed to send their students a photograph of themselves; that is what a real classroom has on the wall.

**Decision.**
1. `engine/avatar-photo.ts` downscales the chosen file in the browser to a 480 px JPEG data URL
   (`createImageBitmap` + canvas, quality 0.82), accepts PNG/JPEG/WebP up to 12 MB, and reports
   `type`/`size`/`decode` with a sentence in both languages.
2. `Classroom.photo` holds that data URL ('' means the illustration). `setPhoto` refuses anything that is
   not a `data:image/` URL under 200 000 characters, returns false when nothing changed, and `load` drops a
   value that fails the same test — a saved file cannot smuggle a `javascript:` URL into an `<image href>`.
3. The photo travels in the snapshot, so a student on the relay or on the same browser sees the same person,
   and a saved class keeps it. The teacher's panel adds `choose photo` / `change` / `remove`, and removing
   it returns to the drawing.
4. `AvatarLayer` draws it as a portrait standing where the figure stood: a rounded frame from the hairline
   to the floor, a white mat, `preserveAspectRatio="xMidYMin slice"` so the face is never cut, a slow
   breathing transform that quickens while the teacher's voice is detected, and none of the drawn limbs.
5. A photograph is 62 % of the teacher-view height on the student screen (a portrait has to read as a
   person), the illustration is 45 %: the owner's verdict on 62 % for the drawing was "too big".

**Consequences.** With a photo the student sees the actual teacher, which no generated model here could
honestly claim. Without one the drawing stays, so the class still works with no camera, no file and no
consent question. The photo is personal data that lives in the class file and in the snapshot; it is not
uploaded anywhere else, not sent to the AI sidecar, and a video or a talking-head animation is still not
made from it — the mouth does not move, the whole portrait breathes. That is a deliberate limit: lip-sync
from a still photo is exactly the Wav2Lip problem this project will not license.

**Rejected.** Shipping a face model (licence, size, and a likeness claim we cannot support); calling a cloud
face service (paid, and student data would leave the machine); animating the mouth on the photo (Wav2Lip /
SadTalker — prohibited); storing the photo outside the class file so it would not follow the lesson (a
student would then see a stranger).

## ADR-065 — Homework is a book of typed answers, not a gradebook

**Context.** The gap report named "no homework" as the last missing classroom routine. The gateway already
holds a quiz paper, a class feed with private uploads and an attendance roll; a teacher's next question is
"what did I set, and who handed it in?".

**Decision.** `services/gateway/assignments.go` keeps a per-room homework book: an assignment has a title, the
teacher's own instructions and an optional `dueAt`; a submission is a self-declared name plus typed text.
The teacher may close an assignment and may tick a paper as read. Everything snapshots to
`assignments.json` under `--data` and is validated on load, like the other stores.
1. `GET .../{room}/open` is the only student read: what is set and how many answers arrived, never a
   name and never a text. A closed or past-due assignment is left off that sheet rather than shown as
   unanswerable, and a submit then answers `409`.
2. A second answer from the same name replaces the first and clears the read tick, because a student
   correcting a typo should not hand in a second paper.
3. There is deliberately **no score**. The gateway knows no identity and no rubric; a number there would
   be read as an assessment. `check` records that a teacher looked at a paper, and the CSV is the record a
   teacher keeps. This mirrors the register (`ADR` for attendance) and the quiz answer endpoint.
4. `apps/web/src/homework.ts` + `HomeworkPanel` + `StudentHomework` are the two halves. The student card
   appears only while something is set, uses the same remembered name as the register, and re-reads when
   the tab becomes visible.

**Consequences.** A teacher can now run the full routine on the class link: roll, quiz, notice, homework.
Answers are text, not files — a photo of a page is still a feed attachment (`/api/gateway/room/{room}/files`),
and there is no per-student inbox tied to homework. Marking is a tick, not a mark, and that limit is written
into the README and the panel's own wording.

**Rejected.** Storing a score (no identity, no rubric, invites a false claim of assessment); allowing every
student to read all answers (a class must not see who failed); deleting an assignment (a teacher retires it by
closing it, so the record of what was set survives).

## ADR-066 — The silicon teacher can be hidden; the lesson does not need a figure

**Context.** The owner asked for three things at once: students should see a copy of their own teacher, that
copy must be able to disappear, and the class must run perfectly with no teacher on screen — board writing
and the real voice only. A figure that cannot be hidden also means a teacher who does not want to be
photographed cannot use the product.

**Decision.** The silicon teacher has two honest forms — the illustrated figure, or the teacher's own
photograph (ADR-064) — and one switch, `Classroom.teacherHidden` (saved in the class snapshot):
1. Hidden removes the figure from the student stage only. The board, the writing machine, the maths, the
   relayed voice, the quizzes, the register and the homework are untouched, because none of them reads
   the avatar.
2. The student screen must never look broken or abandoned: it shows "your teacher is here by voice", the
   top-right pill changes from "AI avatar" to "voice", and the status line says "teaching by voice".
3. The teacher page keeps showing where the teacher *would* stand, so the toggle is reversible and the
   teacher can see what the class sees.
4. A photograph is never lip-synced and never animated into a video: that is Wav2Lip/SadTalker territory
   and those weights are banned. The portrait breathes; the mouth does not move. This is stated in the
   panel and in `KNOWN_LIMITATIONS.md` so nobody mistakes it for a talking head.

**Consequences.** A voice-only class is a first-class mode, a teacher can teach without being seen or
photographed, and the "silicon copy" claim stays inside what the licences allow: a real photograph of the
real teacher, shown still.

**Rejected.** Hiding the board too (the board is the lesson); auto-hiding when the camera is off (a camera
and a figure are different choices); generating a moving face from the photo (banned weights, false claim).

## ADR-067 — The teacher's photograph stands as a person, not as a card on the floor

**Context.** With ADR-064 a teacher could give their own photograph, but it was drawn inside a white rounded
frame: the student saw a picture propped at the bottom of the board, which reads as a photo, not as a person
standing in front of the class. The owner's test is simple — a student should see their teacher taking the
class, not a picture of their teacher.

**Decision.**
1. The photograph is drawn as a **bust**: an oval head-and-shoulders clip (not a rectangle), a mask that fades
   its lower edge into the board, a soft floor shadow, and a thin rim light. There is no mat, no border and
   no caption.
2. It **breathes and sways** a fraction of a degree on a slow cycle, and faster while the teacher's voice is
   live, which is what a person waiting at a board does. Nothing morphs the face: no lip movement is
   attempted, because every model that does it well (Wav2Lip, SadTalker, InsightFace weights) is banned by
   `docs/01-discovery/licensing-matrix.md`.
3. The student screen **never labels the teacher as an avatar or as AI**. It said "AI avatar" while showing a
   human figure, which was the misleading label, not the honest one. The pill now reads "live class", and the
   footer says "your teacher is taking this class". When the figure is hidden the screen says the teacher is
   there by voice (ADR-066). The label describes the class; it does not claim the software invented a person.
4. The teacher page keeps a plain disclosure — "Instructor is an AI-generated virtual teacher. Controls shown
   here are teacher-only." — because the teacher is the operator and must know what the software does.

**Consequences.** A student sees a head-and-shoulders figure of their own teacher at the board, standing and
breathing, with the teacher's real voice in the room. What remains visibly still is the mouth and the gaze;
only a live camera removes that, which is why `TeacherCamera`/`teacher-feed` (the real teacher, moving) is
the recommended option for a class that wants a 1:1 presence, and why that path is documented as the next
step (show the live feed in the teacher's place on the student stage).

**Rejected.** A white mat or caption naming the figure (it looks like a photo, and a caption would name what
the software is instead of showing the class); a synthetic talking face (banned weights, and a false claim);
removing the teacher-facing disclosure (the operator must know).

## ADR-068 — The recogniser that keeps listening, and a board written like a board

**Context.** Two reports from the owner, both reproduced in code: "voice detection does not work" and "the
board writing does not look good".

*Voice.* `TeacherView` handed `bn-BD` to the browser recogniser. Chrome has no `bn-BD` service, so the first
session ended with `language-not-supported`, the controller set `listening = false`, and the microphone stayed
dead until the teacher pressed stop and start again — with one red line of text that did not say why. Even
where the locale existed, the controller forwarded final results only (so the teacher saw nothing while
speaking) and asked for `interimResults = false` with no retry on `no-speech`.

*Board.* Each written line reserved 96 units and the next line started 26 units below it, so five lines filled
a 720-unit board and a worked solution looked like a poster. Text was plain vector type with no relation to
chalk.

**Decision.**
1. `createRecognitionController` takes a **list of locales** and walks it: `language-not-supported` or
   `bad-grammar` moves to the next entry instead of stopping, `no-speech`/`aborted` restart silently, a normal
   `end` restarts after 200 ms while the teacher still wants the microphone, `start()` is guarded because it
   throws while a previous session closes, and `activeLanguage()` reports the locale actually in use.
2. `VoicePanel` maps the class language to a chain — Bangla `bn-IN → bn-BD → en-IN`, Mixed
   `bn-IN → bn-BD → en-IN → en-US`, English `en-US → en-GB → en-IN` — shows the interim words as they arrive
   ("শুনছি · …"), prints the live locale beside the counters, and turns each error code into an action the
   teacher can take (permission, offline, no Bengali service, retry).
3. The board writes like a chalkboard: equation objects reserve 84 units, text 46, the gap between lines is
   12 (top margin 60), so seven lines of a solution sit on one screen. Text carries a faint dust halo and a
   grain-displacement filter, and each line after the first tilts by ±0.18°, so the surface looks written
   rather than typeset. The bundled Bengali face is unchanged, so offline rendering still holds.

**Consequences.** Speaking works without touching the keyboard, and a Bengali class degrades in a way the
teacher can see and act on. Accuracy is still the browser provider's; Bengali accuracy remains unmeasured
(the benchmark harness is `services/ai/vclass_ai/benchmark.py`) and a self-hosted model is the next step.

**Rejected.** Silently falling back to English for a Bengali class (it produces confident nonsense commands);
guessing speech from the VAD level (the metre is not a transcript); a handwriting font download (offline rule,
and Bengali handwriting faces are not free); tighter line spacing without the dust/grain (it looked cramped
rather than chalky).

## ADR-069 — The teacher's own camera stands at the board

**Context.** The owner's requirement is that a student must not be able to tell the teacher in the room from
the real teacher. Nothing drawn from a still photograph can meet that: the mouth and the gaze stay still, and
the models that animate a face from one picture (Wav2Lip, SadTalker, InsightFace) are banned by the licensing
matrix. The teacher's camera already travelled to each student as `teacher-feed`, but only as a small
picture-in-picture tile next to the student's own camera.

**Decision.** When the student joins the media link, the teacher's **live camera becomes the teacher**: `Stage`
receives `teacherLive` and draws a `TeacherLive` element where the figure stood, cropped to a head-and-
shoulders oval with a soft bottom fade, scaled to 62% of the board height and anchored at the avatar's
coordinates. It is muted, because the voice already arrives as PCM on the board relay — the same voice would
otherwise be heard twice. Precedence in the stage is: hidden (nothing) → live camera → 3D figure → photograph
→ drawing. The hidden mode still wins over the camera, so a teacher who wants only a board and a voice keeps it.

**Consequences.** This is the only 1:1 presence the project can honestly offer, and it is free: the software is
WebRTC over the LAN relay or the gateway's STUN/SFU path. It needs a camera, a media connection, and the
student to join once (the browser asks for microphone and camera permission). Without those, the photograph or
the drawing stands in, and the student screen never claims more than that.

**Rejected.** Synthesising a face from a photo (banned weights, dishonest); auto-joining the media link on page
load (it would open the student's own camera without consent); overlaying the camera on the board as a small
tile (it reads as a video call, not as a teacher at the board).

## ADR-070 amendment — the shipped Bengali model is int8 ONNX, 357 MB, and needs no torch

**Context.** ADR-070 shipped the 1.26 GB PyTorch checkpoint and installed `torch` + `transformers` beside the
embeddable Python. That is a multi-gigabyte installer for one feature, and it was never verified on Windows.
The owner's budget is 300–500 MB with offline Bengali speech working.

**Decision.** `scripts/build-asr-onnx.py` exports the same weights to ONNX, embeds them and quantizes the
MatMul weights to int8 (the feature extractor's first convolution has a computed weight and stays fp32):

| artefact | size | runtime |
|---|---|---|
| `pytorch_model.bin` (fp32) | 1.26 GB | torch 2.16 + transformers 5.27 |
| `model.onnx` (fp32, external data) | 1.27 GB | onnxruntime |
| **`model_int8.onnx`** | **357.4 MB** | **onnxruntime 1.32, numpy** |

`transcribe_onnx` in `vclass_ai/asr.py` does the whole job without torch: Wav2Vec2 normalisation (zero mean,
unit variance) in numpy, one `session.run`, and a CTC collapse that skips the `[PAD]` blank this model uses.
`engine_for` prefers `model_int8.onnx` whenever it exists, so `requirements-asr.txt` now lists
`onnxruntime`/`numpy` and the release workflow no longer installs torch.

**Measured** on the same 4.4 s synthetic sentence (CPU, this container):

| backend | transcript | repaired | latency |
|---|---|---|---|
| fp32 torch pipeline | `দিকস জোভ ৫াসমান ৭` | `দুই এক্স যোগ ৫ সমান ৭` | 2.3 s |
| **int8 ONNX** | `এইক্সজোভ ৫সমান ৭` | `এক্স যোগ ৫ সমান ৭` | **0.47 s** |

The int8 graph is faster and its errors are the same class (glued words, `জোভ` for `যোগ`), which the
phonetic repair now handles. "২ কস যোগ ৫ সমান ৭" is read as `2x+5=7` because `কস`/`একস`/`ইকস` are added as
measured aliases of `এক্স` in `spoken.ts`.

**Consequences.** The installer grows by ~357 MB + ~15 MB of onnxruntime instead of >2 GB. The int8 model is
a build artefact: it is produced by the fetch step, never committed, and the app still falls back to the
browser recogniser when the model is absent. Bengali WER is still unmeasured on real classroom audio.

## ADR-070 — Bengali speech is recognised on the machine, by a Bengali model

**Context.** The browser recogniser is the fast path, but Chrome ships no Bengali service on every
platform, and a classroom that loses its microphone loses the whole point of the product. The offline path
already existed: a WAV recorded by the browser, a loopback POST, and whisper.cpp on the teacher's machine.
It was never bundled, and when it was measured it failed at the one thing a Bengali classroom needs — the
script. A synthetic sentence ("দুই এক্স যোগ পাঁচ সমান সাত", spoken by a TTS voice, 3.3 s, 16 kHz mono) gave:

| backend | transcript | time |
|---|---|---|
| whisper-tiny, `-l bn` | `Duik's job patch shaman shad` | 0.7 s |
| whisper-base, `-l bn` | `2x ṭogpāt shaman shāt` | 1.9 s |
| whisper-small, `-l bn` | Telugu/Gurmukhi glyphs (`2x జ੍ 5 జ੍ ੍`) | 12.4 s |
| `arijitx/wav2vec2-xls-r-300m-bengali`, greedy CTC | `দিকস জোভ ৫াসমান ৭` | 1.0–1.5 s |

Only the last one stays in Bengali script, and it gets both digits right. A transcript in the wrong script
can never match a Bengali command, so shipping whisper as *the* Bengali recogniser would be shipping a
feature that cannot work.

**Decision.** Two backends behind one interface (`services/ai/vclass_ai/asr.py`, `transcribe_any`):

1. **wav2vec2 (default for Bengali).** A model *directory* (`models/wav2vec2-bengali`) selects it. Loaded
   lazily through `transformers`, once per process, on CPU. Output is normalised: a space before a dependent
   sign is a CTC segmentation artefact and is joined ("দ িকস" → "দিকস"), an orphan matra after a digit is
   dropped ("৫াসমান" → "৫ সমান"), and a token one edit away from a word in the small maths command vocabulary
   is repaired ("জোভ" → "যোগ"). Nothing else is rewritten — a wrong guess is worse than a miss.
2. **whisper.cpp (English, or an operator's own model).** A `.bin` *file* selects it, unchanged.

The Rust server picks the model: `models/wav2vec2-bengali/config.json` wins, then `ggml-small` →
`ggml-base` → `ggml-tiny`, then `bin/whisper-cli`, and passes `VCLASS_ASR_MODEL` plus `VCLASS_ASR_ENGINE`
to the sidecar. `scripts/fetch-asr-model.mjs` downloads either backend and checks every file against the
sha256 the Hub publishes; nothing is committed (`models/` and `bin/whisper-cli*` are ignored).

The voice panel shows which recogniser is listening ("ব্রাউজার ASR" or "লোকাল বাংলা ASR"), switches with one
tap, and switches itself when the browser reports `language-not-supported` for a Bengali class. In local mode
the panel no longer waits for a button: every finished utterance on the level meter's stream is cut from a
9-second ring buffer, resampled to 16 kHz, posted, and handed to the classroom as a command.

**Consequences.** The installer grows by roughly 1.7 GB (model 1.26 GB, CPU torch), so the release step is
`continue-on-error`: without it the app still teaches with the browser recogniser and says so. Recognition is
CPU-bound at about 1.5 s per sentence on this machine — acceptable for a command, not for live subtitles.
Accuracy on real classroom speech is **not** measured; the sentence above is synthetic and the harness
(`vclass_ai/benchmark.py`) has no Bengali corpus yet. Do not quote a WER until one is run.

**Rejected.** Whisper alone (wrong script, measured); a Vosk Bengali model (does not exist — the model list
has Gujarati and Hindi, no Bengali); IndicWhisper and IndicConformer (heavier, and no measured advantage here);
shipping the model inside the repository (a 1.26 GB binary in git); a cloud recogniser (offline-first, and no
paid host is allowed by the free-only gate).

## ADR-071 — A monthly charge is an expiring licence row, not an account system

**Context.** Schools and teachers pay monthly, collected by hand (bank transfer, bKash, cash). The
gateway already maps teacher tokens to shards and enforces its own auth (`needsTeacher`). What was
missing was a way to stop a classroom whose school has stopped paying, and to restart it the moment a
payment arrives — without inventing sign-in, passwords or a billing integration.

**Decision.** A licence is one row in `routes.json` under `licences`: the token is the key, and the row
holds `name`, `shard` and `expiresAt` (a date, inclusive). The gateway treats a licence token as a
teacher token on that shard while `today() <= expiresAt`. Past that date the teacher route answers
**403 `licence_expired`** with the last valid day and a `bn`+`en` message, so the teacher sees
"subscription ended" rather than a generic 401. `scripts/issue-license.mjs` issues (`issue --name
--days`), lists (`list`, with days left and an expired marker) and extends (`renew --days`) a licence by
editing that file; the gateway re-reads the file within a few seconds, so a renewal needs **no restart
and no reinstall**. Students are unaffected by an expired licence: the boards they already hold stay
readable, and a new class needs a live licence to be created.

**Consequences.** Verified end to end against the real gateway and the real Rust server: a live licence
answered 200, the same token after the date rolled back answered 403 `licence_expired`, and one `renew`
call returned it to 200 without a restart. Manual charging stays manual — the operator sends a
reminder, takes the money, runs one command. The ledger is a file, so it is easy to back up and easy to
inspect; it is also the whole source of truth, so it must live in the backup set.

**Rejected.** A payment processor (Stripe/bKash API) — the owner charges by hand and no free-only host
may be assumed. Full accounts with passwords — bigger attack surface, and the school still has to be
told the fee by a person. A licence baked into the APK — a phone would need a new build every month.
Hard deletion of an expired classroom — the teacher would lose the file, not just the month.

## ADR-072 — One VPS runs the whole classroom: Caddy, one gateway, one shard, coturn

**Context.** The classroom must be reachable by a school over the internet, and every component must
be free software with a free TLS story. The repository already had a Go gateway in front of loopback
Rust shards, a TURN credential minter, and a LiveKit token endpoint, but nothing that starts them.

**Decision.** `deploy/vps/` is a `docker compose` stack, installed by one script:

- **Caddy** terminates TLS (automatic Let's Encrypt) and proxies to the gateway with
  `flush_interval -1`, because the board arrives as Server-Sent Events and a buffering proxy freezes it.
- **gateway** is a distroless static Go binary, `-routes /etc/vclass/routes.json -data /data`. It checks
  teacher auth itself; the Rust server's loopback trust cannot protect a public path.
- **shard** is a multi-stage image: Node builds the web bundle, Rust builds `vclass-server`, and the
  runtime is Debian slim with `python3-sympy`. The layout is the "shipped" one the server detects
  (`web/` beside the binary, `services/ai/` beside that), so no flag is needed and the SymPy sidecar
  starts by itself.
- **coturn** runs on the host network with `--use-auth-secret`; the gateway mints short-lived
  credentials (`GET /api/gateway/turn`) and coturn verifies the HMAC. No static TURN password is ever
  shipped to a browser.
- **livekit** is a pinned optional profile (`--profile sfu`); without it the classroom uses the browser
  mesh, exactly as it does offline.

**Consequences.** Measured in this container: both images build; the shard container serves the app and
starts the SymPy sidecar; the gateway container answers `/api/gateway/health`, returns the page, answers
200 for a live licence and 401 without a token; a minted TURN credential matches an independently
computed `base64(HMAC-SHA1(secret, "<expiry>:<realm>"))` byte for byte. What is **not** measured: a real
TLS certificate, a real coturn relay on a public IP, and a 100-student load test — those need a VPS.

**Rejected.** Kubernetes (one school does not need it). Serving TLS from the Rust server (certificate
renewal and ACME belong to something that already does it). Putting coturn behind Docker's default
bridge (relay allocation needs host networking). Docker Swarm/Nomad (a second orchestrator to learn).

## ADR-073 — The Android app is a role-choosing shell around the same classroom

**Context.** Teachers and students need an app. Two UI codebases (web + Android native) would drift
within a month, and every board, maths and speech feature would have to be built twice.

**Decision.** `apps/android` is one APK with two roles chosen on the first screen. Both roles open a
`WebView` on the school's own server — the same bundle the browser loads:

- **Teacher**: asks once for the school address and the monthly token, remembers both, and opens
  `https://<school>/#token=<licence token>`. The fragment never reaches the server, so the token cannot
  appear in a proxy log or a `Referer`; a test pins that this is the shape `teacherToken()` reads.
- **Student**: pastes the share link the teacher sent (the same link the QR code carries).
- Camera and microphone requests from the page are handed to Android's runtime permissions
  (`WebChromeClient.onPermissionRequest` → `requestPermissions` → grant/deny), the screen stays awake
  during a class, and `setMediaPlaybackRequiresUserGesture(false)` lets the teacher's voice start
  without a tap.

The app has **no** AndroidX, no Compose, no Google Play Services, no analytics and no network calls of
its own: one `Activity` in Java, a `WebView`, and about 300 lines. Java was chosen because it builds
with nothing but the Android Gradle Plugin — no Kotlin plugin, no dependency resolution beyond AGP —
which keeps the APK 17 KB and the build reproducible on a machine that has only a JDK and the SDK.

**Consequences.** A new classroom feature reaches phones the moment it reaches the server; a broken
feature is fixed once. The cost is that the app is a shell: it needs a reachable server (no offline
APK), it inherits the WebView of the device (Chrome 100+ for the camera and speech paths), and it
cannot use device features the page does not call. The debug APK produced here is signed with the debug
key, so it installs by hand ("unknown sources") but cannot be published on Play without a real upload
key and a store listing. It has not been run on a physical phone or an emulator in this container; the
build (`assembleDebug` → `app-debug.apk`), the manifest, and the URL contract are what is verified.

**Rejected.** A second native UI (drift, and every maths/board feature twice). A PWA-only answer (the
owner asked for an installable app; Android still needs a keystore + Play listing for the store, which a
PWA avoids only in the browser). React Native or Flutter (two more toolchains and a bridging layer for
a page we already have). WebView with a custom scheme handler serving a bundled copy (a second, stale
copy of the classroom, and no way to reach a school's own server).

## ADR-074 — The teacher's screen is the lesson: presenting Zoom, Meet or a slide deck

**Context.** A Class 9 lesson is not only what the teacher writes. A school runs a Zoom or Google Meet
guest speaker, plays a WhatsApp video, or walks through a slide deck — and the class has to see it.
The classroom already sent the teacher's **camera** to every student over one WebRTC peer connection
per student, and students' cameras and microphones came back the other way. A screen is a video track
like the camera's.

**Decision.** Screen sharing is a **stream swap on the existing link**, not a second transport:

- The teacher presses **স্ক্রিন দেখান · present screen**. `getDisplayMedia()` returns a screen stream;
  the classroom publishes it over the same mesh/SFU path the camera used (`TeacherCamera.openLink`),
  so every student gets it with no new server endpoint, no new permission and no new port.
- The classroom records `presenting: true` in the snapshot (`Classroom.setPresenting`), which travels
  on the board stream, the `BroadcastChannel` and the saved lesson. The student stage then shows the
  screen full-width and hides the self-view; a badge says *teacher is presenting* in Bangla and English.
- The presented screen shows **even when the silicon teacher is hidden** (ADR-066). "Voice only" means
  no figure; it does not mean no lesson material.
- **The teacher's voice is untouched.** It still travels as 16 kHz PCM on the board stream, so the class
  hears the teacher while a muted Zoom window is on screen. When the screen track ends (the teacher
  presses "stop sharing" in the browser), the link swaps back to the camera if one is running, or stops.

**Consequences.** A teacher can put any window in front of the class, and the same code serves the
browser and the Android shell. Costs and limits: the capture is whatever the OS lets the browser
capture (a tab, a window or the whole screen); audio of the presented window is **not** captured —
`getDisplayMedia({ audio: false })` — because mixing it with the teacher's PCM voice would double the
class audio path; a strict NAT still needs the TURN/SFU tier (ADR-072); Android's `WebView` has no
`getDisplayMedia`, so the phone app **joins** a presentation but the teacher presents from a desktop or
laptop browser. Screen frames are re-encoded per student, so a 50-student mesh class costs the teacher's
upload; that is the mesh limit, not a bug in this change.

**Rejected.** A second peer connection just for the screen (two links to keep alive per student, and the
relay's `rtc` message would have to carry a second offer). Server-side capture or an SFU-only path (no
SFU is deployed in the free tier; the mesh must work first). Sending JPEG frames over the board stream
(the SSE relay is for board events, and a 15 fps video would swamp it).

## ADR-075 — A page of 100 lines fits: four columns, never smaller than readable

**Context.** The owner asked for a board that takes **50–100 written lines**, sizes them automatically,
and keeps every line and every word clear on the student screen. The board was one vertical page that
scrolled (ADR-029): after about 15 lines the class sees the bottom of the page and the top is gone. A
single column of 100 lines on a 720 px surface is 7 px type — technically "everything fits", actually
unreadable.

**Decision.** Fitting is a **layout**, computed in the engine (`engine/fit.ts`), not a font tweak:

- `pageLayout(lines)` returns the largest font (56 → 18 px) at which the lines fit in at most **four
  columns** of the 1280 × 720 board, and the rows per column. 50 lines → 4 columns at 35 px;
  100 lines → 4 columns at 18 px. Below 18 px it stops shrinking: a page even four columns cannot hold
  keeps the readable font and the surface scrolls, because a 6 px line is not a line anyone reads.
- `Classroom.fitBoard()` reflows the written page: the lines keep reading order (top-to-bottom, then
  left-to-right), and each column becomes one text object at its column's x. Sticky notes, chalk and
  figures are the teacher's own marks and keep their place and size.
- One undo step: `Board.reflowText` tombstones the old written objects and adds the new columns **in
  the same history entry**, so undo returns the teacher's original arrangement exactly.
- Reachable three ways: the toolbar button **এক পাতায় · Fit all**, the spoken commands **সব দেখাও** /
  **পুরো বোর্ড দেখাও** / **fit the board** / **show everything** (`FIT_BOARD` action), and the engine API
  for a future "print this page".

**Consequences.** A full lesson stays on one screen, and the student reads lines, not pixels. The cost
is that a fitted page is a **new arrangement**: the teacher's own line breaks and spacing are replaced
by the page grid, and a fitted page is no longer one object per spoken line (four column objects
instead) — the text is identical, and undo restores the original objects. The font floor means a board
that is somehow longer than 100 single lines still scrolls; that is deliberate.

**Rejected.** Shrinking one column to 7 px (fits the pixels, defeats the purpose). A horizontal-scroll
board (students on phones would have to pan mid-sentence). Splitting into multiple "slides" (the class
would have to move pages while the teacher speaks). Re-laying out on every new line (a line would jump
columns mid-lesson — fitting is the teacher's explicit gesture).

## ADR-076 — One line moves out of a paragraph, and the offline copy opens on a password

**Context.** The owner asked (in Bengali) that one whole line can move from one place to another, and
that from many lines the teacher can pick a portion and move it; and that the offline mode must not open
without a password, with the password never written into a doc or txt file.

The board merged consecutive dictated prose into one `text` object with `\n` lines (`Classroom.dictate`),
so dragging any painted line moved the whole paragraph. A rubber band could only select whole objects, so
"a part of many lines" was not reachable for prose. On the phone the header was 751 px tall because the
toolbar wrapped into the board column, leaving a 210 px board at the bottom of the page.

**Decision.**

- Selection is object-based: a rubber band selects every object it touches; dragging any member moves the
  whole selection, clamped by its bounding box; a locked member refuses; one drag is one undo step; the
  arrow keys and the ObjectTools arrows nudge the selection.
- `Board.splitLine(id, i)` pulls one painted line out of a prose block and keeps the lines above and below
  as their own blocks at the same y; `Board.splitText(id)` makes one object per line. Both use the same
  `lineStep`/`lineOffset` rhythm the renderer paints and keep the split in one history entry.
- A multiline text object's box follows its lines: `textBoxHeight` adds every painted line plus the last
  descender, `update` recomputes it when the text or font size changes, and `Board.load` grows an old
  one-line box. Before this, a band, a bounding-box clamp and the selection box saw only the first line.
- A rubber band that touches only part of a paragraph splits it into lines first (one undo step) and then
  selects the lines it covers; a band that covers the whole block keeps it whole.
- A drag on a painted line of an **unselected** paragraph detaches that line on first movement
  (`BoardLayer` → `Classroom.selectLine`), which checkpoints before the split and marks the gesture as
  moving, so undo returns the paragraph in one step. Dragging a **selected** block moves it whole; a tap
  does not split.
- `ভাঙো · Split lines` in ObjectTools exposes the same split for a whole paragraph; after it, a rubber band
  can pick any subset.
- Offline gate: `engine/offline-lock.ts` stores only a **PBKDF2-SHA-256 salt/round-count/digest** of the password (ADR-088); `TeacherEntry`
  gates the packed copy (`vclass.local`), a static build with no classroom server, the Vite dev server (it
  has no classroom API), and `?offline=1`. The unlock is a 30-day `localStorage` deadline, never the password;
  the offline chip re-locks. The password is not in the shipped source, docs or any `.md`/`.txt` file; the
  old plaintext test fixture was removed, and `tests/offline-lock.test.ts` now checks a disposable
  passphrase through `verifyOfflinePasswordAgainst`.
- Phone layout: under 760 px the topbar is one sticky row with the board tools first, the brand hidden,
  and the controls do not wrap; the board is sticky at the top and the panels scroll under it.

**Consequences.** A teacher can move a single line or any group of lines without touching the rest of the
paragraph, and a static/APK copy cannot be opened by a student who taps the icon. The offline gate is a
**teacher lock, not encryption**: the digest is in the bundle, and anyone who can edit the page can bypass
it; there is no server to ask because the copy is entirely local. Splitting changes object identity, so a
selection or a replay after a split refers to the new line objects; the text is identical and undo
restores the block.

**Rejected.** Rendering one text object per dictated line (breaks merging, `fit`, replay and the "one
text block" acceptance test). Per-line y offsets inside one object (a second geometry model in save,
export, fit and replay). A password in a `.md`/`.txt` file or the source (the owner explicitly forbade it).
A server-side password check for the APK (no server exists offline). Keeping the 751 px header (the board
was 210 px and below the fold).

---

## ADR-077 — A raised hand is a per-room cue, not a chat room

**Context.** The online gateway already carries a notice board, a private inbox, a quiz, a register and
homework, but a student had no way to say "I want to speak" without typing a private message. A live chat
would need moderation, retention and an abuse path that the link-scoped classroom does not have. The
teacher needs one small, visible queue instead.

**Decision.** Add `services/gateway/hands.go`, a per-room raise-hand list:

- `POST /api/gateway/hand/{room}` with `{name}` — the student credential is the room link; the name is
  trimmed to 64 characters and de-duplicated so a double tap does not add a second row.
- `GET /api/gateway/hand/{room}` and `DELETE /api/gateway/hand/{room}[?name=...]` — teacher token only;
  the teacher can lower one hand or clear the room.
- At most 100 hands per room and 4096 rooms; the list is in memory by default and snapshots to
  `hands.json` atomically when the gateway runs with `--data`.
- `apps/web/src/hands.ts`, `StudentHand` and `HandsPanel` are the client: a student taps once, the teacher
  polls every 3 s.

**Consequences.** A name is self-declared, so this is a classroom cue, not attendance, identity or a
speaking order. There is no push notification, sound or automatic turn-taking; the teacher lowers a hand
explicitly. The list is bounded so one room cannot grow without limit.

**Amendment (2026-12-30).** The Rust LAN relay now has `GET/POST/DELETE
/api/classroom/{room}/hand`; a student writes with the room's share ticket, the teacher token reads and
lowers, the cap is 100 and the LAN list is in memory. The gateway still snapshots `hands.json` with
`--data`. A LAN-only class is no longer missing the card.

**Rejected.** A public student chat (needs moderation, reporting and retention the link-scoped room does
not provide). A WebRTC data channel from student to teacher (the mesh answers the teacher's offers; there
is no student→teacher signalling path today). Requiring an account before raising a hand (the classroom
has no accounts). A server-side timer that expires hands (a teacher may be busy; an expired hand is worse
than a visible one).
---

## ADR-078 — Password shares use Argon2id, with a scrypt verifier for old links

**Context.** Share passwords were stored as `scrypt(password, salt)` hex with N=2^14, r=8, p=1. Scrypt is
still acceptable, but Argon2id is the current password-hashing recommendation (OWASP/RFC 9106): it
resists GPU and side-channel attacks better at the same memory cost. Share definitions persist beside the
classroom DB, so a scheme change must not break a link a teacher created yesterday.

**Decision.** New password shares store a PHC string (`$argon2id$v=19$m=19456,t=2,p=1$…`) in
`password_hash`. `verify_password` checks the prefix: a `$argon2` value is parsed and verified with
`argon2::Argon2::default()`; a 64-hex value falls back to the old scrypt derivation. The salt stays a
separate 16-byte hex field, so the persisted JSON shape does not change. `argon2 = "0.5"` is on the free
list (MIT OR Apache-2.0).

**Consequences.** New links are stronger without a migration or a forced password reset. Old links keep
working until they expire or are revoked; they are not silently re-hashed because the plaintext is not
available. Verification is constant-time inside Argon2; the legacy path keeps `subtle::ConstantTimeEq`.
The 8-attempt window and the 5-minute throttle are unchanged. Share JSON remains human-readable, so the
hash (not the password) is visible to anyone who can read the classroom file.

**Rejected.** Rewriting all old hashes at load (impossible without the plaintext). Dropping scrypt
support (would break every existing password link). Storing the password in the JSON (plaintext at rest).
A server-side global pepper (a new key-management burden for a local classroom).

---

## ADR-079 — A late snapshot loses to a newer one, per publisher

**Context.** The relay has one publisher per room (`x-vclass-publisher` + a 10-second TTL), but a teacher
window can have two snapshot POSTs in flight at once: a debounce timer and a flush after a tool change.
HTTP does not promise that the older request reaches the Rust handler first, so a late, smaller snapshot
could overwrite the newer board. Two teacher windows on one token made the race easier to hit.

**Decision.** Every snapshot POST carries `x-vclass-revision`, a number that only increases inside one
browser window, and `x-vclass-writer`, the window's random id. `Room.revisions` keeps a high-water mark
per writer (not per publisher, because the gateway deliberately gives every teacher token the same
publisher id), and `accept_revision` rejects a number that is not strictly greater with
**409 `{"error":"stale snapshot","revision":N}`**. The client treats that answer as "this body is already
old", keeps publishing, and does not report a second teacher. A request without the headers (an older
client) is still accepted, for compatibility. The writer entry expires with the 10-second publisher TTL.

**Consequences.** A network reordering cannot move the board backwards. The guard is per writing window,
so two windows behind one gateway publisher do not block each other, and a window that reloads and
restarts at 1 is not blocked by its own old high-water mark. The map is pruned with the publisher TTL. This is **not** a CRDT and not a merge: two windows still share one publisher id
through the gateway, and the last accepted snapshot wins. It removes the stale-write race, not the need
for one active teacher window.

**Rejected.** A server-side timestamp from the client (clocks disagree). Rejecting every POST without a
revision (breaks older clients and the APK). A full operational-transform/CRDT layer (a much larger
change than the one-writer classroom needs).

---

## ADR-080 — Language ownership, security scans and shard health are CI gates

**Context.** The documents name C++ for the native audio hot path, Rust for the local server/store/security
boundary, Go for the online gateway, Python for AI/SymPy and Java only for the Android shell. They also
list CodeQL, Dependabot, an SBOM, a secret scan and dependency audits as missing. Prose does not stop a new
file landing in the wrong tree, and a manual scan is not a gate.

**Decision.** `scripts/check-languages.mjs` fails the `free` CI job when a `.cpp/.h` file is outside
`crates/vclass-server/cpp`, a `.rs` outside `crates`, a `.go` outside `services/gateway`, a `.py` outside
`services/ai` or `scripts`, or a `.java` outside `apps/android`. `.github/workflows/security.yml` runs
CodeQL for TypeScript and Go, gitleaks, `npm audit --omit=dev --audit-level=high`, `pip-audit` for both
Python requirement files, `govulncheck`, and publishes a CycloneDX npm SBOM. Dependabot watches npm,
Cargo, Go modules, pip and Actions weekly. `GET /api/gateway/shards` probes each shard's `/api/health` in
parallel with a 900 ms timeout, so an operator can see one dead shard without hiding the healthy ones.

**Consequences.** A boundary violation, a high runtime advisory and a RustSec advisory now fail a pull
request. The gates do not cover container images (no Trivy) or a browser E2E run; those stay named gaps. The shard probe is public and returns shard ids and status codes, not tokens, room
names or student data.

**Rejected.** Moving a working layer to satisfy a language label (the relay and UI already answer in
sub-millisecond and millisecond time). A single monolithic "security" script that hides which scanner
failed. Probing shards from the public `/api/gateway/health` on every poll (it would turn a cheap health
check into fleet load).

---

## ADR-081 — The board scrolls, and a table or a curve is one block

**Context.** A lesson can run past one 16:9 screen. The board already slid down when dictation reached the
bottom, but the teacher could not scroll back, could not move a block into the space below the first
screen, and had no toolbar for a table or for the conic sections a Class 9–10 mathematics lesson needs.
The only placement rule was "put the next object at a fixed spot", so several toolbar presses stacked
figures on top of one another and under the teacher standing at the right edge.

**Decision.** `Board.scroll` is an engine offset, not a DOM scroll: `visibleObjects()` paints only the
window, `BoardLayer` translates the content group, the toolbar and the mouse wheel call
`Classroom.scrollBoardBy`, and `Board.moveBy`/`resize` clamp against `pageBottom()` rather than
`BOARD_HEIGHT`. `Board.nextBottom()` places a new figure, shape or table below everything already
written, in a left column that stays clear of the teacher. `Classroom.writeAt` is a teacher-chosen point
(**এখানে লিখব · Write here**): the next dictated block starts there and the caret is drawn until it does.
A `table` is a normal `BoardObject` (`BoardObjectType` + `TableSpec`), so drag, rotate, erase, undo, save,
replay and export work without a second entity. `solveSquare`, `solveParabola`, `solveHyperbola` and
`solveEllipse` sample or solve in the engine and store `curves`/`guides`; `FigureBody` only paints them.
Mathematics curves are flipped vertically when fitted, because SVG y grows downward.

**Consequences.** A page can be several screens tall and the snapshot keeps its scroll position. One
undo still covers one block, table or figure. The toolbar is a second, discoverable route to commands
that already had a spoken form. The page does not zoom or pan sideways; a very wide figure still fits
the 1280-unit board, and the left column can waste the right side when the teacher is hidden.

**Rejected.** CSS overflow on the SVG (it breaks board coordinates and the exported image). Evaluating a
parabola in the renderer (the saved lesson and the student would disagree). A separate table entity
(undo, move and save would each need a second path). A white table sheet on every theme (chalk-white
text on a white fill was unreadable; the table now tints with the board ink).

---

## ADR-082 — The drawn teacher leaves the stage; a PDF/PPTX book takes a side and leaves the other side for writing

**Context.** The owner asked for two changes in one classroom flow. First, the illustrated/3D teacher
should no longer appear anywhere; the board, the real camera and the teacher's voice are the lesson.
Second, a PDF or PPTX should open on the board as an animated book, and dictation must land on whichever
side of the board the book leaves empty. The existing PDF import turned every page into a separate image,
which made a deck impossible to turn as one object and gave no rule for where to write.

**Decision.** `Stage` no longer imports or renders `AvatarLayer` or `Avatar3D`; the `TeacherLive` camera
tile remains, and the teacher look/photo/3D controls and the avatar move panel are removed from the
teacher sidebar. The avatar data stays in the snapshot for old files, but no view paints it.

A `book` is one `BoardObject` with `BookSpec` (`kind: pdf|pptx`, title, page data URLs, current page,
`dock`, `auto`). PDF pages come from the existing lazy PDF.js renderer; PPTX pages come from
`src/pptx-import.ts`, which opens the ZIP with the browser's `DecompressionStream`, follows
`presentation.xml` relationships, takes the text runs in document order, embeds PNG/JPEG/WebP media, and
paints each slide onto a canvas. The original document is never stored; the board keeps only page images.
`Board.writingSpot(w)` reads the book's `dock` and returns the opposite column (`left` book → right
writing, `right` → left, `top` → below, `bottom` → above), falling back below the book when the side is
too narrow. `Board.add` uses that spot for every dictated line, figure, table, plot and glossary card;
`Classroom.drawFigure`/`drawShape`/`addTable` do the same. Dragging a docked book changes its `dock` to
`free`, so the next line follows the book's new side. The toolbar turns pages, toggles a 5-second
auto-advance, parks the book on any of four sides or free, and removes it. The page turn is a 420 ms CSS
animation, disabled under `prefers-reduced-motion`.

**Consequences.** A lesson can show a PDF/PPTX on one side and write on the other without covering the
page. A book is saved, replayed, exported and relayed like any other board object; page turns are not
undo steps (they are presentation state, not edits). PPTX support is an outline renderer: it keeps text
and pictures in document order, not SmartArt, charts, transitions, embedded video or exact PowerPoint
geometry. A book is capped at 24 pages, 3.5 MB per page and 14 MB total.

**Amendment (2026-12-31).** A third reader, `docx-import.ts`, reuses the same ZIP entry reader and paints
`word/document.xml` text plus image relationships onto up to 12 A4-shaped pages. It is a reading view, not
a Word renderer. `BookDock` also accepts `center`, and a new import opens there (760×640) because the
owner asked to see the document in the middle; a centred book puts dictated writing below itself. The
toolbar label and file input accept `.docx` beside PDF and PPTX.

**Rejected.** Keeping the drawn teacher as a hidden default (the owner asked for removal, not a toggle).
Rendering a PPTX with a server or LibreOffice (offline requirement). Storing the original PPTX in the
snapshot (size and parser risk). Rescaling the SVG to fake a free side (the saved lesson and the board
coordinates would disagree). Reflowing old writing when the book moves (it would move the teacher's
already-placed work without asking).

---

## ADR-083 — One full-page teacher board: a classified menu above, a dock below, a minimap for the page

**Context.** The teacher view had grown a second control strip in the header, another wrapped toolbar
above the board and a third row of object tools below it. Duster, undo/redo, theme and full screen
appeared in two places, the board sat beside a 360 px sidebar, and a long lesson had no visible answer
to "what is above this window, and what is below it?". The owner asked for a full-page board with the
top controls organised by category, the bottom controls under the board, no duplicate items, and a
working full-screen/minimise pair. They also asked for figures to stay inside the board on desktop and
Android, and for the writing point to stay where it was chosen.

**Decision.** `TeacherView` is one column: header → `BoardToolbar` → stage (16:9 board plus
`BoardNavigator`) → `BoardDock` → panel grid. The header keeps only class name/subject, writing state,
offline lock, language, a **Lesson** menu (file/open/export/print/image) and the student/panels links.
`BoardToolbar` keeps Undo, Redo, Duster and Chalk as quick keys and puts the rest behind named menus:
**Tools** (select, note, erase last line, clear), **Geometry** (line/arrow/number line, seven measured
figures, table, PDF/PPTX import), **Writing** (write/discussion and the five writing states), **Write
here**, **Board** (theme, wallpaper, fit all) and **Book** (page, auto, dock, remove) only while a book
exists. `BoardDock` owns the page range, scroll slider, top/bottom jumps, real/cinematic full screen and
minimize, and it renders `ObjectTools` only after a selection; nothing in the dock is repeated in the menu.

`BoardNavigator` is an SVG-free rail over the board. The rail height is the whole written page, the
thumb is the visible `BOARD_HEIGHT` window, and every live object contributes a mark at its `y`. The
rail is a real slider: drag or `Home`/`End`/arrow keys move `Board.scroll`. It is absent when the page
fits one window, so it never takes board space for nothing.

Full screen calls `document.documentElement.requestFullscreen()` when it exists and always sets
`board-mode-focus`; a `fullscreenchange` event puts the view back to normal when the user presses Esc.
Android WebView, where the API may be missing, still gets the viewport-filling CSS mode. Minimize hides
the stage and the object tools but keeps the menu and dock, with one **Restore board** button.

Geometry padding is 64 board units (was 40) so side/vertex labels and right-angle marks sit inside the
figure box, and `drawFigure`, `drawShape` and `addTable` clamp `x` to `20..BOARD_WIDTH - w - 20`, so a
figure dropped at the right edge is not cut in half. The chosen `Classroom.writeAt` point already
survives every new block; this change only stopped the old default placement from taking over when no
book was open.

**Consequences.** The board gets the page width and the panels move below it; on a 1600×1000 window the
16:9 board fills the height and is centred at 1395 px. On a phone the header wraps into rows instead of
becoming a hidden horizontal strip, the dock wraps, and the page never scrolls sideways. One control
has one home: history/duster/chalk above, page/full-screen/minimize below, file actions in the Lesson
menu. The minimap is presentation state only; it adds no board object and no undo step. On tablets and
short Windows windows the header wraps and hides the brand, the board reserves space for the dock, and
the object tools row is absent until a block is selected; the board, menu and dock stay in one viewport.

**Rejected.** Keeping the blackboard toolbar and the header strip side by side (the duplicate that
started this). A CSS-only full screen (it cannot hide the browser chrome on desktop). Cropping the SVG
to fill a portrait phone (content would leave the board coordinates). A separate "minimap canvas"
(drawing it again would duplicate renderer work). Wrapping the old 40-unit figure box in `overflow:
visible` (labels would spill over a neighbouring block instead of staying in the figure's own box).

---

## ADR-084 — A zoomed, pannable board and ready-made lesson sheets

**Context.** The board could scroll vertically but always showed exactly 1280×720 board units. On a
phone the writing was small, and on a projector a teacher had no way to inspect one equation closely
without changing the font size (which changes the saved lesson). A new class also started on an empty
surface every time, so the teacher rebuilt the same title/objective/example layout. The owner asked for
a whole line to be movable from one place to another and for many lines to be selected and moved; the
existing "Split lines" object tool already turns a paragraph into one object per line, and a selected
group already moves as one block, but neither was reachable when the view was too small to aim.

**Decision.** The viewport is part of the board state: `Board.zoom` (0.5–4), `Board.panX` and the
existing `Board.scroll` produce a `BoardView {x, y, w, h, zoom}`. `BoardLayer` renders that rectangle as
its `viewBox`; `viewPoint` and `viewDelta` convert pointer positions and drags with the visible scale,
so a finger, pen, duster, chalk line, rubber band and resize handle all stay under the pointer at every
zoom. The surface, wallpaper and dust cover the view, while objects are culled by `objectsInView`.
`Board.clampView` keeps the view inside the board horizontally and inside the written page vertically.
`maxScroll` and `reveal` use `viewHeight`, so a zoomed board still follows new writing. The view is saved
in the class snapshot and restored with it.

`Ctrl`/`Cmd` + wheel (and a trackpad pinch, which the browser reports as ctrl+wheel) zooms around the
pointer; `Shift` + wheel pans sideways. The dock has `−`, the current percentage and `+`, and the
percentage is also a reset to 100 %. A new **হাত · Pan** tool drags the board itself; Select still
moves objects and splits a painted line. The page rail uses the zoomed window height for its thumb.
`Fit all` returns the view to 100 % because the fitted page is laid out for the whole board.

`engine/templates.ts` holds three sheets (lesson plan, geometry, science). Each is a list of ordinary
`NewObjectInput`s; `Board.addMany` writes them inside **one** history entry, and `Classroom.applyTemplate`
sets the class title/subject and appends the sheet below existing writing. A sheet is therefore moved,
undone, saved, replayed, exported and relayed with the existing machinery; there is no template object
type and no server dependency.

**Consequences.** A teacher can zoom in on a phone without changing the lesson's font size, pan with the
hand tool, and reset to the whole board in one tap. The view is presentation state that travels with the
class, so a restored lesson opens where the teacher left it. A template is several objects, so a teacher
who wants only one part of it deletes that object; one undo removes the whole sheet. The 50 %–400 %
range is a UI limit, not a claim that every phone can render every zoom smoothly.

**Rejected.** Rescaling the written text on zoom (the saved coordinates and the board would disagree).
A CSS `transform: scale()` on the stage (pointer maths and text sharpness become wrong). Storing zoom in
`localStorage` only (a student or a second teacher window would not follow the lesson). A server-side
template catalogue (the classroom must work offline, and a template is only a few ordinary objects).
Adding a `template` board object (it would need its own move, erase, replay and export paths for no gain).

---

## ADR-085 — Close the measured gaps in the hot path, the gateway, the maths sidecar and speech

**Context.** A review of the shipped layers found four small but real gaps: the C++ audio codec
returned PCM but not the level the mouth animation needs, so the relay measured RMS in Rust after the
codec call; teacher tokens were compared with `==` and responses had no security headers; the gateway's
quiz/register service had no tamper-evident record of a publish, answer or close; the Python maths
service stopped at scalar calculus while the teacher panel already offered matrix and vector commands;
and the offline recogniser returned text without saying whether it was unsure.

**Decision.**

- `crates/vclass-server/cpp/audio_codec.cpp` computes the RMS level while it already walks the PCM16
  samples and returns it through `vclass_encode_adpcm`, so the relay no longer scans the frame a second
  time. The ABI is versioned; `relay.rs` reads the returned level and only falls back to a Rust scan for
  the PCM path, where no codec call happens.
- `crates/vclass-server/src/main.rs` compares tokens in constant time (`token_matches`) on every
  teacher-gated path, and a `security_headers` layer sets `Cache-Control: no-store`, `nosniff`,
  `no-referrer`, `X-Frame-Options: DENY`, `Cross-Origin-Resource-Policy: same-origin` and a
  camera/microphone/display-capture `Permissions-Policy` on both API and static responses.
- `services/gateway/audit.go` is an append-only, hash-chained JSONL log. `assessment.go` records
  publish, answer and close with the room, event, actor and detail; the chain head is saved with the
  snapshot, and `GET /api/gateway/assessment/{room}/audit` is teacher-only. A changed or removed line is
  visible when the chain is re-walked; the log is not a remote immutable store.
- `services/ai/vclass_ai/math_engine.py` owns exact `det`, `inverse`, `rank`, `dot`, `cross`,
  `magnitude`, `unit`, `angle`, `limit`, `series` and `trig` operations, with Bengali digit and symbol
  normalisation and a verification step where one exists. `intent.py` maps bn/en/mixed phrases to them;
  `apps/web/src/engine/math/index.ts` mirrors the operation names for the panel and `ai-client.ts`
  sends them to the sidecar.
- `asr.py` adds the CTC peak probability to `AsrResult` and marks a transcript below 0.55 as
  low-confidence; the voice panel shows that marker beside the latency. It is a hesitation cue, not a
  calibrated probability and not a WER.

**Consequences.** The relay's per-frame work is smaller and the mouth level is produced where the
samples already are. A stolen token is still a stolen token, but comparison no longer leaks its prefix
through timing, and a browser cannot cache or frame an API response. A teacher can ask for a matrix,
vector, limit, series or trigonometric simplification in Bengali or English and get exact SymPy work
through the optional sidecar; the offline engine still refuses what it does not own. The audit trail
makes a quiz edit visible, but the gateway is still a single process and the log is a local file.
Low-confidence speech is marked for the teacher to check; the Bengali WER on real audio remains
unmeasured.

**Rejected.** A second RMS pass in C++ (the samples are already in the loop). A generic `constant_time_eq`
crate (the standard library comparison is small enough to keep in-tree and test). A CSP that blocks the
Vite dev server and the inline KaTeX styles (the headers above are the safe subset that does not break
the app). Hashing quiz answers (the room link is the credential; a digest would not add identity). A
remote audit sink (no hosted service is in the free-only build). Claiming the ASR confidence as accuracy
(it is a model-internal peak, not a measurement against a corpus).

---

## ADR-086 — A full-window smart board, desktop-style taskbar, and a 30-day offline unlock

**Context.** The owner asked for the installed classroom to behave like a dedicated smart board: the whole
window is the board, the tools sit above it (undo, redo, duster, pen and the rest), the middle holds both
the writing and a PDF/DOCX/PPTX page, and the bottom is a Windows 11-style menu bar rather than a row that
must be scrolled during a lesson. The owner also asked to study other smart boards and bring their useful
features, to close offline gaps, and to change the offline password so one entry lasts **30 days** instead
of one app session, while nobody can see what is typed. The password must still never be written into a
doc, text or markdown file.

**Research.** The public feature lists of two MIT-licensed whiteboards were read (Excalidraw and tldraw):
infinite canvas, hand-drawn shapes and arrows, free draw, text, sticky notes, frames, laser pointer,
eraser, images, zoom/pan/minimap, snapping, export and touch/tablet support. The shipped board already had
zoom/pan/minimap, shapes, free draw, sticky notes, images, tables, multi-select, grouping, locking,
alignment, templates, replay, export and offline documents. This ADR adopts the features that fit a
page-based classroom and refuses the ones that need a different data model.

**Decision.**

- The teacher view starts in `board-mode-focus`: the header, the board and the taskbar are the window. The
  top strip is `BoardToolbar`: Undo, Redo, Duster, Pen, Highlight and Laser are one-tap buttons; Tools,
  Geometry, Document, Writing, Board and Templates are named menus. Geometry now includes **protractor**
  and **ruler** as real `shape` objects with degree and centimetre marks.
- The bottom is `BoardDock` as a taskbar: Menu (the Windows 11-style panel drawer), Page, Zoom, View and
  Selection are compact `<details>` flyouts that open **above** the bar. The page slider lives inside the
  Page flyout, not in the bar, so the bar never scrolls horizontally. On a phone the labels collapse to
  icons and the flyout becomes a bottom sheet; the page itself still does not scroll. On a phone the
  teacher header is one row: the class/state chips are hidden, the offline chip shortens to `🔒 অফলাইন`,
  and the header must keep `overflow: visible` because an `overflow-x: auto` strip clips the Lesson
  flyout. The top toolbar wraps to two rows, so no control needs a horizontal scroll.
- **Highlighter** is a `BoardTool` that writes an ordinary `stroke` object of width 22 in translucent
  yellow. It is therefore undoable, erasable, saveable and exportable. **Laser** is a transient red mark
  in `BoardLayer`; it is never a board object, never enters the lesson and disappears after release.
- `ClassTimer` is a floating 1/3/5/10-minute timer over the board. It is presentation state, not a board
  object and not a student-facing item. Its deadline is a timestamp, so a throttled tab ends on time.
- Menus are exclusive: a press outside any open `board-menu`/`board-task-menu` closes it, matching a
  desktop menu bar.
- Offline unlock: a correct password writes `Date.now() + 30 days` under
  `vclass.offline.unlockedUntil` in `localStorage`. `offlineUnlocked()` treats an expired or malformed
  value as locked and removes it. Uninstalling the APK clears `localStorage`, so a fresh install asks
  again. The field stays `type=password` with no reveal control, and the Lesson menu can lock immediately.
  Only a PBKDF2-SHA-256 salt/round-count/digest is in the bundle (ADR-088); the password is never written to a doc, `.txt` or `.md` file.

**Consequences.** The classroom now looks and behaves like a dedicated board on a laptop, tablet or
phone, and the controls a teacher needs mid-sentence are one tap away without a scrolling strip. The
protractor and ruler are movable, resizable, groupable objects, so they use the existing move, rotate,
erase, save and export paths. Highlighter strokes survive a reload; laser marks deliberately do not. A
30-day unlock is convenient but is still a **teacher lock, not encryption**: the digest ships in the
bundle, and a user who can edit browser storage can bypass it. A clock moved backwards can extend the
real-time window; a clock moved forward expires it early. The timer is not a proctoring clock.

**Rejected.** An infinite canvas and free-form frames (the board, saved lessons, `fit`, replay and the
document dock all assume a 1280×720 page). Embedding YouTube/Figma frames (the offline rule forbids a
network dependency). Mermaid/diagram parsing (a second renderer and a large dependency for a feature the
classroom does not need). Pressure-sensitive ink (the browser exposes it inconsistently on Android
WebViews; a width-22 highlighter is the useful part). A CSS `transform` on the whole stage (pointer maths
and text sharpness break at zoom). Persisting the unlock in `sessionStorage` (closing the app asked again
the same day) or in a cookie (it would travel to a server). A visible "show password" button (the owner
asked that nobody can see the entry).

## ADR-087 — The Android device is the board, and exports land in Downloads

**Context.** On the virtual phone the classroom WebView still sat under Android's status and navigation
bars, and the page opened in portrait, so a 16:9 board used a small part of the screen. The owner asked for
the whole device to be the smart board. A second offline defect surfaced in the same run: board PNG/SVG,
lesson JSON, CSVs and recordings are created as blob URLs and clicked through an `<a download>`; an Android
WebView has no download shelf, so those files silently disappeared. `window.print()` has the same problem:
the WebView has no print dialog of its own.

**Decision.** `MainActivity` enters sticky immersive mode (`setDecorFitsSystemWindows(false)` plus
`WindowInsetsController.hide(statusBars|navigationBars)` on API 30+, the layout flags below it), draws into
the display cutout, keeps the screen awake, and re-applies the mode after focus, rotation and resume. The
role chooser is portrait; `openClass` requests `SENSOR_LANDSCAPE`, so the classroom, tools and taskbar get a
landscape board. A swipe still reveals the system bars for a moment.

The shell exposes a narrow `VClassHost` JavaScript bridge. `saveData(name, mime, base64)` writes through
MediaStore `Downloads/V-Class` on API 29+ and the app's external Downloads directory below that;
`printPage()` hands the WebView to Android `PrintManager`. The bridge is available only while the current
page host equals the host the classroom was opened on, and `shouldOverrideUrlLoading` blocks navigation to
any other host, so an external link cannot inherit it. `onShowFileChooser` opens the Android document
picker for the Document menu's PDF/DOCX/PPTX input; under the bridge that input asks for `*/*` because
DocumentsUI greyed out a valid DOCX under the MIME-only filter, and the existing JS check still refuses
anything that is not a PDF, DOCX or PPTX. Web code calls one helper, `saveBlob` in `src/save-file.ts`, which
uses the bridge when present and the blob-anchor fallback in a normal browser; `printPageNative` falls back
to `window.print()`.

**Consequences.** On the APK the board owns the screen, the status and navigation bars are gone during a
lesson, and every existing export path (board PNG/SVG, lesson file, attendance/homework/marks CSV, class
file, recording, command pack) reaches `Downloads/V-Class`. Print reaches the Android print service. The
bridge is a privileged local API, so it is origin-checked and blocked from external navigation; a future
in-app browser or embedded third-party page must not receive it. API 24–28 save into the app's external
Downloads folder, which a file manager can reach but which is not the shared Downloads collection. A DOCX
with Bengali text was imported end to end on the emulator through the new picker. The APK is now 1.8
(versionCode 9).

**Rejected.** CSS-only full screen (it cannot hide the Android system bars). A `DownloadListener` alone
(blob URLs are not HTTP downloads). Keeping anchor-only downloads and telling the teacher to "use a
laptop" (the offline APK is the product). Making the bridge globally available to every page (an external
page could write arbitrary files into Downloads).

## ADR-088 — The offline password is PBKDF2 and repeated misses are throttled

**Context.** The offline gate stored a plain SHA-256 digest of the teacher's password. That is far too
fast to be a useful brute-force cost, and the gate had no pause after repeated wrong entries, so a script
could try thousands of guesses against a copied bundle. The owner asked that nobody can read the entry and
that one correct entry keeps the installation open for 30 days; the entry was already masked, but the
digest itself was weak.

**Decision.** `engine/offline-lock.ts` stores a PBKDF2-HMAC-SHA-256 digest with a 16-byte salt and 210,000
rounds. The browser uses native `crypto.subtle` when it exists and a pure-JS PBKDF2 fallback otherwise
(the Android x86_64 WebView has mis-compiled the JS SHA-256 before, so the native path stays first). The
password is still never written to the source, a doc, a `.txt` or a `.md`; only salt, round count and
digest are in the bundle. The first four wrong entries are free; the fifth starts a 30-second pause and
each further miss doubles it up to 15 minutes. A correct entry clears the count. The unlock remains
`now + 30 days` in `localStorage`; uninstalling clears it.

**Consequences.** A copied bundle costs 210,000 PBKDF2 rounds per guess instead of one SHA-256, and a
teacher who mistypes repeatedly sees a countdown instead of an endless retry button. The gate is still a
teacher lock, not encryption: the digest ships in the bundle and a page editor can bypass the UI. The
throttle is stored in `localStorage` and can be cleared by the same editor. It raises the cost of a casual
or scripted guess; it does not make the APK a secret store. Changing the password now means deriving a new
salt/digest pair, never committing the plaintext.

**Rejected.** Keeping SHA-256 (too fast). A visible "show password" control (the owner asked that nobody
can read it). Storing the password in a cookie (it would travel to a server). A server-side verifier
(the offline APK has no server).

## ADR-089 — Every saved lesson can leave in one backup file

**Context.** A class was saved in SQLite or IndexedDB, and a single lesson could already travel as a
`.vclass.json` file, but there was no way to move the whole book of saved lessons to another computer or
to keep a copy before reinstalling. The owner listed backup/restore as a gap.

**Decision.** `persist.ts` adds `exportSessions()` and `importSessions()` around a versioned
`{app:'v-class', version:1, exportedAt, sessions[]}` JSON file. The Session panel gets **ব্যাকআপ · Backup
all** and **পুনরুদ্ধার · Restore**. A restore is parsed by `parseBackup` before anything is written: it
accepts only the V-Class app/version, skips the `__resume` crash slot, skips a record without an id, title
or snapshot, and caps a file at 25 MB. A bad record is counted and skipped; it never stops the good ones.
The file goes through the same `saveText` path as every other export, so the Android bridge writes it to
`Downloads/V-Class`.

**Consequences.** A teacher can move a whole term of lessons between a phone and a laptop, or keep a copy
before uninstalling. A restore overwrites a record with the same id, because a backup is a restore, not a
merge. The file holds board content, photographs and tapes, so it is as private as the classroom file;
it is never uploaded. The 25 MB cap is a guard against an accidental huge file, not a security boundary.

**Rejected.** A ZIP of the SQLite file (the browser store has no file to zip, and the server file is not
portable across a browser-only install). A cloud sync (no account and no server in the offline product).
Silently merging by title (two classes can share a title; the id is the identity).

## ADR-090 — A quiz runs on the local classroom server too

**Context.** The quiz and exam panel only worked through the Go online gateway. A school that runs the
Rust server on its own LAN — the normal offline installation — could not publish a question set, so the
assessment feature disappeared exactly where the classroom was most likely to be used. The local server
already owned the room, the share ticket and the teacher token, so it was the natural owner of a
room-scoped quiz.

**Decision.** `crates/vclass-server/src/local_assessment.rs` adds `/api/gateway/assessment/{room}` and
`.../answer` plus `.../results` and `DELETE` (close). The routes reuse the existing teacher token
(`x-vclass-token`, query token or cookie) and the share ticket: publishing, reading with the token,
closing and reading results are teacher calls; the active quiz and a student answer require the room's
share ticket, exactly like the board stream. The public answer is the prompt and options only — never the
key, the count of answers or a student name. A student answer is keyed by (question, student), so a
second answer replaces the first; an exam answer without `camera: true` is refused; a closed quiz answers
404 and an expired one is not offered. The timer is the same shape as the gateway (`durationSec`,
`expiresAt`, `publishedAt`). State is in memory and snapshots to `<data>.assessment.json` when `--data`
is set, so a live paper survives a restart.

**Consequences.** The browser's `AssessmentPanel` now chooses the gateway when a gateway is configured
and the local server otherwise; the same panel drives both. A local quiz is link-scoped and name-scoped,
not identity or proctoring. The snapshot is one file per local server, not a fleet store, and the quiz
lives beside one classroom file. Results are the teacher's view of the room, not a gradebook.

**Rejected.** Reusing the Go gateway inside the Rust server (two servers, two stores, no offline path).
A separate quiz database (a classroom-sized paper does not justify one). Trusting the student's clock
(the server stamps `at` and `expiresAt`). Returning the answer key in the student payload (it would let
any student read the key from the network tab).

## ADR-091 — Offline cubic, matrix and three-unknown mathematics; a spotlight and a picker

**Context.** The deterministic maths engine stopped at quadratics and two-unknown pairs, so a cubic or a
3×3 system needed the optional Python sidecar even when the question was exact. Teachers also asked for
two ordinary classroom tools the board did not have: a way to light one part of a written page, and a
way to pick a student at random without leaving the board.

**Decision.** `engine/math/solver.ts` adds a degree-3 branch: rational roots first, then synthetic
division and the quadratic factor, with exact surd roots. `engine/math/advanced.ts` adds determinant and
inverse for 2×2 and 3×3 matrices, and `engine/math/three.ts` solves a 3×3 linear system by exact
elimination and substitutes the answer back into all three equations before writing the green line.
`Classroom.spotlight` is a circle `{x, y, r}` in the snapshot; `Stage` paints a dimming mask over the
board, so the teacher and every student see the same lit area. The dock's **বাছাই · Pick** menu keeps a
name list in `localStorage` and draws one name at random; it never leaves the browser.

**Consequences.** A cubic with a rational root, a 3×3 determinant/inverse and a three-unknown system are
answered without SymPy. A cubic with no rational root still escalates to the sidecar; a singular matrix
and an inconsistent three-equation system refuse instead of guessing. The spotlight is part of the
lesson snapshot, so a saved class restores the lit area. The picker is a classroom helper, not an
attendance record; it stores names only on that device.

**Rejected.** Approximate numeric roots for every cubic (the answer script promises exact values where
they exist). A floating-point matrix inverse (it would print rounded answers). A server-side picker
(the class list is local and no account exists). A second "spotlight" object type (the mask is a view of
the board, not board content; undo and export must not treat it as ink).

## ADR-092 — Homework and the class feed work on the LAN classroom server

**Context.** Homework (`services/gateway/assignments.go`) and the class notice board with its private
student inbox (`services/gateway/feed.go`) only existed in the Go online gateway. The normal offline
installation is one Rust server on the school LAN with no gateway in front of it, so the two panels
disappeared exactly where most classes run: a teacher could not set homework, post a message or a PDF,
or read a student's private question without an internet host. The panel code already spoke
`/api/gateway/...`, and `/api/gateway/health` already distinguished the local server with a `local` flag
and a `features` list.

**Decision.** Two modules in `crates/vclass-server` answer the gateway's contract on the local server.
`local_homework.rs` owns `/api/gateway/assignments/{room}` (create, list, `open`, `submit`, `check`,
`csv`, `DELETE` to close) and `local_feed.rs` owns `/api/gateway/room/{room}/{feed,inbox,upload,file}`.
Teacher calls use `may_write` — the token, or a loopback peer from the same origin, exactly like the
store and the share panel — so the teacher's own app window needs no pasted token while a LAN peer
still does. A student read, an answer and an upload need the room's share ticket, like the board stream
and the local quiz. Uploads are decided by magic bytes (`%PDF-`, PNG, JPEG, WebP) and capped at 5 MB per
file, 100 files and 64 MB per room, 256 MB per classroom. With `--data` the book snapshots to
`<data>.homework.json` and the feed to `<data>.feed/feed.json` + `<data>.feed/feed-files/{room}/`, so a
restart keeps the class. `/api/gateway/health` now advertises `assessment`, `assignments` and `feed`;
`apps/web/src/assessment.ts` gained `homeworkAvailable()` and `feedAvailable()`, and the four panels ask
for the feature they need instead of asking whether a full gateway exists.

**Consequences.** A LAN-only class now has homework, a notice board, private student messages and
paper photos, with no gateway and no internet. The local copy is one directory per classroom file, not a
shared fleet store, and the answers are still link-scoped with self-declared names: it is a homework
book and a message board, not a gradebook, proctoring or an identity system. The local quiz also
accepts the loopback same-origin rule now, which fixes publishing from the app window that the server
opens without a token. A corrupt or oversized snapshot is skipped, not fatal.

**Rejected.** Proxying to the Go gateway (it is not there offline). A second database for homework and
feed (a classroom file already owns the state). Trusting the browser's `Content-Type` on upload (a
renamed file would be stored and served as something it is not). A blanket `features: ["all"]` (a
panel must stay closed when the server cannot actually answer it).

## ADR-093 — A malicious PDF cannot run script, and the audit gate carries one dated exception

**Context.** `security.yml` failed on the shipped bundle: `pdfjs-dist` 2.16.105 carries
GHSA-wgrm-67xf-hhpq (high) — PDF.js evaluated the font matrix of a crafted PDF, so opening a file from
a student or the class feed could run script in the teacher's page. The patched builds start at 4.2.67,
but 2.16 is pinned on purpose: a newer PDF.js uses syntax the Android 11 WebView rejects, and the PDF
fallback would then render nothing. Upgrading was therefore not free, and leaving the advisory
unmentioned was worse.

**Decision.** Two halves. (1) `pdfPageImages` loads every document with `isEvalSupported: false`, the
vendor's mitigation for that range, and `tests/pdf-import.test.ts` fails if the option disappears or is
turned on. (2) `scripts/check-npm-audit.mjs` replaces the raw `npm audit --audit-level=high` step. It
fails on any unexplained high/critical runtime advisory, and it accepts an exception only when the entry
names the advisory and the package, gives a reason, points at the mitigation text in the source, and
carries an expiry date; a stale entry (an advisory npm no longer reports) fails the build as well.

**Consequences.** The teacher can open an untrusted PDF without handing it script execution, and CI is
green for a reason it can explain. The exception list is four lines in one file and cannot quietly grow:
every entry is re-checked against both npm and the source on every run. When the Android WebView floor
moves past PDF.js 4.2, the upgrade removes the entry.

**Rejected.** Upgrading to PDF.js 6 (the fallback stops rendering on the phones the APK targets).
Ignoring the advisory in prose (a comment cannot fail the build). Lowering the gate to `critical`
(it would hide the next high finding).

## ADR-094 — A phone joins by scanning, and a photo leaves its metadata at home

**Context.** Two named gaps sat next to each other. A student on a phone had to type or paste a long
share link, and the class feed accepted a phone photo as it came off the camera. The second one is the
serious one: a JPEG from a phone carries GPS coordinates, the device model and the exact time in EXIF, so
"send a photo of your homework" handed the student's home location to every device holding the room
link. The 5 MB feed cap also rejected an ordinary 7 MB phone photo outright, which is why the feature
looked broken on the device it exists for.

**Decision.** (1) `?view=join` is the phone's entry page (`views/JoinView.tsx`). It scans the teacher's
QR with the browser's own barcode API where one exists and pastes the link everywhere else — nothing is
downloaded, so it works with no internet. (2) `engine/scan.ts` treats a scanned code as untrusted input:
it validates the room and the share id and then **rebuilds** the student URL with `serverShareLink`, so a
code can choose *which classroom* a student joins but can never choose *what code runs* —
`javascript:`, `data:` and `file:` codes are refused, and so is any `relay` that is not http(s).
(3) `engine/photo.ts` decodes every image that is about to be uploaded, redraws it at 1600 px on the long
side and re-encodes it as JPEG (WebP stays WebP), then `uploadRoomFile` sends those bytes. The pixels
survive; the metadata cannot. A file the browser cannot decode is sent untouched rather than lost, and
the type gate now refuses only what is really unbounded (25 MB per picture, 5 MB per PDF).

**Consequences.** A student's photo arrives without GPS and fits the cap; the teacher's QR is now a
usable way into a class on a phone. It is a browser-side guarantee, not a server one: a client that posts
a JPEG straight to the upload endpoint can still carry EXIF, so the honest claim is "the app does not
upload metadata", not "the server strips it". A server-side re-encode needs an image crate (free licence,
but a real dependency and a real decode surface) and is left for when the feed grows a moderation queue.
The APK's own paste screen still has no camera button — that is Java work in `apps/android`, not a web
change.

**Rejected.** Sending the original file and trusting the size cap (it refused the photos the feature
exists for, and leaked the metadata it promised not to). A cloud QR service (needs an internet
dependency for a local classroom). Navigating to the scanned URL as given (a QR sticker on a desk becomes
script execution).

## ADR-095 — A band can add to a selection, and a block turns by its handle

**Context.** Two board behaviours annoyed a teacher in a real class. A rubber band always replaced the
selection, so choosing three lines and then a fourth meant one band around all four. And the rotate handle
painted only for a single object, so a multi-selection could only be turned with the ±15°/90° buttons —
one of the few places where a smart board expectation was missing from a board that otherwise has
everything.

**Decision.** `BoardLayer` records `e.shiftKey` when the band gesture starts (the release path carries no
event, and a band is a press-to-release gesture) and reports `onSelectRect(rect, additive)`.
`Classroom.selectInRect(rect, additive)` unions the hit list with the existing selection; without Shift it
replaces, and a partially covered paragraph is still split so single lines can be taken. The rotate handle
now paints whenever anything is selected, draws a dashed bounding box for a group, and for a group reports
the **delta** between the last pointer angle and the current one (`onRotateBy` →
`Classroom.rotateSelectionBy`), so each object keeps its own angle. The single-object path is unchanged: it
still reports the absolute angle, because that is what keeps the object's top under the finger for a small
figure. The 0/360 seam is folded into [-180, 180) and one drag is one undo entry.

**Consequences.** Those two expectations now behave the way every other board does. The additive band has
one caller-visible rule to remember: Shift must be held as the band *starts*, not when it is released.
The group turn is a delta, so a rotated line inside a block stays rotated — spreading an absolute angle
across a selection would silently straighten it.

**Rejected.** Testing Shift at release (the pointer-up path has no event to read, and a window-level key
listener would be a second source of truth). A separate handle per object when several are chosen (a
five-line block would paint five knobs over the writing). Making the group turn absolute (it destroys each
object's own angle).

## ADR-096 — The roll call lives beside the board, not only in the gateway

**Context.** Attendance was the one classroom routine that needed the internet: `services/gateway/attendance.go`
kept the register, so a school with a LAN class and no gateway had a quiz book, a homework book and a class
feed on the local server, but no way to take the roll. The teacher's panel answered "no register" and the
student's check-in card never appeared. The gateway contract already existed, so the question was shape,
not design.

**Decision.** `crates/vclass-server/src/local_register.rs` answers the gateway's contract verbatim:
`GET /api/gateway/attendance/{room}` (teacher), `POST` opens the roll, `DELETE` closes it, `POST /present`
is the student check-in behind the room's share ticket, `POST /mark` is the teacher's correction,
`GET /status` is `{open, openedAt, present}` with no names, and `GET /csv` is the sheet. The rules are the
gateway's: names are collapsed and capped at 64 characters, 200 names per room, a check-in into a closed
roll is 409, a teacher-typed absent name is stored with `firstAt = 0`, present names sort first. With
`--data` the sheet snapshots to `<data>.register.json`. `csv_field`/`iso_stamp` moved to `pub(crate)` in
`local_homework` so both modules write CSV the same way.

**Consequences.** A school with no internet takes the roll. Because the client was already written against
the gateway contract, `attendance.ts` and `AttendancePanel` gained offline support without a line of change —
which is the strongest argument for mirroring a contract instead of inventing a local one. `/status` is
still counts-only and still needs the share ticket, so a student cannot enumerate the class. The register is
per server process, like the other offline books: two gateways do not merge sheets, and the CSV is the
record a teacher keeps.

**Rejected.** A separate `/api/local/attendance` shape (two clients, two bugs). Storing the roll in the
classroom SQLite file (the store holds board snapshots and sessions; the small JSON books are already the
offline convention, and a corrupt register must never cost a lesson). Letting `/status` answer without a
share ticket (it would leak class size to anyone who guessed a room name).

## ADR-097 — A mark sheet is derived from three books, not a new record book

**Context.** The classroom kept three separate books — a roll call, a homework book and a quiz — and each
exported its own CSV. A school wants one line per student. The obvious move (a fourth book of typed marks)
would have created a second truth that immediately drifts from the roll and the submissions, and the docs
already said no mark exists without a rubric.

**Decision.** `crates/vclass-server/src/local_marks.rs` stores **only the rubric** (quiz weight, homework
weight, pass mark) and derives one row per name from `local_register::students`, `local_homework`'s ticked
submissions and `local_assessment`'s per-name `QuizTally`. The derivation is one pure function,
`build_sheet`, so the rules are arguable in a test: a category the room set carries its weight even when a
student did nothing (skipping homework must cost marks, or the teacher's tick means nothing), a category the
room never set carries none, and a name with no work of either kind has **no mark** rather than a zero. The
sheet and its CSV sit behind the teacher token at `/api/gateway/marks/{room}`; the panel previews the effect
of a weight with the same rule (`weightedTotal`) before the teacher saves.

The panel gate was the deeper defect: `AttendancePanel` asked `gatewayAvailable()`, which is false on a LAN
server, so panels hid features the server could answer. `assessment.ts` now exposes
`attendanceAvailable()`/`marksAvailable()` on top of the existing `featureAvailable`, and the local server
advertises `attendance` and `marks` in `/api/gateway/health`. `HandsPanel`/`StudentHand` deliberately keep
`gatewayAvailable()`: there `false` means "use `/api/classroom/{room}/hand`", not "hide".

**Consequences.** A LAN class gets one derived mark sheet with no gateway, and the same panel shows the
gateway's answer when the gateway grows the route. The name is still the student's own word, so this is a
class record, not a transcript: one roll and the room's live quiz, no term of history. Two windows that
answer the same student's paper still overwrite each other, because the quiz keeps one live paper per room.

**Rejected.** A typed marks book (a second truth). Weighting attendance, because the register holds one
current roll, not a session history — a percentage over one roll would be arithmetic theatre. Averaging
`answered` instead of `correct` (participation is not a mark). Deriving the sheet in the browser only (two
implementations of the same rule that can disagree, and the CSV would then leave the server's audit path).

## ADR-098 — The gateway derives the same mark sheet as the LAN server

**Context.** ADR-097 gave a classroom with no gateway one derived mark sheet. A classroom *behind* the
gateway then had nothing: `/api/gateway/marks` did not exist, and the panel correctly said the server in
front does not answer one. Two derivations would have been worse than one: the same rubric would have
produced different marks in the two modes, and a school would not know which number to write down.

**Decision.** `services/gateway/marks.go` answers `/api/gateway/marks/{room}` and `/csv` with the **same
JSON shape** as `crates/vclass-server/src/local_marks.rs`, so `apps/web/src/marks.ts` and `MarkSheetPanel`
have no mode branch. The gateway stores only the rubric (`<data>/marks.json`) and reads the three books it
already keeps through three narrow accessors: `Register.rollCopy`, `Homework.assignments`,
`Assessment.tally`. Each accessor copies its book under its own lock, so `sheetFor` never holds two books at
once and cannot deadlock. `Assessment.tally` recomputes correctness from the paper, because an `Answer`
carries no `Correct` field. `buildSheet` holds the rule and is pure, exactly like the Rust `build_sheet`;
the weighting is not re-implemented in a handler, and a test compares the two behaviours case by case.

**Consequences.** The mark sheet is one feature with one shape in both modes; a school can move a class
between the LAN server and the gateway without the numbers changing. The shared limits remain: the name is
the student's own word, the sheet covers one roll and the room's live quiz, and the snapshot is one
directory per gateway, not a fleet store. The rubric is per room per server, so moving a class to another
gateway means setting the weights again — that is deliberate, because the weights are a teacher's choice,
not student data.

**Rejected.** One handler proxying the shard's `/api/gateway/marks` (the Rust server has no rubric there —
it is the LAN store, not the gateway's, and the two data files would drift). A shared Go package imported by
the Rust server (they are different processes in different languages). Storing derived rows (a second truth,
exactly what ADR-097 refused).

## ADR-099 — The offline engine differentiates and integrates beyond polynomials, and a student device is told when a quiz opens

**Context.** Two gaps the owner named, both in the offline path a school actually uses:

1. `engine/math/calculus.ts` differentiated and integrated polynomials exactly and refused everything
   else, so "differentiate sin 2x" needed the Python sidecar. A classroom laptop with no sidecar running
   answered "not in the offline engine", and with the sidecar stopped the teacher could not show a
   derivative of a product or a logarithm at all. Measured on the built app: `differentiate sin(2x)` did
   not even reach the maths engine — the Class 9 science pack matched the `sin 2` inside it as a
   standard angle (`trig:sin:2`), and `d/dx ln(x^2+1)` lost its brackets to normalisation and became
   `ln x^2+1`, which is a different expression.
2. A student watching the board never learns that the teacher opened a quiz, an exam, the roll or a new
   task. The student view polls those books every 3–15 s, so the information was already on the device,
   just invisible unless the student happened to look at the right panel.

**Decision.** Add `engine/math/symbolic.ts`: a small exact expression tree with `BigInt` rational
coefficients, a Pratt parser (`+ - * / ^`, brackets, implicit multiplication, `sin cos tan ln exp sqrt`,
`e`), `differentiate`, `integrate` and a LaTeX writer. `calculus.ts` keeps its polynomial path and falls
back to the symbolic engine only when the polynomial reader refuses. The rules it owns are the ones a
school needs and can be checked exactly: sums, constant multiples, the product rule, the quotient rule,
the chain rule, powers, `e^u`, `ln u`, `sqrt u`, `sin/cos/tan u`, and integrals of powers, `1/x`, `e^{au}`,
`sin/cos(au+b)` and `ln u`. Anything outside that table (a product of two functions inside an integral, a
general `a^x` with a non-`e` base, `log` base 10) throws, and the caller escalates to the SymPy sidecar
exactly as before — the engine still never guesses.

Two intent fixes came with it: a calculus verb is matched **before** the science pack, because
"differentiate sin 2x" is a derivative and not a standard angle; and the expression is read from the raw
sentence (after the verb is removed) rather than from the normalised text, because normalisation drops
the bracket `ln` needs.

For alerts, add `engine/notify.ts`: `noticesFor(previous, next)` is pure and returns the notices that
describe what changed between two polls; `showNotice` is the only place that touches the Notification API
and it never throws. `StudentQuiz`, `StudentCheckIn` and `StudentHomework` call `announce` from their
existing polls, and the student top bar carries a 🔔 button (`NotifyBell`) because a browser grants
notification permission only from a real tap. A device without the Notification API renders no bell and
the class is unchanged.

**Consequences.**

- A derivative or integral the table owns is written offline, in exact fractions, as a board line — the
  answer reads like the book (`2\,\cos(2\,x)`, `\frac{\sin(3\,x)}{3}`), and the polynomial path is
  untouched (`derivative x^3 + 2x` still gives `3x^{2} + 2`).
- The refusal is still a refusal: `integrate x*sin(x)` fails locally, `runMath` says so, and
  `runMathActionWithAi` asks the sidecar. Nothing is invented.
- A notice is a convenience, not evidence: it is the same link-scoped, self-declared-name data the
  panels already show. Permission is per device and per browser; a denied permission is a disabled bell,
  not a hidden error. The bell is the only new control, so a class that never taps it behaves exactly as
  before.
- `noticesFor` compares ids, not content, so re-opening the same quiz does not re-announce it, and a
  background tab that is throttled cannot produce a storm of duplicates (`showNotice` drops a repeat of
  the same tag).

**Rejected.** A full computer-algebra system in TypeScript (a second maths truth beside SymPy, and the
offline engine only needs the school table). Symbolic integration by pattern-guessing on the string
instead of an expression tree (a product would be "integrated" wrongly rather than refused). A service
worker push subscription for the alerts (it needs a push server, a VAPID key and a network — the device
already polls, and the offline copy has no server at all). Polling the three books a second time from a
separate component (duplicate traffic for a feature that is only a comparison).

## ADR-100 — A book is searchable, and the index stays on the teacher's device

**Context.** A PDF on the board is painted as a picture per page. That is what makes it look exactly like
the printed book and what lets it travel in the snapshot, but it also means the words are gone: a teacher
with a 200-page textbook on screen could turn pages and nothing else. "Find the page where Newton's second
law is stated" needed the paper book. The three importers already had the words in hand — PDF.js exposes
`getTextContent()` per page, the DOCX renderer draws paragraph text, and the PPTX renderer draws a slide
outline — and threw them away.

**Decision.** Each importer takes an optional `sink?: string[]` and pushes the text of every page it
produces, in the same order as the images. `pdfPageImages` reads `getTextContent()` in the same loop that
renders, so the file is parsed once; `docxPageImages` appends each drawn line to the page it lands on;
`pptxPageImages` pushes each slide's title and outline lines. `TeacherView.importBook` passes a sink and
stores the result with `saveBookText(bookId, texts)`.

`engine/book-text.ts` owns the index: `cleanPageText` collapses the runs of whitespace a PDF leaves,
`saveBookText`/`loadBookText`/`dropBookText` keep it in `localStorage` under `vclass.booktext.<bookId>`
with a 512 KB cap, and `searchBookText(pages, query, limit)` is a pure function returning
`{page, snippet, at}` for every page that contains the query (case-insensitive, ≥2 characters, at most 40
hits). `BookSearch` in the Book menu is a text box over that function; a hit calls
`classroom.setBookPage(hit.page)`, which is the same page state the page buttons set, so students follow.
`Classroom.removeBook` drops the index, and `Classroom.bookId` is the key.

**Consequences.**

- The snapshot does not grow: the index is not board content and never rides the relay. A student device
  does not need it, and a 24-page book would otherwise add tens of kilobytes to every publish.
- The index is per device and per browser profile. A second teacher device re-imports the file to search
  it, and clearing site data loses the index but not the book.
- A scanned PDF has no text layer: the search box is replaced by a line that says so, rather than
  pretending to search. A page whose text PDF.js cannot read contributes an empty string, not an error.
- Search is a reading aid, not an answer: it opens the page the words are on and writes nothing.

**Rejected.** Putting the text inside `BookSpec` (it would ride every snapshot to every student, and
ADR-082 keeps the book a picture). Re-parsing the file on every search (the file is deliberately not
stored — ADR-082 — so there is nothing to re-parse). An OCR pass for scanned books (a model, a licence
and a CPU budget this milestone does not own; it is a named future gap). A server-side index (the offline
copy has no server, and the search must work in an offline class).

## ADR-101 — A recorded class is kept beside the classroom, not only in a download folder

**Context.** The teacher could record the class (ADR-…, `RecordingPanel`: `MediaRecorder` over the camera or
the presented screen) and the file landed in the browser's download folder. That is a file on one device: a
student who was absent could not watch it, a second teacher device could not show it, and nothing tied it to
the room. The named gap was "server-side recording store". The upload side already existed — a WebM blob in
memory — so what was missing was a place to put it and a way to fetch it back with the credential the
student already has.

**Decision.** A new Rust module, `crates/vclass-server/src/local_recordings.rs`, owns a per-room store of
recordings:

- `POST /api/recordings/{room}` — teacher only. The body is the file itself; the name arrives
  percent-encoded in `x-vclass-name` (an HTTP header carries visible ASCII only, so a Bengali lesson name
  cannot travel raw) and the type in `content-type` (`video/webm`, `video/mp4` or
  `application/octet-stream`; anything else is 415). The upload **streams** to `<id>.part` and is renamed
  into place, so a 300 MB lesson never sits in memory and a half-finished upload never becomes a row.
  Caps: 512 MB per file, 40 per room, 4 GB per room; the oldest is dropped to make room.
- `GET /api/recordings/{room}` — teacher **or** the room's share ticket. Metadata only (id, name, size,
  time, type), newest first.
- `GET /api/recordings/{room}/{id}` — teacher or share ticket. Streams the file back with
  `content-type` and `content-disposition: attachment`, so the browser saves it and the Android bridge can
  hand it to `Downloads/V-Class`.
- `DELETE /api/recordings/{room}/{id}` — teacher only.

The index is `recordings.json` inside `<data>.recordings/`; a row whose blob is missing is dropped on load,
so the panel never shows a dead link. Without `--data` the store falls back to the system temp directory and
the docs say the files do not survive a reboot. On the web side `src/recordings.ts` is the client (URL
building, `sizeLabel`, upload/list/delete with the teacher token), `RecordingPanel` gains **ক্লাসে রাখুন ·
keep in the class** plus the stored list, and `StudentRecordings` in the student view is a "past classes"
list that downloads through the Android bridge where one exists and through a normal link otherwise.

The Go gateway is a public TLS front for loopback shards, so it must not let a recording write look local:
`needsTeacher` now answers true for `POST`/`DELETE` on `/api/recordings/…`, while `GET` stays open to the
share ticket that the shard checks. A gateway test pins both halves.

**Consequences.**

- A LAN class keeps its recordings on the teacher's machine and any student with the link can watch them;
  nothing leaves the classroom network.
- The store is per room and per server directory, not a fleet store: two gateway shards do not share
  recordings, and there is no retention policy beyond the caps. It is a classroom archive, not a video
  platform.
- Anyone holding the room link can watch a recording, exactly like the board stream — this is link-scoped,
  not identity-scoped, and it must not be described as a private archive.
- A WebM written by `MediaRecorder` is not seekable until it is remuxed; the browser can play it from the
  start. Remuxing to a fast-start MP4 is a future task, not a claim.
- `tokio-util` (`io` feature, MIT) enters the server for `ReaderStream`, so a download is a stream rather
  than a `read` into memory. It is on the free-dependency list.

**Rejected.** Keeping recordings in the classroom SQLite file (a 300 MB blob per lesson, rewritten on every
snapshot). Base64 in JSON (a third more bytes, and the whole file in memory twice). A gateway-side store
(the file belongs beside the shard that owns the room, and the shard already knows the ticket). An HLS/segmented
archive (a transcoder and a licence decision this milestone does not own).

### ADR-100 amendment — the words on a page can also be selected

The search index stored a page's words as one string. That made a page findable but not selectable: a teacher
who wanted to copy a formula out of the book had to retype it. `pdf-import.ts` now also reads the **geometry**
of each printed line (`groupTextLines`: PDF.js gives runs with a matrix, the runs are grouped by baseline with
a small tolerance, sorted by x, and joined with a space where the gap is wider than a fifth of the line
height). The index stores `{v: 2, pages, boxes}` — a version-1 plain list still loads and simply has no boxes
— capped at 700 KB for the boxes and 900 KB for the whole index; past the box budget the words stay
searchable and the boxes are dropped.

`BookBody` paints those boxes as transparent `<text>` over the page picture, scaled with the same
`xMidYMid meet` fit the image uses, in page units. Selection therefore survives zoom and pan without any
coordinate maths in the view, and copying a line gives the words. Two limits are deliberate: only a PDF is
indexed this way (a DOCX or PPTX page is laid out by us, not by a PDF text layer), and the words still never
ride the snapshot — a student's page remains a picture.

The painted text is interactive (`pointer-events` on the text), which is why a press on a line selects words
instead of starting a chalk stroke. That is safe because the book body itself is not draggable — a book is
moved from its frame and the dock — and the board's surface check is untouched.

## ADR-102 — A hand-drawn shape is straightened as the pen lifts

**Context.** A teacher with a finger or a stylus on a panel draws a circle that is almost a circle. Every other
classroom panel tidies that up, and on a board that is read by a camera at the back of the room the tidying is
worth more than the freedom of a wobbly line. A full handwriting recogniser (a model download) is out of scope
for an offline build.

**Decision.** `engine/shape-recognize.ts` classifies one finished stroke as a line, a circle, a rectangle (a
square when it is square) or a triangle, using geometry only: deviation from the chord (6%), whether the ends
meet (30% of the diagonal), the **enclosed area as a fraction of the bounding box** (79% ring, ~100% box, 50%
triangle) and the fit of three equally-spaced corners. `Board.addStroke` takes a fourth `snap` argument; the
chalk is added first and the shape replaces it in a second history entry, so **one undo gives the teacher's own
hand back**. `Classroom.snapShapes` (snapshot-saved, default on) drives it and the top strip carries a **◻
Shape** toggle. The highlighter never snaps, and anything under 60 units or ambiguous stays free-hand ink.

**Consequences.** A guessed shape can cost one undo, never a lost lesson; a squiggle is never "corrected". The
recognition is deliberately narrow — ellipses, arcs and arrows are not recognised and remain ink.

**Rejected alternatives.** A neural sketch model (a download, a runtime, no offline story); snapping on
pointer-up without a second history entry (one undo would erase the whole mark instead of restoring it); testing
the box by distance to the bounds, which marks every circle as a rectangle because `|cos|² + |sin|² = 1`.

## ADR-103 — The presented screen takes ink

**Context.** `present screen` shows the teacher's own laptop to the class, but a teacher who wants to point at a
line in a PDF had to stop presenting and go back to the board. Every classroom panel lets the pointer draw on
the shared screen.

**Decision.** An annotation is **not** a board object. `engine/annotate.ts` stores strokes in a **0..1000
square** (`normalizePoint`, `strokePath`, `parseAnnotations`), `Classroom.annotations` carries them in the
snapshot, `PresentInk` inside `TeacherCamera` draws them on the teacher's preview, and `StudentVideo` paints the
same strokes over the presented feed. The list keeps the newest 80 strokes, a malformed saved entry is clamped
or dropped, and **clear ink** is one tap. Ink is not in undo and not in the PNG export: it belongs to the
presentation, not the lesson.

**Consequences.** Both overlays use `preserveAspectRatio="none"` over the video box, so the ink lines up exactly
when the teacher's preview and the student's stage have the same aspect ratio, and proportionally otherwise. The
student tile became a wrapper div (`.teacher-feed-wrap`) so the overlay can sit over the feed.

**Rejected alternatives.** Board objects for the ink (they would land in undo, export, replay and the saved
lesson); pixel coordinates (a phone and a projector would disagree).

## ADR-104 — A student can cast their screen

**Context.** A student answering at the board had only their camera. Panels let a participant share a screen.

**Decision.** `StudentCameraLink.replaceVideo(track)` swaps the **outgoing video sender** in place, so the lesson
and the audio keep running and no renegotiation happens; the display track's `ended` event gives the camera back.
When the link never sent a picture the call answers `false`, the display track is stopped and the student reads
`এই সংযোগে স্ক্রিন যায় না`. The SFU path is best-effort through a LiveKit local track's own `replaceTrack`.

**Consequences.** Screen capture needs a secure context and `getDisplayMedia`; the Android WebView has neither,
so a phone student cannot cast and is told so. A cast screen replaces the camera rather than adding a tile.

**Rejected alternatives.** A second transceiver per screen (a renegotiation mid-lesson, and the mesh path would
need a second offer); publishing from the SFU only (the LAN class would lose the feature).

## ADR-105 — A PPTX chart is drawn from its own numbers

**Context.** Slides imported through `pptx-import.ts` showed text and pictures only, so a lesson built around a
bar chart arrived as a blank half-slide.

**Decision.** `src/chart-import.ts` reads `c:barChart`/`c:lineChart`/`c:pieChart` (with the 3-D and doughnut
variants) through the **cached** `c:val/c:numCache` values, categories from `c:cat` and the title from `c:title`,
and `drawChart` paints bars, a polyline or slices into the lower half of the slide under the bullet text. A chart
whose numbers were never cached is refused (`parseChart` → `null`) rather than drawn as an empty box.

**Consequences.** Most real decks now render their chart; SmartArt, transitions and embedded video still do not.
The chart is a picture of the numbers, not a linked object: editing it on the board is not offered.

**Rejected alternatives.** Reading the embedded workbook (`ppt/embeddings/*.xlsx`) — a second ZIP parser for
numbers the cache already holds; skipping charts and printing "chart here" (a teacher cannot teach from that).

## ADR-106 — A question bank on the teacher's device, and an essay scaffold instead of an essay

**Context.** Teachers asked for two things at once: a paper they can build from questions they already wrote, and
help for the essay questions the offline engine refuses to invent answers for. Both had to work with no server,
no account and no model.

**Decision.** `engine/question-bank.ts` holds the bank (`parseBank` repairs every field, `pickPaper` picks
deterministically up to a marks target and skips a question that would overflow it, `bankCsv` escapes quotes),
`essayLines` writes the three NCTB parts with the sentence starter for each, and `Classroom.writeSheet` puts a
paper or a scaffold on the board as **one text block in one undo step**. The panel keeps the bank in
`localStorage` under `vclass.bank.v1`.

**Consequences.** A paper is reproducible: the same bank and the same target give the same questions. Nothing is
marked, scored or uploaded. An essay gets a skeleton, not an answer — the plan says literature essays are not
attempted, and this ADR keeps that promise while making the lesson usable.

**Rejected alternatives.** Generating essay text with the AI sidecar (a fabricated answer a student would copy);
a server-side bank (an account and a network for a list the teacher already has).

## ADR-107 — A recording gets a shelf page, not a corner of the classroom

**Context.** A finished recording was listed inside the teacher's recording panel, among the recorder controls,
where a teacher watching back after school had to scroll past buttons that were no longer relevant — and on a
phone the classroom board made the panel hard to reach at all.

**Decision.** `?view=recordings` is a page of its own (`views/RecordingsView.tsx`): the room comes from
`readRelayConfig`, the list from `listRecordings`, the player is one `<video>`, and download goes through
`saveBlob` because the APK has no download shelf. Delete asks first. `recordedAtLabel` is the single date format
for a recording. The recording panel carries one link to the page.

**Consequences.** The shelf works on a phone and needs no board. It still needs a reachable classroom server:
there is no copy of the video on the device other than the one the teacher already downloaded.

**Rejected alternatives.** A modal inside the classroom (the board's keyboard and pointer handlers keep stealing
focus); a separate player application (a second runtime for one `<video>` tag).

## ADR-108 — One window, several rooms

**Context.** A teacher with a timetable takes more than one class in a day, and the roster of rooms was one room
per window: opening a second room meant a second window, and the first board was lost when the tab was reused.

**Decision.** `engine/rooms.ts` keeps one saved class per room in this browser (`vclass.rooms.v1`, 12 rooms, a
broken book reads as empty), `Classroom.switchRoom(room)` saves the open board under its room, loads the target
room's class, and starts an untouched room on an empty board; `RoomSwitcher` in the header does the same and
calls `saveRelayConfig({ ...relay, room })` so the publisher follows. `useClassroom` seeds `classroom.room` from
`readRelayConfig()`.

**Consequences.** One window can move between classes without losing a board. It is **not** several live
classrooms at once: a tab still publishes one room, the quiz/register/feed panels answer for the room the relay
config names, and a switch is a save + load, so an in-flight recording or a live share belongs to the room that
was open.

**Rejected alternatives.** Several `Classroom` instances rendered side by side (every panel, publisher and voice
hook would need a room key, and the teacher would still only look at one); a server-side room list (an account
and a network for a drawer of names).

## ADR-109 — SmartArt is read as text, because a layout engine is not a lesson
**Context.** ADR-105 gave PPTX slides their charts. SmartArt was still missing, and a slide that is one SmartArt
diagram rendered as a title and nothing else.
**Decision.** `src/smartart-import.ts` reads the diagram data part a slide's `relIds` points at and returns the
text of every point in document order; `drawSmartArt` prints them as a numbered stack in the body area, and
`pptx-import.ts` collects a diagram per slide beside its charts. Only DrawingML runs are read, because a
wildcard `t` lookup matches both `a:t` and the wrapping `dgm:t` and every line would appear twice.
**Consequences.** The content and the order survive; the drawing does not match PowerPoint's shapes and arrows.
That is stated in the panel and the docs — a SmartArt-heavy deck is readable, not faithful.
**Rejected alternatives.** A layout engine for `dgm:layoutDef` (weeks of work for one file type); rendering the
diagram as a picture (no such part exists in a PPTX — only the drawing instructions do).

## ADR-110 — Pages over a scrolling board are break lines
**Context.** Every brand whiteboard (SMART Notebook, EZWrite) has a page sorter: thumbnails, jump, reorder, and
"a new page starts here". V-Class had one tall scrolling board plus a PDF book, so a teacher had no way to say
"question three is on page two" and no way to move a finished part of the lesson below the new part.
**Decision.** A page is a **break line** at a y coordinate in `Classroom.pageBreaks`, saved in the snapshot.
`engine/pages.ts` turns the lines plus the writing into pages (`pagesOf`), maps a y to its page (`pageAt`),
adds/removes a line, and swaps two adjacent pages. `PageSorterPanel` shows a thumbnail per page (object boxes at
their real place), a tap to bring the page on screen, `↑` to swap it with the page above, and `✕` to drop the
seam. `BoardLayer` paints the seams dashed and numbered, in the teacher view only. Swapping moves every object of
both pages in one `updateMany` call, so one undo restores the lesson.
**Consequences.** Nothing is rewritten and no object moves unless a page is swapped; the board stays one surface,
so scrolling, zoom, fit and the book are untouched. A seam past the writing shows an empty page — the sorter says
`0 বস্তু`, which is honest. Reordering is an adjacent swap, not drag-and-drop.
**Rejected alternatives.** A real paged document (a list of boards) — it would break the scroll, fit, spotlight
and book contracts and every saved class; virtual pages derived from a fixed height — a teacher's page would then
move whenever a block grew.

## ADR-111 — A block on the board can be read out loud
**Context.** Every brand board can read its text (EZWrite's Read aloud, SMART's text-to-speech), and a class with
weak readers benefits most. V-Class removed automatic narration (ADR-041/082) because a voice talking over the
teacher was wrong, but a **teacher-triggered** read of one block is a different thing.
**Decision.** `engine/read-aloud.ts` turns the selected objects' `text` into a sentence and hands it to the host
voice through the existing `engine/speech.ts` engine, now with a rate. LaTeX commands are dropped rather than
spelled out (`\frac{1}{f}` reads as `1 f`), empty and erased blocks are skipped, `mixed` speaks as Bengali, and
the speed is clamped to 0.5–1.4 with four presets (0.65 / 0.8 / 1 / 1.2). The control sits in `ObjectTools`, so
it appears only when something is selected.
**Consequences.** Offline, free, no model download, but the voice is the OS voice: Bengali quality depends on the
host's installed voice packs, and a device with none answers "no voice on this device" instead of failing
silently. Nothing is spoken automatically.
**Rejected alternatives.** A neural Bengali TTS in the bundle (hundreds of MB, licence review, and the class
already hears the real teacher); reading the whole board on every write (that was ADR-041, and it was wrong).

## ADR-112 — A connector is an arrow whose ends live on two objects
**Context.** Every diagram in a maths or science lesson is boxes and arrows, and in a fixed whiteboard an arrow is
a dead line: move a box and the arrow points at nothing. Brand boards keep the arrow attached. Ours had arrows
(spoken and toolbar) but no attachment.
**Decision.** `BoardObject.connector = {from, to}` marks an arrow as attached. `engine/connectors.ts` computes the
box and the turn from the two boxes: the arrow leaves each **edge** (never a centre), the box is the segment
between the anchors, and the turn is the segment's angle — the board already rotates about a box's centre, so a
normal `arrow` renders it with no renderer change. `Board.connectObjects` creates it, `Board.refreshConnectors`
re-aims every attached arrow after a move and after an erase (an erased end leaves the arrow where it was drawn, as
a plain arrow), and `Classroom.connectSelection` exposes it for exactly two selected objects.
**Consequences.** Move, erase, undo, save, replay and PNG/SVG export work because a connector is an ordinary
object; the re-aim is part of the move's single history entry, so one undo puts both the box and the arrow back.
An arrow with a delete end is not re-attached later — honest, and no hidden constraint solver.
**Rejected alternatives.** A graph model with ports and routing (Anchors, elbow routing) — too much for the first
version; SVG markers attached in the renderer only — the saved board would disagree with the screen.

## ADR-113 — Manipulatives are ordinary board objects
**Context.** Young classes need dice, a spinner, a fraction bar and a clock. A separate "widget" layer would need
its own move/erase/save/replay/export paths.
**Decision.** `engine/manipulatives.ts` is a pure builder: `buildManipulative('dice' | 'spinner' | 'fraction' |
'clock', x, y, options)` returns ordinary `NewObjectInput`s (text, rects, a circle, two lines with a turn).
`Classroom.addManipulative` adds them through `Board.addMany`, so they are **one undo step**. Randomness is an
injected function, so a test pins a roll. Dice and spinner write their result as a text line; the fraction bar is
`parts` rectangles plus its label; the clock is a circle plus two hands turned by `clockHands`, labelled in Bengali
numerals.
**Consequences.** Everything that already works on a block works here. Nothing is animated — the roll is instant,
which is honest for a text result and avoids a second animation contract. A real spinning wheel would be a new
object type and needs its own ADR.
**Rejected alternatives.** A `dice` object type with a face count (a new type to move, save, export and replay);
an animated spinner (a frame loop in the engine for a feature nobody asked to watch).

## ADR-114 — The speech number comes from one command
**Context.** The roadmap's first decision gate is Bengali WER, and `benchmark.py` scored files a human had to build
by hand. Nobody was going to do that.
**Decision.** `services/ai/vclass_ai/report.py` goes from a folder of `lesson.wav` + `lesson.txt` pairs to a
Markdown report: `pair_folder` pairs by stem, `transcribe_folder` runs whichever offline backend the model
directory holds, `score_pairs` scores line by line, `summarise` returns a **length-weighted** WER/CER (a mean of
per-line rates is not a corpus WER), `verdict` applies the published gate (<15 % usable, 15–30 % repair, >30 %
change the model), and `markdown_report` writes the table plus two honest paragraphs about what the number is not.
`--min-hours` refuses to publish a report under a stated amount of audio, `--hypotheses` scores an existing run
without a model, and `--json` writes the machine-readable form.
**Consequences.** Measuring is one command once audio exists; the harness still ships no corpus and no weights, so
no WER is claimed yet.
**Rejected alternatives.** Averaging per-line rates (over-weights short lines); reporting without the hours
(a number with no denominator is not evidence).

## ADR-115 — A shape can hold a picture
**Context.** A labelled diagram is often a real photo inside a labelled outline: a leaf inside a circle, a cell
inside a rectangle. V-Class could import a picture as its own object and could draw a shape, but not the two
together, so a teacher covered the picture with a shape by hand.
**Decision.** `BoardObject.fill = {src, alt}` on a `shape`. `BoardLayer` clips the image with a `clipPath`
matching the outline (ellipse for a circle, polygon for a triangle, rounded rect otherwise) and paints it
`preserveAspectRatio="xMidYMid slice"`, so the picture fills the box without distortion. `Classroom.fillShape`
applies the same validation as `addImage` — a local PNG/JPEG/WebP data URL under 3 MB, never a remote URL — and
refuses anything that is not a shape. The control is `🖼 ছবি ভরো · Fill` in `ObjectTools`, visible only when a
shape is selected.
**Consequences.** The image lives in the saved class like any other, and move, turn, erase, undo, replay and
export work because the fill rides on the shape. An exported PNG/SVG keeps the picture only if the export path
inlines data URLs, which it already does for image objects.
**Rejected alternatives.** A separate `image` object plus a mask object (two things to keep aligned); CSS
`background-image` (it does not survive the SVG export).

## ADR-116 — A class roll with join codes, and a gradebook that joins on the roll
**Context.** The register, the quiz and the homework all keyed on a **self-declared name**, so two students called
রফিক collapsed into one row and a mark could land on the wrong child. The roadmap's step 2 is identity before any
"record", and accounts are the wrong shape for a Bangladeshi classroom that has no email per child.
**Decision.** No accounts. `src/roster.ts` is a **class roll**: the teacher types the names once
(`parseNameList` — one per line or comma separated, trimmed, capped at 200), `buildRoster` numbers them and gives
each a six-character **join code** from an alphabet with no `0/O/1/I/L`, and refuses a repeated name instead of
merging it. The roll is stored per room (`vclass.roster.<room>`) and prints or downloads as CSV. A student types
the code once on their device (`JoinCard`), which stores `vclass.identity.<room>` = `{id, name, code, joinedAt}`;
the check-in and every later form use **that name**, not a typed one. `src/gradebook.ts` builds one row per roll
entry — present/absent from the register, the mean quiz percentage, the homework count, and the mean of the parts
that exist — joining on `studentId` when a submission carries one and on the roll name otherwise, and exports CSV.
**Consequences.** The same-name bug is closed for anything that carries an id or comes through the roll, and the
teacher can hand out a printed sheet of codes. It is **not** authentication: a code is a classroom key that anyone
holding it can use, the roll lives in the teacher's browser, and the gateway still stores self-declared names. That
is stated in the panel, in `apps/web/README.md` and here. Server-side enforcement (a signed student token per
code, a roster on the gateway) is the next step and needs its own ADR.
**Rejected alternatives.** Email/password accounts (a class of 40 children with no email); a shared class code
(no per-student identity at all); matching on name plus roll number typed by the student (still self-declared, and
one typo loses the mark).

## ADR-117 — The roll lives on the gateway, and a student token names every write
**Context.** ADR-116 put the roll in the teacher's browser, which fixed the same-name bug for anything that carried
an id but left the server still trusting a typed name: a student could still check in, answer a quiz or hand in
homework as anybody. Identity that only the browser believes is not identity.
**Decision.** `services/gateway/roster.go` keeps the roll **per room on the gateway**:
`POST /api/gateway/roster/{room}` (teacher token) takes the names and mints the codes server-side, refusing a
repeated name with 409 and the duplicate list; `GET .../{room}` returns the roll to the teacher;
`POST .../{room}/join` takes a code and answers **only** `{studentId, name, token}` — never the roll, never another
name. The token is `HMAC-SHA256(secret, room ‖ id)` truncated to 16 bytes, so the gateway verifies it without
storing sessions; the secret is per process (a restart re-issues tokens, and a student re-joins with their code).
`Roster.nameFor` is the single rule the three student writes now share — the register check-in, the quiz answer and
the homework submission: a room **with** a roll takes the name from the token and refuses a tokenless write with
**401**, and a room **without** a roll keeps the old typed-name behaviour, so an existing class is not locked out.
The roll snapshots to `<data>/roster.json` with `--data`. The web side (`src/roster.ts`) publishes the roll and joins
through the gateway when a room is configured, keeps the token in `vclass.identity.<room>`, and sends it as
`x-vclass-student`; the browser-only roll remains the offline path.
**Consequences.** A mark, a check-in and a paper now land on the child the teacher enrolled, and a self-declared name
cannot create a row in a class that runs on the roll. What this is **not**: the code is a bearer secret (whoever holds
it is that student for that room), the teacher's own token is still the only operator authority, there is no
password reset beyond re-issuing the roll, and the gateway's roll is one directory per gateway, not a fleet store.
The gradebook stays a bookkeeping aid, not a gradebook of record.
**Rejected alternatives.** Storing a session per student (a restart or a second gateway loses it); signing the name
in a cookie (no binding to the roll); deriving the token from the code (a code is short and guessable, so the token
must be independent of it).

## ADR-118 — A gradebook panel, and a student token that survives a restart
**Context.** ADR-116 built the gradebook engine and ADR-117 made the roll authoritative on the gateway, but a teacher
still could not **see** a student's whole subject in the app, and a gateway restart invalidated every student token
because the signing key lived in memory.
**Decision.** `components/GradebookPanel.tsx` shows one row per roll entry — roll number, name, present/absent, mean
quiz percentage, homework count, and the mean of the parts that exist — with a class average and a CSV download.
`gradebookInputFromMarks` turns the existing mark sheet (`marks.ts`, which already merges register, quiz and homework)
into gradebook input, and an `unknown` roll state is **not** counted as absent. With no gateway the panel shows the
roll alone and says so. `Roster.loadSecret` keeps the token signing key in `<data>/student-secret` (32 bytes, `0600`,
atomic write), so a token minted before a restart still names the same child; without `--data` the key stays per
process and a student re-joins with their code.
**Consequences.** The identity chapter is now usable end to end in the UI: roll → code → token → check-in, quiz and
homework → one gradebook row → CSV. The panel still says "bookkeeping, not a record of identity" in the UI, because a
join code is a bearer secret.
**Rejected alternatives.** A second aggregation pass over the raw quiz/homework APIs (the mark sheet already does it,
and two derivations would drift); keeping the secret in memory (a restart logged out a whole class mid-lesson).

## ADR-119 — A hand-written digit becomes a digit, and the teacher can teach the recogniser
**Context.** The board accepts chalk, and `shape-recognize.ts` snaps a clean line, circle, box or triangle into a
shape — but a hand-written **digit** was just ink, so "3x + 4 = 10" had to be spoken or typed. A neural handwriting
model is the honest answer in the long run, but it needs a training set, a licence review and a download, and it would
still be wrong on a new teacher's hand.
**Decision.** `engine/handwriting.ts` recognises **0–9** with the $P point-cloud matcher: a stroke is resampled to 32
evenly spaced points, moved and scaled into a unit box, and compared against ten built-in digit shapes by symmetric
nearest-point distance. It answers only when the best match is under `0.22` **and** beats the runner-up by `0.02`;
otherwise it returns `null` and the ink stays. `learnDigit` stores the teacher's own stroke as a template for a chosen
digit in `vclass.handwriting.taught.<room>`, and a taught template wins because it is the nearest cloud — so accuracy
grows with use and the teacher's hand stays their own. `Classroom.readHandwriting(id)` swaps the stroke for a text
object holding the Bengali glyph (`০`–`৯`, or Latin when asked) in **one** history entry, so a single undo brings the
ink back; `teachHandwriting(id, digit)` records a stroke. `ObjectTools` offers **✍ অঙ্ক পড়ো · Read digit** and a
**✎ শেখাও · Teach…** picker for the selected chalk.
**Consequences.** A number written on the board can become board content without speech, and the recogniser improves
without any download. What this is **not**: full handwriting recognition. Only single digits, only when sure, Latin
letters and Devanagari words are out of scope, and a teacher's hand on a tiny phone screen will be refused more often
than on a large board. A trained model remains the next step and would slot in behind the same `recogniseDigit` call.
**Rejected alternatives.** Shipping a pretrained MNIST-style CNN (wrong domain: thin centred digits, not chalk on a
800–4000 px board, and it would still need a download); topological rules alone (a `3` and an `8` differ by one gap on
a real chalk stroke, and the rule set grew unreadable); guessing on an ambiguous stroke (a wrong digit on a maths board
is worse than no digit).

## ADR-120 — The roll reaches the LAN server, so an offline class has identity too
**Context.** ADR-117 put the roll on the Go gateway and ADR-118 gave it a gradebook panel, but a **LAN-only** class — the
mode a school without internet actually runs — still trusted the typed name, because the Rust server had no roll.
**Decision.** `crates/vclass-server/src/local_roster.rs` answers the gateway's own contract on the same paths:
`GET/POST/DELETE /api/gateway/roster/{room}` (teacher token) publishes, reads and clears the roll, and
`POST /api/gateway/roster/{room}/join` (room share ticket) takes a code and answers **only** `{studentId, name, token}`.
Codes are six characters over `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no `0/O/1/I/L`, so a code can be read aloud and
typed), unique per room; a repeated name is refused with 409. The token is `HMAC-SHA256(secret, room|id)` truncated to
16 bytes, compared in constant time, and the secret lives in `<data>.roster-secret` so a restart does not log the class
out. **Amended by ADR-127:** the token is now `HMAC-SHA256(secret, room|id|code)`, and a re-publish keeps the id and
code of a name that is already on the roll, so editing a roll revokes one code instead of all of them. `LocalRoster::name_for` is the one rule the LAN check-in, quiz answer and homework paper share: a room with a
roll takes the name from the token and answers **401** without one, a room without a roll keeps the typed-name path.
The roll snapshots to `<data>.roster`, and the web app needs **no change** because it already calls
`/api/gateway/roster/...` and sends `x-vclass-student`.
**Consequences.** Offline, gateway and gradebook now agree on who a student is, and the same roll drives both. The
limits stay the same as the gateway's: a code is a bearer secret, the roll is per server (not a fleet store), and a
join is a link-scoped claim rather than an account.
**Rejected alternatives.** A second LAN-only API shape (the web would need two paths and the parity would drift);
storing a session per student (lost on restart); trusting the share ticket as identity (one link, many students).

## ADR-121 — A page can be dragged to another row, and a page can be thrown away
**Context.** ADR-110 made a page a break line on the tall board, and the sorter could only trade a page with the one
below it (`↑`) or drop a seam. A teacher who wrote page four first had to press `↑` three times, and a page written by
mistake could only be emptied block by block — the seam stayed, so the sorter still counted it.
**Decision.** `pages.ts` gains `movePagePlan(breaks, from, to, bottom)`: the pages keep their heights, only the order
changes, and it answers the new seams plus a `shift(y)` for every object. `Classroom.movePage(from, to)` applies that
shift to every object in **one** `updateMany`, so a drag from row four to row one is one undo step instead of three.
`Classroom.deletePage(index)` erases the page's blocks, drops its two seams and pulls the pages below up by its height,
also in one step. The sorter is now a drag-and-drop list (`draggable` rows, a dashed drop target) with `↑`, `↓` and
`🗑` for the same moves without a pointer.
**Consequences.** The seams are not part of the board's own history, so `Board.historyDepth` was added and a page edit
records `{depth, before, after}` beside it; `Classroom` follows undo and redo and restores the seams that step carried.
Without that, undoing a page move left a seam cutting through a block. Deleting the only page is refused — that is
"clear the board", a different action with its own confirmation.
**Rejected alternatives.** Re-implementing the sorter as one swap per row (three undos for one gesture); making seams a
board object (every existing board path — duster, export, snapshot — would need a special case); dropping the seam on
delete but keeping the blocks (the sorter would still show an empty page the teacher thought they had removed).

## ADR-122 — A hand-written capital becomes a capital, in its own alphabet
**Context.** ADR-119 reads a single hand-written **digit** with the $P point-cloud matcher. A teacher writing `A` on the
board still got ink, and the honest question was whether to put the 26 capitals into the same list as the ten digits.
**Decision.** The matcher is split into `pickGlyph(cloud, templates, tune)` and two thin callers: `recogniseDigit`
(unchanged alphabet, unchanged thresholds) and `recogniseLetter` over `BUILTIN_LETTERS`, 26 plain capitals drawn in the
same 0..1 box. The alphabets stay **separate**, because one upright stroke is a `1` in one list and an `I` in the
other and only the teacher knows which they are writing; `Classroom.readLetter(id)` is the letter path and
`ObjectTools` offers **🅰 অক্ষর পড়ো · Read letter** next to the digit button. Letters weigh two extra cues: a template
that needs a very different number of pen lifts is pushed away by `0.02` (`E` against `F`, a ring `O` against a `Q`),
and the ambiguity margin is `0.012` instead of the digits' `0.02`, because 26 capitals crowd a small box — an `O` and a
`C` that closes on the right differ by a few points. `learnLetter`/`loadTaughtLetters`/`clearTaughtLetters` keep the
teacher's own hand per room in `vclass.handwriting.letters.<room>`, and `teachHandwriting(id, symbol)` now takes a digit
**or** a capital.
**Consequences.** `C`, `K`, `H`, `V`, `L`, `T`, `O` and the rest are read from chalk without speech, and a taught
capital wins over the built-in shape exactly as a taught digit does. What this is **not**: handwriting recognition. One
capital at a time, no lower case, no words, and **no accuracy on real hands is measured** — the built-in shapes and the
tests were drawn by the same hand, so a real classroom will refuse more often than the test suite suggests. A trained
model would slot in behind the same call.
**Rejected alternatives.** One shared alphabet of 36 glyphs (every `1`/`I`, `0`/`O`, `5`/`S`, `2`/`Z` pair becomes a
coin toss the matcher refuses); a second matcher library (a download, a licence review, and the same lack of data);
lower case as well (more shapes that differ by one ascender, with no measured benefit).

## ADR-123 — The die tumbles before it answers
**Context.** ADR-113 builds the manipulatives as ordinary board objects, and a roll wrote `🎲 3 + 5 = 8` in one go. The
class saw a result appear; nothing rolled, so the die was a random-number display rather than a die.
**Decision.** `manipulatives.ts` gains `rollFrames(count, frames, random)` and `spinFaces(faces, frames, random)`: the
frames a die or a wheel passes through, with the **last** frame as the result. `diceRandom(faces)` and
`spinRandom(faces, picked)` hand the builder exactly the randomness that writes those faces, so the face the class
watched is the face on the board instead of a second, invisible roll. `ManipulativesPanel` plays the frames with a
timer chain (~1 s, 60 ms then 90 ms apart), disables both buttons while it plays, shows the frames in a live region, and
clears its timers on unmount; `prefers-reduced-motion` keeps the frames and drops the shake.
**Consequences.** A roll is a moment in the lesson rather than a number, and the board still receives one ordinary text
object, so one undo removes it and nothing new rides in the snapshot. The animation is presentation state only: a
reloaded class shows the result, never the roll. It is a short local animation, not a physics simulation.
**Rejected alternatives.** Animating board objects frame by frame (each frame would be a history entry, or a special
case that the duster, export and replay would have to learn); a CSS 3-D cube (a new visual language for one control,
and the result would still need a second roll to reach the board).

## ADR-124 — A connector can turn a corner, and it can be labelled
**Context.** ADR-112 makes a connector an ordinary `arrow` object whose box is the segment between two boxes' edges,
re-aimed after every move. A straight line is enough for two objects side by side; a class that joins a box on the left
of the board to one on the right, with a third box between them, drew a line straight through the third box. There was
also no way to say what the arrow meant.
**Decision.** `connectors.ts` gains `ConnectorRoute` (`straight | elbow`), `elbowPlan(from, to)` and
`connectorPlan(from, to, route)`. An elbow is two right-angled segments: the line leaves the first box on the edge that
faces the other, runs across (or down) to the second box's own column, and arrives there. The box is the axis-aligned
bounding box of the three points and the arrow is **not** turned; the polyline is stored **normalised 0..1 inside the
box** on the object (`connector.points`), so `BoardLayer` paints it without asking the engine anything, and
`Board.refreshConnectors` re-aims it after a move exactly as it re-aims a straight one. `Board.setConnectorRoute` and
`Board.setConnectorCaption` are ordinary `update` calls, so each is one undo step. `connector.caption` (max 40 chars) is
printed beside the middle of the line; it is **not** `label`, which stays the spoken handle.
**Consequences.** Two objects on opposite corners of the board can be joined without the line crossing the writing, and
the arrow can carry a word. Move, erase, undo, save, replay and export are unchanged because the elbow is still one
`shape: 'arrow'` object. An elbow is one turn, not a router: it does not dodge a third box, and it does not curve.
**Rejected alternatives.** A real orthogonal router (a graph search over obstacles, with a new snapshot field and new
failure modes, for a drawing a teacher can simply drag); a curve (`path` with control points, which would need the
arrowhead and the caption to follow an arc, and a bezier's control points cannot be stored in a box); turning the elbow's
box (a rotated L no longer meets the two boxes it belongs to).

## ADR-125 — A cubic without a rational root is answered offline, numerically and checked
**Context.** ADR-091 solves a cubic by finding a rational root, dividing it out and solving the exact quadratic factor.
`x³ + x + 1 = 0` has no rational root, so the engine threw and the class depended on the optional SymPy sidecar — which
is not running on a LAN-only classroom or on a phone.
**Decision.** `engine/math/cubic.ts` depresses the cubic (`x = t - shift` → `t³ + pt + q`), reads the discriminant
`(q/2)² + (p/3)³` **exactly as a `Frac`**, and then: one real root → Cardano's formula; three real roots (Δ < 0) → the
trigonometric form; Δ = 0 → the double root `u = ∛(q/2)` and the single root `-2u`. Cardano loses digits when its two
cube roots nearly cancel, so each estimate is polished with up to eight Newton steps on the depressed cubic, then
**substituted back** twice: the unrounded root must satisfy `|f(r)| ≤ 1e-9 · scale` and the 6-decimal root that will be
printed must satisfy `|f(r)| ≤ 1e-4 · scale` (`scale` is the polynomial's own size at `r`). A root that fails either
check returns `null` and the solver throws, so the class still gets "start the SymPy service" rather than a wrong
number. `solver.ts` writes the answer as a script — standard form, the depression, the depressed cubic, the
discriminant, the formula, the roots — and its last line says the answer is rounded to 6 places.
**Consequences.** `x³ + x + 1 = 0` answers `x = -0.682328`, and `x³ - 3x + 1 = 0` answers all three roots, with no
service running. The exact surds of a cubic are still SymPy's job, and the board says so instead of pretending a
decimal is exact. A cubic whose coefficients make the substitution check fail (a near-triple root, for instance) still
escalates.
**Rejected alternatives.** Bisection over the real line (needs sign-change brackets, misses a double root, and is slower
for the same answer); keeping the escalation and calling it a limitation (the case is common in a Class 9 paper, and the
service is optional by design); returning the raw double-precision estimate without the substitution check (an
unverifiable number on a blackboard is worse than an honest refusal).

## ADR-126 — A local SVG may fill a shape, once anything active is out of it
**Context.** ADR-115 fills a shape with a picture clipped to its outline, but only a base64 PNG/JPEG/WebP. A school's own
logo, a geometry diagram exported from a drawing tool and every icon on a laptop is an SVG, so the feature refused the
most common file a teacher has.
**Decision.** `engine/svg-fill.ts` accepts `data:image/svg+xml` (base64 or percent-encoded) after a check: it must hold
an `<svg>`, be under 400 KB, and carry none of `<script`, `<foreignObject`, `<iframe`, an `on…=` handler, `javascript:`,
or an `href`/`xlink:href` pointing at `http(s):` or `//`. What survives is **re-encoded** as a clean
`data:image/svg+xml,` URL on the object, so the stored fill is the checked text and not the file. `Classroom.fillShape`
takes either a raster data URL (`rasterFillSrc`, unchanged rule) or a clean SVG, and says which rule refused it.
`ObjectTools`' file picker now offers `image/svg+xml`.
**Consequences.** A logo or a diagram fills a circle or a triangle and is clipped like a photograph, offline, with
nothing uploaded. An SVG is drawn inside an `<image>`, where a browser runs no script, so the sanitiser is a second
lock rather than the only one. It is a **check, not a full sanitiser**: a malformed SVG that passes the patterns is
still drawn by the browser's own parser, and an SVG that references a local font or a gradient definition may render
differently from the tool it came from. The server never sees the file, so there is no server-side check either.
**Rejected alternatives.** Rendering the SVG to a canvas first (a tainted canvas for anything with an outside
reference, and a lossy conversion for text); accepting SVG without a check (a `javascript:` link inside a fill is one
click away from being a hole, and "the browser does not run it" is a claim about today's renderers); a full DOM-based
sanitiser library (a dependency, a licence review and a bundle for a picture fill).

### ADR-127 — A code can be reissued, and a roll edit keeps the other codes

**Context.** ADR-116/117/120 gave a class a roll of join codes: the teacher types the names once, each student gets a
six-character code, and the code names them for a check-in, a quiz answer and a homework paper. Two things were wrong
with the first version. Publishing a roll **replaced** it and minted a fresh code for every name, so removing one child
or adding one latecomer invalidated the code on every other child's card. And there was no way to retire a single code
at all: a code written on a desk, photographed, or read out to a friend stayed valid until the whole roll was rebuilt.

**Decision.**

1. **A re-publish preserves what it can.** Both writers (`Roster.publish` in Go, `LocalRoster::publish` in Rust) match
   an incoming name against the roll already stored, case-insensitively, and keep that entry's **id and code**. A name
   that is new gets a fresh code from the alphabet without `0/O/1/I/L`; a name that is gone is dropped, and its code
   stops joining. The roll number is renumbered by the new order, because it is a position, not an identity.
2. **A token carries the code.** `token = HMAC-SHA-256(secret, room ‖ id ‖ code)`, truncated to 16 bytes, in both
   writers. It was `room ‖ id` before. This is what makes a reissue a revocation rather than a cosmetic change: the
   device that joined with the old code holds a token minted from it, and that token stops naming anybody.
3. **`POST /api/gateway/roster/{room}/rotate`** takes `{"name": "…"}` and answers `{ok, room, entry}` with the new code.
   It needs the teacher token on both servers, keeps the student's id and roll number, and answers 404 for a room with
   no roll and for a name that is not on it. The Rust LAN server answers the same route through `room_action`.
4. **Removing a student is a re-publish without them.** There is no delete route: the panel sends the shorter name list
   and rule 1 keeps every other code. The last name cannot be removed — a roll with no names is refused, and "clear the
   board" is not a roll operation.

**Consequences.** A teacher can now fix a class list (a child leaves, a name was misspelled, a latecomer arrives) without
reprinting thirty cards, and can take a leaked code out of use in one tap. The cost is that a roll edit is no longer a
clean slate: the codes a teacher sees after an edit are a mixture of old and new, which is exactly what the class needs
but does surprise a reader of the CSV. `RosterPanel` shows each row's code with a 🔄 (reissue) and a ✕ (remove), and the
reissue asks the **server**, because only the server can end the old token.

**Rejected alternatives.** A `DELETE /students/{id}` route (a second write path for a roll, when the publish route
already carries the whole list); keeping `room ‖ id` in the token and marking the entry "revoked" (a second state to
persist, snapshot and migrate, for one bit of information the code already carries); reissuing by re-publishing with a
marker name (the client would have to invent a roll, and a roll is a teacher's list, not a patch format); letting the
browser mint codes (the browser cannot sign a token, so the code and the authority would come from different places).

### ADR-128 — The offline engine takes a limit by substitution or by degree

**Context.** A limit was the one school topic the offline engine always handed to the SymPy sidecar (ADR-018). Most of
the limits a Class 9–12 class actually says out loud are not the hard ones: a polynomial at a point, a rational whose
divisor does not vanish there, and a polynomial or rational as `x → ±∞`. Those three need nothing beyond exact `Frac`
arithmetic, and asking for Python on a phone to answer them is a needless dependency.

**Decision.** `engine/math/limits.ts` owns the deterministic cases behind the existing `limit` op:

1. **At a point.** Substitute exactly. The expression tree is walked with `Frac`, so `x^2 + 1` at `-1/2` is `5/4`, not
   a decimal. A divisor that lands on zero, a fractional power, `π`/`e`, a `fn` node or a second unknown is **refused**
   with a message that says SymPy is needed — never approximated and never silently wrong.
2. **At ±∞.** Compare degrees. A polynomial's leading term and its parity decide `±∞`; a rational with a smaller top
   degree is `0`, an equal one is the ratio of leading coefficients, a larger one is `±∞`. `1/x` is read as `x^-1`, so a
   product is split into its top and bottom before the comparison.
3. **Reading the question.** `limitFromSentence` accepts bn/en/mixed — "x^2 + 1 এর লিমিট x = 2", "limit of x^2/x as x
   tends to infinity", "1/x এর সীমা x → 0" — and the answer script starts with `\lim_{x \to 2}` so the board shows the
   question, the substitution (or the degree comparison) and the value. The intent claims the sentence **only** when a
   point is found; "এর সীমা" inside ordinary prose stays prose.
4. **The engine form is `"<expr> @ <target>"`**, which `parseLimitQuestion` also accepts, so a sentence and a re-say of
   the same question produce the same input.

**Consequences.** A class on a phone now gets limits on polynomials and rationals with no Python, and the SymPy path is
still there for `0/0`, `sin x / x`, `ln`, fractional powers and anything with `π`. The refusal messages are bilingual
because they are shown to a teacher, not logged.

Fixed on the way: `symbolic.ts`'s `constantValue` threw "negative exponent is not supported in this build" while printing
`x^(1/2)`, because it called `Frac.pow(-1)` for a reciprocal power; it now answers `null` and the printer renders the
fraction.

**Rejected alternatives.** Answering a decimal approximation for the refused cases (the class would write a number the
board cannot defend); a numeric `ε → 0` probe (it "answers" `0/0` with a plausible-looking lie); factoring a numerator and
denominator to cancel a `0/0` (a real CAS step, and the sidecar already does it); letting the intent claim every sentence
that says "সীমা" (a false positive that turns prose into a question).

### ADR-129 — A printed card carries the child's code, and a whole class can be reissued

**Context.** ADR-127 let a teacher edit a roll and reissue one code, and the card sheet (milestone 82) printed a named
card per student. Both stopped one step short of the classroom: a student still had to type six characters off paper,
and a leaked code could only be ended one child at a time by tapping 🔄 thirty times.

**Decision.**

1. **The card's QR is the class link with the code in the query.** `rosterCardLink(baseLink, code)` appends `code=`, and
   `parseShareTarget` re-applies it after rebuilding the link. The code is validated against the roll alphabet
   (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`, exactly six characters — never a prefix, because a truncated code names the wrong
   child) and it is a **query** value, not a fragment: `serverShareLink` keeps the share id in the fragment, so a card
   URL still never puts the share id where a proxy or a Referer can read it.
2. **The student page claims it once.** `StudentView` reads `code` from the query and hands it to `JoinCard`, which
   claims it on the first render **only while the device has no name for that class**; a second card never overwrites the
   first claim, and a code that is not on the roll says so instead of writing a name.
3. **The card sheet needs a class link to point at.** `SharePanel` remembers the student link it made
   (`vclass.sharelink.v1`, 24-hour window) and the card sheet builds its QRs from it. No remembered link, or one from
   yesterday, prints the code without a QR and says why, rather than encoding a link to an old room.
4. **Reissue the whole class in one action.** `rotateEveryRosterCode(names)` calls the ADR-127 rotate endpoint once per
   student, in roll order, and stops at the first refusal with `{roster, done, error}` — there is no bulk endpoint,
   because a new endpoint would be a second way to revoke authority that has to be kept in step with the first.

**Consequences.** A school prints one sheet, the students scan their own card, and the device is named before the first
check-in. A leaked sheet is one tap away from being worthless for the whole class. The cost is honest and documented: a
thirty-student reissue is thirty requests (and thirty token revocations), the QR points at whichever link the teacher's
own browser last made, and the code is still a bearer secret — anyone who reads a card is that child.

**Rejected alternatives.** A `code` in the fragment (would collide with the share id, and a fragment is not sent to the
server, so the student page could not tell the share from the code); a bulk `POST /rotate {all:true}` (a second
authority path to keep in step); auto-claiming whenever a code is in the URL, even if the device already has a name (a
student who opens a friend's card would silently become the friend).

### ADR-130 — The offline table takes a 0/0 limit, tan/cot and an infinite series

**Context.** ADR-128 gave the offline engine a limit at a point and at ±∞, and refused the 0/0 form with "SymPy লাগবে".
That is the form a Class 9–12 class meets most often — `(x²−1)/(x−1)` as `x → 1` — and it needs nothing that `Frac` and
synthetic division cannot do. Two smaller holes sat beside it: `∫ tan u du` and `∫ cot u du` were outside the integral
table, and a geometric series could only be summed to `n` terms, never to infinity.

**Decision.**

1. **A 0/0 limit is cancelled.** `limits.ts` reads the expression as a pair of polynomials in the variable
   (`splitPolys`), and while **both** sides vanish at the point it divides each by `x − a` (`divideByRoot`, synthetic
   division on exact coefficients), up to six times. When the denominator no longer vanishes it substitutes again, so
   `(x²−1)/(x−1) @ 1` is 2, `(x²−9)/(x²−x−6) @ 3` is `6/5`, `x²/x @ 0` is 0, and the board shows the `0/0` line, the
   cancelled fraction and then the value. A reciprocal of a constant is a coefficient (`1/4`), not a factor to cancel.
   Anything that is not a polynomial pair (`sin(x)/x`, a fractional power) or that is still 0/0 afterwards is refused
   exactly as before, and so is a plain division by zero (`1/x @ 0`), because there is nothing to cancel.
2. **`tan` and `cot` are in the integral table.** `∫ tan u du = −ln(cos u)/a` and `∫ cot u du = ln(sin u)/a` for a linear
   inner argument, built from the same `linearForm` scale the rest of the table uses. The tree has no absolute value, so
   the board prints the logarithm without a modulus — the note says where the modulus belongs.
3. **A geometric series can be summed to infinity.** `higher.ts` gains `gp-inf:a=…,r=…`: `S∞ = a/(1−r)` when `|r| < 1`,
   and `অসীমে বিচ্যুত · diverges` when it is not — a divergent series never gets a number. `fields`/`parseFields` now read
   a fraction (`r=1/2`), because a ratio is written as one, and the spoken sentence "গুণোত্তর ধারার অসীম যোগফল a=1 r=1/2"
   reaches it.

**Consequences.** The commonest calculus limit and three common integrals no longer need a Python sidecar, and the board
shows the cancellation a teacher would write by hand. The limits stay honest: the cancellation is a factoring step, not an
approximation, and a form outside the polynomial pair is refused rather than sampled.

**Rejected alternatives.** A numeric probe for 0/0 (it answers with a plausible lie); L'Hôpital's rule (it needs
differentiation and a "still 0/0" loop with its own failure modes); treating a divergent series as `∞` with no words (a
class needs to be told the series has no sum); a `tan`/`cot` integral without the inner slope (wrong for `tan 2x`).

### ADR-131 — The class book can live on the teacher's own server

**Context.** A saved class lived in one browser's IndexedDB plus a JSON backup file (ADR-089). A teacher who wrote the
lesson on a laptop, or whose laptop died, had to carry a file to the classroom PC by hand, while the gateway already kept
the quiz, the register, the homework book and the feed for a room. The lesson itself was the one thing it did not keep.

**Decision.** The gateway answers `PUT`, `GET` and `DELETE /api/gateway/store/{room}` for the **teacher token** and keeps
one class book per room: the same document the Lesson menu writes to a file (`{app:'v-class', version:1, exportedAt,
sessions[]}`), refused unless it has that shape, capped at 8 MB, snapshotted to `<data>/store/<room>.json` (atomic write,
0o600) and read back untouched so `importSessions` — the one validator — still decides what a lesson is. A room without a
book answers 404, and a server with no store at all (the LAN Rust server, the packed copy) answers 404/405, which the
client reads as "this class has no server store" rather than an error. The Lesson menu gains **☁ সার্ভারে রাখুন · Save to
server**, **☁ সার্ভার থেকে নিন · From server** and **☁ মুছুন · Clear server**.

**Consequences.** A lesson written on one device opens on another, and a school that already runs a gateway needs no new
service. It is a deliberate save and fetch, **not** a live sync and not a shared fleet store: the book is one JSON file
per room on one gateway's disk, the last save wins, and the client asks for it only when the teacher taps. The class book
is the teacher's own material and it carries no student submissions — the register, quiz answers and feed files stay in
their own books.

**Rejected alternatives.** Syncing every board snapshot into the store (it is a lesson library, not a transport; the
relay already carries the board); a store reachable with the room's share ticket (a student must never be able to
download the teacher's whole lesson book); keeping the book beside the classroom file in the Rust server (that already
exists as the store API — this ADR is about the *online* class).

### ADR-132 — A page is a picture, and it carries its own number

**Context.** The page sorter (ADR-110) cuts the tall board into pages, but the PNG export drew the **whole** board as
one image: a teacher who printed a five-page lesson handed out five sheets with no page numbers, and had to write them
by hand. The export path also could not ask for less than the whole board.

**Decision.** `boardSvgMarkup(svg, slice?)` takes an optional `view` (an SVG `viewBox`) and `label`; with a view it sets
`viewBox`, `width` and `height` to that slice and paints the label as a light pill with dark text in the bottom-right
corner, which reads on a blackboard and on paper. `engine/pages.ts` gains `pageSlice(page, width)` — the whole board
width between the page's two seams, the same edges `pagesOf` uses — and `pageLabel(index, count, bn)` ("পাতা ২ / ৫" or
"page 2 / 5", never below one). `downloadBoardPages` rasterises one PNG per page through the same `rasterise` helper the
whole-board export now shares, named `v-class-page-1.png`, `-2`, … The sorter's **🖼 প্রতি পাতা PNG · Each page** button
is the tap.

**Consequences.** A printed lesson carries its own page numbers, and one page can be exported alone. The numbers come
from the seam positions, so a page moved in the sorter is numbered where it now sits. A host without a 2D canvas fails
loudly rather than saving a blank page, and the whole-board export behaves exactly as before (no view, no label).

**Rejected alternatives.** Burning numbers into the board as a text object (they would be part of the lesson, undoable
and shared with students); numbering only the paper path (print uses the same board markup, so it would number twice);
a PDF writer (PDF.js is a reader here, and a PDF needs a page-sized canvas per page anyway — this is that, one file per
page, with no new dependency).

### ADR-133 — The palette is engine data, because legibility is a measurement

**Context.** The four board surfaces and their chalk lived as a `const` inside `BoardLayer.tsx`, next to the drawing
code, and the answer green was a magic hex pair repeated in the component. Nothing checked that a lesson actually reads
on the surface it is written on, so a palette tweak could make a blackboard unreadable and no test would notice.

**Decision.** `engine/board-palette.ts` owns `PALETTES` (ink, grid, surface, frame, dust, label) and `resolveInk(theme,
value)` — the rule that a stored answer green is a **role**, not a colour, so a lesson saved on paper still reads on a
blackboard. `engine/contrast.ts` implements WCAG 2.1 relative luminance and contrast ratios, and
`tests/board-contrast.test.ts` holds every surface/ink pair and every answer green at **AA (4.5:1) or better** (the three
dark boards reach AAA). `docs/06-delivery/accessibility.md` records the measured table and states plainly what has not
been audited.

**Consequences.** A palette change that breaks legibility now fails the build instead of reaching a classroom, and the
numbers in the accessibility document are reproducible. The board component loses a table and a rule it never should
have held.

**Rejected alternatives.** Checking contrast visually in a screenshot (a human cannot see 4.4 against 4.5, and it is not
a test); measuring only the board text (the chrome has its own palette, which is still unmeasured — recorded as a gap).

### ADR-134 — The offline engine writes series, and knows more integrals

**Context.** The offline maths engine covered polynomials, equations, cubics with a rational root, triples, exact
calculus and 0/0 limits by cancellation, but a *series* was refused outright and the integral table stopped at `tan`,
`cot` and `ln`. Those are Class 9–12 board questions (`e^x` and `sin x` to n terms, `∫1/(1+x²)`, `∫sin²x`), so a class
without the Python sidecar could not answer them.

**Decision.** `engine/math/series.ts` owns the Maclaurin table: `e^u`, `sin u`, `cos u`, `ln(1+u)` and `1/(1−u)`, all
with exact `Frac` coefficients ("terms" counts the terms the board writes, not the slots), ascending order as a textbook
prints it, a claimed verb (`series|maclaurin|taylor|ধারা|শ্রেণি`) that runs **before** the plain expand verb, and a
refusal for anything shifted (`e^{x+1}`) or absent from the table (`tan x`, `sqrt(1+x)`) so SymPy still gets it.
`integrate()` gains `sin²u`, `cos²u`, `sec²u`, `csc²u`, `1/(1+u²)` → `arctan`, `1/√(1−u²)` → `arcsin`, including the
scaled forms (`1+4x²` is `1+(2x)²` when the coefficient is a perfect square).

**Consequences.** A school with no sidecar answers the common expansion questions, and the engine still refuses rather
than guessing. The exponent of a shifted argument is deliberately not expanded: that is binomial work, and a wrong
coefficient on a board is worse than an escalation.

**Rejected alternatives.** Using `expand` for a series (it writes a polynomial in no order and cannot express "…");
approximating with floats (a board must show `1/6`, not `0.1667`); adding `series` to the AI prompt first (the engine is
deterministic and testable, and the sidecar is optional).

### ADR-135 — One ceiling on the public gateway

**Context.** The gateway is the only public door. Nothing limited how fast a client could ask: a single machine could
open thousands of connections to `/api/classroom/.../state`, each of which is an SSE stream held by a shard, and the
panel work that reads `/api/gateway/store` or the quiz API was equally unbounded. The Rust server's own limits are per
publisher and per frame, not per client.

**Decision.** `services/gateway/ratelimit.go` is a token bucket per client (default **120/s, burst 240**, from
`VCLASS_RATE_PER_SECOND`/`VCLASS_RATE_BURST`, `0` disables it for a benchmark). The key is the **teacher token** when one
is presented — so one school behind one address is not throttled by its neighbour — and the socket address otherwise.
`X-Forwarded-For` is deliberately ignored: a client that reaches the gateway directly can set it, and a header a client
chooses is not a key. The map holds a short hash of a token, never the token, is capped at 4096 clients, and prunes the
buckets that are already full again. A refusal is `429` with `Retry-After: 1` and a bilingual message; `/api/gateway/health`
is exempt because it is what a dead-shard probe reads.

**Consequences.** An abuser is throttled without touching a class: 120 requests a second is far above a student's audio
(40 frames/s) and a teacher's typing. The ceiling is per gateway process, so a fleet needs the same setting on each one;
it is a protection, not a quota, and it is not a substitute for per-student authentication.

**Rejected alternatives.** Limiting inside the Rust shard (the gateway already fans every request through one place, and
the shard's loopback trust means it sees the gateway as one peer); a fixed window counter (a burst at a window edge
allows double the rate); keying by `X-Forwarded-For` (spoofable when the gateway is exposed directly).

### ADR-136 — The teacher's microphone keeps its own rate, and C++ decimates it

**Context.** A browser records at 44.1/48 kHz and the relay carries 16 kHz PCM16. The page did the downsample in
JavaScript on every 20 ms microphone block, which is a sample loop on the teacher's device — often a phone — inside the
latency budget this project protects. The C++ kernel (`cpp/audio_codec.cpp`) already owns the ADPCM and RMS loops.

**Decision.** `vclass_decimate(pcm, samples, factor, out, capacity)` in the same C++ kernel averages `factor` samples
into one (a box pre-filter of the same width), allocation-free, for an integer ratio of 2–8. Rust wraps it as
`audio_codec::downsample_to_relay_rate`, the relay accepts `x-vclass-rate: 32000|48000|64000` on `/audio` and converts
before the level scan and the ADPCM encode, and `/api/health` advertises `audioRates: [16000, 32000, 48000, 64000]`.
The page uses the native path **only when the server advertises the rate** (`supportedAudioRates()`, cached, 1.2 s
timeout): `engine/audio.ts` `nativeRate()` accepts an integer multiple and refuses 44.1 kHz, which falls back to the
existing JavaScript resample. A server that does not answer, or answers without the field, gets the old behaviour, so an
older server never reads 48 kHz samples as 16 kHz.

**Consequences.** On a 48 kHz device the microphone block hands its own samples straight to `encodeFrame`; the server
does the arithmetic in C++, once per frame, for every student. The frame cap is unchanged (24 000 base64 chars), which at
48 kHz still fits the 4096-sample ScriptProcessor block (~10.9 KB of base64). Unsupported rates answer 400 rather than
playing at the wrong speed; the C++ kernel refuses `factor` outside 2–8 as well.

**Rejected alternatives.** A polyphase resampler in C++ (correct, but 44.1 kHz is not the microphone rate any browser
uses); resampling in JavaScript and staying at 16 kHz (this is the CPU cost being removed); a fractional-ratio
converter chosen silently (aliasing a teacher's voice to save a branch is the wrong trade).

### ADR-137 — The SymPy sidecar reads the same series sentence as the page

**Context.** ADR-134 made series offline. When the page escalates (a shifted argument, `tan x`, `sqrt(1+x)`), it sends
`{op:"series", input:"e^(x+1) to 4 terms"}` because that is the string its own engine understands. `services/ai`
`series()` accepted only `"expression; x=0; n"`, so every escalated expansion silently failed and the teacher saw a
refusal instead of a second opinion.

**Decision.** `math_engine.series` first tries the `;` form, then reads the sentence form: the count from `to|upto|till|
until|,` + a number + optional `terms?`/`পদ`, an optional `about x=1` point (default `x=0`). `terms` counts the terms the
board writes, exactly as the offline engine counts them — SymPy's order would stop `sin x to 4 terms` at `x³` — so the
series is expanded to a higher order and the first *n* non-zero terms are kept. The answer is printed ascending with
explicit signs, then `+ …`, so the board reads the same whether it came from SymPy or from the page.

**Consequences.** An escalated expansion now answers, and both engines write the same line for the same question. A
request with no count is still refused (`"e^x"`), and `MAX_EXPONENT` still caps the work.

**Rejected alternatives.** Formatting the request in the browser for the sidecar (the string is already the engine's own
`series` input, and a second format would drift); trusting SymPy's order as "terms" (it disagrees with the page, and the
teacher would see two lines where five were asked for).

### ADR-138 — A 0/0 limit is read from its series, so the board needs no Python for it

**Context.** The offline engine answered a limit by substitution or by degree comparison, and cancelled a shared
polynomial factor. Everything else — `sin x / x`, `(1 − cos x)/x²`, `(e^x − 1)/x`, `ln x/(x − 1)` — was refused and
escalated to the SymPy sidecar, which is optional and is not started by default on a fresh install. Those are exactly
the limits an NCTB Class 9–12 class writes, so a LAN classroom without Python could not answer a standard question.

**Decision.** `engine/math/limit-series.ts` expands an expression into exact `Frac` coefficients around the point, as a
**Laurent** series (the offset matters: `1/x` has one, `sin x / x` does not), using the same table the series verb
prints: `sin`, `cos`, `exp`, `ln(1+u)`, `(1+u)^(1/2)`, `1/(1−u)`, `tan` by `sin/cos`. The constant term of that
expansion **is** the limit. `limit()` now tries substitution, then polynomial cancellation (which keeps its readable
"the common factor is cancelled" script), then the series. A series that starts below degree 0 has no finite limit, and
one that needs a value we cannot write exactly (`sin 1`, `√2`) is refused rather than rounded, so `runMathActionWithAi`
still escalates those to SymPy. The script shows the expansion, then "the constant term is the limit".

**Consequences.** `sin x/x → 1`, `tan x/x → 1`, `(1−cos x)/x² → 1/2`, `(e^x−1)/x → 1`, `ln(1+x)/x → 1`,
`(√(1+x)−1)/x → 1/2`, `ln x/(x−1) → 1` and `x^(1/2) → 2` at 4 are answered on the board with no sidecar. `1/x` at 0,
`cos x/x` at 0 and `sin x/x` at 1 still refuse. The order cap (8) keeps a board line, not a textbook: a form whose first
non-zero term sits beyond it is refused.

**Rejected alternatives.** L'Hôpital (it needs a derivative it then has to differentiate again, and it prints a rule
the class has not met yet); numeric sampling (`0.9999997` is a guess, and the invariant is that the engine never
approximates); a bigger hard-coded table of standard limits (it answers the examples but not the question next to them).

### ADR-139 — The integral table scales its constants and writes a difference of squares

**Context.** The integral table knew `∫1/(1+u²)=arctan u` and `∫1/√(1−u²)=arcsin u`, but only for a constant of
exactly one, and it refused `1/(x²−4)` — the classic partial-fraction exercise. A Class 9–12 board writes
`1/(4+x²)`, `1/√(9−x²)` and `1/(x²−a²)` far more often than the unit forms, so a classroom without the SymPy sidecar
could not answer the ordinary question.

**Decision.** `oneAndSquare` became `squareWithConstant`: it reads `a² + u²`, `a² − u²` and `u² − a²`, taking `a` from
the constant term and absorbing a square coefficient into `u` (`9 + 4x²` is `a = 3`, `u = 2x`). `integrate` then writes
`(1/a)·arctan(u/a)`, `arcsin(u/a)` and `(1/2a)·ln((u−a)/(u+a))`, each scaled by the linear slope of `u`. A constant with
no exact root (`2 + x²`) is still refused, so no answer is ever approximate. Two products no other branch took are added:
`∫sec u tan u = sec u` and `∫csc u cot u = −csc u`.

**Consequences.** `1/(4+x²)`, `1/(9+4x²)`, `1/√(9−x²)`, `1/(x²−4)`, `sec x tan x` and `csc x cot x` are answered
offline. `1/(2+x²)` and `1/(x²+2)` refuse and escalate. The logarithm drops the modulus, because the tree has no
absolute value: the board prints `ln((u−a)/(u+a))` and the note says where `|·|` belongs.

**Rejected alternatives.** A numeric `a` (an irrational constant would make every coefficient a float); a table entry
per constant (`a=2`, `a=3`, …) instead of the general rule; partial fractions over a general denominator, which is a
different feature with its own ADR.

### ADR-140 — A radix equation is matched on its base, so `2^x = 8` needs no Python

**Context.** The polynomial solver reads an equation by moving everything onto one side and comparing degrees; an
exponent that holds the variable (`2^x`, `3^(x+1)`) is not a polynomial, so the engine refused it and escalated. A
fresh install does not start the SymPy sidecar, which left the most common Class 9–10 exponential exercise unanswered.

**Decision.** `engine/math/radix.ts` reads the two shapes a board writes, straight from the text (the symbolic parser
refuses a non-constant exponent, so parsing was not an option):

- `a^(mx+c) = b`, solved by writing `b = a^k` with a small integer `k` (|k| ≤ 12) and then solving the linear equation
  `mx + c = k`;
- `x^(1/q) = b` and its `sqrt x = b` spelling, solved by one raise to the `q`-th power.

`solveEquation` asks for a radix match **before** the polynomial path. A shape this table owns but whose answer is not
a `Frac` (`2^x = 3`, `x^(3/2) = 8`) **throws**, so the sidecar still gets it — the engine never prints an
approximation. The refusal is scoped to a matched shape: an earlier draft threw on any exponent holding the variable,
which swallowed `x^2 − 5x + 6 = 0` (thirteen tests caught it).

**Consequences.** `2^x = 8 → 3`, `3^(x+1) = 27 → 2`, `5^(2x) = 1/25 → −1`, `8 = 2^x → 3`, `sqrt x = 5 → 25`,
`x^(1/2) = 4 → 16` are answered offline; the script shows the base match, the equal exponents, then the linear solve.
`2^x = 3` and `x^(3/2) = 8` refuse and escalate. Logarithms (`log`/`ln` equations) are not in this table yet, because a
base-carrying logarithm is not in the expression tree.

**Rejected alternatives.** Numeric iteration (an approximation); teaching the symbolic parser symbolic exponents
(a much larger change that every other branch would have to tolerate); a `radix` op in the panel UI (a teacher says
"সমাধান করো", so it belongs in `solve`).

### ADR-141 — A reissued code says why it was reissued

**Context.** ADR-127 lets a teacher end one join code and mint another. That closes the leak, but the roll only recorded
*that* a code changed: a term later nobody could tell a lost card from a leaked code, and a class that had been told "your
code is different now" had no written reason. The rotation is a security event, so it deserves the same one-line record a
register keeps.

**Decision.** `POST /api/gateway/roster/{room}/rotate` accepts an optional `reason`, and both servers store it on the
entry as `rotateReason` with `rotatedAt` (a millisecond stamp):

- Go: `RosterEntry.RotateReason`/`RotatedAt` (omitempty, so a roll file written before this ADR still loads) and
  `cleanRotateReason` (`roster.go`);
- Rust: the same two fields with `#[serde(default)]` on `local_roster.rs`'s `RosterEntry` and `clean_rotate_reason`,
  reached through `rotate_with_reason` (the old `rotate` calls it with an empty note);
- TypeScript: `cleanRotateReason`, `MAX_ROTATE_REASON`, `ROTATE_REASONS` (কার্ড হারিয়ে গেছে / কোড ফাঁস হয়েছে /
  নতুন ডিভাইস) in `src/roster.ts`; `RosterPanel` has one select for the reason, the note appears beside the code in the
  list and on the printed card, and `rotateEveryRosterCode` writes "every code reissued" once for a whole class.

The one rule all three keep in step: control characters become spaces, runs of whitespace collapse, and the note is capped
at **80 runes** — a card is small and the CSV is a spreadsheet cell. A plain rotate clears the note, because the newest
event is what the card shows. A republish keeps each child's own history (their code is untouched) and leaves a new row
blank.

**Consequences.** A teacher can record why a code changed and read it back a term later, offline and online, and the CSV
grows two columns. `rotatedAt` is a display stamp, not an audit log: the gateway's hash-chained audit line still covers
publish/answer/close only, and a school that needs evidence of who did what still needs accounts (ADR-001 family).

**Rejected alternatives.** A mandatory reason (a teacher who just wants a new code would type `x`); a free-text field
with no cap (a card overflows and the CSV breaks); a separate rotation history table (the card needs *the last* reason,
and a second book would be a second thing to keep in step across three servers).

### ADR-142 — Three trigonometric identities are answered offline

**Context.** `simplify` was a polynomial action: the first line of every Class 9 trigonometry lesson,
`sin²x + cos²x = 1`, reached the polynomial parser, failed with "one variable at a time" and (with the SymPy sidecar
stopped, which is the normal case on a LAN class) was never answered. The sidecar's `trig` op exists, but it is
optional by design (ADR-018), so the most common identity in the syllabus depended on an optional process.

**Decision.** `engine/math/trig.ts` walks the exact `Expr` tree of `symbolic.ts` and applies **three** identities, each
of which is exact and each of which a school writes:

| identity | example |
|---|---|
| `k·sin²u + k·cos²u = k` | `sin²x + cos²x → 1`, `2sin²x + 2cos²x → 2` |
| `c − k·cos²u = k·sin²u` when `c = k` (and the same with sin/cos swapped) | `1 − cos²x → sin²x`, `1 − sin²x → cos²x` |
| `sin u / cos u = tan u`, `tan u · cos u = sin u` | `sinx/cosx → tanx` |

`simplifyExpression` (`solver.ts`) tries the polynomial path first and, only if that throws, gives `simplifyTrig` one
chance; if the identities shorten nothing, the **original** polynomial complaint is rethrown, so the caller escalates
to the maths service exactly as before. Bengali digits are folded before parsing, because a teacher dictates `২`.

Rules that keep it honest:

- a pair collapses only when the two coefficients are **equal and non-zero** — `sin² − cos²` has no shorter form;
- `c − k·cos²` is rewritten only when the constant is **exactly** the coefficient, because `5 − cos²x = 4 + sin²x` is a
  longer line and not a simplification;
- the argument must be the same expression on both squares: `sin²x + cos²y` is refused;
- a rewrite that does not change the printed line is treated as a refusal, so nothing is written twice.

**Consequences.** The five lines above are answered on the board, offline, in one undo step, through the existing
`simplify` verb (`সরল করো` / `simplify`) — no new op, no intent pattern. `services/ai/tests/test_trig_parity.py` asks
SymPy to confirm every offline answer, so the maths-truth invariant (#2) is checked against the service on each run.
Anything outside the three identities (`sin2x`, sums of sines, `sec`/`csc`, general angle formulae) still refuses and
still escalates.

**Rejected alternatives.** Wiring this as a new `trig` op (the verb a teacher says is "simplify"; a second op would have
to be matched by a second intent pattern and would keep the old path broken); doing the rewrite on strings (the exact
tree already exists and a string rewrite cannot tell `sin(x)^2` from `sin(x^2)`); full `trigsimp` parity (that is
SymPy's job and a school table is what is needed offline).

### ADR-143 — The HSC edge of the integral table, and a sign bug it exposed

**Context.** ADR-139 gave the offline engine `∫ 1/(a²+u²)`, `∫ 1/√(a²−u²)` and `∫ 1/(u²−a²)`, and claimed the last one
covered the difference of squares. It did not: the branch is reached from **either** orientation, and it printed
`(1/2a) ln((u−a)/(u+a))` — correct for `u² − a²`, the reciprocal and therefore the wrong sign for `a² − u²`. So
`∫ 1/(9 − x²)` answered `(1/6) ln((x−3)/(x+3))`, which differentiates to `1/(x²−9)`. Two further school integrals were
missing entirely: `∫ sec u` and `∫ csc u`, and the semicircle `∫ √(a²−u²)`.

**Decision.** `integrate` in `symbolic.ts` gains three exact forms, and `squareWithConstant` reports the orientation it
found:

| integral | answer | note |
|---|---|---|
| `∫ sec u du` | `(1/a) ln(sec u + tan u)` | `a` is the rate of a linear `u` |
| `∫ csc u du` | `(1/a) ln(csc u − cot u)` | |
| `∫ √(a²−u²) du` | `(u/2)√(a²−u²) + (a²/2) arcsin(u/a)` | the radicand is the base, printed once |
| `∫ 1/(a²−u²) du` | `(1/2a) ln((a+u)/(a−u))` | **fixed**: was the reciprocal ratio |
| `∫ 1/(u²−a²) du` | `(1/2a) ln((u−a)/(u+a))` | unchanged |

`squareWithConstant` also stops dropping a coefficient on the subtractive side: `9 − 4x²` is `a = 3, u = 2x`, so
`∫ 1/(9 − 4x²)` is `(1/12) ln((2x+3)/(3−2x))` and not `(1/6) ln((x+3)/(3−x))`. `−a² − u²` is now refused (it is the
negative of a sum, not a difference of squares).

**Consequences.** `∫ sec x`, `∫ csc x`, `∫ √(9−x²)`, `∫ √(9−4x²)`, `∫ 1/(9−x²)` and `∫ 1/(9−4x²)` are answered on the
board offline; `∫ √(a²+u²)`, `∫ 1/(−a²−u²)` and `∫ e^{x²}` still refuse and escalate. `services/ai/tests/
test_integral_parity.py` differentiates every offline antiderivative with SymPy and asserts it is the integrand — a check
that would have caught the sign bug the moment it was written, and the reason it is now a test rather than a comment.

**Rejected alternatives.** Printing `ln|·|` (the modulus is not in the tree; the note on the step says where it belongs);
special-casing `9 − x²` in the caller (the orientation belongs where the square is read); answering
`∫ √(a²+u²)` with an approximation (a wrong line on a board is worse than "this needs the maths service").

### ADR-144 — An inequality is drawn as a half-plane

**Context.** `plotFunction` refused any line with `=` and knew nothing about `<`/`>`, so `y < x² − 1` — an ordinary
Class 9 board line — was either read as a function (and plotted as if the `<` were decoration) or refused. The
renderer had no way to say "keep the side below the curve", and a strict boundary is drawn dashed in every textbook.

**Decision.** `plot.ts` gains `readInequality` and one optional field on the stored spec:

- `readInequality('y <= x + 1')` → `{op: '<=', body: 'x + 1'}`; `≤`/`≥` and `=<`/`=>` are normalised, and a line whose
  left side is not `y` (`x < 3`) returns `null` so the caller refuses it with a reason instead of drawing something
  else;
- `plotFunction` routes an inequality through the ordinary polynomial plot, so the boundary is the **same** sampled
  curve, and stores `inequality: '<' | '<=' | '>' | '>='`;
- the caption prints what a textbook writes (`y ≥ 2x + 3`), while the stored op stays ASCII for the renderer;
- `PlotBody` closes the sampled curve back to the window edge and fills that polygon with a translucent ink, drawing the
  boundary dashed for a strict `<`/`>` and solid for `≤`/`≥`. The renderer still evaluates no mathematics — the points
  are stored in the snapshot, so a restored lesson draws the same region.

**Consequences.** "plot y < x^2 - 1" / "y ≤ 2x + 3 এর গ্রাফ আঁকো" write a shaded half-plane on the board, offline, as one
`plot` object — so drag, duster, undo, save, replay and the PNG export already work. The intent path needed no change:
`extractPlotExpression` keeps the operator. A vertical boundary (`x < 3`) and a region bounded by two lines are out of
scope and are refused with a bilingual message.

**Rejected alternatives.** A new `region` object type (a `plot` with one extra field means every existing tool keeps
working); shading in the renderer by evaluating the inequality (the renderer would then disagree with the saved file);
drawing the boundary through `shape-recognize` (that is a chalk guess, not a graph).

### ADR-145 — The calculus a board actually writes

**Context.** Four ordinary classroom lines failed, and each failure had a different cause:

1. `∫ x e^x dx`, `∫ x sin x dx`, `∫ x² ln x dx` — products — had no entry, so the engine refused and the class
   waited for the SymPy sidecar (or, offline, for nothing);
2. `x sin x` was read as one identifier (`xsinx`) and refused, because the extractor kept the spacing the teacher
   spoke and the parser only knew brackets;
3. `lim x→0 sin(x)/x`, the form written on every board, was refused: the limit reader expected the expression
   *before* the arrow and the point after it, so the arrow-first form left an empty expression;
4. the activity list read back LaTeX source (`Integral: \int x e^x dx`), and a derivative printed `ln(x) + x/x`.

**Decision.**

- `symbolic.ts` gains `byParts`, tried before the refusal in the product branch: `x^n e^{au}`, `x^n sin au`,
  `x^n cos au` by the textbook recursion, `x^n ln(ax)` by its closed form, all in exact `Frac`, `n ≤ 4`. A shift in
  the `ln` argument (`ln(ax+b)`) is refused, because the closed form does not hold for it.
- Two products of different functions are answered without recursion: `e^u sin u`, `e^u cos u` (the `2a` pair) and
  `sin u cos u = −cos 2u/4a` by the double angle.
- `differentiate` cancels a factor with its own reciprocal, so the board shows `ln x + 1`, not `ln x + x/x`. Only an
  exact reciprocal pair is dropped, nothing else is simplified.
- `intent.ts` closes up what a board leaves implicit: `x sin x` → `x*sin(x)`, `sin x` → `sin(x)`, `cos 2x` →
  `cos(2x)` (a lookahead stops at `^`, so `sin x^2` is never re-bracketed by guess), and the spoken names
  `sine/cosine/tangent/secant/cosecant/logarithm` map to their symbols. `যোগজ` joins the integral verbs.
- The expression for **every** maths op is now read from the raw sentence, not the normalised one, because
  normalisation drops brackets and `sin(x)^2 + cos(x)^2` became `sin x ^2 + cos x ^2`. The Bengali genitive `এর` is
  stripped inside the calculus extractor only — in `MATH_NOISE` it broke `৮০ এর ২৫%`, and a test caught that.
- `limitFromSentence` reads both word orders. When the arrow comes first the leading number (or `∞`) is the point
  and the rest is the expression; a bare variable left of the arrow names the approach, not the expression.
- `plainFromLatex` maps `\int`, `\infty`, `\to`, `\lim` and the function names, so the activity line reads
  `∫ x e^x dx = …` and never LaTeX source.

**Consequences.** The offline engine answers the by-parts integrals and the four standard limits a Class 11–12 board
writes, by voice, in Bengali and English, and prints them the way a teacher reads them. `x/(1+x³)`, `√(1+x³)`,
`e^{x²}`, `∫ln(2x+1)` and repeated-parts products still escalate to SymPy. Every new answer is differentiated back
by SymPy in `services/ai/tests/test_integral_parity.py` (by parts included), and the refusal examples in
`tests/symbolic-calculus.test.ts` were moved to shapes the table genuinely does not own.

**Rejected alternatives.** A general integration engine (that is SymPy, and it must stay optional); letting the
parser accept adjacency itself (a wrong reading of `sin x^2` would be silent); simplifying derivatives fully
(`x²/x` is left alone: the guide's rule is one exact cancellation, not a rewrite the teacher cannot follow).

### ADR-146 — The accessibility audit is a test, not a promise

**Context.** Every purchase checklist this project has been shown asks for an accessibility audit, and the honest
answer was "it has never been done". A full WCAG audit needs a person with a screen reader and a real device. What can
be proven here is narrower and still useful: **no control a keyboard or screen-reader user reaches first is
unnamed.**

**Decision.** `apps/web/tests/a11y.test.ts` renders twenty-one panels server-side with a real `Classroom` and checks
four rules on the produced HTML:

1. every `<button>` and `<a>` has an accessible name — text, `aria-label`, a resolvable `aria-labelledby`, or `title`;
2. every `input`/`select`/`textarea` (not `type=hidden`) has a label — `aria-label`, `title`, `aria-labelledby`, a
   `label[for]`, or a wrapping `<label>`;
3. every `<img>` carries an `alt` attribute, and a source scan covers the components the render list cannot reach;
4. no positive `tabindex`.

The file also carries a **canary**: deliberately broken markup must produce violations, so a green run cannot mean the
checker looked at nothing.

**Consequences.** A new panel that ships an icon-only button with no name, or a text field with no label, fails
`npm test` in the same commit that adds it. What this does *not* claim: colour contrast beyond the board palette test
that already exists, focus order, live-region behaviour for the activity list, keyboard traps, or a screen-reader
walkthrough. Those still need the real audit, and the ADR does not pretend otherwise.

**Rejected alternatives.** `axe-core` (a real dependency and still no human walkthrough — the four rules catch the
regressions this codebase actually produces); auditing the built page in a browser (needs a server in CI for a check
that static markup already answers).

### ADR-146 amendment — a stored card link is untrusted input

Writing the card-QR round-trip test (`tests/roster-card-qr.test.ts`) found a real defect: `withCode` appended a query
to whatever string it was given, so a `javascript:` base became `javascript:alert(1)?code=ABCDEF`. In the app the base
comes from `lastShareLink()` (`localStorage`), which is not a trust boundary the code should lean on. `withCode` now
refuses a base that is not `http:`/`https:`, and `rosterCardLink` returns null in that case — the card prints the code
without a QR instead of handing out a script URL. The round trip is now also pinned: card link → `parseShareTarget` →
same room, same share id, same code, with the share id still in the fragment and the code in the query.

### ADR-147 — Partial fractions, so a rational integrand is an HSC answer

**Context.** `∫x/(1+x³)dx` is a textbook exercise, and the offline engine refused it: the table owns `1/(u²±a²)`,
`1/√(a²−u²)` and the by-parts products (ADR-145), but nothing that needs a denominator split into denominators. A class
saying that line waited for the SymPy sidecar, which is optional and often not running.

**Decision.** `engine/math/partial.ts` decomposes a rational integrand exactly, on coefficient arrays of `Frac`:

1. `rationalOf` reads a product of factors into `top/bottom` polynomials (a negative power is the denominator);
2. an improper fraction is divided first, and the polynomial part is integrated term by term;
3. the denominator is factored by the rational root theorem — **repeated on what is left after every division**, because
   a zero root (`x³−x`) hides the rest, and a linear tail is taken rather than dropped;
4. the remainder after the rational roots must be a constant or an **irreducible** quadratic (negative discriminant).
   A positive discriminant means irrational roots and a repeated quadratic means a form this engine cannot print — both
   refuse;
5. the unknown coefficients come from one exact Gaussian elimination over `Frac` (`solve`), never a numeric fit;
6. each term is integrated: `A/(x−r)` → `A ln(x−r)`, `A/(x−r)^k` → a power, `(Bx+C)/(x²+px+q)` → a log plus an
   `arctan`. The discriminant is split into `k√b` (`surdOf`), so the board prints `√3·arctan((2x−1)√3/3)/3` and
   `√2·arctan(x√2/2)/2` — never `8^{1/2}` and never a decimal.

`integrate` keeps the table first and falls back to this decomposition, so a shape the table already prints in textbook
form (`1/(x²−a²)` → `(1/2a)ln((x−a)/(x+a))`) keeps that form; only a refusal becomes a decomposition. A square-root
power now prints as `\sqrt{…}` in LaTeX, which the surd needs.

**Consequences.** Offline answers for `x/(1+x³)`, `(x+1)/(x²−3x+2)`, `1/(x²+4x+13)`, `(2x+3)/(x²+x+1)`, `1/(x³−x)`,
`1/(x(x+1)²)`, `1/(x²+2)` (with a surd) and improper fractions such as `(x²+1)/(x−1)`. Still refused, and honestly so:
a repeated irreducible quadratic (`1/(x²+1)²`), an irrational root (`1/(x²−2)`), a cubic with no rational root
(`1/(x³+x+1)`) and anything that is not rational (`√(1+x³)`). Every answer is differentiated back by SymPy in
`services/ai/tests/test_integral_parity.py` — sixteen rational rows, including the zero-root cases that a first draft got
wrong — and `apps/web/tests/partial-fractions.test.ts` pins the exact LaTeX a student sees.

**Rejected alternatives.** Keeping the table and refusing (`x/(1+x³)` was refused, and a real class says that line);
solving the coefficients numerically (a decimal constant on the board is a wrong answer in an exam class); handling the
repeated quadratic as well (needs a rational-term-plus-arctan form this engine has no printer for — a task for the
sidecar).

### ADR-148 — A connector can curve, and the student screen is checked for a maths answer

**Context.** Two items on the audit list were still open. A connector ran straight or as an elbow (ADR-124) and had no
curved route, so a diagram with two arrows leaving one box had to overlap them. And the new limits/by-parts answers had
been proven at the engine and intent level only — nobody had shown that a **student** window paints them.

**Decision.**

- `ConnectorRoute` gains `'curve'`. A curve keeps the elbow's three stored points (its box, its two ends and the corner)
  and the painter joins them with one quadratic `Q`, so the line bows towards the corner instead of cutting across it. No
  new geometry is stored: the same plan serves straight, elbow and curve, which is why a route switch needs no re-aim and
  a move refreshes all three. `curveMidpoint` gives the caption's place on the curve and `curveEndAngle` the tangent the
  head must follow — the painter uses the same formulas, so a label never drifts off the line.
- The object tools' connector button now walks **straight → elbow → curve → straight**, with a bilingual label for each
  step, instead of toggling two routes.
- `tests/spoken-calculus.test.ts` renders the **board layer** after `Classroom.say('lim x→0 sin(x)/x')` and asserts three
  things a student would notice: the question header is on the board, the mathematics is typeset by KaTeX, and no board
  object's text carries LaTeX source.

**Consequences.** A curved arrow renders for the teacher and the student, follows both boxes, survives undo, save, replay
and export, because it is still one `arrow` object with a `connector` field. The student-screen check is a render, not a
browser: it proves the board paints the line, not that a specific device does. The audit list's "a limit's answer was
never shown on a student screen" is now answered by a test; the device-level claim still needs a real class.

**Rejected alternatives.** A spline with draggable control points (a second editing mode for a route that exists to keep
a diagram legible); storing a Bézier in the object (the plan already rebuilds from the two boxes, and a stored curve
would go stale the moment one box moves); a browser run for the student check (the render is the part that can regress
silently).

### ADR-149 — A fractional power is exact, reduced, and integrable

**Context.** Two defects sat behind one audit line, "ভগ্নাংশ-ঘাত needs SymPy":

1. `d/dx x^(1/2)` printed `x^{1/2 − 1}` — an **unreduced exponent** on the board, which is not an answer a student can
   read. The cause is that the parser reads `1/2` as `1 · 2^-1`, and `constantValue` deliberately refuses a negative
   power (it keeps the fraction for the printer), so `add(1/2, −1)` never folded. The same folding gap printed
   `6/3` for `d/dx (3x+2)^(2/3)`.
2. `∫x^(1/2) dx`, `∫x^(2/3) dx` and `∫1/√x dx` were **refused**, while `∫√x dx` worked — the square-root spelling
   became a power with an exact exponent, but a power written as a power had no rule.

**Decision.** `engine/math/symbolic.ts` gains `exactNumber`, a reader for a number-only subtree that **does** include a
reciprocal power, and two users of it:

- `shiftExponent` moves an exponent by an exact amount, so the power rule prints `x^{-1/2}`, not `x^{1/2 − 1}`;
- `mul` folds a number-only factor into its coefficient, so `3 · 2/3` is `2`;
- `integrate` gains `∫(ax+b)^n dx = (ax+b)^{n+1}/(a(n+1))` for an exact `n ≠ −1`, which covers `x^(1/2)`, `x^(2/3)`,
  `x^(3/2)`, `1/√x` and a shifted base such as `(2x+1)^(1/2)`; `n = −1` still goes to the log the table owns.

`constantValue` is untouched: a reciprocal power must still not count as a constant when the engine decides whether a
term depends on the variable.

**Consequences.** Sixteen new exact answers, all reduced, and SymPy differentiates every one back
(`services/ai/tests/test_integral_parity.py`, six fractional rows). `apps/web/tests/fractional-powers.test.ts` pins the
LaTeX a student sees, the shapes that must not change (`∫x^-1 = ln x`, `∫x^-2 = −1/x`, `∫√x`) and the spoken verb
`x^(1/2) এর যোগজ নির্ণয় করো`.

**Rejected alternatives.** Treating `1/2` as a constant everywhere (that would let a reciprocal power collapse inside
`1/x`, which the printer relies on); rewriting the printer to simplify exponents at display time (the board would then
hold one tree and show another — the object's stored LaTeX is what every window and every export agrees on).

### ADR-150 — A negated sum keeps its brackets, and `∫ln(ax+b)` stops printing a wrong sign

**Context.** The audit list said "series and integrals outside the table escalate to SymPy". Probing the table found
something worse than a refusal: a **wrong answer**. `∫ln(2x+1) dx` printed

    ((2x+1)·ln(2x+1) − 2x + 1) / 2

but the correct antiderivative is `((2x+1)·ln(2x+1) − (2x+1))/2`. The rule itself was right — it builds
`u·ln u − u` — and the **printer** was wrong: `latex` splits a term into a coefficient and a rest, and when the rest was
a sum it wrote `-` and then the sum **without brackets**, so `−(2x+1)` became `−2x+1`. Every negated sum with a
constant term was affected (`−ln(x+1)`, a subtracted bracket in a by-parts answer, and so on), which is the worst kind
of defect in a teaching board: a plausible line that is not true.

**Decision.** `latex`'s `add` case wraps a negated sum in `\left( … \right)` when the coefficient's magnitude is 1 (a
bare `−(sum)`), and `latexProduct` does the same when a lone factor is a sum. A numeric coefficient separates itself
already, so `−2(x+1)` keeps its single pair — that is also the form the existing by-parts tests pinned, so nothing else
moved.

**Consequences.** `∫ln(2x+1)`, `∫ln(x+1)`, `∫ln(3x−2)` and `−∫ln(x+1)` are correct on the board and in the export.
`tests/negated-sum.test.ts` (4) pins the printer rule, the three log answers, the wrapped negation and the spoken path;
two new rows in `services/ai/tests/test_integral_parity.py` are differentiated back by SymPy (`ln(3x−2)` stays a
TypeScript-only row because the parity harness samples `x > 0`, where `ln(3x−2)` is undefined).

**Rejected alternatives.** Teaching the ln rule to emit `u·ln u − u` as `u·(ln u − 1)` (a different textbook form, but it
would have hidden the printer defect instead of fixing it — the same missing bracket appears in any subtracted sum);
simplifying at print time in `writeOutcome` (the object's stored LaTeX is what every window, the export and the replay
agree on, so the fix belongs in `latex`).

### ADR-151 — A power spoken as a word is read as a power

**Context.** A Bengali teacher does not say `x^(2/3)`; they say **"x এর ২/৩ ঘাত"**, **"x এর পাওয়ার ২"**, **"x এর
বর্গ"**, **"x এর ঘন"**, **"x এর বর্গমূল"**. The reader only understood `^` and the English words around a written
expression, so the integral of a spoken fractional power was refused — the one gap ADR-149 left behind. The old
`spokenMath` could not close it either: it normalises numbers and operators, not the word order of a Bengali power
("base এর exponent ঘাত").

**Decision.** `spoken.ts` gains `spokenPower`, a pure rewrite that runs **before** the maths extractor
(`extractCalculusExpression`, `extractExpression`). It reads the exponent on either side of the word
(`২/৩ ঘাত` and `পাওয়ার ২`), the English forms (`x squared`, `x cubed`, `x to the power 2`, `x power 3`) and the two
named roots, and it converts Bengali digits on the way. A word is rewritten **only behind a maths token** — a bracket
group, a letter run or a number — so `বর্গক্ষেত্রের ক্ষেত্রফল` and `বর্গের বাহুর দৈর্ঘ্য ৫ সেমি` come back untouched.
Anything it does not recognise is left as it was, and the parser still refuses what it cannot read.

**Consequences.** `x এর ২/৩ ঘাত এর যোগজ নির্ণয় করো` writes `3x^{5/3}/5`, `x এর বর্গ এর অন্তরীকরণ` writes `= 2x`,
`x এর বর্গমূল এর যোগজ` writes `2x^{3/2}/3 + C` — all through the real `Classroom.say` path, not the engine alone.
`tests/spoken-power.test.ts` (6) pins the forms, the two prose refusals and the three board lines.

**Rejected alternatives.** Teaching `symbolic.parse` to read Bengali words (the parser is deliberately notation-only —
a grammar in the parser would make every future expression rule pay for prose); rewriting inside `spokenMath` (it is
used for sizes, plot expressions and dictation, and a power rewrite there would touch sentences that are not maths).

### ADR-152 — `x·ln(ax+b)` is answered by the substitution, and `√x·eˣ` is refused on purpose

**Context.** The audit list's last calculus line was "an integral outside the table escalates". Probing it found
`∫x·ln(2x+1) dx` refused while `∫x·ln(2x) dx` answered, because the by-parts entry only took an **unshifted** log
(`ln(ax)`, `ln(x)`). It also found `∫√x·eˣ dx` refused, which is **correct**: SymPy gives `√x·eˣ + i√π·erf(i√x)/2`, so
the antiderivative is not elementary. The refusal was right; the documentation was not, because the list called it a gap.

**Decision.** The ln by-parts entry takes the first power of `x` with a shifted argument: with `u = ax + b`,

    ∫ x ln(ax+b) dx = (1/a²)[ (u²/2) ln u − u²/4 − b·u ln u + b·u ]

in exact rationals, which is the form the board prints. A higher power of `x` with a shift still refuses (the honest
answer is a long sum, not a school line), and the unshifted entries are untouched.

**Consequences.** `∫x·ln(2x+1)`, `∫x·ln(x+1)` and `∫2x·ln(3x+1)` answer, and SymPy differentiates all three back
(`services/ai/tests/test_integral_parity.py`, three new rows). `tests/shifted-log-product.test.ts` (4) pins the two
answers, the unchanged unshifted entries, both refusals (`x²·ln(2x+1)`, `√x·eˣ`) and the spoken path. One older
assertion that pinned `x*ln(2x+1)` as refused was updated in `tests/by-parts.test.ts`.

**Rejected alternatives.** Implementing the general `x^n ln(ax+b)` sum (correct, but it prints a four-term sum for `n = 2`
and six for `n = 3` — the board stops being readable); leaving the gap and calling it a SymPy case (it is a one-line
substitution, and the pattern `x·ln(ax+b)` is exactly what a Class 9–10 paper asks).

### ADR-153 — A chemistry number without a unit is refused, and a composition is a composition

**Context.** Probing the science pack for wrong answers (not just refusals) found two, both in chemistry:

1. **`gas law P=1 V=2 T=27` answered `n = 0.0089 mol`.** A missing unit was silently read as SI, so the teacher's
   "1 atmosphere, 2 litre, 27 degrees" became 1 Pa, 2 m³ and 27 K. The true answer for the intended problem is
   `0.0812 mol` — a factor of nine, printed in the same confident script as a correct answer. A class copies that.
2. **`percentage composition of water` fell through to the maths percentage verb** and answered *"write a percentage
   like 25% of 80"*, because the chemistry detector only knew "percentage of H in H2O". `V=2m3` was also unusable: the
   field parser's unit class did not allow a digit, so a cubic metre was dropped and the question was refused as
   "give exactly three of P, V, n and T".

**Decision.** Three rules, all in `science.ts`:

- `P`, `V` and `T` **must carry a unit**. A bare number is refused with a bilingual question that names the missing
  field and shows the shape of a good question (`P=1atm V=2L T=27°C`). `n` keeps its `mol` default, because a mole is
  the only unit a class uses for it.
- The grammar accepts `m3`/`m^3`/`m³` for a volume, since `toSI` always did.
- Percentage composition reports **every element** of a formula when none is named, and reads a chemical name
  (`water`/`জল`/`পানি` → `H2O`, plus ten more) through `chemFormula`. The Bengali genitive ("H2O এর শতকরা সংযুক্তি",
  "জলের শতকরা গঠন") is matched, and a lone `H` before `এর` still means one element, not the whole formula.

**Consequences.** `gas law P=1 V=2 T=27` now refuses and names the fields; `P=1atm V=2L T=27°C` and
`P=101325Pa V=0.002m3 T=300.15K` both answer `0.0812 mol`. `percentage composition of water` answers
`H = 11.19%, O = 88.81%`. A limit at infinity with a denominator of 1 no longer prints `\frac{3}{1}`; it prints `3`.
`tests/science-units.test.ts` (8) and `tests/chem-numeric.test.ts` (the gas-law cases now carry units) pin all of it.

**Rejected alternatives.** Defaulting a bare `P=1` to 1 atm (a guess that is right for one class and wrong for the
next — and the engine cannot tell which); keeping SI defaults but printing a warning line (a warning under a wrong
number is still a wrong number on a board a child copies); mapping every chemical name a syllabus could mention
(ten names cover what appears in a Class 9–10 paper; anything else is refused with the formula it needs).

### ADR-154 — Physics refuses a value it would have to ignore, and the standard angles reach every quadrant

**Context.** A second probe pass, this time over the physics pack, the geometry helpers and the higher-maths
table, found three defects that a class would copy off the board:

1. **`find v u=30 f=10` answered `T = 0.1 s`.** The matcher scored `T = 1/f` (one value used) above nothing, then
   silently ignored `u = 30` and answered a **different question**. The lens formula it was meant to reach is behind a
   keyword, so the sentence fell to the frequency formula. A wrong subject answer is worse than a refusal.
2. **`sin 150`, `cos 120`, `tan 135` were refused** as "not a standard angle (0, 30, 45, 60, 90)", although every
   Class 9–10 paper uses the second quadrant. The table stopped at the first quadrant.
3. **`০.৫ এর ২০%` was refused** because the percentage input was read from the *normalised* sentence, which had
   already dropped the decimal point (`0 5 er 20%`). The romanised `er` a teacher types on an English keyboard was
   also not accepted.

**Decision.**
- `solvePhysics` refuses when a value the teacher gave is **not a variable of the matched formula**, or when the word
  after "find/calculate" is not one of its variables. The refusal names both, so the teacher can say the formula. A
  `d` given for a displacement is transferred to the work formula's `s` (the one alias that is unambiguous there).
- The standard-angle table carries `0, 30, 45, 60, 90, 120, 135, 150, 180, 270, 360` for sin, cos and tan, with the
  sign written down rather than derived, and `tan 90`/`tan 270` printed as `undefined`.
- `extractPercent` reads the **raw** sentence through `spokenNumbers`, so a decimal point and Bengali digits survive,
  and `percentOf` accepts `of`, `এর` and `er`.

**Consequences.** `find v u=30 f=10` now answers nothing and says *"the matched formula T = 1/f does not use u, v"*;
`find work F=10 d=4` answers `40 J`; `sin 150` = `1/2`, `cos 120` = `−1/2`, `tan 135` = `−1`, `tan 270` = undefined;
`০.৫ এর ২০%` = `0.1`. `tests/wrong-answer-guards.test.ts` (8) pins all of it through `Classroom.say`.

**Rejected alternatives.** Scoring a formula by "how many values it explains" so the lens formula wins (it still
answers *something* when the sentence is genuinely ambiguous — a refusal that names the mismatch teaches better);
deriving a second-quadrant value from the reference angle at run time (a sign computed on the fly is exactly the
mistake the table exists to prevent); accepting a decimal only in the percentage path (the normaliser is used by many
readers, so the fix belongs at the single call site that needs precision).

### ADR-155 — A spoken system keeps every equation, and an engine error never escapes `say`

**Context.** A third probe pass — this time the *classroom* path rather than the engines — found a defect the
engine's own tests could not see:

- **`solve x+y+z=6, x-y+z=2, 2x+y-z=1` threw out of `Classroom.say`.** `splitThree` works and `solveThree` is
  correct (its unit test passes), but the sentence never carried three equations: `extractSystem` ended with
  `return \`${parts[0]}, ${parts[1]}\`` — it kept the **first two** parts and dropped the rest. The pair solver then
  received a `z` and threw a `MathError`, which escaped `runMathAction` and `say`. A teacher's window would break on a
  question the engine claims to answer, and two-unknown systems worked only because they never mention `z`.
- **`y=x^2-4 এর গ্রাফ আঁকো` was refused** ("plot a single expression, not an equation"), although that is exactly how
  a class writes the curve it wants drawn.

**Decision.**
- `extractSystem` keeps up to **three** equations (`parts.slice(0, 3).join(', ')`), so `splitThree` sees the third
  line and `solveThree` runs; a two-line system is unchanged.
- `runMathAction` wraps its work in a `try`/`catch` and turns any thrown engine error into a bilingual refusal
  (`maths engine: …`). This is defence in depth: the next engine that throws must ask a question, not close the
  window.
- `plotFunction` accepts the `y = …` and `f(x) = …` forms of a function and plots its right-hand side; any other
  equation still refuses rather than drawing one side of it.

**Consequences.** `solve x+y+z=6, x-y+z=2, 2x+y-z=1` answers `x = 1, y = 2, z = 3` in English and Bengali, and
`solve x+y=1, z=3` answers *"maths engine: this system solver works with x and y, not z"* instead of throwing.
`y=x^2-4` plots `x² − 4`; `x+y=4` is still refused. `tests/system-and-errors.test.ts` (6) pins the intent input, both
language paths, the pair path, the no-throw contract and the plot form.

**Rejected alternatives.** Making `solveThree` accept two equations and a constant (a different, weaker claim);
letting the exception reach the React error boundary (the teacher loses the board for a sentence-level problem);
plotting `x+y=4` by solving it for `y` (that silently picks one variable to be y).
### ADR-156 — A wrong antiderivative, a silent room, and 44.1 kHz

**Context.** A fourth probe pass, this time *differentiating the engine's own answers back* and reading the gateway's
trail, found three defects that every green suite had missed:

- **`∫√(x²−1) dx` printed `arcsin(x)/2`.** The `a² ± u²` branch of the integral table reads the constant and the
  variable of a difference of squares, and `squareWithConstant` reports `a2First` precisely so the two orientations can be
  told apart — but only the `1/(a²−u²)` branch used it. The `√(a²−u²)` branch matched both orientations, so a
  *difference* of squares was answered as if the **variable** were the constant. `∫√(1−x²)` and `∫√(4−x²)` were
  therefore right and `∫√(x²−1)` was wrong: a wrong answer in a class, printed in green.
- **`∫√(a²+u²)` was refused** ("this needs the maths service") even though it is in the same HSC table as its
  difference-of-squares sibling.
- **The gateway's room trail covered the quiz and nothing else.** `audit.jsonl` is a hash-chained, teacher-read record of
  one room, and until now it recorded publish/answer/close. A school's real question after a lost card — *who was put on
  the roll, whose code was reissued and why* — had no answer anywhere, although ADR-141 already stores the reason on the
  entry.
- **A 44.1 kHz microphone kept its resampling in JavaScript.** ADR-136 advertises the rates the C++ kernel can take, and
  the page sends native samples only for those; 44.1 kHz was refused because it needs a fractional ratio. A laptop's
  built-in microphone is one of the commonest capture devices, and it was the one that paid the per-block sample loop the
  ADR exists to remove.

**Decision.**
- The `√(a²−u²)` branch is now gated on `split.a2First`, and the other orientation gets the archyperbolic pair written
  with the logarithm the tree owns: `∫√(u²+a²) = (u/2)√(u²+a²) + (a²/2)ln(u+√(u²+a²))` and
  `∫√(u²−a²) = (u/2)√(u²−a²) − (a²/2)ln(u+√(u²−a²))`. The tree has no modulus and no `arsinh`, so the note on the board
  says where `|·|` belongs.
- Two entries the table used to refuse are answered: the **logarithmic derivative** `∫ f(ln w)·w′/w dw = F(ln w)` (so
  `1/(x ln x)`, `1/(x ln²x)`, `ln x / x`, `1/(3x·ln 3x)`) and **`∫ln((ax+b)^k) dx = k[(ax+b)ln(ax+b) − (ax+b)]/a`**.
  `factorPowers` flattens a product into `base^exponent` factors — an integer power may be spread over a product, a
  fractional one may not — and the substitution demands exactly `(ax+b)^-1` and `ln(ax+b)^q` with a **proportional**
  argument, so `1/(x·ln(2x+1))` still refuses.
- **Every new answer is checked by differentiating it back.** `apps/web/tests/integral-correctness.test.ts` (20) does that
  numerically at sample points for the shapes above, and `services/ai/tests/test_integral_parity.py` now carries the same
  rows for SymPy (the `ln(x²)` row is compared under `logcombine(force=True)` because the tree has no modulus: the answer
  is the one that holds for `x > 0`).
- **The room trail is one chain per room and the roll writes to it.** `Roster` and `Register` hold the same `*auditLog`
  the quiz uses; `roster.publish`, `roster.rotate` (with the name and the reason), `roll.open` and `roll.close` (with the
  count present) are appended after the book is saved, and a failed append is a 500 rather than a change that looks
  recorded and is not. A student's check-in is deliberately **not** written: forty names fifty times a term is not a
  trail a person can read, and the register itself already holds it.
- **The C++ kernel resamples 44.1 kHz.** `vclass_resample_to_16k` interpolates with a 64-tap Blackman-windowed sinc whose
  cutoff sits at the 16 kHz Nyquist, evaluated at the exact rational position `k·rate/16000`. Measured here on a
  generated tone: the passband is flat to 5 kHz (−0.4 dB at 7 kHz), 9 kHz is −26 dB, and 8/10/12/16 kHz are −76 dB or
  better. A block cannot see its neighbours, so the first and last ~12 output samples (0.7 ms) are tapered by a cosine
  instead of being extrapolated — without that taper a 12 kHz input left a 20 % spike at each block edge, which is a click
  every 20 ms. `/api/health` now advertises `audioRates` from `audio_codec::supported_rates()` (16/32/44.1/48/64/80/96/
  112/128 kHz, plus 44.1 kHz), and `nativeRate()` in `audio.ts` accepts 44.1 kHz, so the page sends its own samples and
  does no sample loop at all.

**Consequences.** `∫√(x²−1) dx` answers `x√(x²−1)/2 − ln(x+√(x²−1))/2`; `∫√(1+x²) dx` and `∫√(x²+4) dx` answer
instead of escalating; `∫1/(x ln x) dx` answers `ln(ln x)` and `∫ln(x²) dx` answers `2(x ln x − x)`. The gateway's
`/api/gateway/assessment/{room}/audit` now answers the school's question for the roll as well as the quiz, on one chain
(`services/gateway/audit_room_test.go`, 2). A 44.1 kHz teacher sends native samples (`crates/vclass-server/src/
audio_codec.rs`, 7 new tests; `apps/web/tests/audio.test.ts`).

**Not claimed.** The resampler is stateless per frame, so its edges are tapered rather than continuous — a streaming
version with history would be better and is not built. No real 44.1 kHz microphone, no real classroom recording and no
listening test was run: the measurements above are generated tones. The trail is gateway-only; the LAN server keeps no
audit at all. The roll's audit says *that* a code was reissued, not *who* asked: there are no accounts, so `actor` is
empty.

**Rejected alternatives.** Printing `arcsin` for both orientations and adding a note (a wrong number with a caveat is
still a wrong number in green); refusing `√(u²±a²)` altogether (it is in the table the product promises); deriving the
archyperbolic forms at run time from the log (a second derivation is a second place to be wrong); writing every audit
event including each check-in (unreadable, and the register is already the record); resampling 44.1 kHz by nearest-sample
decimation (aliases a voice into a whistle — the reason the rate was refused in the first place).

## ADR-157 — A function written without brackets is a function, and a square asked for by name answers

**Context.** The board writes mathematics the way a textbook prints it, not the way a parser wants it: `sin x`, `ln x`,
`sin²x`, `x ln x`, `1/(x ln x)`. The offline engine's reader demanded a bracket after a function name, and its tokeniser
glued a run of letters into one name, so all of those arrived as `xlnx` / `lnx` and were **refused**. The refusal was not
harmless: `∫x ln x dx`, `∫3x ln x dx`, `∫x² ln x dx`, `∫ln x / x dx` and `∫1/(x ln x) dx` are in the integral table the
product already promises (ADR-145/156), `simplify sin²x + cos²x = 1` is the identity ADR-142 promises, and
`lim (sin x − x)/x³` is exactly the series case ADR-138 promises — every one of them escalated to SymPy for a missing
pair of brackets. Two more defects turned up in the same probe: `differentiate ln(3x+1) with respect to x` wrote the
sentence's own letters onto the board as a product (`d/dw(ln(3x+1)·w·i·t·h·r·e·s·p·e·c·t·t·o·x)`), and
`area of a square with side 5` was dictated as `areaofa²withside5` — prose printed as mathematics because the word
"square" was rewritten to `^2` and the string compacted into something notation-shaped. The Class 9 area list also had a
hole: circle, rectangle and triangle were in the science pack, **square was not**, and neither `বর্গের ক্ষেত্রফল বাহু ৫`
nor its English form was understood.

**Decision.**
- **A function name inside a run of letters is its own token**, and its argument is the product of atoms after it
  (`symbolic.ts` `tokenize` + `Reader.parseLooseArgument`). The run is split **only** when it contains a function name, so
  `foo`, `xy` and other words still reach the teacher as `unknown name` instead of silently becoming a product of
  letters. The longest name wins (`sinh`, not `sin`·`h`), a loose argument stops at the next function (`sin x cos x` is
  `sin(x)·cos(x)`, not `sin(x·cos x)`), a `/` ends it (`sin x / 2` is `sin(x)/2`), and a power after the name binds to
  the call (`sin^2 x` is `sin(x)²`, while `sin x^2` is `sin(x²)`).
- **A calculus sentence drops its prose.** "with respect to x", "with regard to", "w.r.t." and "এর সাপেক্ষে" are stripped
  before the expression is read, and any word of three letters or more that is not a function name is removed from the
  expression, so a sentence's own words can never be multiplied into the board.
- **The science pack owns the square**: `square-area` (`A = a²`, side `বাহু`/`side`, unit m², both directions). It carries
  `SOLVED`/`SOLVED_PLAIN` entries, so the answer script reads "আমরা জানি, A = a² · A = 5·5 · = 25 m²".
- **A quantity spoken as a name and a number is a value** (`namedValues`): "বাহু ৫", "side 5", "radius 3",
  "দৈর্ঘ্য ৪ প্রস্থ ৫" are read for the **matched formula's own variables only**, `key=value` always wins, and such a
  value is enough to make a keyword sentence a question (`detectPhysics`: keyword + a value, with or without a find verb).
  A keyword with no value still asks for the missing field by name.
- **"square" in a sentence stays a word**: the `square → ^2` rewrite (needed for "a square plus b square") is skipped when
  a preposition or `root` follows it, so a prose sentence is dictated as prose.

**Consequences.** `∫x ln x dx` answers `x²ln x/2 − x²/4`, `∫x² ln x dx` answers `x³ln x/3 − x³/9`, `∫ln x/x dx` answers
`ln²x/2`, `∫1/(x ln x) dx` answers `ln(ln x)`; `simplify sin²x + cos²x` answers 1 and `1 − cos²x` answers `sin²x`;
`lim (sin x − x)/x³ = −1/6`, `(tan x − x)/x³ = 1/3`, `(x − sin x)/x³ = 1/6`; `বর্গের ক্ষেত্রফল বাহু ৫` and
`area of a square with side 5` both answer 25 m²; `differentiate ln(3x+1) with respect to x` answers `3/(3x+1)`.
`apps/web/tests/loose-functions.test.ts` (11) pins every one of those, checking the integrals by differentiating them back
numerically and the limits numerically; the pinned "names no expression" row in `spoken-power.test.ts` now expects the
science pack to ask for the missing side (still nothing on the board).

**Not claimed.** This is not a general CAS: `sin^2 x − cos^2 x` is still refused (the pair rule needs equal
coefficients), a rational equation `(x−1)/(x+1) = 2`, a radical equation and a quartic are still refused, and no
differential-equation or matrix-expression form is new. Removing a long word from a calculus expression is a rule about
words, not a grammar: a function name nobody has taught the table still refuses.

**Rejected alternatives.** Requiring the bracket and fixing each caller instead (the teacher speaks and writes the short
form; asking her to say "ln of x" is asking her to talk to the parser); splitting every letter run into single letters
(it turned `foo(x)` and prose into products); rewriting `sin x` to `sin(x)` with a regular expression before the parser
(the regex cannot tell `sin x cos x` from `sin(x·cos x)`, and the parser can); teaching `square`/`cubed` only as words
(a dictation of algebra drops them — the reason the rewrite exists); guessing a value for the side when none was spoken
(the ADR-154 rule: the engine asks rather than invents one).

## ADR-158 — Three equations a class asks and the polynomial path could not read

**Context.** `solveEquation` was a polynomial solver with two doorways in front of it (a radix equation and, since
ADR-140, a base match), so three ordinary Class 9 lines fell through it: `1/(x-2) = 3` answered *"division by a variable
expression is not supported in this build"*, `√(x+3) = x−3` answered *"one variable at a time (found s, q, r, t)"* — the
letters of the word `sqrt` reported as unknown variables — and `x⁴ − 5x² + 4 = 0` answered *"equations above degree 3 are
outside the current engine scope"*. Worse, the one rational line the engine did accept was **wrong**: `1/(x-2) = 3` came
out as `x = 1/5`, because the intent extractor ran on the *normalised* sentence, whose bracket stripping had already
turned it into `1/ x-2 = 3`, and the engine then solved `1/x − 2 = 3` faithfully. A wrong green number is the worst
failure this product can have, so the bracket loss is part of this decision.

**Decision.**
- **`engine/math/algebra.ts`** owns the three shapes, all exact, all verified before they are printed:
  - **rational** — each side is read as `num/den` over exact coefficients (`asRational`, from the symbolic tree, so
    nesting and powers are handled by one function). Cross-multiply, solve the polynomial, and reject a root that makes
    either denominator zero **before** evaluating the equation, because evaluating at that root is itself a division by
    zero. A root that survives must satisfy the unsquared equation exactly.
  - **radical** — the side that *is* the root (`sqrt u` is stored as `u^(1/2)`; the tree has no `sqrt` node) is squared;
    the polynomial is solved; each candidate is substituted into the **original** two sides and only an exact match is
    kept, so `√(x+3) = x−3` answers `x = 6` and prints why `x = 1` was thrown away. A radical line in another shape
    (`√(x)+1 = 0`, two roots) throws *"this radical equation needs the maths service"* instead of a letter list.
  - **biquadratic** — a quartic with no odd power becomes a quadratic in `u = x²`, each `u` gives `x = ±√u` only when `u`
    is an exact square, a negative `u` says "no real root", and every root is substituted back into the quartic.
- **A root that is not rational or a printed surd throws**, so the SymPy sidecar answers (quadratic discriminant with an
  irrational root, cubic with no rational root, `u` that is not a perfect square). No approximation is printed.
- **The intent reads a solve sentence from the raw text**, as the calculus and plot extractors already did (ADR-145):
  `extractExpression` works on the normalised sentence, which has no brackets left. `1/(x-2) = 3` is now solved as
  written, and `(x−1)/(x+1) = 2` keeps its brackets.
- **The polynomial reader says what it means.** `parseEquationWithVar` throws *"this equation needs the maths service"*
  when the line contains a function name, and its letter scan (`lettersOf`) no longer counts the letters of `sqrt`, `sin`,
  `cos`, `ln`, `log`, `exp` as unknowns.
- **`rationalRoots` moved from `solver.ts` to `poly.ts`**, where the rest of the polynomial arithmetic lives, so the new
  module can use it without a circular import.

**Consequences.** `1/(x-2) = 3` answers `x = 7/3` (it answered `1/5`), `(x+2)/(x−1) = 3` answers `x = 5/2`,
`(x²−4)/(x−2) = 0` answers `x = −2` and prints that `x = 2` is excluded, `√(x+3) = x−3` answers `x = 6` with the
extraneous `x = 1` shown and rejected, `√(2x+3) = x` answers `x = 3`, `√(x+1) = −1` answers "no solution",
`x⁴−5x²+4 = 0` answers `x = ±1, ±2` and `x⁴+2x²+1 = 0` answers "no real root". Each one is written as an answer script
(the cross-multiplied line, the squared line, the `u = x²` substitution) and pinned by
`apps/web/tests/algebra-equations.test.ts` (13). The escalation test in `ai-service.test.ts` had used a *biquadratic* as
its example of something the engine cannot do, so it now uses `x⁴ − x + 1 = 0`, which genuinely has no substitution the
engine owns.

**Not claimed.** A rational equation with two fractions per side, a radical equation with two roots or a root inside a
product, a quartic with an odd power and a denominator that cancels to a removable singularity (`(x²−4)/(x−2)` is
solved, but the hole at `x = 2` is *reported*, not graphed) are all still outside the engine. Nothing here is a
computer-algebra system: the shape must match, and a shape that does not match escalates.

**Rejected alternatives.** Solving a rational equation by multiplying both sides in the tree and hoping the symbolics
simplify (the engine has no general equation simplifier, and a denominator is not a factor to cancel blindly); accepting
the polynomial's roots without substitution (that is exactly how `x = 1` would have been printed for `√(x+3) = x−3`);
answering a biquadratic numerically when `u` is not a perfect square (ADR-125 already refused to print an unverified
number); changing `normaliseUtterance` to keep brackets (it also feeds prose matching, where a bracket is noise — the
extractor is the place that needs the raw text).

## ADR-159 — A sum of logarithms is one logarithm

**Context.** `solveEquation` could read a *single* logarithm (`log(x) = 3` → `x = 1000`), because `radix.ts` matches
`log_a(linear) = k`. It could not read the form a Class 9/10 textbook actually sets: `log x + log(x−3) = 1`, which printed
the letter list of `log` as unknown variables and left the class with nothing. `ln` is deliberately absent from the
offline table (its answers need `e`, and ADR-139 refused to print an approximation in green).

**Decision.** `engine/math/algebra.ts` gains `solveLogEquation`, tried in `solveEquation` after the radix reader and before
the rational/radical/biquadratic shapes:
- **A side is a sum of `c·log(argument)` terms** (`logParts`): an `add` of logs, a `log`, or a number times one log. A
  product of two logs, a log of a log, and `ln` are all refused (null → the next reader, then escalation).
- **The terms are combined exactly**: a coefficient becomes a power, a sum becomes a product and a difference a quotient,
  so `log x + log(x−3) = 1` is `log(x²−3x) = 1`, then `x²−3x = 10`.
- **Only an integer right-hand side is used**, because `10^(1/2)` is not a number this engine prints; `log(x+1) = 1/2`
  escalates.
- **A root is kept only when every log argument is positive at it** — the domain, which is what throws away `x = −2` here
  — **and** when the combined argument is exactly `10^k`. Both checks are printed as steps, so the class reads why a root
  was dropped rather than seeing it vanish.
- **An irrational root escalates**: `log x + log(x+1) = 0` has `(−1 ± √5)/2` and throws, so the sidecar answers.

**Consequences.** `log x + log(x−3) = 1` → `x = 5` (with `x = −2` printed as outside the domain), `log x − log(x−5) = 1` →
`x = 50/9`, `2 log x = 2` → `x = 10` (with `x = −10` dropped: `2 log x` needs `x > 0`, while `log x² = 2` legitimately
keeps both signs), and the single-log answers are unchanged because the radix reader still runs first. The "given" line is
printed with the tree's own `latex()`, so a log side reads `\log(x) + \log(x − 3) = 1` instead of `\text{?}`.
`apps/web/tests/log-equations.test.ts` (7) pins the answers, the domain rejection and the board lines.

**Truth.** `services/ai/tests/test_equation_parity.py` asks SymPy to confirm **both halves** of every equation answer added
in ADR-158 and this one: each printed root really solves the line (with the app's `log` read as base 10, not SymPy's
natural log) and each rejected root really does not — the extraneous `x = 1` of `√(x+3) = x−3`, the excluded `x = 2` of
`(x²−4)/(x−2)`, the `x = −2` behind `log x + log(x−3) = 1`. It also re-derives the one wrong answer this work began
with, proving `1/(x−2) = 3` is `7/3` and that `1/5` belongs to the bracket-dropped reading `1/x − 2 = 3`.

**Not claimed.** Logs of a variable base (`log_2 x = 3` is read by the radix reader only when the base is a literal),
`ln` equations beyond `ln x = 0`, a log inside a product or on both sides, and any equation whose root is irrational are
still outside the offline engine.

## ADR-160 — An answer object's `text` is words, never LaTeX source

**Context.** `writeOutcome` built the green answer object with `text: outcome.resultLatex`, so every answer whose LaTeX
is not plain ASCII reached the user as source: a rational answer showed `x = \frac{7}{3}` in the activity list and in the
object's label, a biquadratic showed `x = -2 \;\text{or}\; x = -1`, and the physics trend statement showed
`\text{the value of } f\text{ is } 1.2`. The board itself was correct — `BoardLayer` typesets `obj.latex` with KaTeX —
but `obj.text` is what the activity list, a plain renderer and any export that reads the words show, and the repository's
own invariant (and `AGENTS.md`) says no LaTeX source may reach a user-facing message.

**Decision.** The answer object (both branches of `writeOutcome`, and the physics/chemistry trend statement) writes
`plainFromLatex(resultLatex)` into `text` and into `label`, while `latex` keeps the typeset form. The derived statement's
`latex` still uses the raw result, because that string is typeset, not read.

**Consequences.** The activity list and the answer label read `x = 7/3`, `no real solution`, `x = -2 or x = -1`, while the
board still paints the fraction and the `\text{or}`. `apps/web/tests/algebra-equations.test.ts` asserts that no live
board object's `text` holds a backslash for a rational, a radical, a biquadratic and a logarithmic answer, and that each
title still reaches the rendered `BoardLayer` (which closes the "an answer is only tested in the engine, never on the
student's screen" row of the gap audit for these shapes).

**Rejected alternatives.** Letting the activity list read `obj.latex` (it would then need a LaTeX-to-text pass at render
time, in every view, and a message would still be built from LaTeX); dropping `latex` and keeping only text (the board
would lose the stacked fractions a student needs — ADR from the smart-board work kept `displayMode` KaTeX on purpose).

## ADR-161 — A triangle's area, an AP read from its own sequence, and `nCr`

**Context.** Three Class 9/10 questions were answered by nothing, although the arithmetic for two of them was already in
`higher.ts`:
- **a triangle's area** — "ত্রিভুজের বাহু 6, 8, 10 এর ক্ষেত্রফল" was read by the **physics** pack as Pythagoras and
  answered `c = 8.4853`, quietly ignoring the `10` and the word "area": a green answer to a question nobody asked. The
  English form was refused ("the formula A = 0.5*b*h does not use the values found").
- **an AP** — `2, 5, 8, … এর 10তম পদ` was "not understood", because the AP reader needed `a=…, d=…` fields even though a
  teacher names the sequence itself. `a=2, d=3, 10তম পদ` was read as a **simultaneous system** (`extractSystem` saw two
  `=` signs) and answered *"this system solver works with x and y, not a"*.
- **`nCr`** — `5C2 এর মান কত` was "not understood": only the words `ncr`/`combination` were matched, not the notation.

**Decision.**
- **`higher.ts` gains `tri3` and `tri2`.** `tri3` is Heron's formula; `tri2` is `½ab sin C` with the standard angles kept
  exact (a table of `[coefficient, radicand]` sines, so `5, 60°, 4` answers `5√3`, not `8.6602`). A value that is not
  exact is written with `\approx` to four decimals — the physics pack's convention — and an exact one stays exact
  (`6, 8, 10` → `A = 24`). Sides that cannot close a triangle, and an angle outside 0–180°, are refused with a sentence
  rather than a number.
- **`detectTriangleArea` runs first in `detectHigher`**, before the trig, the log and the physics pack, and it claims a
  sentence only when it names a triangle **and** an area **and** three positive numbers. The angle may be written `60°`,
  `60 degrees`, `angle of 60` or `কোণ 60`, or the sentence may say `SAS` and list the angle in the middle.
- **An AP/GP is read from the sequence it lists** (`listedNumbers` accepts `2, 5, 8` and the normalised `2 5 8`).
  `apFromList`/`gpFromList` refuse when the gaps or ratios are not equal — the difference is never taken from the first
  two terms alone. "the general term" (`সাধারণ পদ`, `general term`) now answers `t_n = 3n − 1` through a new `ap-general`
  op, and `general` with a listed sequence counts as the AP signal even without the words "সমান্তর ধারা".
- **`extractSystem` requires a shared unknown.** Two assignments (`a=2, d=3`) are not a pair of equations; a real pair
  (`x+y=5, x−y=1`) shares one. This is what let the AP reader own the sentence.
- **`5C2` / `5P2` notation** is matched, with a digit required after the letter so `6 cm` stays a length.

**Consequences.** `ত্রিভুজের বাহু 6, 8, 10 এর ক্ষেত্রফল` → `A = 24` with the Heron script; `sides 5 and 4 with an angle of
60 degrees` → `A = 5√3`; `2, 5, 8, … এর 10তম পদ` → `t₁₀ = 29`; `2, 5, 8 এর সাধারণ পদ` → `t_n = 3n − 1`; `5C2` → 10 and
`5P2` → 20. `apps/web/tests/triangle-ap-ncr.test.ts` (10) pins all of it, including that a bad triangle and an uneven
sequence are refused, and that `6 cm` is not read as a combination. SymPy confirms the areas
(`test_equation_parity.py`: Heron against `√(s(s−a)(s−b)(s−c))` for three triangles, `½ab sin C` for three SAS cases, and
that the two formulas agree on a right triangle).

**Not claimed.** A triangle given by two sides and a *non-included* angle (ambiguous case, two answers), a Heron area that
is irrational in a form the engine could print exactly (it prints `≈` instead), an AP/GP whose reason is irrational, a
sequence written with a missing middle term, and an area unit (the answer carries no `cm²` because the sentence's unit is
not read) are all outside this. `nCr` above `n = 20` still refuses.

**Rejected alternatives.** Answering the area through `engine/geometry.ts` (that module lays out a *figure* on the board
and refuses a missing side by design — a measurement answer is a different job, and the board should not gain a figure
the teacher did not ask to draw); keeping the Pythagoras answer for a three-side sentence (it is a wrong answer to the
question asked, which is worse than a refusal); letting the system solver answer `a=2, d=3` with a letter error (a
teacher reading that learns nothing).
