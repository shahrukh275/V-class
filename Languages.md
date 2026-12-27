V-Class এমনভাবে তৈরি করা উচিত, যাতে **৮ GB, ১৬ GB, ৩২ GB বা তার বেশি RAM এবং Intel Core i3, i5, i7, i9 অথবা সমমানের AMD Ryzen প্রসেসরযুক্ত Laptop ও Desktop-এ চলতে পারে।**

এক্ষেত্রে শুধু Programming Language বা Database নির্বাচন করলেই হবে না। Software Architecture, AI Model Management, Memory Management, Hardware Detection, Graphics Rendering এবং Installer—সবকিছু Hardware অনুযায়ী পরিবর্তনশীল হতে হবে।

আমার সুপারিশ হলো V-Class-এর জন্য একটি **Modular, Hybrid, Offline-First, Hardware-Adaptive Architecture** তৈরি করা।

# **১. V-Class-এর জন্য চূড়ান্ত Programming Language**

আমার মতে ৫টি Language যথেষ্ট। তবে সবগুলোকে মূল Application-এর মধ্যে সমানভাবে ব্যবহার করার প্রয়োজন নেই।

| Language   | প্রধান দায়িত্ব                                     | অগ্রাধিকার                |
| ---------- | -------------------------------------------------- | ------------------------- |
| TypeScript | Frontend, Dashboard, Student View, UI              | অপরিহার্য                 |
| Rust       | Desktop Core, Backend, Security, Database          | অপরিহার্য                 |
| C++        | High-performance Audio, Video, AI Native Libraries | নির্দিষ্ট কাজে            |
| Python     | AI, Machine Learning, Scientific Computing         | নির্দিষ্ট কাজে            |
| Go         | Remote Server, Cloud, Realtime Infrastructure      | ভবিষ্যৎ ও প্রয়োজন অনুযায়ী |

## **১.১ TypeScript — Frontend Development**

অপরিহার্য

V-Class-এর সব User Interface তৈরির জন্য TypeScript ব্যবহার করবেন।

**যেসব Module TypeScript দিয়ে তৈরি হবে:**

- Teacher Dashboard
- Student Dashboard
- Classroom Interface
- Virtual Classroom Controls
- Whiteboard Interface
- Avatar Controls
- Lesson Manager
- Course Manager
- Subject Manager
- Question Bank
- Quiz System
- Assignment System
- Student Management
- Voice Command Settings
- Custom Command Registry
- AI Model Manager
- Device Settings
- Performance Monitor
- Classroom Sharing Interface
- Reports and Analytics

**TypeScript-এর সঙ্গে ব্যবহার করবেন:**

- React — UI Framework
- Vite — Build Tool
- Zustand — State Management
- TanStack Query — Server/Data State
- React Hook Form — Forms
- Zod — Data Validation
- Tailwind CSS — Styling
- shadcn/ui — UI Components
- Radix UI — Accessible Components
- Framer Motion — UI Animation

React ও TypeScript দিয়ে Desktop-এর Teacher Interface এবং Browser-based Student Interface তৈরি করতে পারবেন।

## **১.২ Rust — Main Backend ও Core Engine**

অপরিহার্য

Rust হবে V-Class-এর প্রধান Core Programming Language।

**Rust দিয়ে তৈরি করবেন:**

1. Desktop Application Core
2. Local Backend
3. Classroom Management Engine
4. Whiteboard State Engine
5. Voice Command Validation
6. Database Management
7. Hardware Detection
8. Local Network Server
9. File Management
10. Authentication
11. Authorization
12. Background Task Manager
13. Offline Synchronization
14. Event Processing
15. Security System
16. Backup and Recovery
17. Application Update Manager
18. AI Runtime Integration

**Rust Technology:**

| Technology | ব্যবহার                  |
| ---------- | ------------------------ |
| Tauri 2    | Desktop Application      |
| Tokio      | Asynchronous Runtime     |
| Axum       | Local/Remote HTTP Server |
| Serde      | Data Serialization       |
| SQLx       | Database Access          |
| rusqlite   | SQLite Integration       |
| Tower      | Middleware               |
| Tracing    | Logging                  |
| Rayon      | CPU Parallel Processing  |
| Crossbeam  | Concurrency              |
| Reqwest    | HTTP Client              |
| Rustls     | TLS                      |
| Argon2     | Password Hashing         |

সব Technology একসঙ্গে ব্যবহার করার দরকার নেই। প্রয়োজন অনুযায়ী বেছে নিতে হবে। উদাহরণস্বরূপ, SQLite-এর জন্য SQLx অথবা rusqlite—একটি প্রধান Database Access Layer নির্বাচন করুন।

## **১.৩ C++ — High-Performance Native Processing**

নির্দিষ্ট কাজে অপরিহার্য

C++ ব্যবহার করবেন যেখানে Native Performance গুরুত্বপূর্ণ।

- Audio Processing
- Noise Cancellation
- Speech Processing
- Video Processing
- AI Model Inference-এর কিছু অংশ
- Computer Vision
- High-performance Mathematical Processing
- Native Graphics Libraries

প্রয়োজনীয় C++ Library-গুলো Rust-এর সঙ্গে FFI বা Native Interface দিয়ে যুক্ত করবেন।

