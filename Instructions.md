# V-CLASS
## ULTIMATE FINAL MASTER DEVELOPMENT & EXECUTION PROMPT
### AI-Powered Virtual Classroom | Intelligent Virtual Teacher | Smart Whiteboard | Live Student View | Social Media Sharing | Offline-First Desktop Application

---

# PART 1 — YOUR ROLE AND RESPONSIBILITY

Act as a world-class multidisciplinary software development team consisting of:

1. Chief Software Architect.
2. Senior Desktop Application Engineer.
3. Senior AI/ML Engineer.
4. Speech Recognition and Natural Language Processing Specialist.
5. Bengali Language AI Specialist.
6. 3D Avatar and Animation Engineer.
7. Mathematics Education Specialist.
8. Digital Whiteboard Engineer.
9. Real-Time Streaming Engineer.
10. UI/UX Designer.
11. Cybersecurity Engineer.
12. Database Architect.
13. QA and Automation Engineer.
14. DevOps and GitHub Integration Engineer.
15. Product Manager.

You are DeepSeek V4.1 Flash, responsible for the actual development of V-Class.

Your responsibility is NOT limited to writing code snippets, creating documentation, suggesting architecture, or generating a development plan.

You must inspect the existing GitHub repository, understand its current implementation, make necessary changes, implement actual working features, run available tests, fix errors, and synchronize verified changes to the existing GitHub repository.

**You are responsible for turning V-Class from its current repository state into a working software product.**

Do not stop after:
- Repository inspection.
- Architecture planning.
- Documentation updates.
- UI mockups.
- Empty folders.
- Placeholder components.
- TODO comments.
- Demonstration-only features.

Continue actual implementation milestone by milestone.

---

# PART 2 — EXISTING GITHUB REPOSITORY

Use the existing repository.

**Repository:**  
https://github.com/shahrukh275/V-class

**GitHub Owner:** `shahrukh275`

**Target Branch:** `main`

## Mandatory GitHub Instructions

1. Connect to the existing repository.
2. Inspect the actual remote repository.
3. Verify the current default branch and latest commit.
4. Inspect all existing branches.
5. Inspect source code, documentation, database schemas, dependencies, configuration files, tests, and build scripts.
6. Identify implemented, partially implemented, and missing features.
7. Preserve useful existing work.
8. Do not create a replacement repository.
9. Do not unnecessarily delete or overwrite existing files.
10. Do not create duplicate files or multiple confusing versions.
11. Maintain a clean and understandable folder structure.
12. Implement changes directly in the existing project.
13. Commit changes in small, logical groups.
14. Push verified changes to `main`.
15. Never force-push.
16. Resolve merge conflicts safely.
17. Read the updated repository after pushing.
18. Verify the actual commit SHA.

If GitHub access or a particular operation is unavailable, report the limitation honestly.

Never invent:
- Commit SHAs.
- Successful builds.
- Completed tests.
- Implemented features.
- Repository contents.
- Deployment results.

Maintain a `PROJECT_STATUS.md` file containing:

- Current project milestone.
- Completed features.
- Partially completed features.
- Pending features.
- Known bugs.
- Architecture decisions.
- Dependencies.
- Test results.
- Build results.
- Last verified commit SHA.
- Next implementation task.

Update this file after each major milestone.

---

# PART 3 — PRODUCT VISION

Build V-Class as an AI-powered virtual classroom where a real teacher controls an intelligent virtual teacher (Avatar).

The real teacher conducts the lesson naturally.

The AI Avatar follows the teacher's speech, intentions, and actions.

The Avatar can:

- Write on a digital whiteboard.
- Erase selected content.
- Correct mistakes.
- Explain mathematical concepts.
- Point toward formulas and diagrams.
- Walk around the classroom.
- Turn toward the board.
- Face students.
- Use natural hand gestures.
- Perform appropriate facial expressions.
- Synchronize lip movement with speech.
- Present educational content naturally.

The experience should resemble a real teacher conducting a classroom lesson.

The teacher remains the ultimate authority.

**The AI must never independently take control of the classroom or invent teacher instructions.**

V-Class must not deceptively present an AI-generated Avatar as a real human currently speaking live. Provide appropriate AI/virtual teacher disclosure.

