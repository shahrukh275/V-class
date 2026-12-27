# API & Realtime Event Specification

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Specification. No endpoints exist yet. |
| Base URL (prod) | `https://api.v-class.app/v1` |
| Board transport | `wss://rt.v-class.app/v1/session/{session_id}` |
| Style | REST/JSON for control plane, WebSocket for board plane, gRPC for internal (`web`→`api`, `api`↔`ai`) |

---

## 1. Conventions

- **Auth**: `Authorization: Bearer <access_jwt>` (15 min, ES256) + refresh via `POST /auth/refresh`
  with an opaque rotating token in an `HttpOnly; Secure; SameSite=Lax` cookie.
- **Tenancy**: JWT carries `org_id`; the server sets `app.org_id` for RLS. Client-supplied `org_id` is
  ignored — always.
- **Idempotency**: mutating endpoints accept `Idempotency-Key`; board mutations require a client
  `event_id` (UUIDv7) in the body.
- **Errors**: RFC 9457 problem+json.
  ```json
  { "type": "https://v-class.app/errors/forbidden",
    "title": "Not allowed", "status": 403,
    "detail": "Only the session teacher may write to the board",
    "code": "BOARD_WRITE_FORBIDDEN", "trace_id": "01J..." }
  ```
  `detail` is localised per `Accept-Language` (`bn`, `en`); `code` is stable and never localised.
- **Pagination**: cursor (`?cursor=&limit=`), never offset.
- **Versioning**: `/v1` in path; breaking changes → `/v2`. Additive fields are not breaking.
- **Rate limits** (per principal, sliding window in Valkey): auth 10/min/IP, join 5/min/IP,
  board events 120/min/session, uploads 20/h/teacher, TTS 300/min/classroom.
  `429` carries `Retry-After`.

## 2. Endpoint map

### 2.1 Auth & identity

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register` | create account (org-scoped or invite-bound) |
| POST | `/auth/login` | password → MFA challenge or session |
| POST | `/auth/mfa/verify` | TOTP/WebAuthn assertion |
| POST | `/auth/refresh` | rotate refresh token |
| POST | `/auth/logout` | revoke current session |
| GET | `/me` | profile, roles, entitlements |
| GET/POST/DELETE | `/me/devices` | list / authorise / revoke devices |
| POST | `/me/voice-enrollment` | begin enrolment (returns challenge phrases) |
| POST | `/me/voice-enrollment/{id}/samples` | upload sample(s); server verifies quality |
| DELETE | `/me/voice-enrollment/{id}` | revoke + hard delete embedding |
| POST | `/me/consents` | record consent (purpose, text version, evidence) |
| DELETE | `/me/consents/{id}` | revoke consent → cascades to dependent assets |

### 2.2 Classroom & session

| Method | Path | Purpose |
|---|---|---|
| GET/POST | `/classrooms` | list / create |
| GET/PATCH/DELETE | `/classrooms/{id}` | read / update / archive |
| POST | `/classrooms/{id}/join-code/rotate` | rotate join code |
| GET/POST | `/classrooms/{id}/members` | list / invite |
| DELETE | `/classrooms/{id}/members/{user_id}` | remove member |
| POST | `/classrooms/{id}/sessions` | schedule or start a session |
| GET | `/sessions/{id}` | state, mode, participants, registry hash |
| POST | `/sessions/{id}/start` | active + issue media room |
| POST | `/sessions/{id}/pause` \| `/resume` \| `/end` | lifecycle |
| POST | `/sessions/{id}/control` | **issue teacher control token** (teacher device only) |
| POST | `/sessions/{id}/mode` | set dictation/command/demonstration |
| POST | `/sessions/{id}/lang` | set bn/en/mixed |
| GET | `/sessions/{id}/token` | LiveKit join token (scoped: students `canPublish=false`) |
| GET | `/sessions/{id}/board` | current board (snapshot + delta since `?since_seq=`) |
| GET | `/sessions/{id}/commands` | command log (teacher/org only) |
| POST | `/sessions/{id}/recording/{start,stop}` | recording control |

### 2.3 Board

| Method | Path | Purpose |
|---|---|---|
| POST | `/sessions/{id}/board/objects` | create object (server assigns `WB-######`) |
| PATCH | `/sessions/{id}/board/objects/{object_id}` | update (creates compensating event) |
| DELETE | `/sessions/{id}/board/objects/{object_id}` | soft delete |
| POST | `/sessions/{id}/board/erase` | `{ "match": {"text": "ABC"} }` or `{ "object_ids": [...] }` |
| POST | `/sessions/{id}/board/undo` \| `/redo` | history ops |
| POST | `/sessions/{id}/board/export` | PDF/SVG/PNG → signed URL |

