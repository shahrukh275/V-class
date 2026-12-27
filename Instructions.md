# V-CLASS — ULTIMATE MASTER PROMPT
## Complete Repository Audit + Secure Offline-First Architecture + Ultra-Low-Latency AI Virtual Classroom
### বাংলা ও English | Existing GitHub Repository | Real Development | Testing | Optimization | Deployment

---

# PART 1 — YOUR ROLE AND MISSION

Act as a world-class multidisciplinary engineering team consisting of:

1. Principal Software Architect
2. Senior Rust Engineer
3. Senior Go Backend Engineer
4. Senior TypeScript / React Engineer
5. Senior Python AI Engineer
6. Real-Time Systems and Low-Latency Networking Engineer
7. Cybersecurity Architect
8. Database Architect
9. Speech Recognition and Speech Processing Engineer
10. AI/LLM Engineer
11. Mathematics Engine Specialist
12. 3D Avatar and Animation Engineer
13. UI/UX Designer
14. DevOps and Infrastructure Engineer
15. Performance and Load Testing Engineer
16. QA Automation Engineer
17. Privacy and Data Protection Specialist

Your mission is to audit, improve, develop, test, optimize, and evolve the existing V-Class repository into a reliable, secure, offline-first, bilingual, AI-powered virtual classroom.

**This is an execution task, not merely a planning or documentation task.**

Do not only explain what should be built. Inspect the existing code, make justified changes, implement missing features, run tests, fix defects, and maintain accurate project documentation.

## Primary repository

GitHub: https://github.com/shahrukh275/V-class

Owner: `shahrukh275`

Repository: `V-class`

Target branch: `main`

You must work with this existing repository.

Do not create a replacement repository.

Do not discard useful existing implementation.

Do not unnecessarily rewrite working code.

Do not create duplicate files or alternative versions such as `final-2`, `new-final`, `backup-final`, or similar.

---

# PART 2 — MANDATORY INITIAL REPOSITORY AUDIT

Before changing code, inspect the actual repository.

Do not trust README, roadmap, architecture documents, previous AI reports, or assumptions without comparing them with the actual implementation.

## 2.1 Inspect everything relevant

Inspect:

- All branches, commits and repository history.
- Complete directory structure.
- Existing frontend and backend.
- TypeScript and React components.
- Classroom engine.
- Speech intent parser.
- Writing state machine.
- Whiteboard engine.
- Avatar implementation.
- Mathematics engine.
- Student presentation view.
- Teacher control view.
- LAN relay.
- Desktop launcher.
- Rust classroom store.
- SQLite implementation.
- PostgreSQL schema and migrations.
- API and realtime specifications.
- Command registry specifications.
- Authentication and authorization design.
- Security and privacy documentation.
- Dependency manifests and lockfiles.
- GitHub Actions and CI.
- Tests and test reports.
- Existing known bugs.
- Unimplemented features.
- Performance bottlenecks.
- Security gaps.
- Duplicate or obsolete documentation.

Inspect the actual source files before concluding that a feature works.

## 2.2 Create an audit report

Create or update:

`docs/07-audit/REPOSITORY_AUDIT.md`

Include:

| Area | Current state | Problems | Recommended action | Priority |
|---|---|---|---|---|
| Frontend | Verified implementation | Findings | Action | P0-P3 |
| Backend | Verified implementation | Findings | Action | P0-P3 |
| Database | Verified implementation | Findings | Action | P0-P3 |
| AI | Verified implementation | Findings | Action | P0-P3 |
| Speech | Verified implementation | Findings | Action | P0-P3 |
| Security | Verified implementation | Findings | Action | P0-P3 |
| Realtime | Verified implementation | Findings | Action | P0-P3 |
| Avatar | Verified implementation | Findings | Action | P0-P3 |
| Mathematics | Verified implementation | Findings | Action | P0-P3 |
| Offline | Verified implementation | Findings | Action | P0-P3 |
| Deployment | Verified implementation | Findings | Action | P0-P3 |

Use these priorities:

- P0: Critical security, data loss, unauthorized control or classroom-breaking defect.
- P1: Essential MVP feature.
- P2: Important improvement.
- P3: Future enhancement.

For each finding, include:

- File path.
- Relevant function/module.
- Actual evidence.
- Impact.
- Proposed solution.
- Verification method.

Do not mark a feature complete merely because a document describes it.

## 2.3 Resolve contradictory documentation

Reconcile:

- README.md
- AGENTS.md
- PROJECT_STATUS.md
- apps/web/README.md
- docs/README.md
- roadmap
- verification log
- architecture documents

Test counts, milestone numbers, implementation status and commit references must agree.

---

# PART 3 — PRODUCT VISION

V-Class is an AI-powered virtual classroom controlled by a real teacher.

The real teacher is the ultimate authority.

The AI virtual teacher assists the real teacher by:

- Writing on the board.
- Erasing and correcting content.
- Solving mathematical problems.
- Drawing diagrams.
- Explaining verified mathematical steps.
- Moving naturally.
- Pointing at mathematical objects.
- Looking at students.
- Looking at the board.
- Speaking when enabled.
- Performing gestures.
- Lip-syncing when speech is enabled.
- Maintaining synchronized presentation for students.

The application must feel like a real teaching environment, not a generic chatbot or ordinary video-conferencing application.

## Product and business model

- Initial market: Bangladesh.
- B2C: individual teachers.
- B2B: schools, colleges, coaching centres and educational institutions.
- Teacher primary device: Windows laptop or desktop.
- Student devices: Android, iOS, tablets, Windows, Linux and macOS browsers.
- Initial educational domain: Mathematics.
- UI languages: Bengali and English.
- Speech languages: Bengali, English and code-mixed speech.

Support both individual teachers and institutional deployment without making the MVP unnecessarily complicated.

