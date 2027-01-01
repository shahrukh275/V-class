//! The mark sheet that lives inside the local classroom server (ADR-097).
//!
//! It adds nothing new to the classroom: it *derives* one row per name from the three books the room
//! already keeps — the register (`local_register`), the homework book (`local_homework`) and the live
//! quiz (`local_assessment`) — and weighs them with a rubric the teacher sets. The name is still the
//! student's own word, so this is a classroom mark sheet, not a school transcript: the CSV is the record
//! and no mark exists without a rubric.

use std::collections::{BTreeSet, HashMap};
use std::path::PathBuf;

use axum::body::Bytes;
use axum::extract::{ConnectInfo, Path as AxumPath, State};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::local_homework::csv_field;
use crate::{json_response, may_write, valid_room, Ctx};

const MAX_BODY: usize = 1_000;
const MAX_ROOMS: usize = 4_096;

/// How the teacher weighs the work. Weights are percentages of the subject mark and need not add to
/// 100: a category a student has no work in is left out and the rest is renormalised.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Rubric {
    pub quiz_weight: u32,
    pub homework_weight: u32,
    pub pass_percent: u32,
}

impl Default for Rubric {
    fn default() -> Self {
        Self {
            quiz_weight: 50,
            homework_weight: 50,
            pass_percent: 40,
        }
    }
}

impl Rubric {
    fn checked(self) -> Result<Self, &'static str> {
        if self.quiz_weight > 100 || self.homework_weight > 100 {
            return Err("a weight cannot be more than 100");
        }
        if self.quiz_weight + self.homework_weight == 0 {
            return Err("at least one weight has to be above zero");
        }
        if self.pass_percent > 100 {
            return Err("the pass mark cannot be more than 100");
        }
        Ok(self)
    }
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct QuizMarks {
    pub answered: usize,
    pub correct: usize,
    pub of: usize,
    pub percent: Option<u32>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct HomeworkMarks {
    pub handed_in: usize,
    pub ticked: usize,
    pub of: usize,
    pub percent: Option<u32>,
}

/// One student's row. `total` is `None` when the room holds no work from that name at all — a blank
/// student on the roll has no mark, which is different from a mark of zero.
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    pub student: String,
    /// `present`, `absent` or `unknown` (not on the roll at all)
    pub roll: String,
    pub quiz: QuizMarks,
    pub homework: HomeworkMarks,
    pub total: Option<u32>,
    pub pass: bool,
}

#[derive(Default, Serialize, Deserialize)]
struct Disk {
    #[serde(default)]
    schema: u32,
    #[serde(default)]
    rooms: HashMap<String, Rubric>,
}

pub struct LocalMarks {
    rubrics: HashMap<String, Rubric>,
    path: Option<PathBuf>,
}

impl LocalMarks {
    pub fn load(path: Option<PathBuf>) -> Self {
        let mut marks = Self {
            rubrics: HashMap::new(),
            path,
        };
        let Some(path) = marks.path.clone() else {
            return marks;
        };
        let raw = match std::fs::read(&path) {
            Ok(raw) => raw,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return marks,
            Err(error) => {
                eprintln!("vclass-server: cannot read {}: {error}", path.display());
                return marks;
            }
        };
        let disk: Disk = match serde_json::from_slice(&raw) {
            Ok(disk) => disk,
            Err(error) => {
                eprintln!("vclass-server: cannot parse {}: {error}", path.display());
                return marks;
            }
        };
        if disk.schema != 1 || disk.rooms.len() > MAX_ROOMS {
            eprintln!("vclass-server: ignoring an incompatible marks file");
            return marks;
        }
        for (room, rubric) in disk.rooms {
            if !valid_room(&room) || rubric.checked().is_err() {
                continue;
            }
            marks.rubrics.insert(room, rubric);
        }
        marks
    }

    fn save(&self) -> Result<(), String> {
        let Some(path) = &self.path else {
            return Ok(());
        };
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        let disk = Disk {
            schema: 1,
            rooms: self.rubrics.clone(),
        };
        let data = serde_json::to_vec(&disk).map_err(|error| error.to_string())?;
        let temporary = path.with_extension("json.tmp");
        std::fs::write(&temporary, data).map_err(|error| error.to_string())?;
        std::fs::rename(&temporary, path).map_err(|error| error.to_string())
    }

    pub fn rubric(&self, room: &str) -> Rubric {
        self.rubrics.get(room).copied().unwrap_or_default()
    }
}

