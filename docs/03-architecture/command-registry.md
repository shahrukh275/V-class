# Command registry — teacher-defined voice commands

| Field | Value |
|---|---|
| Status | **Implemented and tested** (`apps/web/src/engine/commands.ts`, `apps/web/src/command-store.ts`, `apps/web/src/components/CommandsPanel.tsx`) |
| Brief | Part 10 (mandatory), Part 8 (natural speech), Part 19 (AI may propose, never execute) |
| Tests | 26 engine + 12 book + 10 classroom (`apps/web/tests/commands.test.ts`, `command-store.test.ts`, `classroom-commands.test.ts`) |

---

## 1. Why it exists

The built-in parser recognises the sentences in Part 8 of the brief. No parser can contain every
phrasing a mathematics teacher in Dhaka or Sylhet will actually use, and a teacher must not need a
programmer to add “ব্র্যাকেট খুলে দাও”. The registry lets a teacher write their own words, bind them to one
action the classroom already implements, and test the result before a class.

## 2. What a command is

```json
{
  "command_id": "SYSTEM.MATH.OPEN_BRACKETS",
  "version": 1,
  "name_bn": "ব্র্যাকেট খুলে দাও",
  "name_en": "Open the brackets",
  "aliases": {
    "bn": ["ব্র্যাকেট খুলে দাও", "বন্ধনী খুলে দাও"],
    "en": ["open the brackets", "expand the brackets"],
    "mixed": ["bracket খুলে দাও"]
  },
  "action": { "kind": "MATH", "op": "expand", "input": null },
  "modes": ["COMMAND", "DEMONSTRATION"],
  "required_role": "teacher",
  "destructive": false,
  "needs_confirmation": false,
  "enabled": true,
  "scope": "system",
  "schema_version": 1
}
```

`action` is a **closed** set (`CommandActionSpec`): `WRITING_START`, `WRITING_PAUSE`, `WRITING_RESUME`,
`WRITING_STOP`, `UNDO`, `REDO`, `ERASE_LAST_LINE`, `ERASE_REFERENCED`, `POINT`, `DRAW`, `MOVE`,
`SET_LANG`, `SET_DICTATION`, `MATH`, `TEACH`. Each maps to an `Action` the classroom already runs
(`commandToAction`). A command cannot contain code, SQL, a shell line, or a model-generated script; there
is no field in which such a thing could be written.

Calculus (`differentiate`, `integrate`) is deliberately **not** in `MATH_OPS`: those operations are
asynchronous and belong to the mathematics panel and the AI-service path. Naming one would produce a
command that could not run inside the synchronous `say()` call, so the validator refuses it.

## 3. Validation rules (`validateCommand`)

| Rule | Why |
|---|---|
| `command_id` matches `^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$` | stable identity for packs, history and audit |
| `name_bn` and `name_en` non-empty | the teacher and every future reviewer must be able to read it |
| ≤ 40 aliases, each ≥ 2 characters | a one-letter alias would fire on ordinary speech |
| duplicate alias inside one command → warning | the teacher may not notice it in a long list |
| `action.kind` must be in the allow-list, with valid parameters | no arbitrary execution |
| `MATH.input` must parse (`runMath`) | a command that can never succeed should not be savable |
| `modes` ⊆ `COMMAND`, `DEMONSTRATION`, `DICTATION` | a DICTATION command is warned about: it runs while everything is written |
| `required_role` must be `teacher` | students never run commands, and the field cannot say otherwise |
| `destructive: true` forces `needs_confirmation: true` | safety cannot be forgotten by the form or a pack |
| `schema_version` must equal 1 | an unknown future record is reported, not half-read |

Validation never throws: it returns `{ ok, errors, warnings, command }`.

## 4. Matching (`matchCommands`)

Normalisation is the same one speech uses (`normaliseUtterance`: Bengali digits → ASCII, lower-case,
punctuation and danda removed, whitespace collapsed), so what is stored and what is spoken are compared
in one form.

| Situation | Score |
|---|---|
| exact equality | 1.0 |
| alias contained as a whole word run inside the sentence | 0.9 |
| token overlap (Jaccard ≥ 0.6) | up to 0.7 |

A command scores its best alias; the best command wins if it leads the runner-up by ≥ 0.05. Otherwise the
result is **ambiguous** and the classroom asks (`কোনটা করব — A / B?`) instead of guessing. Disabled
commands are skipped. No match → the built-in parser runs, so ordinary teaching speech is unaffected.

**Precedence:** a teacher command is checked *before* the built-in phrases, because it is an explicit
instruction. The cost is that a teacher can shadow a built-in phrase; the editor shows the resulting action
so the effect is visible before saving.

## 5. Storage and versioning (`CommandBook`)

- One versioned book in the browser (`vclass.commands.v1`), read once at start-up, written on every change.
- An edit that changes content bumps `version`; an identical save does not.
- Append-only change history (create, update, delete, toggle, import, reset), capped at 200 entries.
- Every book gets its own deep copy of the shipped defaults; a book cannot mutate the module constant.
- Corrupt JSON, or a record that no longer validates, falls back to the defaults rather than an empty book.
- Works with no storage at all (a locked-down browser): the book lives in memory for that session.

**Packs.** `exportPack` writes `{pack_id, pack_version, schema_version, exported_at, commands}` for the
teacher’s own commands (system commands are not exported). `fromPack` validates every record first and
fails the whole import if one is bad — no half-applied packs. A local command is never overwritten by an
equal or older version; a newer version in the pack updates it and the change is recorded.

## 6. Running inside the classroom

`Classroom.setCommands(list)` installs the book. In `say()`:

1. an ambiguous match → a question, `needsConfirmation`, nothing runs;
2. a `destructive` or `needs_confirmation` match → the action becomes `pending`, the teacher says
   `হ্যাঁ`/`yes` to run it or `না`/`no` to drop it (the same confirmation path as a built-in erase);
3. any other match → the action runs through `apply()`, and the activity log names the command
   (`… · custom command SYSTEM.DRAW.NUMBER_LINE`).

The student view never loads a book and cannot call `say()`; the command path exists only in the teacher’s
classroom instance.

## 7. Shipped defaults

Four commands that also demonstrate the four shapes of action:

| Command | Says | Does |
|---|---|---|
| `SYSTEM.DRAW.NUMBER_LINE` | সংখ্যারেখা আঁকো / draw a number line | draws a line labelled `number line`, so the teacher can point at it or erase it by name later |
| `SYSTEM.MATH.OPEN_BRACKETS` | ব্র্যাকেট খুলে দাও / open the brackets | expands the equation on the board (an idiom the built-in parser does not know) |
| `SYSTEM.BOARD.ERASE_FORMULA` | সূত্রটা মুছে দাও / erase the formula | asks first, then erases the object whose label matches `সূত্র` |
| `SYSTEM.AVATAR.STEP_BACK` | এক কদম পিছিয়ে যাও / one step back | moves the teacher back |

## 8. Known limits (recorded, not hidden)

- The book lives in this browser. Clearing browser storage loses teacher commands unless they were exported;
  moving the book into `crates/vclass-core` is the next step (`docs/07-audit/REPOSITORY_AUDIT.md`, P2).
- Aliases match whole phrases or containment, not partial prefixes: “আজকের লক্ষ্যটা” without the final
  “বলো” does not fire. Loosening this needs a Bengali ASR benchmark first, so accidental firing is not traded
  for recall.
- No multi-step commands (`macro`) yet; the schema reserves `version` and `scope` for one.
- `institution` scope is a label only: there is no server to distribute an institutional pack from.
