# Operating Modes & Command Registry

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Specification. Not implemented. |
| Related | `docs/02-product/roles-permissions.md`, `docs/03-architecture/ai-pipeline.md`, `docs/03-architecture/whiteboard-engine.md` |

This is the contract between what the teacher says and what the system is allowed to do. It exists so
that "the AI decides" never becomes the answer to "why did the board change".

---

## 1. Three modes

| | DICTATION | COMMAND | DEMONSTRATION |
|---|---|---|---|
| **Intent** | write what was said, verbatim | perform one explicit operation | produce a full worked solution |
| **Who computes** | nobody — text is copied | registry → deterministic engine | registry → engine → step planner → engine validation |
| **Solves maths?** | **never** | only the requested operation | yes, full derivation |
| **Completes sentences?** | **never** | n/a | n/a |
| **Translates?** | **never** | only on explicit translate command | no |
| **LLM role** | none (text in, text on board) | fallback intent parsing + parameter extraction, never execution | narrates engine-produced steps, never invents them |
| **Default on session start** | ✅ | | |
| **Visible indicator** | "লিখছি / Writing" | "কমান্ড / Command" | "দেখাচ্ছি / Demonstrating" |

### 1.1 Mode state machine

```
                 ┌──────────────────────────────┐
                 │        SESSION_ACTIVE        │
                 └──────────────────────────────┘
   voice/click           voice/click             voice/click
  ┌──────────┐   ┌──────────┐   ┌──────────┐
  │ DICTATION│◄─►│ COMMAND  │◄─►│DEMONSTR..│
  └──────────┘   └──────────┘   └──────────┘
        │              │              │
        └──── explicit stop / pause / session end ───► IDLE
```

Rules:

- A mode change requires an explicit utterance or an explicit click. It is **never** inferred from
  the content of speech ("x squared" must not silently switch to COMMAND).
- Mode is per session, not per user; co-teachers inherit the session mode.
- Leaving DEMONSTRATION returns to the previous mode, not to DICTATION.
- Mode and language are orthogonal: language can be `bn`, `en`, or `auto`.

### 1.2 Stop / control commands (always active in every mode)

| Utterance (bn) | Utterance (en) | Effect |
|---|---|---|
| থামলাম | stop / stop writing | stop the current write animation at the last committed stroke; nothing is discarded |
| লেখা বন্ধ করো | stop writing now | same, and clear the pending buffer |
| একটু দাঁড়াও | wait / hold on | pause the queue (resume with "চালাও" / "continue") |
| বাতিল করো | cancel that | discard the pending (uncommitted) segment |
| আনডু করো | undo | revert the last committed board operation |
| রিডু করো | redo | reapply |
| পুরো বোর্ড মুছো | clear the board | requires confirmation (destructive) |
| এই অংশটুকু মুছো | erase this part | requires selection or object reference |

These are matched **before** any mode logic: a "stop" word inside dictation stops writing, it is not
written on the board. Detection uses an exact-phrase matcher on the normalised transcript, plus a
localised keyword set, and does not consume a command slot.

### 1.3 Dictation rules (the strict ones)

1. Text committed to the board is exactly the normalised ASR text of an **utterance-finalised**
   segment. No rewriting, no translation, no "auto-correct", no completing a trailing phrase.
2. Utterance finalisation uses VAD + a silence threshold (default 700 ms, configurable) **and** a
   maximum segment length (default 12 s) so a teacher pausing to think is not cut off mid-equation.
3. A short pause does **not** end the writing animation. The animation pauses at the pen position and
   resumes on the next segment; the stroke list is a single logical object until a newline command.
4. Explicit punctuation commands only: "কমা" → `,` · "দাঁড়ি" → `।` · "প্রশ্নচিহ্ন" → `?` ·
   "সমান" → `=` (in DICTATION of an equation context) · "নতুন লাইন" → newline.
   Without the command, no punctuation is invented.
5. Maths notation is written literally as spoken, unless the teacher says "সমীকরণ হিসেবে লেখো"
   (write as equation), which routes the text through the LaTeX serialiser.
