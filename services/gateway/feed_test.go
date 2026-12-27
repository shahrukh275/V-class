package main

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func feedGateway(t *testing.T) http.Handler {
	t.Helper()
	var got seen
	up := upstream(t, &got)
	t.Cleanup(up.Close)
	g, err := New(Config{
		Upstream:      up.URL,
		TeacherTokens: []string{"teacher-a"},
		UpstreamToken: "upstream-secret",
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	return g
}

func bodyRequest(method, path, token, body string) *http.Request {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if token != "" {
		req.Header.Set(teacherHeader, token)
	}
	req.Header.Set("Content-Type", "application/json")
	return req
}

func uploadRequest(t *testing.T, path, token, name, caption, filename string, data []byte) *http.Request {
	t.Helper()
	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	if name != "" {
		_ = writer.WriteField("name", name)
	}
	if caption != "" {
		_ = writer.WriteField("caption", caption)
	}
	part, err := writer.CreateFormFile("file", filename)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = part.Write(data)
	_ = writer.Close()
	req := httptest.NewRequest(http.MethodPost, path, &buf)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	if token != "" {
		req.Header.Set(teacherHeader, token)
	}
	return req
}

func run(t *testing.T, h http.Handler, req *http.Request) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func decodePost(t *testing.T, rec *httptest.ResponseRecorder) Post {
	t.Helper()
	var body struct {
		Post Post `json:"post"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode post: %v body=%s", err, rec.Body.String())
	}
	return body.Post
}

func TestTeacherPostsArePublicAndRoomScoped(t *testing.T) {
	h := feedGateway(t)
	room := "s_a_0123456789abcdef"
	rec := run(t, h, bodyRequest(http.MethodPost, "/api/gateway/room/"+room+"/feed", "", `{"kind":"message","text":"hello"}`))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("post without teacher token: %d", rec.Code)
	}
	rec = run(t, h, bodyRequest(http.MethodPost, "/api/gateway/room/"+room+"/feed", "teacher-a", `{"kind":"message","text":"hello"}`))
	if rec.Code != http.StatusOK {
		t.Fatalf("teacher post: %d %s", rec.Code, rec.Body.String())
	}
	rec = run(t, h, bodyRequest(http.MethodGet, "/api/gateway/room/"+room+"/feed", "", ""))
	var feed struct {
		Posts []Post `json:"posts"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &feed); err != nil || len(feed.Posts) != 1 || feed.Posts[0].Text != "hello" {
		t.Fatalf("feed: %v %s", err, rec.Body.String())
	}
	other := run(t, h, bodyRequest(http.MethodGet, "/api/gateway/room/s_a_fedcba9876543210/feed", "", ""))
	if strings.Contains(other.Body.String(), "hello") {
		t.Fatal("room feed leaked into another room")
	}
}

func TestStudentInboxIsTeacherOnly(t *testing.T) {
	h := feedGateway(t)
	room := "s_a_0123456789abcdef"
	rec := run(t, h, bodyRequest(http.MethodPost, "/api/gateway/room/"+room+"/inbox", "", `{"kind":"link","name":"Rahim","url":"https://example.test/paper"}`))
	if rec.Code != http.StatusOK {
		t.Fatalf("student inbox post: %d %s", rec.Code, rec.Body.String())
	}
	rec = run(t, h, bodyRequest(http.MethodGet, "/api/gateway/room/"+room+"/inbox", "", ""))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("student inbox read without token: %d", rec.Code)
	}
	rec = run(t, h, bodyRequest(http.MethodGet, "/api/gateway/room/"+room+"/inbox", "teacher-a", ""))
	var inbox struct {
		Posts []Post `json:"posts"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &inbox); err != nil || len(inbox.Posts) != 1 || inbox.Posts[0].Author != "student" || !inbox.Posts[0].Private {
		t.Fatalf("inbox: %v %s", err, rec.Body.String())
	}
	rec = run(t, h, bodyRequest(http.MethodGet, "/api/gateway/room/"+room+"/feed", "", ""))
	if strings.Contains(rec.Body.String(), "example.test") {
		t.Fatal("private student post appeared in the public feed")
	}
}

func TestUploadsAreAllowListedAndPrivateFilesNeedTheTeacher(t *testing.T) {
	h := feedGateway(t)
	room := "s_a_0123456789abcdef"
	pdf := []byte("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n")
	rec := run(t, h, uploadRequest(t, "/api/gateway/room/"+room+"/upload", "teacher-a", "Teacher", "worksheet", "worksheet.pdf", pdf))
	if rec.Code != http.StatusOK {
		t.Fatalf("teacher upload: %d %s", rec.Code, rec.Body.String())
	}
	post := decodePost(t, rec)
	if post.Mime != "application/pdf" || post.Private {
		t.Fatalf("teacher file post: %+v", post)
	}
	fileRec := run(t, h, httptest.NewRequest(http.MethodGet, "/api/gateway/room/"+room+"/file/"+post.File, nil))
	if fileRec.Code != http.StatusOK || fileRec.Header().Get("Content-Type") != "application/pdf" || !strings.Contains(fileRec.Header().Get("Content-Disposition"), "attachment") {
		t.Fatalf("public file: %d %s", fileRec.Code, fileRec.Header())
	}

	png := []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n', 0, 0, 0, 0}
	rec = run(t, h, uploadRequest(t, "/api/gateway/room/"+room+"/upload", "", "Rahim", "answer photo", "answer.png", png))
	if rec.Code != http.StatusOK {
		t.Fatalf("student upload: %d %s", rec.Code, rec.Body.String())
	}
	private := decodePost(t, rec)
	if !private.Private || private.Author != "student" {
		t.Fatalf("student file post: %+v", private)
	}
	fileRec = run(t, h, httptest.NewRequest(http.MethodGet, "/api/gateway/room/"+room+"/file/"+private.File, nil))
	if fileRec.Code != http.StatusUnauthorized {
		t.Fatalf("private file without token: %d", fileRec.Code)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/gateway/room/"+room+"/file/"+private.File, nil)
	req.Header.Set(teacherHeader, "teacher-a")
	fileRec = run(t, h, req)
	if fileRec.Code != http.StatusOK || fileRec.Header().Get("Content-Type") != "image/png" {
		t.Fatalf("private file with token: %d %s", fileRec.Code, fileRec.Header())
	}

	rec = run(t, h, uploadRequest(t, "/api/gateway/room/"+room+"/upload", "teacher-a", "Teacher", "", "note.txt", []byte("not allowed")))
	if rec.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("text upload: %d", rec.Code)
	}
}

func TestFeedRejectsNonHTTPLinksAndMissingStudentNames(t *testing.T) {
	h := feedGateway(t)
	room := "s_a_0123456789abcdef"
	rec := run(t, h, bodyRequest(http.MethodPost, "/api/gateway/room/"+room+"/feed", "teacher-a", `{"kind":"link","url":"javascript:alert(1)"}`))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("javascript link: %d", rec.Code)
	}
	rec = run(t, h, bodyRequest(http.MethodPost, "/api/gateway/room/"+room+"/inbox", "", `{"kind":"message","text":"hi"}`))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("student message without name: %d", rec.Code)
	}
}