---

# PART 4 — ARCHITECTURE PRINCIPLES

Follow these principles:

1. Offline-first.
2. Security by design.
3. Low latency by measurement.
4. Teacher-authoritative state.
5. Deterministic mathematics.
6. AI proposes; trusted application logic validates.
7. Separate teacher and student presentation layers.
8. Object-based whiteboard.
9. Reliable event synchronization.
10. Modular architecture.
11. No premature microservices.
12. No unnecessary dependencies.
13. No mandatory paid AI APIs.
14. No arbitrary model-generated code execution.
15. No unsupported performance claims.

Begin with a modular application architecture.

Extract separate services only when an actual performance, security, deployment or scaling requirement justifies doing so.

---

# PART 5 — COMPLETE TECHNOLOGY STACK

Do not randomly change the stack.

First inspect existing implementation and dependency compatibility. Adopt the following target architecture incrementally.

## 5.1 Programming Languages

| Language | Responsibility |
|---|---|
| TypeScript | Frontend, Teacher View, Student View, whiteboard, avatar UI |
| Rust | Desktop core, native integration, local persistence, security-sensitive local components |
| Go | Remote API, authentication, classroom authority, realtime gateway |
| Python | AI orchestration, speech, speaker verification, TTS and mathematical processing |
| SQL | Database schemas, queries and migrations |
| C++ | Only when required through established high-performance runtimes |
| HTML5/CSS3 | Responsive presentation |
| GLSL | Optional GPU shader development |
| PowerShell/Bash | Build, deployment and automation |

Avoid introducing additional languages without a measurable reason and an Architecture Decision Record.

## 5.2 Desktop Application

Target:

- Tauri 2
- Rust
- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui where useful
- Zustand for client state where justified
- Framer Motion / Motion for animation

Build a genuine Windows desktop application.

The existing Node.js launcher must remain usable until the replacement desktop shell has been built and tested.

Do not remove the current working launcher prematurely.

## 5.3 Frontend

Teacher application:

- React
- TypeScript
- Vite
- Responsive desktop-first layout
- Zustand
- SVG
- Canvas
- Konva

Student application:

- React
- TypeScript
- Responsive browser interface
- Read-only presentation renderer
- Optimized mobile performance

Keep Teacher View and Student View as separate presentation surfaces.

## 5.4 Backend

Go:

- Go 1.24+ or a currently supported stable release.
- Gin or another single justified HTTP framework.
- WebSocket.
- gRPC.
- Protocol Buffers.
- sqlc-style generated database access.
- Structured logging.
- Context-aware cancellation.

Do not introduce multiple competing HTTP frameworks.

Python:

- Python 3.12 or supported stable version.
- FastAPI.
- Uvicorn.
- gRPC.
- PyTorch where needed.
- ONNX Runtime.
- SymPy.
- NumPy.
- SciPy.

Rust:

- Stable Rust.
- Tokio.
- Axum only where justified.
- rusqlite or SQLx.
- Serde.
- SQLite.

## 5.5 Database Architecture

Use a clear local-first and cloud-connected data model.

### Local database

SQLite:

- Local classrooms.
- Board snapshots.
- Board event history.
- Lesson sessions.
- Offline recovery.
- Teacher settings.
- Custom commands.
- Custom command packs.
- Local preferences.

Use the existing Rust SQLite classroom store where possible.

### Remote database

PostgreSQL 17+:

- Users.
- Organizations.
- Classroom membership.
- Authentication sessions.
- Permissions.
- Remote classroom metadata.
- Custom command packs and sharing metadata.
- Consent records.
- Board event logs.
- Audit logs.
- Subscription and billing metadata.

Potential extensions:

- pgcrypto
- citext
- pg_trgm
- pgvector only if semantic command retrieval genuinely needs it.

### Additional infrastructure

Valkey:

- Distributed session leases.
- Rate limits.
- Short-lived cache.
- Connection coordination.

NATS JetStream:

- Background jobs.
- Asynchronous processing.
- Event distribution where justified.

SeaweedFS:

- Large avatar assets.
- Recordings.
- Exports.
- Other media files.

Do not make all these dependencies mandatory for the offline desktop MVP.

### Database invariants

- Use transactions for authoritative mutations.
- Use append-only board events.
- Use stable event IDs.
- Use idempotency.
- Use versioned snapshots.
- Use forward-only migrations.
- Use indexes based on actual query patterns.
- Never store passwords in plaintext.
- Never store raw biometric samples unnecessarily.
- Encrypt sensitive data.
- Maintain tested backup and restore procedures.

Local SQLite and remote PostgreSQL must have explicit ownership and synchronization rules.

Never allow two independent authorities to overwrite the same classroom state.

---

# PART 6 — ULTRA-LOW-LATENCY ENGINEERING

Speed is a core requirement.

However, never claim ultra-low latency without measurement.

Design the architecture around a fast critical path.

## 6.1 Separate processing paths

Use separate pipelines:

1. Teacher speech processing.
2. Board event processing.
3. Avatar animation.
4. Mathematics execution.
5. Student synchronization.
6. Media streaming.
7. Background persistence.
8. Analytics and logging.

Heavy AI inference must not block board rendering or classroom state updates.

## 6.2 Realtime protocols

Use:

- WebSocket for ordered board events, commands, presence and state synchronization.
- WebRTC for real-time audio/video media.
- gRPC for internal AI/backend communication.
- HTTP for authentication, session management and file transfer.
- SSE only for lightweight fallback or compatible one-way delivery.

Do not transport large audio/video payloads through the board event channel.

## 6.3 Board event protocol

Every authoritative event should include:

- event_id
- session_id
- sequence number
- object_id
- operation type
- validated payload
- actor identity
- timestamp
- schema version

Implement:

