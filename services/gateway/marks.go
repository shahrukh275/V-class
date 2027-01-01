package main

// The mark sheet (ADR-098). It adds no new record to the gateway: it derives one row per name from the
// three books the room already keeps — the register (attendance.go), the homework book (assignments.go)
// and the live quiz (assessment.go) — and weighs them with a rubric the teacher sets. The name is the
// student's own word, so this is a classroom mark sheet, not a school transcript: the CSV is the record
// and no mark exists without a rubric. The shape is the one the Rust LAN server answers
// (crates/vclass-server/src/local_marks.rs) so one browser panel serves both.

import (
	"encoding/csv"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	maxMarksRooms   = 4096
	maxMarksBody    = 1000
	defaultPassMark = 40
)

// Rubric is how the teacher weighs the work. Weights are percentages of the subject mark and need not add
// to 100: a category the room never set is left out and the rest is renormalised.
type Rubric struct {
	QuizWeight     int `json:"quizWeight"`
	HomeworkWeight int `json:"homeworkWeight"`
	PassPercent    int `json:"passPercent"`
}

func defaultRubric() Rubric {
	return Rubric{QuizWeight: 50, HomeworkWeight: 50, PassPercent: defaultPassMark}
}

func (r Rubric) checked() error {
	if r.QuizWeight < 0 || r.HomeworkWeight < 0 || r.QuizWeight > 100 || r.HomeworkWeight > 100 {
		return errors.New("a weight cannot be more than 100")
	}
	if r.QuizWeight+r.HomeworkWeight == 0 {
		return errors.New("at least one weight has to be above zero")
	}
	if r.PassPercent < 0 || r.PassPercent > 100 {
		return errors.New("the pass mark cannot be more than 100")
	}
	return nil
}

// QuizMarks and HomeworkMarks carry a nil Percent when the room set no work of that kind.
type QuizMarks struct {
	Answered int  `json:"answered"`
	Correct  int  `json:"correct"`
	Of       int  `json:"of"`
	Percent  *int `json:"percent"`
}

type HomeworkMarks struct {
	HandedIn int  `json:"handedIn"`
	Ticked   int  `json:"ticked"`
	Of       int  `json:"of"`
	Percent  *int `json:"percent"`
}

// MarkRow is one student. Total is nil when the room holds no work from that name at all: a blank student
// on the roll has no mark, which is different from a mark of zero.
type MarkRow struct {
	Student  string        `json:"student"`
	Roll     string        `json:"roll"`
	Quiz     QuizMarks     `json:"quiz"`
	Homework HomeworkMarks `json:"homework"`
	Total    *int          `json:"total"`
	Pass     bool          `json:"pass"`
}

type marksSheet struct {
	Room     string         `json:"room"`
	Rubric   Rubric         `json:"rubric"`
	Quiz     map[string]any `json:"quiz"`
	Homework map[string]any `json:"homework"`
	Class    map[string]int `json:"class"`
	Rows     []MarkRow      `json:"rows"`
}

// Marks keeps the rubric per room and reads the other three books live.
type Marks struct {
	mu         sync.Mutex
	rubrics    map[string]Rubric
	dir        string
	now        func() time.Time
	register   *Register
	homework   *Homework
	assessment *Assessment
}

// Attach hands the marks sheet the books it derives from. They are built together at start-up, so this
// is set once and never changed.
func (m *Marks) Attach(register *Register, homework *Homework, assessment *Assessment) {
	m.register = register
	m.homework = homework
	m.assessment = assessment
}

func NewMarks() *Marks {
	return &Marks{rubrics: map[string]Rubric{}, now: time.Now}
}

func NewMarksAt(dir string) (*Marks, error) {
	marks := NewMarks()
	marks.dir = dir
	if dir == "" {
		return marks, nil
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(dir, "marks.json"))
	if os.IsNotExist(err) {
		return marks, nil
	}
	if err != nil {
		return nil, err
	}
	var disk struct {
		Schema int               `json:"schema"`
		Rooms  map[string]Rubric `json:"rooms"`
	}
	if err := json.Unmarshal(data, &disk); err != nil {
		return nil, err
	}
	if disk.Schema != 1 || len(disk.Rooms) > maxMarksRooms {
		return nil, errors.New("marks.json is not a valid V-Class rubric book")
	}
	for room, rubric := range disk.Rooms {
		if !validRoom(room) || rubric.checked() != nil {
			return nil, errors.New("marks.json is not a valid V-Class rubric book")
		}
		marks.rubrics[room] = rubric
	}
	return marks, nil
}

