## MANDATORY PROGRAMMING LANGUAGE AND TECHNOLOGY ARCHITECTURE

Implement V-Class using a modular, offline-first architecture.

### 1. Primary Languages
- Rust: Desktop core, system integration, security, local backend, classroom state, database access.
- TypeScript: React frontend, Teacher View, Student View, Avatar interface, whiteboard interaction.
- Python: AI processing, speech recognition integration, intent classification, TTS integration, mathematics engine.
- C++: High-performance AI and speech runtimes where required.
- SQL: Database queries and migrations.
- HTML5/CSS3: Web interfaces and presentation.

Avoid introducing unnecessary programming languages.

### 2. Desktop Application
- Tauri 2.
- React.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Zustand.
- Rust.
- SQLite.

### 3. AI and Speech
Evaluate:
- Whisper.cpp.
- Sherpa-ONNX.
- llama.cpp.
- Silero VAD.
- WebRTC VAD.
- Bengali-supported offline TTS.
- Python AI orchestration.

Verify Bengali speech recognition accuracy, latency, licensing, CPU/RAM requirements, and offline compatibility before selecting production models.

### 4. Avatar
- Three.js.
- React Three Fiber.
- Blender.
- GLB/glTF.
- Animation Mixer.
- Morph Targets.
- Viseme-based Lip Sync.
- Appropriate IK animation solution.

### 5. Whiteboard
- SVG.
- Canvas.
- KaTeX.
- MathLive.
- Plotly.js.
- Object-based state management.
- Command Pattern for undo/redo.

### 6. Mathematics
- SymPy.
- NumPy.
- SciPy.
- KaTeX.

Mathematical calculations must be deterministically validated.

### 7. Student View and Streaming
- React + TypeScript browser application.
- WebRTC.
- WebSocket.
- STUN.
- coturn.
- SFU for remote multi-viewer streaming.
- LiveKit may be evaluated as an optional self-hosted SFU.

Social media integrations should use supported native sharing mechanisms and secure classroom links.

### 8. Database
Local:
- SQLite.
- Rust SQLx.
- Local filesystem.

Future remote services:
- PostgreSQL.
- Go or Rust backend.
- Redis only when justified.

### 9. Testing
- Vitest.
- React Testing Library.
- Playwright.
- Pytest.
- Cargo Test.
- Clippy.
- Ruff.
- k6.

### 10. Architectural Rules
- Keep core teaching independent of internet connectivity.
- Never make cloud AI mandatory.
- Never make remote streaming mandatory for local teaching.
- Keep AI, whiteboard, Avatar, mathematics, and classroom modules separated.
- Use typed interfaces and validated structured actions.
- Do not allow LLMs to directly mutate classroom state.
- Do not introduce unnecessary microservices.
- Verify all dependencies and commercial licences.
- Benchmark before declaring hardware requirements.
- Preserve existing repository work.
- Do not create duplicate implementations.
- Document major architectural decisions.

### 11. Implementation Order
1. Tauri + React + TypeScript + Rust foundation.
2. SQLite local persistence.
3. Teacher Control View.
4. Student Presentation View.
5. SVG/Canvas Whiteboard.
6. Writing State Machine.
7. Python AI service integration.
8. Speech recognition and intent classification.
9. SymPy mathematics engine.
10. Three.js Avatar.
11. Session management.
12. WebRTC LAN viewing.
13. Remote SFU streaming.
14. B2C and B2B services.
15. Security, testing, and Windows release.

Before changing the existing architecture, inspect the repository and document the technical justification.

Do not blindly create every proposed service. Build the smallest architecture that can deliver the required functionality reliably.

The goal is a working, secure, maintainable Windows-first desktop application with genuine offline capability and browser-based student access.
