package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// The class roll on the gateway (ADR-117). A room with a roll answers "who is this student" with a join code, and
// hands the student a token that the register, the quiz and the homework accept instead of a typed name. A room
// without a roll keeps working exactly as before, so an old class is not locked out.

const (
	maxRosterBody     = 16_000
	maxRosterRooms    = 4096
	maxRosterStudents = 200
	rosterCodeLength  = 6
	// no 0/O/1/I/L: a code is read aloud in a classroom
	rosterAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
	studentHeader  = "x-vclass-student"
)

// RosterEntry is one child on the roll: a number the teacher sees, a name the teacher typed, and a code the child
// uses once to claim a token.
type RosterEntry struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Code string `json:"code"`
	Roll int    `json:"roll"`
	// RotatedAt and RotateReason are set only by a reissue, so a roll file written before ADR-141 still loads, and a
	// card can say *why* a code changed (a lost card, a leaked code) instead of only that it did.
	RotatedAt    int64  `json:"rotatedAt,omitempty"`
	RotateReason string `json:"rotateReason,omitempty"`
}

// A reissue reason is a short teacher note that rides on the card and in the CSV, never free-form storage: it is
// capped and stripped of control characters.
const maxRotateReason = 80

func cleanRotateReason(raw string) string {
	stripped := strings.Map(func(r rune) rune {
		if r == '\n' || r == '\r' || r == '\t' {
			return ' '
		}
		if r < 0x20 || r == 0x7f {
			return -1
		}
		return r
	}, raw)
	trimmed := strings.Join(strings.Fields(stripped), " ")
	if runes := []rune(trimmed); len(runes) > maxRotateReason {
		trimmed = string(runes[:maxRotateReason])
	}
	return trimmed
}

type roomRoster struct {
	entries []RosterEntry
	byID    map[string]*RosterEntry
	byCode  map[string]*RosterEntry
	at      int64
}

// Roster is the gateway's copy of the class roll, one per room. It is not an account system: a code proves the
// holder was given the code, nothing more.
type Roster struct {
	mu     sync.Mutex
	rooms  map[string]*roomRoster
	dir    string
	secret []byte
	now    func() time.Time
	// audit is the room's trail, the same chain the quiz writes: who put a name on the roll and whose code was taken
	// away is the one question a school asks after a lost card, and until now nothing recorded it (ADR-156).
	audit *auditLog
}

func NewRosterAt(dir string) *Roster {
	r := &Roster{rooms: map[string]*roomRoster{}, dir: dir, now: time.Now}
	r.secret = r.loadSecret()
	if dir != "" {
		r.load()
	}
	return r
}

// loadSecret keeps the token signing key on disk, so a restart does not log every student out: a token minted
// before the restart still names the same child. Without a data directory the key is per process.
func (r *Roster) loadSecret() []byte {
	path := ""
	if r.dir != "" {
		path = filepath.Join(r.dir, "student-secret")
	}
	if path != "" {
		if saved, err := os.ReadFile(path); err == nil && len(saved) >= 32 {
			return saved
		}
	}
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		copy(secret, []byte(strconv.FormatInt(time.Now().UnixNano(), 10)))
	}
	if path != "" {
		_ = writeFileAtomic(path, secret, 0o600)
	}
	return secret
}

func (r *Roster) load() {
	data, err := os.ReadFile(filepath.Join(r.dir, "roster.json"))
	if err != nil || len(data) == 0 {
		return
	}
	var disk map[string]struct {
		Entries []RosterEntry `json:"entries"`
		At      int64         `json:"at"`
	}
	if err := json.Unmarshal(data, &disk); err != nil {
		return
	}
	for room, saved := range disk {
		entry := &roomRoster{byID: map[string]*RosterEntry{}, byCode: map[string]*RosterEntry{}, at: saved.At}
		for _, item := range saved.Entries {
			if item.ID == "" || item.Name == "" || len(item.Code) != rosterCodeLength {
				continue
			}
			copied := item
			entry.entries = append(entry.entries, copied)
		}
		for index := range entry.entries {
			item := &entry.entries[index]
			entry.byID[item.ID] = item
			entry.byCode[item.Code] = item
		}
		if len(entry.entries) > 0 {
			r.rooms[room] = entry
		}
	}
}

