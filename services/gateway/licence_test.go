package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func writeRoutes(t *testing.T, path string, licences map[string]*Licence) {
	t.Helper()
	cfg := RouteConfig{
		Shards:   []ShardConfig{{ID: "a", Upstream: "http://127.0.0.1:9", Token: "upstream-token"}},
		Teachers: map[string]string{},
		Licences: licences,
	}
	raw, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, raw, 0o600); err != nil {
		t.Fatal(err)
	}
}

func TestLicenceAuthorisesUntilItsLastDay(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "routes.json")
	writeRoutes(t, path, map[string]*Licence{
		"vt_live":    {Name: "Chattogram High School", Shard: "a", ExpiresAt: "2027-01-31"},
		"vt_expired": {Name: "Lapsed School", Shard: "a", ExpiresAt: "2026-12-01"},
	})

	book := newLicenceBook(path)
	book.today = func() time.Time { return time.Date(2027, 1, 31, 23, 0, 0, 0, time.UTC) }
	if shard, expired := book.lookup("vt_live"); shard != "a" || expired != nil {
		t.Fatalf("last day must still work: shard=%q expired=%v", shard, expired)
	}

	book.today = func() time.Time { return time.Date(2027, 2, 1, 0, 1, 0, 0, time.UTC) }
	shard, expired := book.lookup("vt_live")
	if shard != "" || expired == nil {
		t.Fatalf("the day after expiry must refuse: shard=%q expired=%v", shard, expired)
	}
	if got := expired.Format("2006-01-02"); got != "2027-01-31" {
		t.Fatalf("expiry reported to the teacher = %s, want 2027-01-31", got)
	}

	if _, expired := book.lookup("vt_unknown"); expired != nil {
		t.Fatal("an unknown token is not an expired licence")
	}
}

func TestExpiredLicenceIsA403WithTheRenewalDate(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "routes.json")
	writeRoutes(t, path, map[string]*Licence{
		"vt_paid": {Name: "Monthly School", Shard: "a", ExpiresAt: "2026-12-01"},
	})
	g, err := New(Config{Upstream: "http://127.0.0.1:9", TeacherTokens: []string{"vt_other"}, RoutesFile: path})
	if err != nil {
		t.Fatal(err)
	}
	g.licences.today = func() time.Time { return time.Date(2026, 12, 20, 0, 0, 0, 0, time.UTC) }

	request := httptest.NewRequest(http.MethodGet, "/api/commands", nil)
	request.Header.Set(teacherHeader, "vt_paid")
	recorder := httptest.NewRecorder()
	g.ServeHTTP(recorder, request)

	if recorder.Code != http.StatusForbidden {
		t.Fatalf("code = %d, want 403: %s", recorder.Code, recorder.Body.String())
	}
	var reply map[string]any
	if err := json.Unmarshal(recorder.Body.Bytes(), &reply); err != nil {
		t.Fatal(err)
	}
	if reply["error"] != "licence_expired" || reply["expiresAt"] != "2026-12-01" {
		t.Fatalf("unexpected body: %v", reply)
	}
}

func TestRenewalIsPickedUpWithoutARestart(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "routes.json")
	writeRoutes(t, path, map[string]*Licence{
		"vt_paid": {Name: "Monthly School", Shard: "a", ExpiresAt: "2026-12-01"},
	})
	book := newLicenceBook(path)
	book.today = func() time.Time { return time.Date(2026, 12, 20, 0, 0, 0, 0, time.UTC) }
	if _, expired := book.lookup("vt_paid"); expired == nil {
		t.Fatal("the licence should start out expired")
	}

	// the operator runs `issue-license.mjs renew`, which rewrites the same file
	writeRoutes(t, path, map[string]*Licence{
		"vt_paid": {Name: "Monthly School", Shard: "a", ExpiresAt: "2027-01-20"},
	})
	book.checked = time.Time{} // the 5-second throttle is what a long-lived process skips
	if shard, expired := book.lookup("vt_paid"); shard != "a" || expired != nil {
		t.Fatalf("a renewal must take effect: shard=%q expired=%v", shard, expired)
	}
}

func TestBrokenRoutesFileKeepsTheWorkingLicences(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "routes.json")
	writeRoutes(t, path, map[string]*Licence{
		"vt_paid": {Name: "Monthly School", Shard: "a", ExpiresAt: "2027-06-01"},
	})
	book := newLicenceBook(path)
	if err := os.WriteFile(path, []byte("{ this is not json"), 0o600); err != nil {
		t.Fatal(err)
	}
	book.checked = time.Time{}
	if shard, expired := book.lookup("vt_paid"); shard != "a" || expired != nil {
		t.Fatalf("a bad edit must not stop a paying class: shard=%q expired=%v", shard, expired)
	}
}

func TestLiveLicenceIsATeacherTokenOnItsShard(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "routes.json")
	writeRoutes(t, path, map[string]*Licence{
		"vt_paid": {Name: "Monthly School", Shard: "a", ExpiresAt: "2027-06-30"},
	})
	g, err := New(Config{Upstream: "http://127.0.0.1:9", TeacherTokens: []string{"vt_other"}, RoutesFile: path})
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodGet, "/api/gateway/health", nil)
	request.Header.Set(teacherHeader, "vt_paid")
	if shard, ok := g.authorizedShard(request); !ok || shard != "a" {
		t.Fatalf("a live licence must authorise: shard=%q ok=%v", shard, ok)
	}
}