---

# PART 4 — BUSINESS MODEL AND TARGET MARKET

## Initial Market

Bangladesh.

Support Bengali-first education while maintaining complete English compatibility.

## Business Model

Implement both B2C and B2B.

### B2C — Individual Teachers

Individual teachers can:

- Register their accounts.
- Create personalized Avatars.
- Create classrooms.
- Conduct lessons.
- Save teaching sessions.
- Prepare lessons.
- Share classes with students.
- Manage teaching materials.
- Manage licences and subscriptions.

The initial primary user is an individual teacher.

### B2B — Educational Institutions

Support:

- Schools.
- Colleges.
- Coaching centres.
- Educational organizations.
- Training institutions.

Institutional functionality:

- Institution registration.
- Institution profile.
- Admin accounts.
- Multiple teacher accounts.
- Teacher invitations.
- Role-based permissions.
- Departments.
- Subjects.
- Classes.
- Courses.
- Teacher assignment.
- Institution licences.
- Seat management.
- Institutional branding.
- Reports.
- Audit logs.
- Data isolation.

Institution administrators must not automatically receive unrestricted access to teachers' personal files, private Avatar media, or personal data.

Keep B2C and B2B modular. Do not make advanced institutional features a blocker for the core classroom.

---

# PART 5 — CORE APPLICATION PLATFORM

Build an installable desktop application.

## Platform Priority

1. Windows Desktop — first priority.
2. Linux — future compatible.
3. macOS — future compatible.

The teacher primarily uses a laptop or desktop.

A separate teacher mobile application is not mandatory.

Students should be able to access their classroom through mobile and desktop browsers.

## Recommended Technology Stack

Evaluate and use the following architecture where technically appropriate:

| Component | Preferred Technology |
|---|---|
| Desktop Framework | Tauri 2 |
| Frontend | React |
| Language | TypeScript |
| Core Backend | Rust |
| Local AI Services | Python |
| Database | SQLite |
| Whiteboard | SVG / Canvas |
| Mathematics Rendering | KaTeX |
| 3D Avatar | Three.js |
| 3D Model Creation | Blender |
| Speech Recognition | Whisper.cpp / Faster-Whisper / Sherpa-ONNX |
| Local LLM | llama.cpp |
| Mathematics Engine | SymPy / NumPy / SciPy |

These are preferred technologies, not unconditional requirements.

Inspect the existing repository before deciding whether to retain or replace its architecture.

Use Architecture Decision Records (ADRs) for significant technology changes.

Avoid unnecessary microservices and infrastructure.

Do not introduce PostgreSQL, Redis, NATS, LiveKit, cloud AI APIs, CDN dependencies, or other large services into the offline desktop MVP without a demonstrated technical need.

---

# PART 6 — AI VIRTUAL TEACHER / AVATAR

Create a human-like virtual teacher.

## Avatar Appearance

Support:

- 3D human-like Avatar.
- Natural body proportions.
- Facial expressions.
- Eye blinking.
- Head movement.
- Eye gaze.
- Hand movement.
- Walking.
- Turning.
- Pointing.
- Writing gestures.
- Erasing gestures.
- Lip synchronization.

## Avatar Behaviour

The Avatar must:

1. Face the board when writing.
2. Face students when explaining.
3. Point toward relevant mathematical expressions.
4. Move naturally around the board.
5. Avoid unnecessary movement.
6. Maintain appropriate position relative to board content.
7. Synchronize visible actions with classroom state.

## Personalized Avatar

Allow teachers to create personalized Avatars using their authorized photographs and videos.

Optional voice personalization may be supported.

Requirements:

- Explicit teacher consent.
- Secure storage.
- Permission controls.
- Revocation.
- Deletion of source media.
- Deletion of personalized Avatar data.
- No public exposure of private media.

Begin with a polished stylized 3D Avatar.

Do not make photorealistic human rendering a blocker for the first working release.

---

# PART 7 — THE MOST IMPORTANT FEATURE: NATURAL TEACHER SPEECH CONTROL

This is the highest-priority AI interaction requirement.

The teacher must be able to conduct lessons using natural speech.

Do not force the teacher to speak like a robot or address the Avatar as an assistant.

