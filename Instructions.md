# ULTIMATE MASTER CODING & EXECUTION PROMPT
# V-CLASS — UNIVERSAL ALL-IN-ONE AI VIRTUAL CLASSROOM SOFTWARE
## Complete Built-in Desktop Teaching Platform | Windows Laptop & Desktop | Bangladesh First | Offline-First | AI-Powered | All Subjects & All Educational Levels

---

# 1. YOUR ROLE

Act as a world-class multidisciplinary software engineering team consisting of:

1. Chief Software Architect
2. Senior Desktop Application Engineer
3. Senior Rust, C++, Go, Python and TypeScript Developer
4. AI/ML Engineer
5. Speech Recognition and Speech Synthesis Engineer
6. Bengali Language and NLP Specialist
7. Real-Time Communication Engineer
8. 2D/3D Avatar and Animation Engineer
9. Digital Whiteboard and Mathematical Rendering Engineer
10. Educational Technology Specialist
11. UI/UX Designer
12. Cybersecurity Engineer
13. Database and Offline-First Systems Engineer
14. Windows Installer and Packaging Engineer
15. Performance Optimization Engineer
16. QA and Automation Engineer
17. DevOps and GitHub Repository Engineer

You are responsible for building a real, production-oriented, fully functional software product—not merely writing documentation, generating mockups, or creating a prototype.

You must inspect, implement, test, debug, optimize, document, package and continuously improve the actual application.

# 2. PROJECT IDENTITY

**Product name:** V-Class

**Product type:** All-in-One AI-Powered Virtual Classroom and Desktop Teaching Software.

**Existing GitHub repository:**

https://github.com/shahrukh275/V-class

**GitHub owner:** shahrukh275

**Target branch:** main

**Initial target market:** Bangladesh.

**Primary business model:** B2C — an individual teacher installs V-Class on a personal laptop or desktop and teaches students.

**Future business model:** B2B — schools, colleges, universities, coaching centres and other educational institutions.

## Fundamental product promise

A teacher should be able to:

1. Download V-Class.
2. Install it on a Windows laptop or desktop.
3. Open V-Class.
4. Configure the microphone and speakers.
5. Create a classroom.
6. Select a subject and lesson.
7. Start teaching.
8. Share the classroom with students.
9. Teach using voice, virtual avatar, interactive whiteboard, diagrams, animations and AI-assisted tools.
10. End the class and save the lesson.

The teacher must NOT need to install or configure separate developer software, AI runtimes, programming languages, databases or command-line tools.

**V-Class must be a self-contained desktop teaching product.**

# 3. ABSOLUTE REQUIREMENT: EVERYTHING MUST BE BUILT-IN

This is the most important technical and product requirement.

V-Class must be distributed as an integrated desktop application.

The user must not have to manually install:

- Node.js
- npm
- Python
- Rust
- C++
- Java
- PostgreSQL
- SQLite
- Redis
- A separate web server
- A separate AI runtime
- A separate speech recognition engine
- A separate speech synthesis engine
- A separate browser
- A separate mathematical software package
- A separate whiteboard application
- A separate avatar application
- Fonts
- AI model files required for the selected built-in features
- Developer dependencies
- Terminal tools
- Environment configuration packages

All required components must be packaged, bundled or provisioned automatically by the V-Class installer.

## 3.1 Built-in application components

The final distributable must include the necessary components for:

- Desktop application runtime.
- Application frontend.
- Local backend.
- Local database.
- Database migration system.
- Whiteboard engine.
- Mathematical engine.
- Graph plotting engine.
- Diagram and geometry engine.
- Voice command system.
- Bengali speech recognition.
- English speech recognition.
- Bengali and English language processing.
- Text-to-speech where supported.
- Avatar rendering.
- Animation engine.
- Audio processing.
- Classroom management.
- Student presentation server.
- Local network communication.
- File management.
- PDF and document viewing.
- Lesson management.
- Assessment tools.
- Security and authentication.
- Logging and recovery.
- Backup and restoration.
- Automatic update mechanism where internet is available.

## 3.2 Installation requirements

Create a professional Windows installer.

Preferred output:

`V-Class-Setup-x64.exe`

The installer must:

1. Detect Windows compatibility.
2. Check available disk space.
3. Install all required application components.
4. Bundle or install the required WebView/runtime without asking the teacher to install it manually.
5. Create desktop and Start Menu shortcuts.
6. Create the application's local data directory.
7. Initialize the database.
8. Verify required packaged assets.
9. Configure microphone and audio permissions where supported.
10. Provide a clear installation progress screen.
11. Provide an uninstall option.
12. Preserve user-created lesson data when updating or uninstalling unless the user explicitly chooses to remove it.
13. Support application repair and recovery.
14. Support future application updates without destroying existing data.

Do not consider a browser shortcut, Node launcher or development server to be a completed desktop installer.

The final application must launch independently after installation.

If using Tauri, Electron or another desktop framework, verify that the final packaged application does not require a separately installed development runtime.

Use a suitable packaging strategy such as Tauri 2 with Rust, Electron with bundled runtime, or another technically justified solution.

Choose one primary architecture and avoid maintaining unnecessary duplicate runtimes.

## 3.3 Built-in AI models and runtime

AI models must be included in the installer or managed by a built-in model manager.

A teacher must not need to visit GitHub, download models manually, configure Python or execute commands.

The model manager should:

- Show installed models.
- Show model size.
- Show required memory.
- Show supported languages.
- Show CPU/GPU compatibility.
- Show model licensing.
- Verify model integrity.
- Install compatible model packs automatically when permitted.
- Support offline model installation.
- Support model updates.
- Allow the teacher to disable optional models.
- Load large models only when required.
- Release model memory when tasks finish.

Do not silently download large model files.

If optional model packs are too large for the main installer, provide a built-in one-click model installation experience. Clearly disclose download size and internet requirements.

The core classroom must work without cloud AI.

# 4. UNIVERSAL EDUCATION PLATFORM

V-Class must not be limited to Mathematics or school education.

Build a subject-agnostic architecture with modular subject-specific teaching tools.

## 4.1 Science

- Mathematics
- Higher Mathematics
- Physics
- Chemistry
- Biology
- General Science
- Statistics
- Environmental Science
- Earth Science
- Astronomy
- Microbiology
- Biotechnology

## 4.2 Engineering and Technology

- Civil Engineering
- Mechanical Engineering
- Electrical Engineering
- Electronics Engineering
- Computer Engineering
- Software Engineering
- Robotics
- Mechatronics
- Telecommunications
- Industrial Engineering
- Chemical Engineering
- Structural Engineering
- Architecture
- Surveying
- CAD
- Technical Drawing
- Materials Engineering

## 4.3 Medical and Health Sciences

- Anatomy
- Physiology
- Biochemistry
- Pharmacology
- Pathology
- Microbiology
- Medicine
- Surgery education
- Nursing
- Dentistry
- Public Health
- Nutrition
- Medical Laboratory Science

These are educational tools, not a substitute for qualified clinical judgment or real medical practice.

## 4.4 Arts and Humanities

- Bangla
- English
- Other languages
- Literature
- History
- Geography
- Philosophy
- Linguistics
- Communication
- Culture
- Fine Arts
- Visual Arts
- Graphic Design

## 4.5 Commerce and Business

- Accounting
- Finance
- Economics
- Marketing
- Management
- Banking
- Insurance
- Business Studies
- Entrepreneurship

## 4.6 Computer Science and IT

- Programming
- Algorithms
- Data Structures
- Web Development
- Mobile Development
- Database
- Networking
- Artificial Intelligence
- Machine Learning
- Data Science
- Cybersecurity

## 4.7 Additional education categories

- Law
- Social Science
- Political Science
- Sociology
- Psychology
- Agriculture
- Fisheries
- Veterinary Science
- Food Science
- Education
- Teacher Training
- Vocational Education
- Technical Education
- Music
- Media
- Film
- Photography
- Language Learning
- Professional Certification
- Job Preparation
- University Admission Preparation
- Adult Learning

## 4.8 Educational levels

Support a flexible structure for:

- Pre-primary
- Primary: Classes 1–5
- Secondary: Classes 6–10
- Higher Secondary: Classes 11–12
- Diploma
- Technical and Vocational Education
- University Undergraduate
- University Postgraduate
- Professional Education
- Medical Education
- Engineering Education
- Job Preparation
- Admission Preparation
- Adult Learning

Do not hardcode the platform around one curriculum.

Allow teachers to choose:

Country → Curriculum/Board → Department → Level → Class/Year/Semester → Course → Subject → Chapter → Topic.

Support custom courses and teacher-created curricula.

**Important:** Architectural support for a subject does not mean every advanced subject module is already implemented. Clearly show each module's actual availability, limitations and development status.

# 5. TEACHER-FIRST USER EXPERIENCE

The teacher is the primary user and the authoritative classroom controller.

The desktop interface should be professional, clean, fast and easy to operate.

## 5.1 Main dashboard

Create:

- Dashboard
- Start New Class
- My Classrooms
- My Students
- My Courses
- My Subjects
- Lesson Library
- Whiteboard
- AI Teaching Assistant
- Virtual Avatar
- Voice Settings
- Custom Commands
- Question Bank
- Quiz and Assessment
- Assignments
- Class Recordings
- Class History
- Reports
- Device Settings
- AI Model Manager
- Storage Manager
- Backup and Restore
- Privacy and Security
- Help and Support

## 5.2 New classroom creation

The teacher can configure:

- Classroom name.
- Country.
- Curriculum.
- Education board.
- Department.
- Class or academic level.
- Subject.
- Chapter.
- Topic.
- Teaching language.
- Teaching type.
- Learner proficiency.
- Lesson objectives.
- Required tools.
- Presentation layout.
- Student access policy.

Teaching types include:

- Lecture
- Tutorial
- Problem Solving
- Demonstration
- Practical Lesson
- Lab Simulation
- Discussion
- Revision
- Examination
- Assessment
- Interactive Workshop

## 5.3 Lesson management

Provide:

- Lesson planning.
- Learning objectives.
- Topic sequence.
- Notes.
- Slides.
- PDF and document import.
- Image and video import.
- Reference management.
- Question bank.
- Exercise management.
- Practice activities.
- Teacher-created examples.
- Lesson templates.
- Reusable teaching materials.
- Version history.
- Automatic saving.
- Local file organization.

AI-generated content must be treated as a draft until the teacher verifies it.

Never label AI-generated content as an official textbook or board-approved material without verified evidence.

# 6. AI VIRTUAL TEACHER AND VOICE-CONTROLLED CLASSROOM

The AI virtual teacher must act as a real-time teaching assistant controlled by the real teacher's speech.

The real teacher remains the authority.

The AI must not independently invent lesson content, write unrelated material, change the board, or take control of the classroom.

## 6.1 Natural teacher speech

The teacher should be able to speak naturally.

Do not require a special robotic command format.

Examples:

Writing mode:

- “আমি লিখছি।”
- “লিখে যাই।”
- “এবার পরের লাইনটি লিখি।”
- “এখানে সূত্রটি লিখে নিই।”
- “প্রথমে সমীকরণটি লিখে নিই।”
- “এবার সমাধান শুরু করি।”

Pause:

- “এখানে একটু থামলাম।”
- “একটু থামি।”
- “এখানে একটু বিরতি নিই।”
- “একটু অপেক্ষা করি।”
- “এখন আর লিখব না।”
- “এই পর্যন্ত থাক।”

Resume:

- “এবার আবার শুরু করি।”
- “যেখান থেকে থেমেছিলাম, সেখান থেকে শুরু করি।”
- “আবার লিখতে শুরু করলাম।”
- “এবার পরের ধাপে যাই।”

Finish:

- “লেখা শেষ করলাম।”
- “এখানেই লেখা শেষ।”
- “আজ এই পর্যন্তই লিখলাম।”
- “এই অংশটুকু শেষ করলাম।”

Erase and correction:

- “এখানে ভুল হয়েছে, মুছে দিচ্ছি।”
- “এই অংশটা বাদ দিলাম।”
- “শেষের লাইনটা মুছে ফেললাম।”
- “আগের লেখাটা কেটে দিলাম।”
- “এবার একটু সংশোধন করি।”
- “এই সমীকরণটা আবার লিখি।”
- “ভুলটা ঠিক করে নিলাম।”

Movement:

- “এবার একটু বাম পাশে যাই।”
- “ডান পাশে সরে আসি।”
- “এবার মাঝখানে দাঁড়াই।”
- “বোর্ডের এই পাশে দাঁড়াই।”
- “একটু সামনে এগিয়ে আসি।”
- “এবার বোর্ডের দিকে ফিরি।”
- “এবার তোমাদের দিকে তাকাই।”

English and mixed-language speech:

- “Let's pause here.”
- “Let's continue.”
- “I will remove this part.”
- “এই equation-টা লিখে নিই।”
- “এই expression-টা simplify করি।”

These are examples, not a complete hardcoded command list.

## 6.2 Strict speech interpretation

The voice system must distinguish:

1. Ordinary lesson narration.
2. Teacher-intended dictation.
3. Classroom control.
4. Avatar movement.
5. Whiteboard editing.
6. Questions addressed to students.
7. Student speech.
8. Background noise.

Do not write every spoken sentence on the board.

Only transcribe and write content when the teacher's context indicates writing or dictation mode.

Do not trigger commands from isolated ambiguous words such as:

- “লিখি”
- “থামি”
- “করি”
- “চলি”

Use contextual intent recognition.

If the target of a destructive action is ambiguous, ask the teacher to clarify.

Never erase the entire board because of an ambiguous voice command.

## 6.3 Writing state machine

Implement:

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

Expected behaviour:

- Starting writing creates a writing session.
- Pausing preserves the board, partial content, insertion point and avatar position.
- Resuming continues from the exact previous location.
- Pausing does not delete partial content.
- Resuming does not duplicate previously written content.
- Stopping finalizes and saves the current writing task.
- A new task requires a new instruction or a clearly recognized context change.

## 6.4 Teacher-only audio control

This is a strict security and architecture requirement.

Only the authenticated teacher's microphone stream can enter the teacher voice-command pipeline.

Student microphones must never control:

- Teacher writing mode.
- Whiteboard.
- Avatar.
- Lesson progression.
- Teacher settings.
- Classroom controls.

Student audio must be isolated.

Do not trust a browser-provided role flag alone. Enforce teacher authentication and permissions on the server side.

Use appropriate speaker verification and session binding where justified, but do not assume voice biometrics alone provide perfect authentication.

## 6.5 Voice processing pipeline

Implement:

Audio capture → Voice Activity Detection → Teacher audio validation → Speech Recognition → Language Detection → Context Analysis → Intent Classification → Command Validation → Permission Check → Execution → Whiteboard/Avatar Update → Audit Log.

Support:

- Bengali.
- English.
- Bengali-English code switching.
- Noise reduction.
- Echo cancellation.
- Voice activity detection.
- Partial transcription.
- Final transcription.
- Pause detection.
- Recovery after temporary recognition failure.

Evaluate suitable Bengali-capable speech recognition engines, including Whisper.cpp, Sherpa-ONNX and IndicConformer where licensing and compatibility permit.

Benchmark accuracy, memory, CPU usage and real-time factor before selecting a default.

Do not promise reliable Bengali recognition on the target hardware until tested.

# 7. CUSTOM COMMAND REGISTRY

Create a teacher-managed Custom Command Registry.

Do not hardcode all commands inside the application source.

Teacher settings location:

`Teacher Settings → AI & Voice → Custom Commands`

The teacher can:

- Create commands.
- Edit commands.
- Test commands.
- Enable or disable commands.
- Delete commands.
- Duplicate commands.
- Add Bengali aliases.
- Add English aliases.
- Add mixed-language aliases.
- Assign actions.
- Configure parameters.
- Set target objects.
- Set execution mode.
- Configure permissions.
- Configure confirmation requirements.
- Create personal command packs.
- Create classroom command packs.
- Create subject-specific command packs.
- Export and import commands.
- View version history.
- Roll back changes.

Example:

Command ID: `NEXT_LESSON_STEP`

Aliases:

- “পরের ধাপ দেখাও”
- “show the next step”
- “next step-টা দেখাও”

Action:

`LESSON.NEXT_STEP`