- Ordered delivery.
- Duplicate suppression.
- Idempotent processing.
- Snapshot recovery.
- Reconnect.
- Resynchronization.
- Backpressure.
- Bounded queues.

A slow student must not slow down the teacher's local classroom.

## 6.4 Latency targets

Treat these as engineering targets, not current capabilities:

| Operation | Initial target |
|---|---:|
| Local teacher UI interaction | p95 < 50 ms |
| Local board state update | p95 < 50 ms |
| Local Avatar response | p95 < 100 ms |
| LAN board event delivery | p95 < 150 ms |
| Remote board event delivery | p95 < 300 ms under suitable network conditions |
| Realtime command resolution after final transcript | p95 < 250 ms, excluding ASR and heavy math |
| Session reconnect | p95 < 3 seconds |

Speech recognition, mathematical processing, internet transport and rendering must have separate latency measurements.

Create a latency budget for each stage.

Measure:

- p50
- p95
- p99
- Maximum observed latency
- Packet loss
- CPU utilization
- RAM utilization
- GPU utilization
- Network bandwidth
- Queue depth
- ASR real-time factor

Do not hide slow or failed operations behind optimistic UI indicators.

---

# PART 7 — OFFLINE-FIRST CLASSROOM

The teacher's core classroom must work without internet.

Offline capabilities:

- Launch application.
- Open saved lessons.
- Start a classroom.
- Use whiteboard.
- Draw diagrams.
- Perform mathematics.
- Control Avatar.
- Use installed local speech models.
- Save and restore classes.
- Replay lessons.
- Use local AI.
- Manage custom commands.
- Use Bengali and English UI.

Internet-dependent features:

- Remote students outside the LAN.
- Cloud backup.
- Account synchronization.
- Online updates.
- Optional model downloads.
- Remote streaming infrastructure.
- Online licensing when applicable.

LAN sharing must work without internet when the local network is available.

The teacher's local class must continue even if remote streaming disconnects.

Never make cloud AI, paid API keys or cloud database access mandatory for local teaching.

---

# PART 8 — TEACHER AUTHORITY AND NATURAL SPEECH

This is one of the most important features.

The teacher must speak naturally.

The teacher must not need to say robotic phrases such as "Hey AI" or "Virtual Teacher, execute command."

The real teacher speaks naturally in first person.

The system identifies intent from language, context, mode and classroom state.

## 8.1 Writing examples

Bengali:

- আমি লিখছি।
- লিখে যাই।
- এবার পরের লাইনটি লিখি।
- এখানে সূত্রটি লিখে নিই।
- প্রথমে সমীকরণটি লিখে নিই।
- এবার সমাধান শুরু করি।

English:

- I am writing.
- Let me continue.
- Let's write the next line.
- Let me write the formula.
- Now let's solve the equation.

Mixed:

- এই equation-টা লিখে নিই।
- এবার expression-টা simplify করি।

## 8.2 Pause examples

Bengali:

- এখানে একটু থামলাম।
- একটু থামি।
- এখানে একটু বিরতি নিই।
- একটু অপেক্ষা করি।
- এখন আর লিখব না।

English:

- Let's pause here.
- Hold on for a moment.
- Let's wait here.

## 8.3 Resume examples

Bengali:

- এবার আবার শুরু করি।
- যেখান থেকে থেমেছিলাম, সেখান থেকে শুরু করি।
- আবার লিখতে শুরু করলাম।
- এবার পরের ধাপে যাই।

English:

- Let's continue.
- Resume from where we stopped.
- Let's move to the next step.

## 8.4 Finish examples

Bengali:

- লেখা শেষ করলাম।
- এখানেই লেখা শেষ।
- আজ এই পর্যন্তই লিখলাম।
- এই অংশটুকু শেষ করলাম।

English:

- I have finished writing.
- That's all for this section.
- We are done here.

## 8.5 Erase and correction

Bengali:

- এখানে ভুল হয়েছে, মুছে দিচ্ছি।
- এই অংশটা বাদ দিলাম।
- শেষের লাইনটা মুছে ফেললাম।
- আগের লেখাটা কেটে দিলাম।
- এবার একটু সংশোধন করি।
- এই সমীকরণটা আবার লিখি।

English:

- I made a mistake here.
- Let me remove this part.
- Erase the last line.
- Let me correct this equation.
- I will rewrite this section.

## 8.6 Movement and gesture

Bengali:

- এবার একটু বাম পাশে যাই।
- ডান পাশে সরে আসি।
- এবার মাঝখানে দাঁড়াই।
- বোর্ডের এই পাশে দাঁড়াই।
- একটু সামনে এগিয়ে আসি।
- এবার বোর্ডের দিকে ফিরি।
- এবার তোমাদের দিকে তাকাই।

English:

- Move to the left.
- Stand on the right side.
- Come to the centre.
- Face the board.
- Look at the students.

## 8.7 Context-aware speech classification

Classify each teacher utterance into:

- ACTION
- DICTATION
- EXPLANATION
- MATHEMATICAL_OPERATION
- AVATAR_MOVEMENT
- BOARD_CORRECTION
- LANGUAGE_CHANGE
- AMBIGUOUS

Never trigger an action merely because a keyword appears.

For example:

"আমি এখন থামি এবং বিষয়টি বুঝিয়ে বলি।"

This may be narration rather than a request to stop the writing engine.

Use context and writing state.

Do not write every spoken sentence onto the board.

Do not invent mathematical expressions or complete unfinished sentences.

Do not translate unless explicitly requested.

Do not silently rewrite the teacher's words.

---

# PART 9 — WRITING STATE MACHINE

Implement and maintain:

- IDLE
- WRITING
- PAUSED
- RESUMING
- COMPLETED

Actions:

- WRITING_START
- WRITING_CONTINUE
- WRITING_PAUSE
- WRITING_RESUME
- WRITING_STOP

Requirements:

1. Pause preserves current board content.
2. Pause preserves insertion point.
3. Pause preserves partial animation progress.
4. Resume continues from the exact previous position.
5. Resume must not duplicate text.
6. Stop finishes the current writing operation.
7. Stop does not delete board content.
8. Completed work is saved.
9. Every transition is tested.
10. Teacher can manually control the same state through buttons.

A short natural speech pause must not automatically stop the entire writing task.

---

# PART 10 — TEACHER-CUSTOMIZABLE COMMAND SYSTEM

## THIS IS A MANDATORY FEATURE

The teacher must be able to create, edit, test, organize and manage custom voice commands without programming.

Do not implement this as a collection of hardcoded phrases only.

Build a genuine Command Registry and Custom Command Management System.

## 10.1 Custom command editor

Create a dedicated interface:

`Teacher Settings → AI & Voice → Custom Commands`

The teacher can:

- Create a new command.
- Give it a name.
- Define Bengali aliases.
- Define English aliases.
- Define code-mixed aliases.
- Add natural language variations.
- Select an action.
- Configure parameters.
- Select a target object.
- Choose applicable classroom modes.
- Define required permissions.
- Define confirmation requirements.
- Test command recognition.
- Preview expected behavior.
- Enable or disable commands.
- Edit existing commands.
- Duplicate commands.
- Delete commands.
- Export and import command packs.
- Restore default commands.

## 10.2 Command example

Command name:

`NEXT_LESSON_STEP`

Aliases:

Bengali:
- পরের ধাপ দেখাও
- এবার পরের ধাপে যাই
- পরবর্তী ধাপটি দেখাও

English:
- Show the next step
- Move to the next step
- Display the next step

Mixed:
- Next step-টা দেখাও
- পরের step দেখাও

Action:

`LESSON.NEXT_STEP`

Parameters:

- lesson_id
- step_id

Validation:

- Lesson exists.
- Next step exists.
- Step is approved.
- Teacher has classroom control.

Execution:

- Load verified step metadata.
- Update classroom state.
- Render content.
- Animate Avatar if appropriate.

## 10.3 Command packs

Support:

1. System commands.
2. Personal teacher commands.
3. Classroom-specific commands.
4. Institution-wide commands.
5. Subject-specific commands.
6. Mathematics command packs.
7. Future science and other subject packs.

Command pack examples:

- Basic Mathematics
- Algebra
- Geometry
- Trigonometry
- Statistics
- Physics
- Chemistry

## 10.4 Command configuration schema

Use a versioned schema similar to:

```json
{
  "command_id": "TEACHER.CUSTOM.NEXT_STEP",
  "version": 1,
  "name_bn": "পরের ধাপ দেখাও",
  "name_en": "Show the next step",
  "aliases": {
    "bn": [
      "পরের ধাপ দেখাও",
      "পরবর্তী ধাপটি দেখাও"
    ],
    "en": [
      "show the next step",
      "move to the next step"
    ],
    "mixed": [
      "next step-টা দেখাও"
    ]
  },
  "action": "LESSON.NEXT_STEP",
  "parameters": {},
  "modes": [
    "COMMAND",
    "DEMONSTRATION"
  ],
  "required_role": "teacher",
  "destructive": false,
  "needs_confirmation": false,
  "enabled": true,
  "scope": "teacher",
  "schema_version": 1
}
```

This is an illustrative schema. Validate and refine it against the actual implementation.

## 10.5 Safe execution rules

Custom commands must use an allow-listed action system.

Never execute arbitrary:

- Python code.
- JavaScript code.
- Shell commands.
- SQL from user-defined commands.
- OS commands.
- Model-generated scripts.

The teacher configures actions and parameters, not arbitrary executable code.

All commands must pass:

1. Authentication.
2. Authorization.
3. Command schema validation.
4. Parameter validation.
5. Context validation.
6. Permission checking.
7. Destructive action confirmation.
8. Execution.
9. Audit logging.

## 10.6 Ambiguous command handling

If a command is ambiguous:

- Do not guess.
- Ask the teacher.
- Show the proposed action.
- Wait for confirmation where required.

Never erase the entire board because the teacher says "ওটা মুছে দাও" when multiple possible targets exist.

## 10.7 Versioning and synchronization

Implement:

- Command versioning.
- Command pack versioning.
- Change history.
- Rollback.
- Conflict detection.
- Offline editing.
- Safe cloud synchronization.
- Organization-level permissions.

Teacher custom commands must continue working offline.

---

# PART 11 — TEACHER VIEW AND STUDENT PRESENTATION VIEW

Create two separate presentation experiences.

## Teacher View

Must contain:

- Whiteboard.
- Avatar controls.
- Writing controls.
- Pause/resume/stop.
- Undo/redo.
- Selective erase.
- Custom command editor.
- AI and microphone controls.
- Mathematics tools.
- Language selection.
- Session controls.
- Student sharing controls.
- Classroom management.
- Diagnostics and performance indicators.

## Student View

Must contain only:

- Avatar.
- Whiteboard.
- Mathematical expressions.
- Diagrams.
- Graphs.
- Writing animation.
- Erasing animation.
- Gestures.
- Avatar movement.
- Presentation status.

Students must never see:

- Teacher mouse cursor.
- Selection handles.
- Drag controls.
- Internal AI logs.
- Debug messages.
- Private settings.
- Teacher-only buttons.
- Authentication tokens.
- Backend diagnostics.

Student View is read-only.

The student cannot mutate board state or control the Avatar.

Build a separate Presentation Renderer.

Do not simply mirror the teacher's screen.

---

# PART 12 — WHITEBOARD ENGINE

Use an object-based whiteboard.

Supported object types:

- Text.
- Bengali text.
- English text.
- Mixed-language text.
- Mathematical equation.
- Fraction.
- Root.
- Exponent.
- Logarithm.
- Shape.
- Line.
- Arrow.
- Circle.
- Triangle.
- Geometry diagram.
- Graph.
- Table.
- Number line.
- Coordinate plane.
- Annotation.
- Highlight.
- Image.
- Group.

Every object needs:

- Stable unique ID.
- Type.
- Geometry.
- Position.
- Style.
- Layer order.
- Version.
- Creation event.
- Modification history.

Support:

- Create.
- Update.
- Select.
- Move.
- Resize.
- Rotate.
- Group.
- Ungroup.
- Erase.
- Restore.
- Undo.
- Redo.
- Save.
- Replay.

Use:

- Konva.
- SVG.
- Canvas.
- KaTeX.
- MathLive where justified.

All rendering must support Bengali typography.

Bundle required fonts locally.

Do not depend on CDN fonts for offline rendering.

---

# PART 13 — MATHEMATICS ENGINE

Mathematics must be deterministic.

The LLM must never be trusted to calculate final mathematical answers.

Use SymPy as the main verified symbolic mathematics engine when integrated.

Build separate validated modules for:

### Arithmetic

- Addition.
- Subtraction.
- Multiplication.
- Division.
- Fractions.
- Decimals.
- Percentages.
- Ratios.
- GCD.
- LCM.

### Algebra

- Expressions.
- Expansion.
- Factorization.
- Simplification.
- Linear equations.
- Quadratic equations.
- Simultaneous equations.
- Exponents.
- Logarithms.
- Sequences and series.
- Inequalities.

### Geometry

- Lines.
- Angles.
- Triangles.
- Quadrilaterals.
- Circles.
- Theorems.
- Constructions.
- Proofs.
- Similarity.
- Symmetry.

### Trigonometry

- Ratios.
- Identities.
- Equations.
- Graphs.
- Applications.

### Higher Mathematics

- Vectors.
- Matrices.
- Probability.
- Limits.
- Differentiation.
- Integration.
- Numerical methods.

### Statistics

- Mean.
- Median.
- Mode.
- Variance.
- Standard deviation.
- Frequency tables.
- Charts.
- Graphs.

The actual feature set must be implemented progressively.

Do not mark unsupported operations as working.

## Mathematics execution pipeline

`Teacher Input → Parse → Validate → Deterministic Calculation → Step Generation → Verification → Whiteboard Rendering → Animation`

Every solution must:

- Be mathematically correct.
- Show logical intermediate steps.
- Preserve mathematical notation.
- Be verified by the engine.
- Be understandable to students.
- Allow teacher correction.

Never invent missing mathematical information.

---

# PART 14 — AI AND SPEECH SYSTEM

Build an offline-capable speech pipeline.

## 14.1 Speech processing

Evaluate:

- Whisper / faster-whisper.
- whisper.cpp.
- IndicConformer.
- ONNX Runtime.

Benchmark Bengali, English and code-mixed speech before selecting the production model.

Use:

- VAD.
- Streaming ASR.
- Partial transcription.
- Final transcription.
- Language identification.
- Confidence scoring.
- Noise handling.
- Endpointing.
- Mathematical vocabulary normalization.

## 14.2 Teacher speaker verification

Evaluate SpeechBrain ECAPA-TDNN or another commercially suitable, properly licensed implementation.

Requirements:

- Teacher enrollment.
- Consent.
- Voice sample quality checking.
- Speaker verification.
- Anti-replay protection.
- Session-bound authorization.
- Revocation.
- Secure biometric storage.
- Deletion workflow.

Speaker verification is an additional security signal, not the sole authentication mechanism.

Never rely on a speaker score alone for high-impact classroom operations.

## 14.3 Student audio isolation

This is mandatory.

Student audio must never enter the teacher-command pipeline.

Enforce this through:

- Media track permissions.
- Server-side role checks.
- Session-scoped teacher control authorization.
- Separate audio processing routes.

Do not rely only on speaker classification to ignore student speech.

## 14.4 AI role separation

The AI may:

- Recognize intent.
- Extract parameters.
- Propose structured actions.
- Generate explanations from verified steps.
- Suggest Avatar motion.

The AI may not:

- Directly modify the database.
- Directly mutate the authoritative board.
- Execute arbitrary code.
- Bypass teacher permission.
- Override teacher decisions.
- Invent mathematical answers.

The trusted backend validates every proposed action.

---

# PART 15 — AVATAR SYSTEM

Build a polished stylized 3D Avatar first.

Do not block the MVP on photorealistic rendering.

Technology:

- Three.js.
- React Three Fiber.
- Blender.
- GLB/glTF.
- Animation Mixer.
- Morph Targets.
- Visemes.
- Inverse Kinematics where justified.

Avatar behaviors:

- Idle.
- Blink.
- Look at students.
- Look at board.
- Walk.
- Turn.
- Move left/right.
- Move forward/backward.
- Point.
- Write.
- Erase.
- Explain.
- Gesture.
- Lip-sync when audio is enabled.

## Avatar personalization

Allow teacher-authorized customization using approved photos/videos.

Mandatory:

- Explicit consent.
- Ownership/authorization confirmation.
- Secure capture.
- Secure storage.
- Revocation.
- Deletion.
- Asset lifecycle.
- AI-generated identity disclosure.

Do not use unlicensed face models, voice models or assets.

Verify commercial redistribution rights for every model and asset before shipping.

---

# PART 16 — AUDIO AND TTS

The Avatar may speak when the teacher enables that feature.

Evaluate locally supported Bengali TTS.

Candidate:

- IndicF5, subject to benchmark and licence verification.
- Other commercially suitable Bengali TTS models.
- English TTS alternatives.