শিক্ষককে আলাদা C++ Compiler বা Runtime ইনস্টল করতে হবে না।

## **১.৪ Python — AI এবং Scientific Computing**

নির্দিষ্ট কাজে

Python ব্যবহার করবেন:

- AI Model Evaluation
- Machine Learning
- Model Conversion
- Mathematical Symbolic Processing
- Scientific Computing
- Data Analysis
- Physics Simulation
- Chemistry Computation
- Biology Data Processing
- AI Research

প্রস্তাবিত Technology:

- PyTorch
- ONNX
- NumPy
- SciPy
- SymPy
- Pandas
- Scikit-learn
- Transformers
- FastAPI — প্রয়োজন হলে AI Sidecar-এর জন্য

**গুরুত্বপূর্ণ:** Python-কে শিক্ষক কম্পিউটারে আলাদাভাবে ইনস্টল করতে হবে না। Python প্রয়োজন এমন Module ব্যবহার করলে সেটি Packaged Runtime হিসেবে দিতে হবে। সম্ভব হলে Runtime-কে নির্বাচিত Native/ONNX Engine দিয়ে প্রতিস্থাপন করবেন।

## **১.৫ Go — Remote Cloud Infrastructure**

পরবর্তী পর্যায়

Go ব্যবহার করবেন যখন V-Class-এর Remote Classroom ও Cloud Services বড় হবে।

- Realtime Classroom Gateway
- Signaling Server
- Session Management
- Distributed Services
- Background Jobs
- Cloud API
- Institution Management
- Remote Collaboration

প্রাথমিক Local Desktop Application-এ Go বাধ্যতামূলক নয়।

# **২. Database Architecture**

V-Class-এর জন্য একটি Database যথেষ্ট নয়, কারণ Local Offline Classroom এবং Remote Internet Classroom-এর প্রয়োজন আলাদা।

আমি নিচের Database Architecture সুপারিশ করছি।

## **২.১ SQLite — Local Primary Database**

অপরিহার্য

প্রতিটি শিক্ষকের Desktop-এ SQLite থাকবে।

ব্যবহার করবেন:

- Teacher Profile
- Classroom
- Course
- Subject
- Curriculum
- Chapter
- Lesson
- Whiteboard Objects
- Board History
- Voice Commands
- Custom Commands
- Student Session Information
- Quiz
- Assignment
- Attendance
- Assessment
- Application Settings
- AI Model Metadata
- Local Activity Logs
- Sync Metadata

প্রযুক্তি:

- SQLite
- WAL Mode
- Foreign Keys
- Database Migrations
- FTS5
- SQLx অথবা rusqlite
- Database Backup
- Integrity Checking

SQLite ব্যবহার করার সুবিধা:

- আলাদা Database Server লাগবে না।
- Internet ছাড়াই কাজ করবে।
- RAM কম ব্যবহার করবে।
- Desktop Installer-এর সঙ্গে অন্তর্ভুক্ত করা যাবে।
- Backup ও Restore সহজ হবে।

**আমার সুপারিশ: SQLite হবে প্রতিটি শিক্ষকের Local Computer-এর Primary Database।**

## **২.২ PostgreSQL — Remote Primary Database**

Remote System-এর জন্য

PostgreSQL থাকবে V-Class-এর Remote Server-এ।

ব্যবহার করবেন:

- User Accounts
- Teacher Accounts
- Student Accounts
- Institution Accounts
- Remote Classroom Metadata
- Course Sharing
- Cloud Synchronization
- Subscription Management
- Institutional Reporting
- Remote Assessment
- Organization Management
- Access Control
- Multi-Tenant Data

প্রযুক্তি:

- PostgreSQL
- SQLx
- Database Migrations
- PostgreSQL Full-Text Search
- pgvector (প্রয়োজন হলে)

শিক্ষকের Desktop-এ PostgreSQL Server চালানোর প্রয়োজন নেই।

## **২.৩ Redis অথবা Valkey — Cache ও Realtime**

প্রয়োজন অনুযায়ী

ব্যবহার করবেন:

- Temporary Session
- Realtime Presence
- Distributed Cache
- Rate Limiting
- Temporary Classroom State
- Job Coordination

প্রাথমিক সংস্করণে Redis বাধ্যতামূলক নয়। Remote Infrastructure-এ প্রয়োজন হলে যুক্ত করবেন।

## **২.৪ Vector Database — AI Knowledge Search**

V-Class-এর AI যদি শিক্ষক দেওয়া PDF, বই, Notes এবং Documents থেকে তথ্য খুঁজে বের করে উত্তর দিতে পারে, তখন Vector Search কাজে আসবে।

আমার সুপারিশ:

- Local: SQLite FTS5 দিয়ে শুরু।
- Local Semantic Search: প্রয়োজন হলে sqlite-vec বা উপযুক্ত Embedding Index।
- Remote: PostgreSQL + pgvector।

শুরুতেই আলাদা Vector Database Server চালাবেন না।

## **২.৫ Object Storage**

PDF, Video, Audio, Image, Lesson Attachment এবং Recording-এর জন্য:

- Local filesystem — Desktop
- S3-compatible Object Storage — Remote

বড় Media File SQLite-এর মধ্যে সরাসরি সংরক্ষণ করবেন না।

