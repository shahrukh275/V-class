# Language & Stack Decision Matrix

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Rule | Every row names the recommended option, at least one real alternative, the licence status, and the reason the alternative lost. |

---

## 1. Programming language responsibility matrix

| Language | Owns | Does **not** own | Why it is here |
|---|---|---|---|
| **TypeScript** | all UI, board renderer, avatar runtime (WebGL), API client, i18n | business rules, persistence | the only language that runs in the browser; one language for teacher/student/admin |
| **Go** | `api`, `rt` — auth, sessions, board authority, sync fan-out, audit | ML inference, maths | static binary, tiny image, predictable latency under thousands of sockets, easy ops |
| **Python** | `ai` — ASR, speaker ID, intent, TTS, SymPy, avatar intent planner, model tooling | API surface, persistence | the model + scientific ecosystem lives here; nothing else is close |
| **SQL** | schema, migrations, RLS policies, analytics queries | business logic in triggers (avoided) | data integrity belongs to the database |
| **Rust** | *reserved* — only if a benchmark shows Go/Python cannot meet a latency/CPU target (candidates: audio resampling/denoise, high-fan-out WS encoding) | nothing yet | adding a 4th language now would cost more than it saves |
| **C++** | *not used in MVP* | — | graphics work is done by Three.js/WebGL; native CV would be wrapped via ONNX Runtime, not hand-written C++ |
| **Kotlin / Swift** | *not in MVP* — responsive web + PWA first | — | two native apps multiply cost with no MVP benefit |

**Rule adopted:** a language is introduced only with a measured reason recorded in
`docs/03-architecture/decision-log.md`. Rust and C++ are explicitly *not* part of the MVP build.

## 2. Component comparison

