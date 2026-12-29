# MVP Acceptance Criteria

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Written now so the MVP cannot be redefined later to fit whatever got built. |
| Rule | A criterion is met only with **evidence attached** (test ID, recording, log excerpt, or metric). Verbal assurance is not evidence. |

The MVP is the end-to-end loop in `docs/02-product/prd.md` §5, not a collection of screens.

---

## 1. Acceptance scenario (E2E-01)

Executed on real hardware, real Bengali and English speech, with the teacher audio captured through a
normal headset — not a studio microphone, not a scripted text input.

| # | Speaker / actor | Action | Expected observable result | Evidence |
|---|---|---|---|---|
| 1 | teacher | signs in with MFA on an authorised device | session established; device recorded in `app.device` | auth log, screenshot |
| 2 | teacher | creates a classroom | classroom row + join code | API trace |
| 3 | teacher | uploads 20 photos + 3 short videos | upload jobs complete; media stored encrypted; consent record created before pipeline runs | storage listing, consent row, audit entry |
| 4 | system | builds a basic avatar | preview renders; teacher approves; avatar marked `active`; "AI-generated instructor" badge visible | preview recording |
| 5 | teacher | enrols voice | ≥ 3 accepted utterances; embedding stored encrypted; quality score shown | enrolment log (score only, never raw audio) |
| 6 | teacher | starts the live classroom | session `ACTIVE`; media room created; control token issued to teacher device only | session row, LiveKit grant log |
| 7 | student | joins by code | student sees avatar + board; server token has `canPublish=false`; student cannot obtain control token (403) | negative test trace |
| 8 | teacher says | 「আমি লিখতেছি」 | avatar walks to the board and picks up the marker | screen recording with timestamps |
| 9 | system | — | board enters DICTATION; indicator shows "লিখছি" | screenshot |
| 10 | teacher dictates | a quadratic equation in Bengali | text appears on the board **verbatim**; hand animation follows stroke order; no solving occurs | recording; board object JSON |
| 11 | teacher says | 「উভয় পাশে ২ দিয়ে গুণ করো」 | recognised as `MATH.EQUATION.MULTIPLY_BOTH_SIDES`, factor=2; board shows the correctly multiplied equation | command log (transcript → command_id → params), board diff |
| 12 | teacher says | 「ABC মুছে দাও」 | only objects matching ABC are removed; neighbouring objects untouched | board snapshot before/after |
| 13 | teacher says | 「এখন থেকে ইংরেজিতে লেখো」 | language lock flips to `en`; next dictation renders English, Bengali text already on the board is **not** translated | board diff |
| 14 | teacher says | 「Stop writing」 | writing halts at the last committed stroke; nothing already written is lost | recording + board hash |
| 15 | student | receives all of the above | board state identical to teacher's at every checkpoint (same object hashes) | side-by-side recording; hash comparison table |
| 16 | teacher | ends the session | session `ENDED`; snapshot persisted; events durable | session row + snapshot row |
| 17 | student | reloads the recording/link | board reconstructed from snapshot + replay; matches final state exactly | hash comparison |
| 18 | — | network interruption test | teacher's Wi-Fi dropped for 20 s mid-write; on reconnect the board converges with no lost or duplicated strokes | synthetic fault log + hash comparison |

All 18 steps must pass **in one continuous session**. A pass built from separate runs is not a pass.

---

## 2. Per-area acceptance gates

### 2.1 Authority (the non-negotiable)

| ID | Criterion | Pass condition |
|---|---|---|
| AC-AUTH-1 | Student cannot write on the board | 100 % of attempts rejected at transport **and** at API; no board event attributed to a student exists in the log |
| AC-AUTH-2 | Student speech in the teacher room cannot produce a command | recorded student speech during a live session produces zero command-log entries |
| AC-AUTH-3 | Voiceprint is not the only gate | disabling the control token breaks execution even with a valid voiceprint |
| AC-AUTH-4 | Teacher override | a command can be cancelled within 300 ms of acceptance; cancellation leaves board unchanged |
| AC-AUTH-5 | Revocation | deleting a voiceprint blocks the next command within the same session (≤ 1 command) |

### 2.2 Speech and language