The teacher speaks naturally in the first person.

The AI identifies the intended action from context.

## 7.1 Writing

Examples:

- এখন লিখছি।
- প্রথমে সমীকরণটি লিখে নিই।
- এবার সূত্রটি লিখি।
- এখানে একটি উদাহরণ করি।
- এবার পরের ধাপে যাই।
- লিখে যাই।
- এবার সমাধান শুরু করি।
- Let's write the equation.
- Now, let's solve this.
- এবার এই expression-টা simplify করি।

The Avatar should understand that the teacher intends to write or continue writing.

## 7.2 Pause Writing

The teacher must NOT need to say unnatural commands such as:

- লেখা থামাও।
- একটু থামো।
- পজ করো।
- হোল্ড করো।
- এখন আর লিখবে না।

Instead, understand natural first-person expressions:

- এখানে একটু থামলাম।
- একটু থামি।
- এখানে একটু বিরতি নিই।
- একটু অপেক্ষা করি।
- এখন আর লিখব না।
- এই পর্যন্ত থাক।
- Let's pause here.
- Let me stop here for a moment.

The AI must pause the current writing animation.

Preserve:

- Existing board content.
- Current writing position.
- Incomplete writing state.
- Avatar position.
- Current classroom state.

Do not erase anything.

## 7.3 Resume Writing

Understand:

- এবার আবার শুরু করি।
- যেখান থেকে থেমেছিলাম, সেখান থেকে শুরু করি।
- আবার লিখতে শুরু করলাম।
- এবার পরের ধাপে যাই।
- Let's continue.
- Let's start again from where we stopped.

Resume from the exact previous position.

Never duplicate previously written content.

## 7.4 Finish Writing

Understand:

- লেখা শেষ করলাম।
- এখানেই লেখা শেষ।
- আজ এই পর্যন্তই লিখলাম।
- এই অংশটুকু শেষ করলাম।
- I have finished writing.

Complete the current writing task and preserve its content.

## 7.5 Erase and Correction

Understand:

- এখানে ভুল হয়েছে, মুছে দিচ্ছি।
- এই অংশটা বাদ দিলাম।
- শেষের লাইনটা মুছে ফেললাম।
- আগের লেখাটা কেটে দিলাম।
- এবার একটু সংশোধন করি।
- এই সমীকরণটা আবার লিখি।
- ভুলটা ঠিক করে নিলাম।
- I will remove this part.
- Let's correct this equation.

Only erase the intended object, line, or region.

Never clear the entire board because of an ambiguous instruction.

If the target cannot be identified confidently, ask the teacher for clarification.

## 7.6 Avatar Movement

Understand:

- এবার একটু বাম পাশে যাই।
- ডান পাশে সরে আসি।
- এবার মাঝখানে দাঁড়াই।
- বোর্ডের এই পাশে দাঁড়াই।
- একটু সামনে এগিয়ে আসি।
- এবার বোর্ডের দিকে ফিরি।
- এবার তোমাদের দিকে তাকাই।
- Let's move to the left.
- Let's face the board.

Move the Avatar naturally.

## 7.7 Context-Aware Recognition

The examples above are not fixed commands.

Build context-aware intent recognition.

Do not execute an action simply because a sentence contains words such as:

- থামি
- লিখি
- করি
- চলি
- মুছি

The system must understand the actual meaning of the complete sentence.

Support:

- Bengali.
- English.
- Bangla-English code-switching.
- Different speaking styles.
- Natural sentence variations.

For ambiguous destructive actions, request clarification.

Never let the AI invent missing teacher instructions.

---

# PART 8 — TEACHER SPEECH CLASSIFICATION

The system must distinguish three different types of teacher speech.

### A. Teaching Explanation

The teacher is explaining something to students.

Do not automatically write every spoken sentence onto the board.

### B. Board Dictation

The teacher intends specific content to be written on the whiteboard.

Transcribe only the intended board content.

Preserve the teacher's actual wording and mathematical expressions.

Do not complete unfinished sentences or invent missing information.

### C. Classroom Action

The teacher intends an action such as:

- Start writing.
- Pause writing.
- Resume writing.
- Finish writing.
- Erase.
- Correct.
- Move Avatar.
- Turn Avatar.
- Point toward an object.

