package main

import (
	"encoding/csv"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
)

// aRow finds one student's row in a decoded sheet.
func aRow(t *testing.T, view map[string]any, name string) map[string]any {
	t.Helper()
	rows, _ := view["rows"].([]any)
	for _, raw := range rows {
		row := raw.(map[string]any)
		if row["student"] == name {
			return row
		}
	}
	t.Fatalf("no row for %q in %v", name, rows)
	return nil
}

func TestMarksDeriveFromTheThreeBooks(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "s_a_marks"

	// the roll: Rahim checks in, Karim is marked absent by the teacher
	if rec := registerRequest(t, h, http.MethodPost, "/api/gateway/attendance/"+room, nil, true); rec.Code != http.StatusOK {
		t.Fatalf("open roll: %d %s", rec.Code, rec.Body.String())
	}
	if rec := registerRequest(t, h, http.MethodPost, "/api/gateway/attendance/"+room+"/present", map[string]any{"name": "Rahim Uddin"}, false); rec.Code != http.StatusOK {
		t.Fatalf("check-in: %d %s", rec.Code, rec.Body.String())
	}
	if rec := registerRequest(t, h, http.MethodPost, "/api/gateway/attendance/"+room+"/mark", map[string]any{"name": "Karim", "present": false}, true); rec.Code != http.StatusOK {
		t.Fatalf("mark absent: %d %s", rec.Code, rec.Body.String())
	}

	// two assignments: Rahim hands in both and one is ticked, Karim hands in one and it is not ticked
	var ids []string
	for _, title := range []string{"Fractions worksheet", "Word problems"} {
		rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assignments/"+room, map[string]any{"title": title}, true)
		if rec.Code != http.StatusOK {
			t.Fatalf("assignment: %d %s", rec.Code, rec.Body.String())
		}
		var created map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
			t.Fatalf("decode assignment: %v", err)
		}
		ids = append(ids, created["id"].(string))
	}
	for index, name := range []string{"Rahim Uddin", "Rahim Uddin"} {
		if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assignments/"+room+"/"+ids[index]+"/submit", map[string]any{"name": name, "text": "1/2 + 1/2 = 1"}, false); rec.Code != http.StatusOK {
			t.Fatalf("submit: %d %s", rec.Code, rec.Body.String())
		}
	}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assignments/"+room+"/"+ids[0]+"/submit", map[string]any{"name": "Karim", "text": "2/4 = 3/4"}, false); rec.Code != http.StatusOK {
		t.Fatalf("karim submit: %d %s", rec.Code, rec.Body.String())
	}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assignments/"+room+"/"+ids[0]+"/check", map[string]any{"name": "Rahim Uddin", "checked": true}, true); rec.Code != http.StatusOK {
		t.Fatalf("tick: %d %s", rec.Code, rec.Body.String())
	}

	// a four-question quiz: Rahim answers all four correctly, Karim two wrongly
	publish := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/"+room, map[string]any{
		"title": "Fractions check",
		"mode":  "quiz",
		"questions": []map[string]any{
			{"prompt": "1/2 + 1/2 = ?", "options": []string{"1", "2"}, "answer": 0},
			{"prompt": "2/4 = ?", "options": []string{"1/2", "3/4"}, "answer": 0},
			{"prompt": "1/3 + 1/3 = ?", "options": []string{"2/3", "1/6"}, "answer": 0},
			{"prompt": "3/4 - 1/4 = ?", "options": []string{"1/2", "1/4"}, "answer": 0},
		},
	}, true)
	if publish.Code != http.StatusOK {
		t.Fatalf("publish: %d %s", publish.Code, publish.Body.String())
	}
	active := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/"+room, nil, false)
	var quiz map[string]any
	if err := json.Unmarshal(active.Body.Bytes(), &quiz); err != nil {
		t.Fatalf("decode quiz: %v", err)
	}
	paper, _ := quiz["quiz"].(map[string]any)
	if paper == nil {
		t.Fatalf("no active paper: %s", active.Body.String())
	}
	questions, _ := paper["questions"].([]any)
	if len(questions) != 4 {
		t.Fatalf("expected 4 questions, got %v", questions)
	}
	for _, raw := range questions {
		id := raw.(map[string]any)["id"].(string)
		// Rahim picks the right answer every time; Karim picks the wrong one every time
		if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/"+room+"/answer", map[string]any{"student": "Rahim Uddin", "question": id, "choice": 0}, false); rec.Code != http.StatusOK {
			t.Fatalf("rahim answer: %d %s", rec.Code, rec.Body.String())
		}
		if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/"+room+"/answer", map[string]any{"student": "Karim", "question": id, "choice": 1}, false); rec.Code != http.StatusOK {
			t.Fatalf("karim answer: %d %s", rec.Code, rec.Body.String())
		}
	}

	rec := assessmentRequest(t, h, http.MethodGet, "/api/gateway/marks/"+room, nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("marks: %d %s", rec.Code, rec.Body.String())
	}
	var sheet map[string]any
	view := decodeView(t, rec)
	sheet = view

	rahim := aRow(t, sheet, "Rahim Uddin")
	if rahim["roll"] != "present" {
		t.Fatalf("Rahim is on the roll as present: %v", rahim)
	}
	quizMarks := rahim["quiz"].(map[string]any)
	if quizMarks["correct"].(float64) != 4 || quizMarks["percent"].(float64) != 100 {
		t.Fatalf("Rahim answered the whole paper: %v", quizMarks)
	}
	homework := rahim["homework"].(map[string]any)
	if homework["ticked"].(float64) != 1 || homework["of"].(float64) != 2 || homework["percent"].(float64) != 50 {
		t.Fatalf("Rahim handed in both and one was ticked: %v", homework)
	}
	if rahim["total"].(float64) != 75 || rahim["pass"] != true {
		t.Fatalf("50/50 weighting gives 75 and a pass: %v", rahim)
	}

	karim := aRow(t, sheet, "Karim")
	if karim["roll"] != "absent" {
		t.Fatalf("the teacher marked Karim absent: %v", karim)
	}
	if karim["total"].(float64) != 0 || karim["pass"] != false {
		t.Fatalf("Karim has no correct answer and no tick: %v", karim)
	}

	class := sheet["class"].(map[string]any)
	if class["students"].(float64) != 2 || class["present"].(float64) != 1 {
		t.Fatalf("class counts: %v", class)
	}
	if sheet["quiz"].(map[string]any)["title"] != "Fractions check" {
		t.Fatalf("the sheet names the live paper: %v", sheet["quiz"])
	}
}

