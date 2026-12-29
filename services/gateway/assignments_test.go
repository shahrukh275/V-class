package main

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func homeworkRequest(t *testing.T, h http.Handler, method, path string, body any, teacher bool) *httptest.ResponseRecorder {
	t.Helper()
	return assessmentRequest(t, h, method, path, body, teacher)
}

func newAssignment(t *testing.T, h http.Handler, room, title string) string {
	t.Helper()
	rec := homeworkRequest(t, h, http.MethodPost, room, map[string]any{"title": title, "instructions": "সব প্রশ্নের উত্তর দাও"}, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("create: %d %s", rec.Code, rec.Body.String())
	}
	view := decodeView(t, rec)
	id, _ := view["id"].(string)
	if id == "" {
		t.Fatalf("no id in %v", view)
	}
	return id
}

func TestHomeworkIsSetAnsweredAndChecked(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/assignments/s_a_class1"
	id := newAssignment(t, h, room, "  অধ্যায় ৩ — ব্যায়াম  ")

	// the student sees what was set, and only that
	rec := homeworkRequest(t, h, http.MethodGet, room+"/open", nil, false)
	if rec.Code != http.StatusOK {
		t.Fatalf("open sheet: %d %s", rec.Code, rec.Body.String())
	}
	sheet := decodeView(t, rec)
	items := sheet["assignments"].([]any)
	if len(items) != 1 {
		t.Fatalf("one open assignment: %v", items)
	}
	item := items[0].(map[string]any)
	if item["title"] != "অধ্যায় ৩ — ব্যায়াম" {
		t.Fatalf("the title must be trimmed: %v", item)
	}
	if _, leaks := item["submissions"]; leaks {
		t.Fatalf("the student view must never carry answers: %v", item)
	}

	// an answer is a name and a text, nothing else
	if rec := homeworkRequest(t, h, http.MethodPost, room+"/"+id+"/submit", map[string]any{"name": " রহিম   আহমেদ ", "text": "উত্তর ১"}, false); rec.Code != http.StatusOK {
		t.Fatalf("submit: %d %s", rec.Code, rec.Body.String())
	}
	if rec := homeworkRequest(t, h, http.MethodPost, room+"/"+id+"/submit", map[string]any{"name": "রহিম আহমেদ", "text": "উত্তর ১, সংশোধিত"}, false); rec.Code != http.StatusOK {
		t.Fatalf("resubmit: %d %s", rec.Code, rec.Body.String())
	}

	rec = homeworkRequest(t, h, http.MethodGet, room, nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("teacher list: %d %s", rec.Code, rec.Body.String())
	}
	list := decodeView(t, rec)
	assignments := list["assignments"].([]any)
	entry := assignments[0].(map[string]any)
	subs := entry["submissions"].([]any)
	if len(subs) != 1 {
		t.Fatalf("a second answer from the same name must replace, not duplicate: %v", subs)
	}
	answer := subs[0].(map[string]any)
	if answer["text"] != "উত্তর ১, সংশোধিত" || answer["checked"] != false {
		t.Fatalf("unexpected submission: %v", answer)
	}

	if rec := homeworkRequest(t, h, http.MethodPost, room+"/"+id+"/check", map[string]any{"name": "রহিম আহমেদ", "checked": true}, true); rec.Code != http.StatusOK {
		t.Fatalf("check: %d %s", rec.Code, rec.Body.String())
	}

	// the CSV is the teacher's copy
	rec = homeworkRequest(t, h, http.MethodGet, room+"/"+id+"/csv", nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("csv: %d %s", rec.Code, rec.Body.String())
	}
	rows, err := csv.NewReader(strings.NewReader(rec.Body.String())).ReadAll()
	if err != nil || len(rows) != 2 {
		t.Fatalf("csv rows: %v %v", rows, err)
	}
	if rows[1][2] != "রহিম আহমেদ" || rows[1][3] != "true" || rows[1][5] != "উত্তর ১, সংশোধিত" {
		t.Fatalf("csv row: %v", rows[1])
	}
}

