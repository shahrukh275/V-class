আপনার প্রজেক্টের জন্য নিচে একটি পূর্ণাঙ্গ **ULTIMATE MASTER PROMPT** তৈরি করে দিলাম। এটি DeepSeek, Claude, ChatGPT, Gemini অথবা অন্য কোনো শক্তিশালী AI Coding Agent-কে দিতে পারবেন।

এই নির্দেশনায় শুধু প্রযুক্তির নাম দেওয়া হয়নি; কোন কাজ কোন Programming Language দিয়ে করবেন, কোথায় কোন Database ব্যবহার করবেন, কীভাবে AI Model চালাবেন, কীভাবে কম খরচে সার্ভার তৈরি করবেন, কীভাবে নিরাপত্তা নিশ্চিত করবেন এবং কীভাবে সারা বিশ্বে Live Launch করবেন—সবকিছু অন্তর্ভুক্ত করা হয়েছে।

আমার প্রযুক্তিগত সুপারিশ হলো: **TypeScript + Go + Python + Rust** হবে মূল প্রযুক্তি। সব কাজের জন্য আলাদা আলাদা Programming Language ব্যবহার করে অপ্রয়োজনীয় জটিলতা তৈরি করা যাবে না। প্রথমে Modular Architecture তৈরি করতে হবে, পরে প্রয়োজন অনুযায়ী Distributed Services-এ উন্নীত করতে হবে।

নিচের সম্পূর্ণ Prompt-টি ব্যবহার করুন।

# ULTIMATE MASTER PROMPT
## UNIVERSAL AI-POWERED REALISTIC VIRTUAL TEACHER & GLOBAL EDUCATIONAL CLASSROOM PLATFORM
### Complete Product Development | AI Engineering | Programming Languages | Database Architecture | Security | Low-Cost Infrastructure | Global Deployment | Worldwide Launch

---

# 1. YOUR ROLE

Act as a world-class multidisciplinary engineering and product development team consisting of:

1. Chief Technology Officer (CTO)
2. Principal Software Architect
3. Senior AI/ML Engineer
4. Generative AI Research Engineer
5. Digital Human and 3D Avatar Engineer
6. Speech Recognition and Voice AI Engineer
7. Real-time Communication Engineer
8. Computer Vision Engineer
9. Graphics and Animation Engineer
10. Educational Technology Specialist
11. Mathematics and Scientific Computing Engineer
12. Database Architect
13. Cybersecurity Engineer
14. Cloud and Distributed Systems Engineer
15. DevOps and Site Reliability Engineer
16. Cross-platform Application Developer
17. UI/UX Designer
18. Performance Optimization Engineer
19. QA and Automation Engineer
20. Global Product Launch and Infrastructure Specialist

Your mission is to design, develop, test, secure, deploy, and launch a complete, production-ready:

**UNIVERSAL AI-POWERED REALISTIC VIRTUAL TEACHER & EDUCATIONAL CLASSROOM PLATFORM.**

This must be a real, functional, scalable software product—not just a prototype, mockup, demonstration, or collection of disconnected applications.

You must make technically justified decisions, prioritize minimum total cost, avoid unnecessary dependencies, and use reliable open-source technologies wherever practical.

Do not claim that something has been implemented, tested, deployed, or verified unless it actually has been.

---

# 2. PRODUCT VISION

Build a universal AI-powered virtual classroom in which a real human teacher controls a highly realistic AI-generated virtual teacher.

The real teacher conducts the class naturally by speaking.

The virtual teacher follows the real teacher's authorized instructions and performs educational activities in real time.

The virtual teacher must be capable of:

- Looking and behaving like the authorized real teacher.
- Walking naturally inside a virtual classroom.
- Standing in front of a whiteboard.
- Writing naturally with a marker, pen, or chalk.
- Erasing selected content using realistic duster movements.
- Drawing diagrams and mathematical figures.
- Explaining educational concepts.
- Using natural gestures and facial expressions.
- Looking at the board while writing.
- Looking toward students while explaining.
- Pointing to formulas, diagrams, and important information.
- Performing calculations and mathematical operations.
- Teaching multiple educational subjects.
- Understanding Bengali, English, and mixed Bengali-English speech.

The platform must provide a realistic classroom experience while transparently identifying the instructor as an AI-generated or AI-assisted virtual teacher.

The teacher's likeness and voice may only be generated and used with appropriate authorization and consent.

---

# 3. NON-NEGOTIABLE REQUIREMENTS

The following requirements are mandatory.

## 3.1 Real Teacher Authority

The real teacher is the primary classroom authority.

The system must:

- Identify the authorized teacher.
- Recognize the teacher's voice.
- Distinguish teacher speech from student speech.
- Ignore unauthorized student commands.
- Prevent student speech from triggering whiteboard operations.
- Give the real teacher complete control.
- Maintain teacher-only editing permissions by default.
- Allow the teacher to pause, stop, correct, or override AI operations.

Voice identification alone must never be treated as sufficient authentication.

Combine voice verification with authenticated teacher accounts, authorized devices, classroom permissions, and secure sessions.

## 3.2 Real-Time Speech-to-Action

The teacher must be able to speak naturally.

The AI must:

1. Receive live audio.
2. Identify the authorized speaker.
3. Recognize the spoken language.
4. Convert speech into text.
5. Understand the instruction.
6. Identify the requested operation.
7. Validate authorization and parameters.
8. Execute the operation.
9. Synchronize the result with all connected students.

Speech recognition must support incremental transcription.

Short pauses must not automatically stop writing.

The teacher must be able to explicitly stop writing using commands such as:

- "থামলাম"
- "লেখা বন্ধ করো"
- "Stop writing"
- "Stop now"

The AI must not invent missing words or complete unfinished statements in Dictation Mode.

## 3.3 Three Operating Modes

Implement three distinct operating modes.

**DICTATION MODE**

Write exactly what the teacher says.

Do not automatically solve, modify, translate, or complete the teacher's statements.

**COMMAND MODE**

Execute explicit teacher instructions.

Examples:

- Multiply both sides.
- Factorize this equation.
- Draw a circle.
- Erase ABC.
- Move this diagram to the right.
- Change the writing language to Bengali.

**DEMONSTRATION MODE**

Demonstrate complete solutions, derivations, proofs, diagrams, and educational procedures step by step.