All board writes return `{ "seq": 42, "object_id": "WB-000102", "event_id": "…" }` and are also
broadcast on the WebSocket, so a slow HTTP response does not stall the client.

### 2.4 Commands (speech → action)

| Method | Path | Purpose |
|---|---|---|
| POST | `/sessions/{id}/commands` | submit a transcript (used by `ai` and by the manual text box) |
| POST | `/sessions/{id}/commands/{log_id}/confirm` | confirm a `needs_confirmation` command |
| POST | `/sessions/{id}/commands/{log_id}/cancel` | cancel within 300 ms window |

`POST /commands` request:

```json
{
  "transcript": "উভয় পাশে ২ দিয়ে গুণ করো",
  "lang": "bn",
  "mode": "command",
  "asr_confidence": 0.94,
  "speaker_score": 0.97,
  "audio_ref": "sess/abc/utt/0192",
  "event_id": "0192f0c1-7c3a-7c9e-9a1e-2f6c7d1b0001"
}
```

Response:

```json
{
  "log_id": 8412,
  "status": "executed",
  "command_id": "MATH.EQUATION.MULTIPLY_BOTH_SIDES",
  "params": {"factor": "2"},
  "result": {"object_id": "WB-000104", "seq": 57, "latex": "2x^{2}+10x+12=0"},
  "latency_ms": 412
}
```

### 2.5 Avatar

| Method | Path | Purpose |
|---|---|---|
| POST | `/avatars` | create draft (requires active `avatar_likeness` consent) |
| POST | `/avatars/{id}/assets` | upload capture media (type-checked, re-encoded) |
| POST | `/avatars/{id}/build` | enqueue rig/look build job |
| GET | `/avatars/{id}` | status, preview URL, tier |
| POST | `/avatars/{id}/activate` | server re-checks consent + org policy |
| POST | `/avatars/{id}/revoke` | stop rendering + schedule asset deletion |
| DELETE | `/avatars/{id}` | hard delete (image + assets + audit entry) |

