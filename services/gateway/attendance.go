package main

import (
	"encoding/csv"
	"encoding/json"
	"fmt"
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
	maxRegisterBody      = 2_000
	maxRegisterRooms     = 4096
	maxStudentsPerRoom   = 200
	maxStudentNameLength = 64
)

// Attendee is one self-declared student on the register. The name is what the student typed, so
// this is an attendance sheet, not an identity: two students who type the same name share a row.
type Attendee struct {
	Name    string `json:"name"`
	FirstAt int64  `json:"firstAt"`
	LastAt  int64  `json:"lastAt"`
	Present bool   `json:"present"`
	// Checked says the teacher has answered the roll for this name; a name without it is a
	// check-in the teacher has not looked at yet.
	Checked bool `json:"checked"`
}

type roomRegister struct {
	open     bool
	openedAt int64
	names    map[string]*Attendee
}

// Register is the class attendance sheet the gateway keeps per room. It exists because the
// classroom has no accounts: a student checks in with a name, the teacher marks the roll, and the
// sheet exports as CSV. With a data directory it survives a restart; it is not a gradebook.
type Register struct {
	mu     sync.Mutex
	rooms  map[string]*roomRegister
	dir    string
	now    func() time.Time
	roster *Roster
	// audit records the roll opening and closing, so a class sheet can be tied to the moment the teacher called it
	// (ADR-156). It is the same chain as the quiz; a student's check-in is not written, because a roll call of forty
	// names fifty times a term is not an audit trail a person can read.
	audit *auditLog
}

// rollCopy is the register as the mark sheet reads it: a copied, sorted list, so the derivation never holds the
// register's lock while it also reads the homework book and the quiz.
func (r *Register) rollCopy(room string) []Attendee {
	r.mu.Lock()
	defer r.mu.Unlock()
	entry := r.rooms[room]
	if entry == nil {
		return nil
	}
	names := make([]string, 0, len(entry.names))
	for name := range entry.names {
		names = append(names, name)
	}
	sort.Strings(names)
	roll := make([]Attendee, 0, len(names))
	for _, name := range names {
		roll = append(roll, *entry.names[name])
	}
	return roll
}

func NewRegister() *Register {
	return &Register{rooms: map[string]*roomRegister{}, now: time.Now}
}

func NewRegisterAt(dir string) (*Register, error) {
	r := NewRegister()
	r.dir = dir
	if dir == "" {
		return r, nil
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(dir, "attendance.json"))
	if os.IsNotExist(err) {
		return r, nil
	}
	if err != nil {
		return nil, err
	}
	var disk persistedRegister
	if err := json.Unmarshal(data, &disk); err != nil {
		return nil, err
	}
	if disk.Schema != 1 || len(disk.Rooms) > maxRegisterRooms {
		return nil, errInvalidRegisterFile
	}
	for room, saved := range disk.Rooms {
		if len(room) == 0 || len(room) > 64 || !validRoom(room) {
			return nil, errInvalidRegisterFile
		}
		entry := &roomRegister{open: saved.Open, openedAt: saved.OpenedAt, names: map[string]*Attendee{}}
		for _, savedStudent := range saved.Students {
			key, ok := normaliseStudentName(savedStudent.Name)
			if !ok || len(entry.names) >= maxStudentsPerRoom {
				return nil, errInvalidRegisterFile
			}
			student := savedStudent
			student.Name = key
			entry.names[key] = &student
		}
		r.rooms[room] = entry
	}
	return r, nil
}

type registerFileError struct{ message string }

func (e *registerFileError) Error() string { return e.message }

var errInvalidRegisterFile = &registerFileError{"attendance.json is not a valid V-Class attendance sheet"}

type persistedRegister struct {
	Schema int                        `json:"schema"`
	Rooms  map[string]persistedRecord `json:"rooms"`
}

type persistedRecord struct {
	Open     bool       `json:"open"`
	OpenedAt int64      `json:"openedAt"`
	Students []Attendee `json:"students"`
}

func (r *Register) saveLocked() error {
	if r.dir == "" {
		return nil
	}
	disk := persistedRegister{Schema: 1, Rooms: map[string]persistedRecord{}}
	for room, entry := range r.rooms {
		students := make([]Attendee, 0, len(entry.names))
		for _, student := range entry.names {
			students = append(students, *student)
		}
		sort.Slice(students, func(i, j int) bool { return students[i].Name < students[j].Name })
		disk.Rooms[room] = persistedRecord{Open: entry.open, OpenedAt: entry.openedAt, Students: students}
	}
	data, err := json.Marshal(disk)
	if err != nil {
		return err
	}
	return writeFileAtomic(filepath.Join(r.dir, "attendance.json"), data, 0o600)
}

// nameFor is the one place a student write learns its name: the roll's answer when the room has a roll, the typed
// name otherwise, so a class without a roll keeps working.
func (r *Register) nameFor(room, token, declared string) (string, bool, error) {
	if r.roster == nil {
		name, ok := normaliseStudentName(declared)
		return name, ok, nil
	}
	return r.roster.nameFor(room, token, declared)
}

