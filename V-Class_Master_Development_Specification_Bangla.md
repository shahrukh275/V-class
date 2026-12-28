# V-Class --- সম্পূর্ণ Software Development, Gap Analysis ও Production-Ready Execution Plan

**Repository:** https://github.com/shahrukh275/V-class\
**প্রস্তুতির তারিখ:** ২৮ ডিসেম্বর ২০২৬\
**উদ্দেশ্য:** V-Class-কে বর্তমান আংশিক-বাস্তবায়িত অবস্থান থেকে একটি
নির্ভরযোগ্য, সম্পূর্ণ কার্যকর, শিক্ষক-নিয়ন্ত্রিত, বহু-বিষয়ভিত্তিক Virtual Classroom
Software-এ উন্নীত করার জন্য একক Master Development Specification।

> **গুরুত্বপূর্ণ:** এই নথি repository audit-এর ভিত্তিতে তৈরি। কোনো feature-এর
> source code বা unit test থাকা মানেই সেটি বাস্তব ব্যবহারকারীর কাছে সম্পূর্ণ
> কাজ করে---এমন নয়। প্রতিটি feature-কে নির্ধারিত acceptance test, বাস্তব
> ডিভাইস পরীক্ষা, নিরাপত্তা পরীক্ষা এবং release verification পাস করতে হবে।
> "Production Ready" ঘোষণা করা যাবে কেবল প্রমাণসহ।

------------------------------------------------------------------------

## 1. V-Class-এর চূড়ান্ত লক্ষ্য

V-Class হবে একটি পূর্ণাঙ্গ Virtual Classroom Platform, যেখানে একজন শিক্ষক
অনলাইনে বা স্থানীয় নেটওয়ার্কে শিক্ষার্থীদের পড়াতে পারবেন। শিক্ষক বোর্ডে
লিখবেন, আঁকবেন, গণিত/বৈজ্ঞানিক সূত্র দেখাবেন, PDF ও ছবি ব্যবহার করবেন, নিজের
কণ্ঠে AI-কে নিয়ন্ত্রণ করবেন এবং শিক্ষার্থীরা অনুমোদিত কনটেন্ট দেখতে, প্রশ্ন করতে,
কাজ জমা দিতে ও মূল্যায়নে অংশ নিতে পারবে।

### 1.1 বাজার ও ব্যবহার মডেল

-   প্রথম পর্যায়: বাংলাদেশ-কেন্দ্রিক B2C --- একজন শিক্ষক নিজে ক্লাস নেবেন,
    শিক্ষার্থীরা যোগ দেবে।
-   পরবর্তী পর্যায়: প্রয়োজন অনুযায়ী B2B --- স্কুল, কলেজ, কোচিং সেন্টার ও শিক্ষা
    প্রতিষ্ঠানের জন্য প্রতিষ্ঠানভিত্তিক সুবিধা।
-   বাংলা হবে প্রধান ভাষা; ইংরেজি UI ও কনটেন্টও সমর্থিত হবে।
-   কম ক্ষমতার কম্পিউটারেও মৌলিক ক্লাস চালানোর ব্যবস্থা থাকবে।
-   উচ্চ ক্ষমতার কম্পিউটারে AI, 3D avatar, উন্নত ভিডিও ও অতিরিক্ত সুবিধা চালু
    করা যাবে।
-   শিক্ষকের অনুমতি ছাড়া AI বোর্ডে নিজে থেকে কোনো লেখা/সমাধান যোগ করবে না।

### 1.2 সব বিষয়ের লক্ষ্য

দীর্ঘমেয়াদি বিষয়ভিত্তিক কাভারেজ:

-   গণিত: সাধারণ গণিত, উচ্চতর গণিত, বিশ্ববিদ্যালয়-প্রস্তুতি ও প্রয়োজনে উন্নত
    গণিত।
-   বিজ্ঞান: পদার্থবিজ্ঞান, রসায়ন, জীববিজ্ঞান, পরিবেশবিজ্ঞান।
-   প্রকৌশল: গণিত, পদার্থ, সার্কিট, মেকানিক্যাল, সিভিল, কম্পিউটার ও অন্যান্য
    প্রকৌশল শাখার পাঠ।
-   মেডিকেল/স্বাস্থ্যবিজ্ঞান: জীববিজ্ঞান, অ্যানাটমি, ফিজিওলজি ও অন্যান্য
    শিক্ষামূলক বিষয়; ক্লিনিক্যাল সিদ্ধান্তের বিকল্প নয়।
-   কমার্স: হিসাববিজ্ঞান, ফিন্যান্স, অর্থনীতি, ব্যবসায় শিক্ষা।
-   Arts/Humanities: বাংলা, ইংরেজি, ইতিহাস, ভূগোল, সমাজবিজ্ঞান, দর্শন ও
    সংশ্লিষ্ট বিষয়।
-   Computer Science: প্রোগ্রামিং, অ্যালগরিদম, ডেটাবেস, নেটওয়ার্কিং ও
    সফটওয়্যার ইঞ্জিনিয়ারিং।

**বর্তমান বাস্তবতা:** repository-তে গণিত ও whiteboard-কেন্দ্রিক ভিত্তি আছে।
উপরোক্ত সব বিষয়ের পূর্ণাঙ্গ কনটেন্ট/টুলস তৈরি হয়েছে---এমন দাবি করা যাবে না।
প্রতিটি বিষয় আলাদা module হিসেবে তৈরি ও যাচাই করতে হবে।

------------------------------------------------------------------------

## 2. বর্তমান Repository Audit-এর সারাংশ

Repository: `shahrukh275/V-class`\
প্রধান branch: `main`\
Audit-এ ৫৩টি Markdown নথি এবং Rust, Go, TypeScript/JavaScript,
Python-ভিত্তিক কোড/সার্ভিসের উপস্থিতি দেখা হয়েছে। Repository-র
documentation, source/configuration ও test-status একসঙ্গে বিবেচনা করা
হয়েছে।