| ID | Criterion | Pass condition |
|---|---|---|
| AC-SPEECH-1 | Bengali dictation of an equation | correct characters for 8 of 10 standard equations read naturally (defines the beta bar) |
| AC-SPEECH-2 | English dictation | 9 of 10 |
| AC-SPEECH-3 | Mixed bn-en | 7 of 10 (lower bar, stated openly) |
| AC-SPEECH-4 | Command recognition | ≥ 90 % correct `command_id` on the 45-command MVP set, 300 utterances, 3 speakers |
| AC-SPEECH-5 | Digit and unit normalisation | "দুই", "২", "2" all map to the same argument; "বর্গ সেন্টিমিটার" → `cm²` |
| AC-SPEECH-6 | Silence is not writing | 30 s of classroom noise produces 0 board objects |

### 2.3 Board

| ID | Criterion | Pass condition |
|---|---|---|
| AC-BOARD-1 | Every object has a stable ID | 100 % of objects; IDs survive move/resize/recolour |
| AC-BOARD-2 | Selective erase precision | 20 erase trials, 0 collateral deletions |
| AC-BOARD-3 | Undo/redo depth | 50 operations undone and redone identically (hash equality) |
| AC-BOARD-4 | Bengali + maths rendering | conjunct clusters, `।`, and KaTeX inline all render without tofu or overlap on Chrome, Safari, Firefox, and one Android WebView |
| AC-BOARD-5 | Animation fidelity | hand position within 2 px of stroke endpoint; no teleporting between strokes |

### 2.4 Maths

| ID | Criterion | Pass condition |
|---|---|---|
| AC-MATH-1 | Correctness | 200-item golden set (hand-verified): 100 % correct or the item is removed from the supported list |
| AC-MATH-2 | Step validity | every demo step mathematically equivalent to its predecessor — automated check, 0 failures |
| AC-MATH-3 | Ambiguity handling | 20 deliberately ambiguous instructions → 20 clarification prompts, 0 silent guesses |
| AC-MATH-4 | No code execution holes | fuzz the expression parser with 500 adversarial inputs; no shell/network/eval escape |
| AC-MATH-5 | Timeout | pathological input returns a clean error in ≤ 3 s, no worker leak |

### 2.5 Avatar

| ID | Criterion | Pass condition |
|---|---|---|
| AC-AV-1 | Presence | idle, walk, point, write, erase, look-at-board, look-at-students all reachable and blended without popping |
| AC-AV-2 | Performance | ≥ 30 fps on a 2020 mid-range laptop integrated GPU; ≥ 24 fps on a mid-range Android from 2021 |
| AC-AV-3 | Lip-sync | no more than 80 ms visible offset between audio onset and mouth movement on 20 sentences |
| AC-AV-4 | Consent gate | avatar cannot activate with a missing/expired/revoked consent record — verified by an explicit negative test |
| AC-AV-5 | Disclose | "AI-generated instructor" badge is present in 100 % of rendered frames of the product UI (not removable by CSS) |
| AC-AV-6 | Kill switch | disabling the avatar mid-class stops rendering within 1 s and leaves audio + board working |

### 2.6 Real-time

| ID | Criterion | Pass condition |
|---|---|---|
| AC-RT-1 | Latency | speech→board commit p50 ≤ 1.2 s, p95 ≤ 2.0 s over a 30-minute session |
| AC-RT-2 | Sync | student board hash equals teacher board hash at 30 checkpoints |
| AC-RT-3 | Reconnect | 20 s disconnect → consistent board in ≤ 3 s, zero duplicate `seq` |
| AC-RT-4 | Load | 100 concurrent students in one session on the reference deployment, p95 sync ≤ 300 ms |
| AC-RT-5 | Audio-only fallback | at 48 kbps the class remains usable, board still syncs |

### 2.7 Security and privacy

| ID | Criterion | Pass condition |
|---|---|---|
| AC-SEC-1 | No secrets in repo | `git secrets`/trufflehog clean on full history |
| AC-SEC-2 | Dependency scan | no CRITICAL/HIGH with a fix available at release |
| AC-SEC-3 | Tenant isolation | cross-org access attempts: 0 successes across 50 IDOR probes |
| AC-SEC-4 | WebSocket auth | token-in-query rejected; bad origin rejected; per-message role check present |
| AC-SEC-5 | Upload safety | 20 malicious files (SVG with script, double extension, zip bomb, huge EXIF) all rejected or sanitised |
| AC-SEC-6 | Biometric access | only the pipeline service role can read embeddings; every read is audited |
| AC-SEC-7 | Deletion proof | voiceprint/avatar deletion completes within 30 days including backups, with a report |

