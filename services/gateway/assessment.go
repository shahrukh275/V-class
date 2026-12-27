package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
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

// Assessment is the small in-memory quiz/exam service that runs beside the gateway. It is not a
// gradebook: it keeps the active paper and the answers for the current room, and the teacher sees
// them live. A later persistence layer can replace the map without changing the HTTP shape.
type Assessment struct {
	mu    sync.Mutex
	rooms map[string]*roomAssessment
}

func NewAssessment() *Assessment {
	return &Assessment{rooms: map[string]*roomAssessment{}}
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
		Title     string     `json:"title"`
		Mode      string     `json:"mode"`
		Questions []Question `json:"questions"`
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
		PublishedAt: time.Now().UnixMilli(),
	}
	a.mu.Lock()
	if _, exists := a.rooms[room]; !exists && len(a.rooms) >= maxAssessmentRooms {
		a.mu.Unlock()
		http.Error(w, "too many assessment rooms; close one first", http.StatusTooManyRequests)
		return
	}
	a.rooms[room] = &roomAssessment{quiz: quiz, answers: map[string]Answer{}}
	a.mu.Unlock()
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
	if incoming.Student == "" || len(incoming.Student) > 64 || len(incoming.Question) == 0 {
		http.Error(w, "answer needs a student and a question", http.StatusBadRequest)
		return
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	entry := a.rooms[room]
	if entry == nil || entry.quiz == nil {
		http.Error(w, "no active quiz", http.StatusNotFound)
		return
	}
	if entry.quiz.Mode == "exam" && !incoming.Camera {
		http.Error(w, "exam answers need the camera on", http.StatusBadRequest)
		return
	}
	question := findQuestion(entry.quiz, incoming.Question)
	if question == nil || incoming.Choice < 0 || incoming.Choice >= len(question.Options) {
		http.Error(w, "unknown question or choice", http.StatusBadRequest)
		return
	}
	key := incoming.Student + "\x00" + incoming.Question
	if _, exists := entry.answers[key]; !exists && len(entry.answers) >= maxAnswersPerRoom {
		http.Error(w, "too many answers for this paper", http.StatusTooManyRequests)
		return
	}
	incoming.At = time.Now().UnixMilli()
	entry.answers[key] = incoming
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
	delete(a.rooms, room)
	a.mu.Unlock()
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func publicQuiz(quiz *Quiz) map[string]any {
	questions := make([]map[string]any, 0, len(quiz.Questions))
	for _, q := range quiz.Questions {
		questions = append(questions, map[string]any{"id": q.ID, "prompt": q.Prompt, "options": q.Options})
	}
	return map[string]any{
		"id":          quiz.ID,
		"title":       quiz.Title,
		"mode":        quiz.Mode,
		"publishedAt": quiz.PublishedAt,
		"questions":   questions,
	}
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
