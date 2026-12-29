package main

import (
	"encoding/csv"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func registerRequest(t *testing.T, h http.Handler, method, path string, body any, teacher bool) *httptest.ResponseRecorder {
	t.Helper()
	return assessmentRequest(t, h, method, path, body, teacher)
}

func TestRegisterCheckInAndRoll(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/attendance/s_a_room1"

	if rec := registerRequest(t, h, http.MethodPost, room, nil, true); rec.Code != http.StatusOK {
		t.Fatalf("open: %d %s", rec.Code, rec.Body.String())
	}
	if rec := registerRequest(t, h, http.MethodPost, room+"/present", map[string]any{"name": "  রহিম   আহমেদ "}, false); rec.Code != http.StatusOK {
		t.Fatalf("check-in: %d %s", rec.Code, rec.Body.String())
	}
	if rec := registerRequest(t, h, http.MethodPost, room+"/present", map[string]any{"name": "রহিম আহমেদ"}, false); rec.Code != http.StatusOK {
		t.Fatalf("second check-in: %d %s", rec.Code, rec.Body.String())
	}
	rec := registerRequest(t, h, http.MethodGet, room, nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("roll: %d %s", rec.Code, rec.Body.String())
	}
	view := decodeView(t, rec)
	students := view["students"].([]any)
	if len(students) != 1 {
		t.Fatalf("a repeated check-in must not add a second row: %v", students)
	}
	row := students[0].(map[string]any)
	if row["name"] != "রহিম আহমেদ" || row["present"] != true || row["checked"] != false {
		t.Fatalf("unexpected row: %v", row)
	}
	if view["present"].(float64) != 1 || view["open"] != true {
		t.Fatalf("unexpected summary: %v", view)
	}
}

func TestRegisterRefusesCheckInWhenClosed(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/attendance/s_a_room2"
	registerRequest(t, h, http.MethodPost, room, nil, true)
	registerRequest(t, h, http.MethodDelete, room, nil, true)
	rec := registerRequest(t, h, http.MethodPost, room+"/present", map[string]any{"name": "Karim"}, false)
	if rec.Code != http.StatusConflict {
		t.Fatalf("closed register must refuse a check-in: %d %s", rec.Code, rec.Body.String())
	}
}

func TestRegisterStatusIsPublicButTheRollIsNot(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/attendance/s_a_room8"
	registerRequest(t, h, http.MethodPost, room, nil, true)
	registerRequest(t, h, http.MethodPost, room+"/present", map[string]any{"name": "Rima"}, false)

	rec := registerRequest(t, h, http.MethodGet, room+"/status", nil, false)
	if rec.Code != http.StatusOK {
		t.Fatalf("status: %d %s", rec.Code, rec.Body.String())
	}
	status := decodeView(t, rec)
	if status["open"] != true || status["present"].(float64) != 1 {
		t.Fatalf("status body: %v", status)
	}
	if _, leaks := status["students"]; leaks {
		t.Fatalf("the public status must not carry names: %v", status)
	}
	if _, leaks := status["room"]; leaks {
		t.Fatalf("the public status must not carry the roll view: %v", status)
	}
}

func TestRegisterNeedsTeacherForTheSheet(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/attendance/s_a_room3"
	for _, path := range []string{room, room + "/csv"} {
		if rec := registerRequest(t, h, http.MethodGet, path, nil, false); rec.Code != http.StatusUnauthorized {
			t.Fatalf("%s without a teacher token: %d", path, rec.Code)
		}
	}
	if rec := registerRequest(t, h, http.MethodPost, room, nil, false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("opening the register without a teacher token: %d", rec.Code)
	}
	if rec := registerRequest(t, h, http.MethodPost, room+"/mark", map[string]any{"name": "Karim", "present": false}, false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("marking without a teacher token: %d", rec.Code)
	}
}

func TestRegisterMarkAddsAnAbsentStudent(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/attendance/s_a_room4"
	registerRequest(t, h, http.MethodPost, room, nil, true)
	registerRequest(t, h, http.MethodPost, room+"/present", map[string]any{"name": "Rahim"}, false)

	rec := registerRequest(t, h, http.MethodPost, room+"/mark", map[string]any{"name": "করিম", "present": false}, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("mark: %d %s", rec.Code, rec.Body.String())
	}
	view := decodeView(t, rec)
	if view["present"].(float64) != 1 {
		t.Fatalf("one present of two: %v", view)
	}
	var karim map[string]any
	for _, raw := range view["students"].([]any) {
		row := raw.(map[string]any)
		if row["name"] == "করিম" {
			karim = row
		}
	}
	if karim == nil || karim["present"] != false || karim["checked"] != true || karim["firstAt"].(float64) != 0 {
		t.Fatalf("an absent student marked by name: %v", karim)
	}
}

func TestRegisterRejectsABlankName(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/attendance/s_a_room5"
	registerRequest(t, h, http.MethodPost, room, nil, true)
	if rec := registerRequest(t, h, http.MethodPost, room+"/present", map[string]any{"name": "   "}, false); rec.Code != http.StatusBadRequest {
		t.Fatalf("blank name: %d", rec.Code)
	}
	if rec := registerRequest(t, h, http.MethodPost, room+"/present", map[string]any{"name": "Karim"}, false); rec.Code != http.StatusOK {
		t.Fatalf("valid name after a blank one: %d", rec.Code)
	}
}

func TestRegisterCsv(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/attendance/s_a_room6"
	registerRequest(t, h, http.MethodPost, room, nil, true)
	registerRequest(t, h, http.MethodPost, room+"/present", map[string]any{"name": "Zara"}, false)
	registerRequest(t, h, http.MethodPost, room+"/mark", map[string]any{"name": "Ali", "present": false}, true)

	rec := registerRequest(t, h, http.MethodGet, room+"/csv", nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("csv: %d %s", rec.Code, rec.Body.String())
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "text/csv") {
		t.Fatalf("content type: %q", ct)
	}
	if cd := rec.Header().Get("Content-Disposition"); !strings.Contains(cd, "attendance-s_a_room6.csv") {
		t.Fatalf("content disposition: %q", cd)
	}
	rows, err := csv.NewReader(strings.NewReader(rec.Body.String())).ReadAll()
	if err != nil {
		t.Fatalf("parse csv: %v", err)
	}
	if len(rows) != 3 {
		t.Fatalf("header plus two students: %v", rows)
	}
	if rows[0][1] != "student" || rows[0][2] != "present" {
		t.Fatalf("header: %v", rows[0])
	}
	if rows[1][1] != "Ali" || rows[1][2] != "false" || rows[1][3] != "true" {
		t.Fatalf("absent row: %v", rows[1])
	}
	if rows[2][1] != "Zara" || rows[2][2] != "true" || rows[2][4] == "" {
		t.Fatalf("present row: %v", rows[2])
	}
}

func TestRegisterSurvivesARestart(t *testing.T) {
	dir := t.TempDir()
	first, err := NewRegisterAt(dir)
	if err != nil {
		t.Fatalf("NewRegisterAt: %v", err)
	}
	authorized := func(*http.Request) bool { return true }
	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { first.ServeHTTP(w, r, authorized) })
	room := "/api/gateway/attendance/s_a_room7"
	registerRequest(t, h, http.MethodPost, room, nil, true)
	registerRequest(t, h, http.MethodPost, room+"/present", map[string]any{"name": "Nadia"}, false)
	registerRequest(t, h, http.MethodPost, room+"/mark", map[string]any{"name": "Sami", "present": false}, true)

	if _, err := os.Stat(filepath.Join(dir, "attendance.json")); err != nil {
		t.Fatalf("snapshot not written: %v", err)
	}
	second, err := NewRegisterAt(dir)
	if err != nil {
		t.Fatalf("reload: %v", err)
	}
	rec := httptest.NewRequest(http.MethodGet, room, nil)
	rec.Header.Set(teacherHeader, "teacher-a")
	out := httptest.NewRecorder()
	second.ServeHTTP(out, rec, func(*http.Request) bool { return true })
	view := decodeView(t, out)
	if view["open"] != true {
		t.Fatalf("register must reopen open: %v", view)
	}
	if len(view["students"].([]any)) != 2 || view["present"].(float64) != 1 {
		t.Fatalf("students after a restart: %v", view)
	}
}

func TestRegisterRefusesACorruptSnapshot(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "attendance.json"), []byte(`{"schema":1,"rooms":{"ok":{"students":[{"name":""}]}}}`), 0o600); err != nil {
		t.Fatalf("write: %v", err)
	}
	if _, err := NewRegisterAt(dir); err == nil {
		t.Fatalf("a nameless row must be refused, not loaded")
	}
}

func decodeView(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var view map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &view); err != nil {
		t.Fatalf("decode: %v (%s)", err, rec.Body.String())
	}
	return view
}