func (r *Roster) saveLocked() error {
	if r.dir == "" {
		return nil
	}
	disk := map[string]struct {
		Entries []RosterEntry `json:"entries"`
		At      int64         `json:"at"`
	}{}
	for room, entry := range r.rooms {
		disk[room] = struct {
			Entries []RosterEntry `json:"entries"`
			At      int64         `json:"at"`
		}{Entries: entry.entries, At: entry.at}
	}
	data, err := json.Marshal(disk)
	if err != nil {
		return err
	}
	return writeFileAtomic(filepath.Join(r.dir, "roster.json"), data, 0o600)
}

// has reports whether this room runs on a roll. A room without one keeps the old name-only behaviour.
func (r *Roster) has(room string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.rooms[room] != nil
}

// token is the student's authority. It carries the join code as well as the id, so a code the teacher reissues ends
// the authority of every device that held the old one (ADR-127).
func (r *Roster) token(room, id, code string) string {
	mac := hmac.New(sha256.New, r.secret)
	mac.Write([]byte(room))
	mac.Write([]byte{0})
	mac.Write([]byte(id))
	mac.Write([]byte{0})
	mac.Write([]byte(code))
	return hex.EncodeToString(mac.Sum(nil)[:16])
}

// student resolves the token a student sent into a roll entry. It returns nil when the room has no roll, when the
// token is missing or when it does not match, so a caller can decide between refusing and falling back.
func (r *Roster) student(room, token string) *RosterEntry {
	if token == "" {
		return nil
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	entry := r.rooms[room]
	if entry == nil {
		return nil
	}
	for index := range entry.entries {
		item := &entry.entries[index]
		if hmac.Equal([]byte(r.token(room, item.ID, item.Code)), []byte(token)) {
			return item
		}
	}
	return nil
}

// nameFor is the one rule every student write uses: a room with a roll takes the name from the token, and a room
// without one keeps the name the student typed.
func (r *Roster) nameFor(room, token, declared string) (string, bool, error) {
	if !r.has(room) {
		name, ok := normaliseStudentName(declared)
		return name, ok, nil
	}
	entry := r.student(room, token)
	if entry == nil {
		return "", false, errNoStudentToken
	}
	return entry.Name, true, nil
}

var errNoStudentToken = &studentError{message: "this class runs on the roll: join with your code first"}

type studentError struct{ message string }

func (e *studentError) Error() string { return e.message }

func rosterPath(path string) (room string, action string, ok bool) {
	rest := strings.TrimPrefix(path, "/api/gateway/roster/")
	if rest == path || rest == "" {
		return "", "", false
	}
	parts := strings.Split(strings.Trim(rest, "/"), "/")
	if len(parts) == 0 || parts[0] == "" {
		return "", "", false
	}
	room = parts[0]
	if len(parts) > 1 {
		action = parts[1]
	}
	return room, action, true
}

func (r *Roster) ServeHTTP(w http.ResponseWriter, req *http.Request, authorized func(*http.Request) bool) {
	room, action, ok := rosterPath(req.URL.Path)
	if !ok {
		http.NotFound(w, req)
		return
	}
	switch {
	case action == "" && req.Method == http.MethodPost:
		if !authorized(req) {
			writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "the teacher token is needed to make the roll"})
			return
		}
		r.publish(w, req, room)
	case action == "" && req.Method == http.MethodGet:
		if !authorized(req) {
			writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "the teacher token is needed to read the roll"})
			return
		}
		r.view(w, room)
	case action == "join" && req.Method == http.MethodPost:
		r.join(w, req, room)
	case action == "rotate" && req.Method == http.MethodPost:
		if !authorized(req) {
			writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "the teacher token is needed to reissue a code"})
			return
		}
		r.rotate(w, req, room)
	default:
		http.NotFound(w, req)
	}
}