func (m *Marks) saveLocked() error {
	if m.dir == "" {
		return nil
	}
	data, err := json.Marshal(map[string]any{"schema": 1, "rooms": m.rubrics})
	if err != nil {
		return err
	}
	return writeFileAtomic(filepath.Join(m.dir, "marks.json"), data, 0o600)
}

func (m *Marks) rubric(room string) Rubric {
	m.mu.Lock()
	defer m.mu.Unlock()
	if rubric, ok := m.rubrics[room]; ok {
		return rubric
	}
	return defaultRubric()
}

// ServeHTTP answers /api/gateway/marks/{room} and /api/gateway/marks/{room}/csv. Both are teacher-only:
// names and marks never travel on a room link.
func (m *Marks) ServeHTTP(w http.ResponseWriter, req *http.Request, authorized func(*http.Request) bool) {
	if !authorized(req) {
		http.Error(w, "teacher token required", http.StatusUnauthorized)
		return
	}
	room, action, ok := marksPath(req.URL.Path)
	if !ok {
		http.NotFound(w, req)
		return
	}
	switch action {
	case "":
		switch req.Method {
		case http.MethodGet:
			m.writeSheet(w, req, room)
		case http.MethodPost:
			m.setRubric(w, req, room)
		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	case "csv":
		if req.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		m.writeCsv(w, req, room)
	default:
		http.NotFound(w, req)
	}
}

func marksPath(path string) (room, action string, ok bool) {
	rest := strings.TrimPrefix(path, "/api/gateway/marks/")
	if rest == path {
		return "", "", false
	}
	parts := strings.Split(strings.Trim(rest, "/"), "/")
	if len(parts) == 0 || len(parts) > 2 || !validRoom(parts[0]) {
		return "", "", false
	}
	if len(parts) == 2 {
		return parts[0], parts[1], true
	}
	return parts[0], "", true
}

func (m *Marks) setRubric(w http.ResponseWriter, req *http.Request, room string) {
	body, err := io.ReadAll(io.LimitReader(req.Body, maxMarksBody+1))
	if err != nil || len(body) > maxMarksBody {
		http.Error(w, "the rubric is too large", http.StatusRequestEntityTooLarge)
		return
	}
	var incoming Rubric
	if err := json.Unmarshal(body, &incoming); err != nil {
		http.Error(w, `the rubric must be JSON like {"quizWeight":50,"homeworkWeight":50,"passPercent":40}`, http.StatusBadRequest)
		return
	}
	if err := incoming.checked(); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	m.mu.Lock()
	if _, exists := m.rubrics[room]; !exists && len(m.rubrics) >= maxMarksRooms {
		m.mu.Unlock()
		http.Error(w, "this gateway is holding too many rooms", http.StatusInsufficientStorage)
		return
	}
	m.rubrics[room] = incoming
	if err := m.saveLocked(); err != nil {
		delete(m.rubrics, room)
		m.mu.Unlock()
		http.Error(w, "the rubric could not be saved", http.StatusInternalServerError)
		return
	}
	m.mu.Unlock()
	m.writeSheet(w, req, room)
}

// marksInput is everything the derivation reads, collected before any arithmetic happens.
type marksInput struct {
	roll        []Attendee
	assignments int
	ticked      map[string]int
	quizTitle   string
	questions   int
	answered    map[string]int
	correct     map[string]int
}

func percent(part, whole int) *int {
	if whole <= 0 {
		return nil
	}
	value := int(float64(part)*100/float64(whole) + 0.5)
	return &value
}

// buildSheet is the whole derivation, pure, so a test can argue with it without a server.
func buildSheet(rubric Rubric, in marksInput) []MarkRow {
	present := map[string]bool{}
	names := map[string]bool{}
	for _, student := range in.roll {
		names[student.Name] = true
		present[student.Name] = student.Present
	}
	for name := range in.ticked {
		names[name] = true
	}
	for name := range in.answered {
		names[name] = true
	}
	ordered := make([]string, 0, len(names))
	for name := range names {
		ordered = append(ordered, name)
	}
	sort.Strings(ordered)

	rows := make([]MarkRow, 0, len(ordered))
	for _, name := range ordered {
		quiz := QuizMarks{Answered: in.answered[name], Correct: in.correct[name], Of: in.questions}
		quiz.Percent = percent(quiz.Correct, in.questions)
		homework := HomeworkMarks{Ticked: in.ticked[name], HandedIn: in.ticked[name], Of: in.assignments}
		homework.Percent = percent(homework.Ticked, in.assignments)

		// A category the room set carries its weight even when this student did nothing: skipping every
		// assignment must cost marks, or the teacher's tick means nothing. A category the room never set
		// (Of == 0) carries none, and a name with neither has no mark at all.
		weighted, weight := 0.0, 0.0
		if quiz.Percent != nil {
			weighted += float64(*quiz.Percent) * float64(rubric.QuizWeight)
			weight += float64(rubric.QuizWeight)
		}
		if homework.Percent != nil {
			weighted += float64(*homework.Percent) * float64(rubric.HomeworkWeight)
			weight += float64(rubric.HomeworkWeight)
		}
		var total *int
		if weight > 0 {
			value := int(weighted/weight + 0.5)
			total = &value
		}
		roll := "unknown"
		if expected, ok := present[name]; ok {
			if expected {
				roll = "present"
			} else {
				roll = "absent"
			}
		}
		rows = append(rows, MarkRow{
			Student:  name,
			Roll:     roll,
			Quiz:     quiz,
			Homework: homework,
			Total:    total,
			Pass:     total != nil && *total >= rubric.PassPercent,
		})
	}
	return rows
}

// sheetFor reads the three books and derives the sheet. Each book is locked on its own and copied out,
// so no combination of them can deadlock.
func (m *Marks) sheetFor(room string) marksSheet {
	rubric := m.rubric(room)
	in := marksInput{ticked: map[string]int{}, answered: map[string]int{}, correct: map[string]int{}}
	if m.register != nil {
		in.roll = m.register.rollCopy(room)
	}
	if m.homework != nil {
		for _, assignment := range m.homework.assignments(room) {
			in.assignments++
			for _, answer := range assignment.Submissions {
				if answer.Check {
					in.ticked[answer.Name]++
				}
			}
		}
	}
	if m.assessment != nil {
		title, questions, answered, correct, ok := m.assessment.tally(room)
		if ok {
			in.quizTitle, in.questions, in.answered, in.correct = title, questions, answered, correct
		}
	}
	rows := buildSheet(rubric, in)
	present := 0
	for _, row := range rows {
		if row.Roll == "present" {
			present++
		}
	}
	return marksSheet{
		Room:     room,
		Rubric:   rubric,
		Quiz:     map[string]any{"title": in.quizTitle, "questions": in.questions},
		Homework: map[string]any{"of": in.assignments},
		Class:    map[string]int{"students": len(rows), "present": present},
		Rows:     rows,
	}
}

func (m *Marks) writeSheet(w http.ResponseWriter, _ *http.Request, room string) {
	writeJSON(w, http.StatusOK, m.sheetFor(room))
}

func (m *Marks) writeCsv(w http.ResponseWriter, _ *http.Request, room string) {
	sheet := m.sheetFor(room)
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Disposition", `attachment; filename="marks-`+room+`.csv"`)
	writer := csv.NewWriter(w)
	_ = writer.Write([]string{
		"room", "student", "roll", "quiz_answered", "quiz_correct", "quiz_of", "quiz_percent",
		"homework_ticked", "homework_of", "homework_percent", "total_percent", "pass",
	})
	number := func(value *int) string {
		if value == nil {
			return ""
		}
		return strconv.Itoa(*value)
	}
	for _, row := range sheet.Rows {
		_ = writer.Write([]string{
			sheet.Room,
			row.Student,
			row.Roll,
			strconv.Itoa(row.Quiz.Answered),
			strconv.Itoa(row.Quiz.Correct),
			strconv.Itoa(row.Quiz.Of),
			number(row.Quiz.Percent),
			strconv.Itoa(row.Homework.Ticked),
			strconv.Itoa(row.Homework.Of),
			number(row.Homework.Percent),
			number(row.Total),
			strconv.FormatBool(row.Pass),
		})
	}
	writer.Flush()
}