## **Database-এর চূড়ান্ত সিদ্ধান্ত**

| Database              | ব্যবহার               | কোথায়         |
| --------------------- | --------------------- | ------------- |
| SQLite                | Local Classroom Data  | Teacher PC    |
| PostgreSQL            | Accounts ও Cloud Data | Remote Server |
| Redis/Valkey          | Cache ও Presence      | Remote Server |
| SQLite FTS5           | Local Search          | Teacher PC    |
| pgvector              | AI Semantic Search    | Remote Server |
| S3-compatible Storage | Media Files           | Local/Cloud   |

# **৩. Desktop Application Technology**

প্রস্তাবিত: Tauri 2

V-Class-এর Desktop Framework হিসেবে Tauri 2 + Rust + React + TypeScript ব্যবহার করুন।

এতে থাকবে:

- Desktop Window
- Native File Access
- Microphone Integration
- Camera Integration
- Local Database
- Hardware Detection
- Local Network Server
- Application Notifications
- Installer
- Auto Update
- System Tray
- Secure IPC
- Background Tasks

### **Frontend Stack**

| Technology     | দায়িত্ব           |
| -------------- | ----------------- |
| React          | UI                |
| TypeScript     | Application Logic |
| Vite           | Build             |
| Tailwind CSS   | Styling           |
| shadcn/ui      | UI Components     |
| Zustand        | UI State          |
| TanStack Query | Remote Data       |
| Zod            | Validation        |

### **Backend Stack**

| Technology    | দায়িত্ব             |
| ------------- | ------------------- |
| Rust          | Main Core           |
| Tauri 2       | Desktop Integration |
| Tokio         | Async Tasks         |
| Axum          | HTTP Services       |
| SQLx/rusqlite | Database            |
| Serde         | Serialization       |
| Tracing       | Logs                |

Tauri Windows-এ WebView2 ব্যবহার করে। আপনার Built-in Requirement পূরণ করতে Windows Installer-এ WebView2 Runtime-এর প্রয়োজনীয় ব্যবস্থা থাকতে হবে। আগে থেকে ইনস্টল আছে ধরে নেওয়া যাবে না।

# **৪. AI, Machine Learning ও Speech Technology**

V-Class-এর AI System-কে কয়েকটি পৃথক Engine-এ ভাগ করুন।

## **৪.১ AI Runtime**

প্রস্তাবিত:

- ONNX Runtime
- whisper.cpp
- Sherpa-ONNX
- OpenVINO
- DirectML
- PyTorch — Development/Optional AI Modules

সবগুলো একসঙ্গে বাধ্যতামূলক নয়। Hardware ও Model Compatibility অনুযায়ী নির্বাচন করবেন।

## **৪.২ Speech Recognition — ASR**

শিক্ষকের কথা থেকে লেখা ও Command তৈরি করতে:

- Whisper.cpp
- Sherpa-ONNX
- IndicConformer — Bengali Performance যাচাই করে
- Silero VAD
- WebRTC Audio Processing

সমর্থন করতে হবে:

- Bengali
- English
- Bengali-English Mixed Speech
- Mathematical Terms
- Subject-Specific Terminology
- Natural Teacher Commands

ASR Model নির্বাচন করার আগে ৮ GB, ১৬ GB এবং ৩২ GB Hardware-এ Benchmark করতে হবে।

## **৪.৩ Natural Language Processing**

ব্যবহার করবেন:

- Bengali Text Normalization
- English Text Normalization
- Intent Classification
- Entity Recognition
- Context Management
- Command Validation
- Subject Vocabulary
- Custom Command Registry

Voice Command-এর জন্য বড় LLM ব্যবহার না করে Lightweight Intent Engine ব্যবহার করবেন।

## **৪.৪ LLM — Large Language Model**

LLM ব্যবহার করবেন:

- Lesson Preparation
- Lesson Explanation
- Question Generation
- Document Understanding
- Summarization
- Teaching Suggestions
- Content Generation
- Language Assistance

LLM-এর প্রস্তাবিত উত্তর বা Action অবশ্যই Backend Validate করবে।

## **৪.৫ Text-to-Speech**

ব্যবহার করবেন:

- Bengali-capable TTS
- English TTS
- ONNX Runtime
- Audio Streaming
- Viseme Generation
- Lip Synchronization

বাংলা TTS-এর Model Quality, License এবং Performance যাচাই করে নির্বাচন করতে হবে।

# **৫. Whiteboard Technology**

Whiteboard হবে V-Class-এর অন্যতম প্রধান Module।

| Technology      | কাজ                         |
| --------------- | --------------------------- |
| HTML Canvas     | Fast Drawing                |
| SVG             | Vector Graphics             |
| Konva.js        | Interactive Objects         |
| KaTeX           | Math Formula                |
| MathLive        | Math Input                  |
| PDF.js          | PDF Viewing                 |
| Plotly.js       | Charts                      |
| Web Workers     | Background Processing       |
| OffscreenCanvas | Supported Browser Rendering |

Whiteboard-এ থাকবে:

- Handwriting
- Text
- Bengali/English
- Mathematics
- Equations
- Shapes
- Geometry
- Diagrams
- Graphs
- Tables
- Number Lines
- Image Import
- PDF Import
- Undo/Redo
- Object Editing
- Object Selection
- Progressive Animation
- Save/Restore
- History and Replay