func (r *Roster) publish(w http.ResponseWriter, req *http.Request, room string) {
	body, err := io.ReadAll(io.LimitReader(req.Body, maxRosterBody+1))
	if err != nil || len(body) > maxRosterBody {
		http.Error(w, "the roll is too large", http.StatusRequestEntityTooLarge)
		return
	}
	var incoming struct {
		Names []string `json:"names"`
	}
	if err := json.Unmarshal(body, &incoming); err != nil {
		http.Error(w, "the roll must be JSON with a names list", http.StatusBadRequest)
		return
	}

	seen := map[string]bool{}
	duplicates := []string{}
	names := []string{}
	for _, raw := range incoming.Names {
		name, ok := normaliseStudentName(raw)
		if !ok {
			continue
		}
		key := strings.ToLower(name)
		if seen[key] {
			if !contains(duplicates, name) {
				duplicates = append(duplicates, name)
			}
			continue
		}
		seen[key] = true
		names = append(names, name)
	}
	if len(duplicates) > 0 {
		// one row per name is how two children with the same name lost their marks (ADR-116); refuse, do not merge
		writeJSON(w, http.StatusConflict, map[string]any{
			"error":      "the same name is on the roll twice",
			"duplicates": duplicates,
		})
		return
	}
	if len(names) == 0 {
		http.Error(w, "the roll needs at least one name", http.StatusBadRequest)
		return
	}
	if len(names) > maxRosterStudents {
		names = names[:maxRosterStudents]
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	if len(r.rooms) >= maxRosterRooms && r.rooms[room] == nil {
		http.Error(w, "this gateway holds as many rolls as it can", http.StatusInsufficientStorage)
		return
	}
	// a name already on the roll keeps its id and its code, so removing one child or adding one does not invalidate
	// the code every other child has written down (ADR-127)
	keep := map[string]*RosterEntry{}
	if previous := r.rooms[room]; previous != nil {
		for index := range previous.entries {
			item := &previous.entries[index]
			keep[strings.ToLower(item.Name)] = item
		}
	}
	used := map[string]bool{}
	for _, name := range names {
		if kept := keep[strings.ToLower(name)]; kept != nil {
			used[kept.Code] = true
		}
	}
	entry := &roomRoster{byID: map[string]*RosterEntry{}, byCode: map[string]*RosterEntry{}, at: r.now().UnixMilli()}
	for index, name := range names {
		item := RosterEntry{Name: name, Roll: index + 1}
		if kept := keep[strings.ToLower(name)]; kept != nil {
			item.ID = kept.ID
			item.Code = kept.Code
		} else {
			code := makeRosterCode()
			for attempt := 0; attempt < 64 && used[code]; attempt++ {
				code = makeRosterCode()
			}
			used[code] = true
			item.ID = "st_" + strconv.Itoa(index+1)
			item.Code = code
		}
		entry.entries = append(entry.entries, item)
	}
	for index := range entry.entries {
		item := &entry.entries[index]
		entry.byID[item.ID] = item
		entry.byCode[item.Code] = item
	}
	r.rooms[room] = entry
	if err := r.saveLocked(); err != nil {
		http.Error(w, "the roll could not be saved", http.StatusInternalServerError)
		return
	}
	if err := r.recordLocked(room, "roster.publish", strconv.Itoa(len(entry.entries))+" names"); err != nil {
		http.Error(w, "the roll was saved but the audit line could not be written", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "room": room, "students": len(entry.entries), "entries": entry.entries})
}

// rotate mints a new join code for one student and keeps their id and roll number. The old code stops working, and
// so does every token minted from it.
func (r *Roster) rotate(w http.ResponseWriter, req *http.Request, room string) {
	body, err := io.ReadAll(io.LimitReader(req.Body, 400))
	if err != nil {
		http.Error(w, "the request is too large", http.StatusRequestEntityTooLarge)
		return
	}
	var incoming struct {
		Name   string `json:"name"`
		Reason string `json:"reason"`
	}
	if err := json.Unmarshal(body, &incoming); err != nil {
		http.Error(w, "a reissue needs JSON with a name", http.StatusBadRequest)
		return
	}
	name, ok := normaliseStudentName(incoming.Name)
	if !ok {
		http.Error(w, "that name is empty", http.StatusBadRequest)
		return
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	entry := r.rooms[room]
	if entry == nil {
		http.Error(w, "this room has no roll", http.StatusNotFound)
		return
	}
	var target *RosterEntry
	for index := range entry.entries {
		if strings.EqualFold(entry.entries[index].Name, name) {
			target = &entry.entries[index]
			break
		}
	}
	if target == nil {
		http.Error(w, "that name is not on the roll", http.StatusNotFound)
		return
	}
	code := makeRosterCode()
	for attempt := 0; attempt < 64 && entry.byCode[code] != nil; attempt++ {
		code = makeRosterCode()
	}
	delete(entry.byCode, target.Code)
	target.Code = code
	target.RotatedAt = r.now().UnixMilli()
	target.RotateReason = cleanRotateReason(incoming.Reason)
	entry.byCode[code] = target
	entry.at = r.now().UnixMilli()
	if err := r.saveLocked(); err != nil {
		http.Error(w, "the new code could not be saved", http.StatusInternalServerError)
		return
	}
	detail := target.Name
	if target.RotateReason != "" {
		detail += " · " + target.RotateReason
	}
	if err := r.recordLocked(room, "roster.rotate", detail); err != nil {
		http.Error(w, "the new code was saved but the audit line could not be written", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "room": room, "entry": *target})
}

// recordLocked writes one line of the room's audit chain after the roll has been saved, so a failed append is reported
// instead of a change that looks recorded and is not.
func (r *Roster) recordLocked(room, event, detail string) error {
	if r.audit == nil {
		return nil
	}
	return r.audit.append(room, event, "", detail, r.now().UnixMilli())
}

func (r *Roster) uniqueCode(entry *roomRoster) string {
	for attempt := 0; attempt < 64; attempt++ {
		code := makeRosterCode()
		if entry.byCode[code] == nil {
			return code
		}
	}
	return makeRosterCode()
}

func (r *Roster) view(w http.ResponseWriter, room string) {
	r.mu.Lock()
	entry := r.rooms[room]
	var entries []RosterEntry
	if entry != nil {
		entries = append(entries, entry.entries...)
	}
	r.mu.Unlock()
	if entries == nil {
		http.Error(w, "this room has no roll", http.StatusNotFound)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"room": room, "entries": entries})
}

// join is the student's call. It answers the name and a token, and nothing else about the class: no other name,
// no roll, no marks.
func (r *Roster) join(w http.ResponseWriter, req *http.Request, room string) {
	body, err := io.ReadAll(io.LimitReader(req.Body, 400))
	if err != nil {
		http.Error(w, "the code is too large", http.StatusRequestEntityTooLarge)
		return
	}
	var incoming struct {
		Code string `json:"code"`
	}
	if err := json.Unmarshal(body, &incoming); err != nil {
		http.Error(w, "join must be JSON with a code", http.StatusBadRequest)
		return
	}
	code := normaliseRosterCode(incoming.Code)
	if len(code) != rosterCodeLength {
		http.Error(w, "that code is not six characters", http.StatusBadRequest)
		return
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	entry := r.rooms[room]
	if entry == nil {
		http.Error(w, "the teacher has not made the roll yet", http.StatusNotFound)
		return
	}
	student := entry.byCode[code]
	if student == nil {
		http.Error(w, "that code is not on the roll", http.StatusNotFound)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"studentId": student.ID,
		"name":      student.Name,
		"token":     r.token(room, student.ID, student.Code),
	})
}

func makeRosterCode() string {
	buf := make([]byte, rosterCodeLength)
	if _, err := rand.Read(buf); err != nil {
		return strings.Repeat("A", rosterCodeLength)
	}
	out := make([]byte, rosterCodeLength)
	for index, value := range buf {
		out[index] = rosterAlphabet[int(value)%len(rosterAlphabet)]
	}
	return string(out)
}

func normaliseRosterCode(raw string) string {
	var builder strings.Builder
	for _, char := range strings.ToUpper(strings.TrimSpace(raw)) {
		if char >= 'A' && char <= 'Z' || char >= '0' && char <= '9' {
			builder.WriteRune(char)
		}
	}
	code := builder.String()
	if len(code) > rosterCodeLength {
		code = code[:rosterCodeLength]
	}
	return code
}

func contains(list []string, value string) bool {
	for _, item := range list {
		if item == value {
			return true
		}
	}
	return false
}