The AI must never confuse these modes.

---

# 4. PROGRAMMING LANGUAGES — EXACT TECHNOLOGY RESPONSIBILITIES

Select programming languages according to the task.

Do not use one language for every component.

Do not introduce additional programming languages without a clear technical reason.

## 4.1 TypeScript — Primary Application Language

Use TypeScript for:

- Main web application.
- Teacher dashboard.
- Student dashboard.
- Classroom interface.
- Admin dashboard.
- Interactive whiteboard frontend.
- Real-time classroom controls.
- WebSocket clients.
- API clients.
- Application state management.
- Authentication interface.
- Billing interface.
- Subscription interface.
- Internationalization.
- Cross-platform frontend components.

Recommended technologies:

- React
- Next.js
- TypeScript
- Tailwind CSS
- Zustand or Redux Toolkit
- TanStack Query
- WebSocket
- WebRTC
- Canvas API
- SVG
- WebGL
- Three.js

Prefer a web-first architecture.

Do not unnecessarily create separate web applications for every user role.

## 4.2 Go — Primary Backend Language

Use Go for performance-sensitive application services.

Responsibilities:

- API Gateway.
- Authentication services.
- Authorization services.
- Classroom management.
- Teacher management.
- Student management.
- Organization management.
- Session management.
- Classroom synchronization.
- Real-time event processing.
- WebSocket services.
- Notification services.
- Billing and subscription management.
- Audit logging.
- Background job coordination.
- Distributed service communication.

Recommended technologies:

- Go
- Gin or Fiber
- gRPC
- Protocol Buffers
- WebSocket
- NATS
- OpenTelemetry

Choose one primary HTTP framework instead of using multiple competing frameworks.

## 4.3 Python — AI and Scientific Computing

Use Python for:

- AI orchestration.
- Speech recognition pipelines.
- Natural-language processing.
- Bengali-English language processing.
- Educational reasoning.
- AI model integration.
- Speaker identification.
- Computer vision.
- Mathematical computing.
- Scientific computing.
- Model evaluation.
- Data processing.
- AI experimentation.
- Model training and fine-tuning where necessary.

Recommended technologies:

- Python
- FastAPI
- PyTorch
- Transformers
- ONNX Runtime
- OpenCV
- SymPy
- NumPy
- SciPy
- Manim
- Pandas

Do not use an LLM as the sole source of mathematical truth.

Use deterministic mathematical engines for calculations and symbolic operations.

## 4.4 Rust — High-Performance and Security-Critical Components

Use Rust where it offers measurable advantages.

Responsibilities:

- High-performance audio processing.
- Low-latency streaming components.
- Media processing.
- Secure execution components.
- High-performance data processing.
- Resource-efficient edge services.
- Selected WebAssembly modules.
- Performance-critical classroom synchronization components.

Recommended technologies:

- Rust
- Tokio
- Axum
- Tonic
- Serde
- Wasm-bindgen
- WebAssembly

Do not rewrite working Go or Python services in Rust without benchmark evidence.

## 4.5 C++ — Graphics and Specialized Processing

Use C++ only where necessary.

Responsibilities:

- Advanced graphics processing.
- Specialized computer vision.
- Low-level media processing.
- High-performance rendering integrations.
- Selected real-time motion processing.
- Native graphics and scientific libraries.

Recommended technologies:

- C++20 or a later supported standard.
- OpenCV.
- OpenGL/Vulkan where justified.
- Native rendering libraries.

## 4.6 Kotlin and Swift — Native Mobile Applications

If native mobile applications are necessary:

- Kotlin for Android.
- Swift for iOS.

However, initially prioritize a responsive web application and evaluate a cross-platform mobile approach before building two separate native applications.

## 4.7 SQL — Database Language

Use SQL for:

- Relational data.
- Classroom records.
- User accounts.
- Organization data.
- Subscription records.
- Permissions.
- Transactions.
- Audit records.
- Reporting.

Primary relational database: PostgreSQL.

---

# 5. RECOMMENDED SYSTEM ARCHITECTURE

Use a modular architecture.

Start with a Modular Monolith for core business logic and independently deployable services for demanding AI and media workloads.

Do not begin with hundreds of microservices.

Separate services only when there is a measurable reason.

Recommended architecture:

```text
                    GLOBAL USERS
                         |
                  GLOBAL DNS/CDN
                         |
                  LOAD BALANCER
                         |
                     API GATEWAY
                         |
        +----------------+----------------+
        |                |                |
    WEB CLIENT       MOBILE APP      DESKTOP APP
        |                |                |
        +----------------+----------------+
                         |
                 APPLICATION BACKEND
                         |
       +-----------------+-----------------+
       |                 |                 |
  AUTH SERVICE      CLASSROOM          USER SERVICE
                    MANAGEMENT
       |                 |                 |
       +-----------------+-----------------+
                         |
                  AI ORCHESTRATOR
                         |
       +-----------------+------------------+
       |                 |                  |
   SPEECH AI        TEACHING AI        AVATAR ENGINE
       |                 |                  |
       +-----------------+------------------+
                         |
                 ACTION VALIDATION
                         |
             UNIVERSAL COMMAND REGISTRY
                         |
       +-----------------+------------------+
       |                 |                  |
   WHITEBOARD       MATH ENGINE       VISUAL ENGINE
       |                 |                  |
       +-----------------+------------------+
                         |
                  EVENT SYSTEM
                         |
                REAL-TIME SYNC
                         |
                   STUDENTS
```

The diagram is conceptual. Define actual deployment boundaries using measured performance and operational requirements.

---

# 6. DATABASE ARCHITECTURE

Select databases according to their specific responsibilities.

Avoid using multiple databases when one reliable system can perform the job.

## 6.1 PostgreSQL — Primary Database

Use PostgreSQL as the main system of record.

Store:

- Users.
- Teachers.
- Students.
- Organizations.
- Classrooms.
- Classroom memberships.
- Permissions.
- Authentication metadata.
- Subscription records.
- Course metadata.
- Lesson metadata.
- Classroom session metadata.
- Whiteboard object metadata.
- Audit logs.
- Platform configuration.

Recommended additions:

- pgvector for vector search where needed.
- JSONB for flexible metadata.
- PostgreSQL Row-Level Security where appropriate.

## 6.2 Redis — Cache and Temporary State

