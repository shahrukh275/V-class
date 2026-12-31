package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func assessmentRequest(t *testing.T, h http.Handler, method, path string, body any, teacher bool) *httptest.ResponseRecorder {
	t.Helper()
	var raw []byte
	if body != nil {
		var err error
		raw, err = json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, bytes.NewReader(raw))
	if teacher {
		req.Header.Set(teacherHeader, "teacher-a")
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestAssessmentPublishAnswerAndResults(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	quiz := map[string]any{
		"title": "ভগ্নাংশ · fractions",
		"mode":  "quiz",
		"questions": []map[string]any{{
			"prompt":  "১/২ + ১/২ = ?",
			"options": []string{"১", "২", "৩"},
			"answer":  0,
		}},
	}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-1", quiz, false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("publish without token: %d", rec.Code)
	}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-1", quiz, true); rec.Code != http.StatusOK {
		t.Fatalf("publish: %d %s", rec.Code, rec.Body.String())
	}

	active := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/room-1", nil, false)
	if active.Code != http.StatusOK {
		t.Fatalf("active: %d", active.Code)
	}
	var public struct {
		Quiz struct {
			ID        string `json:"id"`
			Questions []struct {
				ID      string   `json:"id"`
				Prompt  string   `json:"prompt"`
				Options []string `json:"options"`
				Answer  *int     `json:"answer"`
			} `json:"questions"`
		} `json:"quiz"`
	}
	if err := json.Unmarshal(active.Body.Bytes(), &public); err != nil {
		t.Fatalf("active json: %v", err)
	}
	if public.Quiz.ID == "" || len(public.Quiz.Questions) != 1 || public.Quiz.Questions[0].Answer != nil {
		t.Fatalf("public quiz leaked the answer or lost the question: %s", active.Body.String())
	}
	question := public.Quiz.Questions[0].ID

	answer := map[string]any{"student": "Rahim", "question": question, "choice": 0}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-1/answer", answer, false); rec.Code != http.StatusOK {
		t.Fatalf("answer: %d %s", rec.Code, rec.Body.String())
	}
	if rec := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/room-1/results", nil, false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("results without token: %d", rec.Code)
	}
	results := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/room-1/results", nil, true)
	if results.Code != http.StatusOK {
		t.Fatalf("results: %d %s", results.Code, results.Body.String())
	}
	var report struct {
		Correct int `json:"correct"`
		Total   int `json:"total"`
	}
	if err := json.Unmarshal(results.Body.Bytes(), &report); err != nil {
		t.Fatalf("results json: %v", err)
	}
	if report.Correct != 1 || report.Total != 1 {
		t.Fatalf("report=%+v body=%s", report, results.Body.String())
	}

	if rec := assessmentRequest(t, h, http.MethodDelete, "/api/gateway/assessment/room-1", nil, true); rec.Code != http.StatusOK {
		t.Fatalf("close: %d", rec.Code)
	}
	if rec := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/room-1", nil, false); rec.Code != http.StatusNotFound {
		t.Fatalf("active after close: %d", rec.Code)
	}
}

