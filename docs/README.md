# Documentation Index

| Field | Value |
|---|---|
| Date | 2026-12-31 |
| Phase | 1 complete (design baseline) · 2 in progress (a running classroom in `apps/web`) |
| Reading order | For decisions: 01 → 02 → 03. For building: 03 → 06 → back here for constraints. |
| What actually runs today | [`../PROJECT_STATUS.md`](../PROJECT_STATUS.md), [`06-delivery/mvp-verification.md`](06-delivery/mvp-verification.md), [`../apps/web/README.md`](../apps/web/README.md) |

Every document states what is **verified** and what is a **target/assumption**. Nothing in this folder
is evidence that a feature works — the two files above are.

---

## 00 — Executive summary

| File | Language | Purpose |
|---|---|---|
| `00-executive-summary-bn.md` | বাংলা | এক পাতার সারসংক্ষেপ: রায়, ঝুঁকি, খরচ, পরবর্তী ধাপ |

## 01 — Discovery (why this design, not another)

| File | Answers |
|---|---|
| `01-discovery/feasibility-study.md` | the ten feasibility questions, per-requirement verdicts, and the requirements that must change shape |
| `01-discovery/licensing-matrix.md` | every dependency and model with licence + verification date; the prohibited list |
| `01-discovery/risk-register.md` | scored risks, each with a mitigation and a gate |

## 02 — Product

| File | Answers |
|---|---|
| `02-product/prd.md` | problem, personas, core loop, FR/NFR with IDs, non-goals, open questions |
| `02-product/roles-permissions.md` | the capability matrix, the four authority gates, why students physically cannot write |
| `02-product/operating-modes-and-commands.md` | three modes, stop commands, dictation rules, command registry schema, 45 seed commands |
| `02-product/mvp-acceptance-criteria.md` | the 18-step E2E scenario plus per-area gates and the mandatory disclosure text |

## 03 — Architecture

| File | Answers |
|---|---|
| `03-architecture/system-architecture.md` | five deployable units, the command lifecycle, session write-lease, failure modes, scaling path, non-choices |
| `03-architecture/language-and-stack-matrix.md` | which language owns what, and every alternative we rejected |
| `03-architecture/decision-log.md` | ADR-001 … ADR-080 (context → decision → consequences → rejected) |
| `03-architecture/database-design.md` | tables, tenancy/RLS, indexes, retention, backup posture, **verification results** |
| `03-architecture/api-and-events.md` | REST map, WebSocket frames, resync protocol, internal gRPC, webhook security |
| `03-architecture/ai-pipeline.md` | stages, latency budget, model choices, **the benchmark that gates everything**, sandbox rules |
| `03-architecture/avatar-engine.md` | tier analysis with cost maths, capture protocol, animation state machine, consent gates |
| `03-architecture/whiteboard-engine.md` | object model, selective erase, rendering layers, Bengali typography, stroke plans, undo/redo |

## 04 — Security & privacy

| File | Answers |
|---|---|
| `04-security/security-architecture.md` | 14-item threat model, auth/token design, three-layer authorisation, data-at-rest, AI-specific threats, SDLC gates |
| `04-security/privacy-compliance.md` | data inventory, consent model, minors, AI transparency, jurisdiction matrix, DPIA outline, rights |

## 05 — Infrastructure

| File | Answers |
|---|---|
| `05-infrastructure/deployment-topology.md` | staged topology (local → 2 VPS → multi-region), per-unit sizing, release/failover process |
| `05-infrastructure/cost-model.md` + `cost-model.csv` | unit prices with sources/dates, assumptions, costs at 30 / 100 / 1k / 10k / 100k concurrent students |
| `05-infrastructure/backup-and-dr.md` | RPO/RTO, restore procedures, the monthly drill and the report it must produce |
| `05-infrastructure/offline-deployment.md` | the offline classroom box, sync-on-reconnect, and the licensing limits of shipping an appliance |

## 06 — Delivery

| File | Answers |
|---|---|
| `06-delivery/roadmap.md` | phases 0–9 with exit evidence, sequencing rationale, effort estimates |
| `06-delivery/test-and-eval-plan.md` | test layers, corpora, AI metric gates, load shapes, security tests, reporting |
| `07-audit/FULL_GAP_ANALYSIS_2026-12-31.md` | every Markdown file checked against code, what this pass closed, and the honest remaining gaps |

## Code and schema in this repository

| Path | What it is |
|---|---|
| `../PROJECT_STATUS.md` | the running record: what each milestone delivered, its verified commit SHA, and the gaps |
| `06-delivery/mvp-verification.md` | what was actually run in a browser, and which defects each run found |
| `../apps/web/README.md` | the code's own honest capability table and gap list |
| `infrastructure/database/schema/0001_init.sql` | the executable data model — applied and smoke-tested |
| `AGENTS.md` | repository memory: invariants, conventions, traps |
| `README.md` | project front page and current status |

## Reading paths

**"Should we build this?"** → `01-discovery/feasibility-study.md` §0, §3, §5 → `05-infrastructure/cost-model.md` §3, §5.

**"Why can't the avatar be photoreal?"** → `03-architecture/avatar-engine.md` §2 → `01-discovery/licensing-matrix.md` §2.

**"How do we start coding?"** → already started: read `../PROJECT_STATUS.md` for the next milestone, then
`06-delivery/roadmap.md` → `03-architecture/system-architecture.md` §3, §8.

**"Will it work in Bengali?"** → `03-architecture/ai-pipeline.md` §4 (the gates) — and note that no
benchmark has been run.

**"Is it secure?"** → `04-security/security-architecture.md` §12. Implemented: teacher token and share tickets, Argon2id password shares, bounded audio, loopback-only AI proxy, CSP/security headers, CodeQL/gitleaks/dependency/SBOM gates. Not implemented: accounts, MFA, per-student identity, an audit log and a public-NAT media tier.
