# V-CLASS — সম্পূর্ণ পণ্য-দৃষ্টি, ব্যবহারকারীর চাহিদা ও বাস্তবায়ন স্পেসিফিকেশন

> **নথির উদ্দেশ্য:** V-Class সম্পর্কে এখন পর্যন্ত ব্যবহারকারীর প্রকাশ করা সব গুরুত্বপূর্ণ চাহিদা, সিদ্ধান্ত, কার্যপ্রবাহ, ফিচার, প্রযুক্তিগত সীমা, নিরাপত্তা, পরীক্ষার শর্ত এবং ভবিষ্যৎ সম্প্রসারণ এক জায়গায় সংরক্ষণ করা। এটি একটি পণ্য-প্রয়োজনীয়তা ও বাস্তবায়ন নির্দেশিকা; এখানে কোনো অসম্পন্ন ফিচারকে সম্পন্ন বলে দাবি করা হচ্ছে না।

![V-Class সর্বজনীন শ্রেণিকক্ষ](images/vclass_universal_classroom.png)

## ১. V-Class কী এবং কেন তৈরি হবে

V-Class হবে একটি **সর্বজনীন AI-চালিত ভার্চুয়াল ক্লাসরুম ও শিক্ষকতা সফটওয়্যার**। এটি শুধু গণিত, শুধু স্কুল, বা শুধু অনলাইন ভিডিও ক্লাসের সফটওয়্যার হবে না। একজন শিক্ষক যেন একই প্ল্যাটফর্মে যেকোনো বিষয়, যেকোনো শ্রেণি, যেকোনো শিক্ষাস্তর এবং যেকোনো শিক্ষাদান-পদ্ধতিতে ক্লাস নিতে পারেন—এটাই মূল লক্ষ্য।

**মূল ধারণা:** “একটি প্ল্যাটফর্ম—সব বিষয়, সব শ্রেণি, সব শিক্ষক, সব শিক্ষার্থী।”

V-Class হবে:
- শিক্ষক-কেন্দ্রিক: আসল শিক্ষকই ক্লাসের কর্তৃত্ব ও সিদ্ধান্তের মালিক।
- AI-সহায়ক: AI শিক্ষককে সাহায্য করবে, শিক্ষকের জায়গা দখল করবে না।
- Offline-first: ইন্টারনেট ছাড়াও স্থানীয় ক্লাস, বোর্ড, সংরক্ষণ ও সমর্থিত AI কাজ চলবে।
- Online-capable: ইন্টারনেট থাকলে দূরের শিক্ষার্থীদের যুক্ত করা, লাইভ শেয়ার, আপডেট ও ঐচ্ছিক ক্লাউড সুবিধা থাকবে।
- Subject-agnostic: বিষয়/শ্রেণি অনুযায়ী মডিউল ও টুল নির্বাচন হবে; সফটওয়্যার কোনো এক বিষয়ে আটকে থাকবে না।
- Hardware-aware: কম ক্ষমতার কম্পিউটারেও হালকা মোডে ব্যবহারযোগ্য হওয়ার লক্ষ্য থাকবে।
- Modular: সব AI, 3D বা বিষয়ভিত্তিক ইঞ্জিন একসঙ্গে চালু না রেখে প্রয়োজন অনুযায়ী লোড হবে।

## ২. লক্ষ্য ব্যবহারকারী ও বাজার

### ২.১ প্রাথমিক বাজার
- প্রথম বাজার: বাংলাদেশ।
- প্রথম ব্যবসায়িক মডেল: B2C—একজন স্বতন্ত্র শিক্ষক সফটওয়্যার ব্যবহার করে নিজে পড়াবেন।
- পরবর্তী সম্প্রসারণ: প্রয়োজন অনুযায়ী B2B—স্কুল, কলেজ, কোচিং সেন্টার, বিশ্ববিদ্যালয় ও প্রশিক্ষণ প্রতিষ্ঠানের জন্য প্রতিষ্ঠানভিত্তিক সংস্করণ।
- শিক্ষক: Windows ল্যাপটপ/ডেস্কটপে V-Class ইনস্টল করবেন।
- শিক্ষার্থী: সাধারণ ক্লাস দেখার জন্য মোবাইল, ট্যাবলেট বা কম্পিউটারের ব্রাউজার ব্যবহার করতে পারবে; মৌলিক Student View-এর জন্য আলাদা অ্যাপ ইনস্টল বাধ্যতামূলক হবে না।

### ২.২ ব্যবহারকারীর ধরন
1. একক শিক্ষক/টিউটর।
2. স্কুল-কলেজ শিক্ষক।
3. কোচিং/ব্যাচ শিক্ষক।
4. বিশ্ববিদ্যালয় ও পেশাগত কোর্সের শিক্ষক।
5. মেডিকেল/ইঞ্জিনিয়ারিং প্রশিক্ষক।
6. অনলাইন প্রশিক্ষক ও দক্ষতা উন্নয়ন প্রশিক্ষক।
7. শিক্ষার্থী—লাইভ ক্লাস দেখা, উপকরণ দেখা, অনুমোদিত কার্যক্রমে অংশ নেওয়া।
8. ভবিষ্যতে প্রতিষ্ঠান প্রশাসক—শিক্ষক, ক্লাস, ব্যবহারকারী ও নীতি পরিচালনা।

## ৩. সব বিষয়, বিভাগ ও শিক্ষাস্তর

![বিষয়ভিত্তিক ইকোসিস্টেম](images/subject_ecosystem.png)

V-Class-এ নিচের বিষয়গুলোকে সমর্থনের লক্ষ্য রাখতে হবে। তালিকাটি সম্প্রসারণযোগ্য; নতুন বিষয় যোগ করতে মূল সফটওয়্যার পুনর্লিখন করা যাবে না।

### ৩.১ Science — বিজ্ঞান
- সাধারণ বিজ্ঞান, পদার্থবিজ্ঞান, রসায়ন, জীববিজ্ঞান।
- সাধারণ গণিত, উচ্চতর গণিত, পরিসংখ্যান।
- পরিবেশবিজ্ঞান, ভূ-বিজ্ঞান, জ্যোতির্বিজ্ঞান।
- মাইক্রোবায়োলজি, বায়োটেকনোলজি ও অন্যান্য বিজ্ঞানভিত্তিক কোর্স।
- পদার্থবিজ্ঞানে সূত্র, একক, ভেক্টর, বল, গতি, শক্তি, বিদ্যুৎ, চৌম্বকত্ব, তরঙ্গ ও অপটিক্সের চিত্র/সিমুলেশন।
- রসায়নে রাসায়নিক সমীকরণ, বিক্রিয়া, মলিকিউলার স্ট্রাকচার, পর্যায় সারণি ও নিরাপদ ভার্চুয়াল পরীক্ষা।
- জীববিজ্ঞানে কোষ, টিস্যু, অঙ্গ, মানবদেহ, উদ্ভিদ, জেনেটিক্স ও প্রক্রিয়ার ডায়াগ্রাম।

### ৩.২ Engineering — প্রকৌশল
- Civil, Mechanical, Electrical, Electronics, Computer, Software।
- Robotics, Mechatronics, Telecommunications, Industrial, Chemical, Structural।
- Architecture, Surveying, CAD, Technical Drawing, Materials Engineering।
- Circuit diagram, block diagram, 2D/3D model, dimensioning, technical annotation।
- ভবিষ্যৎ/উপযুক্ত মডিউলে simulation, circuit analysis, finite-element বা অনুরূপ টুল—প্রতিটির বাস্তব সক্ষমতা ও লাইসেন্স যাচাই সাপেক্ষে।

### ৩.৩ Medical & Health Sciences — চিকিৎসা ও স্বাস্থ্যবিজ্ঞান
- Anatomy, Physiology, Biochemistry, Pharmacology।
- Pathology, Microbiology, Medicine, Surgery-সংক্রান্ত শিক্ষামূলক বিষয়।
- Nursing, Dentistry, Public Health, Nutrition, Medical Laboratory Science।
- মানবদেহ, অঙ্গ-প্রত্যঙ্গ, কোষ ও শারীরবৃত্তীয় প্রক্রিয়ার 2D/3D শিক্ষামূলক মডেল।
- Clinical case discussion ও শিক্ষামূলক decision-tree।
- রোগ নির্ণয় বা চিকিৎসা নির্দেশনার বাস্তব ব্যবহার নয়—শিক্ষামূলক কনটেন্ট, অনুমোদিত পাঠ্যক্রম ও বিশেষজ্ঞ যাচাইয়ের সীমা স্পষ্ট থাকবে।

### ৩.৪ Arts & Humanities — মানবিক ও কলা
- বাংলা, ইংরেজি, অন্যান্য ভাষা ও সাহিত্য।
- ইতিহাস, ভূগোল, দর্শন, ধর্ম/নৈতিক শিক্ষা (স্থানীয় আইন ও প্রতিষ্ঠানের নীতি মেনে), সমাজ ও সংস্কৃতি।
- ভাষাবিজ্ঞান, যোগাযোগ, চারুকলা, Visual Arts, Design।
- Timeline, historical map, concept map, সাহিত্য বিশ্লেষণ, ছবি/পোস্টার ও সৃজনশীল বোর্ড।

### ৩.৫ Commerce & Business — ব্যবসায় শিক্ষা
- Accounting, Finance, Economics, Marketing, Management।
- Banking, Insurance, Business Studies, Entrepreneurship।
- Ledger, journal, balance sheet, financial formula, chart, cash-flow ও business case।
- Spreadsheet-সদৃশ হিসাব, ডেটা টেবিল ও গ্রাফ।

### ৩.৬ Computer Science & IT
- Programming, Algorithms, Data Structures।
- Web/Mobile Development, Database, Networking।
- AI, Machine Learning, Data Science, Cybersecurity।
- Code editor, syntax highlighting, code explanation, terminal-সদৃশ নিরাপদ অনুশীলন পরিবেশ।
- শিক্ষার্থীর ডিভাইসে বিপজ্জনক বা অননুমোদিত কোড চালানো যাবে না; sandbox ও permission প্রয়োজন।

