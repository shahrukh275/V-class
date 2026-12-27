# Privacy, Consent & Compliance

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Design. **Not legal advice.** Every jurisdiction claim must be confirmed by local counsel before launch. |
| Core rule | We process a teacher's face and voice, and record children. Both are high-harm if mishandled. Design accordingly — before the first table, not after the first complaint. |

> **Current app behavior:** the opt-in browser speech control can use the browser's Web Speech provider,
> which may transmit microphone audio to that provider and may require internet. V-Class does not store raw
> microphone audio. No self-hosted ASR model or voiceprint is currently bundled. The provider's processing
> and retention terms are outside V-Class's control; teachers should use typing if that transfer is not
> acceptable.

---

## 1. Data inventory

| Data | Subject | Why | Lawful basis (GDPR view) | Retention |
|---|---|---|---|---|
| Name, email, password hash | all users | account | contract | life of account + 30 days |
| Org/classroom membership | all users | service function | contract | life of org |
| Voice embedding (192 floats) | teacher | command verification (security) | **explicit consent** (Art. 9 biometric) | until revoke / 12 months idle |
| Raw voice samples | teacher | enrolment quality check | explicit consent | ≤ 24 h (off by default) |
| Photos / videos for avatar | teacher | avatar creation | **explicit consent**, separate purpose | until rig built + 30 days |
| Avatar rig + look parameters | teacher | service function | explicit consent (likeness) | until revoke |
| Board content, transcripts | teacher + students | teaching + audit | contract / legitimate interest | 90 days (transcripts), session + 90 days (board) |
| Session recordings | teacher + students (incl. minors) | teaching, revision | consent + school instruction | 30 days default, org-configurable |
| Chat messages | participants | teaching | contract | 30 days |
| Command log (what was heard) | teacher | accuracy + dispute | legitimate interest | 90 days |
| Audit log | actors | security | legal obligation / legitimate interest | 2 years |
| Usage metrics (no content) | all | operations, billing | legitimate interest | 13 months |
| Support tickets | reporter | support | contract | 24 months |

**Data we deliberately do not collect:** student biometrics, student voices by default, device
contacts, location, advertising identifiers, behavioural tracking for ads, or any data from minors for
marketing.

## 2. Consent model (biometrics and likeness)

Consent is a **first-class record**, not a checkbox in a settings page:

```json
{
  "purpose": "avatar_likeness",
  "text_version": "2026-12-01",
  "scope": { "use": ["stylized_3d_avatar", "classroom_rendering"], "exclude": ["neural_face_synthesis"] },
  "granted_at": "2026-12-26T09:00:00Z",
  "evidence_ref": "consent/0192…pdf",
  "revocable": true
}
```

Requirements:

1. **Separate purposes, separate consents:** `voiceprint` (security), `avatar_likeness` (appearance),
   `recording` (capture). One does not imply another.
2. **Plain language** in Bengali and English, with a one-screen summary plus full text.
3. **Specific scope**: exactly what will be generated, where it will appear, and what it will *not* be
   used for. Adding a purpose requires a new consent.
4. **Revocation is one tap** and effective immediately for rendering; deletion completes within 30 days
   including backups (with a deletion report).
5. **Consent cannot be a condition of employment** in an institution; a teacher may use the platform
   with a neutral avatar and no voiceprint (degraded security → device-bound control only, disclosed).
6. **Minors never provide biometric consent** to us; we do not process student biometrics at all in MVP.
7. **Evidence stored**: the consent text version, timestamp, IP, user agent, and a signed PDF/JSON blob.

## 3. Minors

| Control | Implementation |
|---|---|
| School-as-controller | for institution deployments, the school is the data controller for student data; we are the processor under a DPA |
| Parental consent | where the school cannot provide it, the org admin must enforce its own policy before enabling recordings; the product surfaces the requirement and defaults recording **off** |
| Defaults | recordings off; transcript retention short; no public links; no student profiling |
| Safeguarding | teacher-only chat moderation tools; reporter flow for harmful content; ability to disable chat per classroom |
| Data minimisation | student email optional where the org uses join codes with display names only |
| Age gate | if a deployment targets under-13 consumers directly (not schools), it does not launch without a dedicated parental-consent flow; MVP sells to teachers/institutions, not to children |

## 4. AI transparency