### 2.8 Operations

| ID | Criterion | Pass condition |
|---|---|---|
| AC-OPS-1 | One-command local bring-up | `docker compose up` gives a working stack on a clean machine in ≤ 15 min, documented |
| AC-OPS-2 | Backup restore | restore to a fresh machine reproduces the classroom exactly — drilled, with timings recorded |
| AC-OPS-3 | Observability | one trace shows ASR → intent → engine → board → client for a single command |
| AC-OPS-4 | Runbook | an on-call engineer who did not build the system can restart a failed media node using only `docs/` |

### 2.9 Online class materials and assessment

| ID | Criterion | Pass condition | Evidence |
|---|---|---|---|
| AC-CLASS-1 | Teacher material reaches the class | A teacher message, link and PDF appear in the student feed for the same room and not in another room | `feed_test.go` teacher post/room isolation; `roomfeed.test.ts` |
| AC-CLASS-2 | Student submissions are private | A student message, link or photo appears in the teacher inbox, never in the public feed, and a private file without the teacher token returns 401 | `feed_test.go` inbox/private file cases; live smoke |
| AC-CLASS-3 | Upload safety baseline | SVG, text and oversized files are rejected; PDF/PNG/JPEG/WebP are accepted by magic bytes and served with `nosniff` and no-store | `feed_test.go` allow-list and headers |
| AC-CLASS-4 | Exam camera gate | In exam mode the student cannot submit until a video track is active and the answer carries `camera: true`; the gateway rejects an exam answer without it; the UI states that this is a classroom rule, not proctoring | `TestExamAnswersNeedTheCameraFlag`; `StudentQuiz` code review; no server-side camera verification claimed |
| AC-CLASS-5 | Recording scope is honest | The teacher can record their own camera/mic and download a WebM; the UI states that student cameras are not recorded | `RecordingPanel` code review; no server recording path |
| AC-CLASS-6 | Room separation | Board, share, quiz and feed for room A do not appear in room B | `feed_test.go`; gateway shard tests |

| AC-CLASS-7 | The class register works end to end | The teacher opens the roll; a student with the room link checks in by name; a repeated name updates instead of adding a row; a check-in into a closed roll returns 409; only the teacher can read names or set a mark; the count survives a gateway restart with `--data`; the CSV downloads with a teacher token | `TestRegisterCheckInAndRoll`, `TestRegisterRefusesCheckInWhenClosed`, `TestRegisterNeedsTeacherForTheSheet`, `TestRegisterStatusIsPublicButTheRollIsNot`, `TestRegisterCsv`, `TestRegisterSurvivesARestart`; `attendance.test.ts`; live two-window run on 2026-12-29 |
| AC-CLASS-8 | A paper produces a mark sheet | One row per student, best first, with `correct/total` and the pages a student actually answered; the CSV carries the paper title, the student, the score, the answered count and the question count | `scoreSheet`/`scoreSheetCsv` cases in `attendance.test.ts` |

The camera gate and local recording are **UI/device features**, not server-enforced identity or a recording
store. They must not be described as proctoring or cloud recording. The register is a roll call: a name is
self-declared, the room link is the only credential, so it is neither identity nor a gradebook, even though
it exports a CSV.

---

## 3. Capability disclosure (required at beta)

The beta release notes must state, in both languages:

1. Which avatar tier is active, and that it is a stylised 3D representation, not photoreal.
2. Measured word error rate for Bengali and English (not "supports Bengali").
3. Which command packs are implemented (maths, physics) and that other subjects are not.
4. Which features are teacher-only and that students cannot write on the board.
5. That generated explanation text is model-produced and may be wrong, while calculations are
   engine-produced.
6. Recording/retention defaults and how to delete data.
7. Known limitations in plain language, with no aspirational wording.

## 4. Definition of Done for the MVP

- AC sections 2.1–2.8 fully pass with evidence links in `docs/06-delivery/test-reports/` (created at
  test time, empty until then).
- The disclosure in §3 is published in-product.
- The cost model has been replaced with **measured** unit costs from a pilot.
- A second engineer has completed AC-OPS-4 (runbook drill) unaided.
- Nothing in the product claims a capability that is not on this page.
