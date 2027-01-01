package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	maxQuizBody        = 64_000
	maxQuestions       = 20
	maxOptions         = 6
	maxAssessmentRooms = 4096
	maxAnswersPerRoom  = 2000
	maxDurationSec     = 6 * 3600
)

type Question struct {
	ID      string   `json:"id"`
	Prompt  string   `json:"prompt"`
	Options []string `json:"options"`
	Answer  int      `json:"answer,omitempty"`
}

type Quiz struct {
	ID          string     `json:"id"`
	Title       string     `json:"title"`
	Mode        string     `json:"mode"`
	Questions   []Question `json:"questions"`
	PublishedAt int64      `json:"publishedAt"`
	// 0 means no timer; otherwise the paper closes after this many seconds.
	DurationSec int64 `json:"durationSec,omitempty"`
}

type Answer struct {
	Student  string `json:"student"`
	Question string `json:"question"`
	Choice   int    `json:"choice"`
	Camera   bool   `json:"camera,omitempty"`
	At       int64  `json:"at"`
}

type roomAssessment struct {
	quiz    *Quiz
	answers map[string]Answer
}

// Assessment is the small quiz/exam service that runs beside the gateway. It is not a gradebook:
// it keeps the active paper and the answers for the current room, and the teacher sees them live.
// With a data directory it writes a snapshot after every publish/answer/close, so a gateway restart
// does not lose the paper or the answers.
type Assessment struct {
	mu     sync.Mutex
	rooms  map[string]*roomAssessment
	dir    string
	now    func() time.Time
	audit  *auditLog
	roster *Roster
}

// tally is the live quiz as the mark sheet reads it: its title, how many questions it has, and per name how
// many were answered and how many were right. A room with no paper reports ok == false, so the sheet can say
// "no quiz" instead of scoring everyone zero.
func (a *Assessment) tally(room string) (title string, questions int, answered, correct map[string]int, ok bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	entry := a.rooms[room]
	if entry == nil || entry.quiz == nil {
		return "", 0, nil, nil, false
	}
	answered = map[string]int{}
	correct = map[string]int{}
	for _, answer := range entry.answers {
		answered[answer.Student]++
		question := findQuestion(entry.quiz, answer.Question)
		if question != nil && question.Answer == answer.Choice {
			correct[answer.Student]++
		}
	}
	return entry.quiz.Title, len(entry.quiz.Questions), answered, correct, true
}

func NewAssessment() *Assessment {
	audit, _ := newAuditLog("")
	return &Assessment{rooms: map[string]*roomAssessment{}, now: time.Now, audit: audit}
}