### 2.1 কোড/প্রকল্পে উপস্থিত বা আংশিক বাস্তবায়িত

  -----------------------------------------------------------------------
  Feature                 Audit-এ পাওয়া অবস্থা     কী যাচাই বাকি
  ----------------------- ----------------------- -----------------------
  Teacher Dashboard       বাস্তবায়িত ভিত্তি আছে     পূর্ণ user journey ও
                                                  browser matrix

  Student View            read-only view আছে      বাস্তব class join,
                                                  permissions, load

  বাংলা/ইংরেজি UI         ভিত্তি আছে               সব screen-এ অনুবাদ ও
                                                  layout

  Mathematics command     বাংলা/ইংরেজি ভিত্তি আছে  পূর্ণ syllabus ও edge
  handling                                        cases

  Whiteboard engine       আছে                     দীর্ঘ session,
                                                  concurrent update,
                                                  recovery

  Drawing, line, circle,  আছে                     touch/stylus এবং
  shapes                                          precision

  KaTeX equation          আছে                     জটিল সূত্র ও বাংলা/ইংরেজি
  rendering                                       মিশ্রণ

  Progressive board       আছে                     timing, pause/resume,
  animation                                       accessibility

  Selective erase         আছে                     object-level edge cases

  Undo/Redo               আছে                     history consistency ও
                                                  crash recovery

  PNG/SVG/Print-PDF       আছে                     বিভিন্ন browser/printer
  export                                          পরীক্ষা

  PDF import              সীমিত/আংশিক             page limit, large file,
                                                  font, security

  PNG/JPEG/WebP image     আছে                     size, orientation,
  import                                          malicious file checks

  Lesson save/local       আছে                     data migration,
  persistence                                     backup/restore

  Crash recovery          ভিত্তি আছে               forced crash ও
                                                  power-loss test

  Teacher custom command  আছে                     permissions, command
  registry                                        validation

  LAN classroom/board     আছে                     বিভিন্ন router,
  sharing                                         firewall, device

  Go Internet gateway     code আছে                public deployment ও
                                                  load test

  Quiz/MCQ/timer          আংশিক                   পূর্ণ assessment workflow

  Class feed              ভিত্তি আছে               moderation,
                                                  notification, retention

  Private student         token protection আছে    full authZ, audit,
  submission                                      abuse test

  2D SVG avatar           আছে                     accessibility ও
                                                  customization

  Procedural 3D avatar    আছে                     low-end device
                                                  performance

  Avatar lip-sync         আনুমানিক                 phoneme/viseme quality

  Teacher/student camera  আংশিক                   real-device
                                                  interoperability

  PCM16 / ADPCM audio     code আছে                latency, quality,
  relay                                           packet loss

  LiveKit client/token    আংশিক                   real room join, media
  integration                                     test

  Rust local server       আছে                     installer/runtime
                                                  reliability

  Go gateway              আছে                     production hardening

  Python AI service/SymPy আছে                     service integration ও
                                                  isolation

  SQLite                  বাস্তবায়িত               migration,
                                                  encryption/backup
                                                  strategy

  Hardware profile        আংশিক                   বাস্তব benchmark ও
  detection                                       fallback

  Windows build/installer build artifact তৈরি হয়  clean install, upgrade,
  workflow                                        uninstall, signing
  -----------------------------------------------------------------------

### 2.2 Automated test status সম্পর্কে সতর্কতা

Audit-এ repository status নথিতে আনুমানিক ৫৩৭টি Web test, ৪৯টি Python
test, ২৮টি Go test এবং ৪৩টি Rust test-এর উল্লেখ পাওয়া গেছে। এগুলো
automated test-এর সংখ্যা; এগুলো দিয়ে সব user journey, real-time
audio/video, বাস্তব hardware বা production security যাচাই হয়েছে---এমন
প্রমাণ হয় না। প্রতিটি test suite-এর সর্বশেষ ফল CI log থেকে পুনরায় যাচাই করতে
হবে।

### 2.3 Documentation-এর অসঙ্গতি

`docs/07-audit/GAP_REPORT.md`-সহ কিছু পুরোনো gap report-এ PDF import,
image import, WebRTC/LiveKit, camera, Go gateway, quiz বা 3D avatar-কে
সম্পূর্ণ অনুপস্থিত বলা হয়েছে; পরবর্তী code-এ এসবের কিছু ভিত্তি যোগ হয়েছে। তাই
পুরোনো report-কে বর্তমান সত্য ধরে কাজ করা যাবে না।

`Instructions.md`, `VClass_Complete_Bangla_Requirements.md` ও
architecture/plan নথি requirements বা পরিকল্পনা হতে পারে; এগুলো বাস্তবায়নের
প্রমাণ নয়।

**করণীয়:** সব documentation-কে source code, tests এবং বাস্তব পরীক্ষার সঙ্গে
মিলিয়ে একক Master Gap Register তৈরি করতে হবে।

------------------------------------------------------------------------

## 3. যেসব গুরুত্বপূর্ণ অংশ এখনো সম্পূর্ণ কাজ করে না বা প্রমাণিত নয়

### 3.1 Teacher-controlled AI Blackboard --- সর্বোচ্চ অগ্রাধিকার

এটাই V-Class-এর সবচেয়ে গুরুত্বপূর্ণ বৈশিষ্ট্য। নিচের আচরণ end-to-end প্রমাণিত না
হওয়া পর্যন্ত feature-টিকে সম্পূর্ণ বলা যাবে না।

#### আবশ্যিক আচরণ