### ৩.৭ অন্যান্য ক্ষেত্র
- Law, Social Science, Political Science, Sociology, Psychology।
- Agriculture, Fisheries, Veterinary ও Food Science।
- Education, Teacher Training, Vocational & Technical Education।
- Fine Arts, Music, Media, Film, Photography।
- Language learning, professional certification, job preparation, admission preparation ও adult learning।

### ৩.৮ শিক্ষাস্তর
- প্রাক-প্রাথমিক ও প্রাথমিক: Class 1–5।
- মাধ্যমিক: Class 6–10।
- উচ্চমাধ্যমিক: Class 11–12।
- ডিপ্লোমা, কারিগরি ও ভোকেশনাল শিক্ষা।
- বিশ্ববিদ্যালয়: Undergraduate, Postgraduate।
- Medical, Engineering ও অন্যান্য Professional Courses।
- চাকরি, ভর্তি, দক্ষতা উন্নয়ন ও প্রাপ্তবয়স্কদের শিক্ষা।

**গুরুত্বপূর্ণ:** সব বিষয়ের জন্য একই মানের প্রস্তুত কনটেন্ট আগে থেকেই আছে—এমন দাবি নয়। V-Class-এর কাঠামো এমন হবে যাতে বিষয়ভিত্তিক কনটেন্ট, টুল, মডেল ও কারিকুলাম পর্যায়ক্রমে যুক্ত করা যায়।

## ৪. বিষয় নির্বাচন ও ক্লাস তৈরির অভিজ্ঞতা

শিক্ষক নতুন ক্লাস তৈরির সময় নির্বাচন করতে পারবেন:
1. দেশ/কারিকুলাম/বোর্ড (প্রযোজ্য হলে)।
2. বিভাগ বা ক্ষেত্র—Science, Engineering, Medical, Arts, Commerce, IT, Other।
3. শিক্ষাস্তর।
4. শ্রেণি/বর্ষ/সেমিস্টার/কোর্স।
5. বিষয়।
6. অধ্যায়/ইউনিট।
7. টপিক/লেসন।
8. ভাষা—বাংলা, ইংরেজি বা মিশ্র।
9. ক্লাসের ধরন—Lecture, Tutorial, Problem Solving, Demonstration, Lab Simulation, Discussion, Revision, Assessment।
10. শিক্ষার্থীর স্তর ও পূর্বজ্ঞান।
11. বোর্ড/প্রেজেন্টেশন লেআউট এবং প্রয়োজনীয় বিশেষ টুল।

নির্বাচনের ভিত্তিতে সফটওয়্যার প্রাসঙ্গিক বোর্ড টুল, ক্যালকুলেশন ইঞ্জিন, ডায়াগ্রাম, সিমুলেশন ও AI সহায়তা সক্রিয় করবে।

## ৫. শিক্ষক পরিচালিত AI Virtual Teacher

এটি V-Class-এর অন্যতম প্রধান বৈশিষ্ট্য। AI Virtual Teacher হবে আসল শিক্ষকের রিয়েল-টাইম সহকারী।

### ৫.১ মূল নিয়ম
- আসল শিক্ষকই সর্বোচ্চ কর্তৃত্বশীল।
- AI শিক্ষকের বক্তব্য, নির্দেশ ও বোর্ডের কাজ অনুসরণ করবে।
- AI নিজে থেকে পাঠের বিষয়বস্তু বদলাবে না।
- শিক্ষক যা লিখতে বলেনি, AI তা নিজের মতো বানিয়ে বোর্ডে লিখবে না।
- শিক্ষার্থীর কণ্ঠস্বর শিক্ষক-নির্দেশ শনাক্তকরণ পাইপলাইনে ঢুকবে না।
- AI-এর কোনো অনিশ্চিত বা অস্পষ্ট নির্দেশে অনুমান করে ক্ষতিকর কাজ করা যাবে না।

### ৫.২ শিক্ষক কথার মাধ্যমে বোর্ড নিয়ন্ত্রণ
শিক্ষক স্বাভাবিকভাবে বলতে পারবেন:
- “আমি লিখছি”, “লিখে যাই”, “এবার পরের লাইনটি লিখি”।
- “এখানে সূত্রটি লিখে নিই”, “প্রথমে সমীকরণটি লিখে নিই”।
- “এখানে একটু থামলাম”, “একটু অপেক্ষা করি”।
- “এবার আবার শুরু করি”, “যেখান থেকে থেমেছিলাম সেখান থেকে শুরু করি”।
- “লেখা শেষ করলাম”, “এই পর্যন্তই লিখলাম”।
- “এখানে ভুল হয়েছে, মুছে দিচ্ছি”, “শেষের লাইনটা মুছে ফেললাম”।
- “এবার একটু সংশোধন করি”, “এই সমীকরণটা আবার লিখি”।
- “এবার একটু বাম পাশে যাই”, “ডান পাশে সরে আসি”, “বোর্ডের দিকে ফিরি”।
- ইংরেজি বা মিশ্র বাক্য: “Let's pause here”, “Let's continue”, “এই equation-টা লিখে নিই”, “এই expression-টা simplify করি”।

এগুলো কেবল উদাহরণ; সিস্টেমকে প্রসঙ্গ বুঝতে হবে, শুধু নির্দিষ্ট শব্দের alias মেলালে চলবে না।

### ৫.৩ Dictation বনাম সাধারণ কথা
- শিক্ষক যখন বোর্ডে লেখার মোড চালু করবেন, তখন কেবল শিক্ষক যে বিষয়বস্তু লিখতে নির্দেশ দেন সেটিই লিখবে।
- ক্লাসের সাধারণ ব্যাখ্যা, গল্প, প্রশ্ন বা শিক্ষার্থীর সঙ্গে কথোপকথনকে স্বয়ংক্রিয়ভাবে বোর্ডে তুলে দেওয়া যাবে না।
- কথার বিরতি হলেই লেখা বন্ধ হবে না; স্পষ্ট pause/stop নির্দেশ না আসা পর্যন্ত নির্ধারিত মোড চলবে।
- অসম্পূর্ণ বাক্যকে AI নিজের মতো পূর্ণ করবে না।
- উচ্চারণ বা ট্রান্সক্রিপশন অনিশ্চিত হলে শিক্ষককে নিশ্চিত করতে বলবে।

### ৫.৪ Writing state machine
প্রস্তাবিত অবস্থা:
- `IDLE` — লেখার কাজ শুরু হয়নি।
- `WRITING` — শিক্ষক-নির্দেশিত লেখা চলছে।
- `PAUSED` — লেখা সাময়িক থেমেছে; বর্তমান অবস্থা সংরক্ষিত।
- `RESUMING` — আগের অবস্থান থেকে পুনরায় শুরু।
- `COMPLETED` — বর্তমান লেখার কাজ শেষ।

সমর্থিত কাজ:
`WRITING_START`, `CONTINUE`, `PAUSE`, `RESUME`, `STOP`।

Pause হলে বর্তমান লেখা, cursor/insertion point, আংশিক ট্রান্সক্রিপশন ও avatar অবস্থান অক্ষত থাকবে। Resume হলে একই জায়গা থেকে শুরু হবে—পুনরাবৃত্তি বা হারিয়ে যাওয়া চলবে না। Stop হলে বর্তমান কাজ সংরক্ষিত হবে; নতুন কাজ শুরু করতে নতুন নির্দেশ লাগবে।

### ৫.৫ সংশোধন ও মুছে ফেলা
- নির্দিষ্ট object ID দিয়ে মুছতে পারা।
- শেষ লাইন মুছতে পারা।
- নির্বাচিত অঞ্চল মুছতে পারা।
- Undo/Redo।
- ভুল লেখা সংশোধন ও পুনরায় লেখা।
- একাধিক সম্ভাব্য লক্ষ্য থাকলে প্রশ্ন করে নিশ্চিত হওয়া।
- “সব মুছে দাও” জাতীয় বড় destructive action-এ নিশ্চিতকরণ বাধ্যতামূলক।

## ৬. Teacher-managed Custom Command Registry

শিক্ষক নিজের মতো command তৈরি ও পরিচালনা করতে পারবেন। এটি hardcoded alias-এর তালিকা হবে না; একটি নিয়ন্ত্রিত, নিরাপদ command registry হবে।

### ৬.১ শিক্ষক যা করতে পারবেন
- নতুন command তৈরি, সম্পাদনা, পরীক্ষা, enable/disable, delete, duplicate।
- বাংলা, ইংরেজি ও code-mixed alias যোগ।
- command action, parameter, target, scope, permission ও confirmation নির্ধারণ।
- Personal, Classroom, Organization ও Subject command pack।
- JSON export/import, version history, rollback এবং offline ব্যবহার।
- command test করার সময় dry-run/preview।

### ৬.২ উদাহরণ
- Command ID: `NEXT_LESSON_STEP`
- Alias: “পরের ধাপ দেখাও”, “show the next step”, “next step-টা দেখাও”।
- Action: `LESSON.NEXT_STEP`।
- শর্ত: পরবর্তী ধাপ আছে কি না, সেটি অনুমোদিত কি না, শিক্ষক অনুমতিপ্রাপ্ত কি না যাচাই।

### ৬.৩ নিরাপত্তা
Pipeline:
Authentication → Authorization → Schema/Parameter Validation → Context Validation → Permission Check → Destructive Confirmation → Execution → Audit Log।

- কেবল allow-listed action চলবে।
- arbitrary Python, JavaScript, shell বা SQL চালানোর সুযোগ command registry-তে থাকবে না।
- Model-generated code সরাসরি execute হবে না।
- প্রতিটি command-এর version, actor, timestamp, outcome ও প্রয়োজনীয় audit record থাকবে।

Editor অবস্থান: Teacher Settings → AI & Voice → Custom Commands।

## ৭. Avatar ও শিক্ষক-দৃশ্য