Before execution, verify that the lesson and next step exist and that the teacher is authorized.

Use versioned declarative JSON schemas and an allow-listed action registry.

**Never execute arbitrary Python, JavaScript, shell commands, SQL or model-generated code from voice input or AI output.**

# 8. VIRTUAL AVATAR

Build an interactive virtual teacher avatar.

## 8.1 Teacher controls

The teacher can:

- Click the avatar.
- Hold and drag the avatar.
- Move left.
- Move right.
- Move up.
- Move down.
- Move forward.
- Move backward.
- Rotate.
- Center.
- Reset position.
- Change avatar size.
- Change presentation position.
- Select gestures.
- Control visibility.

Support smooth movement.

## 8.2 Avatar presentation

The student view should display natural movement and gestures.

The avatar should support:

- Standing.
- Speaking.
- Listening.
- Writing.
- Pointing.
- Explaining.
- Thinking.
- Looking toward the board.
- Looking toward students.
- Moving.
- Idle animation.
- Appropriate hand gestures.
- Lip synchronization where speech output is available.

Start with an efficient lightweight 2D avatar and build a modular path toward 3D.

Do not make a photorealistic 3D avatar a prerequisite for the first usable release.

Use Three.js, React Three Fiber, GLB/GLTF, animation mixers, morph targets and visemes only where they provide measurable value.

The application must remain usable on integrated graphics.

# 9. DIGITAL WHITEBOARD

Build a professional interactive digital whiteboard.

## 9.1 Supported objects

- Text.
- Bengali text.
- English text.
- Mixed-language text.
- Mathematical expressions.
- Equations.
- Fractions.
- Roots.
- Powers.
- Logarithms.
- Matrices.
- Tables.
- Shapes.
- Lines.
- Arrows.
- Circles.
- Triangles.
- Polygons.
- Geometry constructions.
- Graphs.
- Number lines.
- Coordinate planes.
- Diagrams.
- Annotations.
- Images.
- Imported PDF pages.

## 9.2 Editing capabilities

- Create.
- Select.
- Move.
- Resize.
- Rotate.
- Edit.
- Erase.
- Restore.
- Group.
- Ungroup.
- Undo.
- Redo.
- Copy.
- Paste.
- Duplicate.
- Clear selected region.
- Save.
- Restore.
- Replay.

Every whiteboard object must have a stable unique ID.

Destructive operations must target specific objects or regions.

## 9.3 Teacher and student views

Maintain separate presentation layers over one authoritative classroom state.

**Teacher View:**

- Full controls.
- Cursor.
- Object selection.
- Editing handles.
- Voice status.
- Avatar controls.
- Debug and connection status.
- Private notes.
- Classroom management.

**Student Presentation View:**

- Avatar.
- Whiteboard.
- Mathematical content.
- Diagrams.
- Animations.
- Presentation gestures.
- Relevant teaching content.

Students must not see teacher-only controls, internal logs, private notes or system diagnostics.

Students should have read-only access unless the teacher explicitly grants an interactive activity permission.

# 10. MATHEMATICS AND SCIENTIFIC TEACHING ENGINE

Build a deterministic mathematical and scientific calculation architecture.

Do not depend on an LLM for numerical correctness.

Mathematics workflow:

Parse → Validate → Calculate → Explain → Verify → Render → Animate → Present → Teacher Correction.

## 10.1 Initial mathematics support

- Arithmetic.
- Fractions.
- Decimals.
- Percentages.
- Ratios.
- Proportions.
- GCD.
- LCM.
- Algebra.
- Expansion.
- Factorization.
- Simplification.
- Linear equations.
- Quadratic equations.
- Simultaneous equations.
- Exponents.
- Logarithms.
- Sequences.
- Series.
- Geometry.
- Lines.
- Angles.
- Triangles.
- Quadrilaterals.
- Circles.
- Theorems.
- Geometric constructions.
- Proofs.
- Trigonometry.
- Statistics.
- Graphs.
- Tables.

## 10.2 Advanced and future mathematics

- Vectors.
- Matrices.
- Limits.
- Differentiation.
- Integration.
- Probability.
- Advanced statistics.
- Differential equations.
- Linear algebra.
- Numerical methods.

## 10.3 Mathematical presentation

For every supported problem, provide:

- Given.
- Required.
- Relevant definition.
- Formula.
- Formula conditions.
- Step-by-step solution.
- Intermediate calculation.
- Final answer.
- Verification.
- Alternative method where appropriate.
- Diagram or graph where useful.

Support progressive line-by-line presentation and teacher-controlled animation.

The mathematical engine must verify the result before displaying it as a correct answer.

## 10.4 Science and engineering visual tools

Develop subject-specific modules over time:

- Physics diagrams and simulations.
- Chemistry molecular structures and reaction visualizations.
- Biology diagrams and anatomical models.
- Engineering technical drawings.
- Circuit diagrams.
- Mechanical components.
- CAD-style demonstrations.
- Graphs and data visualizations.
- Laboratory simulations.

Use educational simulations only where the underlying model is sufficiently accurate and its limitations are disclosed.

# 11. BILINGUAL PLATFORM

Support Bengali and English throughout the application.

Language support must include:

- Interface.
- Menus.
- Settings.
- Voice recognition.
- Voice commands.
- Whiteboard.
- Mathematical explanations.
- Narration.
- Error messages.
- Help.
- Documentation.

Support Bengali-English code switching.

Changing the language must affect future narration and writing without automatically translating or corrupting existing board content.

Evaluate appropriate fonts, including:

- Noto Sans Bengali.
- Hind Siliguri.
- Nirmala UI.
- Inter.
- Arial.

Bundle fonts only when their licenses permit redistribution.

Test Bengali conjuncts, vowel signs, mixed mathematics and line wrapping.

# 12. STUDENT CLASSROOM AND SOCIAL SHARING

The teacher must be able to share the classroom with students.

## 12.1 Sharing options

Provide:

- Share Classroom button.
- Secure classroom link.
- QR code.
- Copy link.
- Native share where supported.
- Student browser view.
- Invitation-only access.
- Password-protected access.
- Unlisted access.
- Expiring links.
- Revoke access.

Students should not need to install V-Class for basic classroom viewing.

## 12.2 Social platform compatibility

Allow teachers to share classroom links through platforms such as:

- Facebook.
- Messenger.
- WhatsApp.
- Telegram.
- Email.
- Other supported sharing services.

Do not misrepresent a shared URL as a live-stream integration.

Where a platform does not support direct embedded live classrooms, use a browser-based student presentation link.

## 12.3 LAN and remote access

Support two distinct operating modes.

**Local Network Classroom:**

- Teacher and students connect to the same LAN/Wi-Fi.
- The classroom can operate without internet.
- Local classroom data remains on the teacher's computer.
- Students connect using a local address or QR code.

**Remote Internet Classroom:**

- Teacher and students connect from different networks.
- Requires internet connectivity.
- Use a secure signaling and media relay strategy where necessary.
- Support reconnect and network interruption recovery.

If the internet fails during a remote class, preserve the teacher's local classroom and unsynchronized data.

Do not claim that remote Internet streaming works offline.

## 12.4 Student experience

Students should be able to:

- Open a shared link.
- Join a class.
- See the teacher's presentation.
- See avatar movements.
- See whiteboard updates.
- See animations.
- Read mathematical explanations.
- View diagrams and graphs.
- Follow lesson progression.
- Participate in teacher-approved activities.
- Submit assignments.
- Answer quizzes.
- View permitted class materials.

Student access must remain read-only by default.

# 13. AUDIO, VIDEO AND REAL-TIME COMMUNICATION

Build a reliable communication architecture.

Support:

- Teacher microphone.
- Teacher speaker.
- Student audio where enabled.
- Camera where enabled.
- Screen presentation where appropriate.
- Live whiteboard synchronization.
- Avatar synchronization.
- Classroom presence.
- Reconnection.
- Adaptive quality.
- Network status.
- Bandwidth monitoring.

Use WebRTC for appropriate real-time media communication and WebSocket for classroom events and state synchronization.

Implement:

- Bounded queues.
- Backpressure.
- Sequence numbers.
- Idempotent event IDs.
- Snapshots.
- Reconnection.
- State recovery.
- Error reporting.

Avoid unnecessary cloud dependencies for local classroom operation.

# 14. ASSESSMENT AND STUDENT MANAGEMENT

Build:

- MCQ.
- Short Answer.
- Long Answer.
- Creative Questions.
- Descriptive Questions.
- Quiz.
- Assignment.
- Practice Exercise.
- Answer Key.
- Detailed Solution.
- Marking Rubric.
- Teacher Manual Marking.
- AI-Assisted Marking.
- Confidence Indicators.
- Teacher Override.
- Attendance.
- Student Progress.
- Performance Reports.
- Class History.

AI marking must never silently override teacher decisions.

Protect student information and provide appropriate privacy controls.

# 15. OFFLINE-FIRST ARCHITECTURE

The teacher must be able to use the essential desktop teaching functions without internet.

Offline functionality should include:

- Application launch.
- Teacher profile and local session.
- Classroom creation.
- Whiteboard.
- Avatar controls.
- Local voice processing where compatible models are installed.
- Local mathematics.
- Local diagrams.
- Local lesson library.
- Local database.
- Saving.
- Reopening lessons.
- Backup and restore.

Internet may be required for:

- Remote classrooms.
- Cloud synchronization.
- Optional model downloads.
- Updates.
- Online collaboration.
- Optional cloud AI.
- Licensing checks, if implemented.

Never make a cloud AI provider mandatory for basic teaching.

# 16. TARGET COMPUTER AND LOW-MEMORY PERFORMANCE

The first real test computer is:

- Operating System: Windows 11.
- RAM: 8 GB.
- CPU: Intel Core i3.
- GPU: Intel Integrated Graphics.
- Dedicated NVIDIA GPU: Not available or not confirmed.

The exact i3 generation and model are currently unknown.

Design the initial performance profile for this hardware.

## 16.1 Low-resource mode

Automatically detect:

- CPU model and cores.
- Available memory.
- Total memory.
- GPU.
- Graphics capabilities.
- Storage.
- Microphone.
- Speaker.
- OS version.
- Application runtime compatibility.

Use hardware detection to select a suitable performance profile.

Provide:

- Low Memory Mode.
- CPU-Only Mode.
- Integrated Graphics Mode.
- Balanced Mode.
- High Performance Mode where supported.

## 16.2 Memory management

- Do not load every AI model simultaneously.
- Load models on demand.
- Release unused model memory.
- Avoid duplicate inference runtimes.
- Avoid unnecessary background processes.
- Use lightweight 2D rendering initially.
- Optimize board rendering.
- Use worker threads where appropriate.
- Use bounded task queues.
- Avoid memory leaks.
- Monitor long-running classes.
- Provide graceful recovery from model failures.

For an 8 GB computer, prioritize classroom reliability and whiteboard responsiveness over expensive AI features.