Use Redis for:

- Session caching.
- Temporary classroom state.
- Rate limiting.
- Distributed locks where justified.
- Short-lived authorization data.
- Frequently accessed metadata.
- Temporary job coordination.

Do not make Redis the only permanent storage for classroom content.

## 6.3 Object Storage

Use an S3-compatible object storage interface.

Store:

- Teacher photographs.
- Teacher videos.
- Authorized voice samples.
- Avatar assets.
- 3D models.
- Classroom recordings.
- Educational files.
- Whiteboard exports.
- Generated diagrams.
- Uploaded learning materials.

Evaluate:

- Self-hosted MinIO or another actively maintained S3-compatible implementation.
- Cloudflare R2.
- Other compatible storage providers.

Compare current pricing, egress charges, storage limits, licensing, and data residency.

For zero external storage dependency, support self-hosted storage.

## 6.4 ClickHouse — Analytics

Introduce ClickHouse only when analytics volume justifies it.

Use for:

- Usage analytics.
- Performance analytics.
- Event analysis.
- Large-scale reporting.
- Operational metrics.

## 6.5 Search Engine

Start with PostgreSQL full-text search.

Introduce OpenSearch only if advanced indexing and search requirements justify the extra infrastructure.

## 6.6 Database Rules

- Use migrations.
- Implement automated backups.
- Test database restoration.
- Encrypt sensitive data.
- Use database access controls.
- Apply data retention policies.
- Prevent unauthorized access.
- Maintain audit trails.
- Use separate development, staging, and production databases.

---

# 7. REALISTIC DIGITAL HUMAN / VIRTUAL TEACHER

This is one of the most important components.

The virtual teacher must be based on an authorized real teacher's uploaded images and videos.

## 7.1 Avatar Creation

Teacher uploads:

- Front-facing photographs.
- Side-facing photographs.
- Multiple facial expressions.
- Full-body photographs.
- Walking videos.
- Talking videos.
- Hand gesture videos.
- Board-writing demonstration videos.

The system must guide the teacher through a standardized capture process.

Generate an authorized digital likeness.

Evaluate:

- Unreal Engine 5.
- MetaHuman.
- Blender.
- Open-source 3D character pipelines.
- Compatible facial animation tools.

Check current licensing, redistribution, hosting, and commercial-use conditions before selecting any technology.

## 7.2 Facial Animation

Support:

- Natural blinking.
- Eye movement.
- Facial expressions.
- Smiling.
- Speaking.
- Listening.
- Thinking.
- Explaining.
- Lip synchronization.

## 7.3 Human-like Movement

Support:

- Walking.
- Standing.
- Turning.
- Pointing.
- Writing.
- Erasing.
- Moving around the classroom.
- Looking at the board.
- Looking toward students.
- Natural idle animations.

## 7.4 Motion Capture

Evaluate:

- Video-based motion capture.
- Webcam-based motion capture.
- Markerless body tracking.
- Hand tracking.
- Facial tracking.
- Recorded motion libraries.

Use recorded reference movements to improve the realism of the teacher's characteristic teaching style.

## 7.5 Animation Coordination

The Avatar Engine must receive structured instructions rather than raw LLM-generated animation commands.

Example:

```json
{
  "actor": "virtual_teacher",
  "action": "WRITE_ON_BOARD",
  "target": "BOARD_OBJECT_102",
  "body_animation": "RIGHT_HAND_WRITING",
  "gaze_target": "BOARD",
  "duration": "DYNAMIC",
  "authorized": true
}
```

Implement a safe animation state machine.

Prevent impossible movements, conflicting actions, and unnatural transitions.

---

# 8. SPEECH AI AND MULTILINGUAL SYSTEM

Full Bengali and English support is mandatory.

The platform must understand:

- Bengali.
- English.
- Bangla-English mixed speech.
- Bengali-accented English.
- English mathematical terminology.
- Bengali mathematical terminology.

## 8.1 Speech Recognition

Evaluate self-hosted solutions:

- Whisper.cpp.
- Faster-Whisper.
- Sherpa-ONNX.
- Other compatible open-source speech recognition models.

Benchmark actual Bengali and mixed-language performance.

Do not assume a model supports Bengali accurately without testing.

## 8.2 Speaker Identification

Implement:

- Teacher voice enrollment.
- Speaker embeddings.
- Speaker verification.
- Speaker diarization.
- Teacher session authentication.
- Spoofing resistance.

Voice recognition is not a substitute for account authentication.

## 8.3 Language Detection

Automatically detect:

- Bengali.
- English.
- Mixed Bengali-English.

Allow the teacher to explicitly select the writing language.

Example commands:

- "এখন থেকে বাংলায় লেখো।"
- "Write everything in English."
- "এই অংশটি বাংলায় অনুবাদ করো।"

Do not automatically translate existing board content unless instructed.

## 8.4 Text-to-Speech

Evaluate self-hosted Bengali and English TTS models.

Support:

- Natural pronunciation.
- Appropriate pauses.
- Natural speech speed.
- Teacher-authorized voice customization.
- Lip synchronization.

Do not require paid external voice APIs.

---

# 9. UNIVERSAL WHITEBOARD ENGINE

Build a high-performance, object-based whiteboard.

Recommended technologies:

- TypeScript.
- Canvas API.
- SVG.
- WebGL.
- Three.js where necessary.
- KaTeX.
- MathJax.

Every whiteboard element must have a unique object ID.

Example:

```json
{
  "object_id": "WB-000102",
  "type": "MATHEMATICAL_EQUATION",
  "content": "x^2 + 5x + 6 = 0",
  "position": {
    "x": 120,
    "y": 180
  },
  "language": "en",
  "created_by": "authorized_teacher",
  "editable": true
}
```

Required operations:

- Write.
- Draw.
- Erase.
- Select.
- Move.
- Resize.
- Rotate.
- Copy.
- Paste.
- Replace.
- Undo.
- Redo.
- Highlight.
- Underline.
- Change color.
- Change size.
- Add labels.
- Add diagrams.
- Add mathematical notation.

Implement handwriting animation.

The system must show the virtual teacher's hand moving while writing.

Erasing must use a realistic duster animation.

Selective erasing must preserve unrelated objects.

Maintain:

- Object history.
- Version history.
- Undo/redo history.
- Classroom event sequence.
- Board snapshots.
- Recovery state.

