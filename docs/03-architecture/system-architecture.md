# System Architecture

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Design baseline; a subset is implemented. See the current-state note below. |
| Shape | Modular monolith + 3 side services. Not microservices. |

> **Current implementation note (2026-12-27).** The shipped units are `apps/web` (TypeScript + Vite),
> `crates/vclass-server` + `crates/vclass-core` (Rust), `services/gateway` (Go) and the optional
> `services/ai` (Python). The `api`/`rt`/`media` Go services and the Next.js web unit in the table below
> remain the design target, not code. `PROJECT_STATUS.md` is the current source of truth.

---

## 1. Deployable units (five, by design)

| Unit | Language | Responsibility | Scales by |
|---|---|---|---|
| `web` | TypeScript / Next.js | all UI: teacher, student, admin, marketing | replicas + CDN |
| `api` | Go | auth, orgs, classrooms, sessions, board authority, command registry, billing, audit | replicas behind LB (stateless) |
| `rt` | Go + WebSocket | realtime board channel, presence, session lease, fan-out | sharded by classroom |
| `ai` | Python / FastAPI | ASR, speaker verification, intent, TTS, maths engine, avatar intent planner | GPU workers, queue-driven |
| `media` | LiveKit (Go) | WebRTC SFU: audio/video distribution, recording | regional SFUs |

Everything else (PostgreSQL, Valkey, SeaweedFS, NATS, Prometheus/Grafana/Loki, Caddy) is off-the-shelf
infrastructure, not application code.

**Why not more services?** Each new service multiplies deploys, tracing, failure modes, and cost for a
team of this size. Splitting is deferred until a measured bottleneck appears; the module boundaries
inside `api` are drawn so the split is mechanical (see §3.5).

### 1.1 Why `rt` exists separately from `api`

WebSocket fan-out has a completely different scaling shape from request/response APIs: long-lived
connections, memory per connection, sticky routing by classroom, and backpressure. Keeping it separate
means a media-heavy class does not slow down logins, and a bad gateway connection cannot corrupt the
board's authority model. It reuses the same PostgreSQL and Valkey.

### 1.2 Why `ai` is separate

Python is required for the model ecosystem (PyTorch/ONNX, SymPy). It is also the only unit with GPU
scheduling, model loading, and minutes-long warm-up. Keeping it out of `api` lets `api` stay small,
fast, and free of 2 GB model dependencies.

### 1.3 Why `media` is not written by us

LiveKit already solves SFU, simulcast, congestion control, recording via Egress, and reconnection —
the part of WebRTC that takes years to get right. Writing an SFU is how projects die. Apache-2.0 and
self-hostable.

---

## 2. Topology

```
                              ┌──────────── CDN + WAF (static, TLS) ────────────┐
                              │                                                 │
  teacher/student browser ──► │  web (Next.js)                                  │
  (WebGL, WebRTC, WS)         └───────┬─────────────────────────┬───────────────┘
                                      │ HTTPS                   │ WSS (board)   │ WebRTC (media)
                                      ▼                         ▼               ▼
                              ┌───────────────┐         ┌───────────────┐  ┌──────────────┐
                              │  api (Go)     │         │  rt (Go)      │  │ media        │
                              │  REST + gRPC  │◄───────►│  WS fan-out   │  │ (LiveKit SFU)│
                              └──┬─────────┬──┘  NATS   └──────┬────────┘  └──────┬───────┘
                                 │         │                   │                  │
                     ┌───────────┘         └────────┐          │                  │
                     ▼                              ▼          ▼                  ▼
             ┌──────────────┐              ┌──────────────┐  ┌────────────┐  ┌──────────────┐
             │ PostgreSQL   │              │    Valkey    │  │  NATS      │  │  recording   │
             │ (+pgvector)  │              │ cache/lease  │  │ JetStream  │  │  (Egress→S3) │
             └──────────────┘              └──────────────┘  └────────────┘  └──────────────┘
                     ▲                              ▲             ▲
                     │                              │             │
                     └──────────────┬───────────────┴─────────────┘
                                    │ gRPC (mTLS, internal)
                              ┌─────▼──────────────────┐        ┌──────────────────┐
                              │  ai (Python/FastAPI)   │───────►│  GPU workers     │
                              │  ASR · spk-verify ·    │        │  ASR/TTS/LLM     │
                              │  intent · SymPy · TTS  │        └──────────────────┘
                              └────────────────────────┘
```

