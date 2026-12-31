# Full documentation and gap analysis — 2026-12-31

Scope: every tracked Markdown file except `services/ai/.pytest_cache/README.md` (generated), checked
against the code, tests and CI at the commit that adds this report. The owner asked for a full audit and
for everything missing to be developed. This page separates **closed now**, **partial**, **design only**
and **blocked by a licence, hardware or a missing corpus**. It does not repeat the password of the offline
mode anywhere.

## 1. Result in one page

| Verdict | Count | Meaning |
|---|---|---|
| Running and tested | 31 documents | the described behaviour exists and a test or a measured run backs it |
| Partial | 19 documents | the core exists; a named gate, platform or measurement is missing |
| Design only | 8 documents | schema/topology/process is written, but nothing runs it in this repository |
| Historical record | 4 documents | a commit-era audit, kept as history; its counts are not current |

The **largest real gaps** are still identity (accounts/MFA), Bengali word error rate on real speech,
text-to-speech, a public-NAT media tier, a shared persistent store for a fleet, a measured 100-student
class, a signed Windows build, a real phone run, and accessibility. None of these can be honestly closed
by writing more TypeScript in one session.

## 2. What this pass closed

| Gap named in the docs | Change now | Evidence |
|---|---|---|
| TURN was "credentials only, never relayed" | coturn runs with `--use-auth-secret`; the same HMAC-SHA1 pair the gateway mints is accepted and UDP is relayed | `deploy/media/coturn-smoke.sh`; local run: 20/20 packets, 0 lost; new CI job `turn` |
| Two teacher windows could race a snapshot | the Rust relay keeps a high-water revision per publisher and answers **409 `stale snapshot`**; the browser numbers every POST | `crates/vclass-server/src/relay.rs` `accept_revision`, `apps/web/src/relay.ts`, `tests/relay-revision.test.ts` |
| The gateway exposed no view of a dead shard | `GET /api/gateway/shards` probes every shard's `/api/health` in parallel with a 900 ms timeout and returns per-shard `{id, ok, status}` | `services/gateway/main.go`, `TestShardProbeReportsEveryShard` |
| Language split was prose only | `scripts/check-languages.mjs` fails CI when C++, Rust, Go, Python or Java appears outside its owner tree; a Node test pins the checker | `verify.yml` job `free`; `node --test scripts/check-languages.test.mjs` |
| No CodeQL, Dependabot, SBOM, secret scan or dependency audit | new `security.yml` (CodeQL TypeScript + Go, gitleaks, `npm audit`, `pip-audit`, `govulncheck`, CycloneDX SBOM) and weekly Dependabot for npm, Cargo, Go, pip and Actions | `.github/workflows/security.yml`, `.github/dependabot.yml` |
| KaTeX advisory | upgraded to 0.19; `npm audit --omit=dev` reports **0 vulnerabilities** | `apps/web/package.json`, lockfile |
| SQLite advisory | RustSec found `libsqlite3-sys 0.30.1` (RUSTSEC-2026-0459); `rusqlite` moved to 0.44 / `libsqlite3-sys` 0.41, `cargo audit` clean | `crates/vclass-core/Cargo.toml`, `Cargo.lock` |
| Windows was "install smoke only" | the installed NSIS build was rendered by headless Edge from the installed folder; the screenshot is 1280×800 and shows the board, avatar, panels and offline pill | `release-windows` run `52891114567`; artifact `windows-ui.png` |
| Docs index said "no security control is implemented" | corrected to name the controls that exist and the ones that do not | `docs/README.md` |

The previous pass in this session also closed: "move here" for one line or a selected group, drag-to-move
on touch screens, and the offline unlock on Android WebView (WebCrypto first). Those are recorded in
`PROJECT_STATUS.md` milestone 66 and in the test suite, not repeated here.

## 3. Document-by-document status

### Root files