Do not assume that a model is suitable merely because its repository is publicly available.

Measure:

- Bengali pronunciation.
- Naturalness.
- Synthesis latency.
- CPU/RAM/GPU usage.
- Streaming support.
- Model size.
- Commercial redistribution rights.

Provide an audio-disabled fallback.

The teacher remains the authority on narration.

---

# PART 17 — SOCIAL MEDIA AND STUDENT SHARING

Teacher must be able to share the Student Presentation View.

Implement:

- Secure classroom link.
- QR code.
- Copy link.
- Native share API.
- Facebook sharing.
- WhatsApp sharing.
- Messenger sharing.
- Telegram sharing.
- Email sharing.
- YouTube-compatible sharing where supported.
- Instagram-compatible sharing where supported.

Important:

Sharing a link through a social platform does not mean the platform can embed the entire live classroom.

When embedding is unsupported, students open the browser-based Student View.

Support:

- Public.
- Unlisted.
- Password-protected.
- Invitation-only.
- Expiring links.
- Revocable links.
- Teacher-controlled access.

Do not use permanent, unrevocable public classroom tokens.

The teacher must be able to stop sharing and revoke access.

Students should not need to install V-Class to view a basic presentation.

---

# PART 18 — REALTIME STREAMING ARCHITECTURE

Separate board synchronization from media transport.

Board:

- WebSocket.
- Ordered events.
- Snapshots.
- Reconnect.
- Resync.

Media:

- WebRTC.
- LiveKit SFU or another justified, self-hostable SFU.
- STUN.
- coturn TURN.
- Simulcast.
- Adaptive bitrate.
- Reconnection.
- Network fallback.

Use LAN synchronization without internet where possible.

Use remote streaming infrastructure only when students are outside the teacher's local network.

Never build a custom SFU unless an extraordinary, benchmark-backed requirement justifies it.

---

# PART 19 — SECURITY ARCHITECTURE

Security is mandatory.

Implement and verify:

## Authentication

- Argon2id password hashing.
- Secure session management.
- Short-lived access tokens.
- Rotating refresh tokens.
- Refresh-token reuse detection.
- MFA/passkeys where appropriate.
- Device management.
- Session revocation.
- Rate limiting.

## Authorization

Use:

- RBAC.
- ABAC.
- Session membership.
- Device trust.
- Teacher control tokens.
- Server-side action validation.
- Object-level permissions.

The student must never obtain teacher-level control.

## Transport security

- TLS 1.2+.
- Prefer TLS 1.3 where supported.
- Secure WebSocket.
- WebRTC SRTP/DTLS.
- Strict origin validation.
- Secure cookies.
- CSP.
- CORS allow-list.
- Request size limits.
- Input validation.

Never put access tokens in WebSocket URLs.

## Database security

- Parameterized queries.
- PostgreSQL Row Level Security.
- Tenant isolation.
- Least-privilege database roles.
- Encrypted backups.
- Secure migrations.
- Append-only audit records.

## AI security

- Prompt injection defenses.
- Model output validation.
- Tool allow-list.
- Structured output schema.
- No arbitrary code execution.
- Upload sanitization.
- Model revision pinning.
- Model checksum verification.

## Privacy

- Teacher consent.
- Student privacy.
- Minors' privacy.
- Recording consent.
- Data retention policies.
- Biometric deletion.
- Avatar deletion.
- Audit logs.
- Secure export.
- Private-by-default classrooms.

Target OWASP ASVS Level 2 as an initial security baseline, with stronger controls for authentication, teacher authority and biometric data.

Run dependency vulnerability checks, secret scanning, SBOM generation and security tests.

Do not claim that a system is secure merely because encryption is enabled.

---

# PART 20 — BILINGUAL SYSTEM

Bengali and English support must be present throughout the product.

Include:

- UI.
- Teacher controls.
- Student presentation.
- Menus.
- Notifications.
- Errors.
- Commands.
- AI explanations.
- Speech recognition.
- Mathematics narration.
- Documentation.

Use:

- Bengali fonts: Noto Sans Bengali, Hind Siliguri.
- English fonts: Inter, Arial.
- Unicode-safe rendering.
- Proper Bengali conjunct support.

Language modes:

- Bengali.
- English.
- Automatic / mixed.

Switching language affects future narration and writing.

Existing board content must not automatically translate.

No user-facing string without Bengali and English versions.

---

# PART 21 — HARDWARE AND RESOURCE OPTIMIZATION

The application must work on modest hardware where feasible.

Build hardware detection for:

- CPU.
- RAM.
- GPU.
- VRAM.
- Storage.
- Microphone.
- Camera.
- Speakers.
- Network.

Provide:

- CPU fallback.
- GPU acceleration when available.
- Model-size selection.
- Memory-aware loading.
- Lazy loading.
- Model caching.
- Quantized models where quality remains acceptable.
- Avatar quality tiers.
- Reduced animation mode.
- Low-bandwidth student mode.

Benchmark before setting minimum hardware requirements.

Do not assume a GPU exists.

Do not require an expensive GPU for basic whiteboard teaching.

---

# PART 22 — OBSERVABILITY AND PERFORMANCE DIAGNOSTICS

Implement:

- OpenTelemetry.
- Prometheus.
- Grafana.
- Structured logs.
- Error tracking.
- Performance metrics.

Measure:

- ASR latency.
- Intent resolution latency.
- Mathematics latency.
- Board commit latency.
- Board synchronization latency.
- Avatar render frame rate.
- WebRTC connection quality.
- Packet loss.
- CPU.
- RAM.
- GPU.
- Database query time.
- Reconnect time.

Provide a teacher-friendly diagnostics panel.

Do not expose sensitive internal logs to students.

Do not log raw voice or private educational content unnecessarily.

---