func TestMarksWeighOnlyTheCategoriesTheRoomHasWorkIn(t *testing.T) {
	marks := NewMarks()
	register := NewRegister()
	homework := NewHomework()
	assessment := NewAssessment()
	marks.Attach(register, homework, assessment)
	marks.rubrics["room"] = Rubric{QuizWeight: 60, HomeworkWeight: 40, PassPercent: 40}

	// a quiz and no assignments: the quiz carries the whole mark
	assessment.rooms["room"] = &roomAssessment{
		quiz: &Quiz{ID: "quiz-1", Title: "Quiz", Questions: []Question{
			{ID: "q1", Prompt: "1", Options: []string{"a", "b"}, Answer: 0},
			{ID: "q2", Prompt: "2", Options: []string{"a", "b"}, Answer: 0},
		}},
		answers: map[string]Answer{"q1/Amin": {Student: "Amin", Question: "q1", Choice: 0}},
	}
	sheet := marks.sheetFor("room")
	row := sheet.Rows[0]
	if row.Quiz.Percent == nil || *row.Quiz.Percent != 50 {
		t.Fatalf("one of two correct is 50%%: %+v", row.Quiz)
	}
	if row.Homework.Percent != nil {
		t.Fatalf("a room with no assignment has no homework percent: %+v", row.Homework)
	}
	if row.Total == nil || *row.Total != 50 {
		t.Fatalf("the quiz alone must carry the mark: %+v", row.Total)
	}
}