- Avatar-কে mouse দিয়ে click, hold, drag করা যাবে।
- বাম/ডান/উপরে/নিচে/সামনে/পেছনে সরানোর নিয়ন্ত্রণ।
- Rotate, Center, Reset ও smooth movement।
- শিক্ষক চাইলে avatar-কে বোর্ডের দিকে, শিক্ষার্থীদের দিকে বা নির্দিষ্ট স্থানে মুখ করাতে পারবেন।
- Gesture, pointing, writing posture ও উপযুক্ত facial/viseme animation ধাপে ধাপে যুক্ত হবে।
- নিম্নক্ষমতার কম্পিউটারে প্রথমে lightweight 2D avatar; উন্নত ডিভাইসে ঐচ্ছিক 3D avatar।
- Avatar কখনো আসল শিক্ষকের কর্তৃত্ব অতিক্রম করবে না।

## ৮. Teacher View ও Student Presentation View

দুটি আলাদা presentation layer থাকবে, কিন্তু একই authoritative classroom state ব্যবহার করবে।

### Teacher View
- Cursor, selection handle, editing controls।
- বোর্ডের object নির্বাচন/সরানো/resize/rotate।
- AI/ASR status, command confirmation, error ও debug information।
- শিক্ষক-শুধু নোট ও পরিচালনা নিয়ন্ত্রণ।

### Student View
- শুধু Avatar, board, lesson content, diagrams, animations ও অনুমোদিত presentation।
- Editing handle, private note, debug log বা teacher-only control দেখা যাবে না।
- শিক্ষার্থী সাধারণত read-only থাকবে।
- শিক্ষার্থীর কণ্ঠ/ইনপুট শিক্ষক-নিয়ন্ত্রণ pipeline-এ প্রবেশ করবে না।

## ৯. Universal Smart Whiteboard

একটি বিষয়-নিরপেক্ষ বোর্ড থাকবে, যার ওপর বিভিন্ন subject module কাজ করবে।

### ৯.১ বোর্ডের কনটেন্ট
- বাংলা, ইংরেজি ও mixed-language লেখা।
- Mathematical notation, equation, formula ও proof।
- Diagram, chart, graph, table, shape, arrow, number line।
- ছবি, annotation, technical drawing ও code snippet।
- 2D/3D model-এর embed বা interactive view।
- Timeline, map, flowchart, mind map ও concept map।

### ৯.২ Object ও editing
- প্রতিটি object-এর স্থায়ী unique ID।
- Create, update, select, move, resize, rotate, erase, restore।
- Group/Ungroup, layer order, lock/unlock।
- Undo/Redo, history, autosave, save/restore, replay।
- Object-targeted voice command।
- Board snapshot ও event history।

### ৯.৩ Rendering
- SVG/Canvas-ভিত্তিক rendering; প্রয়োজনে Konva বা সমতুল্য।
- গণিতের জন্য KaTeX/MathLive বা যাচাইকৃত সমাধান।
- Graph-এর জন্য উপযুক্ত plotting engine।
- Progressive stroke/line animation—আগে সঠিক কনটেন্ট তৈরি, পরে ধাপে ধাপে প্রদর্শন।
- Student View-তে board update নির্ভরযোগ্যভাবে পৌঁছাতে হবে।

## ১০. Subject-specific Teaching Tools

| বিষয় | বিশেষ টুল/উপস্থাপনা |
|---|---|
| গণিত | সূত্র, সমীকরণ, ধাপে ধাপে সমাধান, জ্যামিতি, গ্রাফ, পরিসংখ্যান |
| পদার্থবিজ্ঞান | ভেক্টর, free-body diagram, circuit, motion/optics simulation |
| রসায়ন | chemical equation, molecular model, reaction visualization, periodic table |
| জীববিজ্ঞান | cell, anatomy, organ, biological process, labeled diagram |
| Engineering | CAD/technical drawing, circuit, 3D model, block diagram |
| Medical | 3D anatomy, physiology, clinical case learning |
| Arts | drawing, painting, design canvas, image annotation |
| Commerce | ledger, journal, balance sheet, financial chart |
| Programming | code editor, syntax highlighting, code walkthrough |
| Geography | interactive map, terrain, spatial visualization |
| History | timeline, historical map, source comparison |
| Music | notation, rhythm, instrument/ear-training visual tools |

প্রতিটি টুল আলাদা module হিসেবে যুক্ত হবে। সব টুল সব কম্পিউটারে সমানভাবে চলবে—এমন প্রতিশ্রুতি দেওয়া যাবে না। Hardware profile, license, model size ও performance অনুযায়ী সক্ষমতা দেখাতে হবে।

## ১১. Deterministic Mathematics & Calculation Engine

গণিতের হিসাব LLM-এর অনুমানের ওপর ছেড়ে দেওয়া যাবে না।

প্রস্তাবিত workflow:
1. Input parse।
2. Syntax ও domain validation।
3. Deterministic calculation।
4. Step-by-step explanation তৈরি।
5. Result verification।
6. Board rendering।
7. Animation।
8. Teacher review/correction।
9. Student presentation।

প্রাথমিকভাবে:
- Arithmetic, fraction, decimal, percentage।
- Ratio, proportion, GCD/LCM।
- Algebra, expansion, factorization, simplification।
- Linear/quadratic/simultaneous equations।
- Exponents, logarithms, sequence/series।
- Geometry, line, angle, triangle, quadrilateral, circle।
- Theorem, construction, proof।
- Trigonometry, statistics, graph, table।

ভবিষ্যতে:
- Vectors, matrices, limits।
- Differentiation, integration।
- Probability, advanced statistics।
- Differential equations, linear algebra, numerical methods।

LLM কেবল structured action প্রস্তাব করবে; backend validate না করা পর্যন্ত তা board বা calculation state-এ commit হবে না।

## ১২. AI Speech, Voice ও Language System

### ১২.১ ভাষা
- বাংলা।
- ইংরেজি।
- বাংলা-ইংরেজি code-switching।
- ভবিষ্যতে অন্যান্য ভাষা module হিসেবে।

### ১২.২ ASR — Speech-to-Text
- শিক্ষক-নির্দেশিত voice capture।
- বাংলা ও ইংরেজি recognition।
- VAD দিয়ে speech segment শনাক্ত।
- Speaker separation/teacher identification প্রয়োজন অনুযায়ী।
- ভুল বা অনিশ্চিত transcription-এর confidence handling।
- Offline-capable model অগ্রাধিকার।
- শিক্ষার্থীর microphone stream শিক্ষক-নির্দেশ recognizer-এ পাঠানো যাবে না।

### ১২.৩ TTS — Text-to-Speech
- বাংলা/ইংরেজি voice।
- নির্বাচিত voice ও speaking rate।
- সংক্ষিপ্ত spoken feedback ও accessibility।
- AI voice ব্যবহার করলে তা শিক্ষককে প্রতিস্থাপন করবে না; শিক্ষক চাইলে বন্ধ রাখতে পারবেন।
- Voice model-এর license, commercial use ও redistribution অধিকার যাচাই করতে হবে।

### ১২.৪ Avatar lip-sync
- Speech timing থেকে viseme/mouth movement।
- Low-end mode-এ lightweight mouth animation।
- উন্নত mode-এ 3D morph target/animation।
- Audio ও animation sync পরীক্ষা।

### ১২.৫ সম্ভাব্য প্রযুক্তি যাচাই
- ASR: whisper.cpp, Sherpa-ONNX, IndicConformer বা উপযুক্ত বিকল্প—বাংলা accuracy ও license benchmark করে নির্বাচন।
- VAD: Silero বা WebRTC VAD-জাতীয় বিকল্প।
- Speaker verification: SpeechBrain ECAPA-TDNN-জাতীয় বিকল্প—প্রয়োজন ও privacy যাচাই সাপেক্ষে।
- TTS: বাংলা সমর্থন, quality, runtime ও redistribution rights যাচাই করে মডেল নির্বাচন।
- কোনো প্রযুক্তি কেবল নাম দেখে চূড়ান্ত করা যাবে না; বাস্তব benchmark ও license review বাধ্যতামূলক।

## ১৩. Lesson, Curriculum ও Content Management

- দেশ/বোর্ড/কারিকুলাম নির্বাচন।
- Class/course/semester/subject/chapter/topic hierarchy।
- Lesson plan, learning objective ও prerequisite।
- Slide/board sequence, teaching notes ও reference।
- ছবি, PDF, document, presentation ও media সংযুক্তি।
- Chapter-wise question, practice, quiz ও assignment।
- Lesson template, reusable content ও teacher library।
- বাংলা/ইংরেজি edition।
- Versioning, source attribution ও content provenance।
- AI-generated content হলে draft/verification status দেখাতে হবে।
- পাঠ্যবই/বোর্ডের উৎস ছাড়া কোনো কনটেন্টকে official বলা যাবে না।

## ১৪. Student Classroom ও Live Sharing

- শিক্ষক Share Classroom চাপলে secure link ও QR তৈরি।
- Copy link এবং native share support যেখানে সম্ভব।
- শিক্ষার্থী browser থেকে Student View খুলবে।
- LAN-এ internet ছাড়াই একই local network-এর শিক্ষার্থীদের যুক্ত করার ব্যবস্থা।
- দূরবর্তী শিক্ষার্থীদের জন্য internet ও relay/media infrastructure লাগবে।
- শিক্ষক sharing Start/Pause/Resume/Stop করতে পারবেন।
- Public, unlisted, password-protected, invitation-only ও expiry option—নিরাপদভাবে বাস্তবায়ন সাপেক্ষে।
- Teacher link revoke করতে পারবেন।
- শিক্ষার্থী read-only থাকবে; অনুমোদিত Q&A/chat/poll আলাদা channel।
- Connection loss হলে reconnect, snapshot sync ও missed event recovery।
- একাধিক viewer-এর জন্য adaptive delivery ও bounded queue।
- Social media-তে link share করা যাবে; কিন্তু social media-তে link পোস্ট করলেই native live streaming হয় না। Platform embed/streaming support আলাদাভাবে যাচাই করতে হবে।
- Internet বিচ্ছিন্ন হলে স্থানীয় শিক্ষক-ক্লাস চলবে; remote student connection সাময়িক বন্ধ হতে পারে।

## ১৫. Assessment ও Student Progress

