# Security Architecture

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Design. No control below is implemented or verified. |
| Baseline | OWASP ASVS 4.0.3 Level 2 (target L3 for auth, board authority, and biometric handling) |
| Assets ranked | 1. teacher biometrics & likeness · 2. minors' recordings · 3. classroom control · 4. credentials · 5. board content |

---

## 1. Threat model (what we actually defend against)

| # | Threat | Actor | Impact | Primary controls |
|---|---|---|---|---|
| T1 | Student takes control of the board mid-class | student | embarrassment, trust loss | transport scoping + control token + role check per event (ADR-007) |
| T2 | Recorded teacher audio replayed to issue commands | anyone with a recording | unauthorised board writes | per-session nonce phrase, speaker verification, control token |
| T3 | Avatar created of a person who never consented | malicious teacher | serious legal/ethical harm | liveness at capture, identity check, consent record, manual review for institutions |
| T4 | Teacher's face/voice leached and used elsewhere | ex-student, insider | irreversible harm | encryption at rest, least privilege, no public URLs, deletion proof, watermarking |
| T5 | Recording of minors leaked | attacker/insider | legal catastrophe | private-by-default, signed short-lived URLs, retention limits, access audit |
| T6 | Account takeover (credential stuffing, phishing) | external | full classroom control | Argon2id, MFA, device binding, rate limits, anomaly alerts |
| T7 | Tenant data leakage via IDOR/query bug | authenticated user | cross-school data exposure | RLS + explicit org scoping + IDOR test suite |
| T8 | Malicious upload (SVG/HTML/ZIP bomb) → XSS/RCE/DoS | any user | session theft, outage | type allow-list, re-encode, separate origin, size/time caps |
| T9 | Prompt injection via uploaded material | student | model misbehaviour | material is data not instructions; no tools for the explanation model; output never mutates state |
| T10 | Supply-chain compromise (npm/pip/model weights) | external | full compromise | lockfiles, SBOM, pinned model revisions with checksums, no postinstall scripts, licence+hash gate |
| T11 | Abuse of GPU/TTS for cost exhaustion | free-tier user | financial | quotas per org, concurrency caps, per-minute budgets, alerts |
| T12 | Insider at the platform reads classroom media | employee | privacy breach | break-glass with two-person approval + audit entry; no standing access |
| T13 | Model extraction / API scraping | competitor | IP loss | rate limits, auth, no bulk endpoints, anomaly detection |
| T14 | Denial of service on join/WS endpoints | external | outage during class | per-IP and per-classroom limits, connection caps, autoscale rules, WAF |

**Explicitly out of scope for the MVP:** nation-state adversaries, physical device compromise of a
teacher's laptop (mitigated only by device binding), and side-channel attacks on the model host.

## 2. Authentication

| Control | Value |
|---|---|
| Password hashing | **Argon2id**, memory 64 MiB, iterations 3, parallelism 4, per-user salt, rehash on login when params change |
| Password policy | min 12 chars, no forced composition rules, checked against a breached-password list (k-anonymity API optional; offline list preferred) |
| MFA | TOTP **or** WebAuthn/passkey; **required** for `org_admin`, `platform_admin`, and for teachers who enable avatars |
| Access token | JWT ES256, 15 min, `aud`, `iss`, `sub`, `org_id`, `role`, `sid`; rotating signing key with `kid` |
| Refresh token | opaque 32 bytes, stored as SHA-256 hash, 30 days, single use, rotation with reuse detection (reuse → revoke family + alert) |
| Session binding | refresh cookie bound to device fingerprint hash; mismatch → step-up auth |
| Teacher control | requires device in `app.device` (`trusted_at` set, `revoked_at` null) |
| Logout | revokes session row; access tokens are short-lived by design; `sid` blocklist in Valkey for forced logout |
| Account lockout | 5 failures → exponential backoff; never permanent lockout (DoS vector) |
| Recovery | email link with 30 min single-use token; forces MFA re-enrolment if MFA was active |

## 3. Authorisation

- RBAC (role) + ABAC (session, device, control token, speaker score, mode). Full matrix in
  `docs/02-product/roles-permissions.md`.