func TestHomeworkRefusesBadInput(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/assignments/s_a_class2"

	if rec := homeworkRequest(t, h, http.MethodPost, room, map[string]any{"title": "   "}, true); rec.Code != http.StatusBadRequest {
		t.Fatalf("a blank title must be refused: %d", rec.Code)
	}
	if rec := homeworkRequest(t, h, http.MethodPost, room, map[string]any{"title": strings.Repeat("ক", 121)}, true); rec.Code != http.StatusBadRequest {
		t.Fatalf("an over-long title must be refused: %d", rec.Code)
	}
	if rec := homeworkRequest(t, h, http.MethodPost, room, map[string]any{"title": "ok", "instructions": strings.Repeat("ক", 2001)}, true); rec.Code != http.StatusBadRequest {
		t.Fatalf("over-long instructions must be refused: %d", rec.Code)
	}

	id := newAssignment(t, h, room, "শ্রেণির কাজ")
	if rec := homeworkRequest(t, h, http.MethodPost, room+"/"+id+"/submit", map[string]any{"name": "", "text": "x"}, false); rec.Code != http.StatusBadRequest {
		t.Fatalf("an answer needs a name: %d", rec.Code)
	}
	if rec := homeworkRequest(t, h, http.MethodPost, room+"/"+id+"/submit", map[string]any{"name": "Rima", "text": "   "}, false); rec.Code != http.StatusBadRequest {
		t.Fatalf("a blank answer must be refused: %d", rec.Code)
	}
	if rec := homeworkRequest(t, h, http.MethodPost, room+"/"+id+"/submit", map[string]any{"name": "Rima", "text": strings.Repeat("ক", 4001)}, false); rec.Code != http.StatusBadRequest {
		t.Fatalf("an over-long answer must be refused: %d", rec.Code)
	}
	if rec := homeworkRequest(t, h, http.MethodPost, room+"/missing/submit", map[string]any{"name": "Rima", "text": "x"}, false); rec.Code != http.StatusNotFound {
		t.Fatalf("an unknown assignment must be a 404: %d", rec.Code)
	}
}

func TestHomeworkDeadlineAndClose(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/assignments/s_a_class3"

	// a deadline in the past refuses an answer rather than quietly accepting it
	rec := homeworkRequest(t, h, http.MethodPost, room, map[string]any{"title": "আগের কাজ", "dueAt": 1}, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("create: %d %s", rec.Code, rec.Body.String())
	}
	late := decodeView(t, rec)["id"].(string)
	if rec := homeworkRequest(t, h, http.MethodPost, room+"/"+late+"/submit", map[string]any{"name": "Rima", "text": "দেরি"}, false); rec.Code != http.StatusConflict {
		t.Fatalf("a past deadline must be a 409: %d", rec.Code)
	}

	id := newAssignment(t, h, room, "আজকের কাজ")
	homeworkRequest(t, h, http.MethodPost, room+"/"+id+"/submit", map[string]any{"name": "Rima", "text": "উত্তর"}, false)
	if rec := homeworkRequest(t, h, http.MethodDelete, room+"/"+id, nil, true); rec.Code != http.StatusOK {
		t.Fatalf("close: %d %s", rec.Code, rec.Body.String())
	}
	if rec := homeworkRequest(t, h, http.MethodPost, room+"/"+id+"/submit", map[string]any{"name": "Karim", "text": "উত্তর"}, false); rec.Code != http.StatusConflict {
		t.Fatalf("a closed assignment must be a 409: %d", rec.Code)
	}
	// the papers already handed in stay readable after the close
	rec = homeworkRequest(t, h, http.MethodGet, room, nil, true)
	entry := decodeView(t, rec)["assignments"].([]any)[1].(map[string]any)
	if len(entry["submissions"].([]any)) != 1 || entry["closed"] != true {
		t.Fatalf("a closed assignment keeps its answers: %v", entry)
	}
	if rec := homeworkRequest(t, h, http.MethodGet, room+"/open", nil, false); len(decodeView(t, rec)["assignments"].([]any)) != 0 {
		t.Fatalf("a closed assignment must leave the student sheet: %s", rec.Body.String())
	}
}