- MCQ, short answer, descriptive/CQ, quiz ও assignment।
- Topic-wise practice ও revision।
- Answer key ও explanation।
- Teacher review ও manual marking।
- Student progress, attendance ও performance summary।
- Class/subject/topic ভিত্তিক report।
- Academic integrity ও privacy।
- AI marking হলে confidence, rubric এবং teacher override থাকবে; AI score চূড়ান্ত ধরে নেওয়া যাবে না।

## ১৬. Bilingual UI ও Bengali Typography

- UI, board, command, transcript, narration, error, help ও documentation বাংলা/ইংরেজি সমর্থন করবে।
- Language switch ভবিষ্যতের লেখা/নির্দেশ/বর্ণনার ভাষা বদলাবে; পুরোনো board content স্বয়ংক্রিয়ভাবে অনুবাদ করবে না।
- বাংলা যুক্তাক্ষর, কার-ফলা, মাত্রা, punctuation ও mixed math text পরীক্ষা করতে হবে।
- সম্ভাব্য font: Noto Sans Bengali, Hind Siliguri, Nirmala UI; English-এর জন্য Inter/Arial বা উপযুক্ত বিকল্প।
- Font embedding/redistribution license যাচাই।
- Font না থাকলেও packaged font থেকে render হবে।

## ১৭. Desktop App, Installer ও Offline-first লক্ষ্য

### ১৭.১ ব্যবহারকারীর অভিজ্ঞতা
শিক্ষক Windows কম্পিউটারে installer চালিয়ে V-Class ইনস্টল করবেন এবং Start Menu/Desktop থেকে চালু করবেন। সাধারণ ব্যবহারকারীর আলাদা করে Node.js, Python, Rust, npm, database, speech engine, browser বা AI runtime ইনস্টল করার প্রয়োজন হওয়া উচিত নয়।

### ১৭.২ Packaged components
চূড়ান্ত self-contained installer-এ প্রয়োজন অনুযায়ী:
- Desktop shell ও frontend।
- Local backend/runtime।
- Database ও migration।
- Fonts, icons, assets।
- AI runtime ও নির্বাচিত offline models।
- Speech/VAD/TTS components।
- License notices ও third-party attribution।
- Updater/diagnostics।
- Recovery/uninstall ব্যবস্থা।

সব model সব সময় RAM-এ লোড থাকবে না; feature ব্যবহারের সময় demand-based load হবে।

### ১৭.৩ Offline mode
ইন্টারনেট ছাড়াই সমর্থিত ক্ষেত্রে:
- App launch।
- Local classroom।
- Whiteboard ও content editing।
- Local save/load।
- Math engine।
- Installed offline speech/AI modules।
- Local network classroom, যদি LAN পাওয়া যায়।

Internet লাগতে পারে:
- Remote student streaming।
- Cloud backup/sync।
- Updates/downloads।
- Optional cloud AI।
- Licensing/activation—যদি business model-এ থাকে; offline grace/clear policy বিবেচনা করতে হবে।

### ১৭.৪ বাস্তবতার সীমা
Self-contained installer, signed installer, offline AI model bundle এবং browser-free student experience—এসব আলাদা engineering deliverable। কোনো launcher থাকলেই সেটিকে পূর্ণ self-contained installer বলা যাবে না। Build ও বাস্তব Windows test ছাড়া সম্পন্ন বলে দাবি করা যাবে না।

## ১৮. Hardware-aware Performance Mode

প্রথম পরীক্ষার কম্পিউটার:
- OS: Windows 11।
- RAM: 8 GB।
- CPU: Intel Core i3; সঠিক generation/model এখনো নিশ্চিত নয়।
- GPU: Intel Integrated Graphics।
- Dedicated NVIDIA/AMD GPU নিশ্চিত নয়।

### ১৮.১ এই কম্পিউটারের জন্য প্রাথমিক নীতি
- CPU-first/low-memory profile।
- GPU acceleration optional; CUDA ধরে নেওয়া যাবে না।
- DirectML/OpenVINO বা অন্য acceleration কেবল compatibility ও benchmark সফল হলে।
- 3D avatar ও ভারী simulation default off।
- Lightweight 2D avatar।
- ASR/TTS একসঙ্গে বড় model load না করা।
- Quantized, ছোট model benchmark করে নির্বাচন।
- Background worker ও bounded queue।
- Memory pressure হলে অপ্রয়োজনীয় module unload।
- Board rendering lightweight রাখা।
- UI ও AI service-এর redundant process কমানো।
- Local SQLite ও recovery-first persistence।

### ১৮.২ Hardware detection
- CPU model/core।
- RAM total/available।
- GPU name/type/VRAM/shared memory (যা OS থেকে নির্ভরযোগ্যভাবে পাওয়া যায়)।
- Storage free space।
- Microphone/speaker।
- Windows version।
- WebView/runtime dependency।
- Hardware profile অনুযায়ী supported mode ও সতর্কতা।

### ১৮.৩ প্রস্তাবিত পরীক্ষার লক্ষ্য—এগুলো এখনো মাপা ফল নয়
- Startup < 10 seconds লক্ষ্য।
- Whiteboard interaction p95 < 50 ms লক্ষ্য।
- সাধারণ animation ≥ 30 FPS লক্ষ্য।
- UI response p95 < 100 ms লক্ষ্য।
- Simple local math < 500 ms লক্ষ্য।
- 2-hour stability test।
- CPU/RAM/GPU, p50/p95/p99, dropped frames ও queue depth মাপতে হবে।

বাস্তব ব্যবহারকারীর কম্পিউটারে benchmark না করে কোনো performance target achieved বলা যাবে না। Intel Core i3-এর generation/model জানলে আরও সুনির্দিষ্ট profile করা যাবে।

## ১৯. প্রস্তাবিত প্রযুক্তিগত স্থাপত্য

![V-Class architecture](images/system_architecture.png)

বর্তমান repository-তে যা বাস্তবে আছে তা আগে যাচাই করতে হবে; নথির প্রযুক্তি-তালিকা কোনো অন্ধ rewrite নির্দেশ নয়। বিদ্যমান TypeScript/React, Node launcher ও Rust/SQLite অংশ থাকলে সেগুলো audit করে পুনর্ব্যবহারযোগ্য হলে বজায় রাখতে হবে।

### ১৯.১ সম্ভাব্য stack
- Frontend: React + TypeScript + Vite।
- UI: CSS/Tailwind/shadcn—প্রকৃত প্রয়োজন ও bundle size বিবেচনায়।
- State: বর্তমান state management যথেষ্ট হলে সেটিই; অকারণে Zustand যোগ নয়।
- Desktop: Tauri 2 + Rust সম্ভাব্য লক্ষ্য; build/test না হওয়া পর্যন্ত বর্তমান launcher বাদ নয়।
- Local core: Rust, Tokio, Serde।
- Local database: SQLite।
- Remote backend: প্রয়োজন হলে Go/Node service।
- Realtime: WebSocket; media-র জন্য WebRTC।
- AI service: প্রয়োজনমতো Python/ONNX Runtime বা native runtime।
- Whiteboard: SVG/Canvas/Konva।
- Math: deterministic custom engine/SymPy-জাতীয় verified engine।
- 3D: Three.js/React Three Fiber বা উপযুক্ত GLB viewer—low-end fallback সহ।

### ১৯.২ যোগাযোগ
- HTTP: session, configuration, file operations।
- WebSocket: board events, presence, classroom state।
- WebRTC: live audio/video/media—প্রয়োজন অনুযায়ী।
- Internal gRPC/protobuf কেবল বাস্তব প্রয়োজন হলে।
- Event ID, sequence number, idempotency, bounded queue, backpressure, snapshot ও reconnect recovery।

### ১৯.৩ Data authority ও sync
- Offline local class-এ local database authoritative।
- Cloud classroom হলে server-authoritative session policy।
- Conflict resolution স্পষ্ট হতে হবে।
- Automatic sync-এ silent overwrite নয়; conflict log ও recovery থাকতে হবে।

## ২০. Database ও সংরক্ষণ

- User/teacher profile।
- Classroom/session।
- Course/subject/curriculum।
- Lesson/chapter/topic।
- Board object ও event history।
- Voice command registry ও versions।
- Media/file metadata।
- Student membership ও permissions।
- Assessment, submissions ও results।
- Settings, device profile ও logs।
- Sync state, backup metadata ও audit log।

SQLite local-first; PostgreSQL remote/multi-tenant service প্রয়োজন হলে। Database migration, backup, restore, corruption recovery ও export/import আবশ্যক।

## ২১. Security, Privacy ও Safety

- Password hashing: Argon2id বা উপযুক্ত আধুনিক পদ্ধতি।
- Short-lived access token, rotating refresh token।
- MFA/passkeys—যেখানে প্রয়োজন।
- RBAC + প্রয়োজনমতো ABAC।
- Server-side authorization; client-side UI hide করাই নিরাপত্তা নয়।
- TLS 1.2+; সম্ভব হলে TLS 1.3; WebSocket-এ WSS।
- WebRTC-তে DTLS-SRTP।
- Origin validation, secure cookie, CSP, CORS allowlist।
- SQL parameterization।
- Tenant isolation।
- Encrypted backup ও sensitive data protection।
- Audit log ও security event।
- Prompt injection ও untrusted content defense।
- Model output সরাসরি action execute করবে না।
- Teacher/student permissions আলাদা।
- Minor student privacy, recording consent, retention policy ও deletion policy।
- Voice/biometric data ন্যূনতম সংগ্রহ; retention ও deletion নিয়ন্ত্রণ।
- OWASP ASVS Level 2-কে প্রাথমিক security baseline হিসেবে বিবেচনা।
- Dependency scanning, secret scanning, SBOM ও license review।
- Security review ছাড়া public classroom link উন্মুক্ত নয়।

## ২২. Accessibility ও Usability
- Keyboard navigation।
- বড় ও স্পষ্ট control।
- Screen reader-এর উপযোগী label।
- Captions/transcript।
- Adjustable font size ও contrast।
- Color-এর পাশাপাশি text/icon দিয়ে status বোঝানো।
- Touchscreen ও mouse উভয়ের ব্যবহার।
- কম bandwidth ও ছোট screen-এর Student View।
- বাংলা UI-তে স্বাভাবিক শব্দচয়ন।