func TestMarksGiveANameWithNoWorkNoMark(t *testing.T) {
	marks := NewMarks()
	register := NewRegister()
	marks.Attach(register, NewHomework(), NewAssessment())
	register.rooms["room"] = &roomRegister{open: true, names: map[string]*Attendee{
		"Karim": {Name: "Karim", Present: false},
	}}
	sheet := marks.sheetFor("room")
	if len(sheet.Rows) != 1 {
		t.Fatalf("one row per name: %+v", sheet.Rows)
	}
	if sheet.Rows[0].Total != nil {
		t.Fatalf("no work anywhere is no mark at all, not zero: %v", *sheet.Rows[0].Total)
	}
	if sheet.Rows[0].Pass {
		t.Fatalf("no mark cannot pass")
	}
}

func TestMarksRubricNeedsATeacherAndSaneWeights(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/marks/s_a_marks"

	if rec := assessmentRequest(t, h, http.MethodGet, room, nil, false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("a student must not read the mark sheet: %d %s", rec.Code, rec.Body.String())
	}
	if rec := assessmentRequest(t, h, http.MethodPost, room, map[string]any{"quizWeight": 0, "homeworkWeight": 0, "passPercent": 40}, true); rec.Code != http.StatusBadRequest {
		t.Fatalf("two empty weights are refused: %d %s", rec.Code, rec.Body.String())
	}
	if rec := assessmentRequest(t, h, http.MethodPost, room, map[string]any{"quizWeight": 130, "homeworkWeight": 10, "passPercent": 40}, true); rec.Code != http.StatusBadRequest {
		t.Fatalf("a weight over 100 is refused: %d %s", rec.Code, rec.Body.String())
	}
	rec := assessmentRequest(t, h, http.MethodPost, room, map[string]any{"quizWeight": 70, "homeworkWeight": 30, "passPercent": 50}, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("a sane rubric is saved: %d %s", rec.Code, rec.Body.String())
	}
	view := decodeView(t, rec)
	rubric := view["rubric"].(map[string]any)
	if rubric["quizWeight"].(float64) != 70 || rubric["passPercent"].(float64) != 50 {
		t.Fatalf("the answer is the saved rubric: %v", rubric)
	}
}

func TestMarksCsvCarriesTheSheet(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "s_a_marks"
	if rec := registerRequest(t, h, http.MethodPost, "/api/gateway/attendance/"+room, nil, true); rec.Code != http.StatusOK {
		t.Fatalf("open roll: %d", rec.Code)
	}
	if rec := registerRequest(t, h, http.MethodPost, "/api/gateway/attendance/"+room+"/present", map[string]any{"name": "Rahim Uddin"}, false); rec.Code != http.StatusOK {
		t.Fatalf("check-in: %d", rec.Code)
	}
	rec := assessmentRequest(t, h, http.MethodGet, "/api/gateway/marks/"+room+"/csv", nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("csv: %d %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Header().Get("Content-Type"), "text/csv") {
		t.Fatalf("csv content type: %s", rec.Header().Get("Content-Type"))
	}
	rows, err := csv.NewReader(strings.NewReader(rec.Body.String())).ReadAll()
	if err != nil {
		t.Fatalf("parse csv: %v", err)
	}
	if len(rows) != 2 || rows[0][1] != "student" || rows[1][1] != "Rahim Uddin" {
		t.Fatalf("csv rows: %v", rows)
	}
	if rows[1][10] != "" {
		t.Fatalf("a name with no work has an empty mark, not a zero: %v", rows[1])
	}
}

func TestMarksRubricSurvivesARestart(t *testing.T) {
	dir := t.TempDir()
	first, err := NewMarksAt(dir)
	if err != nil {
		t.Fatalf("first open: %v", err)
	}
	first.Attach(NewRegister(), NewHomework(), NewAssessment())
	first.rubrics["s_a_marks"] = Rubric{QuizWeight: 70, HomeworkWeight: 30, PassPercent: 50}
	if err := first.saveLocked(); err != nil {
		t.Fatalf("save: %v", err)
	}
	second, err := NewMarksAt(dir)
	if err != nil {
		t.Fatalf("second open: %v", err)
	}
	if got := second.rubric("s_a_marks"); got.QuizWeight != 70 || got.PassPercent != 50 {
		t.Fatalf("the rubric came back wrong: %+v", got)
	}
	if got := second.rubric("another-room"); got != defaultRubric() {
		t.Fatalf("an unknown room gets the default rubric: %+v", got)
	}
}