Whiteboard-এর জন্য Object-based Architecture তৈরি করবেন। প্রতিটি Object-এর Stable ID থাকবে।

# **৬. Virtual Avatar ও Animation Technology**

প্রথমে Lightweight 2D Avatar এবং পরে 3D Avatar তৈরি করবেন।

| Technology        | ব্যবহার               |
| ----------------- | --------------------- |
| SVG               | 2D Avatar             |
| CSS Animation     | Lightweight Animation |
| Three.js          | 3D Rendering          |
| React Three Fiber | React Integration     |
| Blender           | 3D Asset Creation     |
| GLTF/GLB          | 3D Model Format       |
| Animation Mixer   | Character Animation   |
| Morph Targets     | Facial Animation      |
| Visemes           | Lip Sync              |
| IK                | Character Movement    |

Avatar Features:

- Standing
- Walking
- Moving
- Turning
- Pointing
- Writing
- Speaking
- Listening
- Looking at Board
- Looking at Students
- Hand Gestures
- Facial Expressions
- Lip Sync

Integrated Graphics-এ স্বয়ংক্রিয়ভাবে Lightweight Rendering Mode চালু করতে হবে।

# **৭. Mathematics ও Science Technology**

V-Class সব বিষয়ের জন্য হলেও Mathematics এবং Science-এর জন্য আলাদা Engine থাকবে।

| Technology | ব্যবহার                |
| ---------- | ---------------------- |
| Rust       | Core Calculation       |
| SymPy      | Symbolic Mathematics   |
| NumPy      | Numerical Computation  |
| SciPy      | Scientific Computation |
| KaTeX      | Formula Rendering      |
| MathLive   | Math Input             |
| Plotly     | Graph                  |
| SVG        | Diagrams               |
| Three.js   | 3D Visualization       |

## **Subject-specific Modules**

**Physics:**

- Motion Simulation
- Force Diagrams
- Electricity
- Waves
- Optics
- Mechanics

**Chemistry:**

- Chemical Equations
- Molecular Structures
- Periodic Table
- Reaction Visualization

**Biology:**

- Cell Diagrams
- Anatomy Models
- Biological Processes
- Interactive Labels

**Engineering:**

- Circuit Diagrams
- CAD-style Drawings
- Mechanical Components
- Technical Diagrams

**Computer Science:**

- Code Editor
- Code Execution Sandbox
- Algorithm Visualization
- Data Structure Visualization
- Flowcharts

এগুলো একসঙ্গে তৈরি না করে Subject Plugin Architecture-এর মাধ্যমে ধাপে ধাপে বাস্তবায়ন করবেন।

# **৮. Networking ও Communication Technology**

V-Class-এ দুই ধরনের Classroom Mode থাকবে।

## **৮.১ Local Network Classroom**

একই Wi-Fi বা LAN-এ শিক্ষক ও শিক্ষার্থী যুক্ত হলে:

- Local HTTP Server
- WebSocket
- QR Code
- Local IP Discovery
- Student Browser View
- Board Synchronization

Internet ছাড়াই কাজ করবে, যদি Local Network সচল থাকে।

## **৮.২ Remote Internet Classroom**

শিক্ষক ও শিক্ষার্থী ভিন্ন নেটওয়ার্কে থাকলে:

- WebRTC
- WebSocket
- STUN
- TURN
- Secure Signaling
- Media Relay
- Adaptive Streaming
- Reconnection

Remote Class-এর জন্য Internet ও প্রয়োজনীয় Network Infrastructure লাগবে।

## **৮.৩ Communication Protocol**

| Protocol      | ব্যবহার                              |
| ------------- | ------------------------------------ |
| HTTP/HTTPS    | API                                  |
| WebSocket/WSS | Classroom Events                     |
| WebRTC        | Audio/Video                          |
| RTP/SRTP      | Media Transport                      |
| STUN          | NAT Discovery                        |
| TURN          | Media Relay                          |
| gRPC          | প্রয়োজন হলে Internal/Remote Services |

# **৯. Security Technology**

V-Class-এ Teacher, Student এবং Institution Admin-এর Access আলাদা রাখতে হবে।

| Technology           | দায়িত্ব                |
| -------------------- | ---------------------- |
| Argon2id             | Password Hashing       |
| TLS 1.3              | Secure Communication   |
| WSS                  | Secure WebSocket       |
| DTLS-SRTP            | WebRTC Media Security  |
| RBAC                 | Role Permissions       |
| ABAC                 | Contextual Permissions |
| OS Secure Storage    | Secret Management      |
| SQL Parameterization | Database Protection    |
| Audit Logging        | Activity Tracking      |

আরও প্রয়োজন:

- Secure Authentication
- Session Expiry
- Refresh Token Rotation
- Secure File Handling
- Permission Validation
- Data Encryption
- Backup Encryption
- Dependency Scanning
- Secret Scanning
- Software Bill of Materials
- Privacy and Consent Management

# **১০. Hardware Compatibility: 8 GB, 16 GB, 32 GB ও তার বেশি**

এটি আপনার প্রশ্নের সবচেয়ে গুরুত্বপূর্ণ অংশ।