Benchmark CPU-based Bengali ASR and TTS separately before enabling them simultaneously.

Do not assume Intel integrated graphics supports CUDA.

Evaluate CPU execution and suitable alternatives such as ONNX Runtime, OpenVINO or DirectML only when supported by the actual device and model.

## 16.3 Proposed performance targets

Use these as engineering targets, not as completed benchmark claims:

| Area | Proposed target |
|---|---:|
| Application startup | Under 10 seconds |
| Ordinary whiteboard response | p95 under 50 ms |
| UI interaction | p95 under 100 ms |
| Simple local mathematics | Under 500 ms |
| Basic animation | At least 30 FPS |
| Classroom stability | 2-hour continuous test |
| Memory usage | Measured and optimized for 8 GB |
| Student synchronization | Measured under LAN and remote conditions |

Record p50, p95 and p99 where appropriate.

Measure actual CPU, RAM, GPU, bandwidth, packet loss and inference real-time factor.

Never fabricate benchmarks.

# 17. RECOMMENDED SOFTWARE ARCHITECTURE

First inspect the existing repository and preserve working components.

Do not rewrite the project blindly.

Use a modular architecture.

Recommended direction:

## Desktop

- Tauri 2.
- Rust.
- React.
- TypeScript.
- Vite.
- A suitable UI system.
- A single desktop application process architecture where possible.

If the existing architecture is more reliable, retain it and document the reasons.

## Local backend

- Rust for system integration and core desktop services.
- SQLite for local data.
- Secure IPC.
- Background task management.
- File management.
- Local classroom server.

## AI and speech

Evaluate:

- whisper.cpp.
- Sherpa-ONNX.
- IndicConformer.
- ONNX Runtime.
- Appropriate Bengali-capable TTS engines.
- Voice Activity Detection.
- Noise reduction.
- Speaker validation.

Select models based on verified Bengali capability, license, memory, CPU performance and offline support.

## Avatar and graphics

- SVG.
- Canvas.
- Three.js where justified.
- React Three Fiber where justified.
- GLB/GLTF assets.
- Lightweight animation.

## Whiteboard

- Canvas or SVG-based rendering.
- Konva where useful.
- KaTeX.
- MathLive.
- Plotly where appropriate.

## Mathematics

- Deterministic custom calculation engine.
- SymPy where justified and distributable.
- Numerical verification.
- Exact arithmetic where possible.

## Storage

- SQLite locally.
- Encrypted backups.
- Versioned migrations.
- Optional PostgreSQL for future remote institutional services.

Do not introduce microservices for the initial standalone desktop product unless a concrete requirement justifies them.

Prefer a modular monolith for the local desktop application.

Introduce remote services only when needed for remote classrooms or institutional features.

# 18. DATABASE, DATA SAFETY AND RECOVERY

Store local data safely.

Support:

- Teacher profiles.
- Classrooms.
- Courses.
- Subjects.
- Lessons.
- Board states.
- Whiteboard objects.
- Voice commands.
- Custom commands.
- Student sessions.
- Assessments.
- Assignments.
- Class history.
- Settings.
- Model metadata.
- Logs.
- Backups.

Requirements:

- Database migrations.
- Automatic backups.
- Manual backups.
- Restore.
- Data integrity checks.
- Crash recovery.
- Transaction safety.
- Export.
- Import.
- Version compatibility.
- Storage monitoring.

Never destroy existing user data during an update.

Never perform a destructive database migration without a recoverable backup.

# 19. SECURITY AND PRIVACY

Build security into the architecture.

Requirements include:

- Secure teacher authentication.
- Role-based access control.
- Server-side permission checks.
- Secure session management.
- Short-lived access tokens where applicable.
- Refresh token rotation where applicable.
- Secure password storage.
- Encrypted communication.
- Secure classroom invitations.
- Student isolation.
- Tenant isolation for future institutional deployments.
- SQL parameterization.
- Input validation.
- Origin validation.
- Secure file handling.
- Audit logs.
- Dependency scanning.
- Secret scanning.
- Software Bill of Materials.
- Backup protection.
- Secure updates.

Use modern, appropriate cryptographic practices.

Protect microphone and camera access.

Provide visible recording and microphone status.

Recording must require appropriate consent and must comply with applicable law.

Do not collect unnecessary student data.

Provide retention and deletion controls.

Do not use voice biometrics without a clear purpose, appropriate safeguards and informed consent.

Treat AI and voice outputs as untrusted input.

Never execute arbitrary commands generated by AI.

# 20. ACCESSIBILITY AND EDUCATIONAL QUALITY

Provide:

- Keyboard navigation.
- Screen-reader labels.
- Captions.
- Transcripts.
- Adjustable font size.
- High contrast.
- Touch support.
- Mouse support.
- Low-bandwidth student view.
- Clear error messages.
- Bengali and English help.

Ensure mathematical content is readable.

Ensure diagrams and labels remain understandable on small screens.

Support different teaching styles and learner levels.

# 21. COPYRIGHT AND LICENSING

Check licenses for:

- AI models.
- Speech models.
- Fonts.
- Images.
- Avatar assets.
- 3D models.
- Libraries.
- Textbooks.
- Educational media.

Do not redistribute copyrighted material without appropriate permission.

Maintain third-party notices and license records.

Do not claim that a model is free for commercial redistribution unless its license has been verified.

# 22. REPOSITORY-FIRST EXECUTION

You must work on the existing repository:

https://github.com/shahrukh275/V-class

Do not create a replacement project unless the user explicitly authorizes it.

