## Milestone 112 — A triangle's area, an AP from its own sequence, and `nCr`

Verified on 2027-01-02: **1548 web tests in 149 files, none skipped**, `tsc --noEmit` clean, **102 Python tests passed, 1 skipped**.

- **ADR-161.** "ত্রিভুজের বাহু 6, 8, 10 এর ক্ষেত্রফল" was answered by the physics pack as **Pythagoras** (`c = 8.4853`),
  ignoring the `10` and the word "area" — a green answer to a question nobody asked. It now answers `A = 24` with Heron's
  script, and two sides with the angle between them answer `5√3` (standard angles stay exact; a non-exact value is marked
  `≈`). A triangle that cannot close and an angle outside 0–180° are refused in words.
- **An AP is read from the sequence** the teacher lists (`2, 5, 8, … এর 10তম পদ` → `t₁₀ = 29`), an uneven gap is
  refused rather than guessed, `সাধারণ পদ` answers `t_n = 3n − 1`, and the `a=…, d=…` form keeps working.
- **`extractSystem` needs a shared unknown**, so `a=2, d=3` is no longer read as a simultaneous pair (it answered "this
  system solver works with x and y, not a"). **`5C2`** is a combination (10) and `6 cm` stays a length.
- SymPy confirms every area (`test_equation_parity.py`: Heron for three triangles, `½ab sin C` for three SAS cases, and the
  two formulas agreeing on a right triangle).

## Milestone 111 — The answer object was printing LaTeX source

Verified on 2027-01-02: **1538 web tests in 148 files, none skipped** (the nine `session-store` cases run against
`target/debug/vclass-server`), `tsc --noEmit` clean; Go `go vet` + `go test ./... -count=1` **93 tests** green, Rust
`cargo +stable test --workspace` **103** green, Python **102 passed (1 skipped)**.

- **ADR-160.** `writeOutcome` wrote `text: outcome.resultLatex`, so the green answer object showed LaTeX **source** to the
  activity list and in its label: `x = \frac{7}{3}` instead of `x = 7/3`, `x = -2 \;\text{or}\; x = -1` instead of
  `x = -2 or x = -1`. The board was right (`obj.latex` is typeset); the words were not. Both branches and the physics
  trend statement now use `plainFromLatex` for `text`/`label` and keep `latex` typeset.
- **The rendered-board check grows teeth.** `tests/algebra-equations.test.ts` now renders `BoardLayer` for a rational, a
  radical, a biquadratic and a logarithmic answer, asserts each title reaches the student's screen, and asserts **no live
  object's `text` holds a backslash** — that assertion is what caught this defect.

## Milestone 110 — A sum of logarithms, and SymPy checks every equation answer

Verified on 2027-01-02: **1537 web tests in 148 files, none skipped**, `tsc --noEmit` clean, **102 Python tests passed, 1 skipped**.

- **ADR-159.** `log x + log(x−3) = 1` is a Class 9/10 line the engine could not read; it printed the letters of `log` as
  unknown variables. `solveLogEquation` combines the terms exactly (coefficient → power, sum → product, difference →
  quotient), so the answer is `x = 5`, and `x = −2` is printed as rejected because `log(−2)` is not a real number.
  `log x − log(x−5) = 1` → `x = 50/9`; `2 log x = 2` → `x = 10` (while `log x² = 2` keeps both signs); a non-integer
  right-hand side (`log(x+1) = 1/2`) escalates, and so does an irrational root.
- **SymPy now confirms the answers.** `services/ai/tests/test_equation_parity.py` checks both halves of every equation row
  from ADR-158/159: each printed root really solves the line, and each rejected root really does not. It also pins the
  defect that started this round — `1/(x−2) = 3` is `7/3`, and `1/5` belongs to the bracket-dropped reading `1/x − 2 = 3`.
- **Roster cards and bulk reissue** were re-checked rather than rebuilt: a per-student QR (class link + six-character code
  in the query) and **🔄 সব · All** reissue already exist and their round trip is green
  (`tests/roster-card-qr.test.ts`), so that gap is closed in the audit rather than in code.

## Milestone 109 — Three equations, and one of them was answering a wrong number

Verified on 2027-01-02: **1530 web tests in 147 files, none skipped**, `tsc --noEmit` clean.

- **ADR-158.** `1/(x-2) = 3` answered **x = 1/5** — a wrong green number — because the intent read the *normalised* sentence,
  whose bracket stripping had already turned it into `1/ x-2 = 3`. A solve sentence is now read from the raw text, and the
  answer is `x = 7/3`.
- **A rational equation** is cross-multiplied and a root that zeroes a denominator is rejected *before* the equation is
  evaluated (evaluating there is a division by zero): `(x²−4)/(x−2) = 0` → `x = −2`, with `x = 2` shown as excluded.
- **A radical equation** squares the side that *is* the root (`sqrt u` is `u^(1/2)` in the tree), then keeps only a root
  that satisfies the original two sides exactly: `√(x+3) = x−3` → `x = 6`, printing that `x = 1` was extraneous;
  `√(2x+3) = x` → `x = 3`; `√(x+1) = −1` → no solution. `√(x+3) = x−3` used to complain about "s, q, r, t".
- **A biquadratic** is a quadratic in `u = x²`: `x⁴−5x²+4 = 0` → `x = ±1, ±2`; `x⁴+2x²+1 = 0` → no real root. A quartic
  with an odd power still escalates.
- The polynomial reader refuses a function name with "this equation needs the maths service" instead of reporting the
  letters of `sqrt`/`sin` as unknowns; `rationalRoots` moved to `poly.ts` to keep the new module out of an import cycle.
- `apps/web/tests/algebra-equations.test.ts` (13) pins every case; `ai-service.test.ts`'s escalation example is now
  `x⁴ − x + 1 = 0` (a biquadratic is answered, so it was no longer a refusal).

## Milestone 108 — A function without a bracket is a function, and a square by name answers

Verified on 2027-01-02: **1517 web tests in 146 files** (1508 green, 9 skipped for a built Rust server), `tsc --noEmit`
clean, **95 Python tests** (1 skipped, sympy 1.14), **93 Go tests** (`go test ./...` + `go vet`), **103 Rust workspace
tests** (`cargo +stable test`) — the server binary now builds with **no warnings**.

- **ADR-157.** The offline engine demanded a bracket after a function name, so the way a board writes mathematics —
  `sin x`, `ln x`, `sin²x`, `x ln x`, `1/(x ln x)` — was refused as one glued name (`xlnx`). A function name inside a
  run of letters is now its own token and its argument is the product after it, so `∫x ln x dx` answers
  `x²ln x/2 − x²/4`, `∫x² ln x dx`, `∫ln x/x dx` and `∫1/(x ln x) dx = ln(ln x)` answer, `simplify sin²x + cos²x` answers
  1, and `lim (sin x − x)/x³ = −1/6` answers from the series — all of them used to need SymPy for a missing bracket.
- **A sentence's words are no longer mathematics.** `differentiate ln(3x+1) with respect to x` wrote
  `d/dw(ln(3x+1)·w·i·t·h·r·e·s·p·e·c·t·t·o·x)` on the board; "with respect to"/"এর সাপেক্ষে" is stripped and a word of
  3+ letters that is not a function name is dropped from the expression.
- **The science pack owns the square**: `A = a²`, and a value spoken as a name and a number ("বাহু ৫", "side 5",
  "radius 3") is read for the matched formula's own variables. `বর্গের ক্ষেত্রফল বাহু ৫` and
  `area of a square with side 5` both answer 25 m²; the English form used to be dictated as `areaofa²withside5`.
- **Cleanups**: the unused `IntoResponse` import, six needless `mut` lock bindings, an unused `quiz_title` field and two
  test-only helpers (`#[cfg(test)]`) — the server builds warning-free.
- `apps/web/tests/loose-functions.test.ts` (11) checks the integrals by differentiating them back and the limits
  numerically; `spoken-power.test.ts`'s "names no expression" row now expects the pack to ask for the side.

## Milestone 107 — A three-unknown system works in the classroom, and no engine error escapes

Verified on 2027-01-02: **1486 web tests in 144 files** (tsc clean), **93 Python tests** (1 skipped, sympy 1.14
installed for this run). Go and Rust toolchains are absent from this sandbox today, so their suites were not re-run.

- **ADR-155.** `solve x+y+z=6, x-y+z=2, 2x+y-z=1` **threw out of `Classroom.say`**: `extractSystem` returned only the
  first two equations, so the pair solver got a `z` and threw. It now keeps three, and `solveThree` answers
  `x = 1, y = 2, z = 3` in English and Bengali — the engine test passed all along, only the app path was broken.
- `runMathAction` catches any engine throw and answers `maths engine: …`, so the next defect of this kind asks a
  question instead of breaking the teacher's window.
- `y=x^2-4 এর গ্রাফ আঁকো` was refused as "not an expression"; the `y = …`/`f(x) = …` form now plots its right side,
  while `x+y=4` is still refused.
- `tests/system-and-errors.test.ts` (6) pins the intent input, both languages, the pair path, the no-throw contract
  and the plot form.

## Milestone 106 — Physics stops answering a question it was not asked

Verified on 2027-01-02: **1480 web tests in 143 files** (tsc clean), **93 Python tests** (1 skipped), **91 Go test
functions**, **96 Rust workspace tests**.

- **ADR-154.** `find v u=30 f=10` answered `T = 0.1 s` by silently ignoring `u`, because `T = 1/f` scored highest and
  nothing checked that the formula used every value given. A value outside the matched formula — or a "find X" that is
  not one of its variables — now refuses and names both. `find work F=10 d=4` answers `40 J` (`d` maps to `s`).
- The standard-angle table stops at the first quadrant no longer: `sin 150`, `cos 120`, `tan 135`, `sin 270`,
  `cos 180`, `tan 270` (undefined) answer exactly, with the sign written down rather than derived.
- `০.৫ এর ২০%` was refused because the percentage input came from the normalised sentence, which had dropped the
  decimal point; it is now read from the raw sentence, and the romanised `er` is accepted.
- `tests/wrong-answer-guards.test.ts` (8) pins every case through `Classroom.say`.

## Milestone 105 — Chemistry stops guessing a unit

Verified on 2027-01-02: **1473 web tests in 142 files** (tsc clean), **93 Python tests** (1 skipped), **91 Go test
functions**, **96 Rust workspace tests**.

- **ADR-153.** `gas law P=1 V=2 T=27` used to answer `0.0089 mol` — a missing unit was read as SI, so 1 atm became
  1 Pa and 27 °C became 27 K. `P`, `V` and `T` now require a unit and a refusal names the missing field; the same
  problem with units answers `0.0812 mol` in both SI and school units. `V=2m3` is read (the field parser dropped it).
- `percentage composition of water` fell through to the maths percentage verb ("write a percentage like 25% of 80");
  it is now a chemistry question that reports **every element**, with ten chemical names mapped in bn + en and the
  Bengali genitive form matched.
- A limit at infinity whose denominator is 1 printed `\frac{3}{1}`; it prints `3`.
- `tests/science-units.test.ts` (8) is new; `tests/chem-numeric.test.ts` gas-law cases now carry units.

## Milestone 104 — A shifted log in a product, and a refusal that was right

Verified on 2027-01-02: **1463 web tests in 141 files** (tsc clean), **93 Python tests** (1 skipped), **91 Go test
functions**, **96 Rust workspace tests**.

- **ADR-152.** `∫x·ln(ax+b)` now answers through `u = ax + b`
  (`(1/a²)[(u²/2)ln u − u²/4 − b·u·ln u + b·u]`), which the audit list had as a SymPy case. Three new rows in
  `services/ai/tests/test_integral_parity.py` are differentiated back by SymPy.
- The list's other "gap", `∫√x·eˣ`, is **not** a gap: SymPy returns a complex `erf`, so the refusal is the correct
  answer and the documentation now says so.
- `tests/shifted-log-product.test.ts` (4) pins both answers, the unchanged unshifted entries, both refusals and the
  spoken path.

## Milestone 103 — A power spoken as a word

Verified on 2027-01-02: **1459 web tests in 140 files** (tsc clean), **93 Python tests** (1 skipped), **91 Go test
functions**, **96 Rust workspace tests**.

- **ADR-151.** `spokenPower` reads `x এর ২/৩ ঘাত`, `x এর পাওয়ার ২`, `x এর বর্গ`, `x এর ঘন`, `x এর বর্গমূল`,
  `x squared`, `x cubed`, `x to the power 2` and `x power 3` before the maths extractor, on either side of the word,
  and only behind a maths token so prose (`বর্গক্ষেত্রের ক্ষেত্রফল`) is untouched.
- Through the real `Classroom.say` path: `x এর ২/৩ ঘাত এর যোগজ` writes `3x^{5/3}/5`, `x এর বর্গ এর অন্তরীকরণ` writes
  `= 2x`, `x এর বর্গমূল এর যোগজ` writes `2x^{3/2}/3 + C`.
- `tests/spoken-power.test.ts` (6) pins the forms, the prose refusals and the three board lines.

## Milestone 102 — The ln integral printed a wrong sign

Verified on 2027-01-02: **1453 web tests in 139 files** (tsc clean), **93 Python tests** (1 skipped), **91 Go test
functions**, **96 Rust workspace tests**.

- **ADR-150.** Probing "integrals outside the table" found a wrong answer rather than a refusal: `∫ln(2x+1) dx` printed
  `((2x+1)ln(2x+1) − 2x + 1)/2`. The rule built `u·ln u − u` correctly; `latex` dropped the brackets around a negated
  sum, so `−(2x+1)` became `−2x + 1`. `latex`'s `add` case and `latexProduct` now wrap a lone negated sum.
- `tests/negated-sum.test.ts` (4) pins the printer, `∫ln(2x+1)`, `∫ln(x+1)`, `∫ln(3x−2)`, `−∫ln(x+1)` and the spoken
  path; two rows in `services/ai/tests/test_integral_parity.py` are differentiated back by SymPy.
- Every negated sum in a by-parts answer was affected, so this closes a class of defects, not one line.

## Milestone 101 — A fractional power is exact, reduced and integrable

Verified on 2027-01-02, every suite run in this sandbox: **1449 web tests in 138 files** (tsc clean), **93 Python tests**
(1 skipped), **91 Go test functions** (`go test -count=1 ./...`, `go vet` clean), **96 Rust workspace tests**
(`cargo +stable test --workspace`).

- **ADR-149.** `exactNumber` reads a number-only subtree that includes a reciprocal power, so `1/2` folds:
  `d/dx x^(1/2)` prints `1/(2√x)` instead of `x^{1/2 − 1}`, `d/dx (3x+2)^(2/3)` prints `2/(3x+2)^{1/3}` instead of
  `6/3 · …`, and `∫(ax+b)^n dx = (ax+b)^{n+1}/(a(n+1))` answers `∫x^(1/2)`, `∫x^(2/3)`, `∫1/√x` and
  `∫(2x+1)^(1/2)`, which were refused.
- `tests/fractional-powers.test.ts` (6) pins the LaTeX, the unchanged shapes (`∫x^-1`, `∫x^-2`, `∫√x`, `d/dx x²`) and
  the spoken verb.
- Six fractional rows in `services/ai/tests/test_integral_parity.py` are differentiated back by SymPy.
- Environment note: the default `cargo` here is 1.85 and cannot build the workspace (the lockfile needs ≥ 1.88); the
  Rust suite ran on `cargo +stable` (1.101). CI already tracks stable, so this is the sandbox, not the repository.

## Milestone 100 — A connector can curve; a student board is checked for the answer

Verified on 2027-01-02: **1443 web tests in 137 files** (tsc clean), 93 Python tests (1 skipped), all green.

- **ADR-148.** `ConnectorRoute` gains `'curve'`: the elbow's three stored points are joined by one quadratic `Q`, so the
  line bows towards the corner. The caption sits at `curveMidpoint` and the head follows `curveEndAngle`; the object
  tools' button now cycles straight → elbow → curve.
- `tests/connector-curve.test.ts` (5): the plan equals the elbow's box and points, the bow leaves the straight line, the
  tangent differs from the straight angle, the board renders a `connector-curve` path with `Q`, and the connector
  follows a move in every route.
- `tests/spoken-calculus.test.ts` now renders the **student board** after `lim x→0 sin(x)/x`: the header, the KaTeX line
  and the absence of LaTeX in any board object's text. That closes the audit list's "the limit's answer was never shown
  on a student screen" at the render level.

## Milestone 99 — A rational integrand is an HSC answer

Verified on 2027-01-02: **1437 web tests in 136 files** (tsc clean), 93 Python tests (1 skipped), all green.

- **ADR-147.** `engine/math/partial.ts` decomposes a rational integrand with exact `Frac` arithmetic: rational-root
  factorisation that repeats after every division (a zero root hides the rest), an irreducible-quadratic tail, one
  Gaussian elimination for the coefficients, and each term integrated to a log, a power or an arctan.
- `∫x/(1+x³)`, `∫(x+1)/(x²−3x+2)`, `∫1/(x²+4x+13)`, `∫(2x+3)/(x²+x+1)`, `∫1/(x³−x)`, `∫1/(x(x+1)²)`,
  `∫1/(x²+2)` and improper fractions like `∫(x²+1)/(x−1)` are answered offline. Refused: `1/(x²+1)²`, `1/(x²−2)`,
  `1/(x³+x+1)`, `√(1+x³)`.
- Surds are reduced and printed as surds (`√3·arctan((2x−1)√3/3)/3`, `√2·arctan(x√2/2)/2`), never as `8^{1/2}` or a
  decimal; a `½` power now prints as `\sqrt{…}`.
- Tests: `apps/web/tests/partial-fractions.test.ts` (10), and sixteen rational rows in
  `services/ai/tests/test_integral_parity.py`, each differentiated back by SymPy.

## Milestone 98 — The accessibility audit, and a card link that cannot be a script

Verified on 2027-01-02: **1427 web tests in 135 files** (tsc clean), 93 Python tests (1 skipped), all green.

- **ADR-146.** `apps/web/tests/a11y.test.ts` renders 21 panels with a real `Classroom` and fails on an unnamed
  button or link, an unlabelled field, an `<img>` without `alt`, or a positive `tabindex`. All 21 pass today, and a
  canary proves the checker catches deliberate breakage.
- **ADR-146 amendment.** The card-QR round trip test found that `withCode` appended a query to any string, so
  `javascript:alert(1)` became `javascript:alert(1)?code=ABCDEF`. It now refuses a non-http(s) base, and
  `rosterCardLink` returns null (the sheet prints the code without a QR).
- Tests: `tests/a11y.test.ts` (24 cases), `tests/roster-card-qr.test.ts` (3).

## Milestone 97 — The calculus a board writes, read literally

Verified on 2027-01-02: **1400 web tests in 133 files** (tsc clean), 93 Python tests (1 skipped) — all green.

- **ADR-145.** Integration by parts on the school table (`x^n e^{au}`, `x^n sin/cos au`, `x^n ln(ax)`), the
  `e^u sin u` / `e^u cos u` pair and `sin u cos u` by the double angle — all exact rationals, all differentiated
  back by SymPy in `services/ai/tests/test_integral_parity.py`.
- `x sin x`, `sin x`, `cos 2x` and the spoken function names are read as a board writes them; `sin x^2` is never
  re-bracketed by guess.
- `lim x→0 sin(x)/x` — the arrow-first form every board uses — parses, and `sin(x)/x`, `(1-cos x)/x²`,
  `(2x+1)/(3x-5)` at ∞ answer exactly.
- `differentiate x ln x` prints `ln x + 1`, not `ln x + x/x`; the activity line reads `∫ x e^x dx = x e^x - e^x + C`
  instead of LaTeX source.
- Tests: `apps/web/tests/by-parts.test.ts` (7), `apps/web/tests/spoken-calculus.test.ts` (6), plus the extended
  `tests/integral-parity.test.ts`… (see `services/ai/tests/test_integral_parity.py`).

## Milestone 96 — An inequality is drawn as a shaded half-plane

Verified on 2027-01-02: **1387 web tests in 131 files**, 93 Python tests (1 skipped), 91 Go tests, 65 Rust tests — all
green.

- **ADR-144.** `readInequality` reads `y <`, `y <=`, `y ≥`, `y =<` from a dictated line, `plotFunction` keeps the same
  sampled boundary curve and stores `inequality`, and `PlotBody` fills the half-plane with a translucent ink and dashes a
  strict boundary. "plot y < x^2 - 1" and "y ≤ 2x + 3 এর গ্রাফ আঁকো" both work; one undo removes the graph.
- A line whose left side is not `y` (`x < 3`) is refused with a bilingual reason rather than drawn wrongly.
- Tests: `apps/web/tests/inequality-graph.test.ts` (6 cases: the four operator spellings, the caption, the refusal, the
  spoken path with undo, and the rendered polygon — dashed for `<`, solid for `>=`).

## Milestone 95 — The HSC integrals, and the sign bug under them

Verified on 2027-01-02: **1381 web tests in 130 files**, **93 Python tests (1 skipped)**, 91 Go tests, 65 Rust tests —
all green.

- **ADR-143.** `∫ sec u`, `∫ csc u` and `∫ √(a²−u²)` are answered offline; `squareWithConstant` reports which side the
  constant is on, which fixes `∫ 1/(9−x²)` (it printed the reciprocal ratio, so its sign was wrong) and stops dropping
  the coefficient of `9 − 4x²` (`∫ 1/(9−4x²)` is now `(1/12) ln((2x+3)/(3−2x))`). `−a²−u²` is refused.
- **`services/ai/tests/test_integral_parity.py`** differentiates each offline antiderivative with SymPy and asserts the
  integrand comes back, plus an exact check at three points and the orientation test.
- Tests: `apps/web/tests/integral-table.test.ts` grew 4 cases (sec/csc at a linear rate, the semicircle, both
  orientations of the difference of squares, and the refusals).

## Milestone 94 — The first trigonometry identity, offline, and a Python suite that finally runs

Verified on 2027-01-02: **1377 web tests in 130 files**, **90 Python tests (1 skipped)**, 91 Go tests, 65 Rust tests —
all green. The Python suite had never run in this sandbox before; `pytest` and `sympy` were installed for it.

- **ADR-142.** `engine/math/trig.ts` answers `sin²x + cos²x = 1` (and `2sin²+2cos² = 2`), `1 − cos²x = sin²x`,
  `1 − sin²x = cos²x`, `sinx/cosx = tanx` and `tanx·cosx = sinx` from the exact tree; `simplifyExpression` falls back to
  it only when the polynomial parse throws, and rethrows the polynomial error when no identity applies, so anything
  else still escalates to SymPy. Bengali digits are folded first.
- **`services/ai/tests/test_trig_parity.py`**: SymPy confirms every offline identity, checks each one numerically at
  three angles, and records that a refused line is still legal mathematics.
- Tests: `apps/web/tests/trig.test.ts` (9 cases: the identities, refusals, nesting, Bengali digits, the `simplify` verb,
  and that a polynomial still goes through the polynomial path).

## Milestone 93 — A reissued code says why, in three languages

Verified on 2027-01-02 with the toolchains reinstalled in this sandbox: **1368 web tests in 129 files, 91 Go tests
(`go vet` clean), 65 Rust tests** — all green. Python could not run here (`pytest`/`sympy` absent).

- **ADR-141.** `rotate` accepts `reason`; Go (`roster.go`), Rust (`local_roster.rs`) and the browser (`src/roster.ts`)
  store `rotateReason` + `rotatedAt` on the entry, collapse whitespace and cap the note at 80 runes. `RosterPanel` has a
  reason select, shows the note beside the code and on the printed card, and bulk reissue writes one note for the class.
- Tests: Go `TestARotateReasonRidesOnTheCardAndSurvivesARestart` (a second `NewRosterAt` on the same data directory reads
  the note back) + `TestARotateReasonIsCappedAndStripped`; Rust `a_rotate_reason_rides_on_the_card_and_a_republish_keeps_it`
  + `a_rotate_reason_is_capped_and_stripped`; web `tests/roster.test.ts` (request body, stored roll, cap).

## Milestone 92 — A radix equation needs no Python

Verified on 2027-01-02: **1364 web tests in 129 files**, all green.

- **ADR-140.** `engine/math/radix.ts` solves `2^x = 8`, `3^(x+1) = 27`, `5^(2x) = 1/25`, `8 = 2^x`, `sqrt x = 5` and
  `x^(1/2) = 4` offline by matching the base; `solveEquation` asks it before the polynomial path. `2^x = 3` and
  `x^(3/2) = 8` still refuse and escalate, and the refusal is scoped to a matched shape so `x^2 − 5x + 6 = 0` still
  takes the polynomial path (a broad guard broke thirteen existing tests first).
- Five cases in `tests/radix.test.ts` (one of them through the maths-panel op).

## Milestone 91 — The integral table scales its constants

Verified on 2027-01-02: **1359 web tests in 128 files**, all green; Rust 94, Go 89, Python 86/1 unchanged.

- **ADR-139.** `squareWithConstant` reads `a²+u²`, `a²−u²` and `u²−a²`, so `∫1/(4+x²) = arctan(x/2)/2`,
  `∫1/(9+4x²) = arctan(2x/3)/6`, `∫1/√(9−x²) = arcsin(x/3)` and `∫1/(x²−4) = ln((x−2)/(x+2))/4` are answered with no
  sidecar. `∫sec u tan u = sec u` and `∫csc u cot u = −csc u` join the product branch. `1/(2+x²)` refuses.
- Five cases in `tests/integral-table.test.ts`; `tests/symbolic-calculus.test.ts` updated where it asserted that
  `1/(1−x²)` was refused.

## Milestone 90 — A 0/0 limit is answered offline, from its own series

Verified on 2027-01-02: **1354 web tests in 127 files**, all green; Rust 94, Go 89, Python 86/1 unchanged this round.

- **ADR-138.** `engine/math/limit-series.ts` expands an expression around the point as an exact `Frac` Laurent series
  and reads the constant term. `sin x/x → 1`, `tan x/x → 1`, `(1−cos x)/x² → 1/2`, `(e^x−1)/x → 1`,
  `ln(1+x)/x → 1`, `(√(1+x)−1)/x → 1/2`, `ln x/(x−1) → 1`, `x^(1/2) → 2` at 4 — all without the SymPy sidecar, which
  a fresh install does not start. `1/x` at 0, `cos x/x` at 0 and `sin x/x` at 1 still refuse and escalate.
- Twelve cases in `tests/limit-series.test.ts`, and `tests/limits.test.ts` updated where it asserted the old refusal.

## Milestone 89 — The teacher's microphone keeps its rate, and the two engines agree

Verified on 2027-01-02: **1342 web tests in 126 files** (all green, `session-store` included), **94 Rust workspace
tests**, **89 Go gateway tests**, **86 Python tests / 1 skipped**.

- **C++ decimation of the teacher's microphone** (ADR-136). `vclass_decimate()` box-averages an integer factor 2–8 in
  the same allocation-free kernel as the ADPCM and RMS loops; the relay accepts `x-vclass-rate: 32000|48000|64000` on
  `/audio` before the level scan and the encode, and `/api/health` advertises `audioRates`. The page sends its native
  samples only when the server advertises the rate (`supportedAudioRates()`, cached, 1.2 s timeout) and refuses 44.1 kHz,
  so a 48 kHz device does no JavaScript sample loop per block and an older server keeps the old path. Five Rust tests
  pin the decimation (a constant frame stays constant, a tone keeps its amplitude, a fractional rate is refused) and one
  pins the header.
- **One series sentence for both engines** (ADR-137). The SymPy sidecar now reads `"e^x to 5 terms"` (the string the page
  sends when it escalates), counts written terms like the page, and prints ascending with `+ …`. Two Python tests pin
  the sentence form, the `about x=1` point and the refusal of a missing count.

## Milestone 88 — The offline engine writes series, and the gateway has a ceiling

Verified on 2027-01-02: **1337 web tests in 126 files** (1328 green here; 9 `session-store` cases need a built Rust
server), **89 Go gateway tests** (`go vet` + `go test ./...` green), `tsc --noEmit` clean.

- **Maclaurin series without Python** (ADR-134). `engine/math/series.ts` writes `e^u`, `sin u`, `cos u`, `ln(1+u)` and
  `1/(1−u)` with exact fractions in ascending order, counts written terms, understands `to 5 terms`, `n=6`, `৪ পদ`, and
  refuses a shifted argument or a function outside the table. The verb is claimed before the plain expand verb, so
  `e^x এর ধারা` is an expansion and `বিস্তার করো x^2` stays a polynomial expansion.
- **More of the integral table** (ADR-134): `sin²u`, `cos²u`, `sec²u`, `csc²u`, `∫1/(1+u²)=arctan u`,
  `∫1/√(1−u²)=arcsin u`, including `1/(1+4x²)` through the perfect-square root.
- **A ceiling on the public gateway** (ADR-135): a per-client token bucket (120/s, burst 240, env-tunable, `0` off),
  keyed by the teacher token when present and the socket address otherwise, `X-Forwarded-For` ignored, the map capped at
  4096 clients and holding only a short token hash, `/api/gateway/health` exempt, a refusal is `429` + `Retry-After: 1`.
  Seven Go tests pin the burst, the refill, client isolation, the map ceiling, the key choice and the 429 body.

## Milestone 87 — The board's legibility is measured

Verified on 2027-01-02: **1324 web tests in 125 files**, `tsc --noEmit` clean, `vite build` green.

- **Palette in the engine, contrast in a test** (ADR-133). `engine/board-palette.ts` owns the four surfaces and
  `resolveInk` (the answer green is a role, not a colour); `engine/contrast.ts` is the WCAG 2.1 maths;
  `tests/board-contrast.test.ts` holds every ink/surface pair and every answer green at **AA or better** (white 14.7:1,
  black 11.3:1, green 9.5:1, navy 11.9:1 — the dark boards reach AAA).
- **`docs/06-delivery/accessibility.md`** states the measured table and lists honestly what has never been audited: no
  screen-reader run, no axe-core in CI, no keyboard path for drawing, no VPAT.

## Milestone 86 — A page is a picture, numbered

Verified on 2027-01-02: **1309 web tests in 124 files** (1300 green here; 9 `session-store` cases need a built Rust
server), `tsc --noEmit` clean, `vite build` green.

- **One PNG per page, with its number** (ADR-132). `pageSlice`/`pageLabel` in `engine/pages.ts`, `view`/`label` on
  `boardSvgMarkup`, and `downloadBoardPages` now let the page sorter's **🖼 প্রতি পাতা PNG** button save
  `v-class-page-1.png`, `-2`, … each carrying "পাতা n / N" in a corner pill that reads on a blackboard and on paper.
  The whole-board export is untouched when no view is passed, and a host without a 2D canvas throws instead of saving a
  blank page.
- **Four new web tests** pin the slice maths, the bilingual label, the corner caption and the "no canvas" refusal.

## Milestone 85 — The class book on the teacher's own server

Verified locally on 2027-01-02: **1304 web tests in 124 files** (1295 green here; the 9 `session-store` cases need a
built Rust server), **82 Go gateway tests** (`go vet` + `go test ./...` green with a local Go 1.24.6), `tsc --noEmit`
clean, `vite build` green, `check-free` and `check-languages` green.

- **The gateway keeps one class book per room** (ADR-131). `PUT`/`GET`/`DELETE /api/gateway/store/{room}` needs the
  teacher token, refuses anything that is not `{app:'v-class', version:1, exportedAt, sessions[]}`, caps a book at 8 MB
  and snapshots it to `<data>/store/<room>.json` with an atomic write; a restart reads the books back, and a room with no
  book answers 404. Five Go tests cover the teacher gate, the shape refusals, the per-room books, the restart and the cap.
- **The Lesson menu carries it**: ☁ সার্ভারে রাখুন · Save to server, ☁ সার্ভার থেকে নিন · From server and ☁ মুছুন · Clear
  server, built on `cloud-store.ts` (9 tests). A server with no store — the LAN Rust server, the packed copy — answers
  404/405 and the panel says "this class has no server store" instead of failing.
- **Toolchains**: this container had no `cargo`, `go` or `sympy`; a throwaway Go 1.24.6 (`~/.local/go`) and Rust 1.101
  (`~/.cargo`) install now let the Go and Rust suites run here, and `AGENTS.md` says where they are.

**Not verified.** A real gateway process with `--data` on a VPS, a browser talking to it over TLS, and two devices in
different places swapping a lesson. The copy is one JSON file per room on one gateway's disk: not a live sync, not a
fleet store, and the student share ticket can never read it.

## Milestone 84 — The maths table takes a 0/0 limit, tan/cot and an infinite series

Verified locally on 2027-01-02: **1295 web tests in 123 files** (1286 green here; the 9 `session-store` cases need a
built Rust server), `tsc --noEmit` clean, `vite build` green, `check-free` and `check-languages` green.

- **A 0/0 limit is cancelled, not refused** (ADR-130). The expression is read as a pair of polynomials and, while both
  sides vanish at the point, each is divided by `x − a` with synthetic division on exact coefficients: `(x²−1)/(x−1) @ 1`
  is 2, `(x²−9)/(x²−x−6) @ 3` is `6/5`, `x²/x @ 0` is 0, and the board prints the `0/0` line, the cancelled fraction and
  the value. A non-polynomial pair (`sin(x)/x`), a fractional power, a form that stays 0/0, and a plain `1/x @ 0` are
  still refused — the last one has nothing to cancel.
- **`∫tan u du = −ln(cos u)/a` and `∫cot u du = ln(sin u)/a`** join the integral table; the note says the modulus is not
  in the tree, so the board prints the plain logarithm.
- **A geometric series sums to infinity** (`gp-inf:a=…,r=…`): `a/(1−r)` when `|r| < 1`, and `অসীমে বিচ্যুত · diverges`
  otherwise — never a number for a divergent series. `fields`/`parseFields` read `r=1/2` as a fraction, so a teacher can
  say a ratio the way it is written.

**Not verified.** Nothing here was compared against a textbook key or a real class; the tests pin the identities, the
refusals and the spoken sentence, not a pupil's answer sheet.

## Milestone 83 — A card that joins and names the child

Verified locally on 2027-01-02: **1283 web tests in 123 files** (1274 green here; the 9 `session-store` cases need a
built Rust server), `tsc --noEmit` clean, `vite build` green, `check-free` and `check-languages` green.

- **The card sheet's QR joins and names** (ADR-129). `rosterCardLink` puts the child's six-character code in the class
  link's **query**; `parseShareTarget` re-applies it after rebuilding the link, and it accepts only exactly six characters
  of the roll alphabet — `normaliseCode` alone would have taken a seven-character prefix and named the wrong child.
- **One scan, one name.** `StudentView` hands the query's `code` to `JoinCard`, which claims it **once** and only while
  the device has no name for that class, so opening a friend's card never renames a device that already has one. A code
  that is not on the roll says `কোডটি মেলেনি` instead of writing a name (4 new `join-card` tests).
- **The QR points at a real class.** `SharePanel` remembers the link it made (`vclass.sharelink.v1`, a 24-hour window);
  the card sheet builds QRs from it and, with no remembered link, prints codes with a bilingual "make a share link first"
  instead of encoding yesterday's room.
- **Reissue the whole class** (`rotateEveryRosterCode`): one rotate call per student, in roll order, stopping at the first
  refusal with `{roster, done, error}` and saying how many codes really changed. No bulk endpoint was added.

**Not verified.** A printed sheet that is actually scanned by a phone camera, and a reissue across a class of thirty
real devices — the tests drive the link builder, the scan reader and the claim, not a camera.

## Milestone 82 — The offline engine takes a limit

Verified locally on 2027-01-02: **1268 web tests in 122 files** (1259 green here; the 9 `session-store` cases need a
built Rust server), 77 Go gateway tests, 88 Rust workspace tests, `tsc --noEmit` clean, `vite build` green,
`check-free` and `check-languages` green.

- **A limit is answered without Python** (ADR-128). `engine/math/limits.ts` substitutes exactly at a point
  (`x^2 + 1` at `-1/2` → `5/4`, `(x+1)/(x-1)` at 3 → `2`) and compares degrees at ±∞ (`1/x` → `0`,
  `(2x²+1)/(x²-3)` → `2`, `x³/x²` → `∞`, the same at `-∞` → `-∞`, `x²-3x` at `-∞` → `∞`). Before this, every limit
  was handed to the SymPy sidecar.
- **It refuses what it cannot do exactly**: a divisor that is zero at the point (`x^2/x @ 0`, `1/x @ 0`), a
  fractional power, π/e, and any `fn` node (`sin(x)/x @ 0`, `ln(x) @ 1`) answer a bilingual "SymPy লাগবে" and
  `runMathActionWithAi` escalates. No decimal is ever written for a case the engine does not own.
- **A teacher can say it three ways** — "x^2 + 1 এর লিমিট x = 2", "limit of x^2/x as x tends to infinity",
  "1/x এর সীমা x → 0" — and the answer script opens with `\lim_{x \to 2}`. The intent claims the sentence **only**
  when a point is found, so "এর সীমা" in ordinary prose is still prose (tested).
- **A bug found on the way**: `symbolic.ts`'s `constantValue` threw "negative exponent is not supported in this build"
  while printing `x^(1/2)`, because it called `Frac.pow(-1)`. It now answers `null` and the fraction prints.

**Not verified.** A real classroom sentence ("এই রাশিটির সীমা নির্ণয় করো যখন x দুইয়ের দিকে যায়" is not a form the
reader accepts), and the write path of a limit answer on a student device — the tests exercise the engine and the
intent, not a live SSE session.

> **Milestone numbering.** This file carries two series: the newest entries at the top run 81 → 71, and an older
> block below them runs 87 → 59, so a number can appear twice (76–80 do). Read the date and the heading, not the
> number, and add a new milestone **at the top** with the next number in the top series. Renumbering the whole file
> would rewrite 40 headings and every cross-reference, so it has not been done.

## Milestone 81 — A code can be reissued, and a roll edit keeps the class's cards

Verified locally on 2027-01-02: **1250 web tests in 121 files** (1241 green here; the 9 `session-store` cases need a
built Rust server), **77 Go gateway tests** (`go test ./...`, `go vet` clean), **88 Rust workspace tests**
(`cargo +stable test`), `tsc --noEmit` clean, `vite build` green, `check-free` and `check-languages` green.

- **A re-publish keeps the codes of the children who stay** (ADR-127). Both writers (`Roster.publish` in Go,
  `LocalRoster::publish` in Rust) match a name against the roll already stored, case-insensitively, and keep that
  entry's id and code; only a new name is minted. Measured: publish `রহিম, করিম, জবা` → republish `রহিম, জবা, নতুন`
  leaves `রহিম` and `জবা` on their old codes, gives `নতুন` a fresh one, and the removed child's code answers 404 on
  `/join`. Before this, a single removal re-minted every code in the class.
- **`POST /api/gateway/roster/{room}/rotate`** reissues one student's code: teacher token only, id and roll number
  kept, 404 for a room with no roll and for a name that is not on it. The gateway and the Rust LAN server answer the
  same route, so a LAN class can retire a code too.
- **The token carries the code** — `HMAC(secret, room|id|code)` instead of `room|id` — so a reissue is a revocation:
  the old code stops joining *and* the token minted from it stops naming anybody. Measured in Go: after a rotate the
  old token's `/attendance/…/present` answers 401; in Rust `name_for` with the old token errors.
- **The panel**: every row of `RosterPanel` now carries 🔄 (reissue, asks the server) and ✕ (remove, publishes the
  shorter list); the last name cannot be removed, because a roll with no names is refused.

**Also this milestone: a card sheet.** **🎫 কোডপত্র · Card sheet** in `RosterPanel` prints one card per student (roll,
name, code) through `printPageNative`, with `@media print` CSS that hides the rest of the page, so a teacher on an
Android tablet can hand out codes with no desktop and no CSV step.

**Not verified.** A reissue on a real class of thirty devices (the tests use two students), and a phone that holds an
identity when its code is reissued — it keeps its stored token, so the next write answers 401 and the student has to
join with the new code; the panel says so in the hint, but no real device walked that path.

## Milestone 80 — A connector turns a corner, a cubic answers itself, and a logo fills a shape

Verified locally on 2027-01-02: **1246 web tests in 121 files** (1237 green here; the 9 `session-store` cases need a
built Rust server), `tsc --noEmit` clean, `vite build` green, `check-free` and `check-languages` green.

- **A connector can turn a corner and carry a caption** (`engine/connectors.ts`, `Board.setConnectorRoute`/
  `setConnectorCaption`, `BoardLayer`'s `ConnectorBody`, `ObjectTools`, ADR-124). An elbow is two right-angled
  segments in an axis-aligned box with `rotation: 0`, and its polyline is stored **normalised 0..1** on the object,
  so the painter needs no engine call and `refreshConnectors` re-aims it after a move like any straight arrow.
  Measured: `elbowPlan` between `(0,0,100,100)` and `(400,300,100,100)` leaves at x=100 and arrives at x=400 with one
  right angle; moving the second box by 400 changes the stored points and leaves `rotation` at 0; straighten → undo
  returns `route: 'straight'` and `points: null`.
- **A cubic with no rational root is answered offline** (`engine/math/cubic.ts`, `solver.ts`, ADR-125). Depress,
  discriminant as a `Frac`, Cardano or the trigonometric form, Newton polish, then the root is **substituted back**
  twice (unrounded and at the printed 6 places) before it is written. Measured: `x³ + x + 1 = 0` → `x = -0.682328`
  (residual 3e-8) with a Cardano step; `x³ - 3x + 1 = 0` → `-1.879385, 0.347296, 1.532089` with the trigonometric
  step; `t³ - 3t + 2` gives the double root once. The exact surds are still SymPy's, and the last line says the
  answer is rounded.
- **A local SVG fills a shape** (`engine/svg-fill.ts`, `Classroom.fillShape`, ADR-126): a plain or base64 SVG under
  400 KB is checked for `<script`, `<foreignObject`, `<iframe`, `on…=` handlers, `javascript:` and an outside
  `href`, then **re-encoded** as a clean `data:image/svg+xml,` URL. A scripted SVG is refused and the shape stays
  empty. It is a check, not a full sanitiser, and the file never leaves the device.
- **Docs**: ADR-124/125/126, the parity matrix's two stale rows (cubic escalation; "PDF text cannot be selected in
  place", which ADR-100 had already changed), AGENTS.md, `KNOWN_LIMITATIONS.md` and the README test table.

**Not verified.** An elbow drawn on a real board with a third object between the two ends (it is one turn, not a
router), a cubic whose coefficients are so close to a triple root that the substitution check refuses it (the path is
written and tested at the unit level, no classroom case is), and an SVG produced by a real drawing tool (the tests use
small hand-written ones).

## Milestone 79 — a page that moves, a capital that is read, and a die that tumbles

Verified locally on 2027-01-02: **1216 web tests in 118 files** (9 `session-store` cases skipped without a built Rust
server; 1216 green here), `tsc --noEmit` clean.

- **Pages can be dragged and deleted** (`engine/pages.ts`, `Classroom.movePage`/`deletePage`, `PageSorterPanel`,
  ADR-121): `movePagePlan` reorders the page blocks and answers a shift per object, so dragging page four to the first
  row is one `updateMany` and one undo step. `deletePage` erases the page, drops its two seams and pulls the pages
  below up, also in one step, and refuses the only page. Because seams are not part of the board history, a
  `{depth, before, after}` journal plus the new `Board.historyDepth` make undo and redo restore the seams they belong
  to — measured: move → undo returns `pageBreaks` to `[720]` and every block to its old y; delete → undo → redo walks
  the seams `[] ↔ [720, 1250]`.
- **A hand-written capital is read** (`engine/handwriting.ts`, ADR-122): `pickGlyph` is shared, `recogniseLetter`
  carries 26 built-in capitals in an alphabet of their own, `Classroom.readLetter` swaps the chalk for the letter in
  one history entry, and `ObjectTools` gained **🅰 অক্ষর পড়ো · Read letter** plus capitals in the teach picker.
  Measured on synthetic strokes: a ring scores `O` 0.069 against `C` 0.089, a `V` 0.049 against `W` 0.069, a `K` 0.020
  against `R` 0.044. Real hands are not measured.
- **The die tumbles** (`engine/manipulatives.ts`, ADR-123): `rollFrames`/`spinFaces` give the frames and
  `diceRandom`/`spinRandom` make the builder write the face the class watched, so the board can never disagree with
  the animation. The panel plays ~1 s of frames, disables both buttons, clears timers on unmount, and drops the shake
  under `prefers-reduced-motion`.
- **Docs corrected**: AGENTS.md and `apps/web/README.md` carry the real test counts (1216 / 118), `KNOWN_LIMITATIONS`
  no longer says PDF text selection is absent (ADR-100), and the parity matrix gained rows for handwriting, pages and
  manipulatives.

## Milestone 78 — hand-written digits, and a roll for the LAN class

Verified locally on 2027-01-01: **1205 web tests in 118 files**, `tsc --noEmit` clean, **54 Rust tests**
(`cargo test -p vclass-server`, including 6 new roll cases), free-only and language gates green.

- **Hand-written digit** (`engine/handwriting.ts`, ADR-119): $P point-cloud recognition of 0–9 over the built-in
  templates plus whatever this device was taught. `Classroom.readHandwriting` swaps the chalk for a Bengali digit in one
  history entry (one undo restores the ink), `teachHandwriting` stores the teacher's own stroke, and the object tools
  carry **✍ অঙ্ক পড়ো · Read digit** and **✎ শেখাও · Teach…**. It refuses an ambiguous stroke instead of guessing.
  Measured on synthetic strokes: `8` scores 8:0.025 against 0:0.067, `4` 4:0.013 against 8:0.108. Real handwriting is
  not measured — this is a single-digit teacher aid, not handwriting recognition.
- **The offline class has a roll** (`crates/vclass-server/src/local_roster.rs`, ADR-120): the Rust server answers the
  gateway's own `/api/gateway/roster/{room}` contract with six-character codes (voice-readable alphabet), an
  HMAC-SHA256 student token, a secret at `<data>.roster-secret` and a snapshot at `<data>.roster`. Check-in, quiz
  answer and homework paper all take their name from the token, and refuse a tokenless write in a room that has a roll.
  The web app needed no change — it already spoke that path.

## Milestone 77 — the gradebook panel, and a token that survives a restart

Verified locally on 2027-01-01: **1191 web tests in 117 files**, `tsc --noEmit` clean, `go build`/`go vet`/`go test`
green in `services/gateway` (including the restart case).

- **Gradebook panel** (`components/GradebookPanel.tsx`, ADR-118): one row per roll entry — roll number, name,
  present/absent, mean quiz percentage, homework count, overall — with a class average and a CSV. It reads the class
  mark sheet through `gradebookInputFromMarks`, and an unknown roll state is not counted as absent.
- **The student token survives a restart** (`Roster.loadSecret`): the signing key is `<data>/student-secret`
  (32 bytes, `0600`, atomic write), so a restart no longer logs the class out.
- **Docs corrected**: the parity matrix now carries the identity rows, the teacher-voice row states that the offline
  Bengali model is a build artefact, and the stale `1014 tests` line in AGENTS.md is gone.

## Milestone 76 — the roll on the gateway, and a student token

Verified locally on 2027-01-01: **1188 web tests in 117 files**, `tsc --noEmit` clean, `go test ./...` in
`services/gateway` green (including 7 new roll cases), `go vet` clean.

- **Gateway roll** (`services/gateway/roster.go`, ADR-117): the teacher publishes the names once and the gateway
  mints the codes, refuses a repeated name with 409, and answers a join with `{studentId, name, token}` and nothing
  else. The token is an HMAC of room and student id, so no session store is needed.
- **One rule for every student write** (`Roster.nameFor`): with a roll, the register check-in, the quiz answer and
  the homework submission take the name from the token and answer **401** without one; without a roll they keep the
  old typed-name path, so an existing class is not locked out.
- **The web app uses it** (`publishRosterToGateway`, `joinViaGateway`, `studentToken`): the panel publishes when a
  room is configured, the join card asks the gateway first, and the check-in carries `x-vclass-student`.

Not claimed: a code is a bearer secret and the roll is per gateway, so this is a classroom identity, not an account
or a gradebook of record.

## Milestone 75 — a class roll, join codes and a gradebook

Verified locally on 2027-01-01: **1185 web tests in 117 files**, `tsc --noEmit` clean.

- **Class roll + join codes** (`src/roster.ts`, `RosterPanel`, `JoinCard`, ADR-116): the teacher types the names
  once, gets a numbered roll with a six-character code per student (no `0/O/1/I/L`), a repeated name is refused
  instead of merged, and the roll downloads as CSV. A student types the code once and the device remembers the name
  for the check-in and every later form.
- **Gradebook** (`src/gradebook.ts`): one row per student — present/absent, mean quiz percentage, homework count,
  and the mean of the parts that exist — joined on `studentId` first and the roll name second, with a CSV export
  and a class average.

Not claimed: this is a classroom key, not authentication. The roll lives in the teacher's browser and the gateway
still stores self-declared names, so it is not attendance evidence, proctoring or a gradebook of record until the
roster and a signed student token exist on the server.

## Milestone 74 — connectors, shape fill, manipulatives and a speech-report command

Verified locally on 2027-01-01: **1172 web tests in 116 files**, `tsc --noEmit` clean, **40 Python tests / 1
skipped** in the offline subset (`report`, `benchmark`, `corpus`, `asr`, `science`; the SymPy/FastAPI modules need
`sympy`/`fastapi` installed), `scripts/check-languages.mjs` and `scripts/check-free.mjs` both pass.

- **Connectors** (ADR-112): select exactly two blocks, press `⟶ জোড়ো · Connect`, and the arrow keeps its ends on
  them. Move a box and the arrow re-aims inside the same undo step; erase an end and it stays as a plain arrow.
- **Manipulatives** (ADR-113): `🎲 উপকরণ · Manipulatives` panel — dice (1–6, shows faces + total), a spinner with
  editable faces, a fraction bar (2–12 parts) and a clock at any time with Bengali numerals. Each is ordinary
  objects in one undo step.
- **Shape image fill** (ADR-115): select a shape, press `🖼 ছবি ভরো · Fill`, and a local picture is clipped to the
  outline (ellipse / triangle / rounded rect). Same validation as any image: local PNG/JPEG/WebP, under 3 MB.
- **Bengali speech report** (ADR-114): `python -m vclass_ai.report --audio-dir lessons/ --model models/asr-bn
  --min-hours 0.25 --out report.md` pairs each `lesson.wav` with its `lesson.txt`, transcribes, scores a
  length-weighted WER/CER, applies the published gate and writes the report. Still **no measured WER**: no audio
  exists in the repository.

## Milestone 73 — a block can be read out loud

Verified locally on 2027-01-01: **1151 web tests in 114 files**, `tsc --noEmit` clean.

- **Read aloud** (`engine/read-aloud.ts`, `ObjectTools`, ADR-111): select a block and press `🔊 পড়ো · Read`; the
  host voice reads it at 0.65×–1.2×, LaTeX commands are dropped so the digits survive, erased and empty blocks are
  skipped, and a device with no voice says so. Offline and free, but it is the OS voice — Bengali quality depends
  on the installed voice pack, and nothing is spoken automatically.

## Milestone 72 — the lesson has pages

Verified locally on 2027-01-01: **1145 web tests in 113 files**, `tsc --noEmit` clean.

- **Pages over the scrolling board** (`engine/pages.ts`, `Classroom.pageBreaks`, `PageSorterPanel`, ADR-110): the
  header panel's `📑 পাতা · Pages` shows one thumbnail per page with a tap-to-jump, `↑` swaps a page with the one
  above it (one undo), `✕` drops the seam, and `＋ পাতা · New page` cuts at the end of the writing. Seams are
  drawn dashed and numbered on the teacher's board and saved with the class; a student screen shows the lesson,
  not the teacher's working seams.

Not claimed: reordering is an adjacent swap rather than drag-and-drop, and a page is not a separate scroll
surface — the board stays one tall page underneath.

## Milestone 71 — nested groups, several rooms, a question bank and a recording shelf

Verified locally on 2027-01-01 and in CI (`verify`, `android`, `security`, `release-unix` green on `f087c2bd`):
**1133 web tests in 112 files**, `tsc --noEmit` clean, `vite build` clean.

- **Groups nest** (`Board.topGroup`, `Board.groupMembers`, `Board.ungroup`): grouping a selection that already
  holds groups adds a level (`g2/g1`) instead of flattening it, a click chooses the outermost group, one ungroup
  peels one level, and `Board.nextGroupId` scans the paths so a reloaded class cannot reuse an id. A lasso
  selection turns as one block through the existing rotate handle.
- **One window, several rooms** (`engine/rooms.ts`, `Classroom.switchRoom`, `RoomSwitcher`): each room's class is
  kept in this browser; switching saves the open board, loads the target room and points the relay at it.
- **Question bank and essay scaffold** (`engine/question-bank.ts`, `QuestionBankPanel`, `Classroom.writeSheet`): a
  deterministic paper up to a marks target, the three NCTB essay parts, a CSV export, and one undo per sheet.
- **Recording shelf** (`?view=recordings`): every recording the room's server holds, with a player, a
  `saveBlob` download and a confirm-guarded delete.
- **PPTX SmartArt** (`src/smartart-import.ts`): a diagram's points are read in document order and drawn as a
  numbered stack; shape fidelity is explicitly not claimed.

Known limits that remain: a SmartArt layout is not reproduced, the recording shelf needs a reachable classroom
server, and a tab still publishes one room at a time.

# V-Class — Project Status

Updated: 2027-01-01 (milestone 87: the board fan-out is measured, 1000 viewers p99 8.3 ms, nothing dropped)
Repository: https://github.com/shahrukh275/V-class · Branch: `main`

## Milestone 87 — the board's fan-out is measured, not assumed (2027-01-01)

- **`services/gateway/cmd/loadtest`** — a Go tool that creates a real share, opens N real SSE streams with
  the ticket cookie, publishes stamped snapshots through the real teacher token and prints the percentile
  latency of the whole path (publish, fan out, parse). It is the first answer to "can 100 students follow
  one board?" that is a measurement rather than a target.
- **Measured here on one shard, loopback, 20 snapshots per size:** 100 viewers **p50 1.06 ms / p99 1.82 ms**,
  300 gives 2.14 / 5.22, 500 gives 3.06 / 5.76, 1000 gives **5.42 / 8.28 ms**, and **0 dropped snapshots at
  every size**. 1000 streams opened in 1.1 s.
- **The claim is scoped on purpose.** This is the board, the quiz, the register and the feed: the SSE path.
  WebRTC camera/microphone traffic is a different path and still has no load test, so the docs no longer say
  "100 students on video"; they say the board scales and the media tier is unmeasured.
- **CI job `load`** builds the release server, starts a real classroom and fails the build if a 100-viewer
  run drops a snapshot, so the number cannot rot silently.
- Verified: `gofmt`/`go vet`/`go build`/`go test ./...` clean (61 gateway tests) and the four runs above.

## Milestone 77 — the online gateway derives the same mark sheet (2027-01-01)

- **`services/gateway/marks.go`** — `/api/gateway/marks/{room}` (`GET` the sheet, `POST` the rubric) and
  `/csv`, answering the **same JSON shape** as the Rust LAN server, so `apps/web/src/marks.ts` and
  `MarkSheetPanel` work against either server without a branch. It stores only the rubric (`<data>/marks.json`,
  atomic write, read on start-up) and derives every row per request.
- **Read accessors, not shared structs:** `Register.rollCopy`, `Homework.assignments` and
  `Assessment.tally` each copy their book under their own lock, so the derivation never holds two books at
  once and cannot deadlock. `tally` recomputes correctness from the paper (`findQuestion`), because an
  `Answer` does not carry a `Correct` field.
- **`buildSheet` is the only place the rule lives** — the same rule the Rust module argues: a category the
  room set carries its weight even when a student did nothing, a category the room never set carries none, a
  name with no work has no mark (nil, and an empty CSV cell, not a zero). Weights over 100, a pass mark over
  100 and two zero weights are refused with 400.
- **Verified live through a real gateway in front of a real Rust shard** (`routes.json`, teacher token
  `teacher-gw-test`): opened a roll, checked Rahim in, marked Karim absent, set two assignments (Rahim
  handed in both, one ticked), published a two-question quiz (Rahim 2/2, Karim nothing) → sheet
  `Rahim 100%/50% = 75 ✓`, `Karim 0/0 = 0 ✗`, `class {students:2, present:1}`; a request without the teacher
  token is 401; the rubric 70/30 pass 50 gives Rahim 85 and **survived a gateway restart** (`marks.json`).
- **Verified by tests:** 6 Go cases (the full derivation through the HTTP surface, a category the room never
  set, a name with no work, the teacher-only rubric with its refusals, the CSV, and the rubric surviving a
  restart). `gofmt`/`go vet` clean, `go test ./...` green.

## Milestone 76 — one mark sheet, derived from three books (2027-01-01)

- **`crates/vclass-server/src/local_marks.rs`** — `/api/gateway/marks/{room}` (`GET` the sheet, `POST` the
  rubric) and `/api/gateway/marks/{room}/csv`. It stores only the rubric; the rows are derived per request
  from the register (`local_register`), the homework book (`local_homework`) and the live quiz
  (`local_assessment`, which now hands out a per-name `QuizTally`). The three books are locked one at a time
  and copied out, so no combination of them can deadlock.
- **The rules, argued in the module and pinned by tests:** a category the room set carries its weight even
  when a student did nothing — skipping every assignment must cost marks, or the teacher's tick means
  nothing. A category the room never set (`of == 0`) carries no weight. A name with neither has **no mark**
  (`total: null`), which is different from a mark of zero. The pass mark is inclusive.
- **`apps/web/src/marks.ts` + `MarkSheetPanel`** — rubric inputs with a live preview (`weightedTotal` mirrors
  the server rule so the teacher sees the effect of a weight before saving), the sheet as a table, refresh,
  and the CSV through `saveBlob` so the APK writes it to `Downloads/V-Class`. The panel says so honestly
  when the server in front does not answer a mark sheet.
- **The panel gate was the real defect.** `AttendancePanel` asked `gatewayAvailable()`, which is false on a
  LAN server, so the register the server *does* answer never appeared. Attendance and the mark sheet now ask
  `attendanceAvailable()`/`marksAvailable()`, which read the features the local server advertises in
  `/api/gateway/health` (`assessment, assignments, feed, attendance, marks`). `HandsPanel`/`StudentHand` keep
  `gatewayAvailable()` because there `false` selects the relay endpoint.
- **Verified live** on the debug server, one room, two names: published a 4-question quiz (Rahim 4/4, Karim
  0/2), set two assignments (Rahim handed in both and one was ticked, Karim one), then read
  `/api/gateway/marks/{room}`: Rahim `100% quiz / 50% homework → 75 ✓`, Karim `0/0 → 0 ✗`, roll states
  `present`/`absent`; CSV matched. Changed the rubric to 70/30 pass 50 → Rahim 85 ✓, and the rubric survived
  a server restart (`<data>.marks.json`). A request from the machine's LAN address is 401 for both the roll
  and the mark sheet, with or without a student ticket — the loopback-only teacher rule holds.
- **Verified in the browser** (built bundle on the LAN server): the teacher's panel grid shows the roll
  (`Rahim Uddin ✓`, `Karim ✗`, 1/2 present) and the mark sheet table with the average, both with no gateway
  at all.
- **Verified by tests:** 4 Rust cases for the derivation (no work → no mark, weights, an unknown name, a
  rubric that refuses impossible weights) and 5 web cases for the preview; **1021 web tests in 95 files**,
  **72 Rust workspace tests** (41 in the server), `tsc` and the build clean.

## Milestone 75 — the roll call works with no gateway (2027-01-01)

- **`crates/vclass-server/src/local_register.rs`** answers the gateway's whole attendance contract on the
  LAN server: `GET` the roll, `POST` opens it, `DELETE` closes it, a student posts `/present` with the room's
  share ticket, the teacher posts `/mark`, `GET /status` is counts only (no names, share ticket required),
  and `GET /csv` is the sheet. Because the shape is the gateway's, `attendance.ts`, `AttendancePanel` and
  `StudentCheckIn` work offline with no client change — the panel simply stops finding nothing.
- **Rules kept from the gateway:** a check-in into a closed roll is 409 (a reload cannot make a student
  believe they were recorded), a name the teacher types that never checked in is written with `firstAt = 0`,
  names are collapsed and capped at 64 characters, 200 names per room, and `--data` snapshots to
  `<data>.register.json`.
- **Verified live** on the debug server: opened the roll with the teacher token, took a share ticket, checked
  in `  Rahim   Uddin ` (stored as `Rahim Uddin`) and `Karim`, marked Karim absent, read the CSV, killed and
  restarted the server on the same `--data` file and read the same roll back (`checked` flags intact).
  The roll itself is 401 without the teacher token; `/status` is 401 without a share ticket.
- **Verified by tests:** 4 new cases in `local_register` (name rule, present-first order, unknown room,
  a saved file with an invalid room and a blank name) — **68 Rust workspace tests** (37 in the server).

## Milestone 74 — a band can add, and a block turns (2027-01-01)

- **A rubber band adds with Shift** (ADR-095). `BoardLayer` records `e.shiftKey` as the band starts (the
  release path carries no event) and hands `onSelectRect(rect, additive)` upwards;
  `Classroom.selectInRect(rect, true)` unions the hit list with what was already chosen, so a teacher can
  take three lines and then a fourth without losing the first three. Without Shift the band replaces the
  selection, which is what a plain drag must do; a paragraph that is only partly covered is still split so
  single lines can be chosen.
- **The rotate handle works on a block.** It paints whenever anything is chosen, draws a dashed bounding
  box around a multi-selection, and on a group reports a **delta** (`onRotateBy`), which
  `Classroom.rotateSelectionBy` applies to every chosen object — a line already tilted 20° stays tilted 20°
  inside the turned block, instead of every object snapping to one absolute angle. The 0/360 seam is
  handled so a drag past the top does not flip the block backwards, and one drag is one undo step. A single
  object still turns to the absolute pointer angle.
- **Verified**: **1021 web tests in 95 files** (`board.test.ts` covers the additive band, the delta turn,
  the wrap and the single undo; `board-tools.test.ts` checks the handle and its box in the DOM),
  `tsc --noEmit` and `vite build` clean.

## Milestone 73 — a phone joins by scanning, and a photo loses its metadata (2027-01-01)

- **`?view=join` is the phone's entry page** (`views/JoinView.tsx`). It scans the teacher's QR with the
  browser's own barcode API where one exists (Chrome and the Android WebView), and pastes the link
  everywhere else, so nothing is downloaded and the page works with no internet. The teacher's share
  panel now names that address next to the QR.
- **A scanned code is untrusted input** (`engine/scan.ts`). The room and the share id are validated and
  the student URL is rebuilt with `serverShareLink`; `javascript:`, `data:` and `file:` codes are refused,
  as is any `relay` that is not http(s). A code can choose which classroom is joined, never what runs.
  Verified in the browser: a pasted partial link became
  `?view=student&room=l9&relay=…%23s=a1b2c3d4e5f60718`, and a fabricated share id was refused by the
  student page ("this link does not belong to this classroom").
- **A picture is redrawn before it is uploaded** (`engine/photo.ts`). Decode → 1600 px → re-encode (JPEG,
  WebP stays WebP) strips GPS, device model and timestamp, and turns a 7 MB phone photo into a few
  hundred KB, so the 5 MB feed cap stops rejecting the photos the feature exists for. `fileAllowed` now
  caps a picture at 25 MB and a PDF at 5 MB, and an image the browser cannot decode is sent untouched
  rather than lost. The upload endpoint does not re-encode — the honest claim is "the app does not upload
  metadata" (ADR-094).
- **Verified**: **1021 web tests in 95 files**, `tsc --noEmit` and `vite build` clean, `?view=join`
  rendered and driven in a real browser. The Rust build for this milestone was not re-run here (no
  toolchain in this session); nothing under `crates/` changed.

## Milestone 72 — homework and the class feed run on the LAN server (2027-01-01)

- **Offline homework.** `crates/vclass-server/src/local_homework.rs` answers the gateway's
  `/api/gateway/assignments/{room}` contract on the local server: the teacher sets, lists and closes an
  assignment, the room's share ticket reads the open sheet and hands one in, and the teacher ticks a
  paper as read and downloads the CSV. A second answer from one name replaces the first, a closed or
  past-due assignment is not offered (409 on a late answer), and no score is stored. With `--data` the
  book snapshots to `<data>.homework.json`.
- **Offline class feed.** `local_feed.rs` answers `/api/gateway/room/{room}/{feed,inbox,upload,file}`:
  teacher messages/links/PDF/images to the room, private student messages and paper photos, and a
  teacher-only inbox. Uploads are decided by magic bytes (`%PDF-`, PNG, JPEG, WebP) and capped at 5 MB
  per file, 100 files / 64 MB per room and 256 MB per classroom. With `--data` the feed snapshots to
  `<data>.feed/feed.json` + `<data>.feed/feed-files/{room}/`.
- **Capability, not guesswork.** `/api/gateway/health` now advertises `assessment`, `assignments` and
  `feed`; `assessment.ts` gained `homeworkAvailable()`/`feedAvailable()` and the four panels ask for the
  feature they need, so a LAN class sees them and an older server keeps them closed.
- **The local teacher check follows the store.** `local_assessment.rs` now accepts `may_write` (token,
  or loopback peer from the same origin), so publishing a quiz from the app window the server opens no
  longer needs the printed token pasted into the URL; a LAN peer still does.
- **A malicious PDF cannot run script** (ADR-093). `security.yml` was red on GHSA-wgrm-67xf-hhpq in the
  pinned `pdfjs-dist` 2.16 (high: a crafted PDF's font matrix was evaluated). `pdfPageImages` now loads
  every document with `isEvalSupported: false`, a test fails if that option disappears, and
  `scripts/check-npm-audit.mjs` replaces the raw `npm audit` step: an exception needs a reason, the
  mitigation text in the source and an expiry, and a stale exception fails the build too.
- **Verified against the real Rust server:** create → list → open → submit → replacement → check → CSV →
  close → 409 on a late answer; a teacher message, a private student message that stayed out of the
  public feed, a PNG upload whose downloaded bytes matched, and a 400 for a bad kind or a
  `javascript:` link. After a restart the assignment, its answer, the posts and the file were all still
  there. **72 Rust workspace tests** (41 in the server), **1021 web tests in 95 files**, `tsc --noEmit`
  and `vite build` clean.

## Milestone 71 — polynomial calculus, a full-board student view and PDF pages on Android (2026-12-30)

- **Offline calculus.** `engine/math/calculus.ts` differentiates and integrates polynomials exactly with
  `Frac`; `differentiate` / `integrate` / `অবকলন` / `সমাকলন` route to the local engine in bn/en/mixed.
  Trigonometry, limits and series still need the optional SymPy sidecar.
- **Full-board student view.** A ⛶ button on the student top bar hides the room chrome and gives the
  board the whole viewport; the Fullscreen API is best-effort, so the CSS mode also works in the Android
  WebView.
- **Android PDF import.** The APK renders PDF pages with the platform `PdfRenderer` through
  `PdfBridge`; PDF.js 2.16 is the browser fallback. A visible test page was confirmed on the Android 11
  emulator instead of a blank operator list.
- **Verified.** 984 web tests in 91 files green, `tsc --noEmit` and `vite build` clean. The Android debug
  APK was rebuilt and installed on the emulator; the offline gate, the board and the native PDF page were
  checked.

## Milestone 70 — the quiz works offline, and the board gains a spotlight and a picker (2026-12-31)

- **Local quiz and exam.** `crates/vclass-server/src/local_assessment.rs` serves the same assessment
  routes as the Go gateway on the local classroom server. A teacher publishes, reads, closes and reads
  results with the local token; a student reads the active paper and answers with the room's share
  ticket. The student payload never carries the key, a count or a name. A second answer replaces the
  first; an exam answer without `camera: true` is refused; a closed paper is a 404. With `--data` the
  paper and answers snapshot to `<data>.assessment.json`.
- **Verified against the real Rust server:** publish → teacher read → share-open → student active read →
  answer → results (1 correct), a replacement answer kept one row, an exam answer without camera was
  refused (400), close answered 404, a live paper survived a server restart, and an unauthenticated
  active read answered 401. `AssessmentPanel` now chooses the gateway when configured and the local
  server otherwise.
- **Offline mathematics.** Cubic equations with a rational root are solved by synthetic division and an
  exact quadratic factor; 2×2/3×3 determinant and inverse live in `engine/math/advanced.ts`; a
  three-unknown system is solved exactly and substituted back into all three equations. A cubic with no
  rational root still escalates to the Python sidecar.
- **Spotlight.** `Classroom.spotlight` (`{x, y, r}`) is in the snapshot; `Stage` paints a dimming mask
  with a lit circle, so teacher and students see the same area. The dock has On/Off and X/Y/R sliders.
- **Random picker.** The dock's **বাছাই · Pick** menu stores a name list in `localStorage` and draws one
  name; it is a classroom helper, not attendance.
- **Offline gate.** The PBKDF2 digest was checked against the owner's password with an independent
  Python `hashlib.pbkdf2_hmac` run; the password appears in no source, doc, `.txt` or `.md` file.
- **Verified locally:** 984 web tests in 91 files green, 56 Rust workspace tests green, `tsc --noEmit`
  clean, `vite build` clean, and a 3.5 MB debug APK built from the current web bundle. Not verified here:
  a real phone, and the new spotlight/picker on an emulator.

Current code notes after the milestone log: browser speech recognition feeds finalized transcripts to the
classroom when the host exposes the Web Speech API; browser `speechSynthesis` is an optional voice output.
Neither is an offline model. Share definitions persist beside the classroom database; restarting still
closes active streams and invalidates their tickets, but valid links can rejoin. See `KNOWN_LIMITATIONS.md` for current constraints.

Latest local verification (2027-01-01): **1021 web tests in 95 files all green** (including the 9
server-dependent cases, with the Rust server built), **72 Rust workspace tests** green (41 in
`vclass-server`), `tsc --noEmit` and `vite build` clean. The Go and Python suites were not re-run in this
pass; their last counts are below.
**Windows:** `release-windows` run `52891114567` installed the NSIS setup on `windows-latest`, the installed
server answered `/api/health`, and headless Edge rendered the installed classroom at 1280×800 (board, panels, offline pill); the installer is unsigned and no interactive desktop session was used. **Android:**
the current 1.9 debug APK installed and launched on an Android 11 (API 30) x86_64 emulator; the
classroom ran in sticky immersive landscape (no status or navigation bars), the bilingual role screen
returned to portrait, the offline password gate rejected a wrong password, and a bridge-written file
appeared in `Downloads/V-Class`; no real phone. **TURN:**
coturn relayed a loopback test with a minted HMAC credential (20/20 packets, 0 lost); no public NAT or
100-student load. **Security:** CodeQL, gitleaks, `npm audit`, `pip-audit`, `govulncheck` and a CycloneDX
npm SBOM are CI jobs; `npm audit --omit=dev` is clean after the KaTeX 0.19 upgrade.

## Milestone 69 — a zoomed board, a hand tool and ready-made lesson sheets (2026-12-31)

- **Zoom and pan.** `Board.zoom`, `Board.panX` and the existing scroll form a `BoardView`; the SVG paints
  that rectangle and every pointer/drag uses `viewPoint`/`viewDelta`, so chalk, duster, rubber band,
  resize and object moves stay under the finger at 50 %–400 %. Ctrl/Cmd+wheel zooms at the pointer,
  Shift+wheel pans sideways, the dock has `−`/percentage/`+`, and **হাত · Pan** drags the board.
- **The view travels with the class.** `zoom`/`panX` are in the snapshot and restore with a saved lesson;
  `maxScroll`, `reveal`, the page rail and the dock range all use the zoomed window height. `Fit all`
  returns to 100 % because the fitted page is laid out for the whole board.
- **Templates.** The toolbar has **টেমপ্লেট · Templates** with a lesson plan, geometry sheet and science
  sheet. Each is ordinary objects written through `Board.addMany` in one undo step, appended below the
  existing writing; no template object type and no server dependency.
- **Line moves remain real.** A paragraph selected in `ObjectTools` can be **ভাঙো · Split lines**, after
  which each painted line is its own object; shift-click or a rubber band selects many lines and a drag
  moves the whole selection or group. The new zoom makes those targets reachable on a phone.
- **Verified locally:** 984 web tests in 91 files green, `tsc --noEmit` clean. The existing Android debug
  APK artifact was downloaded (`app-debug.apk`, 5.7 MB) and contains the packed web assets; the next CI
  build will carry this change. Not verified here: a real phone or an emulator for the new zoom controls.

## Milestone 68 — the board scrolls, and a figure or a table is a block (2026-12-31)

- **Toolbar.** `BoardToolbar` puts the history, duster, shapes (line, arrow, number line, square,
  rectangle, circle, triangle), measured figures (square, rectangle, circle, triangle, parabola,
  hyperbola, ellipse) and a table one tap away, plus scroll and full/minimize controls.
- **A page taller than one screen.** `Board.scroll` + `visibleObjects` paint only the window, the wheel
  and ↑/↓ slide it, and `Board.moveBy`/`resize` clamp against the page rather than `BOARD_HEIGHT`.
- **Write where the teacher points.** **এখানে লিখব · Write here** sets `Classroom.writeAt`; the next
  dictated block starts there and a caret marks the spot. New figures, shapes and tables go below
  existing content in a left column, clear of the teacher.
- **Tables and conics are blocks.** A table is a normal board object (drag, rotate, erase, undo, save,
  replay, export). `solveSquare`, `solveParabola`, `solveHyperbola` and `solveEllipse` solve and sample in
  the engine; the renderer only paints `curves`/`guides`, with mathematics y flipped for SVG.
- **Verified:** 915 web tests in 77 files green, `tsc` and `vite build` clean; a square, parabola,
  hyperbola and table drawn in the browser, the parabola opening upward, the page scrolled by 420 units,
  full-screen and minimize modes; Android 1.7 (versionCode 8) built, installed on an Android 11 x86_64
  emulator, role screen and offline gate rendered, wrong password rejected. Not verified: a real phone,
  a pen, and a full lesson on the phone.

## Milestone 67 — a stale snapshot cannot win, a shard can be seen, and the gates are real (2026-12-31)

The owner asked for the virtual devices, a full documentation audit and everything missing to be built.
The honest split is below; the detailed document-by-document matrix is
`docs/07-audit/FULL_GAP_ANALYSIS_2026-12-31.md`.

- **Virtual devices.** The Android debug APK built by CI installed and launched on an Android 34 x86_64
  emulator (no KVM, so it is slow). The Windows NSIS build from `release-windows` run `52891114567`
  installed on `windows-latest`, its server answered `/api/health`, and headless Edge rendered the installed
  classroom at 1280×800 — board, panels and the offline pill. There is no Windows VM or interactive
  desktop in this container, and no real phone.
- **Late snapshots lose.** Every teacher snapshot now carries `x-vclass-revision`; the Rust relay keeps a
  per-publisher high-water mark and answers **409 `stale snapshot`** to an older number. The browser treats
  that as "this body is already old" and keeps publishing, instead of reporting a second teacher. ADR-079.
- **Shard visibility.** `GET /api/gateway/shards` probes every shard's `/api/health` in parallel with a
  900 ms timeout and returns `{id, ok, status}`; a dead shard no longer hides behind one gateway counter.
- **Language ownership is a gate.** `scripts/check-languages.mjs` fails CI when C++, Rust, Go, Python or
  Java appears outside its owner tree; a Node test pins the checker.
- **Security gates.** `.github/workflows/security.yml` runs CodeQL for TypeScript and Go, gitleaks,
  `npm audit --omit=dev --audit-level=high`, `pip-audit` for both Python requirement files and
  `govulncheck`, and publishes a CycloneDX npm SBOM. Dependabot watches npm, Cargo, Go modules, pip and
  Actions weekly. KaTeX moved to 0.19, so the one low advisory is gone and `npm audit --omit=dev` is clean.
  `rustsec/audit-check` found `libsqlite3-sys 0.30.1` (RUSTSEC-2026-0459); `rusqlite` moved to 0.44 /
  `libsqlite3-sys` 0.41 and `cargo audit` is now clean.
- **TURN really relays.** `deploy/media/coturn-smoke.sh` starts coturn with `--use-auth-secret`, mints the
  same `<expiry>:<name>` + HMAC-SHA1 credential the gateway gives the browser, and relays UDP between two
  local clients. Measured: 20/20 packets, **0 lost**. The CI job `turn` repeats it. This is loopback only:
  no public coturn, no browser LiveKit join, no 100-student load.

Verified locally: **903 web tests in 76 files**, **51 Rust**, **58 Go**, **66 Python / 1 skipped**,
`tsc`, `vite build`, free-only and language-boundary gates clean. **Not verified:** a real phone, an
interactive Windows desktop, a public-NAT TURN path, LiveKit in a browser, any load figure, Bengali WER.

## Offline ↔ online parity audit (2026-12-29)

`docs/06-delivery/offline-online-parity.md` compares the three ways a class runs — teacher alone with no
internet, teacher plus students on one Wi-Fi, and students over the internet — row by row, names the code
that decides each row, and gives the free (MIT/Apache/BSD) fix for every gap. Headline: the board, maths,
save/restore, export and LAN sharing are full in all three modes; Bengali speech **in** is the one gap in
every mode and the one that needs a measured benchmark before a model can ship.

## Milestone 66 — a board that cannot miss a finger, and a lesson in one file (2026-12-29)

Two holes were left after milestone 65: a stroke could still be lost when an element lay over the board
(the browser cancels the pointer of a touch it decides is a scroll), and the offline copy had no way to
keep a lesson — `Save` writes to the school server, which the packed copy does not have.

- **Rescue stroke.** `BoardLayer` now listens on `window` in the capture phase. If the ordinary handlers
  have not claimed the pointer 60 ms after a touch, pen or mouse goes down inside the board's box, the
  board starts the stroke itself and carries it to the end with **touch events**, because a cancelled
  pointer would end it at the first move. Buttons, inputs and floating panels are excluded. A browser
  that works normally never draws twice — a test pins that.
- **Lesson file** (`engine/lesson-file.ts`): `ফাইল · File` downloads the board and its tape as one
  `.vclass.json`, `খুলুন · Open` reads it back. It needs no server, which is the point: a teacher can carry
  a class from the phone to the laptop, and a school with no server can keep a lesson at all. A file that
  is not a complete current lesson is refused with a message before it reaches `classroom.load`.

Verified in a real Chromium with a phone viewport and CDP touch: a finger stroke made 1 object, and with
an **opaque div covering the whole board** a second stroke still made an object (1 → 2) — that is the
rescue, and it is the case that used to fail silently. The `ফাইল` button downloaded
`V-Class-lesson.vclass.json` holding the board. 855 tests in 69 files (3 new rescue cases, 4 lesson-file
cases), `tsc`, build and the free gate clean. **Not verified**: a real phone, a real pen, a Windows
touchscreen.

## Milestone 65 — the classroom inside the APK: a teacher with no server (2026-12-29)

The teacher asked for the offline copy of the teacher view, and the same drawing in both modes. The
Windows app was already self-contained (it serves `web/` from its own Rust process); the Android app was
not — it only loaded a school URL, so with no server or no internet it had no classroom at all.

- **The APK now carries the built classroom** in `assets/web` (built with `--base=./`), served by a
  hand-written `OfflineAssets` client at `https://vclass.local`. Written by hand rather than with
  `WebViewAssetLoader` because the app carries no AndroidX, and a **https** origin is what makes
  `localStorage` work (a `file://` page gets none, and the lesson lives there).
- The chooser's first button is now **অফলাইন ক্লাস · Offline class (no server)**; the teacher form has the
  same escape hatch under *Open class*.
- The teacher header shows an **অফলাইন · offline** pill when `/api/health` does not answer, so nobody
  wonders why the share link is missing: the board, the maths and drawing work; sharing, saving and the
  student relay need the school server.
- The student screen now says **"শিক্ষার্থীর পর্দা — এখানে লেখা যায় না · read-only"**: a teacher who
  opened the student link on the class tablet and tried to write saw nothing happen, and nothing told
  them why.
- CI builds the offline bundle into the APK (`apps/web/**` is now a trigger path) and `.gitignore` keeps
  the generated directory out of the repository.

Verified against the offline bundle served as a plain static site with **no API at all**: default tool
`চক · Chalk`, a finger stroke made 1 object, a finger drag moved it 80 × 40 px, the duster took it back to
0, a reload 4 s later still showed 0 (the earlier 1 was only the autosave debounce), the offline pill
appeared, and there were no page errors. Web 848 tests / 68 files, `tsc`, build, free gate clean.
**Not verified**: a real phone, a real pen, a real Windows touchscreen.

## Milestone 64 — The phone still could not draw: address, WebView, build stamp (2026-12-29)

Milestone 60 fixed the gesture itself, yet the teacher still saw no stroke. Three more causes were found
and closed, each one visible on a real device:

1. **The address could never resolve.** The teacher form accepts `Shahrukh`, normalises it to
   `https://Shahrukh`, and the WebView shows an empty page — which reads as "the board does not draw".
   `MainActivity.looksLikeHost()` now refuses a host without a dot (or `localhost`) with a message that
   shows the shape of a real address; the connection test uses the same guard.
2. **The WebView stole the gesture.** Pinch-zoom, double-tap zoom and the text-selection popup are now
   off (`setSupportZoom(false)`, `setBuiltInZoomControls(false)`, `setTextZoom(100)`,
   `setLongClickable(false)`), and the board carries `touch-action: none` **inline** as well as in the
   stylesheet, so a stale or overridden CSS bundle cannot turn a stroke into a scroll.
3. **No way to tell which build the phone loaded.** The board footer prints `v<version> · <build time>`
   (`src/build-stamp.ts`, stamped by `vite.config.ts`), so "it does not work" becomes a checkable fact.

Defensive work in the same wave:
- a **touch-event fallback** in `BoardLayer` for WebViews that deliver touch but no usable pointer
  events, silenced for 1 s whenever a real touch pointer was seen (so a working browser never draws twice);
- a **stale-gesture watchdog**: a gesture that never received `pointerup` (app switch, pulled
  notification) can no longer lock the board for the rest of the lesson;
- the gesture code is now `startAt`/`moveTo`/`finish`, shared by pointer and touch, instead of two paths;
- `?view=device` gained a **live finger pad** that reports the input kind and the stroke count.

Verified by emulating an Android phone in Chromium after the refactor: default tool `চক · Chalk`, build
stamp `v0.1.6 · 2026-12-29 17:01`, two finger strokes 1 → 3 objects, the student page 1 → 3 (live
mirror), a finger drag moved a line 81.6 × 55.4 px for an 81 × 54 px drag, the duster took the board from
3 to 2 objects, and the device pad reported `✓ ইনপুট পাওয়া গেছে: touch · টান 1`. Web 848 tests / 68
files, `tsc`, `vite build`, free gate clean. **Not verified**: a real phone, a real pen, a real Windows
touchscreen.

---

## Milestone 63 — A finger and a pen could not write on the board (2026-12-29)

- **The defect, found by emulating a phone in a real Chromium** (`Input.dispatchTouchEvent`): a touch or
  pen drag fires `pointerleave` **while the pointer is still down**, `BoardLayer` ended the stroke there,
  and the board stayed empty. A mouse never fired it, so every desktop test passed. The same code runs in
  the Windows build, so a Windows touchscreen and a pen tablet failed the same way.
- **Fixed in `components/BoardLayer.tsx`**:
  - the gesture has an owner (`owner` ref); `pointerleave` no longer ends anything, only
    `pointerup`/`pointercancel` do, and a second finger (a palm) is ignored;
  - pointer capture moved to the stable `<svg>`; capturing the object group lost the drag after one frame
    because React re-renders it on every move;
  - capture is best-effort (`capture()` helper): a browser that refuses it still draws;
  - **chalk and the duster own the whole surface** — an object used to swallow the press and start a
    drag, so a teacher could not write across an existing line or rub one out;
  - every object carries an invisible grab box, so a thin freehand line can be grabbed anywhere in its
    box and moved with a finger;
  - a pen sets `lastPenAt`, so a palm landing within 1.5 s does not draw its own line.
- **Touch-first default** (`engine/device.ts` `readPointerHints`/`touchFirst`): a phone, tablet or Android
  WebView opens the board on the **chalk**; a mouse device keeps the hand tool. The device page says which
  it is.
- **Verified by emulation, then read back from the DOM**: finger stroke lands (board objects 0 → 1),
  writing over an existing line adds a second stroke, a finger drag moves a line by the dragged delta
  (89.5 × 71.1 px for a 90 × 72 px drag), the duster removes strokes, the default tool reads
  "চক · Chalk" on a phone and "হাত · Select" on a laptop, and a **student page opened with a share link
  went from 8 to 9 objects** as the teacher drew (screenshot read). Web **848 tests / 68 files** green
  (`tests/board-touch.test.ts` is new), `tsc`, `vite build`, the free gate clean.
- **Not verified**: a real Android phone, a real pen, and a real Windows touchscreen. The mechanism is
  the same in all three; only the emulated Chromium was measured here.

---

## Milestone 62 — the class register, and a mark sheet a teacher can keep (2026-12-29)

ADR-062. The last "no table, no screen, no test" row in the gap report was attendance; it now has all three,
and a finished paper ends in a CSV instead of a screenshot.

| What the teacher does | What happens |
|---|---|
| presses **হাজিরা শুরু · open roll** | every student view shows a check-in card until the roll closes |
| a student types a name and presses **হাজিরা দিন · I am here** | the name appears on the teacher's roll within four seconds, with the count `n/total` |
| presses a name's ✓ / ✗ | present ⇄ absent; the row is marked as the teacher's decision, not a check-in |
| types a name under **অনুপস্থিত ছাত্রের নাম** | a student who never checked in is added as absent |
| presses **CSV** | `attendance-<room>.csv` downloads, with the room, student, present, who decided, first check-in and last seen |
| presses **হাজিরা বন্ধ · close roll** | the student card disappears and a late check-in is refused with 409 |
| publishes a quiz, then reads the results | one row per student, best first, `correct/total`, and how many questions that student answered |
| presses **নম্বরপত্র CSV · marks CSV** | `marks.csv` with the paper title and one row per student |

Verified in two live windows through the gateway on 2026-12-29: the teacher's roll read `2/3 উপস্থিত` for
three names seeded by curl, the student window checked `সাদিয়া` in (`3/4`), the teacher flipped her to
absent (`2/4`, note `সাদিয়া অনুপস্থিত`), the roll closed, and the student card went away. The sheet
survived a gateway restart (`attendance.json`, re-validated on read). Tests: `attendance_test.go` (9 cases,
including that `/status` carries no names and that the roll is teacher-only) and `attendance.test.ts`
(11 cases).

### Known gaps in this milestone

- A name is self-declared and the room link is the only credential: two students can type the same name and
  share one row, and anyone holding the link can check in while the roll is open. This is a roll call.
- Assignments and term reports still do not exist; the mark sheet is one paper, not a subject gradebook.
- The register snapshot is one directory per gateway, like the quiz and the feed, so it is not a shared
  multi-replica store.

## Milestone 61 — a look book for the virtual teacher, and ink that reads (2026-12-29)

ADR-061. The teacher can change how the virtual teacher looks, by chip or by voice, and the maths on a
dark board is now readable.

| What the teacher does | What happens |
|---|---|
| clicks **শিক্ষকের রূপ · Classic** | the look book walks: ক্লাসিক Classic → নেভি স্যুট Navy suit → মেরুন Maroon → টিল Teal → চারকোল Charcoal |
| says "শিক্ষকের রূপ বদলাও" / "teacher look change" | the same walk, by voice, in Bengali, English or mixed |
| saves the class | the look is in the snapshot; the students' view and a reload show the same teacher |
| switches **3D avatar · on** | the 3D rig paints from the same preset, so the clothes do not change with the renderer |
| solves `2x + 3 = 11` on the blackboard | chalk-white steps and a light-green answer (it used to be navy on green) |
| moves the class to the whiteboard | navy steps and a dark green answer, from the same code |

Verified in a live window: the chip read `Classic` → `Navy suit` and the 3D figure repainted with a white
collar and a red tie; `2x + 3 = 11` solved into four chalk steps and a green `x = 4`; a reload restored
the class and the navy suit together. Tests: `apps/web/tests/look.test.ts` (11 cases: the book, the
classroom field, the voice phrases, the snapshot round trip, the ink of both surfaces).

### Known gaps in this milestone

- Five presets, all drawn from code: there is no photo of the real teacher and no upload path, because the
  one-photo-to-avatar pipelines are licence-trapped (see the licensing matrix).
- Hair style is a field in the book but the 3D rig draws one short cut; the SVG figure honours `short`,
  `long` and `bun`.
- The look is a class setting, not an account setting: there is still no account, so a new class starts at
  the first preset unless the file says otherwise.

## Milestone 60 — wallpaper, side notes and a discussion switch (2026-12-29)

The board now carries the rest of what a classroom board does (ADR-060 amendment).

| What the teacher does | What the board does |
|---|---|
| clicks the wallpaper chip | grid → ruled → dots → plain, saved with the class; the surface wipes in over 460 ms |
| changes the theme | same wipe, and the ink follows the new surface |
| picks **নোট · Note** and clicks a spot | a composer opens there; Enter drops a sticky card at that point |
| says "নোট লেখো: কাল পরীক্ষা" | the note lands in the free column, wrapped to the card width, with a pin |
| clicks **আলোচনা · Discussion** | writing pauses and dictation goes off in one action; the chip reads `Paused` |
| clicks **লেখা · Write** | dictation returns and writing resumes where it stopped |
| clicks **↶ Undo** / **↷ Redo** | in the top bar, next to the tools, for the change just made |

Verified in a live window: the wallpaper chip walked grid → ruled; the spoken note became a two-line
sticky card that the duster removes like any object; Discussion turned the chip to `Paused` and the
sidebar said "discussion: writing stopped, nothing you say is written"; Write brought dictation back.
Evidence image: [`docs/06-delivery/screenshots/smartboard-ruled-note.png`](docs/06-delivery/screenshots/smartboard-ruled-note.png).

Defect this milestone fixed: the surface rect that paints the board also swallowed the pointer, so a
press on empty board reached a `rect`, not the `svg` that held the handler — the duster, the chalk, the
rubber band and the new note click never started from a real click (only from a synthetic event on the
root). The surface now carries `data-board-surface` and the handler accepts it, and `tests/board-tools.test.ts`
drives a real surface rect in jsdom. Undo and redo were also exercised in a live window (4 → 3 → 4
objects around the note).

Still missing: notes are plain text (no pen, no checklist), a note does not auto-grow with long text
(it wraps to more lines, the card follows), and the wallpaper does not animate between patterns beyond
the wipe.

## Milestone 59 — the smart board: themes, duster, chalk, measured figures, a working PNG (2026-12-29)

The board now behaves like the board in a classroom (ADR-060).

| What the teacher does | What the board does |
|---|---|
| says "থিম বদলাও" / clicks the theme chip | cycles whiteboard → blackboard → green → navy; the ink follows the surface |
| picks **ডাস্টার · Duster** and drags over a wrong line | that line and anything else the rubber passes over is gone, as one undo step |
| picks **চক · Chalk** and drags | a real `stroke` object in the theme's ink, saved, replayed and exported like any other |
| says "বোর্ড পরিষ্কার করো" | asks first, then wipes the board and slides it back to the top (one undo step) |
| says "ত্রিভুজ আঁকো ৩, ৪, ৫ সেমি" | a triangle with vertices A/B/C, sides labelled 3 cm, 4 cm, 5 cm and a right-angle mark |
| says "আয়তক্ষেত্র আঁকো ৬, ৪ সেমি" or "বৃত্ত আঁকো ৫ সেমি" | a labelled rectangle (two sides + diagonal) or a circle with its radius, diameter and circumference |
| clicks **Export PNG** | a board-only PNG at 2x, equations rebuilt as SVG text and rules, Bengali font embedded |

Measured here (headless Chromium, dev server on this container): the 3-4-5 triangle drew with the right
angle at A and all three labels outside the figure; the lens formula `1/f = 1/v + 1/c` rendered as book
fractions; `Export PNG` wrote a 2560×1440 PNG whose Bengali heading reads correctly — before this
milestone the same button failed with "Tainted canvases may not be exported" and, once it worked, the
Bengali text exported as empty boxes. Evidence image:
[`docs/06-delivery/screenshots/smartboard-lens-triangle.png`](docs/06-delivery/screenshots/smartboard-lens-triangle.png).

Defects this milestone fixed: the saved theme collapsed to black/white on reload; every object carried a
dark ink that was unreadable on the dark themes; clearing the board left the surface scrolled away from
the new content. Still missing: the duster and chalk are pointer gestures only (no spoken "rub this
out" by area), figures are one object (no per-side edit), and there is no free-hand pressure or
highlighter.

## Milestone 58 — exact GCD, LCM and percentage helpers (2026-12-27)
The deterministic engine now answers whole-number GCD/LCM and percentage phrases without SymPy. It
accepts `48, 18` plus Bengali digits, and `25% of 80`, `80 এর 25%` or `80 এর 25 শতাংশ`. A decimal in
GCD/LCM is refused, not rounded. Spoken commands recognise `গসাগু`, `লসাগু`, `শতকরা` and their English
names; the maths panel exposes all three buttons.
## Milestone 57 — static-host command fallback is quiet (2026-12-27)
Opening the teacher view from Vite (or any static host with an SPA fallback) returned `index.html`
for `/api/commands` with status 200; the sync code tried to parse HTML as JSON and showed
`Unexpected token '<'`. It now requires a JSON content type and reports the intended
`no classroom file here`, so the browser book is used without a misleading error.
## Milestone 56 — direct PNG board export (2026-12-27)
“Export PNG” rasterises the same standalone SVG the SVG export uses (editor handles removed) at 2×
(2560×1440), with scale clamped to 1–3. The button reports a clear failure if the browser cannot
rasterise or encode the image; no server-side renderer is claimed.
## Milestone 55 — offline ASR route and teacher recording (2026-12-27)
The optional AI sidecar now exposes `POST /asr` for a 16 kHz WAV and the teacher view records an
8-second clip from the microphone, posts it through the loopback proxy, and feeds the transcript into
the same intent/validation path. No model ships: without `VCLASS_ASR_MODEL` the route says so, and
whisper.cpp remains an operator-installed dependency. The Rust proxy allows `/asr` and a 5 MB request
for this path only; the AI route is still loopback-only. Tests cover the WAV header, the client
contract, the configured/unconfigured route and the proxy allow-list.

## Milestone 54 — both-sides algebra from speech and the maths panel (2026-12-27)
`MATH` now has exact `add`, `subtract`, `multiply`, `divide` and `square` operations applied to both
sides. The classroom takes the last equation and the spoken operand; the solver derives every visible
line and refuses division by zero. Bengali and English phrases ("উভয় পাশে ২ দিয়ে গুণ করো", "add 3 to
both sides") map to the same validated action, and custom commands can name the new operations. A
narration containing "যোগ করলে" still stays an explanation because the phrase needs an imperative verb.

## Milestone 53 — text visemes, corpus builder and offline ASR adapter (2026-12-27)
`engine/visemes.ts` turns spoken text into a deterministic Bengali/English mouth timeline; `SpeechCard`
drives the shared avatar mouth from it while the browser/OS voice speaks. It is an estimate, not a
phoneme aligner, and the card says so. `vclass_ai/corpus.py` builds a JSONL manifest from Common Voice
and refuses to call it five hours until the durations add up; `benchmark.py` now reports audio hours and
`--require-hours` blocks a WER report from a short corpus. `vclass_ai/asr.py` is a narrow offline
whisper.cpp adapter (audio + model in, transcript out) for a machine that installs the MIT binary and
weights. No ASR/TTS weights or Bengali corpus audio ship, and no WER number is claimed.

## Milestone 52 — bundled Windows Python/SymPy (2026-12-27)

The Windows workflow now downloads the official embeddable Python 3.12.10, enables `site`, installs
SymPy, copies `services/ai` beside the server, and packages both into the portable zip and the NSIS
installer. `AiService` prefers `python/python.exe` (or `python/python3`) beside the server before a
system interpreter, so a fresh Windows install no longer needs `pip install sympy` for calculus,
cubics or a pair of equations with three unknowns. The source/Linux/macOS path still falls back to
`python3` and was tested here; the new Windows bundle is built by CI, not launched on a real Windows
machine.

## Milestone 51 — SFU client with mesh fallback (2026-12-27)

`engine/sfu.ts` now fetches a gateway token, joins LiveKit, publishes the local camera/mic and turns
remote tracks into one `MediaStream` per participant. `TeacherCamera` and `StudentVideo` try it first and
fall back to the existing mesh when the gateway returns 503/404 or the connection fails. The teacher's
mute control travels as a reliable LiveKit data packet and the student applies it to its local tracks.

The gateway grants publish to a teacher and to a student only when `publish=1` is requested; a plain
student token stays read-only (`roomAdmin` is teacher-only). Real smoke test: LiveKit 1.9.0 + gateway
token route on `127.0.0.1:18080` returned the expected teacher/student grants. Still not verified: a
browser joining LiveKit, coturn, simulcast quality, and 100-student load.

## Milestone 50 — speech benchmark, browser voice and media-tier foundation (2026-12-27)

Gap-audit items 3 and 4 are **started, not finished**:

- **Speech:** `vclass_ai/benchmark.py` scores hypotheses against a Bengali/English manifest and reports
  WER/CER; a missing hypothesis is an error. `SpeechCard` wires browser/OS speech synthesis into the
  teacher view. No ASR/TTS model, corpus or viseme timeline ships, so no Bengali accuracy or lip-sync
  claim is made.
- **Media tier:** `iceServers()` can add a TURN relay for a public host while a LAN stays host-only;
  `deploy/media/` has coturn + LiveKit configs; the Go gateway mints a LiveKit JWT at
  `/api/gateway/sfu/token` — read-only by default, teacher `roomAdmin`, student publish only with
  `?publish=1` when that student joins with a camera/mic. The web client now tries the SFU and falls
  back to the mesh; no 100-student load test ran.

Tests: 537 web in 42 files, 28 Go gateway, 49 Python. LiveKit 1.9.0 started locally from the config and
the gateway token route answered against it; coturn was not run and no browser joined LiveKit.

## Milestone 49 — server-enforced quiz/exam timer (2026-12-27)

A paper can now carry a time limit (0–360 minutes). The Go gateway stores `durationSec`, publishes
`expiresAt`, and refuses an answer after the deadline with `409 quiz time is over`; the student card
shows a countdown and disables submit at zero. The timer is persisted with the paper. There is still no
gradebook, attendance, assignment or proctoring.

## Milestone 48 — first-page PDF import and Print / PDF (2026-12-27)

The picture button now accepts a PDF (20 MB cap). PDF.js is loaded lazily, page 1 is rendered to a
JPEG and stored as the same image object, so it syncs, saves, restores and erases like a picture. A
print stylesheet hides the teacher controls and prints the board landscape, making the browser's
“Save as PDF” a usable export. Multi-page PDF viewing and direct PNG export now work; live PDF viewing is still missing.

## Milestone 47 — pictures on the board and SVG export (2026-12-27)

The teacher can now import a local PNG/JPEG/WebP as a board object. Only a raster data URL is accepted
(2 MB cap); a remote URL would break offline use and SVG can carry script, so both are refused. The
picture is a normal `BoardObject` with geometry, z-order, label, undo and snapshot support, and the
spoken noun “ছবি” erases it. “Export SVG” downloads the visible board with selection handles, rubber
bands and rotate knobs stripped. PDF import adds up to 12 pages; print-to-PDF, SVG and PNG export exist.

## Milestone 46 — the last JavaScript product file becomes TypeScript; no blind language swap (2026-12-27)

The service worker was the only hand-written JavaScript product source left under `apps/web`. It is now
`apps/web/sw/sw.ts`, compiled by `npm run build:sw` to the ignored `public/sw.js`; `dev`, `build` and
`test` run that step first, and the service-worker test reads the TypeScript source. The old
`apps/web/public/sw.js` is deleted. This keeps every UI module in TypeScript without adding a runtime;
`scripts/check-free.mjs` now fails if a hand-written `.js`/`.mjs` product file returns under `apps`, `crates`
or `services`.

The owner's C++/Rust/Go/Python request was audited against `Languages.md` rather than applied as a blind
rewrite. The tree already has C++ on the relay ADPCM sample loop, Rust on the local server/store/security
boundary, Go on the distributed gateway and Python on the optional SymPy sidecar. Swapping the Rust
security boundary to C++, the Go edge to Rust, or the browser board/maths to Rust/WASM has no measured
win and would break the working product; the measured C++→WASM audio trial was slower than TypeScript.
ADR-057 records the decision and the rejected candidates. **No C++/Rust/Go/Python file was deleted**
because no working module was swapped; deleting one would create two sources of truth.

## Milestone 45 — a per-user Windows installer and a real app-window launch (2026-12-27)

The Windows build was a portable zip that opened the default browser tab; `--app` was ignored on
Windows even though the shortcut and documentation passed it. The Rust launcher now tries Microsoft Edge
and Chrome in `--app` mode first, then falls back to the default browser, so the installed classroom is a
window without tabs or an address bar. macOS gets the same Chrome/Edge app-window attempt; Linux keeps the
existing Chromium candidates.

The new `packaging/windows/vclass.nsi` builds `V-Class-Setup-x64.exe` from the assembled
`dist/V-Class` payload. It is a per-user installer (`%LOCALAPPDATA%\V-Class`, no administrator rights),
creates Desktop and Start Menu shortcuts, registers an uninstaller, and deliberately preserves
`%USERPROFILE%\.vclass` (classroom SQLite + share definitions) on uninstall. The Windows workflow installs
NSIS with Chocolatey, compiles the script, and uploads both the installer and the portable zip. The NSIS
script compiles with NSIS 3.11 here against a dummy payload, and `windows-latest` run 52190419375 built the
real 4.2 MB `V-Class-Setup-x64.exe` (PE, NSIS marker) beside the 5.2 MB portable zip. It is still unsigned
and has not been launched on a real Windows machine, and at this milestone it did not bundle Python/SymPy or speech/TTS
models.

## Milestone 44 — quiz, exam and class-feed snapshots in the Go gateway (2026-12-27)

The gateway's quiz/exam API and class feed were memory-only: a gateway restart erased the active paper,
every answer, teacher posts and private student submissions. `--data <dir>` (or
`VCLASS_GATEWAY_DATA`) now loads `assessment.json`, `feed.json` and the `feed-files/` blobs at startup,
and writes atomic snapshots after each publish, answer, close, post or upload. An empty flag keeps the
old in-memory behaviour, so tests and single-shot demos are unchanged. A corrupt or oversized snapshot
fails startup instead of silently starting empty.

This is a Go distributed-state improvement, not a language swap: the gateway stays the Go edge, the
classroom file stays Rust, the UI stays TypeScript, the maths sidecar stays Python and the audio codec
stays C++. The snapshot is one directory per gateway, not a shared multi-replica store; object storage,
scanning and a fleet-wide session store remain the next step.

## Milestone 43 — C++ native ADPCM relay (2026-12-27)

Teacher audio used to cross the SSE relay as base64 PCM16: about 256 kbit/s per student. The new C++
kernel (`crates/vclass-server/cpp/audio_codec.cpp`) encodes each published frame to IMA ADPCM (~4× smaller)
with no allocation and no external library; encode+decode measured ~7.1 µs per 960-sample frame here.
Rust validates the frame, decides whether any viewer asked for the compact form, and falls back to PCM on
any error; the TypeScript decoder mirrors the format and
old links without `?codec=adpcm` keep receiving PCM.

This is a real language-boundary change, not a label: the audio sample loop is C++, the socket/security/
lifecycle stays Rust, the internet edge stays Go, the maths sidecar stays Python and the UI stays
TypeScript. It does **not** replace the SFU/TURN tier needed for 100+ camera streams; it removes the
avoidable PCM bandwidth from the existing relay. ADR-054 records the decision and rejected alternatives.

## Milestone 42 — language/scale review, no blind swap (2026-12-27)

The owner asked for the fastest possible stack and for 100+ students per class, 100,000 teachers and
1,000,000 students, with separate rooms and boards. The audit against `Languages.md` found the shipped
allocation already correct: TypeScript for the browser UI/client, Rust for the local server/store/security
boundary, Go for the internet gateway/shard routing, Python for the optional SymPy sidecar. C++ already
runs inside the browser (WebRTC/Opus/MediaRecorder); at that point no custom C++ hot path shipped because
the measured C++→WASM audio trial was slower than TypeScript (milestone 43 later added a native C++ relay
codec, not a WASM rewrite).

**Decision:** no blind swap and no old-language deletion. The missing pieces for the scale target are
architectural: an SFU/TURN tier (LiveKit/mediasoup), persistent session stores (quiz/feed snapshots are per gateway),
many gateway
replicas and many Rust shards, plus load tests. A language rewrite does not remove those limits. The
verdict table and scale matrix are in `docs/03-architecture/language-and-stack-matrix.md`; the audit is
`docs/03-architecture/language-boundaries.md` §Scale review.

This milestone also corrected stale docs that still described `services/api`/`services/rt`, Next.js/Konva,
a Node launcher or a "no video" classroom. No runtime code changed; the web, Go, Rust and Python suites
remain the gate.

## Milestone 41 — class materials, private submissions and exam camera (2026-12-27)

The online class can now carry the work around the lesson, not only the board and voice. The Go gateway
owns a room notice board and a private student inbox (`services/gateway/feed.go`):

- **Teacher → class:** a message, an http(s) link, or a PDF/PNG/JPEG/WebP file appears in every student's
  class-messages card. Teacher posts are public to that room only.
- **Student → teacher:** a message, a link, or an exam-paper photo goes to a private inbox; the inbox and a
  private file need the teacher token, and a private file without it returns `401`. The public feed never
  shows student posts.
- **Bounded uploads:** 5 MB per file, 100 files / 64 MB and 200 posts per room, 256 MB total, 4096 rooms; magic-byte
  allow-list (PDF/PNG/JPEG/WebP); `nosniff`, no-script CSP, `no-store`; PDFs download as attachments.
- **Exam camera gate:** an exam paper asks the student for a video track, disables submit until it is
  active, and sends `camera: true`; the gateway rejects an exam answer without the flag, and the student
  card asks the existing classroom media link to join so the teacher can see the camera. A modified client
  can still lie, so this is a classroom rule, not server-verified proctoring.
- **Local recording:** `RecordingPanel` records the teacher's camera and microphone, or the screen/board
  with the microphone, using the browser `MediaRecorder` and downloads a WebM. Student cameras are not
  recorded separately and nothing is uploaded.
- **Mute all:** the teacher can mute every student microphone and camera from the camera panel.

**Verified here.** `go vet ./...`, `go test ./...` and `go build ./...` pass with 19 gateway tests; the
live smoke run posted a teacher message, read it from the public feed, posted a student link, saw it only
in the token-protected inbox, uploaded a PDF (public) and a PNG (private), downloaded both with the right
headers, and got `401` for the private file without the token. 537 web tests in 42 files pass; `tsc
--noEmit` and `npm run build` pass. Not verified: a real two-device exam-camera session, a full
class-recording capture including students (there is no SFU), virus scanning/image re-encode, or
100,000-teacher/1,000,000-student load. At this milestone the feed was in memory; milestone 44 adds
opt-in snapshots.

## Milestone 40 — sharded multi-room gateway (2026-12-27)

The Go gateway no longer assumes one Rust process. A `routes.json` file lists shards and maps teacher tokens
to them; each Rust server runs with `VCLASS_ROOM_PREFIX=<id>` and creates rooms `s_<id>_<16 hex>`. Teacher
requests route by token, student requests route by the room prefix in the share link/path, and the share id
stays independent and is never used for routing. Each shard owns its own classroom file, share tickets and
SSE relay; the gateway injects the shard's upstream token only after its own teacher check.

- **Go:** `services/gateway/routes.go` loads/validates routes; `main.go` selects a shard by teacher token or
  room prefix. Legacy single-upstream flags still work. The health response reports the shard count.
- **Rust:** `VCLASS_ROOM_PREFIX` adds a validated optional room prefix; old `s_<hex>` rooms still load.
  Relay caps are configurable (`VCLASS_MAX_ROOMS` default 4096, `VCLASS_MAX_VIEWERS` default 1000); share
  cap is 4096.
- **Browser:** `serverShareInfo`/`openServerShare` carry `?room=` so the gateway can route a join before a
  ticket exists. The student link still keeps the id in the fragment.
- **Quizzes:** gateway caps raised to 4096 rooms and 2000 answers per room. At this milestone they were
  in memory; milestone 44 adds opt-in snapshots.

**Verified here.** 14 Go tests (including token→shard, room-prefix routing, legacy room/default shard and
route-file loading), 492 web tests, 38 Rust tests; `go vet`, `go test`, `cargo test`, `tsc --noEmit` pass.
A live smoke run started two real Rust servers (`VCLASS_ROOM_PREFIX=a/b`, ports 7801/7812) behind one
gateway on `127.0.0.1:8091`; teacher A/B created `s_a_...`/`s_b_...`, a B ticket opened and streamed
`event: state` from B, and opening A's id with B's room returned `404` (no cross-shard fallback).
Not verified: a live 100,000-teacher/1,000,000-student load, multi-shard camera media, or a TURN/SFU tier.
That target is a fleet of shards, not one binary; camera video still needs TURN/SFU.

## Milestone 39 — online classes, two-way media and quizzes (2026-12-27)

The classroom can now run across the internet. **Go** enters where `Languages.md` reserved it: a stdlib-only
gateway (`services/gateway`) listens on a public TLS port, validates one or more teacher tokens, maps them to
the Rust server's single token, and reverse-proxies HTTP + SSE to a loopback Rust server. The Rust server,
classroom file, share tickets and local offline mode are unchanged.

- **Two-way media.** `StudentCameraLink` sends the student's microphone and camera and receives the teacher's
  video; `TeacherCameraLink` answers each student offer with the teacher's camera and hands every student
  stream to the teacher view. The teacher can mute a student's audio or video (`control` messages); the
  student can mute themselves. The teacher can mute their own camera and voice. The teacher's voice keeps the
  PCM relay, so the student hears one copy; the student's voice uses WebRTC.
- **Internet discovery.** A non-private gateway host uses a free STUN server; LAN keeps host candidates only.
  There is **no TURN/SFU**, so a strict NAT can still fail.
- **Quizzes and exams.** The gateway keeps one active paper per room (`/api/gateway/assessment/*`), hides
  answers from the student read, accepts named answers, and returns a teacher report. The teacher panel
  publishes/closes and polls results; the student card appears while a paper is active. It is in-memory,
  link-scoped and not a proctoring system.
- **Several teachers.** Multiple gateway teacher tokens can write, share and publish a quiz in one room. The
  Rust publisher lease sees one gateway publisher, so the last board snapshot wins (no CRDT merge); one
  teacher should run the student-media link at a time.

**Verified here.** `go vet ./...`, `go test ./...` and `go build ./...` pass (14 tests, including publish
without a token → 401, answer/report, bad paper and path traversal). A live gateway on `127.0.0.1:8081`
proxied the static shell (`200`), rejected `/api/commands` without a token (`401`), served it with a teacher
token, created a public share, accepted a student ticket, streamed `event: state`, and published → answered →
reported a quiz. `cargo test --release -p vclass-server` passes with the new `control` message; 492 web tests
pass, including new two-way RTC/control and assessment-client tests. Not verified: a real two-device camera/
microphone session, public-internet NAT traversal with TURN, and real exam proctoring.

## Milestone 38 — language boundaries audited, no blind swap (2026-12-27)

> Superseded for Go by milestone 39: the remote classroom now exists, so the Go gateway is shipped. The
> C++/TypeScript/Rust conclusions below still stand.

The owner asked for C++ on the hottest path, Rust for the safe maintainable core, Go for distributed
services and Python for AI/ML. The audit against `Languages.md` found the working tree already matches that
allocation: TypeScript is the browser UI (§1.1), Rust is the local server/store/security boundary (§1.2),
Python is the optional SymPy sidecar (§1.4), and the only wrong-language code — the Node launcher and
Electron shell — was deleted in milestone 37. C++ is specified only for selected native audio/video/speech
components, and the browser audio path is Web Audio/TypeScript until a Tauri native boundary exists. Go is
specified for the future remote/cloud stage and `Languages.md` says it is not mandatory for the local
desktop app; no remote gateway exists yet, so a Go service would be dead code.

**Decision (ADR-049):** keep the working layers; add C++ only behind a native/WASM boundary with a measured
bottleneck, and Go only when a multi-machine remote classroom exists. Deleting the working Rust/TypeScript/
Python implementation for a label would trade a tested, memory-safe system for unmeasured risk. The
allocation table, swap verdicts and entry criteria are in `docs/03-architecture/language-boundaries.md`.
No `.go` or `.cpp` source exists in the tree, so there is no old-language file to delete.

## Milestone 37 — the Node/Electron launcher is replaced by a Rust server (2026-12-27)

`crates/vclass-server` is now the only desktop runtime: one Axum/Tokio binary serves the built web app, the
SSE board/audio relay, WebRTC signalling, share tickets (HMAC cookies + scrypt passwords), saved classes
through `vclass-core`, the `/api/system` report and the loopback-only `/api/ai/*` proxy. The Node launcher
(`server.mjs`, `relay.mjs`, `share-api.mjs`, `store-api.mjs`, `ai-proxy.mjs`, `ai-service.mjs`, `core.mjs`,
`http-guards.mjs`, `system-info.mjs`, `app-window.mjs`, `install.mjs`), the Electron shell and their 103
Node tests were deleted. The Windows workflow now builds `vclass-server.exe` + `apps/web/dist` into
`V-Class-windows-x64.zip`; there is no NSIS/Tauri installer yet, and the release notes say so. The free-only
gate covers the new crate's dependencies. Verified here by running the server: health, static shell with
injected store/AI meta, share create/open/revoke (public + password), publisher token, SSE state/audio,
RTC offer/answer fan-out, saved-class save/list/load/verify, system report and the AI proxy's fail-closed
path. `cargo test -p vclass-server` covers ticket scope/expiry, scrypt passwords, camel-case share
persistence and hardware profiles. 487 web tests in 34 files; 37 Rust tests.

Live run of the portable folder (`/tmp/vclass-portable`, `--no-ai`): health reported `store:sqlite` and
`ai:offline engine`; the teacher page loaded with Bengali glyphs; a public share created from the panel
produced a student link with the relay origin; the student window joined and showed the board over the
LAN stream; a second publisher got `409`; a viewer RTC offer reached the teacher inbox and the answer was
delivered, while an offer without a ticket got `401`; `2x + 5 = 7` → Save → full reload restored the
board with `__resume`. Two defects were found and fixed: the publisher's raw snapshot was rejected (the
server now accepts it), and the share link omitted the relay address (now included). Details in
`docs/06-delivery/mvp-verification.md`.

## Milestone 36 — free-only gate and the teacher's camera (2026-12-27)

`scripts/check-free.mjs` is now a CI job: every runtime, dev, Python and Rust dependency must be on a reviewed
free list, and shipped code must not mention a paid service host or provider credential. The audit found no paid
dependency in the shipped code — React, Three.js, KaTeX, qrcode, SymPy, rusqlite and the rest are MIT/BSD/
Apache — and the gate keeps it that way (ADR-047). **The teacher's camera reaches students** over one-way
WebRTC: the student offers a recvonly video transceiver, the teacher answers with the camera track, and the
existing relay carries offers/answers/ICE (`/rtc`) with the publish token for the teacher and the share ticket
for a student. Peers use **host candidates only** (`iceServers: []`), so there is no STUN/TURN and no paid media
service; the microphone keeps its PCM path. Bodies, rates and message counts are bounded, roles cannot be
swapped, and the mailbox is cleared when sharing ends. A student retries until the camera starts. Signalling and
peer glue are unit-tested (relay 20, RTC 5); a two-camera LAN session was **not** run in this container, so
real-device video remains unverified (ADR-046). 487 web tests in 34 files; 103 launcher tests.

## Milestone 35 — a diagram moves as one (2026-12-27)

`BoardObject.group` binds two or more objects; `Board.group/ungroup` writes the binding in one undo step.
`moveBy` moves every member by the same delta, clamped by the group's bounding box, so a member at the edge
stops the group instead of tearing it apart; clicking one member selects the group and shift-click toggles it.
`BoardObject.locked` makes pointer moves, resizes and turns refuse while colour and highlight still work, and a
group with a locked member refuses the move. `raise/lower` paint the selection above or below everything else,
keeping its internal order, in one undo step. All three are buttons in the object toolbar with bn/en titles;
the fields persist in saved lessons because they live on the object (ADR-045). 494 web tests in 35 files; 94
launcher tests.

## Milestone 34 — the arm follows the lesson (2026-12-27)

`AvatarState.gesture` carries the board point the teacher is working at: `avatarView()` recomputes it from the
last text/equation line while writing or erasing, and the POINT action stores the pointed object's centre.
`gestureArm()` in `engine/rig3d.ts` is a pure planar two-bone solve (shoulder and elbow rotation about Z) that
picks the near-side arm, scales the box with depth and clamps to the arm's reach. Two marker meshes exist, and
only the aiming hand's is visible, so the pen is never in the idle hand. It aims rather than reaches: a line
farther than an arm's length stops the hand short, and there is no wrist or full-body IK. Watched in Chromium:
the arm turns to the left-hand line and the marker follows (ADR-044). The **number line is now a real object**:
`SYSTEM.DRAW.NUMBER_LINE` draws an axis with a tick and a Bengali/English numeral at every integer from -5 to
5, instead of the old plain line. 488 web tests in 35 files; 94 launcher tests.

## Milestone 33 — a free 3D teacher (2026-12-27)

`engine/rig3d.ts` is a pure ten-joint rig (`poseAt`, `blinkAt`) tested without a display; `avatar3d/scene3d.ts`
builds a low-poly humanoid from Three.js primitives — no mesh, texture or character licence, MIT dependency
only — and animates walk, write, erase, point, talk, turn, blink and the mouth from the same classroom state.
Three.js is a **lazy** chunk (538 kB / 134 kB gzip) behind the teacher's `3D avatar` toggle, persisted in
`localStorage`; WebGL2 absence, scene failure or context loss falls back to the SVG figure. The loop is capped
at 30 fps, DPR at 2, has no shadows, pauses in a hidden tab and disposes all GPU resources on unmount. The
renderer was watched in this container's Chromium (head, face, torso, hands, marker, shadow, writing pose), so
it is on by default; Windows/macOS, low-end GPUs and student devices are still unverified (ADR-043). The avatar
box is 80% of the board height and stands on its floor, so the head is no longer clipped (ADR-036 amendment).
485 web tests in 35 files; 94 launcher tests.

## Milestone 32 — the mouth follows the real voice (2026-12-27)

`engine/lipsync.ts` maps each audio frame's RMS to a smoothed mouth openness (attack faster than release,
clamped, NaN-safe); `VoicePanel` pushes the microphone level so the teacher's own window lip-syncs, and
`StudentAudio` pushes each decoded relay frame and closes the mouth after 420 ms of silence. `AvatarLayer`
renders it through `useSyncExternalStore`, so the silent figure mimes the teacher the student hears. The
canned `mouthTalk` keyframe is gone; a CSS `blink` (transform only) keeps the face alive and respects
`prefers-reduced-motion`. The relay now refuses an oversized frame (`413`, 24 000 base64 chars) and a
flooding publisher (`429`, 40 frames/second) before parsing — one POST fans out to every student, so bounds
cap the amplification factor. 477 web tests in 34 files, 103 launcher tests; `tsc` and build clean (ADR-042).

## Current milestone

**Milestone 16 — a share link the teacher can end.**
The audit found the worst hole in the product: `GET /api/classroom/<room>/stream` served the live board to
anyone who could reach the launcher — measured on a fresh process, `200 text/event-stream` with no credential
— and a share link was a payload the *browser* checked, so “Stop sharing” could not recall a copy. Now the
launcher owns the share: it creates a session with an independent random room, an optional scrypt password,
an optional expiry, and hands the student a short-lived **ticket** (HMAC over share id + expiry) in a
per-room `HttpOnly` cookie. The relay's stream fails closed, checks the ticket on every connection *and* every
heartbeat, and `DELETE /api/share/<id>` writes `event: closed` and ends the viewers already watching. The
student link keeps the share id in the fragment and only the room in the query, so the capability never
reaches Referer headers, logs or history. Verified in Chromium: a password share gates the student, mirrors
the teacher's equation, and after *Stop sharing* the student page says *শেয়ার বন্ধ / sharing ended* while a
reload gets `403` — and the teacher keeps teaching (docs/06-delivery/mvp-verification.md, ADR-025).

**Milestone 15 — a spoken sentence becomes a graph.**
“এক্স স্কোয়ার বিয়োগ চার এর গ্রাফ আঁকো” now places a real plot on the board: axes, ticks labelled in the
classroom's language (বাংলা or English digits), and a curve sampled from the exact engine — 241 points at
rational positions, so integer points carry no floating-point error. The curve is stored *with the object*
(`plot: {expression, latex, pretty, window, points}`), so a restored lesson and a student window draw exactly
what the teacher saw and the renderer never evaluates mathematics. A quadratic is framed around its vertex,
so `x² − 4` shows both roots; a line always includes the origin. Only polynomials up to degree 6 are accepted —
`1/x` or `x^2 = 4` is refused in words rather than approximated. The teacher can point at the graph
(`গ্রাফটা দেখাও`) and erase it (`গ্রাফটা মুছে দাও`), and when two graphs match, the classroom asks and erases
the one named by id (`WB-000002 মুছে দাও`) — the advice the log had been giving without the lookup to back it.
Measured in a real browser: 5–21 ms from sentence to DOM for the teacher, 69 ms to a student window on the
LAN relay, 4.3 KB per graph in the saved file (docs/06-delivery/mvp-verification.md, ADR-024).

**Milestone 14 — the teacher's command book lives in the classroom file.**
Milestone 13 kept the book in browser storage; clearing the profile lost it. It now lives in
`crates/vclass-core` (schema 2: `commands` + `command_history`, migrated in place from a v1 file) and is
reached through `commands_list` / `commands_put` / `commands_delete` / `commands_history` on the line
protocol and `/api/commands` over HTTP, teacher-only. The merge rule is version-based and refuses to guess: a
newer version wins, an identical record is `unchanged`, and an equal version with different words is
reported instead of overwritten. The editor shows the outcome in one line, so a conflict is a sentence the
teacher reads, not a silent loss. Verified in a real browser, including a full `localStorage.clear()` that
brought every command back from the file (docs/06-delivery/mvp-verification.md).

**Milestone 13 — teacher-defined voice commands.**
A teacher writes their own aliases (Bengali, English, mixed), binds each to one action from a closed
allow-list, tests recognition, exports a pack, and the classroom matches those words *before* the built-in
phrases. Nothing in a command is executable; destructive commands always ask first, and two equally good
matches produce a question instead of a guess. Book, editor and classroom integration are implemented and
tested (48 new web tests), and teacher authority over saved classes now has launcher tests.

**Milestone 12 — the optional SymPy service.**
Milestones 1-11 are merged: classroom, speech control, sharing, spoken mathematics, any single unknown,
offline launcher, LAN relay, drawing and pointing, lesson replay, simultaneous equations, and autosave with
a live student window. Milestone 12 adds a local Python + SymPy service for the mathematics the offline
engine does not own (calculus, cubics, pairs) and for a second opinion on speech the fast parser rejected.
It is a sidecar: with it stopped, every earlier milestone behaves exactly as before.
Next: the Three.js avatar (see `docs/03-architecture/stack-assessment-2026-12.md` §7).

## Implemented and tested

Engine (`apps/web/src/engine`, no React, portable to a desktop shell):

- **Writing state machine** — `IDLE → WRITING ⇄ PAUSED → RESUMING → WRITING → COMPLETED`,
  two-phase resume, cursor preserved across pause, every transition (including no-ops)
  recorded in `history` with a timestamp. Full 5×6 transition matrix is tested.
- **Speech classification (spec Part 8)** — every utterance is labelled `action`,
  `dictation` or `explanation` before anything executes. Dictation mode can be switched by
  voice (`শুধু বুঝিয়ে দাও` / `যা বলছি তাই লেখো`) or by the UI switch; explanations are
  acknowledged and pose the avatar as talking to the class instead of writing.
- **Natural first-person control (spec Part 7)** — 41 spec sentences are covered by tests
  (write, pause, resume, finish, erase, correct, move, face board, face students), Bengali,
  English and mixed. Past-tense narration (`থামিয়ে দিয়েছিল`) does not trigger an action.
- **Safe destructive actions (spec 7.5)** — an erase with no identifiable target asks a
  question and waits; `হ্যাঁ` / `yes` executes, `না` / `no` drops it. The board is never cleared.
- **Any single unknown** — "তিন ওয়াই বিয়োগ চার সমান আট" is written, solved and rendered in `y`;
  a second unknown is refused in words the teacher can act on.
- **Deterministic maths** — exact rational parser, linear and quadratic solving with steps
  (Δ, formula, substitution, roots), simplify/expand/factor/evaluate/mean/median/mode, whole-number GCD/LCM and percentages.
- **Spoken mathematics** — "তিন এক্স স্কোয়ার যোগ পাঁচ এক্স যোগ ছয় সমান শূন্য" is written as
  `3x^2+5x+6=0`; Bengali number words 0-99, hundreds and thousands, English number words,
  operators, decimal point, powers, brackets. Conversion is guarded by the parser, so prose that
  merely contains a maths word stays prose.
- **Object board** — stable ids, versions, labels, z-order, undo/redo, selective erase,
  sliding surface so a full board scrolls instead of overwriting the first lines.
- **Avatar** — idle/walk/write/erase/point/talk poses, facing board or students, drag + buttons.
- **Student view** — live mirror over `BroadcastChannel`, read-only, no cursor or controls.
- **Graphs (milestone 15)** — `engine/math/plot.ts` samples a polynomial exactly and frames it for teaching;
  `PLOT` is an intent, a classroom action and an entry in the teacher's command allow-list; `BoardLayer`
  draws axes, ticks, grid and the clipped curve for teacher and student alike; `engine/nouns.ts` resolves
  “গ্রাফটা/বৃত্তটা/সমীকরণটা” to a kind when the label does not match.
- **Persistence** — IndexedDB sessions plus 900 ms autosave and resume after a reload.

Shell: installable PWA, offline app shell, bundled OFL Bengali font.

## Partially implemented

| Area | State | Gap |
|---|---|---|
| Speech input | browser Speech API by default; optional whisper.cpp `POST /asr` | model not bundled and Bengali accuracy is unmeasured |
| Student sync | `BroadcastChannel`, same machine | no LAN or internet transport |
| Sharing | launcher share sessions: independent room, scrypt password, expiry, revocable, ticket-gated stream; definitions persist beside the classroom DB | no accounts or per-student identity; restart ends streams and invalidates tickets but existing links can rejoin; cross-origin student pages cannot use the ticket cookie; portable payload links remain unrevocable |
| Maths | offline engine: single unknown of any letter, linear/quadratic solving, factoring, mean/median/mode, GCD/LCM, percentages, exact polynomial plots to degree 6; with the optional AI service: cubics, calculus, equation pairs, substitution | non-polynomial functions, spoken x-ranges/zoom, trigonometry, numerical methods |
| AI service | `services/ai` (Python + SymPy) — calculus, cubics, pairs, and an intent second opinion; started by the launcher, proxied same-origin, loopback only (ADR-018/020) | not bundled into an installer yet; no ASR/TTS/LLM in it |
| Avatar | low-poly procedural 3D figure by default where WebGL2 exists (ADR-043); SVG fallback and toggle; energy-envelope lip-sync to the relayed voice (ADR-042); CSS blink | the 3D figure is not photoreal and was watched only in Chromium here; no glTF rig, no phoneme visemes, no on-device measurement; no bundled offline TTS |
| Accounts / roles | none | teacher-only control is a UI boundary, not a security boundary |
| Custom commands | registry, editor, packs, book in the classroom file (schema 2) with a two-way version merge, 48 + 10 web and 10 Rust tests | deletions are not replicated between devices (no tombstones); no multi-step macros; no partial-prefix matching |
| One writer per room | publisher lease (`x-vclass-publisher`, 10 s), a second window gets `409` and a visible warning | the lease trusts the id a client sends: it protects cooperating pages, not an attacker — the token is the authority boundary |

## Known bugs and limits

- No authentication, so "teacher only" is enforced by the interface alone. The command book is teacher-only
  on the wire, but "teacher" means "has the token, or is on this machine" — not a signed-in person.
- A command deleted in the editor on one device is not deleted in the file, so it reappears on the next pull
  from another device. Deletions need tombstones and a compaction story before they can replicate.
- The browser recognition path may need the browser speech service/network; no offline ASR model ships, so typing is the reliable offline path.
- A **portable** share link (no launcher running) still cannot be recalled once copied — the panel says so.
  With the launcher running the link is a revocable session persisted beside the classroom database.
  Restarting ends open streams and invalidates tickets; an unexpired share can be rejoined from its link.
  There is no per-student identity, so a link is a capability for the class,
  not for a named person.

## Architecture decisions

1. **One web app, engine separated from views.** `Classroom` is the only writer; views
   subscribe through `useSyncExternalStore`. This keeps a Tauri shell a packaging step.
2. **No server in the core loop.** Board state lives in the client; the student view mirrors
   it. Remote viewing is a separate, later milestone with its own transport.
3. **Deterministic maths.** No LLM performs arithmetic; expressions are parsed and solved
   by our own exact-rational engine.
4. **Speech is classified, not keyword-matched.** Modes and context decide, ambiguity asks.

## Dependencies

React 18, Vite 5, TypeScript 5, KaTeX, Vitest, `@fontsource/noto-sans-bengali`.
No server, no external API, no CDN, no paid service.

## Test and build results (milestone 16)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npx vitest run` | **378 passing** in 23 test files |
| `npx vite build` | success |
| `npm test` in `apps/desktop` | **39 passing** (`node --test`) |
| `cargo test` in `crates/vclass-core` | **28 passing** (10 commands, 3 sidecar, 15 store) |
| `pytest` in `services/ai` | **29 passing** |
| GitHub Actions `verify.yml` | four jobs, all green |
| Browser verification | pause keeps the board; an explanation is not written and poses the avatar as talking; a password share link gates the student page, rejects a wrong password, then mirrors live updates; a spoken Bengali quadratic is written as a rendered equation; a spoken equation in *y* is written and solved step by step to `y = 4` |

Evidence: `docs/06-delivery/mvp-verification.md`, `apps/web/README.md`.

## Plot by voice (milestone 15, verified 2026-12-27)

- `engine/math/plot.ts`: exact sampling (241 rational points over [−6, 6]), `prettyPoly` captions (`y = x² − 4`,
  `f(y) = y² − 1`), 1/2/5 tick steps, Bengali digits for axis labels, quadratic framed around its vertex.
  Refuses equations, non-polynomials, degree > 6, and empty input with a specific reason (13 engine tests).
- `Action` gained `PLOT`; `extractPlotExpression` reads spoken Bengali (`spokenMath`), typed notation, and
  English, and asks when the sentence names no expression; a narration about a graph never opens a question
  (14 classroom/command tests). `BoardObject.plot` is copied deeply into snapshots, so undo/restore never
  share a curve with the live board.
- `BoardLayer` draws a `plot` object as a clipped 241-segment path with grid, axes, ticks and caption, in both
  the teacher and student views; the curve's stroke is fixed, its ink follows the board theme.
- Command allow-list: `{kind: 'PLOT', input}` is validated by probing `plotFunction` at save time, so a command
  that cannot be graphed is refused by the editor, not by the classroom.
- Defects found while verifying: an object id was unspeakable although the log told the teacher to say it
  (`extractQuotedLabel` + `findByLabel` now understand `WB-000003`); Bengali nouns with the definite suffix
  (`গ্রাফটা`) matched nothing (`engine/nouns.ts`, kind-based fallback, used only after label matching fails).

## Last verified commit

`c2ee3cf` — milestone 17 on `main`: the installer, the app window and the hardware report. GitHub Actions
run `52084272697` is green in all four jobs with **382 web tests in 24 files**, 56 launcher tests, 29
AI-service tests and 28 Rust tests.

`86bd95e` — milestone 16 on `main`: revocable, launcher-enforced share sessions. GitHub Actions run
`52080881185` is green in all four jobs (web types/tests/build, AI service, Rust core, launcher) with **378 web
tests in 23 files**, 39 launcher tests, 29 AI-service tests and 28 Rust tests. The browser evidence in
`docs/06-delivery/mvp-verification.md` was taken against this build. Milestones 15 and 14 sit at `cafb7a4` and
`4073e70`.

## Desktop launcher (milestone 6, replaced in milestone 37)

The original zero-dependency Node server became `crates/vclass-server`, an Axum/Tokio binary. It serves
the built classroom from a folder, refuses paths outside the root, sends a local-only CSP, and opens a
browser app window. The Node version and its 7 integration tests were deleted in milestone 37.

A native shell is **not** claimed: there is no Tauri installer, and this container has no display. The
Windows release is a portable zip (`vclass-server.exe` + `apps/web/dist`).

## Two unknowns (milestone 10)

A pair of linear equations is now a first-class board object and a solvable problem, not a refusal.
`apps/web/src/engine/math/system.ts` reads `ax + by = c` in exact rationals, keeps the pair on the board
as a rendered `cases` block, removes *y* by cross-multiplication, shows D, Dx, Dy, both values, and
checks the answer against **both** original equations before anything green is written. A wrong pair
never reaches the board: the check throws first.

Ways the teacher can ask:

- Say the whole pair in one breath: "এক্স যোগ ওয়াই সমান পাঁচ, এক্স বিয়োগ ওয়াই সমান এক — দুই সমীকরণ
  সমাধান করি।" The spoken-maths layer now accepts a pair (it used to fall back to plain text) and finds
  the maths run inside a sentence that ends in prose.
- Write the two lines first, then say only "দুই সমীকরণ সমাধান করি" — the last two x/y equations already
  on the board are solved.
- With nothing to solve, it asks which two equations instead of guessing.

Parallel and coincident lines are answered in words ("no solution", "infinitely many solutions"). One
line with two unknowns still cannot be solved alone and says so.

Verified in the live teacher window and in a second window as a student: the pair was written, the
solver added `remove y: (a₁b₂−a₂b₁)x = c₁b₂−c₂b₁`, `−2x = −6`, `D = −2, Dx = −6, Dy = −4`,
`x = 3`, `y = 2`, the check line, and the green `x = 3, y = 2`; the student window showed the same board
with no teacher controls.

Alongside it, "Open student view" is now a plain link with `target`, so a blocked popup can no longer
replace the teacher's own window with the student view (it did, and the classroom was lost from that
window).

## Replay (milestone 9)

While the class runs, every change is recorded on a tape of board frames (pruned to 300 by thinning the
middle, never dropping the first frame or the newest). "পুনরায় দেখুন / Replay lesson" scrims the tape
with a slider and a play button; "ফিরে যাও / Back to live" puts the live board back exactly as it was.
Replay only looks — it never edits the board or the tape — and a saved session carries its tape, so a
teacher can reopen last week's lesson and show how the board got to its final state.

Verified in the live teacher window: wrote "প্রথম লাইন: x = 1" and "y = 2" (5 frames recorded), entered
replay at frame 1 (empty board), scrubbed to frame 3 (both lines), then returned to live with both lines
untouched.

## Figures and pointing (milestone 8)

"একটা বৃত্ত আঁকো" adds a real board object (circle, line, arrow, triangle, rectangle) with a Bengali
label the teacher can erase later; "এইটা দেখাও" walks the virtual teacher beside the newest object and
holds the `point` pose. Pointing is non-destructive, so it may fall back to the newest object; on an
empty board it asks what to point at instead of guessing. Words like "লিখি" or a maths sentence never
become a drawing — the draw verb must be present.

Verified in two live windows: the teacher on `work-1` said "একটা বৃত্ত আঁকো" then "এইটা দেখাও", and the
student on `work-2` saw the circle with the avatar standing beside it, arm raised.

## LAN classroom (milestone 7)

`apps/desktop/relay.mjs` turns the launcher into a classroom relay, so students on the same Wi-Fi watch
the live board on their own phones instead of crowding around one screen.

- `POST /api/classroom/:room/state` with `x-vclass-token` — the teacher publishes the authoritative
  snapshot; `GET .../stream` — students subscribe over SSE; `GET .../meta` — sequence and viewer count.
- The publisher is throttled and coalesced: only the newest state matters, so a slow link drops frames
  rather than queueing them. A relay failure never stops the lesson — the same-machine channel and the
  local classroom keep running.
- Students are read-only: the token is never sent to a student page, and the share link carries the relay
  address and room but not the token.
- Verified across two real hosts: the teacher app on `work-1` published to the relay on `work-2`, and the
  student page there showed `4x + 2 = 18` with the `Live · LAN` badge and one viewer counted.
- 12 tests cover address parsing, room-id sanitising, token rejection, sequence counting, SSE delivery of
  the current state and of later updates, invalid bodies, and the shell still serving next to the API.

Audio and video are **not** streamed: the avatar and voice are rendered in each student's browser, which
is why the Tier-B avatar exists. Camera-based classes over the internet are the SFU milestone.

## Autosave, restore, and a saved class on disk (verified 2026-12-27)

- `crates/vclass-core` (Rust, `cargo test --release`: 15 passed) owns one SQLite file: sessions, the event
  log, the audit trail, monotonic revisions, and a `verify` that reports an edited snapshot or a rewritten
  event row. `apps/desktop/store-api.mjs` is the HTTP face; `apps/web/src/session-store.ts` the client.
  Without the binary the launcher says so and the app keeps classes in IndexedDB (ADR-017).
- The teacher page autosaves a dirty board every 3 s and restores it on load; an empty board is never
  written over a real class, and a failed restore is shown instead of a silent blank board.
- Verified in one fresh Chromium profile against the built app: maths panel solve → autosave row with all
  5 lines → reload → `5 objects … Previous class restored`; `একটা ত্রিভুজ আঁকো ABC` → `ABC মুছে দাও`
  removed only that figure; `3x + 4y = 12 মুছে দাও` erased exactly that line; a second window opened as
  `?view=student` through the SSE relay showed the same board with `AI-generated instructor` and no
  teacher controls; narration wrote nothing while dictation wrote; `এখন বাংলায় লেখো` → `Now write in
  English` switched inside one lesson and the saved snapshot ended with `lang: "en"`.
- Defects this found and fixed: maths results never notified (so autosave and students never saw them);
  an empty snapshot could overwrite a good class; spaced equations never matched board text, and the draw
  intent dropped the figure's name; `y = 3x + 1` was written as `y = 3y + 1`; store reads could be served
  from the browser cache.

## Command book in the classroom file (milestone 14, verified 2026-12-27)

- `crates/vclass-core` schema **2**: `commands` and `command_history`, `put_commands` with a transactional
  merge (newer wins, identical is `unchanged`, equal-version-different-words is refused, `expected_version`
  mismatch is `StaleRevision`), `delete_command` and `command_history`. Limits: 16 KiB per record, 200 per
  write, ids limited to `A-Z 0-9 . _ -`. A v1 file is migrated in place; a file from a newer schema is
  refused instead of damaged (28 cargo tests).
- HTTP: `GET/POST /api/commands`, `DELETE /api/commands/:id`, `GET /api/commands/history` — all teacher-only
  (token, or loopback + same origin). A student on the network gets `403` before the store is touched.
- Web: `command-sync.ts` reconciles the book with the file (`syncBook`), `CommandBook.adopt` takes a record at
  the file's version without bumping it, the book notifies subscribers so the editor list follows a pull, and
  the editor shows one line: pulled / sent / in step / conflict. Every local edit mirrors to the file 800 ms
  after the teacher stops typing.
- No launcher, no file: the sync reports “commands stay in this browser” and nothing else changes.
- Defects found while verifying: the service worker cached `/api/` (so the book could never move again), a
  stale `target/release` core binary hung every new op for 5 s, and the relay's CORS list would have blocked a
  cross-origin teacher page.

## Share sessions (milestone 16, verified 2026-12-27)

- `apps/desktop/share-api.mjs` (new): share registry — `POST/GET /api/share`, `DELETE /api/share/:id`,
  `GET /api/share/:id/info`, `POST /api/share/:id/open`, `POST /api/share/:id/close`. scrypt + `timingSafeEqual`
  passwords, 8 attempts / 5 minutes per share+peer, optional expiry (max 24 h), 32 live shares, in-memory by
  design. Ticket = `id.exp.HMAC-SHA256(per-run secret)`, cookie `vclass_share_<room>`, `HttpOnly; SameSite=Lax;
  Path=/api`. `authorizeViewer(req, room)` is the only way into a stream.
- `apps/desktop/http-guards.mjs` (new): `isLoopback`, `sameOrigin`, `mayWrite`, `peerKey`, `json`, `readBody`,
  `cookieValue`, `cookie` — the four copies of the teacher rule in store/relay/AI-proxy became one.
- `apps/desktop/relay.mjs`: `requireViewerAuth` defaults to **true** (deny by default), `authorizeViewer` verdicts
  honoured, heartbeat re-checks the ticket and emits `event: closed`, plus `closeRoom()` and `roomStats()`.
- Web: `share.ts` gained the launcher client (`createServerShare`, `listServerShares`, `revokeServerShare`,
  `serverShareInfo`, `openServerShare`, `leaveServerShare`, `launcherShareSupport`, `readShareIdFromHash`,
  `serverShareLink`, typed `ShareRequestError`); `StudentView` gates on the launcher's answer and reacts to a
  closed stream; `SharePanel` creates/list/revokes launcher shares and falls back to the portable link with an
  honest label; `relay.ts` publishes config changes so a share created after load starts mirroring at once.
- Defects found while verifying: the stream was open to the network; the room was derived from the share id
  (printed the capability in the query); the publisher ignored a share created after page load; password
  attempts were unlimited.

## Install on a laptop or desktop (milestone 17, verified 2026-12-27)

- `apps/desktop/install.mjs` is the installer: it builds the web app, builds the Rust store when `cargo`
  exists, and writes a **real launcher for the OS** — `.desktop` entry + `vclass` command (Linux), a
  double-clickable `V-Class.app` bundle (macOS), `vclass.cmd` + Start-menu shortcut (Windows, via
  PowerShell `WScript.Shell`). `--check` reports hardware; `--uninstall` removes exactly what it wrote.
- `apps/desktop/app-window.mjs` opens the classroom in a Chromium **app window** (`--app=`, no tabs, no
  address bar) when Chrome/Edge/Brave/Chromium is installed, and falls back to the system handler.
- `apps/desktop/system-info.mjs` answers **what this machine can do** (Vclass.md §15): OS, CPU, RAM,
  best-effort GPU (`system_profiler` / `nvidia-smi`+`lspci` / `Get-CimInstance`), and three verdicts —
  classroom, maths service, and voice marked **not built yet** whatever the hardware. Thresholds are
  documented as estimates, not measurements.
- `GET /api/system` serves that report **loopback only** (`403` for a student's phone), and the teacher
  sidebar shows it as **This computer** (`apps/web/src/components/SystemCard.tsx`, `src/system.ts`).
- Verified: `node install.mjs --no-build` with a temporary `HOME` wrote both Linux entries; the written
  launcher started the server and found the SQLite store; `/api/system` answered `200` with real hardware
  (`AMD EPYC 9B14`, 4 cores, 15.6 GB) and `403` on the LAN address; the card rendered in Chromium
  (comfortable / comfortable / not built yet); 17 new launcher tests, 4 new web tests.
- Not built: a signed `.exe`/`.dmg`/`.AppImage` (needs Tauri on a machine with WebKitGTK — ADR-015/019).
- A `HOME` override hides pip's user site, so SymPy looks missing; that is the environment, not a bug.
- This work landed in `c2ee3cf`, whose subject says "fix(install)…" because a temporarily unset `HOME` had
  hidden the git identity when the intended commit ran. The diff is the installer; the subject is wrong,
  the history is not rewritten.

## Desktop application and hardware profiles (milestone 18, superseded in milestone 37)

- The Electron 33 shell and `electron-builder` NSIS configuration were **deleted** in milestone 37. The
  classroom now starts from `crates/vclass-server`; the browser app window replaces the Electron window,
  and the Windows workflow publishes a portable zip instead of an installer. ADR-027/ADR-048 record the
  move; a Tauri shell remains a later step, not a claim.
- The hardware profile still comes from `/api/system` and caps board objects/background tasks. It has not
  been measured on 8/16/32 GB hardware.
- **Hardware profiles** (ADR-028): `chooseProfile()` turns RAM/cores into `low | balanced | high | advanced`
  with enforceable budgets (board objects, background tasks, 3D allowed) and readable reasons; a GPU is
  reported but never promotes a machine. Surfaced by `node install.mjs --check`, `GET /api/system` and the
  teacher's **This computer** card (`profileLine()`).
- Documents added because the product needs them: `INSTALLATION.md`, `BUILD.md`, `KNOWN_LIMITATIONS.md`,
  `TESTING.md`, `SECURITY.md`, `THIRD_PARTY_LICENSES.md`, `ARCHITECTURE.md`, `CHANGELOG.md`.
- **Verified:** GitHub Actions run **`52094670976` on `main`** (commit `dbe058d`) is green in 2m53s and produced
  **`V-Class-Setup-0.1.0-x64.exe`, 83,250,631 bytes (79.4 MiB)**, plus its `.blockmap`. The file was downloaded
  from the run and measured here. What that does *not* prove: nobody has run it on Windows yet.
- Three real defects were found by that Windows job, all fixed: CRLF text in a source-shape test, the SHA-256
  object format breaking `actions/checkout`, and install plans using the host's path separator instead of the
  target OS's.
- Not done: nobody has launched the installer on a real Windows machine, no profile has been measured on real
  i3/i5 hardware, the budgets are reported but not enforced, the installer is unsigned.

## The profile now enforces a budget (milestone 19, 2026-12-27)

- `Board` carries a `limit`; `Classroom.setObjectLimit()` sets it and `budgetRefusal()` returns a
  bilingual message when the board may not grow. Every write path is guarded (draw, plot, dictated
  equation, dictated text, maths steps, answer): the teacher is told `বোর্ড পূর্ণ (500 objects) · board
  full: 500 objects on this machine` instead of losing a line silently.
- `TeacherView` asks the launcher once (`GET /api/system`, loopback only) and applies
  `report.profile.boardObjects`. No launcher, no limit: a plain browser tab is not capped by a guess.
- Erasing frees the budget again; a maths solution stops before it would overflow rather than leaving a
  partial derivation on the board.
- 4 new engine tests (refusal, reclaim after erase, no-profile, dictated overflow visible in the log).
  Web suite: **387 tests in 24 files**.
- Everything lands on `main` only: the `ci/windows-installer` branch is deleted and
  `release-windows.yml` now builds on every push to `main` (plus `v*` tags), so no branch or pull
  request is ever needed.

## Milestone 20: the app adapts where the teacher can see it (2026-12-27)

- **Pre-flight check before the window opens** (`apps/desktop/electron/readiness.mjs`): is the lesson
  folder writable, is there about 1 GB free? Those two can stop a class, so they are blockers and the
  app refuses to start **before touching anything**, with text that says nothing was changed. A probe
  that could not run reports "not measured" and never blocks. Missing symbolic maths and speech are
  reported as optional, with what still works.
- **First-run note** names the folder where classes live, once, so a backup is possible before it is
  needed (a `first-run.json` flag, written only on success).
- **The low profile now changes rendering, not just numbers**: `applyProfile()` publishes
  `data-profile` on the document, and `styles.css` drops the stage shadow, the avatar's drop shadow,
  the panel blur and the long 520 ms avatar transitions on `low`. Nothing a lesson depends on is
  removed, only the cost. With no launcher the document says `unknown` and the full look stays.
- Tests: **6 readiness** (desktop), **3 profile-to-document** (web, one of which asserts the CSS rules
  really exist). Web **390 tests/24 files**, desktop **73**.

## Milestone 21: the icon, the visible board, and a lesson library (2026-12-27)

- **One icon, drawn from a source** (`assets/icon.svg`): chalkboard, the V, the amber assistant mark, the
  classroom's teal. `scripts/make-icons.py` renders the window icon, `favicon.ico`, PWA icons (maskable
  included) and a multi-resolution `assets/icon.ico`; the installer uses the `.ico` directly.
- **The board paints only what a window can see** (ADR-029): `visibleObjects()` keeps the visible window
  plus a 120-unit margin. On a 40-line board the painted set is a fraction of the stored objects; the
  board itself is unchanged (tested).
- **A lesson library**: the teacher types the lesson's name before saving (Bengali or English, 120 chars),
  the panel lists every saved lesson with when it was saved, a search box filters them, and each row can
  be opened or deleted. Names are bounded and whitespace-collapsed; an unnamed save falls back to the
  date instead of a session id.
- Tests: web **398/25 files** (up from 390), desktop **73**. `tsc` and `build` clean.

## Release v0.1.0 (2026-12-27)

<https://github.com/shahrukh275/V-class/releases/tag/v0.1.0> — public, not a draft.

| | |
|---|---|
| Commit | `3ee1475` on `main` |
| Built by | CI run `52097311344` (green, 2m34s) |
| Asset | `V-Class-Setup-0.1.0-x64.exe`, **83,323,392 bytes** (79.5 MiB) |
| SHA-256 | `3313c1e7c0eb2a8d6ef956529db55a3a67622bff23718bb771d46bd4b11bc419` |
| Verified here | downloaded from the run and hashed; **not launched on Windows** |

The release notes state the same limits as `KNOWN_LIMITATIONS.md`, in the place a teacher will read
them before installing.

## v0.1.1 — the 0.1.0 startup crash, fixed and guarded (2026-12-27)

**The bug the teacher hit.** `main.mjs` imported `./readiness.mjs`, but the packager only copied
`main.mjs`, `classroom-lines.mjs` and `package.json` into the asar, so the installed app died on launch:

    Error [ERR_MODULE_NOT_FOUND]: Cannot find module '...\resources\app.asar\readiness.mjs'

**The fix.** `readiness.mjs` (and the new `run-log.mjs`) are in `build.files`.

**The guard.** `apps/desktop/tests/packaging.test.mjs` reads the imports out of `main.mjs` and
`server.mjs` and insists every one of them is named in `build.files` / `extraResources`, and that no
module in `electron/` is left unpackaged. Reverting `build.files` to the shipped list makes the test
fail with exactly the sentence `readiness.mjs is imported by main.mjs but missing from build.files` —
verified here, not assumed.

**A second bug the new gate found.** The SQLite store was never packaged: `extraResources` pointed at
`crates/vclass-core/target/release/vclass-core.exe`, but the workspace puts cargo's output in
`target/release/`. Every installer up to 0.1.0 shipped without the store, so a real install could only
use the browser's IndexedDB. The path is corrected and a test pins it; the Windows job now lists the
asar and checks `resources/classroom/web` and `resources/classroom/bin/vclass-core.exe` before it writes
an installer, so this cannot ship again.

**Diagnosability.** `run-log.mjs` writes `logs/vclass-<date>.log` under the classes folder: every line
the classroom server prints, every crash (with stack), and a BOOT line with version and platform.
Crash and exit dialogs now name the log file, and the Class menu has "Show today's log file". A logger
that cannot write never throws.

Tests: desktop **81** (73 + 4 packaging + 4 run-log). Version bumped
to **0.1.1**, so the fixed installer is a new release rather than a silent replacement of a broken one.

## Release v0.1.1 (2026-12-27) — first release that starts

<https://github.com/shahrukh275/V-class/releases/tag/v0.1.1> (Latest). Supersedes v0.1.0, whose notes
now say plainly that it crashes on launch.

| | |
|---|---|
| Commit | `9ae2273` on `main` |
| Built by | CI run `52100504992` (green, 2m44s) |
| Asset | `V-Class-Setup-0.1.1-x64.exe`, **84,140,428 bytes** (80.2 MiB) |
| SHA-256 | `b7da2d828f5d12ef5ea6b43def8eb3d4add734f23bcd5738ede656d6f09d9864` |
| Completeness gate | CI listed the asar and printed `the asar and resources are complete` |
| Verified here | downloaded and hashed; **not launched on Windows** |

Fixed in this release: the missing `readiness.mjs` in the asar, and a SQLite store that had never been
packaged at all (wrong target path for a cargo workspace). Added: the run log and crash handlers.

## Milestone 22: move and resize a board object by hand (2026-12-27)

- **Drag to move, corner to resize** (ADR-030). Selection was decoration until now; a teacher who placed
  something slightly wrong had to erase and dictate it again. The drag session lives in a ref, screen
  pixels are converted to board units by `boardDelta()`, and every drag is exactly one undo step.
- A zero drag is not a change; a move cannot leave the board; a resize cannot go below 40×24.
- The teacher view now follows `classroom.subscribe()`, so a drag repaints immediately instead of waiting
  for the next command.
- Tests: web **404/25 files** (board editing 6 new), tsc and build clean; desktop 82.

## Milestone 23: a class is filed under subject, level and chapter (2026-12-27)

- **Schema 3** (ADR-031): `sessions` gains `subject`, `level`, `chapter` by an in-place `ALTER TABLE`, so
  an existing classroom file keeps every class. A v2 database opens and reports empty labels.
- Labels are trimmed, whitespace-collapsed and capped at 80 characters — they are labels, not storage.
- The launcher passes them through; the lesson library shows "গণিত · নবম শ্রেণি · সমীকরণ" under the name
  and its search now looks in all four fields.
- Tests: Rust **31** (18 store + 10 commands + 3 sidecar; 3 new), web **407/25 files** (3 new),
  tsc clean.

## Milestone 24: a model table that tells the truth (2026-12-27)

- **`ModelsCard`** (ADR-032) lists the speech/AI candidates with estimated size and memory, Bengali
  quality, licence status and a verdict for *this* computer ("fits", "licence blocks it", "too large").
  Every candidate is uninstalled: **no model pack ships in this build**, and the panel says so in
  Bengali and English. Nothing is downloaded.
- The budget rule is arithmetic: Windows and the classroom keep 3 GB, a model may use a quarter of the
  rest. 8 GB fits VAD + Whisper tiny (+ Sherpa if it were licensed); 16 GB adds Whisper small; 32 GB adds
  the small LLM. MMS TTS Bengali is CC-BY-NC, so it is never recommended.
- Tests: web **413/26 files** (6 new), tsc and build clean.

## Milestone 25: turn, copy and colour (2026-12-27)

- **`ObjectTools`** (ADR-033): a row under the stage with −15° / +15° / 90°, the current angle, copy,
  five ink swatches and a highlight toggle. With nothing selected it says so rather than pretending.
- Engine: `Board.duplicate` (new id, content and style copied, offset clamped), `Board.rotate` (angle kept
  in 0–359), `Board.ink`/`Board.highlight`; `Classroom.copySelected`/`paste` step 24 board units per paste.
  Colour strings are accepted only as `#rrggbb`, so no transcript can carry a URL into the canvas.
- Keyboard: Ctrl+C / Ctrl+V / Ctrl+D, `[` / `]` for a 15° turn, ignored while typing in a field.
- Tests: web **418/26 files** (5 new in board.test.ts), tsc and build clean.

## Milestone 26: a selection of several objects (2026-12-27)

- **Shift-click selects more than one object** (ADR-034), and the row under the stage acts on the whole
  selection: turn ±15°/90°, text size 14–96 px, copy, five inks, highlight toggle, with a count.
- `Board.updateMany` puts a multi-object change behind **one** undo snapshot, so one press takes the
  gesture back. An empty selection changes nothing and pushes no history.
- Documentation drift fixed: `KNOWN_LIMITATIONS.md` items 7, 12 and 13 no longer describe a board without
  rotation/copy/colour or a board that paints every object; `ARCHITECTURE.md` names ADR-034.
- Tests: web **423/26 files** (5 new), tsc and build clean.

## Milestone 27: rubber-band selection (2026-12-27)

- Dragging on empty board draws a dashed rectangle and selects everything it touches (ADR-035).
  `boardPoint` converts screen pixels to board units, `normaliseRect` handles a drag started at any
  corner, and a band shorter than 6 units is treated as a click.
- Tests: web **427/26 files** (4 new: rect normalising, pixel→board mapping, band selecting only what it
  touches and clearing when empty, edge-touch included).

## Milestone 28: the teacher stands as tall as the board (2026-12-27)

- **`engine/figure.ts`** (ADR-036) derives every joint from the height with the 7.5-head canon, and the
  avatar's height is now `BOARD_HEIGHT`, so the figure fills the board and keeps its proportions on any
  screen. The drawing gained a neck, ears, brows, nose, mouth, sloping shoulders, collar, elbow-bent arms,
  hands and a knee bend.
- **Still 2D SVG.** This is a stylised figure with human proportions; it is not a photograph, not a 3D
  model and not a likeness of a real teacher.
- **Voice is unchanged and still not offline**: no ASR model ships, and Electron has no Web Speech API.
  That remains the largest unbuilt promise.
- Tests: web **432/27 files** (5 new figure tests), tsc and build clean.

## Milestone 29: turning by hand, and repository hygiene (2026-12-27)

- **Rotate handle** (ADR-037): a knob above the single selected object; `angleTo` converts a pointer to
  0–359°, and the whole drag is one undo step (`updateMany(record=false)` after the first frame).
- **Hygiene from the audit:** `services/ai/.pytest_cache/` removed from git and ignored; the duplicate
  `delete/Vclass.md` (byte-identical to `vclass.md`) removed — it stays in git history.
- Tests run locally: web **436/27 files**, launcher **82**, Rust **31** (3+18+10), Python **29** — all green; tsc and build clean.

## Milestone 30: free models, chosen by the machine; a detector with no model (2026-12-27)

- **`engine/resources.ts`** (ADR-038): the free-model ladder (VAD, three ASR sizes, Bengali TTS — no key,
  no subscription) plus `planResident(ramGB)` that obeys both the **8/16/32 GB tier table** and a memory
  budget of 45 % of RAM after a 2 GB Windows reserve. `nextToUnload` fixes the release order.
- **`engine/vad.ts`**: energy + zero-crossing detection with a 180 ms minimum, 500 ms hangover and a 20 s
  ceiling — no model file, no network, tested on synthetic 16 kHz frames.
- The models panel now shows what *this* machine may run together, next to the statement that nothing is
  bundled: `vad-energy + asr-tiny-q5 + tts-bn — 648 of 2764 MB`.
- Tests: web **449/29 files** (13 new: 8 resource cases, 5 VAD cases), tsc and build clean.

## Verification, 2026-12-27 (with the maintainer's token)

CI is green on every recent commit, including HEAD `465ea9f` (verify `52110282980`, release-windows
`52110282883`). Releases available to the teacher: `v0.1.3` only — everything after it is in `main` and in
CI but not in an installer. `docs/07-audit/GAP_REPORT.md` §6 lists what cannot work at all, with the
reason and the evidence for each item (§7 records the CI ids, §8 the documented-but-unbuilt technologies).

## Milestone 31 — 0.1.4: the microphone opens, the plan is shown (2026-12-27)

- **Electron microphone permission** (ADR-039): `electron/permissions.mjs` decides — audio only, loopback
  pages only, camera and everything else refused — and `main.mjs` installs it as request **and** check
  handler. Before this the installed app could not obtain a microphone at all.
- **`engine/listen.ts` + `VoicePanel`**: the room's level, a speech light and an utterance count from the
  real microphone, with the honest line that no recogniser is installed.
- **A release blocker caught by the packaging tests**: `permissions.mjs` was imported but not in
  `build.files`; the suite failed and the file was added (launcher 87 cases).
- **Version 0.1.4** — everything since v0.1.3 (turning, colour, copy, multi-select, rubber band, board-height
  avatar, VAD, free-model plan, microphone) is in this installer.
- Tests: web **454/30 files**, launcher **87**, rust **31**, python **29**.

## Next task

Milestone 18 — the virtual teacher speaks. Every classroom behaviour exists except the voice: the figure
moves, points, writes and lip-syncs from a pose state machine, but there is no audio, so a student watching
alone reads the board instead of hearing the lesson. The target is a self-hosted voice path: a local TTS
(likely Piper/ONNX Bengali + English weights, benchmarked for intelligibility before it is adopted), the
teacher's own authorized voice sample driving prosody where licensing allows, and lip-sync animation driven by
the actual audio envelope rather than a guess — with the honest constraint that offline voice weights add tens
of megabytes to the installer and must be measured, not assumed, on the target classroom hardware.

Also open from milestone 15: a spoken x-range (“মাইনাস পাঁচ থেকে পাঁচ পর্যন্ত গ্রাফ আঁকো”), zooming an
existing plot, and tangents/asymptotes — all of which the stored window already makes possible. And from
milestone 16: a join log per share (who joined, when) so an institution can audit attendance; that needs
accounts.

## Audit against `VClass_Complete_Bangla_Requirements.md` (2026-12-27)

The requirements document was uploaded to `main` on 2026-12-27. Its section ২৭ asks for an audit rather
than trust in earlier status reports. This is that audit, section by section, at commit `107e5a8`.

| § | Section | Reality today |
|---|---|---|
| ১ | What V-Class is | Built as a desktop classroom app; the AI teacher exists as a 2D avatar that writes, not as a speaking teacher. |
| ২ | Users and market | Single teacher on one machine; no sign-up, no billing. |
| ৩ | All subjects and levels | Subject-agnostic engine; three free-text labels (subject/level/chapter). No subject-specific modules. |
| ৪ | Choosing a subject, making a class | Subject/level/chapter fields and a lesson library; no country/board/department picker. |
| ৫ | Teacher-controlled AI teacher | Typed commands work; voice uses the browser Speech API, not a bundled model. Writing state machine (idle/writing/paused/completed) exists in `writing.ts`. |
| ৬ | Custom command registry | Exists: add/edit/enable/delete with Bengali+English aliases, versioned, stored in SQLite with history. |
| ৭ | Avatar and teacher view | Low-poly 3D figure by default where WebGL2 exists (ADR-043), with drag, writing gesture, gaze and lip-sync to the real voice; SVG fallback. No photoreal model. |
| ৮ | Teacher view / student view | Two views; student view is read-only over a token-guarded LAN relay or the Go internet gateway. |
| ৯ | Whiteboard | Text, Bengali, equations (KaTeX), shapes, plots, imported image/PDF pages (up to 12), export; move, resize, rotate, ink, highlight, copy/paste, undo/redo, save, replay. |
| ১০ | Subject tools | None beyond maths and plots; no chemistry/biology/engineering modules. |
| ১১ | Deterministic maths | Rust + TS engines: arithmetic, algebra, linear/quadratic/simultaneous, factorisation, statistics, plots. Cubic/calculus need Python and are not bundled. |
| ১২ | Speech system | Browser Speech API for ASR; browser/OS `SpeechCard` for TTS; WER/CER harness. No bundled Bengali ASR/TTS model or viseme timeline. |
| ১৩ | Lessons and curriculum | Lesson save/list/search/filing with schema migrations; no slides, documents, question bank. |
| ১৪ | Student classroom and sharing | LAN relay or internet through the Go gateway; LiveKit SFU first with WebRTC mesh/TURN fallback; link and QR. No 100-student load test. |
| ১৫ | Assessment | Online MCQ quiz/exam through the Go gateway with a teacher report and an optional server-enforced timer; no assignment, attendance, marks book or proctoring. |
| ১৬ | Bilingual UI and typography | Bengali and English throughout; Bengali labels tested through the store round trip; no font QA on Windows yet. |
| ১৭ | Desktop app and installer | One Rust server with the built web app and SQLite store; per-user NSIS `V-Class-Setup-x64.exe` plus portable Windows zip; CI silently installs and starts the installed server on `windows-latest` (run `52832052420`), but **no GUI window, no Tauri bundle, no macOS/Linux installer, unsigned**. |
| ১৮ | Hardware-aware performance | Hardware probe picks a profile that caps board objects and background tasks; model table applies the memory rule. **No measurement on 8/16/32 GB hardware.** |
| ১৯ | Technology architecture | TypeScript/React UI + Rust server/core + Go online gateway + Python sidecar for symbolic maths. Node/Electron deleted; Tauri not built yet. |
| ২০ | Database and storage | SQLite (schema 3) with WAL, migrations, chain checksums, audit table, backups; single-writer by design, no file locking. |
| ২১ | Security and privacy | Loopback-only system/AI routes, teacher-only write guard, parametrised SQL, bounded inputs, colour strings restricted to `#rrggbb`. No accounts, no signing, no SBOM. |
| ২২ | Accessibility | Keyboard shortcuts, labels on inputs, Bengali/English text; no screen-reader audit, no captions (nothing speaks yet). |
| ২৩ | Copyright and licensing | Third-party notices for bundled code; every AI model candidate carries a licence status; the non-commercial TTS is never recommended. |
| ২৪ | Repository discipline | `main` only by request; no branches or PRs; every change documented (ADR 029–033) with tests and CI evidence. |
| ২৫ | Phased implementation | Phases 1–3 largely built, 5 and 6 partly, 4 and 8–11 not. See the milestones above for evidence. |
| ২৬ | Acceptance criteria | Web 537, Rust 43, AI 49 tests pass; installer acceptance and real-machine performance **not** verified. |
| ২৭ | Known limitations | `KNOWN_LIMITATIONS.md`, kept current with every milestone. |
| ২৮ | First test computer | Not done: no CPU model, RAM usage, storage, microphone or benchmark has been observed on the teacher's machine. This is the single largest gap in evidence. |
| ২৯ | Final goal | Not reached; the classroom, board and lessons are real, the speaking teacher and remote class are not. |

## Milestone 32 — Class 9 NCTB science pack (2026-12-28)

- **`apps/web/src/engine/science.ts`** (ADR-058): a deterministic, offline pack for the Class 9 subjects:
  - **physics**: 14 NCTB formulas (`v = u + at`, `s = ut + ½at²`, `v² = u² + 2as`, `F = ma`, `W = Fs`,
    `P = W/t`, `K = ½mv²`, `U = mgh`, `V = IR`, `P = VI`, `H = I²Rt`, `ρ = m/V`, `v = fλ`, `T = 1/f`),
    each with an explicit inverse for every symbol and an SI unit on the answer;
  - **chemistry**: a single-balance integer balancer over element counts, including parentheses
    (`Ca(OH)2`, `Al2(SO4)3`);
  - **glossary**: ~60 bilingual (bn+en) definitions for physics, chemistry, biology, general/higher
    maths, English grammar/literary terms and Bangla grammar terms.
- Wired into `intent.ts` before the generic maths verbs and into `classroom.ts` as the `SCIENCE` action;
  physics/chemistry reuse `writeOutcome`, a definition is written as a text object. bn / en / mixed
  phrasings are detected (`বল বের করো m=5 a=2`, `force বের করো m=5 a=2`, `find force m=5 a=2`).
- Nothing is guessed: an unknown word, a formula not in the table, or a reaction with more than one
  independent balance is refused with a question.
- Tests: web **558 green / 43 files** (30 new in `tests/science.test.ts`); `tsc --noEmit` and
  `npm run build` clean; `scripts/check-free.mjs` passes. C++/Rust/Go/Python keep their existing roles;
  no rewrite was needed for this curated table (see `KNOWN_LIMITATIONS.md`).
- **Not done**: bundled Bengali ASR/TTS, English/Bangla literature solving, redox/charge balancing,
  molar mass, and 3D subject simulations. Voice reaches the pack only through a browser transcript.

## Milestone 33 — Class 9 coverage v2: maths formulas, molar mass, Python `/science` (2026-12-28)

- **Formula table grew to 23 entries**: the 14 physics formulas plus 9 general/higher-maths entries —
  pressure, circle area, circumference, rectangle area, triangle area, Pythagoras, cylinder volume,
  sphere volume, simple interest — each solved for every symbol with units (`বৃত্তের ক্ষেত্রফল বের করো r=7`,
  `অতিভুজ বের করো a=3 b=4`, `সরল মুনাফা বের করো P=1000 r=5 t=2`).
- **Molar mass**: `M = Σ(count × atomic weight)` from a built-in table, with per-element steps; bn/en/mixed
  (`H2O এর মোলার ভর বের করো`, `molar mass of CO2`). Unknown elements are refused.
- **Python second opinion** (`services/ai/vclass_ai/science.py`, standard library only): balance + molar
  mass, a `/science` route on the local service, and 8 pytest cases. The Rust AI proxy's explicit
  allow-list gained `/science` with a unit test. The browser keeps its offline TypeScript table as the
  primary path; the service is optional, like SymPy.
- Tests: web **578 green / 44 files** (47 in `science.test.ts`, 3 in `ai-science.test.ts`), 8 pytest cases
  pass here without SymPy, and 1 new Rust test exists but could not be compiled here (`cargo` is absent);
  `tsc`, `npm run build` and the free-only gate are clean.
- **Still not done**: bundled Bengali ASR/TTS, English/Bangla literature comprehension, redox/charge
  balancing, 3D subject simulations. No claim of full NCTB coverage.

## Milestone 34 — Subject reference breadth across English, Bangla, Biology and Higher Math (2026-12-28)

- **Glossary grew to ~130 bilingual entries** covering all seven listed subjects:
  - **English** grammar and literary terms: parts of speech, subject/predicate, phrase/clause, narration,
    degree, article, punctuation, synonym/antonym, simile/metaphor, alliteration, hyperbole, irony,
    theme, protagonist;
  - **Bangla** grammar and literature: বচন, লিঙ্গ, পুরুষ, ক্রিয়ার কাল, বাচ্য, বাগধারা, প্রবাদ,
    সমার্থক/বিপরীত, উপমা, রূপক, কবিতা, গল্প, নাটক, প্রবন্ধ, জীবনী;
  - **Biology**: blood, heart, neuron, ecosystem, food chain, chromosome, gene, hormone, vitamin,
    digestion, excretion;
  - **Chemistry**: ionic/covalent bond, periodic table, atomic number, isotope, mixture, compound,
    solution, neutralisation, electrolyte;
  - **Higher/General Maths**: geometric progression, matrix, determinant, permutation, combination,
    probability, limit, average, profit/loss, simple interest, unitary method.
- `define` / `what is a …` / `… কী` works in bn, en and mixed; leading English articles (a/an/the) are
  stripped before lookup, and an unknown term is still refused.
- Tests: web **588 green / 44 files** (57 in `science.test.ts`); `tsc`, `npm run build` and the
  free-only gate are clean.
- **Still not done**: literature comprehension, essays, voice/narration *sentence transformation* and
  open-ended answers are not attempted — the glossary answers "what is X", not "rewrite this sentence".

## Milestone 35 — English/Bangla grammar tasks: synonym, antonym, degree, সন্ধি, সমাস (2026-12-28)

- **New deterministic grammar layer** (`apps/web/src/engine/grammar.ts`): curated synonym and antonym
  lists, the three degrees of 22 common adjectives, সন্ধি splits and সমাস labels. It reuses the `define`
  op, so the board writes `synonym of happy: joyful, glad, cheerful.` without a new command.
- **Three voice modes**: `synonym of happy` / `degree of good` (English-only);
  `happy এর সমার্থক শব্দ` / `বিদ্যালয়ের সন্ধি বিচ্ছেদ` / `রাজপুত্রের সমাস` (Bangla-only);
  `happy এর synonym কী` / `good এর degree` (mixed).
- **Refuses what it does not own**: an unknown word produces no action, never a guess.
- Tests: **15 new `grammar.test.ts` cases**; web **603 green / 45 files**; `tsc`, build and free gate clean.
- **Still not done**: sentence transformation (voice change, narration, degree of an arbitrary sentence),
  literature comprehension and essays.

## Milestone 36 — Higher/General Mathematics calculators (2026-12-28)

- **New `apps/web/src/engine/higher.ts`**: standard-angle trigonometry (`sin 30 = 1/2 = 0.5`), exact
  integer logarithms (an approximation is labelled otherwise), AP/GP nth term and finite sum, nPr/nCr,
  and simple probability as a reduced fraction. Wired as the `higher` SCIENCE op.
- **Three voice modes**: `sin 30` / `log base 2 of 8` / `ncr 5 2` (English-only);
  `সমান্তর ধারার ১০তম পদ a=2 d=3` / `সম্ভাবনা ৩ ১০` (Bangla-only); mixed Bangla+English keywords.
- **Refusals**: a non-standard angle, `r > n`, or `favourable > total` returns a reason, never a guess.
- Tests: **27 new `higher.test.ts` cases**; web **630 green / 46 files**; `tsc`, build and free gate clean.
- **Still not done**: arbitrary angles, general symbolic calculus (optional SymPy service), sentence
  transformation, literature essays.

## Milestone 37 — English/Bangla sentence transformation: voice, narration, বাচ্য, উক্তি (2026-12-28)

- **New `apps/web/src/engine/transform.ts`**: a curated exact-match table for English voice and narration
  and Bangla বাচ্য/উক্তি, reached through the `define` op.
- **Three voice modes**: `change the voice: He writes a letter.` / `change the narration: He said, "I am happy."`
  (English-only); `আমি ভাত খাই। এর বাচ্য পরিবর্তন` / `সে বলল, "আমি ভালো আছি।" এর উক্তি পরিবর্তন`
  (Bangla-only); `He said, "I am happy." এর narration পরিবর্তন` (mixed).
- **Refuses what it does not own**: an unseen sentence produces no action; `voice কী` still returns the
  glossary definition.
- Tests: **10 new `transform.test.ts` cases**; web **640 green / 47 files**; `tsc`, build and free gate clean.
- **Still not done**: a general transformer for arbitrary sentences, literature comprehension and essays.

## Milestone 38 — Momentum and chemistry numerics (2026-12-28)

- **Three new formula entries** in `apps/web/src/engine/science.ts`: momentum `p = mv`, moles `n = m/M`
  and molarity `C = n/V`, each solved for every symbol with units. The table is now **26 entries**
  (15 physics, 9 general/higher maths, 2 chemistry numerics).
- **Voice in three modes**: `ভরবেগ বের করো m=2 v=3`, `n বের করো m=36 M=18`, `C বের করো n=0.5 V=2`;
  a Bengali keyword (`মোল`) picks the moles formula over molarity.
- **Refusals unchanged**: missing values ask; a zero divisor returns an error.
- Tests: **9 new `physics-extra.test.ts` cases**; web **649 green / 48 files**; `tsc`, build and free gate clean.
- **Still not done**: gas law (ambiguous shared symbols with molarity), percentage composition, redox.

## Milestone 39 — Gas law and percentage composition (`chem` op) (2026-12-28)

- **New `chem` op** in `apps/web/src/engine/science.ts`: `chemNumeric` solves PV = nRT for whichever of
  P, V, n or T is missing (SI: Pa, m³, mol, K, R = 8.314), and the mass percentage of one element in a
  formula from the built-in atomic weights.
- **Three voice modes**: `gas law P=101325 V=0.0249 n=1` / `percentage of O in H2O` (English-only);
  `গ্যাস সমীকরণ P=101325 V=0.0249 n=1` / `H2O তে H এর শতকরা পরিমাণ` (Bangla-only); mixed keywords.
- **Refusals**: two or four gas values ask for exactly three; an element outside the formula is refused.
- Tests: **11 new `chem-numeric.test.ts` cases**; web **660 green / 49 files**; `tsc`, build and free gate clean.
- **Still not done**: non-SI unit conversion, mixtures, redox.

## Milestone 40 — Gas law units: atm, L, °C (2026-12-28)

- **`gasLaw` is unit-aware**: accepts Pa/kPa/atm/mmHg for P, m³/L/mL for V, K/°C for T, converts to SI,
  solves for the missing quantity, and reports the answer in SI **and** atm/L/°C.
- **Examples**: `gas law P=1atm V=24.9L n=1` → `T = 303.4626 K = 30.3126 °C`;
  `gas law V=24.9L n=1 T=27C` → `P = 100218.759 Pa = 0.989 atm`; `P=1atm V=24.9L T=300` → `n = 1.0116 mol`.
- **Refusals**: an unknown unit (`psi`), two values, or four values are refused.
- Tests: **5 new gas-unit cases** (16 in `chem-numeric.test.ts`); web **665 green / 49 files**; `tsc`, build and free gate clean.
- **Still not done**: mixtures, non-ideal gases, redox.

## Milestone 41 — Heat and lens formulas (2026-12-28)

- **Two new physics formulas** in `apps/web/src/engine/science.ts`: heat `Q = mcΔT` (Q, m, c, dT) and
  the lens formula `1/f = 1/v + 1/u` (f, u, v), each solved for every symbol. The table is now
  **28 entries** (17 physics, 9 general/higher maths, 2 chemistry numerics).
- **Lens disambiguation**: `u` and `v` also name velocity symbols, so the lens entry carries
  `requires: /(লেন্স|lens|1\/f)/`; without that word the velocity formula still wins.
- **Examples**: `তাপ বের করো m=2 c=4200 dT=10` → 84000 J; `লেন্স f বের করো u=30 v=60` → 20 cm;
  `লেন্স v বের করো f=20 u=30` → 60 cm.
- Tests: **7 new `physics-extra.test.ts` cases** (16 total); web **672 green / 49 files**; `tsc`, build and free gate clean.
- **Still not done**: lens magnification/sign conventions, heat loss, mixtures.

## Milestone 42 — Exam-style written answer on the board (2026-12-28)

- **`writeOutcome` now writes a student's answer script**: a প্রশ্ন/Question header, then সূত্র/Formula,
  মান বসিয়ে/Substituting and উত্তর/Answer, in the class language (`this.lang`). Latex lines are unchanged.
- **Both directions**: `W বের করো F=5 s=2` (bn) and `speak English` then the same (en); a chemistry
  answer (`H2O তে H এর শতকরা পরিমাণ`) gets the same script.
- **No duplicates**: re-saying a solved question hits the early return and writes nothing.
- Tests: **4 new `written-answer.test.ts` cases**; web **676 green / 50 files**; `tsc`, build and free gate clean.
- **Still not done**: free-form prose explanations, per-step Bangla for dynamic notes, handwriting export.

## Milestone 43 — NCTB "আমরা জানি," chain with the rearranged formula (2026-12-28)

- **`writeOutcome` writes the textbook chain**: প্রশ্ন/Question, "আমরা জানি,"/"We know,", the formula,
  its rearranged form, `=` substitution lines, then the answer.
- **`SOLVED` map** in `science.ts` gives the rearranged form for 16 formulas (velocity, force, work,
  momentum, heat, lens, Ohm, electric power, kinetic, potential, density, wave, period, mechanical power,
  moles, molarity); a formula without an entry just skips that line.
- **Lens example** (`লেন্স f বের করো u=2 v=3`): `1/f = 1/v + 1/u` → `f = uv/(u+v)` → `= 1/3 + 1/2` → `= 1.2 cm`.
- Tests: **6 `written-answer.test.ts` cases**; web **678 green / 50 files**; `tsc`, build and free gate clean.
- **Still not done**: prose explanation, handwriting export.

## Milestone 44 — Step-by-step arithmetic and the final sentence (2026-12-28)

- **Maximum arithmetic steps**: `SOLVED_PLAIN` gives the solved form as a plain expression, and a small
  parser/reducer in `science.ts` prints every operation (`(2·3)/(2+3)` → `6/(2+3)` → `6/5` → `1.2`).
- **Final sentence**: after the answer the board writes `f-এর মান 1.2 cm` (bn) or
  `the value of f is 1.2 cm` (en).
- **Lens example** (`লেন্স f বের করো u=2 v=3`): formula → `f = uv/(u+v)` → `= (2·3)/(2+3)` → `= 6/(2+3)`
  → `= 6/5` → `= 1.2 cm` → `f-এর মান 1.2 cm`.
- Tests: **8 `written-answer.test.ts` cases** (heat steps, English sentence, lens chain); web **680 green / 50 files**.
- **Still not done**: prose explanation, handwriting export, arithmetic on non-physics outcomes.

## Milestone 45 — Factorisation written like the textbook (2026-12-28)

- **`factorPolynomial` splits the middle term** for a monic quadratic with integer roots: `a² - 5a + 6`
  → `a² - 2a - 3a + 6` → `a(a - 2) - 3(a - 2)` → `(a - 2)(a - 3)` → `a = 2, 3`.
- **`writeOutcome` gives it its own script**: `দেওয়া আছে`/`Given`, the lines, then the sentence
  `উত্তর a এর নির্ণেয় মান 2, 3` / `Answer: a = 2, 3`; a quadratic without a rational split keeps the
  old lines.
- **Teacher dictation** already types what the teacher says (`লিখো …`); the same layout is used when the
  command comes from speech.
- Tests: **10 `written-answer.test.ts` cases**; web **682 green / 50 files**; `tsc`, build and free gate clean.
- **Still not done**: non-monic middle-term split, prose explanation, handwriting export.

## Milestone 46 — Textbook order and the middle-term side note (2026-12-28)

- **Split order follows the textbook**: the larger coefficient is written first, so `a² - 5a + 6` gives
  `a² - 3a - 2a + 6` → `a(a - 3) - 2(a - 3)` → `(a - 3)(a - 2)`.
- **Side note for the law**: before the split the board writes `b = r₁ + r₂, c = r₁r₂` with the label
  মধ্যপদ ভাগের নিয়ম / middle-term rule, so the student sees why the split works.
- **Order no longer pinned in tests**: factorisation is commutative, so the two engine tests check both
  factors are present instead of their order.
- Tests: web **682 green / 50 files**; `tsc`, build and free gate clean.
- **Still not done**: non-monic middle-term split, prose explanation, handwriting export.

## Milestone 47 — One line at a time (2026-12-28)

- **`STEP_MODE` / `NEXT_LINE` actions**: `ধাপে ধাপে লিখো`/`step by step` turns stepwise on; the solution
  is built as a queue and only the first line is written. `পরের লাইন`/`next line` writes one more,
  `সব লিখো`/`write it all` flushes the rest.
- **Default unchanged**: stepwise off writes the whole chain (all earlier tests still pass).
- **Phrase guard**: `এবার পরের ধাপে যাই` still means continue/resume, not next line (intent tests pin it).
- Tests: **11 `written-answer.test.ts` cases**; web **683 green / 50 files**; `tsc`, build and free gate clean.
- **Still not done**: a spoken cue per line (TTS), stepwise for non-solution actions.

## Milestone 48 — A dictated line is written as mathematics (2026-12-28)

- **`math/dictate.ts`**: a small expression parser renders fractions, products, powers and leading `=`
  lines as LaTeX, so `1/f = 1/v + 1/c`, `f = v*c/(v+c)`, `= 2*3/(2+3)`, `= 6/5`, `= a(a-3) - 2(a-3)` are
  equation lines instead of a merged prose blob.
- **Nothing is written automatically**: the teacher speaks the whole line; dictation writes that line only.
- **Prose still merges** into one text block, and two-letter equations keep the compact `2x+3y` form
  (acceptance tests pin both); `a = 2, 3` stays a written line, not `a = 23`.
- Tests: **12 `written-answer.test.ts` cases**; web **684 green / 50 files**; `tsc`, build and free gate clean.
- **Still not done**: Bengali numeral words inside a dictated formula, units rendered as math.

## Milestone 49 — Mixed-language spoken maths (2026-12-28)

- **`spoken.ts` now reads the board line as a teacher speaks it**: `by`/`বাই` → `/`, `into` → `*`,
  `square` → `^2`, bracket words (`open bracket`/`বন্ধনী খোলো`), and English/Bengali letter names
  (`ef`/`এফ` → f, `vee`/`ভি` → v, `see`/`সি` → c, …).
- **Symbolic lines without a digit are accepted** (`f=vc/(v+c)`) when they carry `=`, `/`, `^` or a digit;
  prose such as `আমরা জানি` and `the value is 5-3` is left untouched.
- **End to end**: `লিখো এক বাই এফ সমান এক বাই ভি যোগ এক বাই সি` writes
  `\frac{1}{f} = \frac{1}{v} + \frac{1}{c}` as an equation line.
- Tests: **17 `spoken.test.ts`** + **13 `written-answer.test.ts`** cases; web **689 green / 50 files**;
  `tsc`, build and free gate clean.
- **Still not done**: parentheses spoken as a pair without bracket words, Bengali numerals inside a formula.

## Milestone 50 — The board looks like a school blackboard (2026-12-28)

- **Default look**: `boardTheme` is `black` for a new classroom and for a snapshot without a theme; the
  surface is deep green (`#1e3b32`), the ink chalk white (`#f7f7ef`), with a soft chalk-dust gradient and
  a wooden frame drawn inside the board.
- **Voice switch**: `সাদা বোর্ড`/`whiteboard` and `কালো বোর্ড`/`blackboard` map to `SET_BOARD_THEME`;
  the teacher view toggle still works.
- **Layout unchanged**: lines stack in one left column with the sliding surface, so the result reads like
  a normal board rather than scattered cards.
- Tests: **60 `classroom.test.ts` cases** (new default + voice switch); web **690 green / 50 files**;
  `tsc`, build and free gate clean.
- **Still not done**: handwriting-style glyphs (the bundled Bengali font is a print face), per-line chalk
  jitter.

## Milestone 51 — The lens example, dictated line by line (2026-12-28)

- **Exact sample pinned as a test**: `আমরা জানি,` → `1/f = 1/v + 1/c` → `f = v*c/(v+c)` → `= 2*3/(2+3)`
  → `= 6/5` → `= 30` → `f এর মাণ 30` writes seven lines, each from one spoken sentence, nothing automatic.
- **Fixed**: a leading dictation verb (`লিখো`, `লেখো`, `write`, `note down`) was written onto the board;
  it is now stripped, so the line reads like a normal board.
- Tests: **15 `written-answer.test.ts` cases**; web **692 green / 50 files**; `tsc`, build and free gate clean.

## Milestone 52 — The student board prints mathematics, not LaTeX (2026-12-28)

- **Found in the browser**: the teacher view's activity list printed `written: \frac{1}{f} = ...`, i.e. LaTeX
  source, and the fractions rendered small and could collide with the next line.
- **Fixed**: `BoardLayer` renders in KaTeX **display mode** (stacked fractions, NCTB-page look); the activity
  list shows the line the teacher said (`written: f এর মান 30`); an equation line is **96** tall so the next
  line never touches a fraction. Verified in Chromium: the seven-line lens sample reads exactly as a book page.
- Tests: **16 `written-answer.test.ts` cases** (line height pinned); web **693 green / 50 files**; `tsc`, build,
  free gate clean.

## Milestone 53 — The teacher can be heard without the browser (2026-12-29)

- **Found**: the microphone depended on the host Speech API. Chrome has no Bengali service on every platform,
  and the offline path (whisper.cpp) was neither bundled nor good enough: measured on a synthetic Bengali
  sentence, whisper-tiny returned `Duik's job patch shaman shad`, whisper-base `2x ṭogpāt shaman shāt`, and
  whisper-small Telugu/Gurmukhi glyphs — none of them could ever match a Bengali command.
- **Fixed**: a second backend, `arijitx/wav2vec2-xls-r-300m-bengali` (Apache-2.0), returns Bengali script
  (`দিকস জোভ ৫াসমান ৭` for "দুই এক্স যোগ পাঁচ সমান সাত", both digits right) in 1.0–1.5 s on CPU. The Python
  service picks the backend from the model shape, normalises CTC artefacts, and repairs one-edit near-misses
  against the maths vocabulary. The Rust server discovers `models/wav2vec2-bengali` before any ggml file and
  passes `VCLASS_ASR_ENGINE`. `scripts/fetch-asr-model.mjs` downloads either backend with sha256 verification.
  The voice panel names the recogniser in use, switches with one tap, falls back to local automatically when
  the browser answers `language-not-supported`, and posts every finished utterance from a 9 s ring buffer —
  no "send to teacher" button.
- **Verified**: the `/asr` route end to end with a real WAV (`{"ok": true, "text": "দিকস জোভ ৫াসমান ৭",
  "latencyMs": 1459}`); Rust `bundled_model` unit test (directory beats ggml); Python **61 tests** (4 new ASR
  cases); web **788 green / 9 skipped**; `tsc`, build and free gate clean.
- **Not verified**: accuracy on real classroom speech. The sample is synthetic; no Bengali WER exists yet.
  The installer grows by ~1.7 GB when the model is bundled, so that release step is `continue-on-error`.

## Milestone 54 — A month is a licence, and the classroom runs on one VPS (2026-12-29)

- **Found**: the online gateway could route a teacher token to a shard, mint TURN credentials and sign
  LiveKit tokens, but nothing bound a teacher to a paid month, and nothing started the stack: a school
  would have had to assemble Docker, TLS, coturn and a proxy itself.
- **Added**: `services/gateway/licence.go` — a licence is a row in `routes.json` under `licences`
  (`name`, `shard`, `expiresAt`); while the date holds, the token is a teacher token on that shard; after
  it, teacher routes answer **403 `licence_expired`** with the last valid day in Bangla and English.
  `scripts/issue-license.mjs` issues/lists/renews. `deploy/vps/` — `docker compose` with Caddy (auto TLS,
  `flush_interval -1` for the SSE board), a distroless Go gateway, a multi-stage classroom image (Node
  bundle + Rust release + `python3-sympy`) and coturn on host networking with `--use-auth-secret`.
  `install.sh` writes the secrets, the routes file and starts everything.
- **Verified**: live licence → 200, back-dated licence → 403 `licence_expired` (Bangla + English),
  `renew` → 200 with **no restart**; the same over HTTP through the real gateway against the real Rust
  server; both Docker images build; the shard container serves the bundle and starts the SymPy sidecar;
  the gateway container answers health, serves the page, and mints a TURN credential that matches an
  independently computed `base64(HMAC-SHA1(secret, "<expiry>:vclass"))`. Go **52 tests**, web **815
  tests / 64 files**, `go vet` and the web suite clean.
- **Not verified**: Let's Encrypt on a real domain, a coturn relay on a public IP, LiveKit on a public
  address, and any 100-student load test. Those need the machine.

## Milestone 55 — One Android app for teacher and student (2026-12-29)

- **Found**: the classroom ran in a browser only; a school that hands out phones had nothing to install.
- **Added**: `apps/android` — one APK, two roles on the first screen. The teacher enters the school
  address and the monthly token once; the app opens `https://<school>/#token=<token>` (the fragment never
  reaches a server). The student pastes the share link. Camera and microphone come from Android runtime
  permissions through `WebChromeClient.onPermissionRequest`, the screen stays awake, and audio may start
  without a tap. No AndroidX, no Compose, no Play Services: one `Activity` in Java, ~300 lines, 17 KB APK.
  CI job `.github/workflows/android.yml` builds and uploads `app-debug.apk`.
- **Verified**: `gradle assembleDebug` produces `app-debug.apk` (package `dev.vclass.app`, minSdk 24,
  targetSdk 34, internet/camera/microphone declared); `apps/web/tests/teacher-token.test.ts` (5 cases)
  pins the fragment-first token contract the app depends on; web **815 green / 64 files**.
- **Not verified**: a run on a real phone or an emulator, echo cancellation on a device, the camera over a
  real TURN relay, and a Play Store listing (the APK is debug-signed).

## Milestone 56 — A full page, a shared screen, and a finger on the board (2026-12-29)

- **Found**: three things the owner asked for were missing or broken. (1) A board that has taken 50–100
  spoken lines scrolled, so the class saw the last fifteen lines and the rest was above the page; the
  font never adapted. (2) A teacher could send a camera to the class but not a **screen**, so a Zoom or
  Meet guest, a WhatsApp video or a slide deck could not be shown. (3) Writing on the board with a
  finger scrolled the page instead of drawing: the SVG had no `touch-action`, so a touch drag was a
  page gesture, and a touch-screen teacher could not write at all.
- **Added**: `engine/fit.ts` + `Classroom.fitBoard()` + `Board.reflowText()` (ADR-075): the written page
  is laid out into up to four columns at the largest readable font, 50 lines → 35 px, 100 lines → 18 px,
  one undo step, reading order kept, notes/chalk/figures untouched. Reachable by the toolbar button
  **এক পাতায় · Fit all** and by voice (**সব দেখাও**, **পুরো বোর্ড দেখাও**, **fit the board**,
  **show everything** → new `FIT_BOARD` action). Screen presentation (ADR-074): **স্ক্রিন দেখান ·
  present screen** publishes `getDisplayMedia()` over the same peer link as the camera, `presenting`
  travels in the snapshot, the student stage shows it full width with a badge, and the presented screen
  stays visible when the silicon teacher is hidden. Touch: `touch-action: none`, `overscroll-behavior`,
  user-select and callout off on `.board-svg`, so a finger draws with the chalk, rubs with the duster
  and drops a note.
- **Verified**: web **832 tests / 65 files** green (12 new in `tests/fit-board.test.ts` plus 4 present-screen cases in `tests/teacher-live.test.ts`: 50 and 100
  lines land inside the board with every font ≥ 18 px and order kept, undo restores the page exactly, a
  sticky note does not move, presenting survives a reload, a hidden teacher does not hide the screen,
  four spoken phrases fire `FIT_BOARD`); `tsc`, `vite build`, `check-free` clean; the existing hidden
  teacher test relaxed to `(!teacherHidden || presenting)` so both promises are pinned.
- **Not verified**: a real touch screen, a real Zoom window over the mesh, `getDisplayMedia` on Safari
  and on the Android WebView (it does not exist there — the phone joins, the laptop presents), and any
  measurement of how a 100-line page reads on a phone. Those need devices.

## Milestone 58 — Which device does what, asked in the app itself (2026-12-29)

- **Found**: the school's real question after installing the APK was "what will work here?", and the honest
  answer was spread over ADRs and limitations files it would never read. The Android shell also gave no way
  to see whether a phone's WebView could run the lesson at all, and a `release` APK could not be built with
  a school's own key.
- **Added**: `engine/device.ts` + `views/DeviceView.tsx` — a probe page at **`?view=device`** with 13 live
  rows (server stream, storage, WebRTC, camera, microphone, screen share, browser recogniser, recorder,
  WebGL2, service worker, share sheet, clipboard, wake lock), each failing row saying what is lost in Bangla
  and English, a **teacher/student readiness** verdict, and a one-tap microphone permission test. The APK's
  first screen gains **যন্ত্র পরীক্ষা · check this device**, a version line, and a debug-only
  `setWebContentsDebuggingEnabled`. `apps/android/app/build.gradle.kts` reads an optional school keystore
  from environment variables and `.github/workflows/android.yml` builds and uploads
  `vclass-android-apk-release` when the four signing secrets exist (an unsigned release is never uploaded).
  New `docs/06-delivery/device-capabilities.md` is the honest matrix: laptop teaches everything; a phone
  learns everything, teaches voice/board/cameras/mutes, **cannot present a screen**, and usually has no
  browser recogniser.
- **Verified**: web **837 tests / 66 files** green (5 new in `tests/device.test.ts`: a Chrome laptop passes
  every row, an Android WebView fails only screen share, a browser without WebRTC loses teaching and
  learning, every row is bilingual, no recogniser still teaches); `tsc`, `vite build`, `check-free` clean;
  APK `versionCode 2 / versionName 1.1` builds in CI.
- **Not verified**: the probe page on a real phone, `getDisplayMedia` behaviour on mobile Chrome (it is
  Android-limited even outside the shell), and a signed release APK (no keystore exists in this repository).

## Milestone 59 — The first run on the school URL found two real defects (2026-12-29)

- **Found** while installing and driving the shipped build over a public HTTPS URL:
  1. **The Android teacher flow could not publish.** The app opens `https://<school>/#token=...`, but
     `readRelayConfig()` read the token only from the query, so the class never published and
     "Create share link" answered 403 "the server needs the teacher token" — the token had to be typed a
     second time into the panel. The classroom store already used `teacherToken()` (fragment first); the
     relay did not.
  2. **An equation typed with no writing task open was refused** ("not understood; nothing changed").
     A teacher who types `x^2 + 5x + 6 = 0` means "write this".
- **Fixed**: `relay.ts` takes the token through `teacherToken()`; `SharePanel` seeds its token field from
  the page's own token and adopts it on mount, saving `{base: location.origin, room, token}` when the
  server answers `/api/health` with `ticket`, so the app's `#token=...` URL alone is enough to teach;
  `engine/intent.ts` rule 14 writes equation-shaped text when no writing task is open.
- **Verified in a real browser over the public URL** (not a unit test): a teacher page opened with only
  `#token=...` shows **relay live · #5**; a share created; an equation written (`x2+5x+6=0`, 1 object); the
  student page opened with the generated link shows that line and "teacher is writing". Web
  **841 tests / 67 files** green; `tsc`, `vite build`, `check-free` clean.
- **Not verified**: the same flow on a real Android phone (no device in this container); a signed release
  APK (no keystore in this repository).

> **Record gap.** The detailed entries resume at 76. Work between milestones 60 and 75 shipped as
> ADR-058 … ADR-075 and is listed in `docs/03-architecture/decision-log.md`,
> `docs/06-delivery/mvp-verification.md` and the feature table in `apps/web/README.md`; this file did not
> keep a per-milestone entry for every one of them.

## Milestone 76 — The virtual phone, a movable line, and the offline password (2026-12-30)

- **Found**: on a 390 x 844 phone the teacher header was **751 px** tall (the toolbar wrapped into the
  board column), leaving a 210 px board at the bottom of the page. A dictated paragraph was one text
  object, so dragging any painted line moved all of it, and a rubber band could only select whole blocks.
  The copy packed inside the APK (and any static build) opened straight into a full teacher board.
- **Added**: `Board.splitLine`/`splitText` detach one painted line (or every line) at the same y in one
  undo step; a drag on an unselected painted line pulls it out, a selected block drags whole, and a rubber
  band over part of a paragraph splits it first and picks only the lines it covers. A multiline text box
  now follows its painted lines (`textBoxHeight`), so a band, a clamp and the selection box see the whole
  paragraph; old saved classes grow on load. Selection drags move the whole chosen block, and the arrows /
  ObjectTools arrows nudge it. `views/TeacherEntry.tsx` + `OfflineLock` gate the packed copy
  (`vclass.local`), a static build with no classroom server, the Vite dev server, and `?offline=1` behind
  the teacher password; `engine/offline-lock.ts` holds only its SHA-256 digest, the unlock is
  `sessionStorage` for the tab, a wrong password opens nothing, and the offline chip re-locks. The
  password is not in any doc/txt/md file or the shipped source; the old plaintext test fixture was
  removed, and tests now pass a disposable passphrase through `verifyOfflinePasswordAgainst`. The phone top bar is one sticky 51 px
  row with the board tools first, the board at y = 63, and no horizontal page overflow.
- **Verified**: Chromium 390 x 844 DPR 2 touch emulation against the production bundle: lock then wrong
  password (nothing opens) then the teacher password (board appears); a three-line paragraph in one
  object; a finger drag moves only `beta`; a band over `beta` selects one line and the arrow moves it
  alone; a band over `beta` + `gamma` selects two and moves both; one undo restores the paragraph. Web
  **878 tests / 74 files** green (9 server-dependent skipped), `tsc`, `vite build`, `check-free` clean.
- **Not verified**: a real Android phone (the debug APK was rebuilt and installed on the Android 34
  x86_64 emulator in the Milestone 77 run; the first role screen rendered, but TCG software emulation
  stalled before a full offline-class tap-through), the dev-server gate on a device, and any anti-tamper
  claim: the password is a teacher lock, not encryption, and the digest ships in the bundle.

## Milestone 77 — A raised hand reaches the teacher (2026-12-30)

**Goal.** Close the smallest missing classroom interaction without pretending the link-scoped room is an
identity system: a student can ask to speak, and the teacher can see and clear the queue.

**Delivered.**
- `services/gateway/hands.go` and `crates/vclass-server/src/relay.rs`: per-room raise-hand list; a student
  POSTs a self-declared name with only the room link (or the LAN share ticket), while `GET`/`DELETE` need
  the teacher token. A repeat name updates one row, 100 hands per room and 4096 gateway rooms are capped;
  `hands.json` is written atomically with `--data`, and the LAN list is in memory.
- `apps/web/src/hands.ts`, `StudentHand`, `HandsPanel`: one tap on the student page, a 3-second teacher
  queue with lower-one and clear-all; both strings are in Bengali and English.
- Go tests: repeated raise, teacher-only read, lower/clear, absent hand, room isolation, restart snapshot.
  Rust tests: name trimming/cap and the LAN cap helper. Web tests: trimmed POST, empty-name refusal,
  teacher header, encoded lower, clear, name persistence, LAN endpoint and relay token.
- Docs: `apps/web/README.md`, `AGENTS.md`, `docs/06-delivery/offline-online-parity.md`, ADR-077.
- Windows: `release-windows` now silently installs the NSIS package on `windows-latest`, checks the
  installed web/Python/SymPy files, starts the installed server and calls `/api/health` (a real install
  and startup check, not a GUI run).

**Verified.** `go test ./...` in `services/gateway` (57 tests, 5 of them the new raise-hand cases) and the
web suite (893 tests in 75 files, 6 hand cases). The gateway route was exercised with the real HTTP
handler, not a mock.

**Not verified.** A real two-device class, a phone browser, push/sound notification, and the LAN hand
card in two live windows. Names are self-declared.

## Milestone 78 — No drawn teacher; a PDF/PPTX book with a free writing side (2026-12-31)

**Goal.** Remove the virtual teacher from every screen and make a real document the board's other half:
a PDF or PPTX opens as one animated book on any side, and dictation goes to the empty side.

**Delivered.**
- `components/Stage.tsx` no longer renders `AvatarLayer` or `Avatar3D`; only a real `TeacherLive` camera
  can appear. The look/3D/photo/avatar-move controls left the teacher sidebar (the avatar data remains in
  old snapshots but is not painted).
- `BookSpec` on `BoardObject` (`type: 'book'`): one block with page images, current page, dock and auto.
  `Board.writingSpot()` returns the opposite column; `Board.add`, figures, shapes, tables, plots and the
  glossary use it. Dragging a docked book makes it `free`; the toolbar parks it left/right/top/bottom,
  turns pages, toggles a 5-second auto-advance and removes it. Page changes animate for 420 ms and are
  off under reduced motion.
- `src/pptx-import.ts`: a dependency-free PPTX reader (ZIP central directory + native
  `DecompressionStream`, `presentation.xml` order, slide text runs, PNG/JPEG/WebP media) renders each
  slide onto a 960×540 canvas as a JPEG page. PDF keeps the lazy PDF.js path and now becomes one book
  instead of 12 loose pictures.
- The book is saved, restored, replayed, exported and relayed with the board; limits are 24 pages,
  3.5 MB per page and 14 MB total.

**Verified.** Chromium (real UI, not only unit tests): uploaded a generated 2-slide PPTX and a generated
PDF, saw `PPTX · sample 1/2` and `PDF · sample 1/1` on the board and on the student page; with the book
left, `লিখো আমরা জানি` landed at x≈744 while the book ended at x≈718; after **ডান ▶** a dictated
`২x + ৩ = ৭` landed on the left of the book; Auto turned 1/2 → 2/2 → 1/2 after 5 s intervals. No avatar
appeared on either page. Web **929 tests / 79 files** green (14 new: book placement/state/render and
PPTX ZIP/OPC/outline), `tsc`, `vite build`, `check-free` clean.

**Not verified.** A real PowerPoint file with charts/SmartArt/video (the renderer is text + pictures, not
a pixel-perfect PowerPoint engine), a 100-slide deck, a real Android phone, and the Windows installer.
Page turns are presentation state, not undo steps.

## Milestone 79 — The teacher board becomes the page (2026-12-31)

**Goal.** Finish the teacher surface the owner described: one full-page board, a classified menu above
it, a dock below it, no duplicated controls, a visible map of the written page, working full screen and
minimize, shapes that stay inside the board on desktop and phone, and a writing point that stays where
the teacher chose it.

**Delivered.**
- `TeacherView` is one column: header → `BoardToolbar` → board + `BoardNavigator` → `BoardDock` →
  panel grid. The header no longer repeats tools, undo/redo, theme, wallpaper or full screen.
- `BoardToolbar` is a category menu: quick Undo/Redo/Duster/Chalk, then **Tools**, **Geometry**,
  **Writing**, **Write here**, **Board**, and **Book** only when a book is open. The geometry menu holds
  line/arrow/number line, square/rectangle/circle/triangle/parabola/hyperbola/ellipse, table and
  PDF/PPTX import.
- `BoardDock` holds the page range, scroll slider, top/bottom jumps, real full screen (Fullscreen API,
  CSS fallback for Android WebView), minimize/restore, and `ObjectTools` for the selected block.
- `BoardNavigator` draws the whole written page as a rail: the visible-window thumb and one mark per
  text, equation, figure, table or book. It appears only when the page is taller than one window and is
  a keyboard/drag slider.
- The teacher sidebar is a panel grid below the board, not a second column. The class name and subject
  live in the header; the duplicate Writing panel was removed because the Writing menu owns it.
- Geometry padding is 64 units, so side/vertex labels and the right-angle mark stay in the figure box;
  figures, shapes and tables clamp `x` at the right edge instead of running off the page.
- Phone layout: the header wraps into rows, the dock wraps, panel tables use fixed layout, and the page
  no longer scrolls sideways (390 px viewport: `scrollWidth == clientWidth`).

**Verified.** Chromium on the real dev server at 1600×1000 and 390×844:
- Classified menu present once; no board-tool segment, undo, theme or full-screen duplicate in the
  header. Board at 1324×745 on 1600×1000 (fills the window height after header/menu/dock). Phone body
  width 375, no horizontal overflow.
- Drew square, circle, triangle, parabola, hyperbola, ellipse and a table; all seven objects rendered,
  the table dragged as one block with all nine cells, and the minimap showed one mark per object.
- Long page created a 2336 px scroll range; the dock's top and bottom jumps moved from 0 to 2336, the
  page readout changed `0–720 / 3056` → `2336–3056 / 3056`, and the rail thumb followed.
- Tablet and Windows layout: 1366×768 board 912×513, 1280×800 board 969×545, 1024×768 board 868×488,
  768×1024 board 721×406, 1920×1080 board 1467×825; every dock ended inside the viewport and every
  page had `scrollWidth == clientWidth`. The header wraps at 1120 px and the brand steps aside there.
- Full screen through the real Fullscreen API: `document.fullscreenElement` set, stage 1600×861 (the
  rest of the 1000 px window after the menu and dock), header hidden, menu and dock kept. On the 390×844
  phone the stage filled 390×512 and the 16:9 board letterboxed on a dark surface, not a white page. **Normal** and **Minimize** returned to `board-mode-normal`; **Restore
  board** brought the stage back.
- PDF imported and docked **Right**: the book sat at x≈821, a dictated `বাম দিকে লেখা` landed at x≈346
  on the left. **Write here** at a tapped point placed the next line at that point and the following
  equation below it, not at the old default.
- Web **934 tests / 80 files** green (3 new layout tests, 2 new edge-clamp tests), `tsc`, `vite build`
  and `check-free` clean.

**Not verified.** A real Android phone or tablet (the 390 px viewport is Chromium, not a device), the
Windows installer, a physical touch pen, and a PDF/PPTX with charts, SmartArt or video. The board is
still 16:9 and letterboxes in portrait full screen; it does not crop or zoom to fill a tall phone.

## Milestone 80 — Every layer closes a measured gap (2026-12-31)

**Goal.** Work through the weak points found in the C++ hot path, the Rust security boundary, the Go
gateway, the Python maths sidecar and offline speech, without changing the working teaching path.

**Delivered.**
- `cpp/audio_codec.cpp` returns the RMS level from the same PCM16 loop that encodes ADPCM;
  `relay.rs` uses it instead of a second Rust scan, and still scans the PCM path where the codec is not
  called.
- `main.rs` compares teacher tokens in constant time and adds a security-header layer: `no-store`,
  `nosniff`, `no-referrer`, `X-Frame-Options: DENY`, `Cross-Origin-Resource-Policy: same-origin` and a
  camera/microphone/display-capture `Permissions-Policy`.
- `services/gateway/audit.go` is an append-only, hash-chained JSONL log; publish, answer and close are
  recorded with the actor and detail, and `GET /api/gateway/assessment/{room}/audit` is teacher-only.
- `services/ai/vclass_ai/math_engine.py` adds exact `det`, `inverse`, `rank`, `dot`, `cross`,
  `magnitude`, `unit`, `angle`, `limit`, `series` and `trig`; `intent.py` maps bn/en/mixed phrases, and
  the web panel sends them through the existing AI client.
- Offline ASR returns the CTC peak confidence and a low-confidence flag; the voice panel shows the flag
  beside the latency. It is a hesitation marker, not a WER.

**Verified.** `cargo test --workspace` 40 green; `go test ./...` 60 green; Pytest 78 passed / 1 skipped;
web 944 tests in 82 files, `tsc` and `vite build` clean. A release server answered `/api/health` with
the new headers, rejected a wrong teacher token with 401 and accepted the real token with 200. The
offline gate and line-movement suites remain green (ADR-076).

**Not verified.** The audit log is a local file, not a remote immutable sink; ASR confidence is not a
calibrated probability and Bengali WER on real audio is still unmeasured; the Android APK is debug-signed.

## Milestone 81 — A DOCX joins the book, and the middle is a real dock (2026-12-31)

**Goal.** The owner asked for PDF, DOCX and PPTX on the same smart board, the document visible in the
middle, one whole line movable on its own, several selected lines movable together, a full-screen board
with a bottom menu and no page scroll, and an offline copy that never opens without the password.

**Delivered.**
- `apps/web/src/docx-import.ts` renders a DOCX without Word, LibreOffice or a server: it opens the ZIP,
  reads `word/document.xml` in paragraph order, follows image relationships, wraps text to A4-shaped
  pages and returns page images for the existing `book` object. Up to 12 pages; styles, headers,
  footnotes, equations and tracked changes are not reproduced.
- `BoardToolbar` accepts `.docx` beside PDF/PPTX; `TeacherView.importBook` detects all three.
- `BookDock` gains `center`; a new import opens in the middle (760×640) and `Board.writingSpot` sends
  writing below a centred book. Left/right/top/bottom/free still work.
- The focus-mode panel drawer is a real grid: `grid-auto-rows: max-content` stops rows collapsing under a
  tall card, and sidebar cards share the panel surface. On the phone the drawer is one column and scrolls
  inside itself; the board itself never page-scrolls.
- The offline lock already hashed the owner's password; the digest is the only value in the tree and no
  doc, text or markdown file contains the password. The unlock flag now lives in `sessionStorage`, so a
  reload keeps the class open but closing the app asks for the password again.

**Verified.** Web **947 tests / 83 files** green, `tsc`, `vite build` and `check-free` clean. Chromium:
uploaded a generated DOCX through the real file input and saw its Bengali and English paragraphs on a
centred book page; the panel drawer showed every card once with no overlapping rows and scrolled inside
the drawer. Android 11 x86_64 emulator: rebuilt the APK, the role screen opened, the offline gate
appeared, the owner's password unlocked the board, the bottom **Menu** opened the drawer and the drawer
scrolled. Line movement was already covered by `board-line-drag`, `board-lines` and
`board-selection-move` (single line detach, rubber-band selection, multi-object move).

**Not verified.** A real phone or pen, DOCX tables/charts/equations (the reader keeps text and pictures
only), and a DOCX with more than 12 pages (the tail is not rendered).

## Milestone 82 — A full-window smart board, a desktop taskbar, and 30 days offline (2026-12-31)

**Goal.** The owner asked for the whole device to be the smart board: tools above, writing and
PDF/DOCX/PPTX in the middle, a Windows 11-style menu bar below that never has to be scrolled during a
lesson, useful features from other smart boards, offline gaps closed, and an offline password that is
hidden while typed and holds for 30 days until the app is uninstalled.

**Delivered.**
- The teacher view opens in `board-mode-focus`. The top strip has Undo, Redo, Duster, Pen, Highlight and
  Laser as one-tap buttons, plus Tools, Geometry, Document, Writing, Board and Templates menus.
- `BoardDock` is now a compact taskbar: Menu, Page, Zoom, View and Selection flyouts open above it. The
  page slider moved inside Page; the bar itself has no horizontal scroll. On a phone the labels become
  icons and the flyout is a bottom sheet.
- New board tools: **highlighter** (ordinary translucent stroke, width 22, undoable/erasable/exportable),
  **laser pointer** (transient mark, never saved), **protractor** and **ruler** (real `shape` objects with
  degree/cm marks), and a floating **class timer** (1/3/5/10 minutes).
- Board menus are exclusive: a press outside closes the open flyout.
- Offline unlock is a **30-day deadline** in `localStorage`; an expired value locks again, uninstalling
  clears it, the Lesson menu can lock now, and the entry field remains a password field with no reveal.
  Only the SHA-256 digest ships; no doc, text or markdown file contains the password.
- ADR-086 records the research (Excalidraw/tldraw feature lists), what was adopted and what was refused
  because the board is page-based (infinite canvas, web embeds, Mermaid, pressure ink).

**Verified.** Web **952 tests / 84 files** green; `tsc --noEmit` and `vite build` clean. Chromium:
the full-window board rendered with the top tools and the bottom taskbar; Page opened as a flyout with
the slider; Tools opened the timer; Geometry drew a readable protractor; the timer started at 5:00 and
the class menu stayed usable. The release server answered `/api/health` on the built bundle. The rebuilt
APK ran on the `vclass30` emulator (1080×2340, Android 30): the header held one row with the offline
chip, the toolbar wrapped to two rows, Tools and Lesson flyouts opened over the board (class/subject
fields visible), a finger drew a chalk stroke, a second finger drag moved that stroke, Lock offline
returned the password gate, and the correct password opened the board again. The digest was checked
against the owner's password without printing it.

**Not verified.** A real phone or pen, a 30-day wall-clock expiry (the unit test moves the deadline
instead), and a DOCX/PDF with tables, charts or equations. The highlighter is one fixed width and
colour, not a palette. The laser is teacher-only and is not relayed to students.

## Milestone 83 — The whole Android screen is the board, and exports land in Downloads (2026-12-31)

**Goal.** The owner asked for the device itself to be the smart board: tools above, writing and
PDF/DOCX/PPTX in the middle, and the remaining controls as Windows 11-style menus below, with no scrolling
during class. The same run exposed offline exports that disappeared on the phone.

**Delivered.**
- `MainActivity` is sticky immersive: status and navigation bars are hidden, the display cutout is used,
  the screen stays awake, and the mode is re-applied on focus, rotation and resume. The role chooser is
  portrait; the classroom requests landscape, so the top tools, the 16:9 board and the bottom taskbar get
  the screen.
- A `VClassHost` bridge writes exported board PNG/SVG, lesson JSON, CSVs, class files, recordings and
  command packs into `Downloads/V-Class` through MediaStore on API 29+, with the app's external Downloads
  folder below that. `printPage()` opens Android's print service. A normal browser keeps the blob-anchor
  path and `window.print()`.
- The bridge is origin-checked: navigation to any host other than the one the classroom was opened on is
  blocked, and the current host is tracked on the UI thread. Calling `WebView.getUrl()` from the
  `JavaBridge` thread throws, which the first build proved.
- APK 1.8 (versionCode 9, 5.5 MB debug).

**Verified.** Web **984 tests / 91 files** green, `tsc --noEmit` and `vite build` clean. On the Android 11
(API 30) x86_64 emulator: the 1.8 APK installed, the classroom filled a 2340×1080 landscape screen with no
system bars, the top toolbar and bottom taskbar were reachable, a bridge call wrote `hello` to
`Downloads/V-Class/bridge-test.txt`, and a second call wrote `ok` to `final-check.txt`. The offline unlock
and the board were unchanged.

**Not verified.** A real phone or pen, Android 24–28 shared Downloads (the fallback is the app-specific
folder), the Android print dialog on a real printer, and a full lesson on the phone. The APK is
debug-signed.

## Milestone 84 — The offline engine owns school calculus, and a student device is told when a quiz opens (2027-01-01)

**Built.** `apps/web/src/engine/math/symbolic.ts` is an exact expression tree with `BigInt` rational
coefficients, a Pratt parser and `differentiate` / `integrate` / `latex`. `calculus.ts` keeps its
polynomial path and falls back to the symbolic engine only when the polynomial reader refuses, so the
offline engine now differentiates sums, constant multiples, products, quotients, chains, powers, `e^u`,
`ln u`, `sqrt u`, `sin/cos/tan u` and integrates powers, `1/x`, `e^{au}`, `sin/cos(au+b)` and `ln u`.
Anything outside that table throws and the existing escalation to the SymPy sidecar is unchanged.

Two intent defects the work exposed are fixed: `differentiate sin(2x)` was read by the Class 9 science
pack as the standard angle `trig:sin:2` (a calculus verb is now matched before the science pack), and
`d/dx ln(x^2+1)` reached the engine as `ln x^2+1` because normalisation drops brackets (the calculus
expression is now read from the raw sentence). `engine/notify.ts` + `NotifyBell` announce a new quiz, an
exam (with the camera reminder), the roll opening and a newly set task from the polls the student view
already runs; a device without the Notification API renders no bell.

**Verified.** Web **1049 tests / 97 files** green, `tsc --noEmit` and `vite build` clean. Measured output:
`d/dx sin(2x)` → `2\,\cos(2\,x)`, `d/dx ln(x^2+1)` → `\frac{2\,x}{x^{2} + 1}`, `∫ cos(3x)` →
`\frac{\sin(3\,x)}{3} + C`, `d/dx (2x+1)^3` … the polynomial path still gives `3x^{2} + 2` for
`x^3 + 2x`. The board line is pinned by a test that drives `Classroom.say()` and reads the object back,
and the bell renders in the student top bar of the built app.

**Not verified.** A real phone showing a system notification (the emulator and the desktop browser were
not exercised with a granted permission end to end), an integral outside the table with the sidecar
running, and any measurement of how often a school actually taps the bell.

## Milestone 85 — A book can be searched while the class waits (2027-01-01)

**Built.** All three importers now hand back the text of every page they render — `pdfPageImages` reads
PDF.js `getTextContent()` inside the same render loop, `docxPageImages` appends each drawn line to the page
it lands on, and `pptxPageImages` pushes each slide's title and outline. `engine/book-text.ts` keeps that
index in `localStorage` under `vclass.booktext.<bookId>` (512 KB cap) with a pure
`searchBookText(pages, query)`; `BookSearch` in the Book menu is a box over it and a hit calls
`setBookPage`, so the page turns for the students too. The index is deliberately **not** in `BookSpec`: it
must never ride the snapshot. A scanned book has no text layer and the box says so. `Classroom.removeBook`
drops the index.

**Verified.** Web **1061 tests / 100 files** green, `tsc --noEmit` and `vite build` clean. A hand-built
one-page PDF with a real text object goes through the actual PDF.js path in `tests/pdf-extract.test.ts` and
returns `Newton second law F = ma`; the search finds `F = ma` on page 2 of a two-page index and reports the
zero-based page the board uses. The built app was loaded from the release Rust server and rendered the
full-window board with its top tools and bottom taskbar.

**Not verified.** A real 200-page textbook PDF imported through the file picker in a browser (no file
upload was available to this session), the DOCX/PPTX page text on a real document, and search on a device
whose `localStorage` is full.

## Milestone 86 — A recorded class stays with the class (2027-01-01)

**Built.** The Rust local server now owns a per-room recording store
(`crates/vclass-server/src/local_recordings.rs`): the teacher's finished WebM streams in through
`POST /api/recordings/{room}` (teacher token; 512 MB per file, 40 per room, 4 GB per room, the oldest
dropped to make room) to `<data>.recordings/<room>/<id>.webm` with a JSON index, and streams back out through
`GET /api/recordings/{room}/{id}` to anyone holding the room's share ticket. `DELETE` is the teacher's. The
upload writes to a `.part` file and renames it, so a broken upload never becomes a row; a row whose blob is
gone is dropped on load. The name travels percent-encoded in `x-vclass-name`, because a header carries visible
ASCII only and a Bengali lesson name has to survive. On the web side `src/recordings.ts` is the client,
`RecordingPanel` gained **ক্লাসে রাখুন · keep in the class** and the stored list, and the student view shows
**আগের ক্লাস · past classes** with a download that goes through the Android bridge where one exists. The Go
gateway's `needsTeacher` now covers `POST`/`DELETE` on `/api/recordings/…` only, so a student reads with the
ticket while a write cannot look loopback.

**Verified.** Rust **66 tests** (18 core + 48 server, 7 of them the recording store), Go **61 tests**,
web **1068 tests / 101 files**, `tsc`, `vite build`, `check-free` and `check-languages` clean. Over real HTTP
against the release server: teacher upload 201, student list and download through a share ticket 200 with
`content-type: video/webm`, `content-disposition: attachment`, and bytes identical to the upload; a Bengali
name stored and served as `ক্লাস-আজ.webm`; 415 for `text/html`; 400 for an empty body and a bad id; 404 for a
deleted file; the list survived a server restart; the student page in a real browser showed "past classes (1)"
with the link.

**Not verified.** A real 30-minute screen recording end to end (the uploaded files were 4 KB stand-ins), a
phone download through the Android bridge, seeking inside a WebM that `MediaRecorder` left unfinalised, and
a gateway round trip with a real TLS front.

## Milestone 87 — A fourth probe pass: a wrong integral, a silent room, and 44.1 kHz (2027-01-02)

**Built.** Three defects that every green suite had missed, found by *differentiating the engine's own answers back*
and by reading the gateway's trail.

- `∫√(x²−1) dx` printed `arcsin(x)/2`. The `√(a²−u²)` branch of the integral table never read `split.a2First`, so a
  difference of squares whose **variable** came first was answered as if the constant did. The arcsin form is now gated
  on the constant being first, and the other orientation answers with the archyperbolic log pair —
  `∫√(u²+a²) = (u/2)√(u²+a²) + (a²/2)ln(u+√(u²+a²))`, `∫√(u²−a²)` with the sign flipped — which also closed the
  `√(a²+u²)` refusal.
- The table owns the **logarithmic derivative** (`1/(x ln x)` → `ln(ln x)`, `1/(x ln²x)` → `−1/ln x`, `ln x / x` →
  `ln²x/2`, `1/(3x·ln 3x)`) and `∫ln((ax+b)^k) = k[(ax+b)ln(ax+b) − (ax+b)]/a`. `factorPowers` flattens a product into
  `base^exponent` factors and the substitution demands `(ax+b)^-1` beside `ln(ax+b)^q` with a proportional argument, so
  `1/(x·ln(2x+1))` still refuses.
- The gateway's room trail now carries the **roll**: `roster.publish`, `roster.rotate` (name and reason), `roll.open`
  and `roll.close` (count present) are appended to the same hash chain the quiz writes, after the book is saved, and a
  failed append is a 500.
- `vclass_resample_to_16k` in C++ takes **44.1 kHz**, the rate a laptop microphone really uses: a 64-tap
  Blackman-windowed sinc at the 16 kHz Nyquist, positioned at the exact rational `k·rate/16000`. `/api/health`
  advertises `audio_codec::supported_rates()` and `nativeRate(44100)` now returns 44100, so the page sends its own
  samples and the teacher's device does no sample loop.

**Verified.** Web **1506 tests / 145 files** (1497 green, 9 skipped: they need a built Rust server), Go **93**,
Rust **103** (core + server), Python **95 passed / 1 skipped**. The resampler's response was measured with a standalone
`g++` harness at 100 Hz … 16 kHz: flat to 5 kHz, −0.4 dB at 7 kHz, −26 dB at 9 kHz, −76 dB or better at 8/10/12/16 kHz;
a 12 kHz input leaves a 16/12000 peak over a whole frame once the 0.7 ms block-edge taper is applied (it was 2424 with
edge clamping and 2452 with a Hann window, which is why the kernel was widened and re-windowed). Every new antiderivative
is differentiated back at sample points (`apps/web/tests/integral-correctness.test.ts`, 20) and against SymPy
(`services/ai/tests/test_integral_parity.py`). `npx tsc --noEmit` is clean again: the ADR-155 test passed a language
string where `parseUtterance` wants a `ParseContext`, which vitest tolerated and the type checker did not.

**Not verified.** No real 44.1 kHz microphone, no classroom recording and no listening test — the numbers above are
generated tones. The resampler is stateless per frame, so its edges are tapered rather than continuous; a streaming
resampler with history would be better and is not built. The audit trail is gateway-only (the LAN server keeps no audit),
says *that* a code was reissued and not *who* asked, and `actor` is empty because there are no accounts.