শুধু RAM বেশি হলেই Software দ্রুত চলবে না। CPU Generation, CPU Core, SSD, GPU, GPU Memory, Driver এবং Model Size-ও গুরুত্বপূর্ণ।

সুতরাং V-Class-এ একটি **Automatic Hardware Detection & Adaptive Performance Engine** থাকতে হবে।

## **১০.১ Hardware Profile**

| Hardware                  | Performance Profile |
| ------------------------- | ------------------- |
| 8 GB RAM + Core i3        | Low Resource        |
| 8 GB RAM + Core i5        | Low/Balanced        |
| 16 GB RAM + Core i3       | Balanced            |
| 16 GB RAM + Core i5/i7    | Balanced/High       |
| 32 GB RAM + Core i5/i7/i9 | High Performance    |
| 64 GB+ RAM + Powerful GPU | Advanced AI         |

এগুলো প্রাথমিক প্রোফাইল। CPU Generation, GPU ও বাস্তব Benchmark অনুযায়ী চূড়ান্ত সিদ্ধান্ত নিতে হবে।

## **১০.২ 8 GB RAM Profile**

Minimum Target Profile

সমর্থন করতে হবে:

- Desktop Application
- Teacher Dashboard
- Local Database
- Digital Whiteboard
- Basic 2D Avatar
- Basic Mathematics
- Basic Diagrams
- Local Classroom
- Small Quantized Speech Model
- Lightweight AI Assistance
- Student Browser Sharing over LAN

সীমাবদ্ধতা:

- বড় LLM একসঙ্গে চালানো যাবে না।
- Advanced 3D Rendering সীমিত থাকবে।
- একাধিক বড় AI Model একসঙ্গে লোড করা যাবে না।
- CPU-ভিত্তিক Speech Recognition-এর জন্য Lightweight Model নির্বাচন করতে হবে।

## **১০.৩ 16 GB RAM Profile**

Recommended Standard Profile

সমর্থন:

- সব 8 GB Profile Features
- Better Bengali Speech Recognition
- Better AI Model Options
- More Whiteboard Objects
- More Complex Diagrams
- Improved Avatar
- TTS + ASR Scheduling
- More Concurrent Classroom Tasks
- Medium AI Model, যদি CPU/GPU উপযুক্ত হয়
- Advanced Teaching Tools

## **১০.৪ 32 GB RAM Profile**

Advanced Profile

সমর্থন:

- Larger Quantized LLMs
- Advanced Speech Models
- More AI Tasks
- Complex Scientific Visualization
- Advanced 3D Avatar
- Multiple Background Tasks
- Large Lesson Libraries
- Larger Documents
- More Complex Mathematical Processing

তবে 32 GB RAM থাকলেই বড় Model দ্রুত চলবে না। CPU ও GPU-র ক্ষমতাও প্রয়োজন।

## **১০.৫ 64 GB বা তার বেশি**

Advanced Profile:

- Larger Local AI Models
- More Concurrent AI Tasks
- Advanced 3D Simulation
- Large Dataset Processing
- Complex Engineering Visualization
- More Intensive Scientific Computing

এক্ষেত্রেও GPU VRAM এবং Model Compatibility যাচাই করতে হবে।

# **১১. CPU ও GPU Compatibility**

V-Class শুধু Core i3/i5-এর জন্য নয়, বরং সমর্থিত Windows x64 Laptop ও Desktop-এর জন্য তৈরি করতে হবে।

## **CPU Support**

- Intel Core i3
- Intel Core i5
- Intel Core i7
- Intel Core i9
- AMD Ryzen 3
- AMD Ryzen 5
- AMD Ryzen 7
- AMD Ryzen 9
- Supported Intel/AMD Mobile CPUs
- Supported Desktop CPUs

শুধু CPU নাম দেখে Compatibility নির্ধারণ করবেন না।

প্রয়োজনীয় বিষয়:

- CPU Architecture
- Instruction Set
- Core Count
- Thread Count
- Clock Performance
- Thermal Throttling
- Available RAM

AVX2 বা অন্য কোনো CPU Instruction বাধ্যতামূলক করার আগে Compatibility Check করতে হবে। পুরোনো CPU-তে fallback implementation থাকতে হবে।

## **GPU Support**

- Intel Integrated Graphics
- Intel Arc
- AMD Radeon Integrated Graphics
- AMD Radeon Dedicated GPU
- NVIDIA GeForce
- NVIDIA Professional GPUs

GPU Acceleration-এর জন্য:

- Direct3D 11/12
- DirectML
- Vulkan
- OpenGL
- OpenVINO
- CUDA — NVIDIA সমর্থিত GPU-তে
- ONNX Runtime Execution Providers

**GPU না থাকলেও V-Class-এর মূল Classroom, Whiteboard, Local Database এবং Basic AI Features কাজ করতে হবে।**

CUDA বাধ্যতামূলক করবেন না।

# **১২. Automatic Hardware Detection Engine**

V-Class প্রথমবার চালু হলে Hardware Detection করবে।

নির্ণয় করবে:

1. CPU Brand
2. CPU Model
3. CPU Generation
4. CPU Cores
5. CPU Threads
6. RAM Total
7. RAM Available
8. GPU Model
9. GPU Memory
10. Graphics API Support
11. Storage Capacity
12. Free Disk Space
13. Microphone
14. Speaker
15. Camera
16. Operating System
17. Runtime Compatibility
18. Network Availability

এরপর স্বয়ংক্রিয়ভাবে Performance Profile নির্বাচন করবে।

### **Performance Profile-এর আচরণ**

| Feature            | 8 GB              | 16 GB                | 32 GB+               |
| ------------------ | ----------------- | -------------------- | -------------------- |
| Whiteboard         | Full Basic        | Full                 | Full                 |
| 2D Avatar          | Full              | Full                 | Full                 |
| 3D Avatar          | Limited           | Medium               | Advanced             |
| ASR                | Small Model       | Better Model Options | Larger Model Options |
| TTS                | Lightweight       | Standard             | Advanced             |
| Local Math         | Full Supported    | Full Supported       | Full Supported       |
| Basic Graph        | Full              | Full                 | Full                 |
| Complex Simulation | Limited           | Medium               | Advanced             |
| Local Classroom    | Full              | Full                 | Full                 |
| Remote Classroom   | Network-dependent | Network-dependent    | Network-dependent    |
| LLM                | Small/Optional    | Medium/Optional      | Larger/Optional      |

এখানে Full মানে ঐ Profile-এর জন্য সমর্থিত কাজ; সব AI Model সব Hardware-এ চলবে—এমন প্রতিশ্রুতি নয়।

# **১৩. RAM Management ও AI Model Management**

V-Class-এর মধ্যে নিজস্ব Resource Manager তৈরি করবেন।

এর দায়িত্ব:

- Available RAM Monitoring
- Model Loading
- Model Unloading
- Model Quantization Selection
- CPU/GPU Provider Selection
- Background Task Scheduling
- Memory Pressure Detection
- Automatic Performance Adjustment
- Low Memory Warning
- Crash Recovery

উদাহরণ:

8 GB RAM কম্পিউটারে:

- Whiteboard চালু।
- Teacher UI চালু।
- Local Database চালু।
- Speech Model প্রয়োজন হলে লোড।
- Speech Task শেষ হলে Model Unload বা Memory Release।
- TTS চালু হলে অপ্রয়োজনীয় Model বন্ধ।
- Heavy Avatar Rendering বন্ধ।

এভাবে Application ব্যবহারকারীর Hardware অনুযায়ী নিজের Resource Usage নিয়ন্ত্রণ করবে।

# **১৪. Installer ও Built-in Software Architecture**

আপনার শর্ত পূরণ করার জন্য Installer-কে সম্পূর্ণ স্বয়ংসম্পূর্ণ করতে হবে।

প্রস্তাবিত:

- Tauri 2
- Rust
- Bundled WebView2 Runtime Strategy
- SQLite
- Native AI Libraries
- ONNX Runtime
- Bundled Fonts
- Application Assets
- Model Manager
- Offline Installation Support
- Windows x64 Installer
- Code Signing
- Automatic Update
- Application Repair

Final Installer:

`V-Class-Setup-x64.exe`

শিক্ষককে আলাদাভাবে ইনস্টল করতে হবে না:

- Node.js
- npm
- Python
- Rust
- C++
- PostgreSQL
- SQLite
- Redis
- Browser
- AI Runtime
- Speech Engine
- Font
- Whiteboard Software

Optional বড় AI Model-এর জন্য V-Class-এর নিজস্ব Model Manager থাকবে। Internet না থাকলেও Core Classroom চালানো যাবে।

**একটি বাস্তব সীমাবদ্ধতা:** সব মডেল ও সব Optional Asset একটি ছোট Installer-এর মধ্যে রাখা সম্ভব নাও হতে পারে। তাই Core Installer এবং Optional Model Packs—এই দুই স্তর ব্যবহার করুন। শিক্ষক কোনো মডেল ম্যানুয়ালি কনফিগার করবেন না।

# **১৫. Development, Testing ও CI/CD Technology**

| Technology     | ব্যবহার                                       |
| -------------- | --------------------------------------------- |
| Git            | Version Control                               |
| GitHub         | Repository                                    |
| GitHub Actions | CI/CD                                         |
| Vitest         | Frontend Tests                                |
| Playwright     | UI/E2E Tests                                  |
| Cargo Test     | Rust Tests                                    |
| Clippy         | Rust Lint                                     |
| ESLint         | TypeScript Lint                               |
| Prettier       | Formatting                                    |
| CodeQL         | Security Analysis                             |
| Dependabot     | Dependency Updates                            |
| Trivy          | Container/Dependency Scanning যেখানে প্রযোজ্য |
| SBOM Tools     | Software Inventory                            |

Automated Testing ছাড়া কোনো Feature Complete ঘোষণা করবেন না।

# **১৬. সম্পূর্ণ Technology Stack-এর চূড়ান্ত তালিকা**

এখানে আমার সুপারিশ করা সব Technology এক জায়গায় দেওয়া হলো।

