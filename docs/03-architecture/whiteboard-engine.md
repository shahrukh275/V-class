# Whiteboard Engine

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Design target. The shipped board is SVG/DOM + KaTeX (`apps/web/src/engine/board.ts`, `components/Board.tsx`), not Konva. |
| Rule | The board is the product. If the board is wrong, nothing else matters. |

---

## 1. Object model, not pixels

A pixel canvas cannot answer "erase ABC". An object model can.

```json
{
  "object_id": "WB-000102",
  "board_id": "5555…",
  "type": "equation",
  "lang": "en",
  "content": {
    "latex": "x^{2}+5x+6=0",
    "plain": "x^2 + 5x + 6 = 0",
    "label": "ABC",
    "stroke_plan_id": "sp_9f21",
    "reveal": 1.0
  },
  "geometry": { "x": 120, "y": 180, "w": 420, "h": 64, "rotation": 0, "scale": 1.0 },
  "style": { "ink": "#1b1b1b", "width": 3, "font": "katex", "highlight": null },
  "z_index": 12,
  "version": 3,
  "created_by": "2222…",
  "created_at": "2026-12-26T10:02:11Z",
  "updated_at": "2026-12-26T10:03:40Z",
  "deleted_at": null
}
```

| Field | Why it must exist |
|---|---|
| `object_id` | every spoken reference ("erase ABC", "move this") resolves to an ID |
| `type` | different operations apply (`stroke` cannot be re-flowed, `equation` can be re-rendered) |
| `content.label` | the spoken handle for an object — what makes voice control usable |
| `content.stroke_plan_id` | the animation contract shared by hand, teacher view, student views |
| `geometry` | move/resize/rotate without touching content |
| `version` | conflict detection and undo semantics |
| `z_index` | deterministic paint order across clients |
| `deleted_at` | soft delete keeps history and audit intact |

### 1.1 Board space

- Virtual board: **1920 × 1080 units**, origin top-left, +y down.
- Client zoom/pan is per-viewer and **never** part of an event (each student may zoom independently;
  the teacher can also *push* a viewport, which is a separate `board.viewport` event).
- All coordinates in events are board-space. No screen coordinates on the wire.

## 2. Operations

| Operation | Semantics | Notes |
|---|---|---|
| `write` | create `text`/`equation`/`stroke` at a position | returning `WB-######` |
| `draw` | create `shape` (line, circle, triangle, arrow, freehand) | parametric where possible, so it stays crisp on zoom |
| `erase` | delete by object reference, by text label, or by region | selective; never "clear the canvas" unless asked |
| `select` | client-side until an operation needs it; selection itself is **not** a board event | avoids event spam |
| `move` | change `geometry.x/y` | server validates bounds |
| `resize` | change `w/h` (or scale) | text re-flows at chip level, not per glyph |
| `rotate` | degrees | |
| `copy` / `paste` | duplicate with new IDs, offset by 24 units | paste target = selection or last-click point |
| `replace` | swap content of an existing object, keeping the ID | used by "multiply both sides" |
| `undo` / `redo` | inverse event append (or re-append) | see §6 |
| `highlight` / `underline` | style attribute on an object or a text range | range ops are per-object, not cross-object |
| `colour` / `size` | style attribute | applies to selection or next write |
| `label` | attach a text label bound to a geometry anchor | labellable diagrams |
| `clear` | delete all live objects | destructive → confirmation required |

### 2.1 Selective erase — the hard one

Spoken reference resolution, in order:

1. **Exact object ID** if the teacher says/selects it.
2. **Exact label match** on `content.label` or extracted `text_label` (case-folded, script-normalised).
3. **Fuzzy label match** with trigram similarity ≥ 0.55 plus a margin; multiple candidates → ask.
4. **Region**: if the utterance follows a lasso/point ("এই অংশ" / "this part"), use geometry.
5. **Semantic**: "erase the last line" → highest `z_index` text object created in the last 120 s.

Guarantees: erasing `ABC` in `ABC + DEF = GHI` must not damage `DEF`/`GHI`. If the match is ambiguous,
the teacher gets a preview outline and a confirm tap — never a guess. Collateral damage is measured in
the acceptance tests (20 trials, 0 collateral deletions).

## 3. Rendering stack

```
┌───────────────────────────────────────────────┐
│ 3D avatar canvas (Three.js)      z: 30        │  composited above the board
├───────────────────────────────────────────────┤
│ interactive overlay (HTML/SVG)   z: 20        │  selection handles, label boxes, KaTeX spans
├───────────────────────────────────────────────┤
│ object layer (SVG/DOM: strokes, shapes) z: 10 │  fast, hit-testable
├───────────────────────────────────────────────┤
│ board surface (canvas/SVG, theme) z: 0        │  grid/ruled/plain, colour themes
└───────────────────────────────────────────────┘
```

| Layer | Why separate |
|---|---|
| surface | cheap to re-theme (whiteboard/blackboard/grid) without touching content |
| object | SVG/DOM gives exact text, hit-testing and transforms; React memoisation keeps a single object change local. A canvas/Konva renderer remains a design alternative, not the shipped one |
| overlay | real text editing, KaTeX layout, accessible DOM for screen readers — you cannot make canvas text accessible |
| avatar | the hand must paint *over* the board but under the UI chrome |

Performance techniques: memoised per-object rendering, viewport culling, stroke simplification
(Douglas–Peucker at 0.5 px), and never re-rendering the whole layer on a single object change.

### 3.1 Bengali + maths typography (a real risk, not a detail)