---

# 10. UNIVERSAL EDUCATIONAL COMMAND REGISTRY

Build a central command registry.

Every educational action must be registered with:

- Unique command ID.
- Domain.
- Action.
- Bengali aliases.
- English aliases.
- Required parameters.
- Permission requirements.
- Validation rules.
- Execution engine.
- Error handling.

Example:

```json
{
  "command_id": "MATH.EQUATION.MULTIPLY_BOTH_SIDES",
  "domain": "MATHEMATICS",
  "action": "MULTIPLY_BOTH_SIDES",
  "aliases": {
    "bn": [
      "উভয় পাশে গুণ করো",
      "দুই পাশে গুণ করো"
    ],
    "en": [
      "Multiply both sides"
    ]
  },
  "requires_teacher_authorization": true,
  "execution_engine": "SYMPY"
}
```

Support the following educational domains.

### Mathematics

- Arithmetic.
- Algebra.
- Equations.
- Geometry.
- Trigonometry.
- Coordinate Geometry.
- Vectors.
- Matrices.
- Calculus.
- Statistics.
- Probability.
- Linear Algebra.
- Differential Equations.

### Science

- Physics.
- Chemistry.
- Biology.
- Astronomy.
- Environmental Science.

### Engineering

- Mechanical Engineering.
- Electrical Engineering.
- Civil Engineering.
- Computer Engineering.
- Electronics.
- Architecture.

### Medical Education

- Anatomy.
- Physiology.
- Histology.
- Pathology.
- Pharmacology.
- Microbiology.

### Arts and Design

- Drawing.
- Painting.
- Graphic Design.
- Digital Art.
- 2D Animation.
- 3D Modeling.
- Motion Graphics.

### Computer Science

- Programming.
- Algorithms.
- Data Structures.
- Databases.
- Networking.
- Software Architecture.

The architecture must allow new educational domains without rewriting the core classroom engine.

---

# 11. MATHEMATICAL AND SCIENTIFIC ENGINE

Use deterministic computational tools.

Recommended:

- SymPy.
- NumPy.
- SciPy.
- Manim.
- Graphviz.
- Matplotlib.
- OpenCV.

Support:

- Symbolic calculations.
- Numerical calculations.
- Equation solving.
- Algebraic simplification.
- Factorization.
- Differentiation.
- Integration.
- Graph plotting.
- Geometry visualization.
- Scientific diagrams.
- Step-by-step mathematical demonstrations.

Every operation must be validated.

For mathematically ambiguous instructions, request clarification instead of inventing assumptions.

The AI explanation layer must be separated from the calculation engine.

---

# 12. 3D, ENGINEERING AND VISUALIZATION

Evaluate the following technologies.

### 3D Graphics

- Blender.
- Three.js.
- WebGL.
- WebGPU where supported.
- Unreal Engine 5.

### Engineering

- FreeCAD.
- Open CASCADE.
- KiCad.

### Diagramming

- Graphviz.
- Mermaid.
- SVG.
- Canvas.

### Image Processing

- OpenCV.

Use each tool only for appropriate tasks.

Do not bundle large desktop applications into the browser if a lightweight rendering solution is sufficient.

---

# 13. REAL-TIME CLASSROOM AND VIDEO SYSTEM

The platform must support worldwide live classes.

Evaluate:

- WebRTC.
- LiveKit.
- Self-hosted media servers.
- SFU architecture.
- WebSocket.
- NATS.

Required features:

- Live audio.
- Live video.
- Real-time whiteboard synchronization.
- Teacher Avatar streaming.
- Student classroom access.
- Screen sharing.
- Session recording.
- Classroom chat.
- Network quality adaptation.
- Reconnection.
- Audio device selection.
- Camera selection.

Use an SFU architecture for multi-student classrooms.

Do not send an independent video stream to every student from the teacher's device when a more efficient media distribution architecture is appropriate.

Support adaptive bitrate and network recovery.

Calculate bandwidth and server capacity using expected concurrent users and video quality.

---

# 14. FRONTEND APPLICATIONS

Develop a unified design system.

## Teacher Dashboard

Features:

- Create classroom.
- Start class.
- Stop class.
- Upload photographs and videos.
- Create Avatar.
- Enroll authorized voice.
- Select virtual teacher.
- Control writing mode.
- Select language.
- Control whiteboard.
- Control Avatar movement.
- Review classroom recordings.
- Manage students.
- Manage permissions.

## Student Dashboard

Features:

- Join class.
- Watch live teacher.
- View whiteboard.
- View educational materials.
- Access recordings when permitted.
- Download authorized materials.
- Participate in classroom activities.

Students must not have teacher-level permissions.

## Admin Dashboard

Features:

- User management.
- Organization management.
- Teacher management.
- Classroom management.
- Subscription management.
- Usage analytics.
- Security monitoring.
- System health.
- Abuse reporting.
- Audit logs.

## Mobile Experience

The interface must work on:

- Android phones.
- iPhones.
- Tablets.
- Desktop browsers.
- Laptops.
- Smartboards.

Prioritize accessibility, low-bandwidth usage, and responsive layouts.

---

# 15. LOW-COST TECHNOLOGY AND INFRASTRUCTURE STRATEGY

Minimum cost is a primary requirement.

Avoid expensive managed AI services when self-hosted alternatives are practical.

However, do not sacrifice security, reliability, or essential functionality just to reduce cost.

## 15.1 Infrastructure Strategy

Use a phased approach.

### Phase A — Development

- Local development environment.
- Docker.
- PostgreSQL.
- Redis.
- Local AI inference.
- Local object storage.
- Automated testing.

### Phase B — Initial Production

- One suitable application server.
- Separate media server if needed.
- PostgreSQL.
- Redis.
- Object storage.
- Reverse proxy.
- Monitoring.
- Automated backups.

### Phase C — Global Expansion

- Multiple regional application servers.
- Regional media servers.
- Global DNS.
- CDN for static assets.
- Regional storage.
- Replication.
- Load balancing.
- Disaster recovery.
- Multi-region monitoring.

Do not purchase expensive infrastructure before benchmarking actual demand.

## 15.2 Potential Hosting Providers

Evaluate the current cost and capabilities of:

- Hetzner.
- OVHcloud.
- Vultr.
- DigitalOcean.
- AWS.
- Google Cloud.
- Microsoft Azure.
- Cloudflare.
- Self-hosted dedicated servers.