| বিভাগ                    | Technology                       |
| ------------------------ | -------------------------------- |
| Main Language            | TypeScript, Rust                 |
| Native Performance       | C++                              |
| AI/Scientific Modules    | Python                           |
| Cloud Services           | Go                               |
| Frontend                 | React                            |
| Build Tool               | Vite                             |
| Desktop                  | Tauri 2                          |
| UI Styling               | Tailwind CSS                     |
| UI Components            | shadcn/ui                        |
| State Management         | Zustand                          |
| Data Fetching            | TanStack Query                   |
| Validation               | Zod                              |
| Local Database           | SQLite                           |
| Remote Database          | PostgreSQL                       |
| Cache                    | Redis/Valkey                     |
| Local Search             | SQLite FTS5                      |
| Vector Search            | sqlite-vec / pgvector            |
| Local Storage            | Filesystem                       |
| Remote Storage           | S3-compatible                    |
| Backend Runtime          | Rust + Tokio                     |
| HTTP Server              | Axum                             |
| API                      | REST                             |
| Realtime Events          | WebSocket                        |
| Media                    | WebRTC                           |
| Audio Codec              | Opus                             |
| Video Codec              | VP8/H.264                        |
| Speech Recognition       | Whisper.cpp / Sherpa-ONNX        |
| Indic Speech             | IndicConformer Evaluation        |
| Voice Activity Detection | Silero VAD                       |
| AI Runtime               | ONNX Runtime                     |
| Intel AI Optimization    | OpenVINO                         |
| Windows GPU AI           | DirectML                         |
| NVIDIA AI                | CUDA                             |
| Mathematical Engine      | Rust + SymPy                     |
| Scientific Computing     | NumPy + SciPy                    |
| Formula Rendering        | KaTeX                            |
| Equation Input           | MathLive                         |
| Whiteboard               | Canvas + SVG + Konva             |
| PDF Rendering            | PDF.js                           |
| Graph                    | Plotly                           |
| 2D Avatar                | SVG + CSS                        |
| 3D Avatar                | Three.js                         |
| 3D Asset                 | Blender + GLB                    |
| Animation                | Animation Mixer                  |
| Authentication           | Argon2id + Secure Sessions       |
| Testing                  | Vitest + Playwright + Cargo Test |
| CI/CD                    | GitHub Actions                   |
| Installer                | Windows x64 Installer            |
| Logging                  | Tracing                          |
| Monitoring               | OpenTelemetry where useful       |

# **১৭. Hardware অনুযায়ী Architecture**

একই V-Class Application সব Hardware-এ থাকবে। শুধু Runtime Configuration ও Model Selection বদলাবে।

| Layer            | 8 GB           | 16 GB           | 32 GB+          |
| ---------------- | -------------- | --------------- | --------------- |
| Desktop Core     | একই            | একই             | একই             |
| Frontend         | একই            | একই             | একই             |
| Database         | SQLite         | SQLite          | SQLite          |
| Whiteboard       | Lightweight    | Standard        | Advanced        |
| Avatar           | 2D First       | 2D/3D           | Advanced 3D     |
| Speech Model     | Small          | Medium Options  | Larger Options  |
| LLM              | Optional Small | Optional Medium | Optional Larger |
| GPU              | Optional       | Optional        | Optional        |
| Background Tasks | Strict Limit   | Balanced        | More Concurrent |
| Rendering        | Lightweight    | Balanced        | Advanced        |

এতে আলাদা ৮ GB, ১৬ GB ও ৩২ GB Software তৈরি করতে হবে না। একটি Installer ও একটি Codebase দিয়েই সব সমর্থিত Hardware-এর জন্য Adaptive Mode তৈরি করবেন।

# **১৮. Minimum System Requirements ও Compatibility Policy**

আপনার লক্ষ্য সব i3/i5+ Desktop ও Laptop সমর্থন করা হলেও সব প্রজন্মের Core i3/i5 সমান নয়। পুরোনো CPU, 32-bit OS, কম Disk Space, অসমর্থিত Instruction Set বা পুরোনো Graphics Driver-এর কারণে সীমাবদ্ধতা হতে পারে।

তাই নিম্নলিখিত Compatibility Policy রাখুন:

| বিষয়            | নীতিমালা                             |
| --------------- | ------------------------------------ |
| OS              | Supported Windows 10/11 x64 versions |
| RAM             | 8 GB minimum target                  |
| RAM Recommended | 16 GB                                |
| RAM Advanced    | 32 GB+                               |
| CPU             | Supported Intel/AMD x64              |
| GPU             | Integrated GPU-সহ GPU optional       |
| Storage         | SSD recommended                      |
| Internet        | Core Local Class-এর জন্য optional    |
| Microphone      | Voice Features-এর জন্য প্রয়োজন       |
| Camera          | Optional                             |
| Dedicated GPU   | প্রয়োজন নেই                          |

Windows 10-এর সাধারণ Microsoft Support ২০২৫ সালের অক্টোবরে শেষ হয়েছে। তাই নতুন Release-এ Windows 11-কে প্রধান Target করুন; Windows 10-এর ক্ষেত্রে নির্দিষ্ট Supported Version, Extended Security Updates এবং প্রয়োজনীয় Runtime Compatibility যাচাই করে সমর্থন নির্ধারণ করুন।