/// Everything the sheet is built from, collected while the three books were locked one at a time.
pub struct Inputs<'a> {
    pub roll: &'a [(String, bool)],
    pub assignments: usize,
    pub handed_in: &'a [(String, usize)],
    pub quiz_title: String,
    pub quiz_questions: usize,
    /// `(student, answered, correct)`
    pub quiz: &'a [(String, usize, usize)],
}

fn percent(part: usize, whole: usize) -> Option<u32> {
    if whole == 0 {
        return None;
    }
    Some(((part as f64) * 100.0 / (whole as f64)).round() as u32)
}

/// The whole derivation, kept pure so a test can argue with it without a server.
pub fn build_sheet(rubric: Rubric, inputs: &Inputs<'_>) -> Vec<Row> {
    let roll: HashMap<&str, bool> = inputs.roll.iter().map(|(name, present)| (name.as_str(), *present)).collect();
    let handed: HashMap<&str, usize> = inputs
        .handed_in
        .iter()
        .map(|(name, ticked)| (name.as_str(), *ticked))
        .collect();
    let quiz: HashMap<&str, (usize, usize)> = inputs
        .quiz
        .iter()
        .map(|(name, answered, correct)| (name.as_str(), (*answered, *correct)))
        .collect();

    let mut names: BTreeSet<&str> = BTreeSet::new();
    names.extend(roll.keys().copied());
    names.extend(handed.keys().copied());
    names.extend(quiz.keys().copied());

    let mut rows = Vec::with_capacity(names.len());
    for name in names {
        let quiz_marks = match quiz.get(name) {
            Some((answered, correct)) => {
                let mut marks = QuizMarks {
                    answered: *answered,
                    correct: *correct,
                    of: inputs.quiz_questions,
                    percent: None,
                };
                marks.percent = percent(*correct, inputs.quiz_questions);
                marks
            }
            None => QuizMarks {
                of: inputs.quiz_questions,
                ..QuizMarks::default()
            },
        };
        let ticked = handed.get(name).copied().unwrap_or(0);
        let homework = HomeworkMarks {
            handed_in: ticked,
            ticked,
            of: inputs.assignments,
            percent: percent(ticked, inputs.assignments),
        };

        // A category that was set for the class carries its weight even when this student did nothing:
        // skipping every assignment must cost marks, or the teacher's tick means nothing. A category the
        // room never set (`of == 0`) carries no weight, and a name with neither has no mark at all.
        let mut weighted = 0f64;
        let mut weight = 0f64;
        if let Some(value) = quiz_marks.percent {
            weighted += f64::from(value) * f64::from(rubric.quiz_weight);
            weight += f64::from(rubric.quiz_weight);
        }
        if let Some(value) = homework.percent {
            weighted += f64::from(value) * f64::from(rubric.homework_weight);
            weight += f64::from(rubric.homework_weight);
        }
        let total = if weight > 0.0 {
            Some((weighted / weight).round() as u32)
        } else {
            None
        };
        rows.push(Row {
            student: name.to_string(),
            roll: match roll.get(name) {
                Some(true) => "present".into(),
                Some(false) => "absent".into(),
                None => "unknown".into(),
            },
            quiz: quiz_marks,
            homework,
            pass: total.map(|value| value >= rubric.pass_percent).unwrap_or(false),
            total,
        });
    }
    rows
}

fn error(status: StatusCode, message: &str) -> Response {
    json_response(status, &json!({"error": message}), &[])
}

fn teacher(ctx: &Ctx, headers: &HeaderMap, addr: std::net::SocketAddr) -> bool {
    may_write(headers, addr, &ctx.0.token)
}

/// `GET /api/gateway/marks/{room}` — the sheet. `POST` the same path sets the rubric.
pub async fn room_root(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath(room): AxumPath<String>,
    method: Method,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    if !teacher(&ctx, &headers, addr) {
        return error(StatusCode::UNAUTHORIZED, "teacher token required");
    }
    match method {
        Method::GET => json_response(StatusCode::OK, &sheet_body(&ctx, &room), &[]),
        Method::POST => set_rubric(&ctx, &room, &body),
        _ => error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed"),
    }
}

