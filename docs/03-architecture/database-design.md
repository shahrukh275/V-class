# Database Design

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Engine | PostgreSQL 17 (+ pgvector, pgcrypto, citext, pg_trgm) |
| Migration | `infrastructure/database/schema/0001_init.sql` — **the executable source of truth** |
| Status | Schema authored and applied to a local `pgvector/pgvector:pg17` container; idempotency and the single-writer lease were tested there. The shipped classroom uses SQLite; this schema is the server/cloud target, not the current runtime. |

---

## 1. Design rules

1. **One system of record.** PostgreSQL holds everything that must survive a restart.
2. **UUIDv7 primary keys** for entity tables (time-sortable, no sequence contention, safe to expose).
3. **Tenant column first.** Every tenant-owned table carries `org_id`; RLS policies use
   `current_setting('app.org_id', true)`.
4. **Append-only where truth matters.** `edu.board_event` and `audit.audit_log` cannot be updated or
   deleted by the application role.
5. **JSONB for shape-shifting payloads** (board object content, command params, audit meta) but **not**
   for anything queried in a hot path (those get real columns).
6. **No business logic in triggers**, except `updated_at` maintenance and the append-only guard.
7. **Soft delete only where the law or UX needs it** (`deleted_at`); biometrics are **hard-deleted** on
   revocation after the retention window.
8. **Money in integer minor units**, never floats.
9. **Timestamps are `timestamptz`**, always UTC in storage.

## 2. Schema map

```
app.*    identity, tenancy, classroom, avatar/consent, billing
edu.*    teaching content: lessons, sessions, boards, events, commands
audit.*  hash-chained audit trail
```

### 2.1 `app` — identity and tenancy

| Table | Purpose | Notes |
|---|---|---|
| `app.organization` | tenant root | `slug` unique, `region` pins data residency |
| `app.app_user` | every human | `org_id` nullable **only** for platform_admin; `email` citext unique per org |
| `app.auth_session` | refresh-token sessions | stores **hash** of refresh token, never the token |
| `app.device` | authorised teacher devices | fingerprint hash; revocable |
| `app.classroom` | the room | `join_code` unique, rotatable; `settings` jsonb |
| `app.classroom_member` | membership + role | PK `(classroom_id, user_id)` |
| `app.consent_record` | biometric/avatar consent | purpose + scope + evidence; revocable |
| `app.voice_enrollment` | voiceprint metadata | stores **reference** to encrypted embedding + model id + quality; never raw audio |
| `app.avatar` | virtual teacher instance | tier, status, `consent_id` **NOT NULL**, rig/look refs |
| `app.avatar_asset` | capture media and rig assets | object key + sha256; content removal = row + object delete |
| `app.plan`, `app.subscription` | entitlement + billing | provider-agnostic refs |

### 2.2 `edu` — teaching

| Table | Purpose | Notes |
|---|---|---|
| `edu.lesson` | reusable lesson metadata | |
| `edu.material` | uploaded teaching files | object key, kind, scan status |
| `edu.session` | one live class | `status`, `mode`, `lang`, `controller_owner`, lease, `control_token_hash`, `registry_hash` |
| `edu.session_participant` | who was in the room | join/leave times, role at the time |
| `edu.board` | board container (1 per session, extensible) | |
| `edu.board_object` | **the board content** | `object_id` (`WB-######`), `type`, `content` jsonb, `version` |
| `edu.board_event` | append-only ordered log | `UNIQUE(session_id, seq)`, `UNIQUE(session_id, event_id)` for idempotency |
| `edu.board_snapshot` | periodic state capture | `state` jsonb at `seq`; bounds replay length |
| `edu.command_log` | every speech→command attempt | transcript, `command_id`, params, status, latency |

### 2.3 `audit`

| Table | Purpose |
|---|---|
| `audit.audit_log` | append-only, hash-chained (`prev_hash` + `hash`), exports for compliance |

## 3. Key relationships

```
organization 1─* app_user
organization 1─* classroom ──1  app_user (owner)
classroom    *─* app_user        via classroom_member
app_user     1─1 voice_enrollment
app_user     1─* avatar ──1 consent_record
app_user     1─* avatar_asset
classroom    1─* session
session      1─1 board
board        1─* board_object
session      1─* board_event   (append-only)
session      1─* board_snapshot
session      1─* command_log
classroom    1─* lesson / material
organization 1─1 subscription
```

## 4. Hot-path indexes