## ২৩. Content, copyright ও licensing
- NCTB/বোর্ড/বিশ্ববিদ্যালয়/প্রকাশকের কনটেন্টের ব্যবহারাধিকার যাচাই।
- Third-party image, font, 3D model, audio, AI model ও library-এর license সংরক্ষণ।
- Commercial redistribution নিষিদ্ধ এমন model installer-এ bundle করা যাবে না।
- প্রতিটি lesson-এর source ও verification status।
- AI-generated educational content-এ ভুলের ঝুঁকি এবং শিক্ষক যাচাই।
- Medical/engineering-এর safety-critical বিষয় বিশেষজ্ঞ দ্বারা review করা।

## ২৪. Project repository ও development discipline

মূল repository:
`https://github.com/shahrukh275/V-class`

- Existing repository ও `main` branch-এ কাজ; আলাদা replacement repository নয়।
- কাজের আগে branches, remotes, commits, source, tests, scripts, assets ও docs audit।
- বাস্তব code change, test, build, commit, push এবং remote SHA যাচাই।
- Force push নয়।
- `PROJECT_STATUS.md`-এ milestone, test count, known limitation, commit SHA ও next step হালনাগাদ।
- Documentation ও implementation-এর মধ্যে বিরোধ থাকলে বাস্তব code-কে যাচাই করে status সংশোধন।
- কোনো test না চালিয়ে pass বলা যাবে না।
- User-এর Windows machine-এ test না করে user-hardware benchmark দাবি নয়।
- Security, packaging ও performance-কে আলাদা acceptance gate হিসেবে ধরা।

## ২৫. ধাপে ধাপে বাস্তবায়ন পরিকল্পনা

### Phase 0 — Repository audit ও requirement baseline
- সম্পূর্ণ repo audit।
- Existing feature বনাম planned feature তালিকা।
- Build/test/CI পুনরায় যাচাই।
- Architecture decision record।
- Feature matrix ও acceptance criteria।
- Dependency/license inventory।

### Phase 1 — Reliable desktop foundation
- Windows installer strategy।
- Self-contained runtime packaging।
- Hardware detection।
- SQLite persistence ও recovery।
- Offline classroom ও whiteboard।
- Low-memory mode।
- Signed installer ও uninstall/update plan।

### Phase 2 — Teacher-controlled voice workflow
- Bengali/English ASR benchmark।
- Teacher-only audio pipeline।
- Writing state machine।
- Pause/resume/stop।
- Targeted erase/correction।
- Custom Command Registry।
- Audit ও confirmation।

### Phase 3 — Universal whiteboard ও lesson system
- Stable board object model।
- Teacher/Student rendering separation।
- Lesson/curriculum manager।
- Math engine।
- Graph, diagram, chart, code ও content tools।
- Save/replay/export।

### Phase 4 — Subject modules
- Science tools।
- Engineering tools।
- Medical learning tools।
- Arts/Humanities tools।
- Commerce tools।
- IT/programming tools।
- Agriculture, law, social science, vocational ইত্যাদি।
- প্রতিটি module-এর নিজস্ব tests ও licensing review।

### Phase 5 — Avatar, TTS ও visualization
- Lightweight 2D avatar।
- Bengali TTS।
- Lip-sync।
- 3D avatar optional।
- 3D model viewer ও simulation integration।
- Low-end fallback।

### Phase 6 — Student sharing ও realtime
- Secure classroom link/QR।
- LAN mode।
- Remote streaming/relay।
- Reconnect ও snapshot sync।
- Adaptive delivery।
- Read-only Student View।
- Multi-viewer load test।

### Phase 7 — Assessment ও analytics
- Quiz/MCQ/CQ/assignment।
- Manual + assisted marking।
- Progress report।
- Teacher override।
- Privacy controls।

### Phase 8 — Institution/B2B (পরে, প্রয়োজন হলে)
- Organization/tenant।
- Multiple teachers/classes।
- Role and policy management।
- Institution reporting।
- Subscription/licensing।
- Admin portal।

## ২৬. পরীক্ষা ও Acceptance Criteria

প্রতিটি ফিচারের জন্য:
- Unit test।
- Integration test।
- End-to-end test।
- Offline test।
- Low-memory test।
- Bengali text/rendering test।
- Teacher/student permission test।
- Failure/recovery test।
- Security test।
- License review।

বিশেষ acceptance:
1. শিক্ষার্থীর কথা teacher command হিসেবে ধরা যাবে না।
2. Pause/resume-এ লেখা হারাবে বা duplicate হবে না।
3. Ambiguous erase-এ confirmation চাইবে।
4. Student View-তে private teacher controls দেখা যাবে না।
5. Offline-এ local board save/load হবে।
6. Reconnect হলে board state recover হবে।
7. Invalid math result board-এ commit হবে না।
8. Unsupported subject tool-কে supported বলে দেখানো হবে না।
9. Installer-এ external manual runtime dependency থাকলে তা স্পষ্টভাবে দেখাতে হবে; লক্ষ্য হলো dependency bundle করা।
10. 8GB RAM/i3/Intel integrated graphics-এ বাস্তব benchmark রিপোর্ট দিতে হবে।
11. 2-hour stability test ও resource usage report।
12. Build artifact ও SHA/checksum যাচাই।

## ২৭. Known limitations ও সতর্কতা

- বর্তমান repository-র প্রতিটি ফাইল ও প্রতিটি feature এই নথি তৈরির সময় পুনরায় পূর্ণাঙ্গ audit করা হয়নি।
- আগের status report-এ কিছু milestone/test count ভিন্ন ছিল; তাই সেগুলোকে নতুন করে CI ও source দিয়ে যাচাই করতে হবে।
- Bengali ASR/TTS quality, speaker separation, 3D performance ও medical/engineering simulation capability benchmark ছাড়া নিশ্চিত নয়।
- 8GB RAM-এ সব AI model একসঙ্গে চালানো বাস্তবসম্মত নাও হতে পারে।
- Remote classroom internet/relay ছাড়া সম্ভব নয়; LAN classroom ও remote classroom আলাদা।
- Social media link share মানেই native live broadcast নয়।
- Installer, signing, offline model packaging ও automatic update পৃথকভাবে যাচাই করতে হবে।
- কোনো feature-কে “সম্পূর্ণ” বলা যাবে কেবল implementation, tests ও acceptance evidence থাকলে।

## ২৮. প্রথম পরীক্ষার কম্পিউটারে করণীয়

প্রথম target:
- Windows 11
- 8 GB RAM
- Intel Core i3
- Intel Integrated Graphics

প্রথমে:
1. CPU-এর exact model/generation সংগ্রহ।
2. RAM usage ও free storage যাচাই।
3. Microphone/speaker পরীক্ষা।
4. Hardware detection report তৈরি।
5. Low-memory mode চালু।
6. Board-only baseline benchmark।
7. Math engine benchmark।
8. ASR model আলাদাভাবে benchmark।
9. TTS আলাদাভাবে benchmark।
10. তারপর combined workload পরীক্ষা।
11. 2-hour stability test।
12. ফলাফল অনুযায়ী model size ও feature profile নির্ধারণ।

## ২৯. V-Class-এর চূড়ান্ত লক্ষ্য

V-Class এমন একটি সফটওয়্যার হবে যেখানে:
- একজন শিক্ষক নিজের কম্পিউটারে অ্যাপ ইনস্টল করে ক্লাস নিতে পারবেন।
- Science, Engineering, Medical, Arts, Commerce, IT-সহ সব ক্ষেত্রের ক্লাস নেওয়ার কাঠামো থাকবে।
- প্রাথমিক থেকে বিশ্ববিদ্যালয় ও পেশাগত শিক্ষাস্তর পর্যন্ত course তৈরি করা যাবে।
- শিক্ষক স্বাভাবিক কথায় AI-সহায়ক বোর্ড নিয়ন্ত্রণ করবেন।
- AI শিক্ষককে অনুসরণ করবে; নিজে থেকে ক্লাসের কর্তৃত্ব নেবে না।
- বোর্ডে লেখা, সূত্র, ছবি, ডায়াগ্রাম, graph, code, 2D/3D ও simulation উপস্থাপন করা যাবে।
- শিক্ষার্থীরা browser থেকে নিরাপদে ক্লাস দেখবে।
- Internet না থাকলেও local teaching workflow চলবে।
- কম ক্ষমতার কম্পিউটারে lightweight mode থাকবে।
- প্রয়োজন হলে উন্নত hardware/cloud-এ উন্নত মডিউল ব্যবহার করা যাবে।
- নতুন বিষয় ও টুল module হিসেবে যুক্ত করা যাবে।

**সারকথা:** V-Class শুধু Virtual Classroom নয়; এটি হবে একটি Universal Teaching & Learning Platform—যার কেন্দ্রে থাকবেন আসল শিক্ষক, আর AI, whiteboard, subject engines, avatar, simulation ও student delivery হবে তাঁর সহায়ক ব্যবস্থা।

---

## পরিশিষ্ট A — বাস্তবায়নের সময় যে বিষয়গুলো সিদ্ধান্ত নিতে হবে
- Exact i3 CPU model ও storage capacity।
- প্রথম release-এ কোন কোন subject module বাস্তবভাবে অন্তর্ভুক্ত হবে।
- Offline ASR/TTS model ও license।
- Tauri বনাম বর্তমান launcher-এর verified migration path।
- 2D/3D avatar-এর release scope।
- Remote streaming provider/self-hosted architecture।
- Subscription/licensing এবং offline activation policy।
- Student chat/audio/video permissions।
- Content upload, copyright ও retention policy।
- B2B launch-এর সময় ও scope।

## পরিশিষ্ট B — অগ্রাধিকার নীতি
1. নিরাপদ ও নির্ভরযোগ্য শিক্ষক-নিয়ন্ত্রণ।
2. Data loss ছাড়া board workflow।
3. Offline local classroom।
4. 8GB RAM-এ ব্যবহারযোগ্য low-memory mode।
5. Bengali speech/typing/rendering।
6. Subject-specific tools।
7. Student sharing।
8. 3D/advanced AI—hardware ও license অনুযায়ী।
9. Institution/B2B—পরবর্তী ধাপ।