// NewAssessmentAt loads the quiz/exam state saved beside the gateway. An empty directory keeps
// the service in memory, which is what tests and single-process deployments use.
func NewAssessmentAt(dir string) (*Assessment, error) {
	a := NewAssessment()
	a.dir = dir
	if dir == "" {
		return a, nil
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	audit, err := newAuditLog(auditPath(dir))
	if err != nil {
		return nil, err
	}
	a.audit = audit
	data, err := os.ReadFile(filepath.Join(dir, "assessment.json"))
	if os.IsNotExist(err) {
		return a, nil
	}
	if err != nil {
		return nil, err
	}
	var disk persistedAssessment
	if err := json.Unmarshal(data, &disk); err != nil {
		return nil, err
	}
	if disk.Schema != 1 || len(disk.Rooms) > maxAssessmentRooms {
		return nil, errInvalidAssessmentFile
	}
	for room, saved := range disk.Rooms {
		if len(room) == 0 || len(room) > 64 || !validRoom(room) || !validSavedQuiz(saved.Quiz) {
			return nil, errInvalidAssessmentFile
		}
		entry := &roomAssessment{quiz: saved.Quiz, answers: map[string]Answer{}}
		for _, answer := range saved.Answers {
			if answer.Student == "" || len(answer.Student) > 64 || answer.Question == "" || len(entry.answers) >= maxAnswersPerRoom {
				return nil, errInvalidAssessmentFile
			}
			entry.answers[answer.Student+"\x00"+answer.Question] = answer
		}
		a.rooms[room] = entry
	}
	return a, nil
}

var errInvalidAssessmentFile = &assessmentFileError{"assessment.json is not a valid V-Class quiz store"}

type assessmentFileError struct{ message string }

func (e *assessmentFileError) Error() string { return e.message }

func validSavedQuiz(quiz *Quiz) bool {
	if quiz == nil || quiz.ID == "" || quiz.Title == "" || len(quiz.Title) > 160 {
		return false
	}
	if quiz.Mode != "quiz" && quiz.Mode != "exam" {
		return false
	}
	if quiz.DurationSec < 0 || quiz.DurationSec > maxDurationSec {
		return false
	}
	if len(quiz.Questions) == 0 || len(quiz.Questions) > maxQuestions {
		return false
	}
	seen := map[string]bool{}
	for _, q := range quiz.Questions {
		if q.ID == "" || seen[q.ID] || q.Prompt == "" || len(q.Prompt) > 500 || len(q.Options) < 2 || len(q.Options) > maxOptions {
			return false
		}
		if q.Answer < 0 || q.Answer >= len(q.Options) {
			return false
		}
		for _, option := range q.Options {
			if option == "" || len(option) > 240 {
				return false
			}
		}
		seen[q.ID] = true
	}
	return true
}

type persistedAssessment struct {
	Schema int                      `json:"schema"`
	Rooms  map[string]persistedRoom `json:"rooms"`
}

type persistedRoom struct {
	Quiz    *Quiz    `json:"quiz"`
	Answers []Answer `json:"answers"`
}

// saveLocked writes a complete snapshot. Callers hold a.mu, so a quiz and its answers cannot
// change between the copy and the rename.
func (a *Assessment) saveLocked() error {
	if a.dir == "" {
		return nil
	}
	disk := persistedAssessment{Schema: 1, Rooms: map[string]persistedRoom{}}
	for room, entry := range a.rooms {
		answers := make([]Answer, 0, len(entry.answers))
		for _, answer := range entry.answers {
			answers = append(answers, answer)
		}
		disk.Rooms[room] = persistedRoom{Quiz: entry.quiz, Answers: answers}
	}
	data, err := json.Marshal(disk)
	if err != nil {
		return err
	}
	return writeFileAtomic(filepath.Join(a.dir, "assessment.json"), data, 0o600)
}

func (a *Assessment) ServeHTTP(w http.ResponseWriter, r *http.Request, authorized func(*http.Request) bool) {
	room, action, ok := assessmentPath(r.URL.Path)
	if !ok {
		http.NotFound(w, r)
		return
	}
	switch action {
	case "":
		switch r.Method {
		case http.MethodGet:
			a.active(w, room)
		case http.MethodPost:
			if !authorized(r) {
				http.Error(w, "teacher token required", http.StatusUnauthorized)
				return
			}
			a.publish(w, r, room)
		case http.MethodDelete:
			if !authorized(r) {
				http.Error(w, "teacher token required", http.StatusUnauthorized)
				return
			}
			a.close(w, room)
		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	case "answer":
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		a.answer(w, r, room)
	case "results":
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if !authorized(r) {
			http.Error(w, "teacher token required", http.StatusUnauthorized)
			return
		}
		a.results(w, room)
	case "audit":
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if !authorized(r) {
			http.Error(w, "teacher token required", http.StatusUnauthorized)
			return
		}
		a.auditTrail(w, room)
	default:
		http.NotFound(w, r)
	}
}

func assessmentPath(path string) (room, action string, ok bool) {
	const prefix = "/api/gateway/assessment/"
	if !strings.HasPrefix(path, prefix) {
		return "", "", false
	}
	rest := strings.Trim(strings.TrimPrefix(path, prefix), "/")
	parts := strings.Split(rest, "/")
	if len(parts) == 0 || parts[0] == "" || len(parts) > 2 {
		return "", "", false
	}
	room = parts[0]
	if len(room) > 64 || !validRoom(room) {
		return "", "", false
	}
	if len(parts) == 2 {
		action = parts[1]
	}
	return room, action, true
}

func validRoom(room string) bool {
	for _, c := range room {
		if !(c >= 'a' && c <= 'z') && !(c >= 'A' && c <= 'Z') && !(c >= '0' && c <= '9') && c != '_' && c != '-' {
			return false
		}
	}
	return true
}

func (a *Assessment) publish(w http.ResponseWriter, r *http.Request, room string) {
	body, err := io.ReadAll(io.LimitReader(r.Body, maxQuizBody+1))
	if err != nil || len(body) > maxQuizBody {
		http.Error(w, "quiz is too large", http.StatusRequestEntityTooLarge)
		return
	}
	var incoming struct {
		Title       string     `json:"title"`
		Mode        string     `json:"mode"`
		Questions   []Question `json:"questions"`
		DurationSec int64      `json:"durationSec"`
	}
	if err := json.Unmarshal(body, &incoming); err != nil {
		http.Error(w, "quiz is not valid JSON", http.StatusBadRequest)
		return
	}
	incoming.Title = strings.TrimSpace(incoming.Title)
	if incoming.Title == "" || len(incoming.Title) > 160 {
		http.Error(w, "quiz needs a title", http.StatusBadRequest)
		return
	}
	if incoming.Mode != "quiz" && incoming.Mode != "exam" {
		http.Error(w, "mode must be quiz or exam", http.StatusBadRequest)
		return
	}
	if incoming.DurationSec < 0 || incoming.DurationSec > maxDurationSec {
		http.Error(w, "duration must be between 0 and 21600 seconds", http.StatusBadRequest)
		return
	}
	if len(incoming.Questions) == 0 || len(incoming.Questions) > maxQuestions {
		http.Error(w, "quiz needs 1..20 questions", http.StatusBadRequest)
		return
	}
	seen := map[string]bool{}
	for i := range incoming.Questions {
		q := &incoming.Questions[i]
		q.Prompt = strings.TrimSpace(q.Prompt)
		if q.Prompt == "" || len(q.Prompt) > 500 {
			http.Error(w, "every question needs a prompt", http.StatusBadRequest)
			return
		}
		if len(q.Options) < 2 || len(q.Options) > maxOptions {
			http.Error(w, "every question needs 2..6 options", http.StatusBadRequest)
			return
		}
		if q.Answer < 0 || q.Answer >= len(q.Options) {
			http.Error(w, "the correct option is out of range", http.StatusBadRequest)
			return
		}
		for j := range q.Options {
			q.Options[j] = strings.TrimSpace(q.Options[j])
			if q.Options[j] == "" || len(q.Options[j]) > 240 {
				http.Error(w, "every option needs text", http.StatusBadRequest)
				return
			}
		}
		if q.ID == "" {
			q.ID = newID("q")
		}
		if seen[q.ID] {
			http.Error(w, "question ids must be unique", http.StatusBadRequest)
			return
		}
		seen[q.ID] = true
	}
	quiz := &Quiz{
		ID:          newID("quiz"),
		Title:       incoming.Title,
		Mode:        incoming.Mode,
		Questions:   incoming.Questions,
		PublishedAt: a.clock().UnixMilli(),
		DurationSec: incoming.DurationSec,
	}
	a.mu.Lock()
	if _, exists := a.rooms[room]; !exists && len(a.rooms) >= maxAssessmentRooms {
		a.mu.Unlock()
		http.Error(w, "too many assessment rooms; close one first", http.StatusTooManyRequests)
		return
	}
	previous, hadPrevious := a.rooms[room]
	a.rooms[room] = &roomAssessment{quiz: quiz, answers: map[string]Answer{}}
	if err := a.saveLocked(); err != nil {
		if hadPrevious {
			a.rooms[room] = previous
		} else {
			delete(a.rooms, room)
		}
		a.mu.Unlock()
		http.Error(w, "could not save the quiz", http.StatusInternalServerError)
		return
	}
	a.mu.Unlock()
	if err := a.record(room, "publish", "teacher", "quiz="+quiz.ID); err != nil {
		http.Error(w, "could not write the assessment audit", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "quiz": publicQuiz(quiz)})
}

func (a *Assessment) active(w http.ResponseWriter, room string) {
	a.mu.Lock()
	entry := a.rooms[room]
	var quiz *Quiz
	if entry != nil {
		quiz = entry.quiz
	}
	a.mu.Unlock()
	if quiz == nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "no active quiz"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"quiz": publicQuiz(quiz)})
}

