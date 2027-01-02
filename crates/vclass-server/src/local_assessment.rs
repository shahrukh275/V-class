//! A small quiz/exam service that lives inside the local classroom server.
//!
//! The online gateway owns the multi-shard version. A LAN class has no gateway, so the same
//! `/api/gateway/assessment/...` contract is answered here instead: the teacher token publishes and
//! closes a paper, the room's share ticket submits answers, and the teacher reads the live result.
//! It is link-scoped like the gateway version: names are self-declared and this is not proctoring.

use std::collections::HashMap;
use std::path::PathBuf;

use axum::body::Bytes;
use axum::extract::{ConnectInfo, Path as AxumPath, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::Response;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::{json_response, may_write, now_millis, valid_room, Ctx};

const MAX_BODY: usize = 64_000;
const MAX_QUESTIONS: usize = 20;
const MAX_OPTIONS: usize = 6;
const MAX_ROOMS: usize = 4096;
const MAX_ANSWERS: usize = 2_000;
const MAX_DURATION_SEC: i64 = 6 * 3600;
const MAX_TITLE: usize = 160;
const MAX_PROMPT: usize = 500;
const MAX_OPTION: usize = 240;
const MAX_STUDENT: usize = 64;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Question {
    #[serde(default)]
    pub id: String,
    pub prompt: String,
    pub options: Vec<String>,
    #[serde(default)]
    pub answer: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Quiz {
    pub id: String,
    pub title: String,
    pub mode: String,
    pub questions: Vec<Question>,
    pub published_at: i64,
    #[serde(default)]
    pub duration_sec: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Answer {
    pub student: String,
    pub question: String,
    pub choice: usize,
    #[serde(default)]
    pub camera: bool,
    #[serde(default)]
    pub at: i64,
}

#[derive(Default)]
struct Room {
    quiz: Option<Quiz>,
    answers: HashMap<String, Answer>,
}

#[derive(Default, Serialize, Deserialize)]
struct Disk {
    #[serde(default)]
    schema: u32,
    #[serde(default)]
    rooms: HashMap<String, DiskRoom>,
}

#[derive(Serialize, Deserialize)]
struct DiskRoom {
    quiz: Quiz,
    #[serde(default)]
    answers: Vec<Answer>,
}

pub struct LocalAssessment {
    rooms: HashMap<String, Room>,
    path: Option<PathBuf>,
}

/// What the mark sheet needs from the live quiz: how many questions it has and how many each name
/// answered correctly. Nothing here leaves the teacher's own server.
pub struct QuizTally {
    pub title: String,
    pub questions: usize,
    /// `(student, answered, correct)` in name order
    pub students: Vec<(String, usize, usize)>,
}

impl LocalAssessment {
    /// Per-name quiz marks for the room's live paper, or `None` when there is no quiz.
    /// A student who answered nothing is not listed; the mark sheet decides what that means.
    pub fn tally(&self, room: &str) -> Option<QuizTally> {
        let entry = self.rooms.get(room)?;
        let quiz = entry.quiz.as_ref()?;
        let mut counts: HashMap<String, (usize, usize)> = HashMap::new();
        for answer in entry.answers.values() {
            let ok = quiz
                .questions
                .iter()
                .find(|question| question.id == answer.question)
                .map(|question| question.answer == answer.choice)
                .unwrap_or(false);
            let slot = counts.entry(answer.student.clone()).or_insert((0, 0));
            slot.0 += 1;
            if ok {
                slot.1 += 1;
            }
        }
        let mut students: Vec<(String, usize, usize)> = counts
            .into_iter()
            .map(|(name, (answered, correct))| (name, answered, correct))
            .collect();
        students.sort_by(|left, right| left.0.cmp(&right.0));
        Some(QuizTally {
            title: quiz.title.clone(),
            questions: quiz.questions.len(),
            students,
        })
    }

    pub fn load(path: Option<PathBuf>) -> Self {
        let mut assessment = Self {
            rooms: HashMap::new(),
            path,
        };
        let Some(path) = assessment.path.clone() else {
            return assessment;
        };
        let raw = match std::fs::read(&path) {
            Ok(raw) => raw,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return assessment,
            Err(error) => {
                eprintln!("vclass-server: cannot read {}: {error}", path.display());
                return assessment;
            }
        };
        let disk: Disk = match serde_json::from_slice(&raw) {
            Ok(disk) => disk,
            Err(error) => {
                eprintln!("vclass-server: cannot parse {}: {error}", path.display());
                return assessment;
            }
        };
        if disk.schema != 1 || disk.rooms.len() > MAX_ROOMS {
            eprintln!("vclass-server: ignoring an incompatible assessment file");
            return assessment;
        }
        for (room, saved) in disk.rooms {
            if !valid_room(&room) || !valid_quiz(&saved.quiz) {
                eprintln!("vclass-server: ignoring an invalid assessment room");
                continue;
            }
            let mut entry = Room {
                quiz: Some(saved.quiz),
                answers: HashMap::new(),
            };
            for answer in saved.answers {
                if answer.student.is_empty()
                    || answer.student.chars().count() > MAX_STUDENT
                    || answer.question.is_empty()
                    || entry.answers.len() >= MAX_ANSWERS
                {
                    continue;
                }
                entry
                    .answers
                    .insert(answer.student.clone() + "\0" + &answer.question, answer);
            }
            assessment.rooms.insert(room, entry);
        }
        assessment
    }

    fn save(&self) -> Result<(), String> {
        let Some(path) = &self.path else {
            return Ok(());
        };
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        let mut disk = Disk {
            schema: 1,
            rooms: HashMap::new(),
        };
        for (room, entry) in &self.rooms {
            let Some(quiz) = &entry.quiz else { continue };
            disk.rooms.insert(
                room.clone(),
                DiskRoom {
                    quiz: quiz.clone(),
                    answers: entry.answers.values().cloned().collect(),
                },
            );
        }
        let data = serde_json::to_vec(&disk).map_err(|error| error.to_string())?;
        let temporary = path.with_extension("json.tmp");
        std::fs::write(&temporary, data).map_err(|error| error.to_string())?;
        std::fs::rename(&temporary, path).map_err(|error| error.to_string())
    }

    fn close_room(&mut self, room: &str) -> bool {
        let existed = self.rooms.remove(room).is_some();
        if existed && self.save().is_err() {
            return false;
        }
        existed
    }
}

fn valid_quiz(quiz: &Quiz) -> bool {
    if quiz.id.is_empty()
        || quiz.title.is_empty()
        || quiz.title.chars().count() > MAX_TITLE
        || (quiz.mode != "quiz" && quiz.mode != "exam")
        || quiz.duration_sec < 0
        || quiz.duration_sec > MAX_DURATION_SEC
        || quiz.questions.is_empty()
        || quiz.questions.len() > MAX_QUESTIONS
    {
        return false;
    }
    let mut seen = std::collections::HashSet::new();
    quiz.questions.iter().all(|question| {
        !question.id.is_empty()
            && seen.insert(question.id.clone())
            && !question.prompt.is_empty()
            && question.prompt.chars().count() <= MAX_PROMPT
            && (2..=MAX_OPTIONS).contains(&question.options.len())
            && question.answer < question.options.len()
            && question.options.iter().all(|option| {
                !option.is_empty() && option.chars().count() <= MAX_OPTION
            })
    })
}

fn public_quiz(quiz: &Quiz) -> Value {
    let questions: Vec<Value> = quiz
        .questions
        .iter()
        .map(|question| {
            json!({
                "id": question.id,
                "prompt": question.prompt,
                "options": question.options,
            })
        })
        .collect();
    let expires_at = if quiz.duration_sec > 0 {
        quiz.published_at + quiz.duration_sec * 1000
    } else {
        0
    };
    json!({
        "id": quiz.id,
        "title": quiz.title,
        "mode": quiz.mode,
        "publishedAt": quiz.published_at,
        "durationSec": quiz.duration_sec,
        "expiresAt": expires_at,
        "questions": questions,
    })
}

fn expired(quiz: &Quiz, at: i64) -> bool {
    quiz.duration_sec > 0 && at >= quiz.published_at + quiz.duration_sec * 1000
}

fn new_id(prefix: &str) -> String {
    format!("{prefix}-{}", crate::random_hex(8))
}

fn error(status: StatusCode, message: &str) -> Response {
    json_response(status, &json!({"error": message}), &cors())
}

fn cors() -> Vec<(&'static str, String)> {
    vec![
        ("Access-Control-Allow-Origin", "*".into()),
        (
            "Access-Control-Allow-Methods",
            "GET, POST, DELETE, OPTIONS".into(),
        ),
        (
            "Access-Control-Allow-Headers",
            "content-type, x-vclass-token".into(),
        ),
        ("Access-Control-Max-Age", "600".into()),
    ]
}

/// A teacher call carries the token; the teacher's own machine may also write from the same origin,
/// exactly as the store and the share panel already allow.
fn teacher(ctx: &Ctx, headers: &HeaderMap, addr: std::net::SocketAddr) -> bool {
    may_write(headers, addr, &ctx.0.token)
}

fn viewer(ctx: &Ctx, headers: &HeaderMap, room: &str) -> bool {
    ctx.0
        .shares
        .lock()
        .unwrap()
        .authorize_viewer(headers, room)
        .is_ok()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PublishBody {
    #[serde(default)]
    title: String,
    #[serde(default)]
    mode: String,
    #[serde(default)]
    questions: Vec<Question>,
    #[serde(default)]
    duration_sec: i64,
}

fn parse_publish(body: &[u8]) -> Result<Quiz, String> {
    let mut incoming: PublishBody =
        serde_json::from_slice(body).map_err(|_| "quiz is not valid JSON".to_string())?;
    incoming.title = incoming.title.trim().to_string();
    if incoming.title.is_empty() || incoming.title.chars().count() > MAX_TITLE {
        return Err("quiz needs a title".into());
    }
    if incoming.mode != "quiz" && incoming.mode != "exam" {
        return Err("mode must be quiz or exam".into());
    }
    if incoming.duration_sec < 0 || incoming.duration_sec > MAX_DURATION_SEC {
        return Err("duration must be between 0 and 21600 seconds".into());
    }
    if incoming.questions.is_empty() || incoming.questions.len() > MAX_QUESTIONS {
        return Err("quiz needs 1..20 questions".into());
    }
    let mut seen = std::collections::HashSet::new();
    for question in &mut incoming.questions {
        question.prompt = question.prompt.trim().to_string();
        if question.prompt.is_empty() || question.prompt.chars().count() > MAX_PROMPT {
            return Err("every question needs a prompt".into());
        }
        if !(2..=MAX_OPTIONS).contains(&question.options.len()) {
            return Err("every question needs 2..6 options".into());
        }
        if question.answer >= question.options.len() {
            return Err("the correct option is out of range".into());
        }
        for option in &mut question.options {
            *option = option.trim().to_string();
            if option.is_empty() || option.chars().count() > MAX_OPTION {
                return Err("every option needs text".into());
            }
        }
        if question.id.is_empty() {
            question.id = new_id("q");
        }
        if !seen.insert(question.id.clone()) {
            return Err("question ids must be unique".into());
        }
    }
    Ok(Quiz {
        id: new_id("quiz"),
        title: incoming.title,
        mode: incoming.mode,
        questions: incoming.questions,
        published_at: now_millis(),
        duration_sec: incoming.duration_sec,
    })
}

pub async fn health(State(_ctx): State<Ctx>) -> Response {
    json_response(
        StatusCode::OK,
        &json!({
            "ok": true,
            "local": true,
            // what the local server can answer under /api/gateway/, so the panels know before asking
            "features": ["assessment", "assignments", "feed", "attendance", "marks"],
        }),
        &cors(),
    )
}

pub async fn root(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath(room): AxumPath<String>,
    method: Method,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    handle(ctx, addr, room, String::new(), method, headers, body)
}

pub async fn action(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath((room, action)): AxumPath<(String, String)>,
    method: Method,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    handle(ctx, addr, room, action, method, headers, body)
}

fn handle(
    ctx: Ctx,
    addr: std::net::SocketAddr,
    room: String,
    action: String,
    method: Method,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    match action.as_str() {
        "" => match method {
            Method::GET => {
                if !teacher(&ctx, &headers, addr) && !viewer(&ctx, &headers, &room) {
                    return error(StatusCode::UNAUTHORIZED, "teacher token or share link required");
                }
                let assessment = ctx.0.assessment.lock().unwrap();
                let Some(entry) = assessment.rooms.get(&room) else {
                    return error(StatusCode::NOT_FOUND, "no active quiz");
                };
                let Some(quiz) = &entry.quiz else {
                    return error(StatusCode::NOT_FOUND, "no active quiz");
                };
                json_response(StatusCode::OK, &json!({"quiz": public_quiz(quiz)}), &cors())
            }
            Method::POST => {
                if !teacher(&ctx, &headers, addr) {
                    return error(StatusCode::UNAUTHORIZED, "teacher token required");
                }
                if body.len() > MAX_BODY {
                    return error(StatusCode::PAYLOAD_TOO_LARGE, "quiz is too large");
                }
                let quiz = match parse_publish(&body) {
                    Ok(quiz) => quiz,
                    Err(message) => return error(StatusCode::BAD_REQUEST, &message),
                };
                let mut assessment = ctx.0.assessment.lock().unwrap();
                if !assessment.rooms.contains_key(&room) && assessment.rooms.len() >= MAX_ROOMS {
                    return error(
                        StatusCode::TOO_MANY_REQUESTS,
                        "too many assessment rooms; close one first",
                    );
                }
                let public = public_quiz(&quiz);
                let previous = assessment.rooms.insert(
                    room.clone(),
                    Room {
                        quiz: Some(quiz),
                        answers: HashMap::new(),
                    },
                );
                if let Err(message) = assessment.save() {
                    if let Some(previous) = previous {
                        assessment.rooms.insert(room, previous);
                    } else {
                        assessment.rooms.remove(&room);
                    }
                    return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
                }
                json_response(StatusCode::OK, &json!({"ok": true, "quiz": public}), &cors())
            }
            Method::DELETE => {
                if !teacher(&ctx, &headers, addr) {
                    return error(StatusCode::UNAUTHORIZED, "teacher token required");
                }
                let mut assessment = ctx.0.assessment.lock().unwrap();
                if !assessment.close_room(&room) {
                    return error(StatusCode::NOT_FOUND, "no active quiz");
                }
                json_response(StatusCode::OK, &json!({"ok": true}), &cors())
            }
            _ => error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed"),
        },
        "answer" => {
            if method != Method::POST {
                return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
            }
            if !teacher(&ctx, &headers, addr) && !viewer(&ctx, &headers, &room) {
                return error(StatusCode::UNAUTHORIZED, "share link required");
            }
            if body.len() > 4_000 {
                return error(StatusCode::PAYLOAD_TOO_LARGE, "answer is too large");
            }
            let mut incoming: Answer = match serde_json::from_slice(&body) {
                Ok(answer) => answer,
                Err(_) => return error(StatusCode::BAD_REQUEST, "answer is not valid JSON"),
            };
            incoming.student = incoming.student.trim().to_string();
            if incoming.question.is_empty() {
                return error(
                    StatusCode::BAD_REQUEST,
                    "answer needs a student and a question",
                );
            }
            // a room with a roll names the student from their token, so a typed name cannot answer as anybody
            let token = headers
                .get(crate::local_roster::STUDENT_HEADER)
                .and_then(|value| value.to_str().ok())
                .unwrap_or("");
            match ctx.0.roster.lock().unwrap().name_for(&room, token, &incoming.student) {
                Ok(Some(name)) => incoming.student = name,
                Ok(None) => {
                    if incoming.student.is_empty()
                        || incoming.student.chars().count() > MAX_STUDENT
                    {
                        return error(
                            StatusCode::BAD_REQUEST,
                            "answer needs a student and a question",
                        );
                    }
                }
                Err(reason) => return error(StatusCode::UNAUTHORIZED, &reason),
            }
            let mut assessment = ctx.0.assessment.lock().unwrap();
            let Some(entry) = assessment.rooms.get(&room) else {
                return error(StatusCode::NOT_FOUND, "no active quiz");
            };
            let Some(quiz) = &entry.quiz else {
                return error(StatusCode::NOT_FOUND, "no active quiz");
            };
            if quiz.mode == "exam" && !incoming.camera {
                return error(
                    StatusCode::BAD_REQUEST,
                    "exam answers need the camera on",
                );
            }
            if expired(quiz, now_millis()) {
                return error(StatusCode::CONFLICT, "quiz time is over");
            }
            let Some(question) = quiz.questions.iter().find(|q| q.id == incoming.question) else {
                return error(StatusCode::BAD_REQUEST, "unknown question or choice");
            };
            if incoming.choice >= question.options.len() {
                return error(StatusCode::BAD_REQUEST, "unknown question or choice");
            }
            incoming.at = now_millis();
            let key = incoming.student.clone() + "\0" + &incoming.question;
            let previous = {
                let entry = assessment.rooms.get_mut(&room).unwrap();
                let existed = entry.answers.contains_key(&key);
                if !existed && entry.answers.len() >= MAX_ANSWERS {
                    return error(
                        StatusCode::TOO_MANY_REQUESTS,
                        "too many answers for this paper",
                    );
                }
                entry.answers.insert(key.clone(), incoming.clone())
            };
            if let Err(message) = assessment.save() {
                let entry = assessment.rooms.get_mut(&room).unwrap();
                if let Some(previous) = previous {
                    entry.answers.insert(key, previous);
                } else {
                    entry.answers.remove(&key);
                }
                return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
            }
            json_response(StatusCode::OK, &json!({"ok": true}), &cors())
        }
        "results" => {
            if method != Method::GET {
                return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
            }
            if !teacher(&ctx, &headers, addr) {
                return error(StatusCode::UNAUTHORIZED, "teacher token required");
            }
            let assessment = ctx.0.assessment.lock().unwrap();
            let Some(entry) = assessment.rooms.get(&room) else {
                return error(StatusCode::NOT_FOUND, "no active quiz");
            };
            let Some(quiz) = &entry.quiz else {
                return error(StatusCode::NOT_FOUND, "no active quiz");
            };
            let mut answers: Vec<Value> = Vec::with_capacity(entry.answers.len());
            let mut correct = 0;
            for answer in entry.answers.values() {
                let ok = quiz
                    .questions
                    .iter()
                    .find(|question| question.id == answer.question)
                    .map(|question| question.answer == answer.choice)
                    .unwrap_or(false);
                if ok {
                    correct += 1;
                }
                answers.push(json!({
                    "student": answer.student,
                    "question": answer.question,
                    "choice": answer.choice,
                    "camera": answer.camera,
                    "at": answer.at,
                    "correct": ok,
                }));
            }
            json_response(
                StatusCode::OK,
                &json!({
                    "quizId": quiz.id,
                    "answers": answers,
                    "correct": correct,
                    "total": answers.len(),
                    "questions": quiz.questions.len(),
                }),
                &cors(),
            )
        }
        _ => error(StatusCode::NOT_FOUND, "unknown assessment endpoint"),
    }
}

#[cfg(test)]
mod tests {
    use super::{expired, parse_publish, public_quiz, valid_quiz, Quiz};
    use serde_json::json;

    fn sample() -> serde_json::Value {
        json!({
            "title": "Fractions",
            "mode": "quiz",
            "durationSec": 60,
            "questions": [
                {"prompt": "1/2 + 1/2 = ?", "options": ["1", "2"], "answer": 0}
            ]
        })
    }

    #[test]
    fn a_published_quiz_gets_ids_and_hides_the_answer() {
        let quiz = parse_publish(sample().to_string().as_bytes()).unwrap();
        assert!(quiz.id.starts_with("quiz-"));
        assert!(quiz.questions[0].id.starts_with("q-"));
        assert!(valid_quiz(&quiz));
        let public = public_quiz(&quiz);
        assert!(public["questions"][0].get("answer").is_none());
        assert_eq!(public["questions"][0]["options"], json!(["1", "2"]));
    }

    #[test]
    fn bad_quizzes_are_refused() {
        for body in [
            json!({"title": "", "mode": "quiz", "questions": []}),
            json!({"title": "x", "mode": "lecture", "questions": []}),
            json!({"title": "x", "mode": "quiz", "durationSec": -1, "questions": []}),
            json!({"title": "x", "mode": "quiz", "questions": [{"prompt": "?", "options": ["a"], "answer": 0}]}),
            json!({"title": "x", "mode": "quiz", "questions": [{"prompt": "?", "options": ["a", "b"], "answer": 2}]}),
        ] {
            assert!(parse_publish(body.to_string().as_bytes()).is_err(), "{body}");
        }
    }

    #[test]
    fn a_timed_paper_expires_after_its_duration() {
        let quiz = Quiz {
            id: "quiz-1".into(),
            title: "x".into(),
            mode: "quiz".into(),
            questions: vec![],
            published_at: 1_000,
            duration_sec: 60,
        };
        assert!(!expired(&quiz, 60_999));
        assert!(expired(&quiz, 61_000));
    }
}