1.  AI সবসময় শিক্ষক-নিয়ন্ত্রিত থাকবে।
2.  শিক্ষক স্পষ্ট cue বললে---যেমন "আমি লিখতেছি"---AI writing-ready mode-এ
    যাবে।
3.  শিক্ষক যা বলবেন, শুধু সেটিই speech-to-text করে বোর্ডে লিখবে।
4.  কথার সঙ্গে লেখা যতটা সম্ভব real-time-এ sync হবে।
5.  শিক্ষক মাঝখানে বিরতি দিলে AI writing mode বন্ধ করবে না; নির্ধারিত
    বিরতি-নীতিতে অপেক্ষা করবে।
6.  শিক্ষক "থামলাম", "লেখা বন্ধ", "বোর্ডে লেখা বন্ধ করো" বা অনুমোদিত stop
    command দিলে লেখা থামবে।
7.  শিক্ষার্থীর কণ্ঠ, পাশের শব্দ বা ভিডিওর অডিওকে শিক্ষকের নির্দেশ হিসেবে গ্রহণ
    করা যাবে না।
8.  AI নিজে থেকে সূত্র, ব্যাখ্যা, উত্তর বা অতিরিক্ত বাক্য তৈরি করে বোর্ডে লিখবে
    না।
9.  সন্দেহ হলে লেখা commit না করে শিক্ষককে confirmation চাইবে।
10. শিক্ষক যেকোনো সময় pause, resume, undo, clear, cancel ও emergency stop
    করতে পারবেন।
11. ভুল transcript বোর্ডে স্থায়ী করার আগে preview/edit/undo সুবিধা থাকবে।
12. বাংলা ও ইংরেজি মিশ্র ভাষা, গণিতের প্রতীক, সংখ্যা, একক, punctuation এবং
    equation dictation পরীক্ষা করতে হবে।

#### বর্তমান ঘাটতি

-   Browser Speech API-এর আচরণ browser/OS/provider অনুযায়ী বদলাতে পারে;
    একে নির্ভরযোগ্য offline Bengali ASR বলা যাবে না।
-   whisper.cpp ঐচ্ছিক; প্রয়োজনীয় model weights ডিফল্টভাবে bundled নয়।
-   বাংলা offline ASR-এর turnkey setup এবং quality প্রমাণিত নয়।
-   teacher voiceprint enrollment বা speaker verification সম্পূর্ণ নয়।
-   media track আলাদা থাকলেও সেটি একা speaker identity নিশ্চিত করে না।
-   student speech isolation/teacher-only command security সম্পূর্ণ প্রমাণিত
    নয়।

#### Acceptance tests

-   শিক্ষক কথা বললে লেখা হয়; শিক্ষার্থী কথা বললে লেখা হয় না।
-   teacher cue ছাড়া AI কোনো লেখা শুরু করে না।
-   pause-এর পর teacher cue/নির্দেশ অনুযায়ী সঠিকভাবে চালু থাকে।
-   stop cue-এর পর আর কোনো character commit হয় না।
-   network বিচ্ছিন্ন হলে offline mode-এর নির্ধারিত আচরণ বজায় থাকে।
-   ভুল transcript এক ধাপে undo করা যায়।
-   অন্তত ৩০ মিনিটের ক্লাসে memory leak/অনিয়ন্ত্রিত CPU বৃদ্ধি হয় না।
-   বাংলা, ইংরেজি ও code-switching-এর আলাদা benchmark dataset দিয়ে
    WER/CER মাপা হয়।
-   প্রতিটি পরীক্ষার audio, transcript, latency, ভুলের ধরন ও model version
    log করা হয়; privacy policy মেনে।

### 3.2 Speech ও Voice

অসম্পূর্ণ/অপ্রমাণিত:

-   বাংলা live ASR-এর নির্ভুলতা ও offline operation।
-   low-latency streaming transcription।
-   শিক্ষক/শিক্ষার্থী speaker separation।
-   voice enrollment ও re-verification।
-   Bengali TTS voice quality।
-   offline neural TTS।
-   speech interruption/barge-in ও echo cancellation।
-   noise suppression এবং microphone device switching।

SpeechCard যদি browser/OS speech synthesis ব্যবহার করে, সেটি bundled
neural Bengali TTS নয়। Voice model ও voice asset-এর license আলাদাভাবে
যাচাই করতে হবে।

### 3.3 Avatar ও lip-sync

-   বর্তমান 3D avatar procedural হতে পারে; এটি photorealistic AI teacher
    নয়।
-   আনুমানিক mouth animation-কে phoneme/viseme-accurate lip-sync বলা যাবে
    না।
-   low-end integrated GPU-তে frame rate পরীক্ষা হয়নি।
-   avatar ছাড়াই class চালানোর fallback বাধ্যতামূলক।
-   avatar animation যেন whiteboard, video call বা transcription-কে ধীর
    না করে।

### 3.4 Live video/audio classroom

-   WebRTC/LiveKit integration code থাকা মানেই browser থেকে room join
    সফল---এমন নয়।
-   ২ বা ততোধিক বাস্তব device-এ camera, microphone, speaker, screen share
    ও reconnect পরীক্ষা করতে হবে।
-   SFU deployment, TURN relay, coturn configuration, firewall traversal
    এবং NAT compatibility বাস্তবে যাচাই করতে হবে।
-   packet loss, jitter, latency, bandwidth adaptation ও network
    switching পরীক্ষা করতে হবে।
-   ১০০, ১,০০০ বা তার বেশি শিক্ষার্থীর capacity দাবি করার আগে load test
    দরকার।
-   ১ লাখ/১০ লাখ concurrent user বা trade-like throughput-এর কোনো দাবি
    এই audit থেকে সমর্থিত নয়।

### 3.5 পূর্ণ Learning Management System

নিচের অংশগুলো পূর্ণাঙ্গভাবে বাস্তবায়িত ও যাচাইকৃত নয়:

-   teacher/student account ও secure authentication।
-   password reset, MFA, session/device management।
-   class enrollment, invite code, waiting room।
-   attendance ও participation record।
-   assignment creation, deadline, submission, resubmission।
-   rubric, grading, result publishing।
-   পূর্ণ question bank ও exam engine।
-   written/creative answer evaluation।
-   plagiarism/academic integrity tools।
-   parent/guardian dashboard।
-   institution admin ও multi-tenant management।
-   notification/email/SMS delivery।
-   payment/subscription---শুরুতে প্রয়োজন না হলে বন্ধ রাখা যাবে।
-   student progress analytics ও export।

### 3.6 Subject-specific modules

বর্তমান গণিত-কেন্দ্রিক ভিত্তিকে সব বিষয়ের পূর্ণ software হিসেবে উপস্থাপন করা
যাবে না। প্রতিটি বিষয়ের জন্য আলাদা content schema, editor tools,
diagram/visualizer, question type, assessment ও curriculum mapping তৈরি
করতে হবে।

### 3.7 Database ও storage

Audit-এ SQLite বাস্তবায়িত; PostgreSQL schema/architecture আছে, কিন্তু
runtime-এ সম্পূর্ণ connected নয়। pgvector schema/পরিকল্পনা মাত্র হতে পারে।
Valkey, SeaweedFS ও NATS-কে runtime-এ ব্যবহার করা হচ্ছে---এমন প্রমাণ ছাড়া
implemented বলা যাবে না।

করণীয়: - SQLite single-user/local-first mode-এর জন্য। - PostgreSQL
multi-user/production server-এর জন্য। - migration, backup, restore,
encryption, retention ও data export। - file/object storage-এর access
control ও virus scanning। - database failure ও disk-full recovery।

### 3.8 Desktop release

Windows build/installer তৈরি হওয়া এবং বাস্তব Windows install test এক
জিনিস নয়।

পরীক্ষা প্রয়োজন: - clean Windows 11 install। - Windows 10 support দাবি
করলে আলাদা পরীক্ষা। - upgrade over previous version। - uninstall ও user
data retention policy। - offline installation। - missing
runtime/dependency handling। - antivirus false positive। - code signing
ও update integrity। - crash recovery ও logs। - macOS/Linux build আলাদা
করে না হওয়া পর্যন্ত সেগুলো supported বলা যাবে না।

### 3.9 Security, privacy ও reliability

অবশ্যই সম্পন্ন করতে হবে: - complete authentication ও role-based
authorization। - teacher/student/admin permission matrix। - classroom
token expiry, rotation ও revocation। - API rate limiting ও abuse
protection। - upload validation, file size/type limits, malware
scanning। - XSS, CSRF, SSRF, SQL injection, path traversal, command
injection review। - dependency vulnerability scan ও SBOM। - secrets
management; source code-এ secret নয়। - TLS, secure cookies, encryption
at rest যেখানে প্রযোজ্য। - student privacy, consent, data retention ও
deletion policy। - audit logs ও incident response। - backup/restore
drill। - penetration test ও threat model।

------------------------------------------------------------------------

## 4. "সম্পূর্ণ কাজ করে" ঘোষণার জন্য বাধ্যতামূলক Definition of Done

কোনো feature-কে শুধু code লেখা হয়েছে বলে complete বলা যাবে না। নিচের
স্তরগুলো আলাদাভাবে চিহ্নিত করতে হবে:

1.  `NOT_STARTED` --- শুরু হয়নি।
2.  `IN_DEVELOPMENT` --- কাজ চলছে।
3.  `PARTIALLY_IMPLEMENTED` --- কিছু অংশ কাজ করে।
4.  `CODE_COMPLETE` --- নির্ধারিত code path তৈরি।
5.  `UNIT_TESTED` --- unit tests pass।
6.  `INTEGRATION_TESTED` --- service/API integration pass।
7.  `E2E_TESTED` --- সম্পূর্ণ user journey pass।
8.  `REAL_DEVICE_VERIFIED` --- বাস্তব device/network-এ পরীক্ষা pass।
9.  `SECURITY_REVIEWED` --- security review সম্পন্ন।
10. `PRODUCTION_READY` --- monitoring, backup, rollback, documentation ও
    release checks pass।

প্রতিটি feature-এর register-এ রাখুন: - feature ID ও নাম -
requirement/reference - source file/module - owner - বর্তমান status -
automated test - manual test - test environment/device -
evidence/log/artifact link - known limitations - next action -
completion date ও reviewer

**কোনো evidence না থাকলে status `PRODUCTION_READY` হবে না।**

------------------------------------------------------------------------

## 5. প্রস্তাবিত Architecture

বর্তমান Rust/Go/Python/TypeScript ভিত্তিকে অকারণে সম্পূর্ণ বদলে না দিয়ে
modular architecture-এ এগোনো উচিত।

### 5.1 Client layer

-   TypeScript + React: Teacher Dashboard ও Student View।
-   Vite: frontend build।
-   Web APIs: Canvas, Web Audio, MediaDevices, IndexedDB।
-   KaTeX: math rendering।
-   Three.js: optional 3D avatar/visualization।
-   PDF.js: PDF viewing/import workflow।
-   PWA/offline cache: সীমিত offline access।
-   Desktop wrapper: repository-তে থাকা Rust runtime-কে যাচাই করে এগোনো;
    নতুন framework যোগের আগে প্রয়োজন ও maintenance cost বিচার।

### 5.2 Backend layer

-   Rust: local classroom/core engine এবং performance-sensitive
    components।
-   Go: gateway, room/session coordination ও API edge services।
-   Python: AI orchestration, SymPy এবং ML inference adapters।
-   পরিষ্কার OpenAPI/typed contracts; service-to-service authentication।
-   AI service ব্যর্থ হলেও মূল classroom/whiteboard চলতে হবে।

