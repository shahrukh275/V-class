package main

import (
	"crypto/hmac"
	"crypto/sha1"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestTURNCredentialMatchesCoturnsRule(t *testing.T) {
	at := time.Unix(1_800_000_000, 0)
	turn := &TURN{URLs: []string{"turn:media.example.com:3478"}, Secret: "s3cret", TTL: time.Hour, now: func() time.Time { return at }}

	username, credential := turn.credential("student-1", at)
	if username != "1800003600:student-1" {
		t.Fatalf("username = %q, want <expiry>:<name>", username)
	}
	mac := hmac.New(sha1.New, []byte("s3cret"))
	mac.Write([]byte(username))
	want := base64.StdEncoding.EncodeToString(mac.Sum(nil))
	if credential != want {
		t.Fatalf("credential = %q, want %q", credential, want)
	}
}

func TestTURNRefusesAnUnauthorizedCaller(t *testing.T) {
	turn := &TURN{URLs: []string{"turn:media.example.com:3478"}, Secret: "s3cret", TTL: time.Hour, now: time.Now}
	recorder := httptest.NewRecorder()
	turn.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/gateway/turn", nil), func(*http.Request) bool { return false })
	if recorder.Code != http.StatusUnauthorized {
		t.Fatalf("code = %d, want 401", recorder.Code)
	}
}

func TestTURNRepliesWithShortLivedCredentials(t *testing.T) {
	at := time.Unix(1_800_000_000, 0)
	turn := &TURN{URLs: []string{"turn:a:3478", "turns:b:5349"}, Secret: "s3cret", TTL: 30 * time.Minute, now: func() time.Time { return at }}
	recorder := httptest.NewRecorder()
	turn.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/gateway/turn?name=class-1", nil), func(*http.Request) bool { return true })
	if recorder.Code != http.StatusOK {
		t.Fatalf("code = %d: %s", recorder.Code, recorder.Body.String())
	}
	var reply struct {
		URLs       []string `json:"urls"`
		Username   string   `json:"username"`
		Credential string   `json:"credential"`
		TTL        int      `json:"ttl"`
		ExpiresAt  int64    `json:"expiresAt"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &reply); err != nil {
		t.Fatal(err)
	}
	if len(reply.URLs) != 2 || reply.Username != "1800001800:class-1" || reply.Credential == "" || reply.TTL != 1800 {
		t.Fatalf("unexpected reply: %+v", reply)
	}
	if reply.ExpiresAt != at.Add(30*time.Minute).Unix() {
		t.Fatalf("expiresAt = %d", reply.ExpiresAt)
	}
}