- Enforced in **three** places: HTTP middleware, WebSocket message handler, and PostgreSQL RLS.
  Any one alone is treated as insufficient.
- Object-level checks are written as `assert_can(user, action, object)` in one module; no route does
  its own ad-hoc SQL scoping.
- Fail closed: unknown action → deny; missing `org_id` context → deny (never "no rows means allow").
- The **local classroom** (no accounts, ADR-001) uses three concrete boundaries, all fail-closed:
  publishing needs the teacher token; reading the board needs a share **ticket** (an HMAC over share id and
  expiry, delivered as an `HttpOnly; SameSite=Lax` cookie and checked on every stream *and* every heartbeat,
  so a revocation or expiry ends an open stream within one heartbeat); and the share sessions themselves
  are teacher-only (token, or loopback + same origin). A room name is not a credential — a ticket is bound
  to one room, and tickets are named per room so one classroom's ticket cannot open another.

## 4. Transport & session security

| Control | Value |
|---|---|
| TLS | 1.2+ only, HSTS 6 months, modern ciphers, OCSP stapling |
| Headers | CSP (nonce-based, no `unsafe-inline`), `X-Frame-Options: DENY` (except an explicit embed allow-list), `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (mic/cam only for own origin), COOP/COEP as needed for WebGL |
| WebSocket | token in first frame (never query string), origin allow-list, per-message authorisation, 5 s auth timeout, max frame size |
| Media | LiveKit tokens scoped per participant (students `canPublish=false` by default; `publish=1` only for a camera/mic join, no `roomAdmin`), TURN over TLS, room name unguessable + token-bound |
| CORS | explicit origin allow-list, credentials only for the app origin |
| Cookies | `HttpOnly`, `Secure`, `SameSite=Lax`, `__Host-` prefix for refresh; the launcher's share ticket is `HttpOnly; SameSite=Lax; Path=/api` (`Secure` when served over TLS — a LAN classroom on plain HTTP cannot use it, which is documented, not hidden) |

## 5. Data protection

| Data | At rest | In transit | Access |
|---|---|---|---|
| Passwords | Argon2id hash | TLS | verify only |
| Refresh tokens | SHA-256 hash | TLS + HttpOnly cookie | never readable |
| Voice embeddings | AES-256-GCM, per-tenant key (KMS/SOPS-managed), separate from DB backups | mTLS | `ai_service` only, audited |
| Raw voice samples | deleted after scoring (≤ 24 h, off by default) | mTLS | pipeline only |
| Capture photos/videos | AES-256, object storage, no public bucket | TLS | pipeline only, time-boxed |
| Board content, transcripts | AES-256 volume encryption | TLS | org members + RLS |
| Recordings | AES-256, private bucket, signed URLs ≤ 10 min | TLS/WebRTC-SRTP | teacher/org per policy |
| Audit log | append-only, hash-chained | TLS | org_admin/platform |
| Backups | encrypted (age/GPG), separate credentials | TLS | restore role only |

- **Key management**: envelope encryption; data keys wrapped by a master key held in SOPS+age for
  self-hosted, or cloud KMS where available. Keys never in the repo, never in image layers.
- **Secrets in the app**: env-injected at runtime (Docker secrets / systemd `EnvironmentFile` with
  0600), rotated on schedule, absent from logs (redaction filter for `Authorization`, cookies, tokens,
  `audio_ref`).
- **PII in logs**: transcript text is **not** logged at INFO in production (it is educational content);
  it lives in `edu.command_log` with retention. Trace attributes carry IDs, never text.

## 6. Application-layer hardening

| Area | Control |
|---|---|
| Input validation | JSON Schema per endpoint; reject unknown fields on mutating routes; size caps |
| SQL | parameterised queries only; `sqlc`-style generated accessors; no string concatenation |
| XSS | React escaping; no `dangerouslySetInnerHTML` except sanitised KaTeX output; CSP nonce |
| CSRF | SameSite cookies + double-submit token on state-changing cookie-authenticated routes |
| SSRF | no user-supplied URLs fetched server-side; export/diagram generation is local-only |
| File upload | allow-list (`png,jpg,webp,pdf,mp4,webm,mp3,wav`), magic-byte sniff, re-encode images, strip EXIF/GPS, max 200 MB video / 15 MB image, served from a **separate origin** with `Content-Disposition: attachment` for non-images, no SVG rendering inline |
| Rate limiting | per principal + per IP + per session, Valkey sliding window; `429` with `Retry-After` |
| Idempotency | required on mutating board/command routes |
| Error handling | problem+json with stable codes; stack traces never leave the process; `trace_id` for support |
| Dependency policy | lockfiles committed, `npm ci`/`pip-compile`, no postinstall scripts in CI, SBOM per release |
| Container | distroless/static Go binary, non-root UID, read-only rootfs, no shell in prod images, seccomp default |
| Network | `api`/`rt`/`media` exposed via proxy only; `ai` internal-only mTLS; Postgres/Valkey/NATS never public |

## 7. AI-specific security

| Risk | Control |
|---|---|
| Model output used as a command | `ai` returns proposals only; `api` validates against the registry; no generic "execute" RPC |
| Prompt injection from uploaded material | material is never concatenated into an instruction channel; the explanation model gets structured step data only, and has no tools |
| Model supply chain | pinned revisions + SHA-256 of weights in `ai-models/models.lock.yaml`; downloads from a mirrored, checksummed source; no `trust_remote_code=True` |
| Adversarial audio / spoofing | session nonce phrase; speaker verification; score thresholds; confirmation fallback |
| Data exfiltration through TTS/LLM | models run locally with no egress; inference hosts have no outbound internet |
| Model DoS (long input) | token/step caps; request timeouts; queue admission control |
| Prompt/output logging | prompts and outputs retained only for debug mode, redacted, ≤ 7 days |

## 8. Tenancy isolation

Three independent layers, all tested:

1. JWT `org_id` → request context → `SET LOCAL app.org_id`.
2. RLS policies on every tenant table (`docs/03-architecture/database-design.md`).
3. Application-level ownership checks in the single `assert_can` module.

Test suite: 50 IDOR probes per release (change IDs across tenants, expect 403/404 with no data). Zero
tolerance.

## 9. Audit trail

- `audit.audit_log` is append-only and hash-chained: `hash = SHA-256(prev_hash || canonical(row))`.
- A nightly verifier recomputes the chain and alerts on any break.
- Logged: auth events, role changes, device/voiceprint/avatar lifecycle, consent grant/revoke, board
  clear, recording start/stop/download, break-glass access, admin actions, billing changes.
- Export: CSV/JSON for org_admin; full export for a regulator on request.
- Retention: 2 years default (contract may extend); archived to object storage monthly.

## 10. Incident response (summary — full plan is a Phase 7 deliverable, not yet written)

| Stage | Action |
|---|---|
| Detect | Prometheus alerts, GlitchTip errors, audit anomalies (mass delete, break-glass, avatar spam) |
| Triage | severity matrix; P1 = active data exposure or classroom takeover |
| Contain | revoke tokens/keys, disable avatar/org, isolate node, block IP |
| Eradicate | patch, rotate, redeploy from clean image |
| Notify | per legal matrix: supervisory authority within 72 h where GDPR applies; affected orgs promptly; affected teachers with specifics |
| Learn | blameless post-mortem within 5 working days, tracked actions |

## 11. Secure development lifecycle

| Gate | When | Blocks release if |
|---|---|---|
| Secret scanning (gitleaks, full history) | every commit | any hit |
| SAST (gosec, semgrep, bandit) | every PR | high-confidence high severity |
| Dependency scan (govulncheck, pip-audit, npm audit, Trivy) | every PR + nightly | fixable CRITICAL/HIGH |
| Licence check (licensing matrix allow-list) | every PR | new disallowed licence |
| Container scan | every build | fixable CRITICAL |
| DAST (ZAP baseline) | nightly against staging | new high-confidence finding |
| IDOR/authorisation suite | every PR | any failure |
| Penetration test (external) | before public launch, then annually | open critical/high unfixed |

## 12. What is *not* claimed

- No security control in this document has been implemented or verified.
- No penetration test has occurred.
- The platform is **not** safe to expose to the public internet until the Phase 7 gates in §11 pass and
  the launch checklist in `docs/06-delivery/roadmap.md` is completed.
