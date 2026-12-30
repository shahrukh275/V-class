package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

const (
	maxHandsBody    = 2_000
	maxHandRooms    = 4096
	maxHandsPerRoom = 100
)

// RaisedHand is one self-declared student waiting to speak. It is a classroom cue, not an
// identity: the name is what the student typed and the room link is the only credential.
type RaisedHand struct {
	Name string `json:"name"`
	At   int64  `json:"at"`
}

type roomHands struct {
	hands map[string]*RaisedHand
}

// Hands is the gateway's per-room raise-hand list. It is in memory by default and snapshots to
// hands.json when the gateway runs with --data, so a restart does not lose a waiting class.
type Hands struct {
	mu    sync.Mutex
	rooms map[string]*roomHands
	dir   string
	now   func() time.Time
}

func NewHands() *Hands {
	return &Hands{rooms: map[string]*roomHands{}, now: time.Now}
}

func NewHandsAt(dir string) (*Hands, error) {
	h := NewHands()
	h.dir = dir
	if dir == "" {
		return h, nil
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(dir, "hands.json"))
	if os.IsNotExist(err) {
		return h, nil
	}
	if err != nil {
		return nil, err
	}
	var disk persistedHands
	if err := json.Unmarshal(data, &disk); err != nil {
		return nil, err
	}
	if disk.Schema != 1 || len(disk.Rooms) > maxHandRooms {
		return nil, errInvalidHandsFile
	}
	for room, saved := range disk.Rooms {
		if len(room) == 0 || len(room) > 64 || !validRoom(room) {
			return nil, errInvalidHandsFile
		}
		entry := &roomHands{hands: map[string]*RaisedHand{}}
		for _, savedHand := range saved.Hands {
			key, ok := normaliseStudentName(savedHand.Name)
			if !ok || savedHand.At <= 0 || len(entry.hands) >= maxHandsPerRoom {
				return nil, errInvalidHandsFile
			}
			hand := savedHand
			hand.Name = key
			entry.hands[key] = &hand
		}
		h.rooms[room] = entry
	}
	return h, nil
}

type handsFileError struct{ message string }

func (e *handsFileError) Error() string { return e.message }

var errInvalidHandsFile = &handsFileError{"hands.json is not a valid V-Class raise-hand list"}

type persistedHands struct {
	Schema int                   `json:"schema"`
	Rooms  map[string]savedHands `json:"rooms"`
}

type savedHands struct {
	Hands []RaisedHand `json:"hands"`
}

func (h *Hands) saveLocked() error {
	if h.dir == "" {
		return nil
	}
	disk := persistedHands{Schema: 1, Rooms: map[string]savedHands{}}
	for room, entry := range h.rooms {
		hands := make([]RaisedHand, 0, len(entry.hands))
		for _, hand := range entry.hands {
			hands = append(hands, *hand)
		}
		sort.Slice(hands, func(i, j int) bool { return hands[i].At < hands[j].At })
		disk.Rooms[room] = savedHands{Hands: hands}
	}
	data, err := json.Marshal(disk)
	if err != nil {
		return err
	}
	return writeFileAtomic(filepath.Join(h.dir, "hands.json"), data, 0o600)
}

func (h *Hands) ServeHTTP(w http.ResponseWriter, r *http.Request, authorized func(*http.Request) bool) {
	room, ok := handPath(r.URL.Path)
	if !ok {
		http.NotFound(w, r)
		return
	}
	switch r.Method {
	case http.MethodPost:
		h.raise(w, r, room)
	case http.MethodGet:
		if !authorized(r) {
			http.Error(w, "teacher token required", http.StatusUnauthorized)
			return
		}
		h.list(w, room)
	case http.MethodDelete:
		if !authorized(r) {
			http.Error(w, "teacher token required", http.StatusUnauthorized)
			return
		}
		h.lower(w, r, room)
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

func handPath(path string) (room string, ok bool) {
	const prefix = "/api/gateway/hand/"
	if !strings.HasPrefix(path, prefix) {
		return "", false
	}
	room = strings.TrimPrefix(path, prefix)
	if room == "" || strings.Contains(room, "/") || !validRoom(room) {
		return "", false
	}
	return room, true
}

func (h *Hands) raise(w http.ResponseWriter, r *http.Request, room string) {
	r.Body = http.MaxBytesReader(w, r.Body, maxHandsBody)
	var body struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil && err != io.EOF {
		http.Error(w, "a raise-hand request needs {name}", http.StatusBadRequest)
		return
	}
	name, ok := normaliseStudentName(body.Name)
	if !ok {
		http.Error(w, "a student name is required (64 characters at most)", http.StatusBadRequest)
		return
	}

	h.mu.Lock()
	defer h.mu.Unlock()
	entry := h.rooms[room]
	if entry == nil {
		if len(h.rooms) >= maxHandRooms {
			http.Error(w, "too many rooms", http.StatusTooManyRequests)
			return
		}
		entry = &roomHands{hands: map[string]*RaisedHand{}}
		h.rooms[room] = entry
	}
	if _, exists := entry.hands[name]; !exists && len(entry.hands) >= maxHandsPerRoom {
		http.Error(w, "too many raised hands in this room", http.StatusTooManyRequests)
		return
	}
	hand := &RaisedHand{Name: name, At: h.now().UnixMilli()}
	entry.hands[name] = hand
	if err := h.saveLocked(); err != nil {
		http.Error(w, "could not save the raise-hand list", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "hand": hand, "count": len(entry.hands)})
}

func (h *Hands) list(w http.ResponseWriter, room string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	hands := h.listLocked(room)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "hands": hands, "count": len(hands)})
}

func (h *Hands) lower(w http.ResponseWriter, r *http.Request, room string) {
	raw := r.URL.Query().Get("name")
	h.mu.Lock()
	defer h.mu.Unlock()
	entry := h.rooms[room]
	if entry == nil {
		if strings.TrimSpace(raw) != "" {
			http.Error(w, "that hand is not raised", http.StatusNotFound)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "hands": []RaisedHand{}, "count": 0})
		return
	}
	if strings.TrimSpace(raw) == "" {
		delete(h.rooms, room)
	} else {
		name, ok := normaliseStudentName(raw)
		if !ok {
			http.Error(w, "invalid student name", http.StatusBadRequest)
			return
		}
		if _, exists := entry.hands[name]; !exists {
			http.Error(w, "that hand is not raised", http.StatusNotFound)
			return
		}
		delete(entry.hands, name)
		if len(entry.hands) == 0 {
			delete(h.rooms, room)
		}
	}
	if err := h.saveLocked(); err != nil {
		http.Error(w, "could not save the raise-hand list", http.StatusInternalServerError)
		return
	}
	hands := h.listLocked(room)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "hands": hands, "count": len(hands)})
}

func (h *Hands) listLocked(room string) []RaisedHand {
	entry := h.rooms[room]
	if entry == nil {
		return []RaisedHand{}
	}
	hands := make([]RaisedHand, 0, len(entry.hands))
	for _, hand := range entry.hands {
		hands = append(hands, *hand)
	}
	sort.Slice(hands, func(i, j int) bool {
		if hands[i].At == hands[j].At {
			return hands[i].Name < hands[j].Name
		}
		return hands[i].At < hands[j].At
	})
	return hands
}