| Component | Recommended | Alternative(s) | Licence (recommended) | Self-hostable | Why the alternative lost |
|---|---|---|---|---|---|
| Web framework | Next.js 15 (App Router) | Vite+React SPA, SvelteKit, Remix | MIT | yes | Next gives routing/SSR/static marketing + app in one deploy; Vite SPA adds a second hosting concern |
| UI styling | Tailwind + CSS variables design tokens | MUI, Chakra | MIT | yes | design system must be ours; component libs fight Bengali typography |
| Board renderer | Konva (2D canvas) + KaTeX + SVG overlay | Fabric.js, raw Canvas2D, PixiJS | MIT | yes | Konva gives object model + hit testing; Fabric's object model is weaker for sync; Pixi is overkill for 2D text/strokes |
| 3D / avatar runtime | Three.js + glTF/VRM | Babylon.js, PlayCanvas, Unity WebGL | MIT | yes | Three is the smallest path from Blender export to browser; Unity WebGL is 10–20 MB and licence-bound |
| Canvas/KaTeX maths | KaTeX | MathJax | MIT | yes | KaTeX renders faster, synchronous — matters during animation |
| API framework (Go) | Gin | Fiber, Echo, chi, stdlib | MIT | yes | chi/stdlib also fine; Gin chosen for middleware ecosystem — **one only**, no mixing |
| Realtime (Go) | `nhooyr/websocket` (now `coder/websocket`) + custom room hub | Centrifugo, Socket.IO, raw net/http | ISC / Apache-2.0 | yes | Centrifugo is good but adds a service + its own protocol; our ordering/lease logic must be ours anyway |
| AI service | FastAPI | gRPC-only Python, Ray Serve, Triton | MIT | yes | FastAPI for control plane, gRPC for the hot path; Triton only if batching becomes the bottleneck |
| ASR | faster-whisper (CTranslate2) + Whisper large-v3 | whisper.cpp, Vosk, IndicConformer, cloud STT | Apache-2.0 (model) | yes | cloud STT violates the no-paid-API rule; whisper.cpp is the CPU fallback; IndicConformer is the bn challenger |
| Speaker verification | SpeechBrain ECAPA-TDNN | WeSpeaker, Resemblyzer, pyannote embedding | Apache-2.0 | yes | ECAPA is accurate at short utterances and tiny on CPU; pyannote embedding is heavier |
| Diarization | pyannote 3.1 (offline only) | none needed in MVP | MIT | yes | only needed for recording analysis, not live |
| TTS bn | IndicF5 | MMS-TTS-bn (**rejected: NC**), XTTS-v2 (**rejected**), Coqui VITS fine-tune | MIT | yes | only MIT-licensed bn option verified; the rest are non-commercial |
| TTS en | Kokoro or Piper | IndicF5 (en is weaker), cloud TTS | Apache-2.0 / MIT | yes | both run on CPU, small and fast |
| LLM (explanations) | open-weight, self-hosted (Qwen3-class) | cloud API (rejected), larger local model | Apache-2.0 (verify per model) | yes | no mandatory paid API; model size chosen by GPU budget |
| Maths | SymPy (+ NumPy/SciPy) | Mathematica/MATLAB (paid), LLM-only (rejected) | BSD-3 | yes | deterministic, inspectable, testable |
| Maths animation | Manim (pre-rendered clips) | Remotion, custom canvas | MIT | yes | for pre-baked demos; live board uses Konva, not Manim |
| Diagram | Graphviz + custom geometry | Mermaid (runtime), PlantUML | EPL-1.0 / MIT | yes | geometry must be parametric for teaching, not just pretty graphs |
| DB | PostgreSQL 17 | MySQL, CockroachDB, SQLite (offline) | permissive | yes | RLS + JSONB + pgvector + FTS in one engine |
| Cache/lease | Valkey | Redis 8, KeyDB, Dragonfly | BSD-3 | yes | same protocol, cleaner licence lineage |
| Object storage | SeaweedFS | MinIO (AGPL), Garage (AGPL), R2 (hosted) | Apache-2.0 | yes | Apache-2.0 avoids AGPL questions for an embedded appliance (offline node) |
| Event bus | NATS JetStream | Kafka, RabbitMQ, Redis Streams | Apache-2.0 | yes | single binary, low memory, good enough ordering guarantees per subject |
| Media SFU | LiveKit | Janus, mediasoup, Jitsi, custom | Apache-2.0 | yes | batteries included: Egress/recording, simulcast, SDKs, TURN |
| TURN | LiveKit embedded / coturn | managed TURN | Apache-2.0 / BSD | yes | needed for restrictive networks; self-host to avoid per-GB managed TURN cost |
| Reverse proxy | Caddy | Nginx, Traefik | Apache-2.0 | yes | automatic TLS, simple config, no certbot cron |
| Containers | Docker Engine + Compose | Podman, K8s | Apache-2.0 | yes | compose is the right tool until multi-region |
| Orchestration | *none in MVP* → K8s at S3 | Nomad, ECS | Apache-2.0 | yes | premature otherwise |
| CI/CD | GitHub Actions | GitLab CI, Drone, Woodpecker | hosted free tier | n/a | cheapest zero-maintenance start |
| Monitoring | Prometheus + Grafana + OTel + Loki | Datadog (paid), VictoriaMetrics | Apache-2.0 / AGPL-3.0 | yes | no per-host billing for a cost-sensitive product |
| Error tracking | GlitchTip (self-hosted) | Sentry SaaS | MIT/AGPL | yes | self-host keeps error payloads (which may contain educational content) in-house |
| Password hashing | Argon2id (`argon2` lib) | bcrypt, scrypt | Apache-2.0 | yes | Argon2id is the current default recommendation |
| Secrets | Docker secrets / SOPS+age → later Vault | env vars in git (**rejected**), cloud KMS | Apache-2.0 (SOPS) | yes | start simple, never in git |

## 3. Cost-relevant stack decisions

| Decision | Effect |
|---|---|
| Stylized 3D avatar in-browser (Tier B) | removes GPU cost for every classroom; the single biggest cost saving in the design |
| Self-hosted SFU with bandwidth-inclusive hosting | turns video egress from per-GB billing into a fixed monthly cost at S1/S2 |
| CPU-only path for speech (§fallbacks) | a school can run a working class on 8 vCPU with no GPU |
| Pre-rendered Manim clips for demonstrations | GPU work done once, reused across classes |
| Sentence-level TTS caching for repeated phrases | cuts GPU minutes materially in real lessons |
| Retention defaults (30 days, configurable) | storage cost bounded by policy, not by growth |
| One Postgres + one Valkey + one NATS | fewest moving parts that still survive a node failure |

## 4. What would change our minds

| If this happens | We would revisit |
|---|---|
| Bengali WER from IndicConformer < 10 % on in-domain audio | make it the default ASR, Whisper only for en |
| One GPU demonstrably serves 16+ photoreal streams at acceptable quality | Tier C becomes standard rather than premium |
| WS fan-out becomes the p99 bottleneck above 5k sockets/pod | move board transport to Rust (measured, not guessed) |
| NATS becomes an operational burden | move to Postgres LISTEN/NOTIFY + outbox only |
| An enterprise buyer requires Kafka/K8s/SAML | add per-tenant, price it |
| IndicF5 latency makes live TTS unusable | restrict TTS to pre-rendered phrase banks + a paid vendor option per tenant |
