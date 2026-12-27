# V-Class

**A live classroom where a real teacher speaks, and an AI-generated virtual teacher does the teaching
on a shared board.**

The real teacher stays in charge: they speak naturally in Bengali, English, or a mix, and the virtual
teacher walks to the board, writes, erases selectively, draws, points, and lip-syncs — in sync for
every student in the room.

---

## Status — read this first

| | |
|---|---|
| **Phase** | 1 complete (design + cost model) · 2 started — a **running local MVP** in `apps/web` |
| **Code** | TypeScript browser app: teacher view, student view, board engine, intent parser, maths solver, sessions, offline shell |
| **Verified on this machine** | 73 unit tests; a full teacher→student classroom session driven in two live windows; save → reload → restore; service worker registered with the app shell cached (`docs/06-delivery/mvp-verification.md`) |
| **Not verified** | anything audio-related (speech recognition ran through the browser API, not a self-hosted model), any network path (there is no backend yet), and every accuracy figure, latency target, price and capacity claim in `docs/` — those are **targets and assumptions** |

The MVP is genuinely usable software, with honest edges: no accounts, no self-hosted ASR, no TTS, no
lip-sync, no video transport, and a maths engine that stops at linear/quadratic equations. Each of
those is listed with its plan in `apps/web/README.md`. Do not treat the documents as evidence that a
missing feature works.

## Run it

```bash
cd apps/web
npm install
npm run dev      # http://localhost:12000  — teacher view
npm test         # 73 unit tests
npm run build    # production build + offline shell
```

Open the teacher view, press **শুরু / Start**, then type (or speak) into the box:

```
আমি লিখতেছি।            → the virtual teacher walks to the board
x^2 + 5x + 6 = 0        → written as a rendered equation
এটার সমাধান করো।        → Δ, the formula, the substitution, then x = -2 or x = -3
ABC মুছে দাও।           → erases only the line labelled ABC
```

**Open student view** opens `?view=student`: same board, same teacher, no controls, no cursor.


## The one design decision that matters

A photoreal digital human that walks, writes, and lip-syncs in real time, personalised from a teacher's
photos, needs a GPU per handful of viewers and a licensing review before the first line of code. So:

| Tier | What it is | Cost per student-hour | In MVP? |
|---|---|---|---|
| A | 2D composited | ~0 | no |
| **B** | **stylised 3D, rendered in the browser** | **0** | **yes** |
| C | neural photoreal head | ~$0.005–0.075 | premium add-on, licensing-gated |
| D | MetaHuman + Pixel Streaming | ~$0.11 | Enterprise only |

Teaching behaviour (walk, point, write, erase, gaze, lip-sync) is delivered in Tier B at zero marginal
GPU cost. Photorealism is a business upgrade, not a launch blocker.

## Documentation

Start at [`docs/README.md`](docs/README.md). Bengali summary: [`docs/00-executive-summary-bn.md`](docs/00-executive-summary-bn.md).

| Area | Document |
|---|---|
| Feasibility verdicts | `docs/01-discovery/feasibility-study.md` |
| Licences (verified, with dates) | `docs/01-discovery/licensing-matrix.md` |
| Risks | `docs/01-discovery/risk-register.md` |
| Product requirements | `docs/02-product/prd.md` |
| Roles & permissions | `docs/02-product/roles-permissions.md` |
| Modes + command registry | `docs/02-product/operating-modes-and-commands.md` |
| MVP acceptance criteria | `docs/02-product/mvp-acceptance-criteria.md` |
| System architecture | `docs/03-architecture/system-architecture.md` |
| Stack decisions | `docs/03-architecture/language-and-stack-matrix.md`, `decision-log.md` |
| Database | `docs/03-architecture/database-design.md` + `infrastructure/database/schema/0001_init.sql` |
| API & realtime events | `docs/03-architecture/api-and-events.md` |
| Speech pipeline | `docs/03-architecture/ai-pipeline.md` |
| Avatar tiers | `docs/03-architecture/avatar-engine.md` |
| Whiteboard | `docs/03-architecture/whiteboard-engine.md` |
| Security | `docs/04-security/security-architecture.md` |
| Privacy & consent | `docs/04-security/privacy-compliance.md` |
| Deployment & sizing | `docs/05-infrastructure/deployment-topology.md` |
| Cost model | `docs/05-infrastructure/cost-model.md` + `.csv` |
| Backup & DR | `docs/05-infrastructure/backup-and-dr.md` |
| Offline classroom | `docs/05-infrastructure/offline-deployment.md` |
| Roadmap | `docs/06-delivery/roadmap.md` |
| Test & AI evaluation | `docs/06-delivery/test-and-eval-plan.md` |

## Proposed repository layout (built incrementally, no empty placeholders)

```
apps/web/                  React + Vite browser app — teacher view + student view (working MVP)
services/api/              Go modular monolith — auth, classroom, board authority, registry
services/rt/               Go realtime gateway — ordered board fan-out
services/ai/               Python — ASR, speaker ID, intent, SymPy, TTS
packages/                  shared types, UI, api-client, command registry, i18n
ai-models/                 model manifests + lockfile (no weights in git)
infrastructure/            docker, database schema, monitoring, deployment
docs/                      this document set
```

## Stack (short version)

TypeScript (UI) · Go (API, realtime) · Python (AI, maths) · PostgreSQL + pgvector · Valkey · SeaweedFS ·
NATS · LiveKit (Apache-2.0 SFU) · Three.js · Konva · KaTeX · SymPy · Whisper large-v3 / IndicConformer ·
ECAPA speaker embeddings · IndicF5 Bengali TTS · Prometheus + Grafana + OpenTelemetry · Docker Compose.

No mandatory paid AI API. No non-commercial model. No per-viewer GPU for the default experience.

## Verify what this repo claims

```bash
# the only thing currently verifiable end-to-end: the schema
docker run -d --name vc-pg -e POSTGRES_PASSWORD=pg -e POSTGRES_DB=vclass -p 55432:5432 pgvector/pgvector:pg17
sleep 10
docker cp infrastructure/database/schema/0001_init.sql vc-pg:/tmp/0001.sql
docker exec -i vc-pg psql -U postgres -d vclass -v ON_ERROR_STOP=1 -f /tmp/0001.sql
```

## Licence

MIT — see [LICENSE](LICENSE). Third-party dependencies and their licences are tracked in
`docs/01-discovery/licensing-matrix.md`; that file, not this one, governs what may ship.