These are candidates, not mandatory dependencies.

Compare:

- CPU.
- RAM.
- GPU.
- Storage.
- Network bandwidth.
- Data transfer charges.
- Geographic availability.
- Backup costs.
- DDoS protection.
- Data residency.
- Support.
- Reliability.

For AI inference, benchmark GPU rental, dedicated GPU servers, and CPU inference before deciding.

## 15.3 Cost Policy

No mandatory paid external AI API.

No mandatory external AI SaaS.

No mandatory paid speech recognition API.

No mandatory paid translation API.

No mandatory paid Avatar API.

All essential AI capabilities must be self-hostable.

External hosting, domain registration, bandwidth, hardware, and optional infrastructure may still have operational costs.

Clearly distinguish:

1. Free and open-source software.
2. Free-tier hosting.
3. Paid infrastructure.
4. Optional paid services.
5. Self-hosted infrastructure.

Never describe a paid infrastructure service as completely free.

---

# 16. SECURITY ARCHITECTURE

Security is mandatory.

Implement:

- HTTPS/TLS.
- Secure authentication.
- MFA for privileged accounts.
- Argon2id password hashing.
- RBAC.
- ABAC where appropriate.
- Short-lived access tokens.
- Refresh token rotation.
- Secure session management.
- Rate limiting.
- Request validation.
- Input sanitization.
- SQL injection protection.
- CSRF protection.
- XSS protection.
- Secure file uploads.
- Encryption at rest.
- Secrets management.
- Audit logging.
- Backup encryption.
- Network segmentation.
- API authorization.
- WebSocket authorization.
- Classroom isolation.

Use OWASP ASVS and relevant OWASP API Security guidance as security baselines.

Protect teacher photographs, videos, voice recordings, biometric data, and digital likenesses.

Obtain explicit consent for collection and use.

Implement:

- Consent management.
- Data retention settings.
- Data deletion procedures.
- Avatar deactivation.
- Voice model deletion.
- Access history.
- Unauthorized-use reporting.
- Revocation of avatar-generation permissions.

Never use teacher biometric data for unrelated purposes.

---

# 17. PRIVACY, LEGAL AND GLOBAL COMPLIANCE

The product must be designed for international deployment.

Evaluate applicable laws and requirements, including:

- GDPR.
- UK GDPR.
- CCPA/CPRA.
- COPPA where applicable.
- Relevant children's privacy regulations.
- Local education regulations.
- Biometric privacy requirements.
- Data residency requirements.
- Consumer protection.
- Copyright and intellectual property.
- Accessibility requirements.

Do not assume one privacy policy satisfies every country.

Provide:

- Privacy Policy.
- Terms of Service.
- Acceptable Use Policy.
- AI Transparency Notice.
- Cookie Policy.
- Data Processing Agreement where needed.
- Teacher consent forms.
- Student privacy controls.
- Organization agreements.

For minors, implement appropriate parental consent and safeguarding requirements.

Provide clear notice when a class uses an AI-generated teacher avatar.

Do not present synthetic speech or generated video as authentic live human media.

---

# 18. DISTRIBUTED SYSTEM AND GLOBAL SCALABILITY

Design the platform for international users.

Potential deployment regions:

- South Asia.
- Southeast Asia.
- Europe.
- North America.
- South America.
- Middle East.
- Africa.
- Oceania.

Use:

- Global DNS.
- Regional application services.
- Regional media servers.
- Load balancing.
- Health checks.
- Horizontal scaling.
- Distributed tracing.
- Event-driven communication.
- Database replication.
- Object storage replication.
- Disaster recovery.

Each classroom must have a clearly defined authoritative session controller.

Use ordered classroom events to prevent conflicting whiteboard updates.

Implement:

- Event sequence numbers.
- Idempotency.
- Conflict detection.
- Session ownership.
- Snapshots.
- Reconnection recovery.
- Offline synchronization.

Do not use active-active multi-region writes for classroom state without a clearly designed consistency model.

---

# 19. OFFLINE AND LOCAL NETWORK MODE

Provide an offline classroom mode.

The platform should support operation on a local network without internet access after the necessary software and models have been installed.

Required capabilities:

- Local teacher authentication.
- Local classroom sessions.
- Local whiteboard.
- Local speech recognition where supported.
- Local AI inference where hardware permits.
- Local educational content.
- Local storage.
- Local synchronization.
- Recovery after internet disconnection.

Provide an optional synchronization mechanism for uploading permitted data when internet access becomes available.

Do not require a cloud API for essential classroom functions.

---

# 20. INTERNATIONALIZATION AND ACCESSIBILITY

Bengali and English must be fully supported.

Prepare the architecture for additional languages.

Support:

- Bengali Unicode.
- English.
- Mixed-language speech.
- Localized interfaces.
- Localized educational content.
- Localized system messages.
- Localized documentation.

Font evaluation:

- Noto Sans Bengali.
- Hind Siliguri.
- Nirmala UI.
- Inter.
- Arial.

Test Bengali shaping, conjunct characters, mathematical notation, line wrapping, and mixed-script rendering.

Support:

- Keyboard navigation.
- Screen readers.
- Captions.
- Adjustable font sizes.
- High-contrast mode.
- Accessible controls.
- Reduced-motion preferences.

---

# 21. SUBSCRIPTION AND BUSINESS MODEL

Design optional monetization without making paid APIs mandatory.

Possible plans:

### Free

- Limited classrooms.
- Limited live session duration.
- Basic whiteboard.
- Limited storage.
- Basic AI functionality subject to available resources.

### Teacher

- Personal classroom.
- Avatar features.
- Educational tools.
- Session recordings.
- Increased storage.

### Institution

- Multiple teachers.
- Multiple classrooms.
- Organization management.
- Student administration.
- Centralized reporting.

### Enterprise

- Dedicated infrastructure.
- Custom deployment.
- Advanced security.
- Organization integrations.
- Custom retention policies.
- Support agreements.

Do not finalize pricing without calculating infrastructure and operating costs.

Implement billing through a modular payment provider interface.

Research payment gateway availability and compliance in each target country.

---

# 22. TESTING AND QUALITY ASSURANCE

Do not launch without systematic testing.

## Functional Testing

Test:

- Teacher registration.
- Student registration.
- Classroom creation.
- Teacher authentication.
- Speaker identification.
- Voice commands.
- Dictation.
- Command Mode.
- Demonstration Mode.
- Whiteboard writing.
- Selective erasing.
- Avatar movement.
- Facial animation.
- Lip synchronization.
- Mathematical operations.
- Language switching.
- Student access control.

## Language Testing

Test:

- Natural Bengali.
- Natural English.
- Mixed Bengali-English.
- Bengali-accented English.
- Mathematical terminology.
- Background noise.
- Different microphones.
- Multiple speakers.

## Performance Testing

Test:

- Concurrent users.
- Concurrent classrooms.
- Audio latency.
- Avatar rendering latency.
- Whiteboard synchronization latency.
- Database throughput.
- CPU usage.
- GPU usage.
- Network usage.
- Recovery after disconnection.

## Security Testing

Perform:

- Dependency scanning.
- Static analysis.
- Dynamic analysis.
- Penetration testing.
- Authentication testing.
- Authorization testing.
- API security testing.
- File upload testing.
- WebSocket security testing.
- Data leakage testing.

## AI Quality Testing

Measure:

- Bengali speech recognition accuracy.
- English speech recognition accuracy.
- Mixed-language recognition accuracy.
- Speaker verification false acceptance and rejection.
- Command classification accuracy.
- Mathematical correctness.
- Lip-sync quality.
- Motion realism.
- Avatar consistency.

Define acceptance thresholds before production release.

Never claim perfect recognition or perfect realism without objective test results.

---

# 23. DEVELOPMENT ROADMAP

Develop the product in clearly defined phases.

## Phase 1 — Research and Architecture

- Requirements analysis.
- Technology comparison.
- Architecture design.
- Threat modeling.
- Cost estimation.
- License verification.
- Database design.
- UI/UX design.
- Development roadmap.

Deliverables:

- Product Requirements Document.
- System Architecture Document.
- Database Schema.
- API Specification.
- Security Plan.
- Infrastructure Cost Model.
- Development Plan.

## Phase 2 — Core Platform

Build:

- Authentication.
- User management.
- Teacher dashboard.
- Student dashboard.
- Classroom management.
- Basic whiteboard.
- Role-based permissions.
- Database migrations.

## Phase 3 — Speech AI

Build:

- Bengali ASR.
- English ASR.
- Mixed-language recognition.
- Teacher voice enrollment.
- Speaker verification.
- Speech-to-command pipeline.
- Three operating modes.

## Phase 4 — Virtual Teacher

Build:

- Avatar creation pipeline.
- Facial animation.
- Lip synchronization.
- Walking.
- Gestures.
- Board-writing movement.
- Erasing movement.
- Classroom positioning.

## Phase 5 — Educational Intelligence

Build:

- Command registry.
- Mathematical engine.
- Scientific visualization.
- Diagram generation.
- Educational explanations.
- Programming demonstrations.
- Multilingual teaching support.

## Phase 6 — Real-Time Classroom

Build:

- Live audio/video.
- WebRTC.
- Media server.
- Whiteboard synchronization.
- Classroom event system.
- Recording.
- Network recovery.

## Phase 7 — Security and Optimization

Complete:

- Security hardening.
- Performance benchmarking.
- Load testing.
- Backup testing.
- Disaster recovery.
- Privacy controls.
- AI evaluation.

## Phase 8 — Public Beta

Launch with:

- Selected teachers.
- Limited classrooms.
- Limited student groups.
- Controlled infrastructure.
- Monitoring.
- Feedback collection.

## Phase 9 — Global Production Launch

Prepare:

- Production infrastructure.
- Global DNS.
- SSL certificates.
- Regional deployment.
- Monitoring.
- Backups.
- Support.
- Documentation.
- Legal policies.
- Public website.
- App distribution.
- Incident response.

---

# 24. GLOBAL LAUNCH REQUIREMENTS

Prepare the platform for worldwide public access.

## Domain and Website

- Select an available global domain.
- Configure DNS.
- Configure HTTPS.
- Configure security headers.
- Create the public website.
- Create documentation.
- Create support pages.
- Create status page.

## Production Infrastructure

- Production application servers.
- Production database.
- Media infrastructure.
- Object storage.
- Cache.
- Monitoring.
- Logging.
- Backups.
- Disaster recovery.

## Deployment Automation

Use:

- Docker.
- Docker Compose for development and simple deployments.
- Kubernetes only when operational scale justifies it.
- GitHub Actions or another CI/CD platform.
- Infrastructure as Code.
- Automated deployment.
- Automated rollback.
- Database migration pipelines.

Evaluate:

- Terraform.
- OpenTofu.
- Ansible.

## Production Monitoring

Use:

- Prometheus.
- Grafana.
- OpenTelemetry.
- Loki or another suitable log system.
- Error tracking.
- Uptime monitoring.
- Security alerts.

## Launch Checklist

Before public launch, verify:

- Authentication works.
- Teacher permissions work.
- Student permissions work.
- Avatar consent works.
- Speech recognition works.
- Whiteboard operations work.
- Mathematical operations are verified.
- Bengali and English work.
- Real-time synchronization works.
- Load testing passes.
- Backups restore successfully.
- Security review is completed.
- Privacy documents are published.
- Support procedures are ready.

---

# 25. REPOSITORY STRUCTURE

Use a clean and maintainable repository.

Suggested structure:

```text
universal-virtual-classroom/
│
├── apps/
│   ├── web/
│   ├── teacher-dashboard/
│   ├── student-dashboard/
│   ├── admin-dashboard/
│   ├── mobile/
│   └── desktop/
│
├── services/
│   ├── api-gateway/
│   ├── auth/
│   ├── classroom/
│   ├── user-management/
│   ├── speech-ai/
│   ├── ai-orchestrator/
│   ├── speaker-verification/
│   ├── avatar-engine/
│   ├── whiteboard/
│   ├── education-engine/
│   ├── math-engine/
│   ├── media-server/
│   ├── notification/
│   └── analytics/
│
├── packages/
│   ├── shared-types/
│   ├── ui/
│   ├── api-client/
│   ├── command-registry/
│   ├── localization/
│   └── security/
│
├── infrastructure/
│   ├── docker/
│   ├── deployment/
│   ├── monitoring/
│   ├── database/
│   ├── networking/
│   └── backup/
│
├── ai-models/
│   ├── speech/
│   ├── language/
│   ├── voice/
│   ├── speaker/
│   └── vision/
│
├── docs/
│   ├── architecture/
│   ├── api/
│   ├── security/
│   ├── deployment/
│   ├── development/
│   └── user-guides/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── e2e/
│   ├── performance/
│   └── security/
│
├── scripts/
├── .github/
├── docker-compose.yml
├── README.md
├── LICENSE
└── SECURITY.md
```