| File | Status | Finding |
|---|---|---|
| `README.md` | partial | front page is accurate about the running app; its test counts lag the suite (903 web tests now) |
| `AGENTS.md` | running | repository memory; updated with this pass's features and traps |
| `ARCHITECTURE.md` | partial | describes the local/online split; PostgreSQL/Redis/Tauri are still proposals |
| `BUILD.md` | running | commands work in this container; Windows and Android builds are CI-only |
| `CHANGELOG.md` | historical | release history, not a current capability list |
| `INSTALLATION.md` | partial | Windows installer is unsigned and has not been run interactively on a desktop; Android APK is debug-signed |
| `Instructions.md` | design | product intent, not a build description |
| `Languages.md` | design | language policy; now enforced by `check-languages.mjs` for source trees |
| `KNOWN_LIMITATIONS.md` | running | honest; kept current |
| `PROJECT_STATUS.md` | running | updated at the top with the latest counts and Windows/Android evidence |
| `SECURITY.md` | partial | policy exists; accounts/MFA do not |
| `TESTING.md` | running | web/Rust/Go/Python commands; no Playwright or load test |
| `THIRD_PARTY_LICENSES.md` | running | free-only gate enforces the reviewed list |
| `V-Class_Master_Development_Specification_Bangla.md` | design | long specification; many items are future scope |
| `VClass_Complete_Bangla_Requirements.md` | design | requirements, not claims of completion |
| `vclass.md` | design | product narrative |

### `docs/00`–`docs/02`

| File | Status | Finding |
|---|---|---|
| `00-executive-summary-bn.md` | running | one-page summary; still says Bengali ASR is the main risk, which is true |
| `01-discovery/feasibility-study.md` | partial | verdicts hold; price/latency figures are targets, not measurements |
| `01-discovery/licensing-matrix.md` | running | prohibited models are absent; the free gate now blocks paid hosts and credentials |
| `01-discovery/risk-register.md` | partial | risks scored; several mitigations (identity, WER, load) remain open |
| `02-product/prd.md` | partial | core loop shipped; accounts, media upload and TTS are not |
| `02-product/roles-permissions.md` | partial | student read-only is enforced by transport and tests; teacher identity is a token, not an account |
| `02-product/operating-modes-and-commands.md` | running | modes, aliases, confirmation and packs exist in `engine/commands.ts` |
| `02-product/mvp-acceptance-criteria.md` | partial | board, maths, save/restore and sharing pass; the 18-step scenario as a whole does not |

### `docs/03` — architecture

| File | Status | Finding |
|---|---|---|
| `system-architecture.md` | partial | five units are design; the shipped units are web + Rust + Go + optional Python |
| `language-and-stack-matrix.md` | running | C++/Rust/Go/Python/TS ownership matches the tree and is now CI-checked |
| `decision-log.md` | running | ADRs 001–077; this pass should add ADR-078 for the stale-snapshot guard |
| `database-design.md` | design | schema applies to pgvector/pg17; no runtime service uses it |
| `api-and-events.md` | partial | REST/SSE exists; WebSocket/gRPC and the resync protocol are design |
| `ai-pipeline.md` | partial | SymPy sidecar and ASR backends exist; Bengali WER is unmeasured |
| `avatar-engine.md` | partial | 2D is the default, 3D is a lazy beta, photo upload exists; no photoreal or lip-sync model |
| `whiteboard-engine.md` | running | object model, erase, KaTeX, undo/redo, notes, groups, fit and plots exist |
| `stack-assessment-2026-12.md` | running | assessment matches the measured hot paths |
| `language-boundaries.md` | running | matches the tree; new checker turns it into a gate |

### `docs/04`–`docs/05`

| File | Status | Finding |
|---|---|---|
| `04-security/security-architecture.md` | partial | token, share ticket, argon2id, bounded audio, loopback checks exist; accounts, MFA, audit, IDOR suite do not |
| `04-security/privacy-compliance.md` | partial | no accounts, no biometrics, no analytics; uploads are local blobs without a virus scan |
| `05-infrastructure/deployment-topology.md` | design | single VPS compose exists in `deploy/vps`; multi-region is design |
| `05-infrastructure/cost-model.md` | design | unit prices are assumptions; no invoice |
| `05-infrastructure/backup-and-dr.md` | design | snapshots exist; no restore drill with a report |
| `05-infrastructure/offline-deployment.md` | running | APK packs the classroom; Windows zip/NSIS is self-contained |

### `docs/06`–`docs/07`