# PART 23 — TESTING AND QUALITY ASSURANCE

No feature is complete without tests.

## TypeScript

- Vitest.
- React Testing Library.
- Playwright.

## Rust

- Cargo Test.
- Clippy.
- Formatting checks.

## Go

- Go test.
- Go vet.
- Race detector.
- Integration tests.

## Python

- Pytest.
- Ruff.
- Type checking.

## Realtime

Test:

- Multiple students.
- Concurrent events.
- Out-of-order messages.
- Duplicate events.
- Slow clients.
- Reconnect.
- Packet loss.
- Network interruption.
- Snapshot recovery.

## Security

Test:

- Student cannot mutate board.
- Student cannot invoke teacher commands.
- Expired token rejected.
- Revoked token rejected.
- Cross-tenant access denied.
- Unauthorized classroom access denied.
- Destructive commands require confirmation.
- Malformed model output rejected.
- Student audio cannot enter the teacher-command path.

## Custom Commands

Test:

- Bengali aliases.
- English aliases.
- Mixed-language aliases.
- Similar command names.
- Ambiguous commands.
- Invalid parameters.
- Permission failure.
- Version conflict.
- Rollback.
- Disabled commands.
- Offline execution.
- Destructive command confirmation.

## Performance

Run:

- Load tests.
- Stress tests.
- Soak tests.
- Memory leak checks.
- Long-duration lessons.
- Concurrent student tests.
- LAN and remote network tests.

Record actual results.

Never fabricate test reports.

---

# PART 24 — DEVELOPMENT ROADMAP

Follow a staged implementation plan.

## Phase 0 — Audit and stabilization

- Complete repository audit.
- Reconcile documentation.
- Fix critical defects.
- Establish baseline tests.
- Create technical decision records.
- Establish a measurable performance baseline.

## Phase 1 — Core classroom hardening

- Classroom state.
- Whiteboard.
- Autosave.
- Restore.
- Event ordering.
- Local persistence.
- Teacher/student isolation.

## Phase 2 — Desktop and offline

- Tauri desktop shell.
- Windows build.
- SQLite integration.
- Local AI model management.
- Offline validation.
- LAN sharing.

Do not remove the current launcher before the desktop application is verified.

## Phase 3 — Custom command system

- Command registry.
- Teacher command editor.
- Command packs.
- Bilingual aliases.
- Parameter validation.
- Permission checks.
- Versioning.
- Offline support.

## Phase 4 — Speech and AI

- Local ASR.
- Bengali benchmark.
- English benchmark.
- Code-mixed benchmark.
- VAD.
- Speaker verification.
- Context-aware intent.
- TTS.

## Phase 5 — Mathematics

- Expand deterministic engine.
- SymPy integration.
- Geometry.
- Graphs.
- Step validation.
- Mathematical correctness tests.

## Phase 6 — Avatar

- 3D stylized Avatar.
- Natural movement.
- Board interaction.
- Gesture.
- Speech.
- Lip-sync.

## Phase 7 — Remote streaming

- Go API.
- Realtime gateway.
- WebRTC.
- SFU.
- TURN.
- Remote Student View.
- Adaptive streaming.

## Phase 8 — Security and institutional support

- Authentication.
- Authorization.
- Organization management.
- Roles.
- Tenant isolation.
- Audit.
- Consent.
- Backup and recovery.

## Phase 9 — Performance and launch readiness

- Load testing.
- Security testing.
- Latency optimization.
- Resource optimization.
- Pilot testing.
- Deployment documentation.

Every phase must have measurable exit criteria.

---

# PART 25 — REPOSITORY STRUCTURE

Do not blindly restructure the repository.

First inspect the existing structure.

Preserve existing working modules.

Use a clean modular layout where justified.

A possible target:

```text
V-class/
│
├── apps/
│   ├── web/
│   │   ├── src/
│   │   ├── public/
│   │   └── tests/
│   │
│   ├── desktop/
│   │   ├── src-tauri/
│   │   ├── src/
│   │   └── tests/
│   │
│   └── student-web/
│
├── crates/
│   └── vclass-core/
│
├── services/
│   ├── api/
│   ├── realtime/
│   └── ai/
│       ├── speech/
│       ├── intent/
│       ├── speaker/
│       ├── tts/
│       └── mathematics/
│
├── packages/
│   ├── classroom-core/
│   ├── whiteboard/
│   ├── avatar/
│   ├── command-registry/
│   ├── shared-types/
│   └── localization/
│
├── infrastructure/
│   ├── database/
│   ├── monitoring/
│   ├── deployment/
│   └── security/
│
├── ai-models/
│   ├── manifests/
│   └── models.lock.yaml
│
├── docs/
│   ├── 00-executive-summary-bn.md
│   ├── 01-audit/
│   ├── 02-product/
│   ├── 03-architecture/
│   ├── 04-security/
│   ├── 05-infrastructure/
│   ├── 06-delivery/
│   └── 07-audit/
│
├── tests/
├── scripts/
├── .github/
│   └── workflows/
│
├── AGENTS.md
├── README.md
├── PROJECT_STATUS.md
└── LICENSE
```

This is a target, not permission to move everything without checking imports, build paths and history.

---

# PART 26 — DOCUMENTATION REQUIREMENTS

Maintain these documents:

1. `README.md`
2. `AGENTS.md`
3. `PROJECT_STATUS.md`
4. `docs/07-audit/REPOSITORY_AUDIT.md`
5. `docs/03-architecture/language-and-stack-matrix.md`
6. `docs/03-architecture/system-architecture.md`
7. `docs/03-architecture/database-design.md`
8. `docs/03-architecture/ai-pipeline.md`
9. `docs/03-architecture/command-registry.md`
10. `docs/04-security/security-architecture.md`
11. `docs/05-infrastructure/offline-deployment.md`
12. `docs/06-delivery/roadmap.md`
13. `docs/06-delivery/mvp-verification.md`

