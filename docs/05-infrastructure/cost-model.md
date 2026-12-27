# Infrastructure Cost Model

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Rule | **Prices are dated snapshots; assumptions are labelled.** No number here was measured on a running system. Replace every `[A]` assumption with a benchmark before quoting a customer. |
| Machine-readable unit prices | `docs/05-infrastructure/cost-model.csv` |

---

## 1. Unit prices used

| Item | Option | Price | Confidence |
|---|---|---|---|
| Small host (2 vCPU / 4 GiB) | DigitalOcean Basic | **$24/mo** | verified 2026-12-26 |
| Medium host (4 vCPU / 8 GiB) | DigitalOcean Basic | **$48/mo** | verified 2026-12-26 |
| Large host (8 vCPU / 16 GiB) | DigitalOcean Basic | **$96/mo** | verified 2026-12-26 |
| Equivalent European hosts | Hetzner Cloud | **€6 / €37 / €85 per mo** (SKU mapping to confirm) | page snapshot |
| Egress | Hetzner overage | **€1.19 / TB** | published rate (confirm) |
| Egress | AWS-style | **$0.09 / GB** (≈ $92/TB) | published rate (confirm) |
| Egress | Cloudflare R2 | **$0 / TB** (claim) | unverified contract |
| Dedicated GPU (16–24 GB) | self-hosted | **€200/mo** range €150–250 | market range |
| On-demand GPU | cloud | **$0.45/h** range $0.30–0.60 | market range |
| Object storage | local disk / R2 | €0.03 / $0.015 per GB-mo | derived / listed |
| LiveKit Cloud | Ship / Scale entry | $50 / $500 per mo | verified 2026-12-26 |
| LiveKit self-hosted | software | **€0** (Apache-2.0) | verified licence |

**Zero licence cost for the core stack** — that is a real, verifiable saving: web, API, SFU, DB, cache,
object store, models, monitoring are all permissive-licensed. The cost is **compute, bandwidth, storage,
and people**, not software.

## 2. Assumptions (all `[A]`, all replaceable by measurement)

| # | Assumption | Value | How it gets validated |
|---|---|---|---|
| A1 | Student downlink at 720p board+audio+avatar | **1.2 Mbps** | measure on real devices/3G |
| A2 | Classrooms are live | **30 %** of wall-clock hours | usage data after beta |
| A3 | Average concurrent students per classroom | **25** | usage data |
| A4 | One 16 GB GPU serves | **8** concurrent classrooms (ASR + TTS) | Phase 3 benchmark |
| A5 | Recording bitrate (composited) | **1.0 Mbps** ≈ 0.45 GB/class-hour | measure with LiveKit Egress |
| A6 | Storage cost per GB-month | **€0.03** | provider bill |
| A7 | Avatar rendering costs the server **nothing** (Tier B, browser) | 0 | by design |
| A8 | Photoreal Tier C: 6 concurrent streams per 16 GB GPU | 6 | benchmark before selling |
| A9 | Bandwidth is billed over an included allowance | 20 TB/server | provider contract |

Derived: **0.527 GB egress per student-hour** (1.2 Mbps × 3600 s).

## 3. Scenario costs

All figures **monthly**, at 730 h/month. Infrastructure only — people are listed separately in §6.

### S0 — Local development

| Item | Cost |
|---|---|
| Laptop + Docker Compose | €0 |
| Domain (optional) | ~€2 |
| **Total** | **≈ €0–2** |

### S1 — One small classroom (teacher, 30 students, ~20 h/week)

| Item | Cost |
|---|---|
| App + DB + observability on one 4 GiB host | $24 |
| Media SFU on one 8 GiB host (incl. 5 TB transfer) | $48 |
| Object storage + backup | $10 |
| Egress beyond allowance | ~€4 |
| GPU for live Bengali ASR + TTS (optional) | €200 |
| **Total** | **≈ $82/mo without GPU · ≈ $300/mo with one GPU** |
| Teaching-hour cost | **≈ $0.37/h** no-GPU · **≈ $1.30/h** with GPU |

This is the honest minimum: **a working classroom is a two-VPS deployment.** The GPU is the single
biggest line item at small scale, which is why the CPU-only profile exists.

### S2 — Public beta (peak 100 concurrent students, ~5 classrooms)

| Item | Cost |
|---|---|
| 2× app hosts (4 vCPU) | $96 |
| 2× media hosts | $96 |
| DB (managed 2 vCPU) | $30 |
| Storage + backup + monitoring | $40 |
| Egress | ~€13 |
| GPU (1, shared) | €200 |
| **Total** | **≈ $475/mo** |

### S3 — 1,000 concurrent students (≈40 classrooms)

| Item | Cost |
|---|---|
| 2× app (8 vCPU) | $192 |
| 4× media (8 vCPU) | $192 |
| DB primary + replica | $192 |
| Object storage (≈4 TB rolling) | $60 |
| Observability + backup | $60 |
| Egress €134 + GPU 5× €200 | **€1,134** |
| **Total** | **≈ $1,830/mo** |
| Per classroom-hour | **≈ $0.21** |

### S4 — 10,000 concurrent students (≈350 classrooms)

