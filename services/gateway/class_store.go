package main

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

/**
 * One saved classroom per room, kept by the gateway itself (ADR-131), so a lesson written on a laptop can be opened
 * on the classroom PC. It is not a live sync and not a second copy of the boards: it holds exactly the document the
 * Lesson menu writes to a file (`{app:'v-class', version:1, exportedAt, sessions[]}`), and a teacher puts it there on
 * purpose. The room is the key, the teacher token is the only credential, and `--data` makes it survive a restart.
 */

/** A class book is a lesson file, not a video: 8 MB holds hundreds of boards and keeps one upload from filling a disk. */
const classStoreMaxBytes = 8 << 20

type savedClass struct {
	body     []byte
	savedAt  int64
	sessions int
}

type ClassStore struct {
	mu    sync.Mutex
	rooms map[string]*savedClass
	dir   string
	now   func() time.Time
	max   int64
}

/** Where a class book is kept: its own directory, so a room name never collides with assessment.json or roster.json. */
func classStoreDir(dataDir string) string {
	if dataDir == "" {
		return ""
	}
	dir := filepath.Join(dataDir, "store")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return ""
	}
	return dir
}

func NewClassStoreAt(dir string) *ClassStore {
	s := &ClassStore{rooms: map[string]*savedClass{}, dir: dir, now: time.Now, max: classStoreMaxBytes}
	if dir != "" {
		s.load()
	}
	return s
}

func classStorePath(path string) (room string, ok bool) {
	rest := strings.TrimPrefix(path, "/api/gateway/store/")
	if rest == path || rest == "" {
		return "", false
	}
	room = strings.Trim(strings.Split(strings.Trim(rest, "/"), "/")[0], " ")
	if !validRoom(room) {
		return "", false
	}
	return room, true
}

/** Read the shape of a class book; a document that is not one is refused before it can be stored. */
func classDocument(body []byte) (sessions int, exportedAt int64, err error) {
	var doc struct {
		App        string            `json:"app"`
		Version    int               `json:"version"`
		ExportedAt int64             `json:"exportedAt"`
		Sessions   []json.RawMessage `json:"sessions"`
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		return 0, 0, errors.New("the body is not a V-Class class book · এটি V-Class এর ক্লাস ফাইল নয়")
	}
	if doc.App != "v-class" || doc.Version != 1 || doc.Sessions == nil {
		return 0, 0, errors.New("the body is not a V-Class class book · এটি V-Class এর ক্লাস ফাইল নয়")
	}
	return len(doc.Sessions), doc.ExportedAt, nil
}

func (s *ClassStore) Save(room string, body []byte) (*savedClass, error) {
	if int64(len(body)) > s.max {
		return nil, errors.New("the class book is too large · ক্লাস ফাইলটি বড়")
	}
	sessions, _, err := classDocument(body)
	if err != nil {
		return nil, err
	}
	saved := &savedClass{body: append([]byte(nil), body...), savedAt: s.now().Unix(), sessions: sessions}
	s.mu.Lock()
	s.rooms[room] = saved
	dir := s.dir
	s.mu.Unlock()
	if dir != "" {
		if err := writeFileAtomic(filepath.Join(dir, room+".json"), saved.body, 0o600); err != nil {
			// the book is in memory either way: a read-only data directory must not fail the teacher's save twice
			return saved, nil
		}
	}
	return saved, nil
}

func (s *ClassStore) Read(room string) (*savedClass, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	saved, ok := s.rooms[room]
	return saved, ok
}

func (s *ClassStore) Forget(room string) bool {
	s.mu.Lock()
	_, had := s.rooms[room]
	delete(s.rooms, room)
	dir := s.dir
	s.mu.Unlock()
	if had && dir != "" {
		if err := os.Remove(filepath.Join(dir, room+".json")); err != nil && !os.IsNotExist(err) {
			return had
		}
	}
	return had
}

func (s *ClassStore) load() {
	entries, err := os.ReadDir(s.dir)
	if err != nil {
		return
	}
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasSuffix(name, ".json") {
			continue
		}
		room := strings.TrimSuffix(name, ".json")
		if !validRoom(room) {
			continue
		}
		body, err := os.ReadFile(filepath.Join(s.dir, name))
		if err != nil {
			continue
		}
		sessions, _, err := classDocument(body)
		if err != nil {
			// a file that is not a class book is left alone rather than deleted: it is someone's data
			continue
		}
		info, _ := entry.Info()
		savedAt := s.now().Unix()
		if info != nil {
			savedAt = info.ModTime().Unix()
		}
		s.rooms[room] = &savedClass{body: body, savedAt: savedAt, sessions: sessions}
	}
}

func (s *ClassStore) ServeHTTP(w http.ResponseWriter, req *http.Request, authorized func(*http.Request) bool) {
	room, ok := classStorePath(req.URL.Path)
	if !ok {
		http.NotFound(w, req)
		return
	}
	if !authorized(req) {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "the teacher token is needed for the class book · শিক্ষকের টোকেন লাগবে"})
		return
	}
	switch req.Method {
	case http.MethodGet:
		saved, ok := s.Read(room)
		if !ok {
			writeJSON(w, http.StatusNotFound, map[string]any{"error": "no class book on this server · এই সার্ভারে ক্লাস ফাইল নেই"})
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(saved.body)
	case http.MethodPut, http.MethodPost:
		body, err := io.ReadAll(io.LimitReader(req.Body, s.max+1))
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "the upload was cut short"})
			return
		}
		saved, err := s.Save(room, body)
		if err != nil {
			status := http.StatusBadRequest
			if int64(len(body)) > s.max {
				status = http.StatusRequestEntityTooLarge
			}
			writeJSON(w, status, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "room": room, "savedAt": saved.savedAt, "sessions": saved.sessions, "bytes": len(saved.body)})
	case http.MethodDelete:
		if !s.Forget(room) {
			writeJSON(w, http.StatusNotFound, map[string]any{"error": "no class book on this server · এই সার্ভারে ক্লাস ফাইল নেই"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "room": room})
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}