| Obligation | Implementation |
|---|---|
| Users must know the instructor is AI-generated | persistent badge in the UI, present in recordings, stated in the class invite and in the first-run tour |
| Teachers must know what the AI will do with their likeness | consent screen enumerates generated artefacts; preview before activation |
| No synthetic media presented as authentic | recordings carry provenance metadata + visible watermark; marketing may not use a real person's avatar to imply endorsement |
| Model-generated explanations labelled | board step annotations carry a subtle "engine-verified" vs "model-explained" distinction in the UI |
| Transparency document | public page describing exactly which components are AI, which are deterministic, and known limitations |

## 5. Jurisdiction matrix (to be completed with counsel)

| Regime | Applies when | Key obligations | Status |
|---|---|---|---|
| GDPR / UK GDPR | EU/UK users | Art. 9 explicit consent for biometrics, DPIA, DPA, 72 h breach notice, DSAR within 1 month, records of processing | template prepared (Phase 7) |
| Bangladesh (PDPA 2023 direction) | primary market | consent, purpose limitation, breach notification | legal review required |
| India DPDP Act 2023 | India users | consent manager, children's data (verifiable parental consent), data-principal rights | legal review required |
| CCPA/CPRA | California users | notice at collection, opt-out of "sale" (we do not sell), deletion rights | template prepared |
| COPPA | US under-13 direct consumers | verifiable parental consent | avoided by selling to schools only |
| BIPA-style biometric laws (e.g. Illinois) | US states | written release, retention policy, no profiting from biometrics | **may require excluding these states in MVP** |
| EU AI Act (transparency duties) | EU users | disclosure of AI interaction, synthetic content marking | design aligned; legal confirmation needed |
| Local education rules | per country | school approval, curriculum data rules | per-deployment review |

**Practical consequence for MVP:** launch in a small number of jurisdictions where counsel has signed
off, and make region selection a deployment parameter, not a marketing claim.

## 6. DPIA outline (required before any EU launch)

1. Description of processing: biometric templates, likeness media, minors' recordings.
2. Necessity & proportionality: why a voiceprint (security) is needed; why a stylized avatar is
   sufficient; why neural face synthesis is *not* used in MVP.
3. Risks to rights: impersonation, re-identification, misuse of a teacher's face, children's exposure.
4. Mitigations: consent granularity, revocation, encryption, retention, disclosure, break-glass rules.
5. Residual risk and sign-off by the controller (the school) and DPO where appointed.

## 7. Data subject rights (operationalised)

| Right | Implementation |
|---|---|
| Access | self-service export (JSON + media links) within 30 days, usually minutes |
| Rectification | profile editing; correction of transcripts via support |
| Erasure | account deletion → cascade + 30-day backup expiry + deletion report |
| Restriction | suspend processing flag per user (account frozen, data retained) |
| Portability | export includes board content and session metadata in open formats |
| Objection | opt out of non-essential processing (analytics) via settings |
| Automated decisions | none that produce legal effects; command rejection is explainable from `command_log` |

## 8. Processor / sub-processor discipline

| Function | Self-hosted default | Hosted alternative | Note |
|---|---|---|---|
| Compute | own VPS | any cloud | region-pinned |
| Object storage | SeaweedFS | Cloudflare R2 | DPA + region check |
| Email (transactional) | SMTP relay of choice | SES/Postmark | minimal PII in email |
| Payments | provider per country | — | never sees classroom content |
| Error tracking | GlitchTip (self-hosted) | Sentry | **error payloads can contain board text → redact before send** |
| Analytics | self-hosted (Plausible/Umami) | — | no third-party ad tracking |

Rule: no sub-processor receives classroom content, transcripts, or biometric data without a DPA and an
explicit entry in the public sub-processor list.

## 9. Breach response (privacy side)

1. Contain, assess scope (who, what data, how many, which jurisdictions).
2. Classify: biometric exposure and minors' recordings are **always** high severity.
3. Notify: supervisory authority (72 h where applicable), affected orgs within 24 h of confirmation,
   affected individuals with specifics and remediation.
4. Remediate and publish a post-mortem summary to customers.

## 10. Open items (blocking launch, not blocking design)

| # | Item | Owner |
|---|---|---|
| P1 | Choose launch jurisdictions | product + counsel |
| P2 | Write ToS, Privacy Policy, AUP, AI Transparency Notice, DPA | counsel |
| P3 | Produce the consent texts in bn + en, reviewed by a teacher | product |
| P4 | Build the deletion-report tooling (`janitor` job + report) | engineering |
| P5 | Sign off DPIA for the first market | counsel |
| P6 | Decide whether BIPA-style states are excluded in MVP | counsel |