Only `api`, `rt`, `media` are internet-facing (through the proxy). `ai` is internal-only, mTLS, never
directly reachable — it holds the models and the maths sandbox.

---

## 3. Request/command lifecycle

### 3.1 HTTP (boring path)

```
web ──HTTPS──► api ──► (auth middleware: JWT → session → user → org → role)
                ├──► PostgreSQL (transaction, RLS by org_id)
                ├──► Valkey (rate limit, cache)
                └──► emit outbox row ──► NATS (async side effects: email, analytics, jobs)
```

Every mutating endpoint: validate → authorise → transaction → outbox → 2xx. No side effect outside the
transaction except the outbox.

### 3.2 The teacher's voice becomes board content (the core path)

```
teacher mic ─┐
             │ WebRTC (opaque).  Only the teacher publishes a track tagged
             ▼                   `source=teacher_control`, granted by `api` at join.
      media (LiveKit) ──webhook/agent──► ai.audio_gateway
                                             │
                                    (1) VAD + endpointing
                                    (2) ASR streaming → partial + final
                                    (3) speaker verify (ECAPA vs enrolled embedding)
                                    (4) language detect / lock
                                    (5) stop-phrase check  ──► stop path (no command)
                                    (6) mode dispatch:
                                          DICTATION → text segment
                                          COMMAND   → registry resolve + slots
                                    (7) validate (engine predicates)
                                             │
                                             ▼
                                    gRPC ApplyCommand → api
                                             │
             ┌───────────────────────────────┼────────────────────────────────┐
             ▼                               ▼                                ▼
     api: transactional                api: publish board.event          api: avatar.intent
     board object write +              to NATS subject                   to ai (non-blocking)
     event append (seq)                rt.classroom.{id}
             │                               │                                │
             │                               ▼                                ▼
             │                        rt fans out to every                ai plans motion,
             │                        connected client in seq              returns animation
             │                        order                               clip reference
             ▼                               │
      snapshot every N events / T seconds    ▼
                                     students render (optimistic-free:
                                     server order is truth)
```

Key property: **`api` is the single writer.** `ai` proposes, `api` commits, `rt` distributes. The AI can
never mutate state directly; that is what makes "the LLM cannot execute arbitrary commands" true by
construction rather than by discipline.

### 3.3 Authoritative session controller

One owner per live session, enforced by a Postgres advisory lease + Valkey TTL:

```
session.controller_owner  = {pod_id, acquired_at, expires_at}
acquire:  UPDATE session SET controller_owner=$pod, lease_expires=now()+15s
          WHERE id=$sid AND (controller_owner IS NULL OR lease_expires < now())
          RETURNING ...;  renew every 5 s
```

- Only the lease holder appends `board.event` and assigns `seq` (monotonic per session, gapless).
- `seq` assignment happens inside the same transaction as the object write → no two events share a seq.
- If the lease holder dies, a new holder resumes from `MAX(seq)` + last snapshot. No split-brain
  because the DB enforces single ownership.
- Cross-region: one region owns a session's writes at a time. Active-active board writes are explicitly
  rejected (see ADR-009).

### 3.4 Idempotency

- Clients send `event_id` (client-generated UUIDv7) with every mutation.
- `edu.board_event` has `UNIQUE (session_id, event_id)`; replay of the same id returns the original
  result instead of duplicating content. This is what makes reconnect safe.

### 3.5 Module boundaries inside `api` (so the future split is mechanical)

```
internal/
  auth/          tokens, mfa, devices, sessions
  org/           organisations, memberships, plans
  classroom/     classrooms, join, lifecycle
  session/       session state machine, control token, lease
  board/         object model, event append, snapshots, undo/redo
  command/       registry load, resolve, validate, apply  (calls ai via gRPC)
  avatar/        consent, assets, activation, animation intents
  audit/         hash-chained log
  billing/       provider interface, entitlements
  notify/        email/push (via outbox)
pkg/            shared types, generated protobuf, errors, telemetry
```

Each package exposes an interface; nothing reaches across packages' tables. If one package later needs
to be its own service, its interface becomes gRPC.

---

## 4. Data flow and consistency model