func (a *Assessment) answer(w http.ResponseWriter, r *http.Request, room string) {
	body, err := io.ReadAll(io.LimitReader(r.Body, 4_000))
	if err != nil {
		http.Error(w, "answer is too large", http.StatusRequestEntityTooLarge)
		return
	}
	var incoming Answer
	if err := json.Unmarshal(body, &incoming); err != nil {
		http.Error(w, "answer is not valid JSON", http.StatusBadRequest)
		return
	}
	incoming.Student = strings.TrimSpace(incoming.Student)
	if len(incoming.Question) == 0 {
		http.Error(w, "answer needs a student and a question", http.StatusBadRequest)
		return
	}
	if a.roster != nil {
		name, ok, err := a.roster.nameFor(room, r.Header.Get(studentHeader), incoming.Student)
		if err != nil {
			http.Error(w, err.Error(), http.StatusUnauthorized)
			return
		}
		if !ok {
			http.Error(w, "answer needs a student and a question", http.StatusBadRequest)
			return
		}
		incoming.Student = name
	} else if len(incoming.Student) > 64 {
		http.Error(w, "answer needs a student and a question", http.StatusBadRequest)
		return
	}
	a.mu.Lock()
	entry := a.rooms[room]
	if entry == nil || entry.quiz == nil {
		a.mu.Unlock()
		http.Error(w, "no active quiz", http.StatusNotFound)
		return
	}
	if entry.quiz.Mode == "exam" && !incoming.Camera {
		a.mu.Unlock()
		http.Error(w, "exam answers need the camera on", http.StatusBadRequest)
		return
	}
	if entry.quiz.expired(a.clock()) {
		a.mu.Unlock()
		http.Error(w, "quiz time is over", http.StatusConflict)
		return
	}
	question := findQuestion(entry.quiz, incoming.Question)
	if question == nil || incoming.Choice < 0 || incoming.Choice >= len(question.Options) {
		a.mu.Unlock()
		http.Error(w, "unknown question or choice", http.StatusBadRequest)
		return
	}
	key := incoming.Student + "\x00" + incoming.Question
	previous, existed := entry.answers[key]
	if !existed && len(entry.answers) >= maxAnswersPerRoom {
		a.mu.Unlock()
		http.Error(w, "too many answers for this paper", http.StatusTooManyRequests)
		return
	}
	incoming.At = a.clock().UnixMilli()
	entry.answers[key] = incoming
	if err := a.saveLocked(); err != nil {
		if existed {
			entry.answers[key] = previous
		} else {
			delete(entry.answers, key)
		}
		a.mu.Unlock()
		http.Error(w, "could not save the answer", http.StatusInternalServerError)
		return
	}
	a.mu.Unlock()
	if err := a.record(room, "answer", incoming.Student, fmt.Sprintf("question=%s choice=%d", incoming.Question, incoming.Choice)); err != nil {
		http.Error(w, "could not write the assessment audit", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (a *Assessment) results(w http.ResponseWriter, room string) {
	a.mu.Lock()
	entry := a.rooms[room]
	if entry == nil || entry.quiz == nil {
		a.mu.Unlock()
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "no active quiz"})
		return
	}
	quiz := entry.quiz
	answers := make([]Answer, 0, len(entry.answers))
	for _, answer := range entry.answers {
		answers = append(answers, answer)
	}
	a.mu.Unlock()
	type result struct {
		Answer
		Correct bool `json:"correct"`
	}
	out := make([]result, 0, len(answers))
	correct := 0
	for _, answer := range answers {
		q := findQuestion(quiz, answer.Question)
		ok := q != nil && q.Answer == answer.Choice
		if ok {
			correct++
		}
		out = append(out, result{Answer: answer, Correct: ok})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"quizId":    quiz.ID,
		"answers":   out,
		"correct":   correct,
		"total":     len(out),
		"questions": len(quiz.Questions),
	})
}