6. If ASR confidence for a segment is below threshold, the segment is **held** and shown to the
   teacher ("এটা বুঝিনি — লিখব?") instead of being written with guessed words.

---

## 2. Command registry

### 2.1 Registry entry schema

```json
{
  "command_id": "MATH.EQUATION.MULTIPLY_BOTH_SIDES",
  "version": 3,
  "domain": "MATHEMATICS",
  "pack": "math.algebra@1",
  "action": "MULTIPLY_BOTH_SIDES",
  "summary_bn": "সমীকরণের উভয় পাশে গুণ করা",
  "summary_en": "Multiply both sides of an equation",
  "aliases": {
    "bn": ["উভয় পাশে গুণ করো", "দুই পাশে গুণ করো", "দুই দিকে গুণ"],
    "en": ["multiply both sides", "multiply both sides by"]
  },
  "slots": [
    {"name": "factor", "type": "expression", "required": true,
     "resolve": ["spoken_literal", "selected_object", "context_last_result"]}
  ],
  "requires": {"role": ["teacher", "co_teacher"], "modes": ["COMMAND", "DEMONSTRATION"]},
  "validation": ["expression_parses", "factor_nonzero", "degrades_to<1000_terms>"],
  "execution_engine": "SYMPY",
  "engine_call": {"op": "mul_both_sides", "args": ["equation", "factor"]},
  "effects": ["BOARD_REPLACE_EQUATION", "BOARD_APPEND_STEP"],
  "destructive": false,
  "needs_confirmation": false,
  "examples": [
    {"say_bn": "উভয় পাশে ২ দিয়ে গুণ করো", "slots": {"factor": "2"},
     "expect_board": "2x^2 + 10x + 12 = 0"}
  ]
}
```

Field notes:

- `slots[].resolve` is an ordered resolution strategy: literal from speech → currently selected board
  object → previous engine result. Ambiguity stops the pipeline; it never guesses.
- `validation` is a list of named predicates implemented in the engine adapter, so a command cannot
  be added without at least one validation rule.
- `execution_engine` ∈ {`SYMPY`, `NUMPY`, `GEOMETRY`, `DIAGRAM`, `BOARD`, `AVATAR`, `SESSION`,
  `SYSTEM`}. The LLM is **not** an engine.
- `needs_confirmation` is mandatory for `destructive` commands and for any command that removes more
  than one object.

### 2.2 Resolution pipeline

```
audio ─► VAD ─► ASR (streaming) ─► normalise (bn digits, units, math words)
      ─► language detect / lock
      ─► stop-word check ─────────────► stop handler (short-circuits)
      ─► mode dispatch
            ├─ DICTATION ─► commit text
            ├─ COMMAND  ─► alias match (exact → normalised → fuzzy ≤ 2 edits → embedding nearest)
            │              ─► slot filling (deterministic patterns first)
            │              ─► validation
            │              ─► execute
            └─ DEMONSTRATION ─► plan steps ─► validate each step ─► queue for animation
```

Thresholds (targets, to be tuned by the Phase 3 benchmark):

| Stage | Accept | Ask again | Reject |
|---|---|---|---|
| Exact/normalised alias match | score 1.0 | — | — |
| Fuzzy alias match | ≥ 0.90 | 0.75–0.90 → "আবার বলবেন?" | < 0.75 |
| Embedding nearest-alias | ≥ 0.88 **and** margin ≥ 0.05 over runner-up | 0.75–0.88 | else |
| ASR segment confidence | ≥ 0.80 | 0.55–0.80 → show & confirm | < 0.55 → discard with notice |

A matched command is also checked against `requires.modes`: "উভয় পাশে গুণ করো" in DICTATION is
**not** executed; the teacher gets a one-tap "এই কমান্ডটি চালাবেন?" prompt (never silently ignored,
never silently executed).

### 2.3 Seed commands — MVP set

**Session / system**

