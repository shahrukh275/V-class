# Backup & Disaster Recovery

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Plan. **No backup exists and no restore has been drilled.** |
| Hard rule | An untested backup is not a backup. The drill is a release gate (risk R-O3, score 20). |

---

## 1. Targets

| Data | RPO | RTO | Why |
|---|---|---|---|
| PostgreSQL (all tenant + board data) | ≤ 5 min | ≤ 1 h | live classes must resume the same day |
| Object storage (media, avatars, recordings, exports) | ≤ 15 min (or 24 h for cold) | ≤ 4 h | recordings can lag, avatars cannot be lost |
| Valkey (cache/leases) | n/a | ≤ 5 min | rebuilt from scratch by design |
| Secrets/config | 0 | ≤ 30 min | versioned + encrypted off-site |
| Audit log | ≤ 5 min | ≤ 1 h | legal retention |

## 2. What is backed up, how, where

| Item | Method | Frequency | Retention | Location |
|---|---|---|---|---|
| PostgreSQL | `pgBackRest` full + differential + continuous WAL archive | full weekly, diff daily, WAL continuous | 30 days PITR, 1 monthly full for 12 months | off-provider bucket (different account) |
| Object storage | versioning + cross-bucket replication | continuous | 30 days versions | second region/provider |
| Recordings | lifecycle policy → archive tier | daily | per org policy (default 30 d) | second region |
| Config / IaC / secrets | git + SOPS+age, encrypted vault export | on change | full history | off-provider, separate master key |
| Model weights | re-downloadable by pinned revision + SHA-256 | on change | n/a | mirror with checksums |
| Audit log | part of Postgres + monthly export | monthly | 2 years | off-provider bucket |

Encryption: backups are encrypted with `age`/GPG using a key **not stored with the backup**; the key
lives in a separate password manager/HSM with 2-of-3 recovery (two people required).

## 3. Restore procedures (written so a non-author can run them)

### 3.1 PostgreSQL PITR

```
# 1. provision a scratch machine (never restore over production)
# 2. install matching postgres version + pgBackRest
pgbackrest --stanza=vclass --delta restore
pgbackrest --stanza=vclass --type=time --target="2026-12-26 10:00:00+00" restore
# 3. start, then verify (see §4)
```

### 3.2 Object storage

```
# restore the specific prefix, not the whole bucket
rclone copy remote:vclass-versions/{org}/{key} ./restore/ --checksum
# verify sha256 against app.avatar_asset.sha256 before re-inserting references
```

### 3.3 Full-region rebuild

1. Apply IaC to a new provider/region.
2. Restore Postgres (PITR), then object storage, then secrets.
3. Point DNS at the new stack; bump TTL **before** the outage window in planned events.
4. Verify with §4, then announce.

## 4. Verification (what "restored" means)

Every drill must produce a report at `docs/06-delivery/test-reports/dr-YYYY-MM-DD.md` (the
directory is created at the first drill) containing:

| Check | Method | Pass |
|---|---|---|
| Row counts | compare per-table counts vs backup manifest | exact |
| Board integrity | recompute `SHA-256` of ordered `board_event` payloads for 20 sample sessions | equal to pre-restore hash |
| Object integrity | 100 random object `sha256` comparisons | 100 % match |
| App function | run the E2E-01 acceptance scenario against the restored stack | passes |
| Auth | log in with a pre-existing account, MFA, refresh rotation | passes |
| Audit chain | hash-chain verifier returns OK | OK |
| Measured times | record RTO/RPO actually achieved | within §1 |

**The drill is not done until the report is committed.**

## 5. Drill schedule

| Drill | Frequency | Who |
|---|---|---|
| Restore latest Postgres backup to scratch | monthly | on-call (rotating) |
| PITR to a specific timestamp | quarterly | on-call |
| Object storage restore of 100 objects | monthly | on-call |
| Full region rebuild (game day) | twice a year | team |
| Key-recovery exercise (2-of-3) | yearly | two senior people |
| Ransomware scenario (restore from off-provider only) | yearly | team |

## 6. Failure scenarios and expected behaviour

| Scenario | Expected |
|---|---|
| Primary DB dies | replica promoted; app reconnects; in-flight board writes for that session fail fast and the teacher sees "reconnecting" — no partial writes |
| Whole app node dies | sessions on it end; students see "class ended unexpectedly"; teacher can restart the session and the board restores from snapshot |
| Object storage unavailable | imports/exports/avatar playback fail with clear errors; live board + audio continue (they don't need object storage) |
| Accidental mass delete by an admin | soft delete where applicable; otherwise PITR to `now() - x` |
| Ransomware on the primary provider account | restore from off-provider backups with the separate key |

## 7. Known gaps (honest list)

1. No backup exists yet — this is a plan.
2. Cross-region replication design is untested; it may be simpler to run one region with good backups
   until S3.
3. Object storage versioning doubles storage cost; the retention window is a business decision.
4. Media recordings may be too large for the chosen archive tier at S4+; compression/transcode policy
   needed before then.