### 5.3 Data layer

-   SQLite: local/offline single-user data।
-   PostgreSQL: multi-user server data।
-   Object storage: self-hosted compatible storage; প্রয়োজনে SeaweedFS
    মূল্যায়ন।
-   Valkey: cache/ephemeral state, কেবল প্রয়োজন ও operational readiness
    থাকলে।
-   NATS: asynchronous event bus, scale ও deployment প্রয়োজন হলে।
-   pgvector: RAG/search সত্যিই প্রয়োজন হলে; এখনই বাধ্যতামূলক নয়।

### 5.4 Real-time layer

-   WebRTC: browser real-time media।
-   বর্তমান LiveKit integration-কে প্রথমে বাস্তব device test করতে হবে।
-   TURN server: coturn বা উপযুক্ত self-hosted alternative।
-   SFU capacity, bandwidth, room isolation ও recording policy স্পষ্ট করতে
    হবে।
-   media server unavailable হলেও whiteboard/class material fallback
    থাকতে হবে।

### 5.5 Observability

-   OpenTelemetry: traces/metrics/log context।
-   Prometheus: metrics।
-   Grafana OSS: dashboards।
-   structured logs, error IDs ও privacy-safe diagnostics।
-   local-only diagnostics mode; student personal data log করা যাবে না।

------------------------------------------------------------------------

## 6. Lifetime-free / Open-source Technology Strategy

**"Lifetime free" কোনো cloud provider বা hosted tier-এর জন্য নিশ্চয়তা
নয়।** নিচে মূলত self-host করা যায় এমন open-source software/standards-এর
উদাহরণ দেওয়া হলো। License, version, dependency, model weights, voice
assets ও commercial redistribution rights ব্যবহারের আগে যাচাই করতে হবে।

  -----------------------------------------------------------------------
  Layer                   সম্ভাব্য technology       License/খরচের সতর্কতা
  ----------------------- ----------------------- -----------------------
  Frontend                TypeScript, React, Vite সাধারণত MIT; dependency
                                                  audit করুন

  3D/graphics             Three.js, WebGL, SVG    library ও asset license
                                                  আলাদা

  Math                    KaTeX, SymPy            library license যাচাই

  PDF                     PDF.js                  Apache 2.0

  Backend                 Rust, Go, Python        ভাষা/toolchain
                                                  বিনামূল্যে; hosting আলাদা

  Rust web                Axum, Tokio             open-source

  Go web                  Gin বা standard         open-source
                          net/http                

  Python API              FastAPI                 open-source

  Local DB                SQLite                  public domain

  Server DB               PostgreSQL              PostgreSQL License

  Cache                   Valkey                  BSD family;
                                                  version/license যাচাই

  Messaging               NATS                    Apache 2.0

  Media                   WebRTC, coturn          open-source/standard;
                                                  server operation খরচ
                                                  হতে পারে

  Video rooms             LiveKit self-hosted     self-hosted
                                                  edition/license terms
                                                  যাচাই

  ASR runtime             whisper.cpp,            runtime license ≠ model
                          Sherpa-ONNX             weights license

  VAD                     Silero VAD              code/model terms আলাদা
                                                  যাচাই

  Local LLM runtime       llama.cpp               model weights-এর
                                                  license আলাদা

  ML runtime              ONNX Runtime            model/accelerator
                                                  compatibility যাচাই

  Avatar                  Blender, Three.js,      assets/models-এর
                          MediaPipe               license আলাদা

  Storage                 SeaweedFS               Apache 2.0

  Monitoring              Prometheus,             open-source
                          OpenTelemetry           

  Dashboard               Grafana OSS             AGPL-3.0 obligations
                                                  বুঝে ব্যবহার

  Containers              Docker Engine / Podman  OS, distribution ও
                                                  licensing context যাচাই

  Testing                 Vitest, Pytest, Go      open-source
                          test, Cargo test,       
                          Playwright              

  Security                Trivy, Syft, Clippy,    open-source; hosted
                          Ruff                    add-on আলাদা হতে পারে
  -----------------------------------------------------------------------

### 6.1 Bengali AI model নির্বাচন

কোনো ASR/TTS/LLM model বাছাইয়ের আগে যাচাই করুন: - বাংলা ভাষায় বাস্তব
accuracy। - বাংলা-ইংরেজি code-switching। - গণিতের সূত্র/সংখ্যা/একক। -
CPU-only inference speed। - RAM ও storage requirement। - offline
operation। - commercial-use license। - model weights redistribution। -
voice/voice-cloning consent ও rights। - model update ও security
provenance।

Runtime free হলেই model weights বা voice asset free/commercially usable
হবে---এমন নয়।

### 6.2 Paid/metered service এড়ানোর free-first বিকল্প

  Paid/metered service category   Free-first বিকল্প
  ------------------------------- ---------------------------------------------------
  Hosted LLM API                  local model runtime; প্রয়োজনে opt-in cloud adapter
  Hosted ASR API                  local ASR runtime ও downloaded model
  Hosted TTS API                  যাচাইকৃত local TTS runtime/model
  Hosted video API                self-hosted WebRTC/LiveKit
  Hosted database/BaaS            PostgreSQL + নিজস্ব backend
  Hosted object storage           self-hosted storage
  Hosted monitoring               Prometheus/Grafana OSS/OpenTelemetry

OpenAI, Anthropic, Gemini, ElevenLabs, Deepgram, Twilio, Agora Cloud,
Daily.co, Firebase, Supabase, AWS S3, Cloudinary, Sentry Cloud ইত্যাদি
ব্যবহার করলে খরচ/usage limit/terms থাকতে পারে। এগুলোকে বাধ্যতামূলক
dependency করা যাবে না। প্রয়োজনে optional adapter হিসেবে রাখা যায়, যাতে
API key না থাকলেও core app চলে।

