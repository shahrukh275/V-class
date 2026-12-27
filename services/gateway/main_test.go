package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

type seen struct {
	path      string
	token     string
	publisher string
	proxy     string
	query     string
}

func upstream(t *testing.T, out *seen) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		out.path = r.URL.Path
		out.query = r.URL.RawQuery
		out.token = r.Header.Get(teacherHeader)
		out.publisher = r.Header.Get(publisherHeader)
		out.proxy = r.Header.Get(proxyHeader)
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"ok":true}`)
	}))
}

func newGateway(t *testing.T, upstreamURL string) http.Handler {
	t.Helper()
	g, err := New(Config{
		Upstream:      upstreamURL,
		TeacherTokens: []string{"teacher-a", "teacher-b"},
		UpstreamToken: "upstream-secret",
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	return g
}

func do(t *testing.T, h http.Handler, method, path string, headers map[string]string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, nil)
	for key, value := range headers {
		req.Header.Set(key, value)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestHealthDoesNotReachUpstream(t *testing.T) {
	var got seen
	up := upstream(t, &got)
	defer up.Close()
	rec := do(t, newGateway(t, up.URL), http.MethodGet, "/api/gateway/health", nil)
	if rec.Code != http.StatusOK || got.path != "" {
		t.Fatalf("health: status=%d upstream=%q body=%s", rec.Code, got.path, rec.Body.String())
	}
}

func TestTeacherPathNeedsToken(t *testing.T) {
	var got seen
	up := upstream(t, &got)
	defer up.Close()
	h := newGateway(t, up.URL)
	if rec := do(t, h, http.MethodGet, "/api/commands", nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("no token: %d", rec.Code)
	}
	if got.path != "" {
		t.Fatalf("unauthorized request reached upstream: %q", got.path)
	}
	if rec := do(t, h, http.MethodGet, "/api/commands", map[string]string{teacherHeader: "teacher-a"}); rec.Code != http.StatusOK {
		t.Fatalf("teacher token: %d %s", rec.Code, rec.Body.String())
	}
	if got.token != "upstream-secret" {
		t.Fatalf("upstream token=%q", got.token)
	}
}

func TestAnyCoTeacherTokenMapsToTheUpstreamToken(t *testing.T) {
	var got seen
	up := upstream(t, &got)
	defer up.Close()
	h := newGateway(t, up.URL)
	if rec := do(t, h, http.MethodPost, "/api/classroom/room-1/state", map[string]string{
		teacherHeader:   "teacher-b",
		publisherHeader: "window-b",
	}); rec.Code != http.StatusOK {
		t.Fatalf("state: %d", rec.Code)
	}
	if got.token != "upstream-secret" || got.publisher != "gateway" {
		t.Fatalf("token=%q publisher=%q", got.token, got.publisher)
	}
}

func TestStudentStreamAndPublicShareStayOpen(t *testing.T) {
	var got seen
	up := upstream(t, &got)
	defer up.Close()
	h := newGateway(t, up.URL)
	for _, path := range []string{"/api/classroom/room-1/stream", "/api/share/abc123/info"} {
		if rec := do(t, h, http.MethodGet, path, nil); rec.Code != http.StatusOK {
			t.Fatalf("%s: %d", path, rec.Code)
		}
		if got.token != "" {
			t.Fatalf("%s was given a teacher token", path)
		}
	}
}

func TestStudentLeaveShareCloseStaysPublic(t *testing.T) {
	var got seen
	up := upstream(t, &got)
	defer up.Close()
	h := newGateway(t, up.URL)
	if rec := do(t, h, http.MethodPost, "/api/share/abc123/close", nil); rec.Code != http.StatusOK {
		t.Fatalf("student close: %d", rec.Code)
	}
	if got.token != "" {
		t.Fatalf("student close was given a teacher token")
	}
}

func TestShareRevokeIsTeacherOnly(t *testing.T) {
	var got seen
	up := upstream(t, &got)
	defer up.Close()
	h := newGateway(t, up.URL)
	if rec := do(t, h, http.MethodDelete, "/api/share/abc123", nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("revoke without token: %d", rec.Code)
	}
	if rec := do(t, h, http.MethodDelete, "/api/share/abc123", map[string]string{teacherHeader: "teacher-a"}); rec.Code != http.StatusOK {
		t.Fatalf("revoke with token: %d", rec.Code)
	}
}

func TestQueryTokenIsAcceptedAndNotLeakedAsTheUpstreamToken(t *testing.T) {
	var got seen
	up := upstream(t, &got)
	defer up.Close()
	h := newGateway(t, up.URL)
	if rec := do(t, h, http.MethodGet, "/api/commands?token=teacher-a", nil); rec.Code != http.StatusOK {
		t.Fatalf("query token: %d", rec.Code)
	}
	if got.token != "upstream-secret" {
		t.Fatalf("upstream token=%q", got.token)
	}
	if got.query != "" {
		t.Fatalf("gateway token leaked in upstream query %q", got.query)
	}
}

func TestInvalidUpstreamIsRefused(t *testing.T) {
	if _, err := New(Config{Upstream: "not-a-url"}); err == nil {
		t.Fatal("expected an invalid-upstream error")
	}
}