// normaliseStudentName trims, collapses inner whitespace and caps the length. It returns false for
// a name that is empty after that, because a blank row is not a student.
func normaliseStudentName(raw string) (string, bool) {
	clean := strings.Join(strings.Fields(raw), " ")
	if clean == "" {
		return "", false
	}
	if len([]rune(clean)) > maxStudentNameLength {
		clean = string([]rune(clean)[:maxStudentNameLength])
	}
	return clean, true
}

func (r *Register) ServeHTTP(w http.ResponseWriter, req *http.Request, authorized func(*http.Request) bool) {
	room, action, ok := registerPath(req.URL.Path)
	if !ok {
		http.NotFound(w, req)
		return
	}
	switch action {
	case "":
		switch req.Method {
		case http.MethodGet:
			if !authorized(req) {
				http.Error(w, "teacher token required", http.StatusUnauthorized)
				return
			}
			r.roll(w, room)
		case http.MethodPost:
			if !authorized(req) {
				http.Error(w, "teacher token required", http.StatusUnauthorized)
				return
			}
			r.openRegister(w, room)
		case http.MethodDelete:
			if !authorized(req) {
				http.Error(w, "teacher token required", http.StatusUnauthorized)
				return
			}
			r.closeRegister(w, room)
		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	case "present":
		if req.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		r.checkIn(w, req, room)
	case "mark":
		if req.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if !authorized(req) {
			http.Error(w, "teacher token required", http.StatusUnauthorized)
			return
		}
		r.mark(w, req, room)
	case "status":
		if req.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		r.status(w, room)
	case "csv":
		if req.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if !authorized(req) {
			http.Error(w, "teacher token required", http.StatusUnauthorized)
			return
		}
		r.sheet(w, room)
	default:
		http.NotFound(w, req)
	}
}

func registerPath(path string) (room, action string, ok bool) {
	const prefix = "/api/gateway/attendance/"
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

func (r *Register) entryLocked(room string) *roomRegister {
	entry, ok := r.rooms[room]
	if !ok {
		entry = &roomRegister{names: map[string]*Attendee{}}
		r.rooms[room] = entry
	}
	return entry
}

// Open names the roll: students may check in until it is closed. Opening twice keeps the names
// already collected and only starts a new session timestamp.
func (r *Register) openRegister(w http.ResponseWriter, room string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, exists := r.rooms[room]; !exists && len(r.rooms) >= maxRegisterRooms {
		http.Error(w, "this gateway is holding too many rooms", http.StatusInsufficientStorage)
		return
	}
	entry := r.entryLocked(room)
	entry.open = true
	entry.openedAt = r.now().UnixMilli()
	if err := r.saveLocked(); err != nil {
		http.Error(w, "attendance sheet could not be saved", http.StatusInternalServerError)
		return
	}
	if err := r.recordLocked(room, "roll.open", ""); err != nil {
		http.Error(w, "the roll was opened but the audit line could not be written", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, r.viewLocked(room, entry))
}

func (r *Register) closeRegister(w http.ResponseWriter, room string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	entry := r.entryLocked(room)
	entry.open = false
	if err := r.saveLocked(); err != nil {
		http.Error(w, "attendance sheet could not be saved", http.StatusInternalServerError)
		return
	}
	if err := r.recordLocked(room, "roll.close", strconv.Itoa(presentCount(entry))+" present"); err != nil {
		http.Error(w, "the roll was closed but the audit line could not be written", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, r.viewLocked(room, entry))
}

func presentCount(entry *roomRegister) int {
	present := 0
	for _, attendee := range entry.names {
		if attendee.FirstAt > 0 || attendee.Checked {
			present += 1
		}
	}
	return present
}

func (r *Register) recordLocked(room, event, detail string) error {
	if r.audit == nil {
		return nil
	}
	return r.audit.append(room, event, "", detail, r.now().UnixMilli())
}

// checkIn is the student's call: unauthenticated, like a quiz answer, because the room is the
// credential. A second check-in from the same name only moves LastAt.
func (r *Register) checkIn(w http.ResponseWriter, req *http.Request, room string) {
	body, err := io.ReadAll(io.LimitReader(req.Body, maxRegisterBody+1))
	if err != nil || len(body) > maxRegisterBody {
		http.Error(w, "check-in is too large", http.StatusRequestEntityTooLarge)
		return
	}
	var incoming struct {
		Name string `json:"name"`
	}
	if err := json.Unmarshal(body, &incoming); err != nil {
		http.Error(w, "check-in must be JSON with a name", http.StatusBadRequest)
		return
	}
	// a room with a roll takes the name from the student's token, so a typed name cannot invent a row (ADR-117)
	name, ok, nameErr := r.nameFor(room, req.Header.Get(studentHeader), incoming.Name)
	if nameErr != nil {
		http.Error(w, nameErr.Error(), http.StatusUnauthorized)
		return
	}
	if !ok {
		http.Error(w, "your name is needed for the attendance sheet", http.StatusBadRequest)
		return
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	entry, exists := r.rooms[room]
	if !exists || !entry.open {
		http.Error(w, "the attendance sheet is not open", http.StatusConflict)
		return
	}
	at := r.now().UnixMilli()
	student, seen := entry.names[name]
	if seen {
		student.LastAt = at
	} else {
		if len(entry.names) >= maxStudentsPerRoom {
			http.Error(w, "this room's attendance sheet is full", http.StatusInsufficientStorage)
			return
		}
		student = &Attendee{Name: name, FirstAt: at, LastAt: at, Present: true, Checked: false}
		entry.names[name] = student
	}
	if err := r.saveLocked(); err != nil {
		http.Error(w, "attendance sheet could not be saved", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":      true,
		"name":    name,
		"firstAt": student.FirstAt,
		"seen":    seen,
		"present": len(entry.names),
	})
}

// mark is the teacher's correction: "Rahim was here", "Karim did not come".
func (r *Register) mark(w http.ResponseWriter, req *http.Request, room string) {
	body, err := io.ReadAll(io.LimitReader(req.Body, maxRegisterBody+1))
	if err != nil || len(body) > maxRegisterBody {
		http.Error(w, "mark is too large", http.StatusRequestEntityTooLarge)
		return
	}
	var incoming struct {
		Name    string `json:"name"`
		Present *bool  `json:"present"`
	}
	if err := json.Unmarshal(body, &incoming); err != nil || incoming.Present == nil {
		http.Error(w, `mark must be JSON like {"name":"Rahim","present":false}`, http.StatusBadRequest)
		return
	}
	name, ok := normaliseStudentName(incoming.Name)
	if !ok {
		http.Error(w, "a name is needed", http.StatusBadRequest)
		return
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	entry := r.entryLocked(room)
	student, seen := entry.names[name]
	if !seen {
		if len(entry.names) >= maxStudentsPerRoom {
			http.Error(w, "this room's attendance sheet is full", http.StatusInsufficientStorage)
			return
		}
		// a name the teacher types is an absent student who never checked in
		at := r.now().UnixMilli()
		student = &Attendee{Name: name, FirstAt: 0, LastAt: at}
		entry.names[name] = student
	}
	student.Present = *incoming.Present
	student.Checked = true
	if err := r.saveLocked(); err != nil {
		http.Error(w, "attendance sheet could not be saved", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, r.viewLocked(room, entry))
}

// status is the only public read: a student needs to know whether the roll is open, not who is on
// it. Names stay behind the teacher token.
func (r *Register) status(w http.ResponseWriter, room string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	entry, exists := r.rooms[room]
	if !exists {
		writeJSON(w, http.StatusOK, map[string]any{"open": false, "openedAt": 0, "present": 0})
		return
	}
	present := 0
	for _, student := range entry.names {
		if student.Present {
			present++
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"open": entry.open, "openedAt": entry.openedAt, "present": present})
}

func (r *Register) roll(w http.ResponseWriter, room string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	entry, exists := r.rooms[room]
	if !exists {
		writeJSON(w, http.StatusOK, map[string]any{
			"open":     false,
			"openedAt": 0,
			"present":  0,
			"students": []Attendee{},
		})
		return
	}
	writeJSON(w, http.StatusOK, r.viewLocked(room, entry))
}

// sheet is the CSV the teacher keeps: one row per student, present or not, in name order.
func (r *Register) sheet(w http.ResponseWriter, room string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	entry, exists := r.rooms[room]
	var students []Attendee
	if exists {
		for _, student := range entry.names {
			students = append(students, *student)
		}
	}
	sort.Slice(students, func(i, j int) bool { return students[i].Name < students[j].Name })

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Disposition", `attachment; filename="attendance-`+room+`.csv"`)
	writer := csv.NewWriter(w)
	_ = writer.Write([]string{"room", "student", "present", "checked_by_teacher", "first_check_in", "last_seen"})
	for _, student := range students {
		_ = writer.Write([]string{
			room,
			student.Name,
			strconv.FormatBool(student.Present),
			strconv.FormatBool(student.Checked),
			stamp(student.FirstAt),
			stamp(student.LastAt),
		})
	}
	writer.Flush()
}

func stamp(ms int64) string {
	if ms <= 0 {
		return ""
	}
	return time.UnixMilli(ms).Format(time.RFC3339)
}

func (r *Register) viewLocked(room string, entry *roomRegister) map[string]any {
	students := make([]Attendee, 0, len(entry.names))
	present := 0
	for _, student := range entry.names {
		students = append(students, *student)
		if student.Present {
			present++
		}
	}
	sort.Slice(students, func(i, j int) bool {
		if students[i].Present != students[j].Present {
			return students[i].Present
		}
		return students[i].Name < students[j].Name
	})
	return map[string]any{
		"room":     room,
		"open":     entry.open,
		"openedAt": entry.openedAt,
		"present":  present,
		"students": students,
	}
}

// String keeps the type readable in a log line.
func (a Attendee) String() string {
	return fmt.Sprintf("%s present=%t", a.Name, a.Present)
}
