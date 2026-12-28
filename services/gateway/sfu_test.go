package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func decodeSFUToken(t *testing.T, token string) map[string]any {
	t.Helper()
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		t.Fatalf("token is not a JWT: %q", token)
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		t.Fatalf("payload base64: %v", err)
	}
	var payload map[string]any
	if err := json.Unmarshal(raw, &payload); err != nil {
		t.Fatalf("payload json: %v", err)
	}
	return payload
}

func TestSFUTokenGrantsPublisherOnlyToTeacher(t *testing.T) {
	fixed := time.Unix(1_800_000_000, 0)
	s := &SFU{URL: "ws://livekit.local:7880", Key: "devkey", Secret: "secret", now: func() time.Time { return fixed }}
	handler := func(teacher bool) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			s.ServeHTTP(w, r, func(*http.Request) bool { return teacher })
		})
	}

	teacher := httptest.NewRecorder()
	handler(true).ServeHTTP(teacher, httptest.NewRequest(http.MethodGet, "/api/gateway/sfu/token?room=class-1&identity=teacher-1", nil))
	if teacher.Code != http.StatusOK {
		t.Fatalf("teacher token: %d %s", teacher.Code, teacher.Body.String())
	}
	var reply struct {
		URL        string `json:"url"`
		Token      string `json:"token"`
		CanPublish bool   `json:"canPublish"`
		RoomAdmin  bool   `json:"roomAdmin"`
	}
	if err := json.Unmarshal(teacher.Body.Bytes(), &reply); err != nil {
		t.Fatal(err)
	}
	if reply.URL != "ws://livekit.local:7880" || !reply.CanPublish || !reply.RoomAdmin {
		t.Fatalf("teacher reply: %+v", reply)
	}
	payload := decodeSFUToken(t, reply.Token)
	video, _ := payload["video"].(map[string]any)
	if payload["iss"] != "devkey" || payload["sub"] != "teacher-1" || video["room"] != "class-1" || video["canPublish"] != true || video["roomAdmin"] != true || video["canPublishData"] != true {
		t.Fatalf("teacher claims: %+v", payload)
	}

	student := httptest.NewRecorder()
	handler(false).ServeHTTP(student, httptest.NewRequest(http.MethodGet, "/api/gateway/sfu/token?room=class-1&identity=student-1", nil))
	if student.Code != http.StatusOK {
		t.Fatalf("student token: %d %s", student.Code, student.Body.String())
	}
	var studentReply struct {
		CanPublish bool   `json:"canPublish"`
		Token      string `json:"token"`
	}
	if err := json.Unmarshal(student.Body.Bytes(), &studentReply); err != nil {
		t.Fatal(err)
	}
	studentVideo, _ := decodeSFUToken(t, studentReply.Token)["video"].(map[string]any)
	if studentReply.CanPublish || studentVideo["canPublish"] != false || studentVideo["roomAdmin"] != false || studentVideo["canPublishData"] != false {
		t.Fatalf("read-only student grant: %+v", studentReply)
	}

	camera := httptest.NewRecorder()
	handler(false).ServeHTTP(camera, httptest.NewRequest(http.MethodGet, "/api/gateway/sfu/token?room=class-1&identity=student-2&publish=1", nil))
	if camera.Code != http.StatusOK {
		t.Fatalf("camera token: %d %s", camera.Code, camera.Body.String())
	}
	var cameraReply struct {
		CanPublish bool   `json:"canPublish"`
		Token      string `json:"token"`
	}
	if err := json.Unmarshal(camera.Body.Bytes(), &cameraReply); err != nil {
		t.Fatal(err)
	}
	cameraVideo, _ := decodeSFUToken(t, cameraReply.Token)["video"].(map[string]any)
	if !cameraReply.CanPublish || cameraVideo["canPublish"] != true || cameraVideo["roomAdmin"] != false {
		t.Fatalf("camera student grant: %+v", cameraReply)
	}
}

func TestSFUTokenSignatureAndInputValidation(t *testing.T) {
	s := &SFU{URL: "ws://livekit.local:7880", Key: "devkey", Secret: "secret"}
	rec := httptest.NewRecorder()
	s.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/gateway/sfu/token?room=../etc&identity=x", nil), func(*http.Request) bool { return false })
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("bad room: %d", rec.Code)
	}

	token, err := s.token("class-1", "student-1", false, false)
	if err != nil {
		t.Fatal(err)
	}
	parts := strings.Split(token, ".")
	mac := hmac.New(sha256.New, []byte("secret"))
	_, _ = mac.Write([]byte(parts[0] + "." + parts[1]))
	want := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	if parts[2] != want {
		t.Fatalf("token signature is not HMAC-SHA256")
	}
}

func TestGatewaySFUUnavailableWithoutConfiguration(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/gateway/sfu/token?room=r&identity=s", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("unconfigured SFU: %d %s", rec.Code, rec.Body.String())
	}
}