pub async fn room_action(
    State(ctx): State<Ctx>,
    ConnectInfo(addr): ConnectInfo<std::net::SocketAddr>,
    AxumPath((room, action)): AxumPath<(String, String)>,
    method: Method,
    headers: HeaderMap,
) -> Response {
    if !valid_room(&room) {
        return error(StatusCode::BAD_REQUEST, "bad classroom name");
    }
    if !teacher(&ctx, &headers, addr) {
        return error(StatusCode::UNAUTHORIZED, "teacher token required");
    }
    match action.as_str() {
        "csv" => {
            if method != Method::GET {
                return error(StatusCode::METHOD_NOT_ALLOWED, "method not allowed");
            }
            sheet_csv(&ctx, &room)
        }
        _ => error(StatusCode::NOT_FOUND, "unknown marks endpoint"),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RubricBody {
    quiz_weight: u32,
    homework_weight: u32,
    #[serde(default = "default_pass")]
    pass_percent: u32,
}

fn default_pass() -> u32 {
    40
}

fn set_rubric(ctx: &Ctx, room: &str, body: &[u8]) -> Response {
    if body.len() > MAX_BODY {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "the rubric is too large");
    }
    let incoming: RubricBody = match serde_json::from_slice(body) {
        Ok(value) => value,
        Err(_) => {
            return error(
                StatusCode::BAD_REQUEST,
                "the rubric must be JSON like {\"quizWeight\":50,\"homeworkWeight\":50,\"passPercent\":40}",
            )
        }
    };
    let rubric = Rubric {
        quiz_weight: incoming.quiz_weight,
        homework_weight: incoming.homework_weight,
        pass_percent: incoming.pass_percent,
    };
    if let Err(message) = rubric.checked() {
        return error(StatusCode::BAD_REQUEST, message);
    }
    let mut marks = ctx.0.marks.lock().unwrap();
    if !marks.rubrics.contains_key(room) && marks.rubrics.len() >= MAX_ROOMS {
        return error(
            StatusCode::INSUFFICIENT_STORAGE,
            "this classroom server is holding too many rooms",
        );
    }
    marks.rubrics.insert(room.to_string(), rubric);
    if let Err(message) = marks.save() {
        return error(StatusCode::INTERNAL_SERVER_ERROR, &message);
    }
    drop(marks);
    json_response(StatusCode::OK, &sheet_body(ctx, room), &[])
}

/// The three books are locked one at a time and copied out, so no combination of them can deadlock.
fn collect<'a>(ctx: &Ctx, room: &str) -> (Rubric, Vec<(String, bool)>, usize, Vec<(String, usize)>, String, usize, Vec<(String, usize, usize)>) {
    let rubric = ctx.0.marks.lock().unwrap().rubric(room);
    let roll: Vec<(String, bool)> = ctx
        .0
        .register
        .lock()
        .unwrap()
        .students(room)
        .into_iter()
        .map(|student| (student.name, student.present))
        .collect();
    let assignments = ctx.0.homework.lock().unwrap().assignments(room);
    let total_assignments = assignments.len();
    let mut handed: Vec<(String, usize)> = Vec::new();
    for assignment in &assignments {
        for answer in &assignment.submissions {
            if !answer.checked {
                continue;
            }
            match handed.iter_mut().find(|(name, _)| *name == answer.name) {
                Some((_, ticked)) => *ticked += 1,
                None => handed.push((answer.name.clone(), 1)),
            }
        }
    }
    let tally = ctx.0.assessment.lock().unwrap().tally(room);
    let (title, questions, quiz) = match tally {
        Some(tally) => (tally.title, tally.questions, tally.students),
        None => (String::new(), 0, Vec::new()),
    };
    (rubric, roll, total_assignments, handed, title, questions, quiz)
}

fn sheet_body(ctx: &Ctx, room: &str) -> serde_json::Value {
    let (rubric, roll, assignments, handed, quiz_title, quiz_questions, quiz) = collect(ctx, room);
    let inputs = Inputs {
        roll: &roll,
        assignments,
        handed_in: &handed,
        quiz_title: quiz_title.clone(),
        quiz_questions,
        quiz: &quiz,
    };
    let rows = build_sheet(rubric, &inputs);
    let present = roll.iter().filter(|(_, present)| *present).count();
    json!({
        "room": room,
        "rubric": rubric,
        "quiz": {"title": quiz_title, "questions": quiz_questions},
        "homework": {"of": assignments},
        "class": {"students": rows.len(), "present": present},
        "rows": rows,
    })
}