### 6.3 "Free" এবং "খরচ নেই" এক নয়

Self-hosted software-এর license fee শূন্য হতে পারে; তবুও লাগতে পারে: -
server/PC hardware - electricity - internet/bandwidth - domain/DNS -
backup disk - storage - maintenance ও security patching -
developer/operator time

তাই প্রতিটি service-এর জন্য `software_license_cost`, `hosting_cost`,
`bandwidth_cost`, `model_cost`, `support_cost` আলাদা হিসাব রাখতে হবে।

------------------------------------------------------------------------

## 7. Hardware Compatibility Targets

প্রাথমিক লক্ষ্য Windows 11, 8 GB RAM, Core i3 এবং Intel integrated
graphics-এ মৌলিক classroom চালানো। এটি এখনো benchmark দিয়ে প্রমাণ করতে
হবে।

  -----------------------------------------------------------------------
  Profile                 Hardware                প্রত্যাশিত mode
  ----------------------- ----------------------- -----------------------
  Minimum                 8 GB RAM, Core i3,      whiteboard, basic
                          integrated GPU          class, PDF/slide;
                                                  lightweight media

  Recommended             16 GB RAM, Core i5 বা   class + video +
                          সমমান                   moderate AI assistance

  High                    32 GB+ RAM, শক্তিশালী    local AI models, richer
                          CPU/GPU                 avatar, advanced
                                                  visualization
  -----------------------------------------------------------------------

### 7.1 Performance policy

-   8 GB device-এ 3D avatar ও heavy local model ডিফল্টভাবে বন্ধ/optional।
-   hardware detection শুধু hint দেবে; user override থাকবে।
-   AI service crash করলেও whiteboard ও class session সচল থাকবে।
-   video resolution/frame rate adaptive হবে।
-   large PDF ও image lazy-load হবে।
-   memory budget এবং CPU budget নির্ধারণ করে profiling করতে হবে।
-   background model download/updates ব্যবহারকারীর অনুমতি ছাড়া নয়।

### 7.2 Benchmark matrix

কমপক্ষে পরীক্ষা করুন: - Windows 11 clean install। - 8 GB/i3/integrated
graphics। - 16 GB/i5/integrated graphics। - 32 GB+ system। - 720p ও
1080p camera। - ১, ১০, ৩০, ৬০ মিনিট session। - ১, ১০, ৩০, ১০০ student
viewer---পর্যায়ক্রমে, server capacity অনুযায়ী। - weak Wi-Fi, mobile
hotspot, packet loss ও network reconnect। - ৫০+ page PDF এবং বড় image। -
ASR enabled/disabled, avatar enabled/disabled।

প্রতিটি test-এ CPU, RAM, FPS, startup time, audio/video latency, network
usage ও crash rate নথিভুক্ত করুন।

------------------------------------------------------------------------

## 8. পূর্ণ Development Roadmap --- Priority Order

### P0 --- Audit ও build reliability

1.  `main` branch-এর clean clone থেকে reproducible build।
2.  সব package manager lockfile ও dependency version pin।
3.  সব Markdown documentation-এর status reconcile।
4.  Master Development Gap Register তৈরি।
5.  CI-তে lint, typecheck, unit, integration, build, security scan।
6.  release artifact checksum ও version metadata।
7.  test failures লুকানো/skip করা বন্ধ; প্রতিটি skip-এর কারণ লিখুন।

**Exit criteria:** clean environment-এ documented command দিয়ে build ও
test পুনরাবৃত্তিযোগ্য।

### P1 --- Core classroom স্থিতিশীল করা

1.  Teacher Dashboard → class create → student join → board share।
2.  board state synchronization ও conflict handling।
3.  save/reopen/recovery।
4.  PDF/image import/export।
5.  LAN এবং internet classroom।
6.  reconnect ও offline fallback।
7.  permissions: student read-only, teacher edit/control।
8.  multi-browser/device E2E tests।

**Exit criteria:** দুই বা ততোধিক বাস্তব device-এ সম্পূর্ণ class journey সফল।

### P2 --- Teacher voice-controlled blackboard

1.  speech pipeline abstraction।
2.  Bangla/English ASR engine adapter।
3.  local model download/setup flow।
4.  VAD/noise handling।
5.  teacher-only command authorization।
6.  explicit cue/stop/pause state machine।
7.  transcript preview/edit/commit।
8.  math dictation parser।
9.  latency/accuracy benchmark।
10. privacy, recording consent ও data retention controls।

**Exit criteria:** শিক্ষক-নিয়ন্ত্রিত voice-to-board acceptance tests সব
pass; student speech কোনো অবস্থায় board command trigger করে না।

### P3 --- Audio/video classroom

1.  LiveKit integration end-to-end verify।
2.  TURN/SFU production deployment।
3.  mic/camera permission UX।
4.  device selection ও reconnect।
5.  echo cancellation/noise suppression।
6.  screen sharing।
7.  adaptive bitrate ও weak network mode।
8.  privacy controls, mute/kick/room lock।
9.  capacity/load test।

**Exit criteria:** supported device/browser matrix-এ real-device media
tests pass।

### P4 --- Student learning management

1.  secure accounts ও role system।
2.  enrollment/invite।
3.  attendance।
4.  assignment/submission।
5.  quiz/exam/question bank।
6.  grading/rubric/result।
7.  class materials ও notifications।
8.  progress dashboard।
9.  parent/guardian access---নীতিমালা ও consentসহ।

**Exit criteria:** শিক্ষক থেকে শিক্ষার্থী পর্যন্ত পূর্ণ learning workflow E2E
pass।

### P5 --- Subject modules

