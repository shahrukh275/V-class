package main

import (
	"encoding/csv"
	"encoding/json"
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
	maxHomeworkBody        = 8_000
	maxHomeworkRooms       = 4096
	maxHomeworkPerRoom     = 200
	maxSubmissions         = 200
	maxHomeworkTitle       = 120
	maxHomeworkInstruction = 2_000
	maxSubmissionText      = 4_000
)

// Assignment is one piece of homework the teacher set for a room. It has a title and the teacher's
// own instructions; nothing here is generated, graded or scored by the gateway.
type Assignment struct {
	ID           string       `json:"id"`
	Room         string       `json:"room"`
	Title        string       `json:"title"`
	Instructions string       `json:"instructions"`
	CreatedAt    int64        `json:"createdAt"`
	DueAt        int64        `json:"dueAt"`
	Closed       bool         `json:"closed"`
	Submissions  []Submission `json:"submissions,omitempty"`
}

// Submission is one self-declared student's answer. The name is typed by the student, exactly like a
// quiz answer, so this is a homework book, not a gradebook with identity behind it.
type Submission struct {
	Name  string `json:"name"`
	Text  string `json:"text"`
	At    int64  `json:"at"`
	Check bool   `json:"checked"`
}

// Homework keeps the assignments of every room. With a data directory it survives a restart; the
// snapshot is one file per gateway, not a shared fleet store.
type Homework struct {
	mu     sync.Mutex
	rooms  map[string][]*Assignment
	dir    string
	now    func() time.Time
	seq    int
	roster *Roster
}

// nameFor is the roll's answer when the room has one, the typed name otherwise (ADR-117).
func (h *Homework) nameFor(room, token, declared string) (string, bool, error) {
	if h.roster == nil {
		name, ok := normaliseStudentName(declared)
		return name, ok, nil
	}
	return h.roster.nameFor(room, token, declared)
}

// assignments is the room's book as the mark sheet reads it: copied under the lock, so the derivation can
// then look at the register and the quiz without holding two books at once.
func (h *Homework) assignments(room string) []Assignment {
	h.mu.Lock()
	defer h.mu.Unlock()
	entries := h.rooms[room]
	copied := make([]Assignment, 0, len(entries))
	for _, entry := range entries {
		value := *entry
		value.Submissions = append([]Submission(nil), entry.Submissions...)
		copied = append(copied, value)
	}
	return copied
}

func NewHomework() *Homework {
	return &Homework{rooms: map[string][]*Assignment{}, now: time.Now}
}

func NewHomeworkAt(dir string) (*Homework, error) {
	h := NewHomework()
	h.dir = dir
	if dir == "" {
		return h, nil
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(dir, "assignments.json"))
	if os.IsNotExist(err) {
		return h, nil
	}
	if err != nil {
		return nil, err
	}
	var disk persistedHomework
	if err := json.Unmarshal(data, &disk); err != nil {
		return nil, err
	}
	if disk.Schema != 1 || len(disk.Rooms) > maxHomeworkRooms {
		return nil, errInvalidHomeworkFile
	}
	for room, saved := range disk.Rooms {
		if len(room) == 0 || len(room) > 64 || !validRoom(room) || len(saved) > maxHomeworkPerRoom {
			return nil, errInvalidHomeworkFile
		}
		entries := make([]*Assignment, 0, len(saved))
		for _, item := range saved {
			if item == nil {
				return nil, errInvalidHomeworkFile
			}
			title := strings.TrimSpace(item.Title)
			if item.ID == "" || len(title) == 0 || len([]rune(title)) > maxHomeworkTitle {
				return nil, errInvalidHomeworkFile
			}
			if len(item.Submissions) > maxSubmissions {
				return nil, errInvalidHomeworkFile
			}
			entry := *item
			entry.Room = room
			entry.Title = title
			entry.Submissions = nil
			for _, saved := range item.Submissions {
				name, ok := normaliseStudentName(saved.Name)
				if !ok {
					return nil, errInvalidHomeworkFile
				}
				answer := saved
				answer.Name = name
				if len([]rune(answer.Text)) > maxSubmissionText {
					return nil, errInvalidHomeworkFile
				}
				entry.Submissions = append(entry.Submissions, answer)
			}
			entries = append(entries, &entry)
		}
		h.rooms[room] = entries
	}
	return h, nil
}