fn sheet_csv(ctx: &Ctx, room: &str) -> Response {
    let (rubric, roll, assignments, handed, quiz_title, quiz_questions, quiz) = collect(ctx, room);
    let inputs = Inputs {
        roll: &roll,
        assignments,
        handed_in: &handed,
        quiz_title,
        quiz_questions,
        quiz: &quiz,
    };
    let rows = build_sheet(rubric, &inputs);
    let mut out = String::from(
        "room,student,roll,quiz_answered,quiz_correct,quiz_of,quiz_percent,homework_ticked,homework_of,homework_percent,total_percent,pass\n",
    );
    for row in &rows {
        let number = |value: Option<u32>| value.map(|n| n.to_string()).unwrap_or_default();
        let fields = [
            room.to_string(),
            row.student.clone(),
            row.roll.clone(),
            row.quiz.answered.to_string(),
            row.quiz.correct.to_string(),
            row.quiz.of.to_string(),
            number(row.quiz.percent),
            row.homework.ticked.to_string(),
            row.homework.of.to_string(),
            number(row.homework.percent),
            number(row.total),
            row.pass.to_string(),
        ];
        out.push_str(&fields.map(csv_field).join(","));
        out.push('\n');
    }
    let disposition = format!("attachment; filename=\"marks-{room}.csv\"");
    (
        StatusCode::OK,
        [
            ("Content-Type", "text/csv; charset=utf-8"),
            ("Cache-Control", "no-store"),
            ("Content-Disposition", disposition.as_str()),
        ],
        out,
    )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::{build_sheet, Inputs, Rubric};

    fn rubric() -> Rubric {
        Rubric {
            quiz_weight: 60,
            homework_weight: 40,
            pass_percent: 40,
        }
    }

    #[test]
    fn a_student_with_no_work_has_no_mark_rather_than_a_zero() {
        let roll = vec![("Rahim".to_string(), true)];
        let inputs = Inputs {
            roll: &roll,
            assignments: 0,
            handed_in: &[],
            quiz_title: String::new(),
            quiz_questions: 0,
            quiz: &[],
        };
        let rows = build_sheet(rubric(), &inputs);
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].student, "Rahim");
        assert_eq!(rows[0].roll, "present");
        assert_eq!(rows[0].total, None);
        assert!(!rows[0].pass);
    }

    #[test]
    fn the_rubric_weighs_only_the_categories_the_student_has_work_in() {
        let roll = vec![
            ("Amin".to_string(), true),
            ("Karim".to_string(), false),
        ];
        let handed = vec![("Amin".to_string(), 2usize)];
        let quiz = vec![
            ("Amin".to_string(), 4usize, 3usize),
            ("Karim".to_string(), 4usize, 1usize),
        ];
        let inputs = Inputs {
            roll: &roll,
            assignments: 2,
            handed_in: &handed,
            quiz_title: "Fractions".into(),
            quiz_questions: 4,
            quiz: &quiz,
        };
        let rows = build_sheet(rubric(), &inputs);
        // Amin: quiz 75%, homework 100% → (75*60 + 100*40)/100 = 85
        assert_eq!(rows[0].student, "Amin");
        assert_eq!(rows[0].quiz.percent, Some(75));
        assert_eq!(rows[0].homework.percent, Some(100));
        assert_eq!(rows[0].total, Some(85));
        assert!(rows[0].pass);
        // Karim answered the quiz badly and handed nothing in: both categories were set, so both count
        // and skipping the homework costs him marks. (75*0 + 25*60)/100 → 15
        assert_eq!(rows[1].student, "Karim");
        assert_eq!(rows[1].quiz.percent, Some(25));
        assert_eq!(rows[1].homework.percent, Some(0));
        assert_eq!(rows[1].total, Some(15));
        assert!(!rows[1].pass);
    }

    #[test]
    fn a_name_only_the_quiz_knows_is_still_a_row() {
        let quiz = vec![("Zara".to_string(), 2usize, 2usize)];
        let inputs = Inputs {
            roll: &[],
            assignments: 1,
            handed_in: &[],
            quiz_title: "Quiz".into(),
            quiz_questions: 2,
            quiz: &quiz,
        };
        let rows = build_sheet(rubric(), &inputs);
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].roll, "unknown");
        // a perfect quiz is 60 of the mark here: the room also set one assignment and she handed in none
        assert_eq!(rows[0].total, Some(60));
    }

    #[test]
    fn a_rubric_refuses_impossible_weights() {
        assert!(Rubric { quiz_weight: 101, homework_weight: 0, pass_percent: 40 }.checked().is_err());
        assert!(Rubric { quiz_weight: 0, homework_weight: 0, pass_percent: 40 }.checked().is_err());
        assert!(Rubric { quiz_weight: 50, homework_weight: 50, pass_percent: 101 }.checked().is_err());
        assert!(Rubric::default().checked().is_ok());
    }
}
