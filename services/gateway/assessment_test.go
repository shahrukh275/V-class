package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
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