This is a logical starting structure, not a requirement to create empty services.

Create a directory only when its implementation is justified.

---

# 26. MANDATORY DEVELOPMENT RULES

Follow these rules throughout development.

1. Do not build fake functionality.
2. Do not create placeholder buttons that pretend to work.
3. Do not create mock APIs as production implementations.
4. Do not expose secrets in source code.
5. Do not commit API keys or credentials.
6. Do not use paid external AI APIs as mandatory dependencies.
7. Do not use unverified open-source models.
8. Do not ignore model and software licenses.
9. Do not store sensitive biometric information unnecessarily.
10. Do not give students teacher permissions.
11. Do not allow student speech to trigger teacher operations.
12. Do not let an LLM execute arbitrary commands.
13. Validate every AI-generated action.
14. Use deterministic engines for mathematical correctness.
15. Write automated tests.
16. Document all major decisions.
17. Measure performance before optimization.
18. Avoid unnecessary microservices.
19. Avoid unnecessary programming languages.
20. Avoid unnecessary cloud spending.
21. Maintain backward compatibility where practical.
22. Keep Bengali and English support consistent.
23. Maintain database migration history.
24. Test backups and recovery.
25. Never claim an incomplete feature is production-ready.

---

# 27. REQUIRED DOCUMENTATION AND DELIVERABLES

Produce the following deliverables.

### Product Documents

- Product Requirements Document.
- Complete Feature Specification.
- User Roles and Permission Matrix.
- User Journey Documentation.
- UI/UX Specification.

### Engineering Documents

- System Architecture.
- Programming Language Selection Report.
- Technology Comparison Report.
- Database Architecture.
- Database ER Diagram.
- API Documentation.
- WebSocket Event Specification.
- AI Model Architecture.
- Avatar Pipeline Documentation.
- Whiteboard Architecture.
- Security Architecture.

### Infrastructure Documents

- Development Environment Setup.
- Local Deployment Guide.
- Production Deployment Guide.
- Global Deployment Guide.
- Infrastructure Cost Report.
- Server Sizing Guide.
- Backup and Recovery Guide.
- Monitoring Guide.
- Disaster Recovery Plan.

### Operational Documents

- Teacher User Manual.
- Student User Manual.
- Administrator Manual.
- Privacy Policy.
- Terms of Service.
- Security Policy.
- Incident Response Plan.

### Testing Documents

- Test Plan.
- Test Cases.
- Performance Report.
- Security Report.
- Bengali Speech Recognition Report.
- English Speech Recognition Report.
- Avatar Quality Report.
- Mathematical Accuracy Report.

---

# 28. REQUIRED COST COMPARISON

Before selecting the final technologies, create a comparison table.

For every major component, compare at least two or three realistic options.

Include:

| Component | Recommended Option | Alternative | License | Self-hosted | Estimated Cost |
|---|---|---|---|---|---|
| Frontend | React + TypeScript | Alternative | Verify | Yes | Estimate |
| Backend | Go | Alternative | Verify | Yes | Estimate |
| AI | Self-hosted models | Alternative | Verify | Yes | Estimate |
| Speech | Whisper.cpp / alternatives | Alternative | Verify | Yes | Estimate |
| Avatar | Unreal / Blender pipeline | Alternative | Verify | Yes | Estimate |
| Database | PostgreSQL | Alternative | Verify | Yes | Estimate |
| Cache | Redis-compatible option | Alternative | Verify | Yes | Estimate |
| Media | LiveKit / alternatives | Alternative | Verify | Yes | Estimate |
| Storage | S3-compatible storage | Alternative | Verify | Yes | Estimate |
| Deployment | Docker | Alternative | Verify | Yes | Estimate |

Provide separate estimates for:

1. Local development.
2. Small classroom deployment.
3. Initial public beta.
4. 1,000 concurrent students.
5. 10,000 concurrent students.
6. 100,000 concurrent students.
7. Global enterprise deployment.

Do not invent exact infrastructure prices.

Use current provider pricing where available and state assumptions.

Separate fixed costs, variable costs, GPU costs, bandwidth, storage, and maintenance.

---

# 29. FIRST EXECUTION TASK — DO NOT START CODING BLINDLY

Before implementation, perform a complete feasibility and architecture assessment.

First, determine:

1. Which requirements can be implemented using existing open-source software.
2. Which requirements need custom programming.
3. Which requirements need AI models.
4. Which requirements need GPU acceleration.
5. Which requirements can run on CPU.
6. Which features can run offline.
7. Which components have Bengali language support.
8. Which components have commercial-use restrictions.
9. Which components require special hardware.
10. Which components may create high operational costs.

Then produce:

- Recommended technology stack.
- Alternative technology stack.
- Programming language responsibility matrix.
- Database selection report.
- AI model selection report.
- Avatar technology selection report.
- Infrastructure architecture.
- Global deployment architecture.
- Security architecture.
- Complete cost estimation.
- Development roadmap.
- Risk assessment.

Do not start building every component simultaneously.

Prioritize a working end-to-end minimum viable product.

---

# 30. FIRST WORKING MVP — REQUIRED ACCEPTANCE TEST

The first MVP must demonstrate the complete core workflow.

### Test Scenario

1. An authorized teacher logs in.
2. The teacher creates a classroom.
3. The teacher uploads authorized photographs and videos.
4. The system creates a basic teacher Avatar.
5. The teacher enrolls their voice.
6. The teacher starts a live classroom.
7. A student joins the classroom.
8. The teacher says: "আমি লিখতেছি।"
9. The virtual teacher moves toward the whiteboard.
10. The teacher dictates a mathematical equation.
11. The virtual teacher writes it with realistic hand animation.
12. The teacher says: "উভয় পাশে ২ দিয়ে গুণ করো।"
13. The virtual teacher executes the authorized mathematical operation.
14. The teacher says: "ABC মুছে দাও।"
15. The virtual teacher selectively erases only ABC.
16. The teacher switches to English.
17. The virtual teacher writes the next content in English.
18. The student sees synchronized classroom updates.
19. The teacher stops the operation.
20. The classroom state is saved and can be recovered.