func TestAssessmentAuditTrailIsHashChainedAndTeacherOnly(t *testing.T) {
	dir := t.TempDir()
	store, err := NewAssessmentAt(dir)
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	authorized := func(r *http.Request) bool { return r.Header.Get(teacherHeader) == "teacher-a" }
	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { store.ServeHTTP(w, r, authorized) })
	quiz := map[string]any{
		"title": "audit",
		"mode":  "quiz",
		"questions": []map[string]any{{
			"prompt":  "2 + 2?",
			"options": []string{"4", "5"},
			"answer":  0,
		}},
	}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-audit", quiz, true); rec.Code != http.StatusOK {
		t.Fatalf("publish: %d %s", rec.Code, rec.Body.String())
	}
	active := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/room-audit", nil, false)
	var public struct {
		Quiz struct {
			Questions []struct {
				ID string `json:"id"`
			} `json:"questions"`
		} `json:"quiz"`
	}
	if err := json.Unmarshal(active.Body.Bytes(), &public); err != nil || len(public.Quiz.Questions) != 1 {
		t.Fatalf("active: %v %s", err, active.Body.String())
	}
	answer := map[string]any{"student": "Rahim", "question": public.Quiz.Questions[0].ID, "choice": 0}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-audit/answer", answer, false); rec.Code != http.StatusOK {
		t.Fatalf("answer: %d %s", rec.Code, rec.Body.String())
	}
	if rec := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/room-audit/audit", nil, false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("audit without token: %d", rec.Code)
	}
	rec := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/room-audit/audit", nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("audit: %d %s", rec.Code, rec.Body.String())
	}
	var trail struct {
		Entries []AuditEntry `json:"entries"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &trail); err != nil {
		t.Fatalf("audit json: %v", err)
	}
	if len(trail.Entries) != 2 || trail.Entries[0].Event != "publish" || trail.Entries[1].Event != "answer" || trail.Entries[1].Actor != "Rahim" {
		t.Fatalf("audit entries: %+v", trail.Entries)
	}
	previous := ""
	for _, entry := range trail.Entries {
		if entry.Prev != previous || entry.Hash != auditHash(entry) {
			t.Fatalf("broken chain: %+v", entry)
		}
		previous = entry.Hash
	}
}

func TestAssessmentAuditTamperingIsRefusedOnReload(t *testing.T) {
	dir := t.TempDir()
	store, err := NewAssessmentAt(dir)
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	if err := store.record("room-tamper", "publish", "teacher", "quiz=q1"); err != nil {
		t.Fatal(err)
	}
	path := auditPath(dir)
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var entry AuditEntry
	if err := json.Unmarshal(bytes.SplitN(raw, []byte("\n"), 2)[0], &entry); err != nil {
		t.Fatal(err)
	}
	entry.Detail = "quiz=changed"
	changed, _ := json.Marshal(entry)
	if err := os.WriteFile(path, append(changed, '\n'), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := NewAssessmentAt(dir); err == nil {
		t.Fatal("tampered audit was accepted")
	}
}

func TestAssessmentRejectsBadPapers(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	bad := map[string]any{
		"title": "bad",
		"mode":  "quiz",
		"questions": []map[string]any{{
			"prompt":  "?",
			"options": []string{"only"},
			"answer":  0,
		}},
	}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-2", bad, true); rec.Code != http.StatusBadRequest {
		t.Fatalf("one option accepted: %d", rec.Code)
	}
	if rec := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/../etc", nil, false); rec.Code != http.StatusNotFound {
		t.Fatalf("path traversal: %d", rec.Code)
	}
}
func TestExamAnswersNeedTheCameraFlag(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	quiz := map[string]any{
		"title": "exam",
		"mode":  "exam",
		"questions": []map[string]any{{
			"prompt":  "?",
			"options": []string{"a", "b"},
			"answer":  0,
		}},
	}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-exam", quiz, true); rec.Code != http.StatusOK {
		t.Fatalf("publish exam: %d %s", rec.Code, rec.Body.String())
	}
	active := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/room-exam", nil, false)
	var public struct {
		Quiz struct {
			Questions []struct {
				ID string `json:"id"`
			} `json:"questions"`
		} `json:"quiz"`
	}
	if err := json.Unmarshal(active.Body.Bytes(), &public); err != nil {
		t.Fatal(err)
	}
	question := public.Quiz.Questions[0].ID
	answer := map[string]any{"student": "Rahim", "question": question, "choice": 0}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-exam/answer", answer, false); rec.Code != http.StatusBadRequest {
		t.Fatalf("exam answer without camera: %d", rec.Code)
	}
	answer["camera"] = true
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-exam/answer", answer, false); rec.Code != http.StatusOK {
		t.Fatalf("exam answer with camera: %d %s", rec.Code, rec.Body.String())
	}
}

func TestAssessmentSurvivesGatewayRestart(t *testing.T) {
	dir := t.TempDir()
	first, err := NewAssessmentAt(dir)
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	authorized := func(*http.Request) bool { return true }
	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { first.ServeHTTP(w, r, authorized) })
	quiz := map[string]any{
		"title": "restart",
		"mode":  "quiz",
		"questions": []map[string]any{{
			"prompt":  "2 + 2?",
			"options": []string{"4", "5"},
			"answer":  0,
		}},
	}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-persist", quiz, true); rec.Code != http.StatusOK {
		t.Fatalf("publish: %d %s", rec.Code, rec.Body.String())
	}
	active := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/room-persist", nil, false)
	var public struct {
		Quiz struct {
			Questions []struct {
				ID string `json:"id"`
			} `json:"questions"`
		} `json:"quiz"`
	}
	if err := json.Unmarshal(active.Body.Bytes(), &public); err != nil || len(public.Quiz.Questions) != 1 {
		t.Fatalf("active: %v %s", err, active.Body.String())
	}
	answer := map[string]any{"student": "Rahim", "question": public.Quiz.Questions[0].ID, "choice": 0}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-persist/answer", answer, false); rec.Code != http.StatusOK {
		t.Fatalf("answer: %d %s", rec.Code, rec.Body.String())
	}

	second, err := NewAssessmentAt(dir)
	if err != nil {
		t.Fatalf("reload store: %v", err)
	}
	h2 := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { second.ServeHTTP(w, r, authorized) })
	results := assessmentRequest(t, h2, http.MethodGet, "/api/gateway/assessment/room-persist/results", nil, true)
	var report struct {
		Correct int `json:"correct"`
		Total   int `json:"total"`
	}
	if err := json.Unmarshal(results.Body.Bytes(), &report); err != nil {
		t.Fatalf("results json: %v", err)
	}
	if results.Code != http.StatusOK || report.Correct != 1 || report.Total != 1 {
		t.Fatalf("after restart: %d %+v %s", results.Code, report, results.Body.String())
	}

	if rec := assessmentRequest(t, h2, http.MethodDelete, "/api/gateway/assessment/room-persist", nil, true); rec.Code != http.StatusOK {
		t.Fatalf("close: %d", rec.Code)
	}
	third, err := NewAssessmentAt(dir)
	if err != nil {
		t.Fatalf("reload after close: %v", err)
	}
	h3 := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { third.ServeHTTP(w, r, authorized) })
	if rec := assessmentRequest(t, h3, http.MethodGet, "/api/gateway/assessment/room-persist", nil, false); rec.Code != http.StatusNotFound {
		t.Fatalf("closed quiz came back after restart: %d", rec.Code)
	}
}

func TestAssessmentRejectsCorruptSnapshot(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "assessment.json"), []byte(`{"schema":2,"rooms":{}}`), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := NewAssessmentAt(dir); err == nil {
		t.Fatal("an unsupported snapshot was accepted")
	}
}

func TestAssessmentTimerRefusesLateAnswers(t *testing.T) {
	fixed := time.UnixMilli(1_800_000_000_000)
	a := NewAssessment()
	a.now = func() time.Time { return fixed }
	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		a.ServeHTTP(w, r, func(*http.Request) bool { return true })
	})
	quiz := map[string]any{
		"title":       "timed",
		"mode":        "quiz",
		"durationSec": 60,
		"questions": []map[string]any{{
			"prompt":  "2 + 2?",
			"options": []string{"4", "5"},
			"answer":  0,
		}},
	}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-timer", quiz, true); rec.Code != http.StatusOK {
		t.Fatalf("publish: %d %s", rec.Code, rec.Body.String())
	}
	active := assessmentRequest(t, h, http.MethodGet, "/api/gateway/assessment/room-timer", nil, false)
	var public struct {
		Quiz struct {
			PublishedAt int64 `json:"publishedAt"`
			DurationSec int64 `json:"durationSec"`
			ExpiresAt   int64 `json:"expiresAt"`
			Questions   []struct {
				ID string `json:"id"`
			} `json:"questions"`
		} `json:"quiz"`
	}
	if err := json.Unmarshal(active.Body.Bytes(), &public); err != nil {
		t.Fatal(err)
	}
	if public.Quiz.DurationSec != 60 || public.Quiz.ExpiresAt != public.Quiz.PublishedAt+60_000 {
		t.Fatalf("timer not public: %s", active.Body.String())
	}
	answer := map[string]any{"student": "Rahim", "question": public.Quiz.Questions[0].ID, "choice": 0}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-timer/answer", answer, false); rec.Code != http.StatusOK {
		t.Fatalf("answer before expiry: %d %s", rec.Code, rec.Body.String())
	}

	a.now = func() time.Time { return fixed.Add(61 * time.Second) }
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-timer/answer", answer, false); rec.Code != http.StatusConflict {
		t.Fatalf("late answer accepted: %d %s", rec.Code, rec.Body.String())
	}
}

func TestAssessmentRejectsImpossibleDuration(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	quiz := map[string]any{
		"title":       "bad timer",
		"mode":        "quiz",
		"durationSec": -1,
		"questions": []map[string]any{{
			"prompt":  "?",
			"options": []string{"a", "b"},
			"answer":  0,
		}},
	}
	if rec := assessmentRequest(t, h, http.MethodPost, "/api/gateway/assessment/room-bad-timer", quiz, true); rec.Code != http.StatusBadRequest {
		t.Fatalf("negative duration accepted: %d", rec.Code)
	}
}
