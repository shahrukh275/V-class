# Offline / Local-Network Classroom

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Design. Not built. |
| Target | schools and tutoring centres with intermittent or no internet |

---

## 1. What "offline" actually means here

After a one-time install (which needs internet, or a USB bundle), the classroom runs on a **local
network with no internet access at all**:

- teacher signs in against the **local** identity database,
- class starts and runs,
- speech recognition and maths run locally,
- board syncs to students on the same Wi-Fi,
- TTS speaks if a local GPU exists,
- everything is stored locally,
- when the internet returns, permitted data syncs out.

It is the same code as the cloud deployment, in `OFFLINE_MODE=true`, not a fork. A fork would rot.

## 2. Hardware

| Tier | Spec | Enables |
|---|---|---|
| **Box-C (CPU)** | 8 vCPU / 16 GB RAM / 256 GB SSD / Wi-Fi AP | board, avatar (Tier B in browser), command mode with lexicon matching, tiny ASR, no live TTS |
| **Box-G (GPU)** | + 16–24 GB GPU | live Bengali ASR + IndicF5 TTS |
| **Box-G+** | + 48 GB GPU, 1 TB NVMe | + explanation LLM, pre-rendered demos, longer retention |
| Client | any device with a modern browser on the same LAN | students join by QR code / local join code |

Box-C is a working classroom. Box-G is a *good* classroom. Say so in the sales material.

## 3. Deployment

```
# one-time, with internet (or from a USB bundle)
./box-install.sh --profile cpu          # or --profile gpu
# afterwards
docker compose -f infrastructure/docker/compose.offline.yml up -d
```

| Component | Offline configuration |
|---|---|
| `web`/`api`/`rt` | same images; `OFFLINE_MODE=true` |
| PostgreSQL | local volume, WAL archiving **disabled** (replaced by local backups) |
| Valkey | local |
| Object storage | SeaweedFS on local disk |
| `ai` | models from the local model cache; no outbound calls |
| NATS | optional in single-box mode (in-process bus fallback) |
| TLS | self-signed CA installed on the box and offered to clients, or `http://box.local` with a documented warning |
| DNS | mDNS/`box.local` + QR code containing the LAN IP |
| Updates | versioned bundle, signed; applied from USB or from the cloud when online |

## 4. Identity and accounts offline

| Need | Solution |
|---|---|
| Teacher login | local accounts, Argon2id, created at install or by USB-provisioned export |
| Student join | local join code / QR; display names only (no student accounts needed) |
| MFA | TOTP works offline (time-based); WebAuthn works if the authenticator is local |
| Device binding | works offline (local device table) |
| Password reset | local admin (box owner) or a signed recovery bundle |

Clock matters: TOTP and token expiry need accurate time. Box has an RTC; the install doc requires the
clock to be set, and the UI **warns** if the drift exceeds 5 minutes.

## 5. Sync-on-reconnect

Outbox pattern, no direct database replication:

```
local writes ──► outbox table (per-tenant, append-only)
                      │
         (internet returns, or scheduled)
                      ▼
              cloud sync client ── idempotent upload (event_id) ──► cloud api
```

| Data | Syncs? | Conflict rule |
|---|---|---|
| Session + board events | yes | cloud is canonical for a session ID; a session created offline keeps its local ID and is uploaded as a whole (never merged event-by-event with a different writer) |
| Recordings | optional (large) | uploaded if policy allows |
| Avatar assets | no (stays local) | |
| Command log | yes (metadata only) | append |
| Consents | yes | append; a revocation **always** wins |
| Usage metrics | yes | aggregated |
| Deletions | yes | tombstone wins over create |

Rule: **one writer per session** still holds. An offline session is owned by the box; the cloud cannot
write to it until the upload completes. This avoids inventing CRDTs for a rare case.

## 6. Limitations to state in the product (not in a footnote)

1. Without internet: no cloud backup, no remote support, no cross-site class, no billing changes.
2. Inviting a remote student is impossible.
3. Model updates arrive only with a bundle.
4. If the box disk dies before a sync, that data is gone — the UI must tell the owner to export/back up.
5. Tier C/D photoreal streaming is not supported offline (it needs the cloud GPU pool).
6. Updates require a maintenance window; never mid-class.

## 7. Licensing notes for a shipped appliance

| Component | Concern | Position |
|---|---|---|
| SeaweedFS (Apache-2.0) | redistribution | fine with attribution/NOTICE |
| Grafana/Loki (AGPL) | network use inside a sold appliance | keep them **out** of the offline bundle; use plain Prometheus + a simple dashboard, or make them optional and unused for customer function |
| Models (MIT/Apache) | redistribution | include licence texts + NOTICE |
| Fonts (OFL) | redistribution | include OFL |
| LiveKit (Apache-2.0) | redistribution | fine |
| Any NC-licensed model | prohibited | none included |

The offline bundle is a **distribution**, so the licence question is stricter than for a hosted service.
This is why the AGPL components are excluded from the shipped box.

## 8. Acceptance criteria (offline)

| ID | Criterion |
|---|---|
| AC-OFF-1 | Install from a USB bundle on a clean machine in ≤ 60 min following the doc only |
| AC-OFF-2 | Full class with no internet: login, start, dictation, command, erase, students sync |
| AC-OFF-3 | Kill the network mid-class: nothing breaks (there was no network) |
| AC-OFF-4 | Reconnect after class: session, board, command log appear in the cloud once, exactly once |
| AC-OFF-5 | Revoke consent on the cloud while box is offline; after sync, the avatar stops |
| AC-OFF-6 | Power loss during a class: on restart, board restores to last committed event |
| AC-OFF-7 | Clock drift > 5 min produces a visible warning, not a silent auth failure |