| Data | Store | Consistency | Loss tolerance |
|---|---|---|---|
| Users, orgs, classrooms, consents, billing | PostgreSQL | strong (ACID) | none |
| Board objects + events + snapshots | PostgreSQL | strong, single-writer | none |
| Session presence, rate limits, leases | Valkey | eventual, TTL | yes (rebuilt) |
| Media recordings, capture media, exports | SeaweedFS/object storage | strong once written | none (retriable) |
| Analytics events | NATS → ClickHouse (later) | at-least-once | yes (dedupe by id) |
| Audit log | PostgreSQL, append-only, hash-chained | strong | none |

No classroom content lives **only** in Valkey. Redis-as-database is a known outage generator.

---

## 5. Failure modes and behaviour

| Failure | Effect | Behaviour |
|---|---|---|
| `ai` down | no speech→action, no TTS | board stays usable manually; banner "voice control unavailable"; auto-retry; class continues |
| `rt` pod dies | WS clients disconnect | clients reconnect to another pod; snapshot + replay from `last_seq`; board identical |
| `media` node dies | call drops | client re-joins another SFU (region-aware); board unaffected |
| PostgreSQL primary down | writes fail | read-only degraded mode; no board writes; explicit banner; failover to replica |
| NVIDIA GPU OOM on TTS | TTS fails | fall back to pre-rendered phrase bank + text-on-board only; logged |
| Model produces garbage | wrong text proposed | held below confidence threshold for teacher confirmation, never auto-committed |
| Clock skew between pods | seq still correct (DB-assigned), timestamps may drift | NTP enforced; UI never depends on wall clock for ordering |

---

## 6. Scaling path (and the triggers)

| Stage | Users | Change | Trigger to move on |
|---|---|---|---|
| S0 Local | dev | docker compose on one machine | — |
| S1 Launch | ≤ 100 concurrent students | 1 app VPS + 1 media VPS + 1 GPU node | p95 sync > 300 ms, or CPU > 70 % sustained |
| S2 Growth | ≤ 1 000 | 2× `api`, 2× `rt`, regional `media`, managed Postgres replica, NATS cluster | egress cost or media CPU |
| S3 Multi-region | ≤ 10 000 | region-pinned stacks (DB + media + rt per region), global DNS with latency routing, per-region object storage | operational complexity, not users alone |
| S4 Enterprise | 100 k | dedicated stacks per enterprise tenant, ClickHouse, autoscaling, K8s | sales requirement for isolation/SLA |

Autoscaling is added at S3, not at S1. Kubernetes is added at S3/S4, not earlier (ADR-010).

---

## 7. Explicit non-choices

| Rejected | Why |
|---|---|
| Microservices from day one | cost, latency, operational load with no measurable benefit at this scale |
| Redis as source of truth | data loss on eviction/restart |
| LLM as command executor | unbounded, unvalidatable, unsafe |
| LLM as maths engine | wrong answers, no step validation |
| Server-side rendering of the avatar | costs GPU for what a browser does for free (Tier B) |
| One WebSocket for both media and board | different delivery semantics; SFU already solves media |
| Kubernetes at launch | complexity tax before any scale exists |
| Custom SFU | years of work already solved by LiveKit |
| Multi-region active-active writes for board | unsolved consistency; single-writer per session is correct |
| Storing raw voice audio long-term | unnecessary biometric risk |
| Rust rewrite of Go/Python services pre-benchmark | no evidence of need |

---

## 8. Repository layout (target)

```
apps/web/                     Vite + React + TypeScript classroom (teacher, student)
crates/vclass-server/         Rust local server (Axum/Tokio): static app, SSE relay,
                              WebRTC signalling, share tickets, store API, AI proxy
crates/vclass-core/           Rust classroom file: SQLite snapshots, checksums, command book
services/gateway/             Go internet edge: TLS, teacher-token shards, room routing,
                              SSE proxy, quiz/exam API, class feed, bounded uploads
services/ai/                  Python + SymPy sidecar (optional, loopback only)
packages/                     shared types, UI, api-client, command registry, i18n (target)
ai-models/                    manifests, lockfile, download scripts (no weights in git) (target)
infrastructure/
  docker/                     compose files (dev, pilot, offline)
  database/schema/            SQL migrations
  deployment/                 Ansible/Terraform for S2+ (not yet)
  monitoring/                 Prometheus rules, Grafana dashboards
docs/                         this document set
```

Directories are created when their content exists. No empty placeholder services. The old
`services/api`/`services/rt` names were design targets; the shipped internet edge is `services/gateway`,
and the local server is Rust, not Go.
