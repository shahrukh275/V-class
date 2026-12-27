# Avatar Engine — Virtual Teacher

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Design + tier analysis. **Tier B procedural 3D exists** (`apps/web/src/avatar3d`, ADR-043): low-poly, not photoreal, no model benchmarked. The arm aims at the last written line or pointed object (planar two-bone, ADR-044), not full-body IK. |
| Core decision | MVP ships **Tier B: stylized 3D avatar, rendered in the browser**. Photoreal tiers are gated. See ADR-002. |

---

## 1. Why the tiers exist

The requirement "looks and behaves like the authorised real teacher, walks, writes on a board, lip-syncs,
in real time" contains four independent problems:

| Problem | Solved today by | Cost shape |
|---|---|---|
| Full-body motion (walk, point, write) | skeletal animation + IK | **free** (client-side, no GPU server) |
| Face identity ("looks like them") | texture/rig authored from capture **or** neural face synthesis | cheap vs. GPU-per-stream |
| Lip-sync | viseme/blendshape driving | free |
| Photoreal skin/light | offline rendering | GPU-per-viewer |

Tier B solves the first three cheaply and *represents* the fourth stylistically. That is a deliberate
trade: **teaching behaviour is worth more than skin shader realism**, and a stylized avatar that walks,
points, and writes correctly teaches better than a photoreal head that cannot leave its chair.

## 2. Tier comparison