| Concern | Handling |
|---|---|
| Conjunct clusters (`ক্ষ`, `জ্ঞ`) | rely on browser shaping (HarfBuzz); test on Chrome/Safari/Firefox/Android WebView |
| `।` (dari) | treated as a sentence terminator for wrapping, not as a dot |
| Line height | Bengali needs ~1.6–1.8× font size; hard-coded 1.4 clips matras |
| Mixed bn + KaTeX inline | separate layout runs, aligned on a shared baseline; never shaped together |
| Digits | Bengali numerals (০১২…) only if the language is `bn` **and** the teacher asked; maths normally uses Western digits |
| Fonts | Noto Sans Bengali (UI+board), Hind Siliguri (alt), KaTeX fonts for maths; subset by glyph, not by codepoint range |
| Fallback | if a glyph is missing → log the codepoint and show a visible placeholder, never silently drop content |

## 4. Handwriting animation

The requirement "the virtual teacher's hand writes with a marker" is met by a **stroke plan**, generated
once per glyph group and shared by all viewers:

```json
{
  "stroke_plan_id": "sp_9f21",
  "units": "board",
  "total_duration_ms": 1420,
  "strokes": [
    {"points": [[120,180],[132,176],[145,178]], "t0": 0.00, "t1": 0.18, "width": 3.0},
    {"points": [[150,176],[168,182]], "t0": 0.18, "t1": 0.29, "width": 3.0}
  ],
  "glyph_bounds": [[120,176,420,64]]
}
```

Rules:

- **Commit-then-reveal.** The board object is created when writing starts, with `reveal: 0`.
  Animation increases `reveal`. Students always converge on the final state even if their animation
  stalls; the object exists before the pretty part.
- **Freeze, don't cancel.** "থামলাম" freezes `reveal` at the current value. The object stays. Nothing is
  silently discarded (that is what "stop writing" must mean for a teacher).
- **Hand follows pen.** The 2-bone IK target is the pen tip parameterised by the same `t`, so hand and
  ink cannot drift. Acceptance: ≤ 2 px positional error at stroke endpoints.
- **Speed adapts, order does not.** A long equation can be written faster than real time; the stroke
  order is fixed so the writing still reads correctly.
- **Multi-line text** is written line by line, each line a sub-plan; the avatar steps back between
  paragraphs (a natural teaching beat, and it hides layout computation time).

### 4.1 Erasing animation

- Duster is a 3D prop with its own reach pose.
- Erase proceeds along a swept path over the target objects; a mask is cleared progressively.
- Selective erase removes only matched objects; the mask is visual, the state change is per-object.
- On interrupt mid-erase, the object stays **partially visible** and is not deleted until the erase
  completes or the teacher repeats the command. (Deleting a half-erased object silently would be worse
  than leaving it.)

## 5. Sync protocol (summary — full spec in `api-and-events.md`)

```
teacher client ──board.mutate(event_id)──► rt ──► api (single writer)
                                                    │  seq assigned in DB transaction
                                                    ▼
                                      board.object write + board_event append
                                                    │
                                     NATS ──► rt fan-out (ordered by seq)
                                                    ▼
                              every client applies if seq == last_seq + 1
                              else requests resync (delta or snapshot)
```

| Property | Mechanism |
|---|---|
| Ordering | DB-assigned `seq`, unique per session |
| Idempotency | `UNIQUE(session_id, event_id)`; retry returns the original `seq` |
| Recovery | snapshot every 50 events or 30 s, whichever first; replay tail |
| Divergence detection | client sends `board_hash` in heartbeat; mismatch → forced resync |
| Students | **never** optimistic: they render only committed events |
| Teacher | optimistic render with a `pending` marker, reconciled by `seq`; if the server rejects, the local change is rolled back visibly |

## 6. Undo / redo

- Undo appends a **compensating event** (`board.undo` referencing the target `seq`); history is never
  rewritten. This keeps the audit trail honest and makes multi-writer recovery possible.
- Undo stack is **session-scoped and teacher-scoped**: a co-teacher cannot undo the owner's stroke by
  mistake (they undo their own last operation; the owner can undo anything).
- Redo is valid only if no new event has been appended since the undo.
- Deep history: 50 steps in memory, full history in `board_event`.

## 7. Snapshot, export, and recovery

| Need | Mechanism |
|---|---|
| Late joiner | snapshot + events after `snapshot.seq` |
| Reconnect | `last_seq` handshake → delta or snapshot |
| Long class | snapshot every 50 events or 30 s; keeps replay bounded |
| Crash | PostgreSQL is the truth; the client rebuilds from snapshot + replay |
| Export | PDF/SVG (vector, from the same scene graph) and PNG; generated server-side from the object model, so exports match the screen |
| Lesson reuse | board can be saved as a lesson artefact and re-opened read-only |

## 8. Accessibility and input

- Full keyboard operation (create text, select by ID, move by arrows, erase by ID).
- Screen reader: the overlay exposes a live region describing board changes ("equation added:
  x squared plus five x plus six equals zero").
- High-contrast themes (blackboard, high-contrast, dark).
- Reduced motion: disables reveal animation (objects appear fully written) while keeping ordering.
- Touch/pen: palm rejection, pressure optional, stylus eraser maps to erase.

## 9. Testing the board

| Test | Method |
|---|---|
| Property-based | random sequences of ops, then replay from snapshot + events → state must equal live state |
| Fuzz payloads | malformed geometry/content must be rejected by schema, never crash a client |
| Cross-browser visual diff | 20 reference boards rendered on 4 engines, pixel diff with tolerance |
| Sync soaks | 2 h session, 50 clients, random disconnects, zero divergence |
| Erase precision | 20 labelled scenarios, 0 collateral deletions |
| Bengali typography | 40 strings incl. conjuncts, mixed maths, long words, line-break edges |
| Performance | 2 000 objects, 30 fps sustained on the reference laptop |