type homeworkFileError struct{ message string }

func (e *homeworkFileError) Error() string { return e.message }

var errInvalidHomeworkFile = &homeworkFileError{"assignments.json is not a valid V-Class homework book"}

type persistedHomework struct {
	Schema int                      `json:"schema"`
	Rooms  map[string][]*Assignment `json:"rooms"`
}

func (h *Homework) saveLocked() error {
	if h.dir == "" {
		return nil
	}
	disk := persistedHomework{Schema: 1, Rooms: map[string][]*Assignment{}}
	for room, entries := range h.rooms {
		copied := make([]*Assignment, 0, len(entries))
		for _, entry := range entries {
			value := *entry
			value.Submissions = append([]Submission(nil), entry.Submissions...)
			copied = append(copied, &value)
		}
		disk.Rooms[room] = copied
	}
	data, err := json.Marshal(disk)
	if err != nil {
		return err
	}
	return writeFileAtomic(filepath.Join(h.dir, "assignments.json"), data, 0o600)
}

func (h *Homework) ServeHTTP(w http.ResponseWriter, req *http.Request, authorized func(*http.Request) bool) {
	room, id, action, ok := homeworkPath(req.URL.Path)
	if !ok {
		http.NotFound(w, req)
		return
	}
	switch {
	case id == "" && action == "":
		switch req.Method {
		case http.MethodPost:
			if !authorized(req) {
				http.Error(w, "teacher token required", http.StatusUnauthorized)
				return
			}
			h.create(w, req, room)
		case http.MethodGet:
			if !authorized(req) {
				http.Error(w, "teacher token required", http.StatusUnauthorized)
				return
			}
			h.list(w, room)
		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	case id != "" && action == "":
		if req.Method != http.MethodDelete {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if !authorized(req) {
			http.Error(w, "teacher token required", http.StatusUnauthorized)
			return
		}
		h.close(w, room, id)
	case id == "" && action == "open":
		if req.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		h.openSheet(w, room)
	case id != "" && action == "submit":
		if req.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		h.submit(w, req, room, id)
	case id != "" && action == "check":
		if req.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if !authorized(req) {
			http.Error(w, "teacher token required", http.StatusUnauthorized)
			return
		}
		h.check(w, req, room, id)
	case id != "" && action == "csv":
		if req.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if !authorized(req) {
			http.Error(w, "teacher token required", http.StatusUnauthorized)
			return
		}
		h.sheet(w, room, id)
	default:
		http.NotFound(w, req)
	}
}

// homeworkPath reads /api/gateway/assignments/<room>[/<id>[/<action>]].
func homeworkPath(path string) (room, id, action string, ok bool) {
	const prefix = "/api/gateway/assignments/"
	if !strings.HasPrefix(path, prefix) {
		return "", "", "", false
	}
	parts := strings.Split(strings.Trim(strings.TrimPrefix(path, prefix), "/"), "/")
	if len(parts) == 0 || parts[0] == "" || len(parts) > 3 {
		return "", "", "", false
	}
	room = parts[0]
	if len(room) > 64 || !validRoom(room) {
		return "", "", "", false
	}
	if len(parts) > 1 {
		// "open" is a keyword, not an assignment id: it is the only read a student may make
		if parts[1] == "open" && len(parts) == 2 {
			action = "open"
		} else {
			id = parts[1]
		}
	}
	if len(parts) > 2 {
		action = parts[2]
	}
	return room, id, action, true
}

func (h *Homework) create(w http.ResponseWriter, req *http.Request, room string) {
	body, err := io.ReadAll(io.LimitReader(req.Body, maxHomeworkBody+1))
	if err != nil || len(body) > maxHomeworkBody {
		http.Error(w, "assignment is too large", http.StatusRequestEntityTooLarge)
		return
	}
	var incoming struct {
		Title        string `json:"title"`
		Instructions string `json:"instructions"`
		DueAt        int64  `json:"dueAt"`
	}
	if err := json.Unmarshal(body, &incoming); err != nil {
		http.Error(w, `assignment must be JSON like {"title":"..."}`, http.StatusBadRequest)
		return
	}
	title := strings.TrimSpace(incoming.Title)
	if title == "" {
		http.Error(w, "an assignment needs a title", http.StatusBadRequest)
		return
	}
	if len([]rune(title)) > maxHomeworkTitle {
		http.Error(w, "the title is too long", http.StatusBadRequest)
		return
	}
	instructions := strings.TrimSpace(incoming.Instructions)
	if len([]rune(instructions)) > maxHomeworkInstruction {
		http.Error(w, "the instructions are too long", http.StatusBadRequest)
		return
	}

	h.mu.Lock()
	defer h.mu.Unlock()
	entries := h.rooms[room]
	if len(entries) >= maxHomeworkPerRoom {
		http.Error(w, "this room has too many assignments", http.StatusInsufficientStorage)
		return
	}
	if _, exists := h.rooms[room]; !exists && len(h.rooms) >= maxHomeworkRooms {
		http.Error(w, "this gateway is holding too many rooms", http.StatusInsufficientStorage)
		return
	}
	h.seq++
	entry := &Assignment{
		ID:           "a" + strconv.FormatInt(h.now().UnixMilli(), 36) + "-" + strconv.Itoa(h.seq),
		Room:         room,
		Title:        title,
		Instructions: instructions,
		CreatedAt:    h.now().UnixMilli(),
		DueAt:        incoming.DueAt,
	}
	h.rooms[room] = append(entries, entry)
	if err := h.saveLocked(); err != nil {
		http.Error(w, "the assignment could not be saved", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, entry)
}

func (h *Homework) list(w http.ResponseWriter, room string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	entries := h.rooms[room]
	out := make([]Assignment, 0, len(entries))
	for _, entry := range entries {
		value := *entry
		value.Submissions = append([]Submission(nil), entry.Submissions...)
		sort.Slice(value.Submissions, func(i, j int) bool { return value.Submissions[i].Name < value.Submissions[j].Name })
		out = append(out, value)
	}
	writeJSON(w, http.StatusOK, map[string]any{"room": room, "assignments": out, "count": len(out)})
}

// openSheet is the student's read: what was set, never who answered. The room is the credential,
// exactly as it is for the quiz paper.
func (h *Homework) openSheet(w http.ResponseWriter, room string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	type openItem struct {
		ID           string `json:"id"`
		Title        string `json:"title"`
		Instructions string `json:"instructions"`
		DueAt        int64  `json:"dueAt"`
		Closed       bool   `json:"closed"`
		Answers      int    `json:"answers"`
	}
	now := h.now().UnixMilli()
	items := []openItem{}
	for _, entry := range h.rooms[room] {
		// a closed assignment and one past its deadline are both unanswerable, so neither is offered
		if entry.Closed || (entry.DueAt > 0 && entry.DueAt < now) {
			continue
		}
		items = append(items, openItem{
			ID:           entry.ID,
			Title:        entry.Title,
			Instructions: entry.Instructions,
			DueAt:        entry.DueAt,
			Answers:      len(entry.Submissions),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"room": room, "assignments": items, "count": len(items)})
}

func (h *Homework) find(room, id string) *Assignment {
	for _, entry := range h.rooms[room] {
		if entry.ID == id {
			return entry
		}
	}
	return nil
}

func (h *Homework) submit(w http.ResponseWriter, req *http.Request, room, id string) {
	body, err := io.ReadAll(io.LimitReader(req.Body, maxSubmissionText+1_000))
	if err != nil {
		http.Error(w, "the answer could not be read", http.StatusBadRequest)
		return
	}
	var incoming struct {
		Name string `json:"name"`
		Text string `json:"text"`
	}
	if err := json.Unmarshal(body, &incoming); err != nil {
		http.Error(w, `an answer must be JSON like {"name":"Rahim","text":"..."}`, http.StatusBadRequest)
		return
	}
	name, ok, nameErr := h.nameFor(room, req.Header.Get(studentHeader), incoming.Name)
	if nameErr != nil {
		http.Error(w, nameErr.Error(), http.StatusUnauthorized)
		return
	}
	if !ok {
		http.Error(w, "your name is needed for the answer", http.StatusBadRequest)
		return
	}
	text := strings.TrimSpace(incoming.Text)
	if text == "" {
		http.Error(w, "an empty answer is not a submission", http.StatusBadRequest)
		return
	}
	if len([]rune(text)) > maxSubmissionText {
		http.Error(w, "the answer is too long", http.StatusBadRequest)
		return
	}

	h.mu.Lock()
	defer h.mu.Unlock()
	entry := h.find(room, id)
	if entry == nil {
		http.Error(w, "no such assignment", http.StatusNotFound)
		return
	}
	now := h.now().UnixMilli()
	if entry.Closed {
		http.Error(w, "this assignment is closed", http.StatusConflict)
		return
	}
	if entry.DueAt > 0 && now > entry.DueAt {
		http.Error(w, "the deadline has passed", http.StatusConflict)
		return
	}
	replaced := false
	for i := range entry.Submissions {
		if entry.Submissions[i].Name == name {
			entry.Submissions[i].Text = text
			entry.Submissions[i].At = now
			entry.Submissions[i].Check = false
			replaced = true
			break
		}
	}
	if !replaced {
		if len(entry.Submissions) >= maxSubmissions {
			http.Error(w, "this assignment has as many answers as it can hold", http.StatusInsufficientStorage)
			return
		}
		entry.Submissions = append(entry.Submissions, Submission{Name: name, Text: text, At: now})
	}
	if err := h.saveLocked(); err != nil {
		http.Error(w, "the answer could not be saved", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       true,
		"id":       entry.ID,
		"name":     name,
		"replaced": replaced,
		"answers":  len(entry.Submissions),
	})
}

// check is the teacher's mark that a paper has been looked at. It is not a grade: the gateway stores
// no score, because a score without an identity and a rubric would look like an assessment it is not.
func (h *Homework) check(w http.ResponseWriter, req *http.Request, room, id string) {
	body, err := io.ReadAll(io.LimitReader(req.Body, 1_000))
	if err != nil {
		http.Error(w, "check is too large", http.StatusBadRequest)
		return
	}
	var incoming struct {
		Name    string `json:"name"`
		Checked *bool  `json:"checked"`
	}
	if err := json.Unmarshal(body, &incoming); err != nil || incoming.Checked == nil {
		http.Error(w, `check must be JSON like {"name":"Rahim","checked":true}`, http.StatusBadRequest)
		return
	}
	name, ok := normaliseStudentName(incoming.Name)
	if !ok {
		http.Error(w, "a name is needed", http.StatusBadRequest)
		return
	}

	h.mu.Lock()
	defer h.mu.Unlock()
	entry := h.find(room, id)
	if entry == nil {
		http.Error(w, "no such assignment", http.StatusNotFound)
		return
	}
	found := false
	for i := range entry.Submissions {
		if entry.Submissions[i].Name == name {
			entry.Submissions[i].Check = *incoming.Checked
			found = true
			break
		}
	}
	if !found {
		http.Error(w, "no answer from that name", http.StatusNotFound)
		return
	}
	if err := h.saveLocked(); err != nil {
		http.Error(w, "the assignment could not be saved", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": entry.ID, "name": name, "checked": *incoming.Checked})
}

// close stops further answers. The papers already handed in stay readable.
func (h *Homework) close(w http.ResponseWriter, room, id string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	entry := h.find(room, id)
	if entry == nil {
		http.Error(w, "no such assignment", http.StatusNotFound)
		return
	}
	entry.Closed = true
	if err := h.saveLocked(); err != nil {
		http.Error(w, "the assignment could not be saved", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": entry.ID, "closed": true, "answers": len(entry.Submissions)})
}

func (h *Homework) sheet(w http.ResponseWriter, room, id string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	entry := h.find(room, id)
	if entry == nil {
		http.Error(w, "no such assignment", http.StatusNotFound)
		return
	}
	answers := append([]Submission(nil), entry.Submissions...)
	sort.Slice(answers, func(i, j int) bool { return answers[i].Name < answers[j].Name })

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Disposition", `attachment; filename="assignment-`+room+`.csv"`)
	writer := csv.NewWriter(w)
	_ = writer.Write([]string{"room", "assignment", "student", "checked_by_teacher", "handed_in", "answer"})
	for _, answer := range answers {
		_ = writer.Write([]string{room, entry.Title, answer.Name, strconv.FormatBool(answer.Check), stamp(answer.At), answer.Text})
	}
	writer.Flush()
}