| File | Status | Finding |
|---|---|---|
| `06-delivery/roadmap.md` | design | phases are a plan; the milestone log is the actual record |
| `06-delivery/test-and-eval-plan.md` | partial | unit/integration suites exist; no Playwright, no load shape, no 300-utterance corpus |
| `06-delivery/mvp-verification.md` | running | real browser runs and defects found; counts lag this pass |
| `06-delivery/offline-online-parity.md` | running | honest per-mode table; TURN row can now say "loopback relay verified" |
| `06-delivery/online-and-offline-free.md` | running | free-tier mapping; no paid dependency |
| `06-delivery/device-capabilities.md` | running | honest device matrix; phone cannot present a screen |
| `06-delivery/android-test-script.md` | running | emulator/APK steps; no real phone |
| `06-delivery/test-reports/bengali-asr.md` | partial | synthetic sentence only; no real-speech WER |
| `07-audit/GAP_REPORT.md` | historical | commit-era record; its "no TURN/CodeQL/SBOM" rows are now closed — see §2 |
| `07-audit/REPOSITORY_AUDIT.md` | historical | earlier audit; counts are not current |

### App, service and deployment docs

| File | Status | Finding |
|---|---|---|
| `apps/web/README.md` | running | capability/gap table; test count updated to 903 |
| `apps/android/README.md` | partial | APK builds and installs on an emulator; debug-signed, no Play store listing |
| `apps/desktop/README.md` | partial | Windows zip/NSIS; unsigned, no interactive desktop run |
| `deploy/media/README.md`, `turn.md` | running | TURN credential flow; now backed by a loopback relay smoke test |
| `deploy/vps/README.md` | partial | compose files exist; no real TLS/coturn/LiveKit/load run |
| `packaging/windows/README.md` | partial | NSIS paths and uninstall behaviour; no signing |
| `services/ai/README.md` | running | SymPy + ASR backends; 66 tests, 1 skipped |
| `services/gateway/README.md` | running | auth, shards, assessment, feed, homework; new `/api/gateway/shards` |

## 4. Still missing, with the honest reason

| Missing item | Why it is not done here | What would close it |
|---|---|---|
| Teacher accounts, MFA, per-student identity | needs a user store, recovery, session rotation and a privacy decision; a token is the current authority | an identity ADR + schema + negative tests |
| Bengali WER | no 300-utterance corpus with 3 speakers; synthetic audio is not evidence | corpus + `benchmark.py` run + published WER/CER |
| Text-to-speech | every natural Bengali voice checked is non-commercial or licence-trapped | a permissive model + consent + a voice licence review |
| Public-NAT audio/video | loopback TURN now relays; a public coturn, a LiveKit join and a 100-student load are not measured | two-network test + load report |
| Fleet-wide persistent store | gateway snapshots are one directory per process | a shared database or object store + migration |
| PostgreSQL runtime | schema only; SQLite is the local store | a service that uses it, or delete the claim |
| 100 / 100,000 / 1,000,000 scale | no load generator or multi-shard run | k6/Locust shapes and a shard fleet |
| Signed Windows installer, auto-update, crash report | no certificate, no updater, no crash endpoint | signing key + update feed |
| Real phone / real Windows desktop / touchscreen pen | this container has an emulator and headless Edge only | device lab run |
| Accessibility audit | keyboard nudge exists; no screen-reader pass or WCAG checklist | axe + manual NVDA/TalkBack run |
| PDF page as a board object | feed carries PDFs; the board cannot rasterise a page | pdf.js raster + image object |
| Virus scan for uploads | feed files are local blobs | ClamAV or a re-encode pipeline |
| Playwright E2E and OpenTelemetry | no browser farm, no collector | CI browser job + trace exporter |

## 5. Verification for this pass

| Check | Result |
|---|---|
| Web | **903 tests in 76 files**, all green; `tsc --noEmit`; `vite build` |
| Rust | **51 workspace tests**, all green (relay revision test added); `cargo audit` clean after the rusqlite upgrade |
| Go | **58 tests**, all green (`TestShardProbeReportsEveryShard` added) |
| Python | **66 passed, 1 skipped** (`services/ai`) |
| Free-only gate | clean |
| Language-boundary gate | clean; checker test passes |
| TURN | coturn loopback relay: credentials accepted, 20/20 packets, 0 lost |
| Windows | `release-windows` run `52891114567`: installed NSIS, server health, headless Edge render 1280×800 |
| Android | debug APK installed and launched on `emulator-5554`; no real phone |

## 6. Next order of work

1. Identity and audit, because every assessment feature is link-scoped until then.
2. Bengali corpus and WER, because "Bengali support" is still a promise.
3. Public TURN + one LiveKit join + a 100-student load report.
4. A shared store and a second gateway shard, then a load test.
5. Accessibility pass and a real phone/Windows run.
