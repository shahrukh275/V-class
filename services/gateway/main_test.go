package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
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
	for _, upstream := range []string{"not-a-url", "ftp://127.0.0.1:7777", "file:///tmp/classroom"} {
		if _, err := New(Config{Upstream: upstream}); err == nil {
			t.Fatalf("expected an invalid-upstream error for %q", upstream)
		}
	}
}

func sharded(t *testing.T, a, b *seen) *gateway {
	t.Helper()
	upA := upstream(t, a)
	upB := upstream(t, b)
	t.Cleanup(upA.Close)
	t.Cleanup(upB.Close)
	h, err := New(Config{
		Shards: []ShardConfig{
			{ID: "a", Upstream: upA.URL, Token: "upstream-a"},
			{ID: "b", Upstream: upB.URL, Token: "upstream-b"},
		},
		Teachers: map[string]string{"teacher-a": "a", "teacher-b": "b"},
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	return h
}

func TestTeacherTokenRoutesToItsShard(t *testing.T) {
	var a, b seen
	h := sharded(t, &a, &b)
	if rec := do(t, h, http.MethodGet, "/api/commands", map[string]string{teacherHeader: "teacher-a"}); rec.Code != http.StatusOK {
		t.Fatalf("teacher-a: %d", rec.Code)
	}
	if a.path != "/api/commands" || a.token != "upstream-a" || b.path != "" {
		t.Fatalf("teacher-a went to wrong shard: a=%+v b=%+v", a, b)
	}
	if rec := do(t, h, http.MethodGet, "/api/commands", map[string]string{teacherHeader: "teacher-b"}); rec.Code != http.StatusOK {
		t.Fatalf("teacher-b: %d", rec.Code)
	}
	if b.path != "/api/commands" || b.token != "upstream-b" || a.path != "/api/commands" {
		t.Fatalf("teacher-b went to wrong shard: a=%+v b=%+v", a, b)
	}
}

func TestRoomPrefixRoutesStudentWithoutRegistry(t *testing.T) {
	var a, b seen
	h := sharded(t, &a, &b)
	room := "s_b_0123456789abcdef"
	if rec := do(t, h, http.MethodGet, "/api/classroom/"+room+"/stream", nil); rec.Code != http.StatusOK {
		t.Fatalf("stream: %d", rec.Code)
	}
	if b.path != "/api/classroom/"+room+"/stream" || a.path != "" {
		t.Fatalf("room went to wrong shard: a=%+v b=%+v", a, b)
	}
	if rec := do(t, h, http.MethodPost, "/api/share/0123456789abcdef/open?room="+room, nil); rec.Code != http.StatusOK {
		t.Fatalf("open: %d", rec.Code)
	}
	if b.path != "/api/share/0123456789abcdef/open" || a.path != "" {
		t.Fatalf("share open went to wrong shard: a=%+v b=%+v", a, b)
	}
}

func TestStaticAndLegacyRoomsUseDefaultShard(t *testing.T) {
	var a, b seen
	h := sharded(t, &a, &b)
	if rec := do(t, h, http.MethodGet, "/", nil); rec.Code != http.StatusOK {
		t.Fatalf("static: %d", rec.Code)
	}
	if a.path != "/" || b.path != "" {
		t.Fatalf("static went to wrong shard: a=%+v b=%+v", a, b)
	}
	// A pre-shard room has no prefix and must keep working on the default shard.
	if rec := do(t, h, http.MethodGet, "/api/classroom/s_0123456789abcdef/stream", nil); rec.Code != http.StatusOK {
		t.Fatalf("legacy room: %d", rec.Code)
	}
	if a.path != "/api/classroom/s_0123456789abcdef/stream" || b.path != "" {
		t.Fatalf("legacy room went to wrong shard: a=%+v b=%+v", a, b)
	}
}

func TestRoutesFileLoadsShards(t *testing.T) {
	var a, b seen
	upA := upstream(t, &a)
	defer upA.Close()
	upB := upstream(t, &b)
	defer upB.Close()
	path := t.TempDir() + "/routes.json"
	body := `{"shards":[{"id":"a","upstream":"` + upA.URL + `","token":"upstream-a"},{"id":"b","upstream":"` + upB.URL + `","token":"upstream-b"}],"teachers":{"teacher-a":"a"}}`
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	h, err := New(Config{RoutesFile: path})
	if err != nil {
		t.Fatalf("New routes: %v", err)
	}
	if rec := do(t, h, http.MethodGet, "/api/commands", map[string]string{teacherHeader: "teacher-a"}); rec.Code != http.StatusOK {
		t.Fatalf("teacher-a: %d", rec.Code)
	}
	if a.path != "/api/commands" || a.token != "upstream-a" {
		t.Fatalf("routes file teacher: %+v", a)
	}
	if rec := do(t, h, http.MethodGet, "/api/classroom/s_b_0123456789abcdef/stream", nil); rec.Code != http.StatusOK {
		t.Fatalf("room b: %d", rec.Code)
	}
	if b.path != "/api/classroom/s_b_0123456789abcdef/stream" {
		t.Fatalf("routes file room: %+v", b)
	}
}

func TestShardProbeReportsEveryShard(t *testing.T) {
	healthy := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/health" {
			t.Errorf("probe path=%q", r.URL.Path)
		}
		_, _ = io.WriteString(w, `{"ok":true}`)
	}))
	defer healthy.Close()
	broken := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "down", http.StatusServiceUnavailable)
	}))
	defer broken.Close()

	g, err := New(Config{
		Shards: []ShardConfig{
			{ID: "b", Upstream: broken.URL, Token: "token-b"},
			{ID: "a", Upstream: healthy.URL, Token: "token-a"},
		},
		Teachers: map[string]string{"teacher-a": "a"},
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	rec := do(t, g, http.MethodGet, "/api/gateway/shards", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		OK     bool         `json:"ok"`
		Shards []ShardProbe `json:"shards"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("json: %v", err)
	}
	if body.OK || len(body.Shards) != 2 {
		t.Fatalf("body=%+v", body)
	}
	if body.Shards[0].ID != "a" || !body.Shards[0].OK || body.Shards[1].ID != "b" || body.Shards[1].OK {
		t.Fatalf("shards=%+v", body.Shards)
	}
}

func TestRecordingWritesNeedTheTeacherAndWatchingDoesNot(t *testing.T) {
        var got seen
        up := upstream(t, &got)
        defer up.Close()
        h := newGateway(t, up.URL)
        // a student watches and lists with the room link; the shard checks the ticket
        for _, path := range []string{"/api/recordings/room-1", "/api/recordings/room-1/abcdef0123456789"} {
                if rec := do(t, h, http.MethodGet, path, nil); rec.Code != http.StatusOK {
                        t.Fatalf("%s: %d", path, rec.Code)
                }
                if got.token != "" {
                        t.Fatalf("%s was given a teacher token", path)
                }
        }
        // writing and deleting a file is the teacher's, and the gateway must not let it look loopback
        for _, method := range []string{http.MethodPost, http.MethodDelete} {
                if rec := do(t, h, method, "/api/recordings/room-1/abcdef0123456789", nil); rec.Code != http.StatusUnauthorized {
                        t.Fatalf("%s without a token: %d", method, rec.Code)
                }
        }
        if rec := do(t, h, http.MethodPost, "/api/recordings/room-1", map[string]string{teacherHeader: "teacher-a"}); rec.Code != http.StatusOK {
                t.Fatalf("teacher upload: %d %s", rec.Code, rec.Body.String())
        }
        if got.token != "upstream-secret" {
                t.Fatalf("upstream token=%q", got.token)
        }
}