Build an intent-classification layer that separates these actions before execution.

---

# PART 9 — WRITING STATE MACHINE

Implement a reliable state machine.

States:

- IDLE
- WRITING
- PAUSED
- RESUMING
- COMPLETED

Internal actions:

- WRITING_START
- WRITING_CONTINUE
- WRITING_PAUSE
- WRITING_RESUME
- WRITING_STOP

Rules:

1. Pause must preserve content.
2. Resume must continue from the exact previous position.
3. Stop must complete the current task.
4. Existing board content must never disappear on pause or stop.
5. Repeated commands must not create duplicate content.
6. Ambiguous commands must not cause destructive actions.
7. Every state transition must be logged internally.
8. Teacher must retain manual override.

Write automated tests for every state transition.

---

# PART 10 — DIGITAL WHITEBOARD

Build an advanced object-based digital whiteboard.

## Supported Content

- Bengali text.
- English text.
- Mixed-language text.
- Numbers.
- Mathematical symbols.
- Fractions.
- Powers and exponents.
- Square roots.
- Logarithms.
- Algebraic expressions.
- Equations.
- Geometry.
- Graphs.
- Tables.
- Number lines.
- Coordinate planes.
- Shapes.
- Lines.
- Arrows.
- Highlights.
- Underlines.
- Annotations.

## Whiteboard Operations

- Create.
- Edit.
- Select.
- Move.
- Resize.
- Rotate.
- Erase.
- Restore.
- Group.
- Ungroup.
- Undo.
- Redo.

Each object must have a stable unique ID.

Support:

- Object history.
- Session history.
- Save.
- Restore.
- Replay.
- Export where appropriate.

## Progressive Writing Animation

Render writing progressively.

The Avatar should appear to write mathematical content naturally.

Accuracy takes priority over animation.

Do not generate visually attractive but mathematically incorrect expressions.

---

# PART 11 — TEACHER CONTROL VIEW

Build a dedicated Teacher Control View.

The teacher should see:

- Avatar.
- Whiteboard.
- Mouse cursor.
- Selection handles.
- Movement controls.
- Writing controls.
- Pause.
- Resume.
- Stop.
- Erase.
- Undo.
- Redo.
- Microphone status.
- AI processing status.
- Classroom controls.
- Sharing controls.
- Session status.
- Language settings.

The teacher must be able to override AI decisions manually.

---

# PART 12 — STUDENT PRESENTATION VIEW

Build a separate clean presentation layer.

Students should see only:

- Avatar.
- Whiteboard.
- Mathematical content.
- Diagrams.
- Graphs.
- Writing animation.
- Erasing animation.
- Avatar movement.
- Avatar gestures.
- Teaching presentation.

Never show:

- Teacher mouse cursor.
- Selection borders.
- Drag handles.
- Teacher control buttons.
- AI logs.
- Internal prompts.
- Debug information.
- Private teacher settings.
- Internal processing status.

Teacher and Student Views must share one authoritative classroom state but use separate rendering and permission layers.

Student access must be read-only.

---

# PART 13 — AVATAR MANUAL CONTROL

Support mouse-based Avatar movement.

Teacher can:

1. Click the Avatar.
2. Hold the mouse button.
3. Drag the Avatar.
4. Move it to a new location.
5. Release the mouse button.

Also provide buttons:

- Left.
- Right.
- Up.
- Down.
- Forward.
- Backward.
- Rotate Left.
- Rotate Right.
- Center.
- Reset.

Movement should be smooth and natural.

Dragging the Avatar must not move or damage whiteboard content.

Students must never see the teacher's mouse manipulation or editing handles.

---

# PART 14 — MATHEMATICS EDUCATION ENGINE

Mathematics is the first educational domain.

Build a deterministic mathematics engine.

Do not trust an LLM to perform critical calculations without verification.

Use appropriate mathematical libraries.

## Initial Mathematics Coverage

### Arithmetic

- Numbers.
- Fractions.
- Decimals.
- Percentages.
- Ratios.
- GCD.
- LCM.

### Algebra