**এই নথি একটি পূর্ণাঙ্গ requirements baseline। এটি নিজে থেকে কোনো feature implement বা benchmark করে না; implementation status আলাদা evidence দিয়ে হালনাগাদ করতে হবে।**

## পরিশিষ্ট C — বাস্তবায়ন অবস্থা হালনাগাদ (২০২৬-১২-২৮)

> এই নথিটি requirement baseline; নিচের অংশ implementation evidence, যা code ও test দিয়ে যাচাই করা।
> বিস্তারিত ও commit SHA: `PROJECT_STATUS.md` (Milestone 32) ও `docs/03-architecture/decision-log.md` (ADR-058)।

**নতুন যা বাস্তবায়িত হয়েছে — Class 9 NCTB science pack (`apps/web/src/engine/science.ts`)**

- **পদার্থবিজ্ঞান:** ১৪টি সূত্র (`v = u + at`, `s = ut + ½at²`, `v² = u² + 2as`, `F = ma`, `W = Fs`,
  `P = W/t`, `K = ½mv²`, `U = mgh`, `V = IR`, `P = VI`, `H = I²Rt`, `ρ = m/V`, `v = fλ`, `T = 1/f`) —
  প্রতিটি রাশির জন্য আলাদা inverse, উত্তরে SI একক। বাংলা/ইংরেজি/মিশ্র কমান্ড কাজ করে
  (`বল বের করো m=5 a=2`, `force বের করো m=5 a=2`, `find force m=5 a=2`)।
- **রসায়ন:** element-count matrix থেকে একক-ভারসাম্য integer সমীকরণ (বracket সহ `Ca(OH)2`, `Al2(SO4)3`)।
  `H2 + O2 = H2O সমান করো` লিখে সন্তুলিত সমীকরণ বোর্ডে যায়।
- **শব্দকোষ:** প্রায় ৬০টি দ্বিভাষিক (bn+en) সংজ্ঞা — পদার্থ/রসায়ন/জীববিজ্ঞান, সাধারণ ও উচ্চতর গণিত,
  ইংরেজি ব্যাকরণ/অলংকার, বাংলা ব্যাকরণ। `কোষ কী`, `define cell` — দুইভাবেই চলে।
- **নীতি:** ভুল হলে অনুমান নয়, প্রশ্ন করে। সারণির বাইরের সূত্র, একাধিক ভারসাম্যের বিক্রিয়া বা
  অজানা শব্দ প্রত্যাখ্যান করা হয়।
- **Evidence:** `tests/science.test.ts`-এ ৩০টি নতুন test; web **৫৫৮ সবুজ / ৪৩ ফাইল**; `tsc --noEmit`,
  `npm run build` ও free-only gate পরিষ্কার।

**এখনো যা করা হয়নি (এবং "সম্পূর্ণ" বলে দাবি করা হবে না)**

- bundled বাংলা ASR/TTS মডেল নেই; ভয়েস কেবল ব্রাউজার transcript-এর মাধ্যমে পৌঁছায়, তাই বাংলা
  recognition quality অমাপা।
- ইংরেজি/বাংলা সাহিত্যের comprehension, essay বা open-ended প্রশ্ন determinant নয় — সমাধান করা হয় না।
- redox/charge balancing, molar mass, 3D subject simulation (circuit, molecular, anatomy) এখনো নেই।
- accounts, proctoring, TURN/SFU, bundled offline model — আগের মতোই বাকি (দেখুন `KNOWN_LIMITATIONS.md`)।

### সংযোজন (v2, ২০২৬-১২-২৮) — গণিত সূত্র, মোলার ভর, Python `/science`

- সূত্র-সারণি এখন **২৩টি**: ১৪টি পদার্থবিজ্ঞান + ৯টি সাধারণ/উচ্চতর গণিত (বৃত্তের ক্ষেত্রফল ও পরিধি,
  আয়ত/ত্রিভুজের ক্ষেত্রফল, পিথাগোরাস, সিলিন্ডার/গোলকের আয়তন, সরল মুনাফা, চাপ)। প্রতিটি রাশির জন্য
  inverse ও একক — `বৃত্তের ক্ষেত্রফল বের করো r=7`, `অতিভুজ বের করো a=3 b=4`,
  `সরল মুনাফা বের করো P=1000 r=5 t=2` কাজ করে।
- **মোলার ভর** যোগ হয়েছে: `M = Σ(count × atomic weight)`; `H2O এর মোলার ভর বের করো` → `M = 18.015 g/mol`।
  অজানা মৌল হলে অনুমান নয়, প্রত্যাখ্যান।
- **Python second opinion**: `services/ai/vclass_ai/science.py` (stdlib only) → local service-এ `/science`,
  Rust proxy-র explicit allow-list-এ `/science`, ৮টি pytest case। অফলাইন TypeScript table-ই প্রধান পথ।
- Evidence: web **৫৭৮ সবুজ / ৪৪ ফাইল** (৪৭ science + ৩ ai-client); `tsc`, `npm run build`, free-only gate
  পরিষ্কার; Python-এর ৮টি case SymPy ছাড়াই পাস। Rust-এর নতুন allow-list test এখানে compile করা যায়নি
  (cargo ইনস্টল নেই), তাই তা দাবি করছি না।
- **বাকি**: bundled বাংলা ASR/TTS, ইংরেজি/বাংলা সাহিত্যের comprehension/essay, redox/charge balancing,
  3D subject simulation (circuit/molecular/anatomy), accounts/proctoring/TURN-SFU।

### সংযোজন (v3, ২০২৬-১২-২৮) — সাত বিষয়ের reference breadth

- শব্দকোষ এখন **~১৩০টি** দ্বিভাষিক এন্ট্রি: ইংরেজি ব্যাকরণ ও অলংকার (parts of speech, voice, narration,
  degree, article, punctuation, simile/metaphor, irony), বাংলা ব্যাকরণ ও সাহিত্য (বচন, লিঙ্গ, পুরুষ,
  ক্রিয়ার কাল, বাচ্য, বাগধারা, প্রবাদ, উপমা, রূপক, কবিতা, গল্প, নাটক, প্রবন্ধ, জীবনী), জীববিজ্ঞান
  (রক্ত, হৃদপিণ্ড, নিউরন, বাস্তুতন্ত্র, খাদ্য শৃঙ্খল, ক্রোমোজোম, জিন, হরমোন), রসায়ন (আয়নিক/সমযোজী বন্ধন,
  পর্যায় সারণি, আইসোটোপ, দ্রবণ, প্রশমন) এবং উচ্চতর/সাধারণ গণিত (গুণোত্তর ধারা, ম্যাট্রিক্স, বিন্যাস,
  সমাবেশ, সম্ভাবনা, গড়, লাভ-ক্ষতি)।
- `pronoun কী`, `what is a neuron`, `সমাস কী` — বাংলা/ইংরেজি/মিশ্র তিন মোডেই `define` কাজ করে।
  English article (a/an/the) lookup-এর আগে বাদ যায়; অজানা শব্দ প্রত্যাখ্যাত হয়।
- Evidence: web **৫৮৮ সবুজ / ৪৪ ফাইল** (৫৭ science); `tsc`, `npm run build`, free-only gate পরিষ্কার।
- **সীমা**: সাহিত্যের comprehension/essay এবং voice/narration-এর **বাক্য-রূপান্তর** করা হয় না;
  শব্দকোষ "X কী" উত্তর দেয়, "এই বাক্যটি বদলে লেখো" নয়।

### সংযোজন (v4, ২০২৬-১২-২৮) — ইংরেজি/বাংলা ব্যাকরণের নির্দিষ্ট কাজ

- নতুন `engine/grammar.ts`: synonym/antonym তালিকা, ২২টি বিশেষণের তিন degree, সন্ধি বিচ্ছেদ ও সমাস।
  আলাদা কমান্ড নয় — `define` op-ই ব্যবহার হয়; বোর্ডে লেখে `synonym of happy: joyful, glad, cheerful.`
- তিন মোড: `synonym of happy` / `degree of good` (English-only); `happy এর সমার্থক শব্দ` /
  `বিদ্যালয়ের সন্ধি বিচ্ছেদ` / `রাজপুত্রের সমাস` (Bangla-only); `happy এর synonym কী` / `good এর degree` (mixed)।
- অজানা শব্দে অনুমান নয় — কোনো action তৈরি হয় না।
- Evidence: **১৫টি নতুন grammar টেস্ট**; web **৬০৩ সবুজ / ৪৫ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: voice change/narration/degree-এর বাক্য-রূপান্তর এবং সাহিত্যের comprehension/essay করা হয় না।

### সংযোজন (v5, ২০২৬-১২-২৮) — উচ্চতর/সাধারণ গণিতের ক্যালকুলেটর

- নতুন `engine/higher.ts`: আদর্শ কোণের ত্রিকোণমিতি (`sin 30 = 1/2 = 0.5`), পূর্ণসংখ্যা লগারিদম
  (নাহলে আনুমানিক বলে চিহ্নিত), সমান্তর/গুণোত্তর ধারার n-তম পদ ও যোগফল, nPr/nCr, সরল সম্ভাবনা।
  নতুন `higher` SCIENCE op হিসেবে যুক্ত।
- তিন মোড: `sin 30` / `log base 2 of 8` / `ncr 5 2` (English-only); `সমান্তর ধারার ১০তম পদ a=2 d=3` /
  `সম্ভাবনা ৩ ১০` (Bangla-only); মিশ্র কীওয়ার্ড।
- অ-আদর্শ কোণ, `r > n`, `favourable > total` — অনুমান নয়, কারণসহ প্রত্যাখ্যান।
- Evidence: **২৭টি নতুন higher টেস্ট**; web **৬৩০ সবুজ / ৪৬ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: যেকোনো কোণ, সাধারণ symbolic calculus (ঐচ্ছিক SymPy), বাক্য-রূপান্তর, সাহিত্য — এখনো বাকি।