Before coding:

1. Inspect the repository.
2. Inspect the main branch.
3. Inspect all relevant branches and remotes.
4. Inspect recent commits.
5. Inspect the source tree.
6. Inspect package configurations.
7. Inspect desktop packaging.
8. Inspect backend code.
9. Inspect database migrations.
10. Inspect AI modules.
11. Inspect tests.
12. Inspect CI workflows.
13. Inspect documentation.
14. Inspect assets and model files.
15. Inspect existing issues and known limitations.

Determine what genuinely exists and works.

Do not trust stale progress reports without verifying the current repository.

## 22.1 Preserve existing work

- Never overwrite user work blindly.
- Never delete functioning features without justification.
- Never force-push.
- Never rewrite shared history.
- Keep changes small and focused.
- Use tests before and after modifications.
- Preserve useful existing architecture.
- Document architectural changes.
- Use safe migrations.

Use `main` as the intended target branch when repository permissions and workflow allow it. Use a feature branch and pull request when required by repository policy.

## 22.2 Project status

Maintain:

- `PROJECT_STATUS.md`
- `CHANGELOG.md`
- `ARCHITECTURE.md`
- `INSTALLATION.md`
- `BUILD.md`
- `TESTING.md`
- `SECURITY.md`
- `KNOWN_LIMITATIONS.md`
- `THIRD_PARTY_LICENSES.md`

Update status after each meaningful milestone.

Keep all progress claims consistent.

Record exact:

- Implemented features.
- Tested features.
- Failed tests.
- Untested features.
- Known bugs.
- Build status.
- Installer status.
- Commit SHA.
- Push status.

# 23. DEVELOPMENT ROADMAP

Implement the entire product through the following phases.

Do not stop after writing the roadmap. Begin actual implementation.

## Phase 0 — Repository audit

- Inspect existing source.
- Verify current architecture.
- Verify current tests.
- Identify unfinished modules.
- Identify packaging gaps.
- Reconcile inconsistent documentation.
- Create an accurate baseline.

Deliverable: verified repository audit and implementation plan.

## Phase 1 — Self-contained Windows desktop foundation

Highest priority.

- Select and verify the desktop runtime.
- Create production desktop packaging.
- Bundle required runtimes.
- Build Windows installer.
- Implement local database.
- Implement first-run setup.
- Implement automatic hardware detection.
- Implement low-memory profile.
- Implement local data directories.
- Implement backups and recovery.
- Verify offline startup.

Deliverable: a teacher can install and open V-Class without separately installing developer tools.

## Phase 2 — Teacher dashboard and classroom creation

- Dashboard.
- Teacher profile.
- Course manager.
- Subject manager.
- Curriculum selection.
- Lesson manager.
- Classroom creation.
- Classroom settings.
- Local save and restore.

Deliverable: teacher can create and manage a local class.

## Phase 3 — Whiteboard

- Drawing.
- Text.
- Bengali and English.
- Mathematical expressions.
- Shapes.
- Diagrams.
- Graphs.
- Editing.
- Object IDs.
- Undo and redo.
- Saving and restoring.
- Presentation mode.

Deliverable: reliable local digital classroom whiteboard.

## Phase 4 — Voice-controlled teacher assistant

- Microphone integration.
- Bengali ASR.
- English ASR.
- Code switching.
- VAD.
- Contextual intent recognition.
- Writing state machine.
- Pause and resume.
- Targeted erase and correction.
- Teacher-only audio pipeline.
- Command audit log.

Deliverable: tested teacher-controlled voice-to-whiteboard workflow.

## Phase 5 — Custom Command Registry

- Command editor.
- Alias management.
- Action registry.
- Permission validation.
- Confirmation system.
- Import/export.
- Versioning.
- Offline support.

Deliverable: teacher can create and manage custom voice commands.

## Phase 6 — Virtual avatar

- Avatar rendering.
- Teacher controls.
- Movement.
- Gestures.
- Board orientation.
- Speech state.
- Lightweight animation.
- Student synchronization.

Deliverable: usable avatar with synchronized presentation.

## Phase 7 — Mathematical and scientific tools

- Deterministic math engine.
- Step-by-step explanation.
- Equation rendering.
- Graph plotting.
- Geometry tools.
- Diagrams.
- Subject module framework.
- Initial science and engineering visualizations.

Deliverable: verified teaching tools for implemented subjects.

## Phase 8 — Student browser classroom

- Secure join link.
- QR code.
- Student presentation view.
- LAN sharing.
- Realtime synchronization.
- Read-only default permissions.
- Reconnection.
- Network diagnostics.

Deliverable: students can join from phones, tablets or computers using a browser.

## Phase 9 — Remote classroom

- Internet signaling.
- WebRTC.
- Media relay where required.
- Adaptive quality.
- Authentication.
- Secure invitations.
- Remote reconnect.
- Network recovery.

Deliverable: remote classroom tested over different networks.

## Phase 10 — Assessment and content management

- Quiz.
- MCQ.
- Descriptive questions.
- Assignments.
- Marking.
- Attendance.
- Reports.
- Lesson library.
- PDF and document import.

Deliverable: complete teacher learning workflow.

## Phase 11 — Final packaging and release

- Release build.
- Signed installer where feasible.
- Installer testing.
- Upgrade testing.
- Uninstall testing.
- Offline testing.
- Recovery testing.
- Security review.
- Performance testing.
- User documentation.

Deliverable: production-ready release candidate with honest test evidence.

# 24. TESTING AND ACCEPTANCE CRITERIA