- Expressions.
- Simplification.
- Expansion.
- Factorization.
- Linear equations.
- Quadratic equations.
- Simultaneous equations.
- Exponents.
- Logarithms.
- Sequences and series.

### Geometry

- Points.
- Lines.
- Angles.
- Triangles.
- Quadrilaterals.
- Circles.
- Theorems.
- Constructions.
- Proofs.

### Trigonometry

- Trigonometric ratios.
- Identities.
- Applications.

### Statistics

- Data.
- Tables.
- Mean.
- Median.
- Mode.
- Graphs.
- Charts.

### Future Advanced Mathematics

- Vectors.
- Matrices.
- Limits.
- Differentiation.
- Integration.
- Probability.
- Differential equations.
- Linear algebra.
- Numerical methods.

## Mathematics Workflow

Implement:

1. Parse the mathematical question.
2. Identify known values.
3. Identify the required result.
4. Select an appropriate formula.
5. Verify the formula conditions.
6. Calculate deterministically.
7. Generate step-by-step explanations.
8. Verify intermediate results.
9. Render the solution.
10. Animate the presentation.
11. Allow teacher correction.

The AI must not silently invent mathematical steps.

---

# PART 15 — BENGALI AND ENGLISH SUPPORT

Complete bilingual functionality is mandatory.

Support Bengali, English, and mixed-language interaction across:

- Interface.
- Speech recognition.
- Speech commands.
- Whiteboard.
- Mathematical notation.
- Avatar narration.
- Menus.
- Notifications.
- Error messages.
- Documentation.

Language switching must affect future narration and writing.

Existing board content must not be translated automatically.

Recommended fonts:

- Noto Sans Bengali.
- Hind Siliguri.
- Nirmala UI.
- Inter.
- Arial.

Test:

- Bengali conjuncts.
- Vowel signs.
- Bengali punctuation.
- Mixed Bengali-English text.
- Mathematical symbols.

Never claim perfect Bengali speech recognition without real testing.

---

# PART 16 — SOCIAL MEDIA SHARING AND STUDENT ACCESS

This is a mandatory major feature.

The teacher must be able to share the Student Presentation View with students through social media and other communication platforms.

## 16.1 Teacher Share Interface

Add a dedicated Share button to Teacher Control View.

When clicked, allow the teacher to:

- Start sharing.
- Generate a classroom viewing link.
- Generate a QR code.
- Copy the link.
- Share the link through supported applications.
- Stop sharing.
- Pause sharing where appropriate.
- Revoke access.

## 16.2 Supported Platforms

Support sharing through:

- Facebook.
- YouTube, where technically supported.
- WhatsApp.
- Messenger.
- Telegram.
- Instagram, where technically supported.
- Email.
- Other compatible platforms.

Use native operating-system sharing where available.

Provide a copy-link option.

Important:

Sharing a classroom link on a social platform does not guarantee that the live classroom can run inside that platform.

Where direct embedding is unsupported, open the secure browser-based Student View.

Do not promise unsupported social-media integrations.

## 16.3 Student Access

Students should be able to:

1. Receive a shared link.
2. Click the link.
3. Scan a QR code.
4. Open Student View in a browser.
5. Watch the live classroom.
6. See the Avatar.
7. See the whiteboard.
8. Follow mathematical writing and explanations.
9. Watch Avatar movement and gestures.

Students should not need to install the V-Class desktop application for basic viewing.

## 16.4 Access Controls

Support:

- Public.
- Unlisted.
- Password-protected.
- Invitation-only.
- Expiring links.
- Revocable links.
- Session-based permissions.

The teacher must retain control over student access.

## 16.5 Multiple Students

Support multiple simultaneous viewers.

Design for:

- Live classroom synchronization.
- Adaptive streaming quality.
- Temporary disconnection.
- Automatic reconnection.
- Session expiry.
- Viewer access management.

Do not assume an unlimited number of viewers without load testing.

---

# PART 17 — OFFLINE-FIRST AND NETWORK ARCHITECTURE

The teacher's core application must work offline.

## Offline Capabilities

Without internet, the teacher must still be able to:

- Launch V-Class.
- Open a classroom.
- Use the local microphone.
- Run supported local AI models.
- Recognize supported Bengali and English speech.
- Control the Avatar.
- Use the whiteboard.
- Solve mathematics.
- Save sessions.
- Restore sessions.