প্রথমে Mathematics module সম্পূর্ণ করুন; এরপর পর্যায়ক্রমে Science, Commerce,
Humanities, Computer Science, Engineering ও Medical educational modules।
প্রতিটি module-এর জন্য: - curriculum map - content editor -
diagrams/visualizers - equation/symbol support - subject-specific
question types - teacher resources - assessment/rubric - Bangla/English
localization - content review workflow

### P6 --- AI teacher/avatar/TTS

1.  Bengali TTS model evaluation।
2.  offline voice pipeline।
3.  phoneme/viseme lip sync।
4.  avatar state machine।
5.  accessibility controls।
6.  teacher-controlled AI explanation mode---আলাদা explicit permission
    ছাড়া board writing নয়।
7.  low-end device fallback।

### P7 --- Production security & operations

1.  threat model।
2.  external security review/penetration test।
3.  SBOM/dependency scan।
4.  secrets management।
5.  backups and restore drills।
6.  monitoring/alerting।
7.  rate limits/abuse controls।
8.  incident response।
9.  data deletion/export।
10. release signing, rollback ও support process।

------------------------------------------------------------------------

## 9. Required End-to-End Test Scenarios

প্রতিটি release-এ অন্তত নিচের scenario চালাতে হবে:

### Classroom

-   teacher install করে app চালু করেন।
-   teacher class তৈরি করেন।
-   student invite link/code দিয়ে join করে।
-   student শুধু অনুমোদিত board দেখে।
-   teacher লিখলে student-এর board live update হয়।
-   student reconnect করলে board state ফিরে পায়।
-   teacher class বন্ধ করলে session নিরাপদে শেষ হয়।

### Board

-   pen, eraser, line, circle, shape, text, equation।
-   undo/redo।
-   save, close, reopen।
-   PDF/image import।
-   PNG/SVG/PDF export।
-   corrupted/oversized file rejection।

### AI voice

-   teacher cue দিয়ে writing mode চালু করেন।
-   teacher dictate করেন।
-   pause-এর পর continuation।
-   stop cue।
-   student speech ignored।
-   ambiguous command confirmation।
-   offline mode behavior।
-   wrong transcript correction/undo।

### Media

-   mic/camera allow/deny।
-   mute/unmute।
-   camera switch।
-   screen share।
-   network disconnect/reconnect।
-   TURN relay fallback।
-   student permission restrictions।

### Security

-   student teacher-only API call করতে পারে না।
-   expired/revoked token কাজ করে না।
-   unauthorized file download block হয়।
-   malicious upload reject হয়।
-   rate limit কার্যকর।
-   secrets/logs-এ ব্যক্তিগত তথ্য প্রকাশ হয় না।

### Desktop

-   clean install।
-   upgrade।
-   uninstall।
-   offline start।
-   crash recovery।
-   corrupted local DB recovery/backup restore।

------------------------------------------------------------------------

## 10. Documentation ও Repository Governance

### 10.1 প্রয়োজনীয় canonical documents

`docs/`-এ নিচের নথিগুলো canonical হিসেবে রাখুন:

-   `MASTER_DEVELOPMENT_SPEC.md` --- এই নথির মূল requirements।
-   `MASTER_DEVELOPMENT_GAP_REGISTER.md` --- feature-by-feature status ও
    evidence।
-   `ARCHITECTURE.md` --- বাস্তব architecture, planned architecture নয়।
-   `BUILD_AND_RUN.md` --- clean machine setup ও exact commands।
-   `TEST_STRATEGY.md` --- unit/integration/E2E/device tests।
-   `HARDWARE_COMPATIBILITY.md` --- verified hardware matrix।
-   `AI_VOICE_BLACKBOARD_SPEC.md` --- voice state machine ও acceptance
    tests।
-   `SECURITY_PRIVACY.md` --- threat model, permissions, privacy।
-   `LICENSES_AND_COSTS.md` --- dependency/model/asset license ও
    operating costs।
-   `RELEASE_CHECKLIST.md` --- release gate ও rollback।
-   `KNOWN_LIMITATIONS.md` --- বাস্তব সীমাবদ্ধতা।

পুরোনো/বিরোধী report-এ `SUPERSEDED` header ও replacement link যোগ করুন;
নীরবে মুছে ফেলবেন না।

### 10.2 GitHub workflow

-   feature branch-এ কাজ।
-   Pull Request ছাড়া সরাসরি main-এ বড় পরিবর্তন নয়।
-   প্রতিটি PR-এ requirement ID, tests, screenshots/logs (যেখানে প্রযোজ্য),
    migration ও security impact।
-   CI pass ছাড়া merge নয়।
-   tagged release ও changelog।
-   reproducible build ও artifact checksum।
-   dependency update নিয়মিত।

### 10.3 Gap Register status format

প্রস্তাবিত CSV/Markdown fields:

`ID | Module | Requirement | Status | Source Files | Unit Test | Integration Test | E2E Test | Device Evidence | Security Review | Limitation | Next Action | Owner`

------------------------------------------------------------------------

## 11. Implementation Rules --- কোনো feature বাদ না দেওয়ার জন্য

1.  Existing repository আগে সম্পূর্ণ inspect করুন; replacement project তৈরি
    করবেন না।
2.  `main`-এর existing code, history, scripts ও tests অকারণে
    delete/replace করবেন না।
3.  নতুন dependency যোগ করার আগে existing dependency দিয়ে সম্ভব কি না
    যাচাই করুন।
4.  প্রতিটি feature-এর জন্য code + tests + docs + evidence একসঙ্গে update
    করুন।
5.  mock/demo implementation-কে production feature বলে চিহ্নিত করবেন না।
6.  API key বা paid cloud service ছাড়া core classroom চালাতে হবে।
7.  optional paid integration থাকলে feature flag ও local fallback দিতে
    হবে।