### সংযোজন (v6, ২০২৬-১২-২৮) — ইংরেজি/বাংলা বাক্য-রূপান্তর (voice, narration, বাচ্য, উক্তি)

- নতুন `engine/transform.ts`: নির্দিষ্ট বাক্যের তালিকা — English voice/narration এবং বাংলা বাচ্য/উক্তি;
  `define` op দিয়েই কাজ করে।
- তিন মোড: `change the voice: He writes a letter.` / `change the narration: He said, "I am happy."`
  (English-only); `আমি ভাত খাই। এর বাচ্য পরিবর্তন` / `সে বলল, "আমি ভালো আছি।" এর উক্তি পরিবর্তন`
  (Bangla-only); `He said, "I am happy." এর narration পরিবর্তন` (mixed)।
- তালিকার বাইরের বাক্য রূপান্তর হয় না; `voice কী` এখনো অভিধানের সংজ্ঞা দেয়।
- Evidence: **১০টি নতুন transform টেস্ট**; web **৬৪০ সবুজ / ৪৭ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: যেকোনো বাক্যের সাধারণ transformer, সাহিত্য comprehension/essay — এখনো বাকি।

### সংযোজন (v7, ২০২৬-১২-২৮) — ভরবেগ ও রসায়নের সংখ্যাগত সমস্যা

- `engine/science.ts`-এ ৩টি নতুন সূত্র: ভরবেগ `p = mv`, মোল `n = m/M`, মোলারিটি `C = n/V`; প্রতিটি
  প্রতীক ধরে সমাধান, এককসহ। মোট সূত্র **২৬টি** (১৫ পদার্থ, ৯ গণিত, ২ রসায়ন)।
- তিন মোডে: `ভরবেগ বের করো m=2 v=3`, `n বের করো m=36 M=18`, `C বের করো n=0.5 V=2`;
  বাংলা কীওয়ার্ড `মোল` মোলারিটির বদলে মোল সূত্র বেছে নেয়।
- অজানা মান থাকলে প্রশ্ন, শূন্য দিয়ে ভাগ হলে ত্রুটি — অনুমান নয়।
- Evidence: **৯টি নতুন physics-extra টেস্ট**; web **৬৪৯ সবুজ / ৪৮ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: গ্যাস সমীকরণ (মোলারিটির সঙ্গে প্রতীক ভাগাভাগি), শতকরা সংযুক্তি, redox — এখনো বাকি।

### সংযোজন (v8, ২০২৬-১২-২৮) — গ্যাস সমীকরণ ও শতকরা সংযুক্তি (`chem` op)

- `engine/science.ts`-এ নতুন `chem` op: `PV = nRT`-এর যেকোনো একটি অজানা রাশি (P, V, n, T) SI এককে
  (Pa, m³, mol, K, R = 8.314) এবং কোনো যৌগে একটি মৌলের ভর-শতকরা।
- তিন মোডে: `gas law P=101325 V=0.0249 n=1` / `percentage of O in H2O` (English-only);
  `গ্যাস সমীকরণ P=101325 V=0.0249 n=1` / `H2O তে H এর শতকরা পরিমাণ` (Bangla-only)।
- দুই বা চারটি গ্যাস-মান দিলে ঠিক তিনটি চায়; যৌগে নেই এমন মৌল প্রত্যাখ্যান করে।
- Evidence: **১১টি নতুন chem-numeric টেস্ট**; web **৬৬০ সবুজ / ৪৯ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: atm/L রূপান্তর, মিশ্রণ, redox — এখনো বাকি।

### সংযোজন (v9, ২০২৬-১২-২৮) — গ্যাস সমীকরণে একক (atm, L, °C)

- `gasLaw` এখন একক-সচেতন: P-এর জন্য Pa/kPa/atm/mmHg, V-এর জন্য m³/L/mL, T-এর জন্য K/°C নেয়, SI-তে
  রূপান্তর করে অজানা রাশি বের করে, এবং উত্তর SI **ও** atm/L/°C-তে দেখায়।
- উদাহরণ: `gas law P=1atm V=24.9L n=1` → `T = 303.4626 K = 30.3126 °C`;
  `V=24.9L n=1 T=27C` → `P = 100218.759 Pa = 0.989 atm`; `P=1atm V=24.9L T=300` → `n = 1.0116 mol`।
- অজানা একক (`psi`), দুই বা চারটি মান — প্রত্যাখ্যান।
- Evidence: **৫টি নতুন একক-টেস্ট** (chem-numeric মোট ১৬); web **৬৬৫ সবুজ / ৪৯ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: মিশ্রণ, non-ideal gas, redox — এখনো বাকি।

### সংযোজন (v10, ২০২৬-১২-২৮) — তাপ ও লেন্স সূত্র

- `engine/science.ts`-এ ২টি নতুন পদার্থ সূত্র: তাপ `Q = mcΔT` (Q, m, c, dT) এবং লেন্স সূত্র
  `1/f = 1/v + 1/u` (f, u, v); প্রতিটি প্রতীক ধরে সমাধান। মোট সূত্র **২৮টি** (১৭ পদার্থ, ৯ গণিত, ২ রসায়ন)।
- **লেন্স আলাদা করা:** `u`,`v` বেগেরও প্রতীক, তাই লেন্স এন্ট্রিতে `requires: /(লেন্স|lens|1\/f)/`;
  ওই শব্দ না থাকলে বেগের সূত্রই বেছে নেয়।
- উদাহরণ: `তাপ বের করো m=2 c=4200 dT=10` → 84000 J; `লেন্স f বের করো u=30 v=60` → 20 cm;
  `লেন্স v বের করো f=20 u=30` → 60 cm।
- Evidence: **৭টি নতুন physics-extra টেস্ট** (মোট ১৬); web **৬৭২ সবুজ / ৪৯ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: লেন্সের বিবর্ধন/চিহ্ন-নীতি, তাপক্ষয়, মিশ্রণ — এখনো বাকি।

### সংযোজন (v11, ২০২৬-১২-২৮) — পরীক্ষার খাতার মতো লিখিত উত্তর

- `writeOutcome` এখন শিক্ষার্থীর খাতার মতো লিখে: **প্রশ্ন/Question → সূত্র/Formula → মান বসিয়ে/Substituting
  → উত্তর/Answer**, ক্লাসের ভাষায় (`this.lang`)। LaTeX লাইন অপরিবর্তিত।
- দুই দিকেই: `W বের করো F=5 s=2` (বাংলা) এবং English মোডে একই প্রশ্ন; রসায়নের উত্তরও
  (`H2O তে H এর শতকরা পরিমাণ`) একই স্ক্রিপ্টে।
- **পুনরাবৃত্তি নেই**: একই প্রশ্ন আবার বললে আগের ফল থাকলে নতুন কিছু লেখে না।
- Evidence: **৪টি নতুন written-answer টেস্ট**; web **৬৭৬ সবুজ / ৫০ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: স্বাধীন prose ব্যাখ্যা, dynamic note-এর বাংলা, হাতের লেখার export — এখনো বাকি।

### সংযোজন (v12, ২০২৬-১২-২৮) — "আমরা জানি," চেইন ও পুনর্বিন্যস্ত সূত্র

- `writeOutcome` এখন পাঠ্যবইয়ের ধাঁচে লেখে: **প্রশ্ন/Question → আমরা জানি,/We know, → সূত্র → পুনর্বিন্যস্ত
  রূপ → `=` বসানো লাইন → উত্তর/Answer**।
- `science.ts`-এর **`SOLVED` ম্যাপ** ১৬টি সূত্রের পুনর্বিন্যস্ত রূপ দেয় (বেগ, বল, কাজ, ভরবেগ, তাপ, লেন্স,
  ওহম, বৈদ্যুতিক ক্ষমতা, গতিশক্তি, বিভবশক্তি, ঘনত্ব, তরঙ্গ, পর্যায়, যান্ত্রিক ক্ষমতা, মোল, মোলারিটি);
  যার এন্ট্রি নেই সে লাইনটি বাদ দেয়।
- **লেন্স উদাহরণ** (`লেন্স f বের করো u=2 v=3`): `1/f = 1/v + 1/u` → `f = uv/(u+v)` → `= 1/3 + 1/2` → `= 1.2 cm`।
- Evidence: **৬টি written-answer টেস্ট**; web **৬৭৮ সবুজ / ৫০ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: prose ব্যাখ্যা, হাতের লেখার export — এখনো বাকি।

### সংযোজন (v13, ২০২৬-১২-২৮) — প্রতিটি গাণিতিক ধাপ ও শেষ বাক্য

- **সর্বোচ্চ ধাপ**: `SOLVED_PLAIN` সূত্রের সমাধান-রূপকে সাধারণ রাশি হিসেবে দেয়, আর `science.ts`-এর ছোট
  parser/reducer প্রতিটি ক্রিয়া লেখে (`(2·3)/(2+3)` → `6/(2+3)` → `6/5` → `1.2`)।
- **শেষ বাক্য**: উত্তরের পরে বোর্ডে লেখে `f-এর মান 1.2 cm` (বাংলা) বা `the value of f is 1.2 cm` (English)।
- **লেন্স উদাহরণ** (`লেন্স f বের করো u=2 v=3`): সূত্র → `f = uv/(u+v)` → `= (2·3)/(2+3)` → `= 6/(2+3)`
  → `= 6/5` → `= 1.2 cm` → `f-এর মান 1.2 cm`।
- Evidence: **৮টি written-answer টেস্ট** (তাপের ধাপ, English বাক্য, লেন্স-চেইন); web **৬৮০ সবুজ / ৫০ ফাইল**।
- **সীমা**: prose ব্যাখ্যা, হাতের লেখার export, পদার্থ ছাড়া অন্য ফলে ধাপ-ভাগ — এখনো বাকি।

### সংযোজন (v14, ২০২৬-১২-২৮) — উৎপাদকে বিশ্লেষণ খাতার মতো

- **`factorPolynomial` মধ্যপদ ভাগ করে** (একক সহগ, পূর্ণমূল): `a² - 5a + 6` → `a² - 2a - 3a + 6` →
  `a(a - 2) - 3(a - 2)` → `(a - 2)(a - 3)` → `a = 2, 3`।