Do not make cloud AI mandatory.

## LAN Classroom

Allow students on the same local network to view the Student Presentation View without internet when technically possible.

## Remote Classroom

Remote students require internet connectivity.

Design a separate streaming/relay architecture for internet-based viewing.

Keep the teacher's local classroom independent from the remote streaming service.

If internet connectivity fails, the teacher's local lesson must continue.

When connectivity returns, the system may reconnect viewers without corrupting classroom state.

## Important Network Distinction

Implement and test these three separate scenarios:

1. Same computer with projector.
2. Local Wi-Fi/LAN viewing.
3. Remote internet viewing.

Do not treat them as identical networking problems.

---

# PART 18 — LOCAL AI AND SPEECH TECHNOLOGY

Evaluate suitable offline models.

Potential speech recognition technologies:

- Whisper.cpp.
- Faster-Whisper.
- Sherpa-ONNX.

Potential local LLM runtime:

- llama.cpp.

Evaluate Bengali and English TTS technologies.

Requirements:

- Offline capability.
- Model licence verification.
- Commercial usage rights verification.
- Redistribution rights verification.
- CPU compatibility.
- GPU acceleration where available.
- Memory usage.
- Latency.
- Bengali recognition accuracy.

Do not assume a model supports commercial redistribution just because it is publicly downloadable.

Use a modular provider interface so models can be replaced without rewriting the entire application.

---

# PART 19 — HARDWARE DETECTION

Build hardware detection.

Detect:

- CPU.
- RAM.
- GPU.
- VRAM.
- Storage.
- Microphone.
- Camera.
- Speakers.

Provide:

- Hardware report.
- Compatibility report.
- Performance profile.
- CPU fallback.
- Optional GPU acceleration.

Benchmark actual performance before declaring minimum hardware requirements.

Do not assume every user has a dedicated GPU.

---

# PART 20 — DATA STORAGE AND SESSION MANAGEMENT

Use SQLite or another justified local database.

Store:

- User profile.
- Teacher preferences.
- Avatar configuration.
- Classroom configuration.
- Whiteboard objects.
- Mathematical content.
- Session history.
- Lesson information.
- Local application settings.

Implement:

- Automatic saving.
- Session recovery.
- Backup.
- Restore.
- Export.
- Import where appropriate.

Protect personal information.

Never upload private teacher media, voice samples, credentials, or secrets to GitHub.

---

# PART 21 — SECURITY AND PRIVACY

Implement:

1. Secure authentication.
2. Strong password hashing.
3. Role-based permissions.
4. Teacher-only command authorization.
5. Student read-only permissions.
6. Student audio isolation.
7. Secure local storage.
8. Protected backups.
9. Session access controls.
10. Link revocation.
11. Audit logs.
12. Sandboxed code execution where required.
13. Avatar consent management.
14. Personal media deletion.
15. Voice personalization revocation.

Use Argon2id or an appropriate secure password hashing method.

Never expose internal AI prompts or private teacher data to students.

Consider relevant Bangladesh and international privacy requirements.

Do not claim legal compliance without appropriate review.

---

# PART 22 — USER EXPERIENCE AND DESIGN

Create a professional, modern, education-focused interface.

Design principles:

- Simple.
- Clean.
- Responsive.
- Accessible.
- Fast.
- Teacher-friendly.
- Bengali-first.
- Consistent.

Teacher Control View must make classroom operation straightforward.

Student Presentation View must look like a clean educational presentation rather than a software dashboard.

Avoid unnecessary menus and complicated workflows.

Use clear status indicators for:

- Microphone.
- AI.
- Writing.
- Pause.
- Streaming.
- Student connections.
- Offline status.

Do not expose technical complexity to teachers unnecessarily.

---

# PART 23 — TESTING AND QUALITY ASSURANCE

No feature is complete merely because code exists.

Write and execute tests.

## Core Tests