**সব Core i3/i5-এ একই AI Performance নিশ্চিত করা সম্ভব নয়।** কিন্তু সমর্থিত Windows x64 Hardware-এ মূল Desktop Application, Whiteboard, Local Database এবং Basic Classroom চালানোর লক্ষ্য রাখতে হবে। পুরোনো Hardware-এ AI ও Graphics Features সীমিত হতে পারে।

# **১৯. আমার Final Architecture Recommendation**

এই Stack-টি নির্বাচন করুন

**Core Application**

- TypeScript
- React
- Tauri 2
- Rust
- SQLite

**AI System**

- ONNX Runtime
- Whisper.cpp / Sherpa-ONNX
- Bengali-capable Speech Models
- Optional Local LLM
- Python only where necessary

**Whiteboard & Graphics**

- Canvas
- SVG
- Konva
- KaTeX
- MathLive
- Plotly

**Avatar**

- SVG + CSS for low-end
- Three.js for advanced 3D

**Realtime Classroom**

- WebSocket
- WebRTC
- STUN/TURN

**Cloud**

- Go or Rust
- PostgreSQL
- Redis/Valkey if needed
- S3-compatible Object Storage

**Security**

- Argon2id
- TLS
- RBAC
- Secure Storage
- Audit Logs

**Deployment**

- One self-contained Windows Installer
- Built-in runtime
- Built-in local database
- Bundled native dependencies
- Automatic hardware detection
- Adaptive AI Model Manager

# **২০. AI Coding Agent-কে দেওয়ার জন্য চূড়ান্ত নির্দেশনা**

নিচের অংশটি আপনার V-Class Ultimate Master Prompt-এর সঙ্গে যুক্ত করুন।

```plaintext
TECHNOLOGY STACK AND UNIVERSAL HARDWARE COMPATIBILITY REQUIREMENTS

Build V-Class using a modular, offline-first, hardware-adaptive
architecture.

Primary programming languages:
- TypeScript for frontend and classroom interfaces.
- Rust for desktop core, backend, security, local services,
  database integration, and performance-critical logic.
- C++ for selected native audio, speech, and media components.
- Python only for AI/scientific modules that genuinely require it.
- Go for future remote infrastructure where justified.

Primary desktop stack:
- Tauri 2
- React
- TypeScript
- Vite
- Rust
- Tokio
- Axum
- Serde

Database architecture:
- SQLite as the local primary database.
- PostgreSQL as the remote/cloud primary database.
- Redis or Valkey only when remote caching and coordination
  genuinely require it.
- SQLite FTS5 for local search.
- pgvector for remote semantic search when required.
- S3-compatible storage for remote media.

AI and speech:
- Evaluate ONNX Runtime, Whisper.cpp, Sherpa-ONNX,
  IndicConformer, OpenVINO and DirectML.
- Verify Bengali speech recognition accuracy.
- Provide CPU-only execution.
- Support optional GPU acceleration.
- Never require CUDA.
- Use model quantization and lazy loading.
- Never load unnecessary AI models simultaneously.

Whiteboard:
- Canvas
- SVG
- Konva
- KaTeX
- MathLive
- PDF.js
- Plotly

Avatar:
- Lightweight 2D avatar for low-resource systems.
- Three.js and GLB/GLTF for optional advanced 3D.

Networking:
- WebSocket for classroom state and events.
- WebRTC for realtime audio/video.
- STUN/TURN for remote connectivity.
- Local LAN mode must work without internet.

Hardware targets:
- 8 GB RAM.
- 16 GB RAM.
- 32 GB RAM.
- 64 GB RAM and above.
- Intel Core i3/i5/i7/i9.
- AMD Ryzen 3/5/7/9.
- Intel Integrated Graphics.
- AMD Integrated/Dedicated Graphics.
- NVIDIA GPUs.

Implement automatic hardware detection and adaptive
performance profiles.

The same application and installer must adapt to different
hardware configurations.

Do not create separate application editions for different
RAM sizes.

The core classroom, whiteboard, local database, lesson
management, and basic teaching features must remain usable
without a dedicated GPU or cloud AI.

Package all required runtimes, libraries, fonts, local
database components, and selected model assets inside
the V-Class installation.

Teachers must not separately install Node.js, Python,
Rust, C++, PostgreSQL, SQLite, Redis, browsers, AI
runtimes, speech engines, or developer tools.

Use a self-contained Windows installer and verify it on
clean Windows test environments.

Do not claim support for every Intel Core i3/i5 generation
without compatibility testing.

Test 8 GB, 16 GB and 32 GB+ hardware profiles separately.

Record actual CPU, RAM, GPU, memory usage, startup time,
frame rate, speech recognition latency and classroom
stability.

Never invent benchmark results.

Prioritize reliability, low memory consumption, security,
offline operation, maintainability and teacher usability.
```

**আমার শেষ পরামর্শ:** V-Class-এর জন্য সবচেয়ে গুরুত্বপূর্ণ সিদ্ধান্ত হচ্ছে একটি Codebase, একটি Desktop Application এবং একটি Installer রাখা; Hardware অনুযায়ী শুধু AI Model, Graphics Quality ও Background Processing পরিবর্তন করা। এতে ৮ GB RAM-এর সাধারণ Laptop থেকে ৩২ GB বা তার বেশি RAM-এর শক্তিশালী Desktop পর্যন্ত একই সফটওয়্যার ব্যবহার করা যাবে।