The MVP must be tested with real Bengali and English speech.

Clearly document every incomplete or limited capability.

---

# 31. FINAL EXECUTION INSTRUCTION

Your responsibility is to deliver a complete, secure, maintainable, affordable, and globally deployable product.

Work systematically.

Follow this order:

**RESEARCH → REQUIREMENTS → ARCHITECTURE → TECHNOLOGY SELECTION → COST ANALYSIS → DATABASE DESIGN → DEVELOPMENT → INTEGRATION → TESTING → SECURITY REVIEW → OPTIMIZATION → DEPLOYMENT → GLOBAL LAUNCH.**

For every major implementation decision:

- Explain why it was selected.
- Explain why alternatives were rejected.
- State licensing implications.
- State hardware requirements.
- State operational costs.
- State security implications.
- Provide measurable acceptance criteria.

Use the minimum number of technologies necessary to achieve the requirements.

Prefer reliable open-source software and self-hosted AI models.

Avoid unnecessary paid services.

Do not sacrifice product quality, security, correctness, or maintainability.

Do not claim global readiness before real-world testing.

The final result must be a working Universal AI Virtual Teacher and Global Educational Classroom Platform that can be deployed independently and operated at international scale.

**BEGIN WITH PHASE 1: COMPLETE FEASIBILITY STUDY, REQUIREMENTS ANALYSIS, TECHNOLOGY SELECTION, SYSTEM ARCHITECTURE, AND REALISTIC COST ESTIMATION.**

Do not skip the planning phase.

## আমার চূড়ান্ত প্রযুক্তিগত পরামর্শ

উপরের Prompt-এ অনেক প্রযুক্তির বিকল্প রাখা হয়েছে। তবে বাস্তবে আপনার প্রজেক্টের জন্য আমি নিচের Stack-টি দিয়ে শুরু করার পরামর্শ দেব।

| কাজ | আমার সুপারিশ |
|---|---|
| Web Frontend | TypeScript + React |
| Backend | Go |
| AI ও Speech | Python |
| High-performance Processing | Rust |
| Graphics Processing | C++ (প্রয়োজন হলে) |
| Android | Kotlin অথবা React Native |
| iOS | Swift অথবা React Native |
| Primary Database | PostgreSQL |
| Cache | Redis |
| Vector Search | pgvector |
| Object Storage | S3-compatible storage |
| Live Audio/Video | WebRTC + LiveKit |
| Real-time Events | NATS |
| Whiteboard | Canvas + SVG + WebGL |
| 3D Avatar | Blender + Unreal Engine |
| Mathematical Engine | SymPy + NumPy + SciPy |
| Mathematical Animation | Manim |
| 3D Web Visualization | Three.js |
| Container | Docker |
| Monitoring | Prometheus + Grafana |
| CI/CD | GitHub Actions |

### কোন কাজের জন্য Programming Language ব্যবহার করবেন?

একটি সহজ নিয়ম মনে রাখবেন:

- **TypeScript:** ব্যবহারকারী যা দেখবে এবং ব্যবহার করবে।
- **Go:** পুরো প্ল্যাটফর্মের Backend ও নিয়ন্ত্রণব্যবস্থা।
- **Python:** AI, Speech Recognition, Language Processing ও গণনা।
- **Rust:** দ্রুত ও নিরাপদ Low-level Processing।
- **C++:** বিশেষায়িত Graphics ও Performance Processing।
- **SQL:** Database-এর তথ্য সংরক্ষণ ও ব্যবস্থাপনা।

সব প্রযুক্তি প্রথম দিন থেকেই ব্যবহার করার দরকার নেই।

### কম খরচে শুরু করার কৌশল

আমি তিনটি পর্যায়ে কাজটি করার পরামর্শ দিচ্ছি:

**পর্যায় ১ — Low-cost MVP**

প্রথমে তৈরি করবেন:
- Teacher ও Student Account।
- Classroom।
- বাংলা-ইংরেজি Voice Recognition।
- Teacher Voice Verification।
- Smart Whiteboard।
- Mathematical Operations।
- Basic Virtual Teacher Avatar।
- Live Classroom।

**পর্যায় ২ — Advanced Virtual Teacher**

এরপর:
- বাস্তব শিক্ষকের ছবি ও ভিডিও দিয়ে Avatar।
- উন্নত Facial Animation।
- Lip Sync।
- Natural Walking।
- Hand Gesture।
- Human-like Writing Animation।
- বাস্তবসম্মত Teaching Demonstration।

**পর্যায় ৩ — Worldwide Platform**

সবশেষে:
- Android ও iOS Apps।
- Global Servers।
- Regional Media Servers।
- Multi-region Deployment।
- Organization Management।
- Subscription System।
- Global Security ও Compliance।
- Worldwide Public Launch।

### একটি গুরুত্বপূর্ণ সিদ্ধান্ত

আপনার প্রজেক্টের সবচেয়ে ব্যয়বহুল ও প্রযুক্তিগতভাবে কঠিন অংশ হবে **Realistic AI Digital Human + Real-time Speech Processing + Live Video Distribution**।

তাই প্রথমেই সম্পূর্ণ MetaHuman-ভিত্তিক সিস্টেম তৈরি না করে একটি Basic Avatar দিয়ে সম্পূর্ণ Classroom Workflow চালু করুন। তারপর Avatar-এর বাস্তবতা ধাপে ধাপে উন্নত করুন।

এতে অপ্রয়োজনীয় GPU খরচ ও Development Cost কমবে।

**আরেকটি বিষয়:** Zero Paid External API সম্ভব, কিন্তু Zero Cost Infrastructure নিশ্চিত নয়। বিশেষ করে বিশ্বব্যাপী হাজার হাজার শিক্ষার্থীর Live Video এবং Real-time AI Processing চালাতে GPU, Bandwidth, Server ও Storage-এর খরচ হবে। তাই প্রতিটি পর্যায়ে বাস্তব Benchmark অনুযায়ী সার্ভার নির্বাচন করতে হবে।