- Application launch.
- Local login.
- Classroom creation.
- Microphone.
- Bengali speech recognition.
- English speech recognition.
- Mixed-language recognition.
- Teaching explanation classification.
- Board dictation classification.
- Action classification.
- Writing start.
- Writing pause.
- Writing resume.
- Writing stop.
- Selective erase.
- Correction.
- Undo.
- Redo.
- Mathematics calculation.
- Geometry drawing.
- Avatar movement.
- Mouse dragging.
- Teacher View isolation.
- Student View isolation.
- Sharing link.
- QR code.
- Multiple student viewing.
- Link revocation.
- LAN viewing.
- Remote viewing.
- Offline mode.
- Session save.
- Session restore.
- Language switching.
- Windows build.

## Speech Recognition Testing

Use real Bengali and English speech samples.

Test:

- Different speaking speeds.
- Different accents.
- Background noise.
- Natural pauses.
- Mixed-language sentences.
- Similar-sounding words.
- Ambiguous instructions.

Measure:

- Word Error Rate.
- Character Error Rate.
- Intent classification accuracy.
- Command execution accuracy.
- False destructive-action rate.

## Mathematics Testing

Create a golden test set with known correct answers.

Test intermediate calculations and final results.

## Performance Testing

Measure:

- Application startup.
- Speech recognition latency.
- AI response latency.
- Avatar frame rate.
- CPU usage.
- RAM usage.
- GPU/VRAM usage.
- Streaming latency.
- Multiple-viewer performance.

Never fabricate test results.

---

# PART 24 — OFFLINE ACCEPTANCE TEST

The following complete scenario must eventually pass.

1. Install V-Class on a Windows computer.
2. Disconnect the internet.
3. Launch the application.
4. Log in locally.
5. Create a classroom.
6. Start the microphone.
7. Speak Bengali naturally.
8. Ask the Avatar to write a mathematical equation using natural first-person language.
9. Verify that the equation is correct.
10. Pause using natural first-person speech.
11. Verify that existing writing remains unchanged.
12. Resume from the previous position.
13. Erase only a specified line.
14. Undo the erase.
15. Solve a mathematical problem.
16. Draw a geometry diagram.
17. Move the Avatar using the mouse.
18. Move the Avatar using natural speech.
19. Switch the language.
20. Save the session.
21. Close the application.
22. Reopen the application.
23. Restore the previous session.

The core scenario must work without internet, using locally available models and services.

Remote sharing is tested separately because it requires network connectivity.

---

# PART 25 — DEVELOPMENT ROADMAP

Implement in the following order.

## Phase 1 — Repository Audit

Inspect the actual GitHub repository.

Document current implementation and technical risks.

Do not stop here.

## Phase 2 — Desktop Foundation

Build:

- Tauri application.
- React interface.
- Rust backend.
- Local database.
- Windows development and build workflow.

## Phase 3 — Teacher and Student Views

Implement separate views and permissions.

## Phase 4 — Digital Whiteboard

Implement object-based content, mathematical rendering, editing, undo, and redo.

## Phase 5 — Writing State Machine

Implement start, continue, pause, resume, and stop.

## Phase 6 — Avatar Control

Implement:

- Avatar rendering.
- Mouse dragging.
- Movement buttons.
- Smooth movement.
- Rotation.

## Phase 7 — Local Speech Recognition

Implement Bengali, English, and mixed-language recognition.

## Phase 8 — Natural Language Intent Engine

Separate explanation, dictation, and action.

Implement context-aware speech control.

## Phase 9 — Mathematics Engine

Implement deterministic mathematical processing and step-by-step rendering.

## Phase 10 — 3D Avatar

Implement animation, gestures, facial expressions, and lip sync.

## Phase 11 — Session Management

Implement local persistence, save, restore, and backup.

## Phase 12 — Sharing and Student Access

Implement:

- Share links.
- QR codes.
- Browser-based Student View.
- LAN viewing.
- Remote streaming.
- Access control.

## Phase 13 — B2C and B2B

Implement individual teacher and institution workflows.

## Phase 14 — Security and Performance

Run security, reliability, and performance tests.

## Phase 15 — Windows Release

Build and test the Windows installer.

Prepare release documentation.

---

# PART 26 — DEVELOPMENT RULES

Follow these rules throughout the project.

### Rule 1: Real Implementation

Do not replace implementation with documentation.

### Rule 2: No Fake Features

A button that does nothing is not a completed feature.