| Item | Cost |
|---|---|
| App 10× ($48) + media 20× ($48) | $1,440 |
| DB cluster (4 nodes) | $384 |
| Storage + observability + backup | $410 |
| Egress €1,342 + GPU 44× €200 = €10,142 | **$11,000** |
| **Total** | **≈ $13,200/mo** |
| Per classroom-hour | **≈ $0.17** |

### S5 — 100,000 concurrent students (≈2,500 classrooms)

| Item | Cost |
|---|---|
| App 60× + media 120× | $8,640 |
| DB 12 nodes | $1,152 |
| Storage 100 TB + observability + backup | $2,700 |
| Egress €13,421 + GPU 313× €200 = €76,021 | **$82,600** |
| **Total** | **≈ $95,000/mo** |
| Per classroom-hour | **≈ $0.17** |
| Per student-hour | **≈ $0.0043** |

**Insight that shapes the business:** from S3 onward, **GPU is 60–80 % of infrastructure cost**, not
bandwidth. At S5 the 313 GPUs cost ~$65 k/mo while egress is ~$14 k/mo. Therefore the cost levers are,
in order: (1) classrooms per GPU, (2) CPU-only mode adoption, (3) TTS caching, (4) egress host choice.

## 4. The one comparison that changes architecture: bandwidth

| Scenario | Egress volume | Hetzner-class host | Hyperscaler ($0.09/GB) | Ratio |
|---|---|---|---|---|
| S2 beta | 11 TB | €13 | $1,039 | 60× |
| S3 | 113 TB | €134 | $10,394 | 65× |
| S4 | 1 128 TB | €1,342 | $103,939 | 65× |
| S5 | 11 278 TB | €13,421 | $1,039,395 | 65× |

A platform that streams live video to 1 000 students pays **~65× more** for the same bytes on a
hyperscaler. That single fact decides host selection for S1–S3, and it is why "run on the big cloud
because it is standard" is a business decision, not a technical one. (Hyperscalers offer committed-use
discounts and private pricing; the comparison must be redone with real quotes at S4+.)

## 5. Photoreal avatar economics (why it is not in the MVP path)

| Model | GPU per stream | Cost per student-hour |
|---|---|---|
| Tier B stylized (MVP) | 0 (browser) | **$0.00** |
| Tier C neural head, 6 streams/GPU, dedicated €200/mo | 1/6 | €0.0046 → **~$0.005** |
| Tier C on-demand $0.45/h, 6 streams | 1/6 | **~$0.075** |
| Tier D MetaHuman, 4 streams/GPU, $0.45/h | 1/4 | **~$0.11** |

At 1 000 concurrent students for an hour: Tier B ≈ $0 extra; Tier C ≈ $75/h; Tier D ≈ $113/h — plus
everything else. A tutoring business cannot charge for that at MVP prices. **Decision: stylized first.**

## 6. Costs that are not infrastructure (and are usually forgotten)

| Item | Rough scale | Note |
|---|---|---|
| Support/ops person (part time) | ~$900/mo | listed in the CSV so the "total" is honest |
| Moderation & abuse handling | grows with free tier | needs a queue and an SLA |
| Legal: ToS/privacy/DPA per market | per jurisdiction | not a one-time cost |
| External penetration test | per engagement | required before launch |
| Corpus creation for Bengali ASR | 5 h in-domain + 40 h if fine-tuning | labour, not compute |
| App store fees | 15–30 % if native IAP | avoided in MVP (web) |
| Bank/payment KYC per country | per provider | affects time-to-market |

## 7. Cost control levers (built into the design)

1. **Tier B avatar** — removes GPU from the per-viewer path entirely.
2. **CPU-only profile** — free tier runs without GPU at all.
3. **TTS caching** — teaching repeats phrases; a sentence cache cuts GPU minutes materially (target > 30 % hit rate).
4. **Retention defaults** — 90-day board events, 30-day recordings: storage is bounded by policy.
5. **Audio-only fallback** — 48 kbps instead of 1.2 Mbps when the network is poor.
6. **Per-org quotas and admission control** — a viral class cannot melt the GPU pool.
7. **Regional media** — students stream from the nearest SFU; cross-region forwarding only when needed.
8. **Bandwidth-inclusive hosting** for S1–S3.
9. **No standing GPU reservation** until measured concurrency justifies it (on-demand first).

## 8. What must be measured before this model is trusted

| Measurement | Replaces | Phase |
|---|---|---|
| Actual downlink per quality tier on 3G/4G/Wi-Fi | A1 | 6 |
| Real concurrency profile (peak/average, by hour) | A2, A3 | 8 |
| Classrooms per GPU (ASR+TTS mixed load) | A4 | 3 |
| Recording bitrate and storage growth | A5 | 6 |
| Egress bill for one pilot month | unit prices | 8 |
| GPU utilisation curve during a real class | all GPU assumptions | 8 |

Until then, treat every total as **±40 %**.

## 9. Pricing implications (no prices set here)

- At S3, infrastructure is **~$0.21 per classroom-hour**. A class of 25 students for one hour costs
  ~$0.21 to run. Any pricing above ~$2/class-hour has healthy margin; below ~$0.30/class-hour is a loss
  once people and support are included.
- The free tier must be CPU-only and time-limited, or it will be the most expensive tier.
- Photoreal must be priced per-seat-per-stream, not bundled, or it capsize margins.