func (a *Assessment) close(w http.ResponseWriter, room string) {
	a.mu.Lock()
	previous, existed := a.rooms[room]
	delete(a.rooms, room)
	if err := a.saveLocked(); err != nil {
		if existed {
			a.rooms[room] = previous
		}
		a.mu.Unlock()
		http.Error(w, "could not close the quiz", http.StatusInternalServerError)
		return
	}
	a.mu.Unlock()
	detail := "quiz=unknown"
	if existed && previous != nil && previous.quiz != nil {
		detail = "quiz=" + previous.quiz.ID
	}
	if err := a.record(room, "close", "teacher", detail); err != nil {
		http.Error(w, "could not write the assessment audit", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func publicQuiz(quiz *Quiz) map[string]any {
	questions := make([]map[string]any, 0, len(quiz.Questions))
	for _, q := range quiz.Questions {
		questions = append(questions, map[string]any{"id": q.ID, "prompt": q.Prompt, "options": q.Options})
	}
	expiresAt := int64(0)
	if quiz.DurationSec > 0 {
		expiresAt = quiz.PublishedAt + quiz.DurationSec*1000
	}
	return map[string]any{
		"id":          quiz.ID,
		"title":       quiz.Title,
		"mode":        quiz.Mode,
		"publishedAt": quiz.PublishedAt,
		"durationSec": quiz.DurationSec,
		"expiresAt":   expiresAt,
		"questions":   questions,
	}
}

func (a *Assessment) clock() time.Time {
	if a.now != nil {
		return a.now()
	}
	return time.Now()
}

func (a *Assessment) record(room, event, actor, detail string) error {
	return a.audit.append(room, event, actor, detail, a.clock().UnixMilli())
}

func (a *Assessment) auditTrail(w http.ResponseWriter, room string) {
	writeJSON(w, http.StatusOK, map[string]any{"room": room, "entries": a.audit.forRoom(room)})
}

func (quiz *Quiz) expired(at time.Time) bool {
	return quiz.DurationSec > 0 && at.UnixMilli() >= quiz.PublishedAt+quiz.DurationSec*1000
}

func findQuestion(quiz *Quiz, id string) *Question {
	for i := range quiz.Questions {
		if quiz.Questions[i].ID == id {
			return &quiz.Questions[i]
		}
	}
	return nil
}

func newID(prefix string) string {
	raw := make([]byte, 8)
	_, _ = rand.Read(raw)
	return prefix + "-" + hex.EncodeToString(raw)
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}