func TestHomeworkNeedsTeacherForEveryTeacherRoute(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/assignments/s_a_class4"
	id := newAssignment(t, h, room, "কাজ")

	cases := []struct{ method, path string }{
		{http.MethodGet, room},
		{http.MethodPost, room},
		{http.MethodDelete, room + "/" + id},
		{http.MethodPost, room + "/" + id + "/check"},
		{http.MethodGet, room + "/" + id + "/csv"},
	}
	for _, c := range cases {
		var body any
		if c.path == room+"/"+id+"/check" {
			body = map[string]any{"name": "Rima", "checked": true}
		}
		if rec := homeworkRequest(t, h, c.method, c.path, body, false); rec.Code != http.StatusUnauthorized {
			t.Fatalf("%s %s without a teacher token: %d", c.method, c.path, rec.Code)
		}
	}
	// the student sheet stays public: the room is the credential
	if rec := homeworkRequest(t, h, http.MethodGet, room+"/open", nil, false); rec.Code != http.StatusOK {
		t.Fatalf("the open sheet must stay readable for a student: %d", rec.Code)
	}
}

func TestHomeworkSnapshotSurvivesARestart(t *testing.T) {
	dir := t.TempDir()
	first, err := NewHomeworkAt(dir)
	if err != nil {
		t.Fatal(err)
	}
	authorize := func(req *http.Request) bool { return req.Header.Get(teacherHeader) == "teacher-a" }
	storeRequest := func(method, path string, body any) *httptest.ResponseRecorder {
		t.Helper()
		var raw []byte
		if body != nil {
			raw, _ = json.Marshal(body)
		}
		req := httptest.NewRequest(method, path, bytes.NewReader(raw))
		req.Header.Set(teacherHeader, "teacher-a")
		rec := httptest.NewRecorder()
		first.ServeHTTP(rec, req, authorize)
		return rec
	}

	room := "/api/gateway/assignments/s_a_class5"
	rec := storeRequest(http.MethodPost, room, map[string]any{"title": "গণিত — অনুশীলনী ৩"})
	if rec.Code != http.StatusOK {
		t.Fatalf("create: %d %s", rec.Code, rec.Body.String())
	}
	id := decodeView(t, rec)["id"].(string)
	if rec := storeRequest(http.MethodPost, room+"/"+id+"/submit", map[string]any{"name": "রহিম", "text": "১। ৫"}); rec.Code != http.StatusOK {
		t.Fatalf("submit: %d %s", rec.Code, rec.Body.String())
	}

	second, err := NewHomeworkAt(dir)
	if err != nil {
		t.Fatalf("reload: %v", err)
	}
	if len(second.rooms["s_a_class5"]) != 1 {
		t.Fatalf("the assignment did not survive: %v", second.rooms)
	}
	entry := second.rooms["s_a_class5"][0]
	if entry.Title != "গণিত — অনুশীলনী ৩" || len(entry.Submissions) != 1 || entry.Submissions[0].Name != "রহিম" {
		t.Fatalf("unexpected reloaded entry: %+v", entry)
	}
}

func TestHomeworkRefusesACorruptSnapshot(t *testing.T) {
	dir := t.TempDir()
	write := func(body string) {
		if err := os.WriteFile(filepath.Join(dir, "assignments.json"), []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	write(`{"schema":2,"rooms":{}}`)
	if _, err := NewHomeworkAt(dir); err == nil {
		t.Fatal("an unknown schema must be refused")
	}
	write(`{"schema":1,"rooms":{"s_a_x":[{"id":"a1","title":""}]}}`)
	if _, err := NewHomeworkAt(dir); err == nil {
		t.Fatal("an assignment without a title must be refused")
	}
	write(`{"schema":1,"rooms":{"ok":[{"id":"a1","title":"fine","submissions":[{"name":"  ","text":"x"}]}]}}`)
	if _, err := NewHomeworkAt(dir); err == nil {
		t.Fatal("a submission without a name must be refused")
	}
	write(`{"schema":1,"rooms":{"ok":[{"id":"a1","title":"fine","submissions":[{"name":"Rima","text":"ok"}]}]}}`)
	if _, err := NewHomeworkAt(dir); err != nil {
		t.Fatalf("a valid snapshot must load: %v", err)
	}
}

// the JSON shape a student posts must be exactly the documented one
func TestHomeworkRejectsNonJSON(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/assignments/s_a_class6"
	req := httptest.NewRequest(http.MethodPost, room, strings.NewReader("title=x"))
	req.Header.Set(teacherHeader, "teacher-a")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("a form body must be refused: %d %s", rec.Code, rec.Body.String())
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err == nil {
		t.Fatalf("an error must not be JSON: %v", body)
	}
}