8.  AI failure যেন classroom/whiteboard বন্ধ না করে।
9.  low-end hardware-এর জন্য graceful degradation থাকতে হবে।
10. teacher-এর explicit control ছাড়া AI board-এ content commit করবে না।
11. student-এর microphone/camera defaultভাবে off বা consent-controlled
    থাকবে।
12. privacy-sensitive audio/video ডিফল্টভাবে record করা যাবে না।
13. সব model, font, image, sound, avatar ও dataset-এর license inventory
    রাখতে হবে।
14. কোনো capacity, accuracy বা compatibility claim test evidence ছাড়া
    করা যাবে না।
15. প্রতিটি release-এ known limitations প্রকাশ করতে হবে।

------------------------------------------------------------------------

## 12. Final Release Gate

V-Class-কে "সম্পূর্ণ কার্যকর" বা "Production Ready" বলার আগে নিচের সবগুলোতে
প্রমাণ থাকতে হবে:

-   [ ] Clean clone থেকে build সফল।
-   [ ] সব mandatory CI checks pass।
-   [ ] Teacher ও student full E2E workflow pass।
-   [ ] Whiteboard sync, save, restore ও export pass।
-   [ ] PDF/image import security ও compatibility pass।
-   [ ] Teacher-only voice control acceptance tests pass।
-   [ ] Bengali/English ASR benchmark report প্রকাশিত।
-   [ ] student speech command trigger করে না---প্রমাণিত।
-   [ ] real-device audio/video এবং TURN test pass।
-   [ ] 8 GB/i3 minimum profile benchmark pass অথবা সীমাবদ্ধতা স্পষ্টভাবে
    প্রকাশিত।
-   [ ] 16 GB/i5 এবং 32 GB+ profile benchmark সম্পন্ন।
-   [ ] Authentication/authorization/security review pass।
-   [ ] Backup/restore drill pass।
-   [ ] Windows install/upgrade/uninstall test pass।
-   [ ] supported OS/browser/device matrix প্রকাশিত।
-   [ ] model, voice, font, dependency ও asset license inventory সম্পূর্ণ।
-   [ ] privacy policy, consent ও data deletion workflow প্রস্তুত।
-   [ ] monitoring, incident response ও rollback প্রস্তুত।
-   [ ] Known limitations ও release notes প্রকাশিত।

একটি গুরুত্বপূর্ণ gate ব্যর্থ হলে release-কে `Production Ready` বলা যাবে না।

------------------------------------------------------------------------

## 13. DeepSeek/Coding Agent-এর জন্য Execution Directive

এই repository-তে কাজ করার সময় নিচের নির্দেশনা অনুসরণ করুন:

**Role:** Senior Software Architect, Full-Stack Engineer, Rust/Go/Python
Engineer, Real-time Media Engineer, AI Speech Engineer, QA Automation
Engineer, Security Engineer এবং Release Engineer হিসেবে কাজ করুন।

**Mission:** `https://github.com/shahrukh275/V-class`-এর বর্তমান
codebase-কে এই specification অনুযায়ী পর্যায়ক্রমে সম্পূর্ণ, পরীক্ষিত ও
release-ready করুন।

### প্রথমে যা করবেন

1.  repository, branches, commits, workflows, package manifests, source
    code, tests এবং সব `.md` file পুনরায় inspect করুন।
2.  পুরোনো audit ও বর্তমান source-এর conflict শনাক্ত করুন।
3.  `MASTER_DEVELOPMENT_GAP_REGISTER.md` তৈরি/আপডেট করুন।
4.  প্রতিটি item-এর status evidence-সহ নির্ধারণ করুন।
5.  build/test baseline চালিয়ে ফল সংরক্ষণ করুন।
6.  P0 blocker আগে ঠিক করুন।
7.  তারপর P1, P2, P3... dependency অনুযায়ী বাস্তবায়ন করুন।

### প্রতিটি কাজের নিয়ম

-   একবারে বিশাল rewrite নয়; ছোট, reviewable PR/commit।
-   কোনো কাজ "done" বলার আগে সংশ্লিষ্ট test চালান।
-   test না চালাতে পারলে কারণ ও blocker লিখুন।
-   real-device test না হলে `REAL_DEVICE_VERIFIED` লিখবেন না।
-   model/API/hosting-এর খরচ ও license যাচাই না করে "free forever" বলবেন
    না।
-   code-এ mock, stub, TODO, placeholder বা disabled path থাকলে
    register-এ দেখান।
-   নতুন feature-এর পাশাপাশি regression test লিখুন।
-   কোনো secret, personal data বা production credential commit করবেন না।
-   destructive database migration বা data deletion-এর আগে backup ও
    rollback plan দিন।
-   existing working feature ভেঙে নতুন feature যোগ করবেন না।

### Final report format

প্রতিটি development cycle শেষে লিখুন: 1. কী পরিবর্তন করা হয়েছে। 2. কোন
files পরিবর্তিত হয়েছে। 3. কোন requirement ID পূরণ হয়েছে। 4. কোন
commands/tests চালানো হয়েছে। 5. pass/fail ফলাফল। 6. real-device evidence
আছে কি না। 7. নতুন dependency ও license। 8. hosting/model/operation cost
impact। 9. অবশিষ্ট bug ও limitation। 10. পরবর্তী সর্বোচ্চ অগ্রাধিকারের কাজ।
11. commit SHA/PR link।

**সর্বশেষ নীতি:** V-Class-এর লক্ষ্য শুধু feature-এর তালিকা বড় করা নয়; বাস্তবে
শিক্ষক ও শিক্ষার্থীর ব্যবহারে নির্ভরযোগ্যভাবে কাজ করে---এমন software তৈরি করা।
প্রমাণ ছাড়া কোনো feature-কে complete, free, secure, offline বা
production-ready ঘোষণা করা যাবে না।