- **`writeOutcome`-এ আলাদা স্ক্রিপ্ট**: `দেওয়া আছে`/`Given`, লাইনগুলো, শেষে
  `উত্তর a এর নির্ণেয় মান 2, 3` / `Answer: a = 2, 3`; মূলদ ভাগ না থাকলে পুরোনো লাইনই থাকে।
- **শিক্ষকের ডিকটেশন** আগের মতোই লেখে (`লিখো …`); কণ্ঠস্বর থেকে কমান্ড এলেও একই লেআউট।
- Evidence: **১০টি written-answer টেস্ট**; web **৬৮২ সবুজ / ৫০ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: অ-একক সহগের মধ্যপদ ভাগ, prose ব্যাখ্যা, হাতের লেখার export — এখনো বাকি।

### সংযোজন (v15, ২০২৬-১২-২৮) — পাঠ্যবইয়ের ক্রম ও মধ্যপদের পাশে নোট

- **ভাগের ক্রম পাঠ্যবইয়ের মতো**: বড় সহগ আগে, তাই `a² - 5a + 6` → `a² - 3a - 2a + 6` →
  `a(a - 3) - 2(a - 3)` → `(a - 3)(a - 2)`।
- **নিয়মের পাশে নোট**: ভাগের আগে বোর্ডে `b = r₁ + r₂, c = r₁r₂` লেখা হয়, লেবেল
  মধ্যপদ ভাগের নিয়ম / middle-term rule — কেন ভাগটি কাজ করে তা বোঝায়।
- **টেস্টে ক্রম আর আটকানো নেই**: গুণফল বিনিময়যোগ্য, তাই দুটি ইঞ্জিন টেস্টে দুটি উৎপাদকই আছে কি না দেখা হয়।
- Evidence: web **৬৮২ সবুজ / ৫০ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: অ-একক সহগের মধ্যপদ ভাগ, prose ব্যাখ্যা, হাতের লেখার export — এখনো বাকি।

### সংযোজন (v16, ২০২৬-১২-২৮) — এক লাইন করে লেখা (শিক্ষকের ইশারায়)

- **`STEP_MODE` / `NEXT_LINE`**: `ধাপে ধাপে লিখো` / `step by step` চালু করলে সমাধান সারিতে জমা থাকে,
  প্রথম লাইনই লেখা হয়। `পরের লাইন` / `next line` পরেরটি লেখে, `সব লিখো` / `write it all` বাকিটা একসাথে লেখে।
- **ডিফল্ট অপরিবর্তিত**: ধাপে ধাপে বন্ধ থাকলে পুরো চেইনই লেখা হয় (আগের সব টেস্ট পাস)।
- **বাক্য-সুরক্ষা**: `এবার পরের ধাপে যাই` আগের মতোই continue/resume, next line নয় (intent টেস্ট আটকে রাখে)।
- Evidence: **১১টি written-answer টেস্ট**; web **৬৮৩ সবুজ / ৫০ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: প্রতি লাইনের কণ্ঠ-সংকেত (TTS), সমাধান ছাড়া অন্য কাজে ধাপে ধাপে — এখনো বাকি।

### সংযোজন (v17, ২০২৬-১২-২৮) — শিক্ষক যে লাইন বলবেন, সেটিই গণিত হিসেবে লেখা হবে

- **`math/dictate.ts`**: ভগ্নাংশ, গুণফল, ঘাত আর `=` দিয়ে শুরু হওয়া লাইন LaTeX-এ রূপান্তরিত হয় —
  `1/f = 1/v + 1/c`, `f = v*c/(v+c)`, `= 2*3/(2+3)`, `= 6/5`, `= a(a-3) - 2(a-3)` প্রতিটি আলাদা
  সমীকরণ লাইন, একসাথে জোড়া লাগানো prose নয়।
- **স্বয়ংক্রিয় কিছুই লেখা হয় না**: শিক্ষক পুরো লাইন বলেন, ডিকটেশন শুধু সেই লাইন লেখে।
- **prose আগের মতো এক ব্লকে** জোড়া লাগে, দুই অজানা সমীকরণ `2x+3y` সংক্ষিপ্ত রূপে থাকে (acceptance টেস্ট),
  `a = 2, 3` লেখা লাইন হিসেবে থাকে, `a = 23` হয় না।
- Evidence: **১২টি written-answer টেস্ট**; web **৬৮৪ সবুজ / ৫০ ফাইল**; tsc, build, free-gate পরিষ্কার।
- **সীমা**: সূত্রের ভেতরে বাংলা সংখ্যাশব্দ, একককে গণিত হিসেবে রেন্ডার — এখনো বাকি।

### সংযোজন (v18, ২০২৬-১২-২৮) — মিশ্র ভাষায় বলা গণিতের লাইন

- **`spoken.ts` এখন শিক্ষকের কথার মতোই লাইন পড়ে**: `by`/`বাই` → `/`, `into` → `*`, `square` → `^2`,
  বন্ধনীর কথা (`open bracket`/`বন্ধনী খোলো`), এবং ইংরেজি/বাংলা অক্ষরের নাম (`ef`/`এফ` → f, `vee`/`ভি` → v,
  `see`/`সি` → c …)।
- **অঙ্কবিহীন প্রতীকী লাইনও গ্রহণ করা হয়** (`f=vc/(v+c)`) যখন তাতে `=`, `/`, `^` বা অঙ্ক থাকে; prose
  (`আমরা জানি`, `the value is 5-3`) অপরিবর্তিত থাকে।
- **শেষ থেকে শেষ**: `লিখো এক বাই এফ সমান এক বাই ভি যোগ এক বাই সি` → `\frac{1}{f} = \frac{1}{v} + \frac{1}{c}`
  সমীকরণ লাইন।
- Evidence: **১৭টি spoken টেস্ট** + **১৩টি written-answer টেস্ট**; web **৬৮৯ সবুজ / ৫০ ফাইল**;
  tsc, build, free-gate পরিষ্কার।
- **সীমা**: বন্ধনী-শব্দ ছাড়া জোড়া বন্ধনী, সূত্রের ভেতরে বাংলা সংখ্যা — এখনো বাকি।

### সংযোজন (v19, ২০২৬-১২-২৮) — বোর্ড দেখতে সাধারণ স্কুল-বোর্ডের মতো

- **ডিফল্ট রূপ**: নতুন ক্লাসে ও থিমবিহীন স্ন্যাপশটে `boardTheme` = `black`; গাঢ় সবুজ পৃষ্ঠ (`#1e3b32`),
  চকের মতো সাদা কালি (`#f7f7ef`), হালকা চক-গুঁড়োর আভা আর কাঠের ফ্রেম।
- **কণ্ঠে বদল**: `সাদা বোর্ড`/`whiteboard` ও `কালো বোর্ড`/`blackboard` → `SET_BOARD_THEME`; টিচার ভিউয়ের
  টগলও আগের মতো কাজ করে।
- **লেআউট অপরিবর্তিত**: লাইনগুলো একটির নিচে আরেকটি, বাঁ দিকের এক কলামে, স্লাইডিং পৃষ্ঠসহ — সাধারণ বোর্ডের
  মতো পড়া যায়।
- Evidence: **৬০টি classroom টেস্ট** (নতুন ডিফল্ট + কণ্ঠ-স্যুইচ); web **৬৯০ সবুজ / ৫০ ফাইল**;
  tsc, build, free-gate পরিষ্কার।
- **সীমা**: হাতের লেখার মতো গ্লিফ (বান্ডল করা বাংলা ফন্ট ছাপার ফন্ট), প্রতি লাইনে চক-কম্পন — এখনো বাকি।

### সংযোজন (v20, ২০২৬-১২-২৮) — লেন্সের উদাহরণ, এক লাইন করে

- **ঠিক নমুনাটিই টেস্টে বাঁধা**: `আমরা জানি,` → `1/f = 1/v + 1/c` → `f = v*c/(v+c)` → `= 2*3/(2+3)`
  → `= 6/5` → `= 30` → `f এর মাণ 30` — সাতটি লাইন, প্রতিটি একটি বলা বাক্য থেকে, স্বয়ংক্রিয় কিছু নয়।
- **ঠিক করা হয়েছে**: বাক্যের শুরুতে ডিকটেশনের ক্রিয়া (`লিখো`, `লেখো`, `write`, `note down`) বোর্ডে লেখা
  হয়ে যাচ্ছিল; এখন সেটি বাদ যায়, ফলে লাইন সাধারণ বোর্ডের মতো পড়া যায়।
- Evidence: **১৫টি written-answer টেস্ট**; web **৬৯২ সবুজ / ৫০ ফাইল**; tsc, build, free-gate পরিষ্কার।

### সংযোজন (v21, ২০২৬-১২-২৮) — বোর্ডে বইয়ের মতো গণিত, LaTeX নয়

- **ব্রাউজারে ধরা পড়েছে**: শিক্ষকের প্যানেলের অ্যাক্টিভিটি তালিকায় `\frac{1}{f} = ...` অর্থাৎ LaTeX সোর্স দেখাচ্ছিল,
  আর ভগ্নাংশগুলো ছোট ছিল ও পরের লাইনের সঙ্গে মিশে যাচ্ছিল।
- **ঠিক করা হয়েছে**: বোর্ড এখন KaTeX **ডিসপ্লে মোডে** আঁকে (স্তুপীকৃত ভগ্নাংশ, NCTB পাতার মতো); অ্যাক্টিভিটি
  তালিকায় শিক্ষকের বলা লাইনটিই দেখায় (`written: f এর মান 30`); সমীকরণের লাইন **৯৬** উঁচু, তাই পরের লাইন
  ভগ্নাংশকে ছোঁয় না। ক্রোমিয়ামে যাচাই: সাত লাইনের লেন্স নমুনা হুবহু বইয়ের পাতার মতো পড়া যায়।
- Evidence: **১৬টি written-answer টেস্ট**; web **৬৯৩ সবুজ / ৫০ ফাইল**; tsc, build, free-gate পরিষ্কার।