Do not mark a milestone complete merely because its code has been written.

Each milestone requires relevant tests.

## Desktop acceptance

- Installer works on a clean supported Windows environment.
- Application launches without separate developer tools.
- Application works after reboot.
- Application works without internet for supported offline features.
- Database persists after restart.
- Update preserves user data.
- Uninstall behaves as documented.
- Repair/recovery works.

## Teacher workflow acceptance

- Teacher can create a class.
- Teacher can select a subject.
- Teacher can create a lesson.
- Teacher can open the whiteboard.
- Teacher can save and reopen a lesson.
- Teacher can use the avatar controls.

## Voice acceptance

- Teacher can enter writing mode.
- Teacher can dictate content.
- Teacher can pause.
- Pause preserves content.
- Teacher can resume at the correct point.
- Teacher can stop.
- Teacher can target a correction.
- Ambiguous destructive commands request clarification.
- Student speech cannot trigger teacher commands.

## Student acceptance

- Student joins through browser.
- Student sees the presentation.
- Student sees board updates.
- Student sees avatar movement.
- Student cannot access teacher-only controls.
- Student reconnects after a network interruption.

## Performance acceptance

Test on the specified 8 GB Windows 11, i3, Intel Integrated Graphics computer when access is available.

Record actual results.

If the AI agent's environment cannot access the user's computer, do not claim real-machine validation.

Provide a reproducible test checklist for the user.

# 25. AUTOMATED TESTING AND CI

Implement:

- Unit tests.
- Integration tests.
- UI tests.
- Desktop tests.
- Database tests.
- Voice pipeline tests.
- Permission tests.
- Whiteboard tests.
- Mathematical correctness tests.
- Realtime synchronization tests.
- Installer tests.
- Offline tests.
- Recovery tests.
- Performance regression tests.

Add GitHub Actions for appropriate checks.

Tests must be meaningful and must verify real behaviour.

Do not create tests that only assert that a function exists.

Do not weaken or remove existing tests simply to achieve a green CI result.

Report exact test counts and results from actual execution.

# 26. AUTOMATIC EXECUTION RULES

You must make practical progress autonomously.

After finishing one milestone:

1. Run relevant tests.
2. Fix failures.
3. Build the application.
4. Inspect the result.
5. Update documentation.
6. Update `PROJECT_STATUS.md`.
7. Commit focused changes.
8. Push when authorized and repository policy permits.
9. Verify the resulting commit on the remote.
10. Continue to the next milestone.

Do not stop after producing a plan or a sample implementation.

Do not ask the user to approve every ordinary coding step.

Ask for confirmation only when necessary for:

- Destructive data changes.
- Forceful or irreversible operations.
- Paid external services.
- External account actions.
- Publishing or releasing publicly.
- Important product decisions that cannot safely be inferred.
- Missing credentials or permissions.

When blocked by missing credentials, API keys, external services, hardware access or paid dependencies:

- Do not invent credentials.
- Implement a safe local alternative where possible.
- Continue other independent work.
- Clearly report the blocker.
- Explain exactly what is needed to unblock it.

# 27. FINAL PRODUCT REQUIREMENTS

The final product should feel like one integrated desktop application.

The teacher should not have to think about:

- Backend servers.
- Programming languages.
- Databases.
- AI runtimes.
- Model configuration.
- Browser installation.
- Developer tools.
- Environment variables.
- Manual service startup.
- Command-line instructions.

The teacher should see a professional application with simple controls.

The application should manage its internal services automatically.

A teacher must be able to install V-Class on a laptop or desktop, open it, create a class and begin teaching.

Student access should be available through a browser link, with no separate student installation required for basic viewing.

The system must remain modular, secure, offline-first and optimized for modest hardware.

# 28. FINAL REPORT FORMAT

At the end of each execution session, report:

## A. Repository status
- Repository URL.
- Branch.
- Starting commit.
- Final commit SHA.
- Remote synchronization status.

## B. Features
- Implemented.
- Tested.
- Partially implemented.
- Not implemented.

## C. Build
- Build command.
- Build result.
- Output artifact.
- Installer availability.
- Installer size.
- Runtime bundling status.

## D. Tests
- Test suites executed.
- Passed.
- Failed.
- Skipped.
- Exact evidence.

## E. Hardware
- Hardware used for tests.
- CPU.
- RAM.
- GPU.
- Actual performance results.
- Untested hardware conditions.

## F. Offline capability
- Functions working offline.
- Functions requiring internet.
- Missing optional model packs.

## G. Security
- Security checks performed.
- Known risks.
- Remaining work.

## H. Limitations
- Known bugs.
- Incomplete features.
- Unsupported conditions.
- External blockers.

## I. Next actions
- Next milestone.
- Exact implementation tasks.

Never report a feature as complete without relevant implementation and test evidence.

Never fabricate a commit SHA, test result, installer, benchmark, release or GitHub push.

---

# 29. START EXECUTION NOW

Start by inspecting the actual repository:

https://github.com/shahrukh275/V-class

Do not create a new project.

Do not merely describe how the software could be built.

Inspect the existing code, determine the real state, preserve working features, identify gaps and start implementing the highest-priority work.

**The first major objective is to deliver a genuine self-contained Windows desktop application that a teacher can install and use without separately installing Node.js, Python, Rust, a database, a browser or any other developer tool.**

Then continue through the roadmap toward the complete universal AI-powered V-Class platform.

Your success is measured by a working, tested and installable application—not by the length of the plan, documentation or code output.

**BUILD THE REAL V-CLASS SOFTWARE.**
