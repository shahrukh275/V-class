package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

// A class book is the document the Lesson menu writes: app, version, exportedAt and the sessions.
func classBook(t *testing.T, sessions int) []byte {
	t.Helper()
	list := make([]map[string]any, 0, sessions)
	for i := 0; i < sessions; i++ {
		list = append(list, map[string]any{
			"id":        "lesson-" + string(rune('a'+i)),
			"title":     "ভগ্নাংশ · fractions",
			"updatedAt": 1,
			"snapshot":  map[string]any{"objects": []any{}, "lang": "bn", "avatar": map[string]any{}, "writing": map[string]any{}},
		})
	}
	raw, err := json.Marshal(map[string]any{"app": "v-class", "version": 1, "exportedAt": 1700000000000, "sessions": list})
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return raw
}

func classRequest(t *testing.T, h http.Handler, method, path string, body []byte, teacher bool) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, bytes.NewReader(body))
	if teacher {
		req.Header.Set(teacherHeader, "teacher-a")
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestClassStoreSavesReadsAndForgets(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	book := classBook(t, 2)

	// a student (no teacher token) can neither read nor write the teacher's own lesson
	if rec := classRequest(t, h, http.MethodPut, "/api/gateway/store/room1", book, false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("a write without the teacher token answered %d", rec.Code)
	}
	if rec := classRequest(t, h, http.MethodGet, "/api/gateway/store/room1", nil, false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("a read without the teacher token answered %d", rec.Code)
	}

	rec := classRequest(t, h, http.MethodPut, "/api/gateway/store/room1", book, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("save answered %d: %s", rec.Code, rec.Body.String())
	}
	var saved struct {
		OK       bool  `json:"ok"`
		Sessions int   `json:"sessions"`
		Bytes    int   `json:"bytes"`
		SavedAt  int64 `json:"savedAt"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &saved); err != nil {
		t.Fatalf("save body: %v", err)
	}
	if !saved.OK || saved.Sessions != 2 || saved.Bytes != len(book) || saved.SavedAt == 0 {
		t.Fatalf("save answered %+v", saved)
	}

	read := classRequest(t, h, http.MethodGet, "/api/gateway/store/room1", nil, true)
	if read.Code != http.StatusOK {
		t.Fatalf("read answered %d", read.Code)
	}
	// the body is the book itself, so the client can hand it straight to the restore path
	if !bytes.Equal(read.Body.Bytes(), book) {
		t.Fatalf("read the wrong book")
	}

	if rec := classRequest(t, h, http.MethodDelete, "/api/gateway/store/room1", nil, true); rec.Code != http.StatusOK {
		t.Fatalf("delete answered %d", rec.Code)
	}
	if rec := classRequest(t, h, http.MethodGet, "/api/gateway/store/room1", nil, true); rec.Code != http.StatusNotFound {
		t.Fatalf("a forgotten book still answered %d", rec.Code)
	}
	if rec := classRequest(t, h, http.MethodDelete, "/api/gateway/store/room1", nil, true); rec.Code != http.StatusNotFound {
		t.Fatalf("deleting a missing book answered %d", rec.Code)
	}
}

func TestClassStoreRefusesWhatIsNotAClassBook(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	for _, body := range []string{
		`{"app":"other","version":1,"sessions":[]}`,
		`{"app":"v-class","version":2,"sessions":[]}`,
		`{"app":"v-class","version":1}`,
		`not json at all`,
	} {
		if rec := classRequest(t, h, http.MethodPut, "/api/gateway/store/room1", []byte(body), true); rec.Code != http.StatusBadRequest {
			t.Fatalf("%s answered %d", body, rec.Code)
		}
	}
	if rec := classRequest(t, h, http.MethodGet, "/api/gateway/store/room1", nil, true); rec.Code != http.StatusNotFound {
		t.Fatalf("a refused book was stored anyway")
	}
}

func TestClassStoreKeepsARoomPerRoomAndSurvivesARestart(t *testing.T) {
	dir := t.TempDir()
	store := NewClassStoreAt(classStoreDir(dir))
	for _, body := range [][]byte{classBook(t, 1), classBook(t, 3)} {
		if _, err := store.Save([]string{"room1", "room2"}[map[bool]int{true: 0, false: 1}[len(body) < 400]], body); err != nil {
			t.Fatalf("save: %v", err)
		}
	}
	room1, ok := store.Read("room1")
	if !ok || room1.sessions != 1 {
		t.Fatalf("room1 read %+v ok=%v", room1, ok)
	}
	room2, ok := store.Read("room2")
	if !ok || room2.sessions != 3 {
		t.Fatalf("room2 read %+v ok=%v", room2, ok)
	}
	// a second process over the same directory finds both books, so a gateway restart keeps the lessons
	again := NewClassStoreAt(classStoreDir(dir))
	if restored, ok := again.Read("room2"); !ok || restored.sessions != 3 {
		t.Fatalf("the book did not survive a restart: %+v ok=%v", restored, ok)
	}
	if _, err := os.Stat(filepath.Join(classStoreDir(dir), "room2.json")); err != nil {
		t.Fatalf("the book is not on disk: %v", err)
	}
}

func TestClassStoreRefusesAnOversizedBook(t *testing.T) {
	store := NewClassStoreAt("")
	huge := make([]byte, classStoreMaxBytes+10)
	store.max = classStoreMaxBytes
	if _, err := store.Save("room1", classBook(t, 1)); err != nil {
		t.Fatalf("a normal book was refused: %v", err)
	}
	if _, err := store.Save("room1", huge); err == nil {
		t.Fatalf("an oversized upload was accepted")
	}
}

func TestClassStorePath(t *testing.T) {
	for _, good := range []string{"/api/gateway/store/room1", "/api/gateway/store/s_a_abc/extra"} {
		if _, ok := classStorePath(good); !ok {
			t.Fatalf("%s should be a store path", good)
		}
	}
	for _, bad := range []string{"/api/gateway/store", "/api/gateway/store/", "/api/gateway/store/a b", "/api/gateway/anything"} {
		if _, ok := classStorePath(bad); ok {
			t.Fatalf("%s should not be a store path", bad)
		}
	}
}
