# Roles & Permission Matrix

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Enforcement | Design target. The current classroom has **no accounts or RBAC**; teacher authority is a teacher token and student authority is a share-room link. Treat this matrix as the target for the account tier, not as a description of shipped checks. |

---

## 1. Roles

| Role | Scope | Description |
|---|---|---|
| `platform_admin` | global | operates the service itself (support, abuse, infrastructure). **Cannot read classroom media** without a recorded break-glass justification. |
| `org_admin` | organisation | manages teachers, students, classrooms, retention, billing for their org. |
| `teacher` | classroom (owner or co-teacher) | owns the class, controls the board and avatar, authorises devices/voiceprint/avatar. |
| `co_teacher` | classroom (granted) | may speak commands on the board; cannot change avatar or consent settings. |
| `student` | classroom (member) | receives media + board; may chat/raise hand; **no board writes, ever**. |
| `guest_observer` | classroom (time-boxed) | read-only view (e.g. inspector, parent night). |
| `service` | internal | machine identity (ai-service, media-webhook). Never a user-facing role. |

## 2. Capability matrix

Legend: ✅ allowed · ❌ denied · 🔶 allowed with condition · — not applicable

| Capability | platform_admin | org_admin | teacher | co_teacher | student | guest |
|---|---|---|---|---|---|---|
| Sign in, manage own profile | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Create organisation | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Invite/provision teachers | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Create classroom | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Delete classroom | 🔶 break-glass | ✅ | 🔶 owner only | ❌ | ❌ | ❌ |
| Start / end session | ❌ | ❌ | ✅ | 🔶 if owner absent | ❌ | ❌ |
| **Write / erase on board** | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Issue **voice commands** | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Switch operating mode | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Control avatar (walk/gesture) | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Enable/disable avatar in class | ❌ | 🔶 org policy | ✅ | ❌ | ❌ | ❌ |
| Upload avatar capture media | ❌ | ❌ | ✅ owner | ❌ | ❌ | ❌ |
| Activate avatar (consent gate) | ❌ | 🔶 approves org policy | ✅ | ❌ | ❌ | ❌ |
| Enrol / delete voiceprint | ❌ | 🔶 delete on request | ✅ | ❌ | ❌ | ❌ |
| Authorise a teacher device | ❌ | 🔶 force-revoke | ✅ | ❌ | ❌ | ❌ |
| Record session | ❌ | 🔶 policy | ✅ | ✅ | ❌ | ❌ |
| View own recordings | ❌ | ✅ org-wide | ✅ own | 🔶 shared | 🔶 if teacher allows live only | ❌ |
| Delete recordings | 🔶 break-glass | ✅ | ✅ own | ❌ | ❌ | ❌ |
| Chat / raise hand | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ |
| Publish audio | ❌ | ❌ | ✅ | ✅ | 🔶 if teacher invites | ❌ |
| Publish camera | ❌ | ❌ | ✅ | ✅ | 🔶 if teacher invites | ❌ |
| Publish screen | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Export board | ❌ | ✅ metadata | ✅ | ✅ | 🔶 if teacher allows | ❌ |
| View audit log | ✅ global | ✅ org | 🔶 own actions | ❌ | ❌ | ❌ |
| Manage subscription | ✅ | ✅ | 🔶 own seat | ❌ | ❌ | ❌ |
| Break-glass access to classroom media | 🔶 requires 2-person approval + audit entry | ❌ | ❌ | ❌ | ❌ | ❌ |

## 3. Authorisation model

Two layers, both required:

**Layer 1 — RBAC (coarse).** `role` on the user record + `membership.role` per classroom.
Checked by middleware on every HTTP route and every WebSocket message type.

**Layer 2 — ABAC (fine).** For board/avatar/consent operations, additional predicates:

```
can_issue_board_command(user, session) :=
      session.status == ACTIVE
  and membership(user, session.classroom).role in {teacher, co_teacher}
  and user.device_id in session.authorised_devices
  and session.control_token == presented_token            # issued at session start, teacher only
  and speaker_verified(session, user) == true             # second factor, see below
  and mode_allows(mode, command)
```

Failure of `speaker_verified` downgrades to `pending_confirmation` rather than an immediate reject,
so a hoarse teacher is not locked out: the teacher taps confirm on their own screen.

### 3.1 Why student audio cannot trigger the board

This is not a classifier problem, it is a **transport** problem, and we solve it at the transport:

1. Each participant publishes to **their own LiveKit track**, tagged with `participant.identity`.
2. The AI service subscribes to exactly **one** track: the `teacher_control` track, published by the
   teacher's device using a token scoped `canPublish=true` with `roomAdmin` false and a
   `metadata.role=teacher` claim.
3. Students receive read-only tokens with `canPublish=false`; a camera/mic join adds `publish=1` but never `roomAdmin` (or publish only to a separate `student_audio`
   room used for questions, which the AI service never subscribes to).
4. Therefore "student speech triggers writing" is not prevented by detection — it is **impossible by
   construction**. A student who somehow publishes into the teacher track still fails
   `speaker_verified` and the control-token check.

Defence in depth: three independent gates (transport scope, control token, voiceprint) must all fail
before a student can write on the board.

## 4. Consent and biometric permissions

| Action | Who may perform | Condition |
|---|---|---|
| Enrol voiceprint | teacher (self) | explicit consent record + purpose text shown + revocation instructions |
| Use voiceprint | system | only for command verification in that teacher's own sessions |
| Delete voiceprint | teacher (self), org_admin (on request), system (retention expiry) | deletion is hard-delete of embedding + audit entry |
| Create avatar | teacher (self) | selfie-video liveness + consent + (institution) org approval |
| Approve avatar for org use | org_admin | optional org policy |
| Revoke avatar | teacher, org_admin, platform_admin (abuse) | immediately stops rendering; assets scheduled for deletion |
| Access raw capture media | **nobody by default** | pipeline service role only, time-boxed, audited |

Hard rule: biometric data is never used for a purpose other than the one recorded in the consent
record. A second purpose requires a second consent. See `docs/04-security/privacy-compliance.md`.

## 5. Session control token

- Issued once, to the teacher's authorised device, at `POST /sessions/{id}/control`.
- Opaque, 32 bytes, stored hashed, TTL = session duration, single active per session (transfer
  requires the current holder or an org_admin force-transfer, both audited).
- Present on every `board.event` and `avatar.command`.
- Rotated on reconnect of a *different* device; same device reuses until expiry.
- This is what makes "one authoritative writer" enforceable rather than aspirational.

## 6. Anti-abuse rules

| Rule | Enforcement |
|---|---|
| A user cannot be both teacher and student of the same classroom with student-only token | role resolution is per (user, classroom), single role |
| Invite links expire | 72 h default, org-configurable, revocable |
| Join-code brute force | rate limit 5/min/IP + 20/min/classroom, lockout, code rotated on 10 failures |
| Recording without notice | session cannot start recording without consent banner acknowledged by teacher; students see persistent indicator |
| Impersonation in display name | server normalises names, duplicate-name detection within a classroom |