| Command ID | Bengali | English |
|---|---|---|
| `SESSION.MODE.SET_DICTATION` | ডিকটেশন মোড | dictation mode |
| `SESSION.MODE.SET_COMMAND` | কমান্ড মোড | command mode |
| `SESSION.MODE.SET_DEMONSTRATION` | ডেমো মোড / দেখিয়ে দাও | demonstration mode |
| `SESSION.LANG.SET_BN` | এখন থেকে বাংলায় লেখো | write in Bengali |
| `SESSION.LANG.SET_EN` | এখন থেকে ইংরেজিতে লেখো | write in English |
| `SESSION.PAUSE` / `SESSION.RESUME` | দাঁড়াও / চালাও | hold on / continue |
| `SESSION.END` | ক্লাস শেষ | end class |

**Board**

| Command ID | Bengali | English |
|---|---|---|
| `BOARD.WRITE.TEXT` | (dictation) | (dictation) |
| `BOARD.WRITE.EQUATION` | সমীকরণ হিসেবে লেখো | write as equation |
| `BOARD.ERASE.OBJECT` | ABC মুছে দাও | erase ABC |
| `BOARD.ERASE.REGION` | এই অংশ মুছো | erase this region |
| `BOARD.CLEAR.ALL` | পুরো বোর্ড মুছো 🔶confirm | clear the board |
| `BOARD.SELECT` | এটা সিলেক্ট করো | select this |
| `BOARD.MOVE.OBJECT` | এটা ডানে সরাও | move this to the right |
| `BOARD.RESIZE` | এটা বড় করো | make this bigger |
| `BOARD.COLOR.SET` | লাল রঙে লেখো | write in red |
| `BOARD.HIGHLIGHT` | এটা হাইলাইট করো | highlight this |
| `BOARD.UNDERLINE` | আন্ডারলাইন করো | underline this |
| `BOARD.UNDO` / `BOARD.REDO` | আনডু / রিডু | undo / redo |
| `BOARD.DRAW.SHAPE` | একটা বৃত্ত আঁকো | draw a circle |
| `BOARD.LABEL.ADD` | এখানে লেবেল দাও | add a label here |

**Mathematics (math.algebra / math.calculus / math.geometry)**

| Command ID | Bengali | English | Engine |
|---|---|---|---|
| `MATH.EXPR.SIMPLIFY` | সরল করো | simplify | SymPy |
| `MATH.EXPR.EXPAND` | বিস্তার করো | expand | SymPy |
| `MATH.EXPR.FACTOR` | উৎপাদকে বিশ্লেষণ করো | factorise | SymPy |
| `MATH.EQUATION.SOLVE` | সমাধান করো | solve for x | SymPy |
| `MATH.EQUATION.MULTIPLY_BOTH_SIDES` | উভয় পাশে … দিয়ে গুণ করো | multiply both sides by … | SymPy |
| `MATH.EQUATION.ADD_BOTH_SIDES` | উভয় পাশে … যোগ করো | add … to both sides | SymPy |
| `MATH.EQUATION.DIVIDE_BOTH_SIDES` | উভয় পাশে … দিয়ে ভাগ করো | divide both sides by … | SymPy |
| `MATH.EQUATION.SQUARE_BOTH_SIDES` | উভয় পাশে বর্গ করো | square both sides | SymPy |
| `MATH.CALC.DIFFERENTIATE` | অন্তরীকরণ করো | differentiate | SymPy |
| `MATH.CALC.INTEGRATE` | সমাকলন করো | integrate | SymPy |
| `MATH.CALC.LIMIT` | লিমিট বের করো · `x^2 + 1 এর লিমিট x = 2` | find the limit (`limit of x^2/x as x tends to infinity`) | engine (substitution, degree comparison); SymPy for 0/0, π/e, `fn` |
| `MATH.PLOT.FUNCTION` | গ্রাফ আঁকো | plot the graph | Matplotlib/engine |
| `MATH.GEOM.TRIANGLE` | ত্রিভুজ আঁকো | draw a triangle | Geometry |
| `MATH.GEOM.CIRCLE` | বৃত্ত আঁকো | draw a circle | Geometry |
| `MATH.MATRIX.DETERMINANT` | নির্ণায়ক বের করো | find the determinant | SymPy |
| `MATH.STAT.MEAN` | গড় বের করো | find the mean | NumPy |
| `MATH.STEP.SHOW` | ধাপে ধাপে দেখাও | show step by step | DEMONSTRATION |