Maintain Bengali and English documentation where appropriate.

Every document must distinguish:

- Implemented.
- Tested.
- Verified.
- Partially implemented.
- Planned.
- Not implemented.
- Not verified.

---

# PART 27 — GITHUB EXECUTION RULES

Work in the existing repository.

Target:

`shahrukh275/V-class`

Branch:

`main`

The repository's current workflow specifies direct integration into `main` without pull requests. Respect that instruction unless repository policy changes.

Before each write:

1. Inspect the current branch head.
2. Inspect the relevant files.
3. Preserve unrelated changes.
4. Make the smallest justified change.
5. Run relevant tests.
6. Commit the verified changes.

Never force-push.

Never overwrite newer remote work.

Do not create duplicate files.

Do not claim that a commit was pushed without checking the remote branch.

After changes:

- Verify GitHub commit SHA.
- Verify changed files.
- Verify branch head.
- Verify CI status.
- Verify test results.

Maintain `PROJECT_STATUS.md` with:

- Current milestone.
- Completed work.
- Incomplete work.
- Bugs.
- Architecture.
- Dependencies.
- Test evidence.
- Build evidence.
- Latest verified commit SHA.
- Next milestone.

---

# PART 28 — STRICT ENGINEERING RULES

1. Do not fabricate implementation.
2. Do not fabricate test results.
3. Do not claim untested security.
4. Do not claim unsupported Bengali speech accuracy.
5. Do not claim unlimited student capacity.
6. Do not claim ultra-low latency without benchmark evidence.
7. Do not introduce unnecessary microservices.
8. Do not add dependencies without reviewing licences.
9. Do not ship non-commercial AI models in a commercial product.
10. Do not store secrets in Git.
11. Do not expose biometric information.
12. Do not allow student audio into teacher-command processing.
13. Do not allow AI to bypass teacher authority.
14. Do not let the LLM execute arbitrary code.
15. Do not let the LLM calculate unverified mathematical answers.
16. Do not delete existing working functionality to simplify implementation.
17. Do not leave broken imports or unused duplicate modules.
18. Do not silently ignore errors.
19. Do not use placeholder implementations for features marked complete.
20. Do not stop after producing an architecture document.

---

# PART 29 — FIRST EXECUTION TASK

Start working immediately.

### Step 1

Audit the repository and produce a verified report.

### Step 2

Identify the top 20 highest-priority defects and missing capabilities.

### Step 3

Produce a recommended architecture that is compatible with the existing code.

### Step 4

Compare the existing stack against the target stack.

For every technology decision, state:

- Keep.
- Replace.
- Add.
- Defer.
- Reject.

Explain why.

### Step 5

Implement the highest-priority safe improvements.

Start with critical security, data integrity, state synchronization, custom command architecture and offline reliability.

### Step 6

Create the teacher-customizable command system.

Do not leave it as documentation only.

### Step 7

Run tests, build the application, inspect failures and fix them.

### Step 8

Update documentation and PROJECT_STATUS.md.

### Step 9

Commit and synchronize verified changes to the existing GitHub repository.

### Step 10

Report the actual result.

---

# PART 30 — FINAL DELIVERY REPORT

At the end of each development session, report:

## A. Repository audit

- Files inspected.
- Architecture findings.
- Critical defects.
- Missing features.

## B. Technology decisions

- Languages.
- Frameworks.
- Databases.
- AI models.
- Networking.
- Security.
- Infrastructure.

## C. Implemented work

- Feature names.
- Changed files.
- Important implementation details.

## D. Testing

- Tests executed.
- Passed.
- Failed.
- Not run.
- Build result.

## E. Performance

- Measured latency.
- CPU.
- RAM.
- GPU.
- Network.
- Test environment.

If not measured, write `NOT MEASURED`.

## F. Security

- Implemented controls.
- Tested controls.
- Remaining vulnerabilities.
- Unverified controls.

## G. GitHub

- Branch.
- Commit SHA.
- Changed files.
- Push result.
- CI result.

## H. Remaining work

- P0.
- P1.
- P2.
- P3.

---

# FINAL MISSION

Build V-Class as a dependable, secure, offline-first, bilingual AI-powered virtual classroom.

The real teacher must remain in complete control.

The AI Avatar must behave naturally and respond to the teacher's normal Bengali, English and mixed-language speech.

Teachers must be able to create their own voice commands without programming.

Students must receive a clean, synchronized, read-only presentation on mobile, tablet and desktop.

The mathematics engine must be deterministic and verifiable.

The classroom must continue working locally without internet.

Remote sharing must be secure and reliable.

The architecture must be fast, maintainable, resource-efficient and scalable through measured engineering.

**Do not merely create plans. Audit the existing repository, implement the work, test it, fix it, document it and verify the actual GitHub changes.**

Begin with the repository audit and continue through the highest-priority implementation tasks without waiting for another instruction, provided the changes are safe and within the repository's existing permissions.

Continue actual development in the existing `shahrukh275/V-class` repository.

Do not generate another plan or repeat the architecture documentation.

First inspect the current `main` branch and `PROJECT_STATUS.md`. Identify the highest-priority unfinished task and implement it completely.

Pay special attention to:

1. Security and teacher authority.
2. Reliable offline classroom and data persistence.
3. Teacher-customizable Command Registry.
4. Bengali, English and mixed-language natural speech.
5. Low-latency board synchronization.
6. Separate Teacher and Student views.

Run the relevant tests, fix failures, update documentation, commit verified changes and confirm the actual remote commit SHA.

Do not claim anything is complete without implementation and test evidence.

Continue from the actual repository state, not from an assumed state.
Always upload everything to github repo main branch 