| | **Tier A** — 2D composited | **Tier B** — stylized 3D (MVP) | **Tier C** — neural head | **Tier D** — MetaHuman + Pixel Streaming |
|---|---|---|---|---|
| Fidelity | video loop + hand overlay | clearly animated 3D character | photoreal head & shoulders | photoreal full body |
| Full body? | no | **yes** (walk/point/write) | no | yes |
| Server GPU | none | **none** | ~1 GPU / 4–8 concurrent *(assumption)* | ~1 GPU / 2–6 concurrent *(assumption)* |
| Browser | trivial | WebGL2 | WebRTC video | WebRTC video |
| Licensing | clean | **clean** (CC0 base + Blender) | **gated** — InsightFace weights are non-commercial | commercial terms, royalty, legal review |
| Perf risk | low | low–medium (school GPUs) | medium (encode/decode + GPU) | high (streaming latency, GPU ops) |
| Time to build | 2 weeks | 6–8 weeks | 10–14 weeks + licence resolution | months + legal + $ |
| Verdict | **rejected** as primary (can't walk, looks cheap) | **MVP** | **optional premium add-on** | **Enterprise SKU only** |

### 2.1 Cost sanity check for photoreal (why it is not the default)

Assume a 16 GB GPU at ~$0.35–0.60/h rental (verify current pricing) serving 6 concurrent students:
**$0.06–0.10 per student-hour**, on top of media egress. A 30-student class for 2 hours = $3.60–6.00
of GPU alone — before bandwidth, storage, or margin. A tutor charging $2 per student per class cannot
absorb that. Tier B's server-side marginal cost is **zero**. This is the whole argument.

## 3. Tier B build pipeline

```
1. CONSENT          recorded (purpose: avatar_likeness), revocable, linked to avatar row
        │
2. CAPTURE          guided flow in the teacher dashboard (see §3.1)
        │
3. MEASURE          proportions estimated (shoulder/hip ratio, head-to-body, skin tone, hair)
        │           → parametric body from CC0 base mesh (MakeHuman/MPFB)
4. DRESS + STYLE    wardrobe/palette/hair chosen from a library; identity applied as
        │           texture + colour + shape parameters (NOT neural synthesis)
5. RIG              standard humanoid skeleton, mixamo-compatible clip library, fingers 5×3
        │           → export glTF 2.0 (+ optional VRM)
6. ANIMATE          state machine + procedural IK for board interaction (§5)
7. PREVIEW          teacher approves on a test board; can rebuild with different options
8. ACTIVATE         server re-checks consent + org policy → status = active
```

### 3.1 Guided capture protocol (what the teacher actually does)

| Step | Input | Constraint | Why |
|---|---|---|---|
| 1 | 12–20 photos, front/45°/side | good light, plain background, arms visible | proportions, palette, hair |
| 2 | 20 s video: walking across the room | full body in frame | gait cadence, posture |
| 3 | 20 s video: talking to camera | natural pace | speaking cadence, head motion |
| 4 | 20 s video: writing on a real board | side view | writing posture, reach, lean |
| 5 | Liveness check (head turn + phrase) | live camera, not upload | prevents making an avatar of someone else |

All media is type-checked, re-encoded server-side (strips EXIF/geolocation), stored encrypted, and
deleted after the rig is built (default 30 days, or on request).

### 3.2 What is deliberately *not* done

- No face swap, no generative identity transfer, no voice cloning without a separate, explicit consent
  purpose (`voiceprint` alone does not authorise cloning).
- No training on the teacher's media beyond rig/look derivation without a written extension of consent.
- No "make me look prettier" free-form image editing: the look is parameterised so consent covers what
  is produced.

## 4. Runtime (browser)

| Concern | Choice |
|---|---|
| Renderer | Three.js, WebGL2, single canvas composited over the board canvas |
| Poly budget | ≤ 60 k triangles, ≤ 6 materials, 2 k textures (one atlas) |
| Skeleton | 65–75 bones; fingers simplified (3 joints/digit) |
| Animation | skeletal clips (idle, walk, turn, point, write, erase, look) + additive upper-body layer |
| Blending | cross-fade 150–250 ms; upper/lower body masked separately |
| IK | 2-bone arm IK + wrist orientation to a board-space target |
| Lip-sync | viseme track from TTS phonemes → 9 blendshape-ish jaw/mouth bones or morph targets |
| Gaze | look-at constraint with weight by state (board / students / camera) |
| Quality tiers | auto: shadows off, texture 1k, 30 fps cap on weak devices; 60 fps on capable |
| Fallback | if WebGL2 unavailable → still image + audio + board (class continues) |
| Bundle | ≤ 8 MB total assets; streamed in on first class, cached |

Performance target: **≥ 30 fps on a 2020 mid-range laptop iGPU** and **≥ 24 fps on a 2021 mid-range
Android**. That is the acceptance bar (AC-AV-2), measured on real devices, not on the dev machine.

## 5. Animation intents and state machine

The avatar is driven by **structured intents** produced by `api` (never by raw model text):

```json
{
  "actor": "virtual_teacher",
  "intent": "BOARD_WRITE",
  "target": {"object_id": "WB-000102", "stroke_index": 3, "progress": 0.42},
  "body": "RIGHT_HAND_WRITING",
  "gaze": "BOARD",
  "speed": 1.0,
  "interruptible": true,
  "authorized": true,
  "issued_by": "teacher:2222…",
  "seq": 57
}
```

### 5.1 States

```
IDLE ──► WALK_TO_BOARD ──► PICK_MARKER ──► WRITE ──► (pause) ──► WRITE ──► STEP_BACK
  │             │                            │
  │             └──► POINT ──► EXPLAIN ──────┘
  ├──► LOOK_AT_STUDENTS ──► EXPLAIN ──► IDLE
  ├──► ERASE (duster reach) ──► STEP_BACK ──► IDLE
  └──► GESTURE (agree/consider/emphasis) ──► IDLE
```

### 5.2 Transition rules (enforced in the client, validated again server-side)

| Rule | Reason |
|---|---|
| `WRITE` requires the avatar within reach of the target object (auto-inserts `WALK_TO_BOARD`) | prevents arm stretching across the room |
| `ERASE` requires `target.object_id` to exist and be visible | no erasing thin air |
| No transition with a blend < 120 ms between `WRITE` and `WALK` | prevents teleport/popping |
| `INTERRUPT` (teacher speaks) preempts everything except `ERASE` mid-object | interrupting mid-erase leaves a half-erased object |
| `STOP` freezes at the current stroke boundary, never mid-stroke | a half-drawn glyph looks like a mistake |
| Max 1 pending intent per actor; new intent replaces pending, not active | no queue explosion |
| `AUTHORIZED=false` → `IDLE` + notice | defence in depth |
| Unknown intent → log + `IDLE` | forward compatibility |

State machine is deterministic, unit-testable, and runs the same logic on server (validation) and
client (execution) so they cannot disagree silently.

## 6. Board interaction choreography

Writing is a three-way contract between the **text engine**, the **stroke path**, and the **hand**:

1. Text/equation is laid out (browser text shaping or KaTeX) to glyph outlines / strokes.
2. A **stroke plan** is produced: ordered polylines in board coordinates with timing weights per glyph
   and per stroke.
3. The avatar walks to the start of the first stroke; hand IK target = pen tip.
4. Reveal is progressive along the polyline; the hand follows the same parameter `t`.
5. At a pause, `t` freezes; the hand stays planted (no idle twitch that looks like an error).
6. On stop, the object is finalised at the current `t` with `reveal: 0.42` and kept.
7. Erasing uses the same machinery in reverse with a duster model and a mask along the path.

The stroke plan is generated server-side once (deterministic, cacheable per glyph) and shipped with the
intent, so every student's client animates identically — critical for the "everyone sees the same class"
promise.

## 7. Consent, disclosure, and abuse controls

| Control | Implementation |
|---|---|
| Consent gate | `app.avatar` requires `consent_id` NOT NULL; activation re-checks `revoked_at IS NULL` and consent text version |
| Liveness at capture | prevents third-party avatar creation |
| Org policy | institution may require admin approval before activation |
| Disclosure | persistent "AI-generated instructor" badge in the render container; part of the React tree, not a CSS overlay that can be hidden; also embedded in recordings' metadata |
| Watermark | visible class watermark on recordings; provenance metadata (C2PA-style manifest) |
| Revocation | `POST /avatars/{id}/revoke` stops rendering in ≤ 1 s and schedules asset deletion |
| Deletion | hard delete of rig + assets within 30 days, with an audit report |
| Impersonation report | public abuse form → `platform_admin` queue with SLA |

## 8. Tier C / D gates (what must be true before we build them)

**Tier C (neural head):**
1. A face-reenactment stack whose **every** weight (including face detection/landmarks) is licensed for
   commercial use. Verify by written licence record, not by a repo README.
2. Measured ≥ 6 concurrent 25 fps streams on the target GPU, and a per-stream cost the pricing can bear.
3. Consent model extended to "neural synthesis of my face", accepted by at least one real teacher in a
   pilot.
4. A visible-quality bar: no uncanny jitter, no lip-sync drift > 80 ms.

**Tier D (MetaHuman + Pixel Streaming):** all of the above, plus a written legal opinion on Unreal /
MetaHuman terms for real-person likeness, a per-tenant GPU deployment template, and an Enterprise
customer who will pay for it.

Until those gates close, Tier C/D stay out of the product and out of the marketing.

## 9. Open questions

| # | Question | Needed by |
|---|---|---|
| A1 | Do teachers want *their* face, or a neutral professional avatar with their voice? (Different consent, different cost) | Phase 4 |
| A2 | Acceptable stylisation level? (cartoon vs. semi-realistic) — needs a user study, not an opinion | Phase 4 |
| A3 | Does a smartboard/projector audience of 40 need higher contrast than a laptop viewer? | Phase 4 |
| A4 | Gait personalisation from a 20 s video: measurable improvement, or gimmick? | Phase 4 |
