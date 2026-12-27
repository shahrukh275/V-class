# Deployment Topology & Server Sizing

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Planned topology. Nothing deployed. |
| Companion | `docs/05-infrastructure/cost-model.md` (money), `docs/03-architecture/system-architecture.md` (units) |

---

## 1. Staged topology

### Phase A — Local development

```
docker compose up
  web :3000   api :8080   rt :8081   ai :8000   livekit :7880/7881/7882-udp
  postgres :5432   valkey :6379   seaweedfs :9000   nats :4222   prometheus :9090   grafana :3001
```
One command, no cloud accounts, no model downloads required beyond a chosen profile
(`--profile cpu-min` uses tiny models; `--profile gpu` expects an NVIDIA runtime).

### Phase B — First production (S1/S2)

```
                    Internet
                       │
                 ┌─────▼─────┐
                 │  Caddy    │  TLS, HSTS, CSP, WAF-lite, rate limit at edge
                 └──┬─────┬──┘
          :443 web  │     │  wss / webrtc signalling
        ┌───────────▼─┐ ┌─▼──────────┐
        │ app node    │ │ media node │
        │ web + api   │ │ LiveKit    │
        │ rt + ai     │ │ TURN       │
        │ postgres    │ └────────────┘
        │ valkey      │   UDP 7882 / TCP 7881
        │ seaweedfs   │
        │ prometheus  │
        └─────────────┘
```
Two VPS is the honest minimum: **one app node, one media node**. Media must be separate because UDP
media traffic and its bandwidth profile differ from HTTP, and a busy class must not starve logins.

### Phase C — Global (S3+)

```
             GeoDNS (latency routing) + CDN for static assets
                    │                  │                  │
        ┌───────────▼──────┐  ┌────────▼─────────┐  ┌─────▼────────────┐
        │ Region AP-SOUTH  │  │ Region EU        │  │ Region US        │
        │  web (CDN origin)│  │  web             │  │  web             │
        │  api × N         │  │  api × N         │  │  api × N         │
        │  rt × N          │  │  rt × N          │  │  rt × N          │
        │  media × N       │  │  media × N       │  │  media × N       │
        │  postgres primary│  │  postgres primary│  │  postgres primary│
        │  valkey, nats    │  │  ...             │  │  ...             │
        │  object storage  │  │  ...             │  │  ...             │
        └──────────────────┘  └──────────────────┘  └──────────────────┘
                 │                    │                    │
                 └────── global read-only aggregation / billing ──────┘
```

Rules:

- **Data does not leave its region** except anonymised usage aggregates and billing.
- A session lives in one region (ADR-009). A student joining from another continent streams from the
  nearest SFU only if SFU-to-SFU forwarding is implemented; otherwise they join the session's region —
  and the product **says so** rather than silently degrading.
- Each region is a full stack; there is no shared database across regions.

## 2. Sizing table (per unit)

| Unit | S1 | S3 | S5 | Bottleneck |
|---|---|---|---|---|
| `web` | 1 shared vCPU/512 MB | 2× (2 vCPU/2 GB) | 20× | static, CDN-able |
| `api` | 2 vCPU/4 GB | 2× (4 vCPU/8 GB) | 40× | DB connections |
| `rt` | same host as api | 2× (2 vCPU/4 GB) | 30× | sockets + fan-out CPU |
| `media` | 2 vCPU/4 GB | 4× (8 vCPU/16 GB) | 120× | **egress + UDP** |
| `ai` | CPU-min or 1 GPU | 5× GPU | 313× GPU | **GPU throughput** |
| `postgres` | 2 vCPU/4 GB/80 GB | 4 vCPU/16 GB + replica | 16 vCPU/64 GB + 2 replicas | writes/connections |
| `valkey` | 512 MB | 2 GB | 8 GB | ops/s |
| object storage | 100 GB | 4 TB | 100 TB | retention policy |

Sizing rules of thumb (to be replaced by measurement):

- **`rt`**: ~5 000 idle sockets or ~800 active board sessions per 2 vCPU pod. Alert at 60 %.
- **`media`**: egress-bound, not CPU-bound. One 8 vCPU node with a 1 Gbps NIC carries ~600 students at
  1.2 Mbps. **Check the provider's port speed and transfer allowance before ordering.**
- **`api`**: pool ≤ 20 DB connections per pod; use PgBouncer beyond 5 pods.
- **`ai`**: one GPU per 8 concurrent classrooms (assumption A4) — benchmark before scaling.

## 3. Network requirements

| Need | Detail |
|---|---|
| Inbound | 443/TCP (web, api, ws), 7880/TCP (LiveKit signalling), 7881/TCP (TURN/TLS), 7882/UDP (media) |
| Outbound | 443 to package mirrors at build time only; **inference hosts have no outbound internet** |
| DNS | A/AAAA + short TTL for failover; separate hostnames for `api`, `rt`, `media`, `assets` |
| Firewall | default deny; Postgres/Valkey/NATS/SeaweedFS only on the private network |
| MTU | 1500 public, 9000 private where supported |
| NTP | required (lease timing, token `exp`) |

## 4. Release process

```
PR → CI (lint, unit, race, schema, licence, SBOM, container scan)
   → build immutable image tagged with git SHA
   → deploy to staging → migrations (forward-only, expand/contract) → smoke + E2E
   → deploy to production: canary 10 % → 100 %, with automatic rollback on SLO breach
```

| Rule | Reason |
|---|---|
| Migrations are expand/contract | never break the running version during a rolling deploy |
| No destructive migration in the same release as code that stops using the column | avoids a rollback accident |
| Deploy window outside class hours per region | a class in progress must never see a restart |
| Sessions are drained, not killed | the pod stops accepting joins, finishes the class, then exits |
| Feature flags for avatar tiers and TTS | allows instant disable without a deploy |

## 5. Health, SLOs, and failover

| Signal | Source | SLO |
|---|---|---|
| API availability | probe every 15 s | 99.5 % (MVP) |
| `rt` connect success | server metric | ≥ 99.9 % |
| Board sync p95 | trace span | ≤ 300 ms |
| Speech→board p95 | trace span | ≤ 2.0 s |
| Media join success | LiveKit webhook | ≥ 99 % |
| Error budget policy | burn-rate alerts | deploy freeze when exhausted |

Failover behaviour: `api` behind the proxy (health-checked), Postgres primary → replica promotion
(manual or Patroni-style at S3+), media node loss → clients re-join another node, region loss →
GeoDNS failover to the next region for **new** sessions (live sessions in the dead region are lost and
say so).

## 6. Environments

| Env | Purpose | Data | Access |
|---|---|---|---|
| local | development | synthetic | developer |
| ci | tests | ephemeral containers | automated |
| staging | pre-release, E2E, load | synthetic + consented test audio | team |
| pilot | first real teachers | real, with consent | team + pilot org |
| production | customers | real | on-call only |

No production data is ever copied into staging. Test audio corpora are separately licensed and stored.

## 7. Rollback and disaster posture

| Scenario | RTO | RPO | Mechanism |
|---|---|---|---|
| Bad release | < 5 min | 0 | previous image + expand-only migration |
| App node loss | < 10 min | 0 | recreate from IaC + restore volume |
| DB corruption | < 1 h | ≤ 5 min | PITR from WAL archive |
| Region loss | < 1 h for new sessions | ≤ 5 min per lost session | GeoDNS + regional stacks |
| Ransomware on the provider account | < 24 h | ≤ 24 h | off-provider encrypted backups, separate credentials |

Details and drill procedure: `docs/05-infrastructure/backup-and-dr.md`.