| Index | Why |
|---|---|
| `board_event (session_id, seq)` | replay + gap detection |
| `board_event (session_id, event_id)` **unique** | idempotent client retries |
| `board_object (board_id) WHERE deleted_at IS NULL` | render + selective erase matching |
| `board_object` GIN on `content jsonb_path_ops` | find object by spoken label ("ABC") |
| `board_object` trigram index on extracted text label | fuzzy "ABC" / "এ বি সি" matching |
| `session (classroom_id, started_at DESC)` | history lists |
| `session (status) WHERE status IN ('active','paused')` | live lookups |
| `command_log (session_id, created_at)` | teacher review of what was heard |
| `app_user (org_id, lower(email))` | login |
| `app.classroom (join_code) WHERE archived_at IS NULL` | join path |
| `audit_log (org_id, at DESC)` | admin view |

## 5. Tenancy and RLS

```sql
-- set per request inside the transaction, from the authenticated principal
SELECT set_config('app.org_id', $1, true);
SELECT set_config('app.user_id', $2, true);
```

- RLS enabled on `app.classroom`, `app.classroom_member`, `app.app_user`, `edu.*`, `audit.audit_log`.
- Policy shape: `USING (org_id = current_setting('app.org_id', true)::uuid)`.
- `platform_admin` uses a separate role `app_platform` with `BYPASSRLS` **disabled**; break-glass goes
  through an audited function with a two-person approval row, not a wildcard.
- The AI service connects with role `ai_service`: reads session/board, writes `command_log` and proposed
  events via a stored function. It cannot `SELECT` other tenants.

## 6. Append-only enforcement

```sql
REVOKE UPDATE, DELETE ON edu.board_event FROM app_rw;
REVOKE UPDATE, DELETE ON audit.audit_log   FROM app_rw;
-- no DELETE policy for either table; retention is handled by a privileged janitor role
-- through a partitioned drop, not row deletes.
```

Board corrections are **new events** (compensating events), never edits of history. That is what makes
undo/redo and dispute resolution possible.

## 7. Retention, partitioning, growth

| Data | Retention default | Mechanism |
|---|---|---|
| `board_event` | life of session + 90 days | monthly partitions (added in migration 0007; unpartitioned in 0001) |
| `board_snapshot` | same as events; keep last 3 per session | drop older snapshots |
| `command_log` | 90 days (org-configurable) | monthly partitions (0007) |
| `audit_log` | 2 years (or per contract) | partition by month, archive to object storage |
| `voice_enrollment` embedding | until revoke or 12 months idle | hard delete + audit |
| `avatar_asset` raw media | until avatar activation, then 30 days | object delete |
| recordings | 30 days default | object lifecycle policy |
| `material` | life of classroom | |

Growth estimates at 1 000 teaching-hours/month (assumption, to be replaced by measurement):
`board_event` ≈ 60–150 events/min ⇒ ~0.5–1.2 M rows/month; with monthly partitions and a 90-day
window the table stays in the low millions — well inside a single node.

## 8. Backup and recovery

- WAL archiving (pgBackRest) to object storage, continuous; `archive_timeout` 60 s.
- Nightly base backup + weekly full verification restore on a scratch machine.
- **RPO ≤ 5 min, RTO ≤ 1 h** for the application database (S1). Documented drill in
  `docs/05-infrastructure/backup-and-dr.md`.
- Restores are tested on a **different machine** and compared by row counts + `board_event` checksum.

## 9. Verification status

**Applied and smoke-tested on 2026-12-26** against `pgvector/pgvector:pg17` in Docker:

```
docker run -d --name vc-pg -e POSTGRES_PASSWORD=pg -e POSTGRES_DB=vclass -p 55432:5432 pgvector/pgvector:pg17
psql -U postgres -d vclass -v ON_ERROR_STOP=1 -f infrastructure/database/schema/0001_init.sql   -- COMMIT, no errors
```

Observed behaviour (recorded, reproducible):

| Test | Result |
|---|---|
| Schema applies to an empty database | commit succeeds, all tables/policies/functions created |
| `edu.append_board_event` with a new `event_id` | `seq = 1` |
| Same `event_id` replayed | returns `1`, **no second row** (idempotency holds) |
| Next distinct event | `seq = 2` |
| `pod-b` appends while `pod-a` holds a fresh lease | rejected with `insufficient_privilege` ✅ |
| `pod-a` appends after that | `seq = 4` (no row was consumed by the rejected attempt) |

**Lease semantics clarified by the test:** the first run of the lease test *appeared* to allow a
second writer. It did not — the 15 s lease had expired because the writer had not renewed it. That is
correct behaviour, and it sets a hard requirement for `api`: **renew the lease every 5 s while a
session is active**, and treat a lost lease as "stop writing immediately, re-acquire before the next
commit". A writer that does not renew *must* lose the session.

Not yet verified: RLS behaviour under a non-owner login role, restore-from-backup timing, and
partition-based retention (added in a later migration; see §7).