**Physics (physics.mechanics / physics.electricity)** — MVP slice

| Command ID | Bengali | English |
|---|---|---|
| `PHY.DIAGRAM.FREE_BODY` | বলের চিত্র আঁকো | draw the free-body diagram |
| `PHY.SOLVE.KINEMATICS` | গতির সমীকরণ লাগাও | apply the equations of motion |
| `PHY.CALC.FORCE` | বল নির্ণয় করো | calculate the force |
| `PHY.SI_UNIT.SHOW` | একক লেখো | write the SI unit |

**AVATAR**

| Command ID | Bengali | English |
|---|---|---|
| `AVATAR.WALK.TO_BOARD` | বোর্ডের কাছে যাও | go to the board |
| `AVATAR.WALK.TO_CENTER` | মাঝখানে এসো | come to the centre |
| `AVATAR.POINT.OBJECT` | এটা দেখাও | point at this |
| `AVATAR.LOOK.STUDENTS` | ছাত্রদের দিকে তাকাও | look at the students |
| `AVATAR.GESTURE.AGREE` | (auto) | (auto) |
| `AVATAR.SPEAK.TEXT` | এটা পড়ে শোনাও | read this aloud |

Total MVP catalogue ≈ **45 commands**. Everything else in the 14-domain brief is declared as a
future pack with no implementation claimed.

### 2.4 Domain packs

A pack is a directory of registry JSON + engine adapter + lexicon, versioned semver:

```
packages/command-registry/packs/
  core@1/            session, board, avatar
  math.algebra@1/
  math.calculus@1/
  math.geometry@1/
  physics.mechanics@1/
  bn.lexicon@1/      Bengali maths vocabulary + normalisation rules
```

Adding a subject = adding a pack. The classroom engine, whiteboard, and sync layer are untouched.
This is the mechanism that satisfies "new educational domains without rewriting the core".

### 2.5 Registry governance

- Registry is data, loaded at service start, hash-pinned per session (so a session cannot change
  behaviour mid-class when a deploy happens).
- `command_id` is immutable; breaking parameter changes bump `version`.
- Every entry must ship at least one Bengali and one English alias and one worked example — enforced
  by schema in CI.
- Active registry hash is recorded in each session's audit trail, so a wrong board action can be
  reproduced exactly.

---

## 3. Demonstration mode specifics

1. The planner asks the engine for a derivation, not an LLM: `sympy.solve(..., dict=True)` with
   explicit step recorder, or a curated step template per operation family.
2. Each emitted step must (a) parse, (b) be mathematically equivalent to the previous step under the
   declared operation, and (c) render to LaTeX. A step failing (b) aborts the demo — nothing is shown.
3. The narration is generated **from the step objects** (template + optional LLM paraphrase, which is
   discarded if it contradicts the step metadata).
4. Multi-step demos are queued, not dumped: the avatar writes step *n* while step *n+1* is already
   validated, so animation never stalls waiting for compute.
5. The teacher can interrupt at any step ("এখানেই থামো"), and the board keeps the steps written so far
   as normal objects.

## 4. Failure behaviour (what the teacher sees)

| Situation | Behaviour |
|---|---|
| Unrecognised speech in COMMAND mode | subtle toast + haptic; nothing written; utterance stored in the session log for review |
| Recognised command, missing slot | spoken clarification in the same language ("কত দিয়ে গুণ করব?") |
| Recognised command, invalid parameters | specific reason ("শূন্য দিয়ে ভাগ করা যাবে না") |
| Engine timeout | "হিসাব করতে সমস্যা হচ্ছে" + retry affordance; no partial board state |
| Engine disagrees with itself across steps | demo aborted, log entry, teacher told plainly |
| Mode mismatch (command spoken in DICTATION) | one-tap "run this command?" prompt |