### 2.6 Admin, billing, ops

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/users` `/admin/sessions` `/admin/audit` | admin listings (org-scoped, RLS) |
| GET | `/admin/usage` | minutes, storage, GPU minutes, egress |
| POST | `/admin/abuse-reports` | report content/impersonation |
| GET/POST | `/billing/subscription` | plan, seats, provider session |
| POST | `/billing/webhook/{provider}` | signed provider callback (no auth header; signature only) |
| GET | `/health/live` `/health/ready` | probes (no auth, no PII) |

## 3. Realtime protocol (board plane)

### 3.1 Connect & authorise

```
wss://rt.v-class.app/v1/session/{session_id}
```

1. Client opens the socket **without** a token in the URL (URLs land in logs and proxies).
2. First frame must be `auth` within 5 s, else close `4401`.
3. Origin must match an allow-listed origin; tokens are verified server-side (signature, `exp`,
   `org_id`, `session_id` claim, role).

```json
{ "t": "auth", "token": "<access_jwt>", "last_seq": 41, "client": "web/0.1.0" }
```

If `last_seq < server seq`, the server replies with a `resync` frame containing the missing event
range (or a snapshot if the range exceeds 500 events). Then normal flow resumes. **The server never
depends on the client having seen anything.**

### 3.2 Server → client frames

| `t` | Payload | Notes |
|---|---|---|
| `hello` | `{session_id, mode, lang, seq, server_time}` | after auth |
| `event` | `{seq, event_id, type, object_id, payload, actor_role, at}` | ordered by `seq`; a gap means "resync" |
| `resync` | `{from_seq, events[], snapshot?}` | recovery |
| `presence` | `{participants:[{id,name,role,mic,cam,hand}], count}` | coalesced, ≤ 1 Hz |
| `mode` | `{mode, lang}` | mode/language changes |
| `avatar` | `{intent, clip_ref, start_at, duration_ms}` | prepared animation |
| `notice` | `{code, severity, params}` | e.g. `ASR_DEGRADED`, `AVATAR_OFF` |
| `pong` | `{echo}` | latency probe |
| `error` | `{code, retryable}` | |

### 3.3 Client → server frames

| `t` | Payload | Who may send |
|---|---|---|
| `auth` | token, last_seq, client | any participant |
| `ping` | `{at}` | any |
| `board.mutate` | `{event_id, type, object_id?, payload}` | teacher/co_teacher **with control token** |
| `board.undo` / `board.redo` | `{event_id}` | teacher/co_teacher |
| `avatar.command` | `{intent, params}` | teacher **with control token** |
| `cmd.confirm` / `cmd.cancel` | `{log_id}` | teacher |
| `chat.send` | `{text}` | any (rate-limited, sanitised) |
| `hand.raise` | `{raised}` | students |

Every `board.mutate` is re-checked server-side: session active, membership role, control token,
`event_id` unique, payload schema. The client is never trusted, even though it is "the teacher's
browser" — it is just a browser.

### 3.4 Ordering, gaps, and reconnect

- `seq` is assigned by PostgreSQL (§`edu.append_board_event`), so it is monotonic and gapless.
- A client that detects `seq` ≠ `last_seq + 1` sends `resync` request; the server sends the exact range.
- On reconnect the client sends `last_seq`; the server decides between delta (< 500 events) and snapshot.
- Duplicate delivery is harmless: the client applies events keyed by `event_id`.

### 3.5 Backpressure

- Per-connection send queue capped (e.g. 256 frames / 1 MB); on overflow the server drops to
  "snapshot mode": sends `notice {code: SLOW_CLIENT}` then a fresh snapshot, discarding buffered events.
- Presence frames are coalesced — never one per join event.
- Media is never multiplexed onto this socket. Big payloads (board export, snapshot > 256 KB) go
  through HTTP with a signed URL.

## 4. Internal gRPC (api ↔ ai)

```proto
service TeachingAI {
  rpc Transcribe (stream AudioChunk) returns (stream TranscriptEvent);
  rpc VerifySpeaker (VerifyRequest) returns (VerifyReply);
  rpc ResolveCommand (ResolveRequest) returns (ResolveReply);   // intent only, never execution
  rpc ExecuteMath (MathRequest) returns (MathReply);            // SymPy, sandboxed
  rpc Synthesize (SpeechRequest) returns (stream AudioChunk);   // TTS
  rpc PlanAnimation (AnimationRequest) returns (AnimationReply);
  rpc Health (Empty) returns (HealthReply);
}
```

- mTLS, service-account tokens, no public ingress.
- Deadlines on every call (`ResolveCommand` 400 ms, `ExecuteMath` 3 s, `Synthesize` 10 s/segment).
- `ResolveCommand` returns a **proposal**: `{command_id, params, confidence, alternatives[]}`. `api`
  validates against the registry and applies. There is no RPC that lets `ai` write to the board.

## 5. Webhook & callback security

| Callback | Verification |
|---|---|
| Billing provider | HMAC signature header, timestamp tolerance 5 min, replay cache |
| LiveKit (room/egress events) | signed JWT with project API key, `iss`/`aud` check, IP allow-list |
| Abuse/takedown | authenticated admin only, never public |

## 6. Compatibility & deprecation

- Additive fields allowed in `/v1`; clients must ignore unknown fields.
- Removal requires `Deprecation` + `Sunset` headers and 90 days' notice.
- Registry command IDs are immutable; a removed command stays resolvable for 2 released versions.
- WebSocket frames are versioned by the `auth` frame's `client` field; unknown frame types are
  ignored, not fatal (forward compatibility).