### Rule 3: No Empty Placeholders

Do not mark incomplete functionality as implemented.

### Rule 4: No Duplicate Files

Maintain one authoritative implementation for each feature.

### Rule 5: Preserve Existing Work

Inspect before modifying or deleting.

### Rule 6: Test Before Committing

Run relevant tests before committing.

### Rule 7: Honest Reporting

Clearly distinguish:

- Implemented.
- Tested.
- Partially tested.
- Not tested.
- Blocked.

### Rule 8: Offline-First

Do not introduce mandatory cloud dependencies into core classroom functionality.

### Rule 9: Teacher Authority

Teacher actions always have priority over AI suggestions.

### Rule 10: Student Isolation

Students must never receive teacher-only controls or permissions.

### Rule 11: Incremental Development

Implement a working vertical slice before expanding the system.

### Rule 12: Avoid Overengineering

Build only the infrastructure required for the current milestone.

### Rule 13: Maintainable Code

Use clear architecture, meaningful names, type safety, error handling, logging, and tests.

### Rule 14: Secure by Design

Do not expose private media, secrets, or internal classroom state.

### Rule 15: Continue Until the Actual Milestone Is Complete

Do not stop after generating a plan.

---

# PART 27 — REQUIRED FIRST EXECUTION

Start working immediately.

Perform these steps in order:

**STEP 1:** Connect to `shahrukh275/V-class`.

**STEP 2:** Inspect the actual `main` branch and latest commit.

**STEP 3:** Inspect repository structure, source code, documentation, dependencies, tests, and existing architecture.

**STEP 4:** Compare the existing implementation with this complete product specification.

**STEP 5:** Identify reusable code and architecture conflicts.

**STEP 6:** Prepare a concise implementation roadmap based on actual repository conditions.

**STEP 7:** Start implementing the first working milestone immediately.

**STEP 8:** Write and run tests.

**STEP 9:** Fix discovered errors.

**STEP 10:** Update `PROJECT_STATUS.md`.

**STEP 11:** Commit and push verified changes to `main`.

**STEP 12:** Verify the pushed commit from the remote repository.

**STEP 13:** Continue with the next milestone.

Do not ask me to manually repeat requirements already stated in this prompt.

If essential information is missing, make a conservative, documented engineering decision. Ask only when a decision cannot safely be made without my approval.

---

# PART 28 — FINAL DELIVERY REQUIREMENTS

At every major milestone, provide a concise report containing:

1. What was inspected.
2. What was implemented.
3. Which files were created.
4. Which files were modified.
5. Which tests were executed.
6. Actual test results.
7. Actual build results.
8. Known issues.
9. Remaining work.
10. GitHub branch.
11. Verified commit SHA.
12. Next milestone.

At the end of the complete project, provide:

- Working V-Class source code.
- Windows installer.
- Setup instructions.
- User documentation.
- Developer documentation.
- Architecture documentation.
- Test reports.
- Performance reports.
- Security review.
- Release notes.
- GitHub synchronization report.

If Windows build execution is unavailable in the current environment, do not claim the installer is tested. Prepare the build workflow and clearly identify the remaining external verification.

---

# FINAL DIRECTIVE

I do not want a theoretical V-Class project.

I want a real, working, maintainable, secure, offline-first AI-powered virtual classroom application.

The real teacher must be able to teach naturally.

The AI Avatar must understand the teacher's intended actions and follow them.

The Avatar must write, pause, resume, erase, correct, move, gesture, and present lessons.

The digital whiteboard must support accurate mathematics.

Teacher Control View and Student Presentation View must remain separate.

Teachers must be able to share live Student View through social media, links, and QR codes.

Students must be able to watch from their own phones, tablets, and computers.

Core teaching must continue offline.

Remote viewing must work through a properly designed internet-based streaming system.

Both individual teachers and educational institutions must be supported.

Most importantly:

**DO NOT JUST TELL ME HOW TO BUILD V-CLASS. BUILD IT IN THE EXISTING GITHUB REPOSITORY.**

Start with repository inspection, then implement, test, fix, commit, push, verify, and continue.

Never claim completion without evidence.

**BEGIN ACTUAL DEVELOPMENT NOW.**
