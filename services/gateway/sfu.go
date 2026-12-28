package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"time"
)

// SFU mints LiveKit join tokens. A token is a capability: a student is read-only by default;
// `publish=1` grants camera/mic, while roomAdmin stays teacher-only. The secret never leaves the gateway.
type SFU struct {
	URL    string
	Key    string
	Secret string
	now    func() time.Time
}

func NewSFUFromEnv() *SFU {
	url := strings.TrimSpace(os.Getenv("VCLASS_LIVEKIT_URL"))
	key := strings.TrimSpace(os.Getenv("VCLASS_LIVEKIT_KEY"))
	secret := strings.TrimSpace(os.Getenv("VCLASS_LIVEKIT_SECRET"))
	if url == "" || key == "" || secret == "" {
		return nil
	}
	return &SFU{URL: url, Key: key, Secret: secret, now: time.Now}
}

func (s *SFU) ServeHTTP(w http.ResponseWriter, r *http.Request, authorized func(*http.Request) bool) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	room := strings.TrimSpace(r.URL.Query().Get("room"))
	identity := strings.TrimSpace(r.URL.Query().Get("identity"))
	if room == "" || len(room) > 64 || !validRoom(room) || identity == "" || len(identity) > 64 {
		http.Error(w, "room and identity are required", http.StatusBadRequest)
		return
	}
	teacher := authorized(r)
	publish := teacher || r.URL.Query().Get("publish") == "1"
	token, err := s.token(room, identity, teacher, publish)
	if err != nil {
		http.Error(w, "could not mint the media token", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"url":        s.URL,
		"token":      token,
		"room":       room,
		"identity":   identity,
		"canPublish": publish,
		"roomAdmin":  teacher,
	})
}

func (s *SFU) token(room, identity string, teacher, publish bool) (string, error) {
	now := time.Now()
	if s.now != nil {
		now = s.now()
	}
	header := map[string]any{"alg": "HS256", "typ": "JWT"}
	payload := map[string]any{
		"exp": now.Add(time.Hour).Unix(),
		"nbf": now.Add(-10 * time.Second).Unix(),
		"iss": s.Key,
		"sub": identity,
		"video": map[string]any{
			"room":           room,
			"roomJoin":       true,
			"roomAdmin":      teacher,
			"canPublish":     publish,
			"canSubscribe":   true,
			"canPublishData": teacher,
		},
	}
	head, err := json.Marshal(header)
	if err != nil {
		return "", err
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	unsigned := base64.RawURLEncoding.EncodeToString(head) + "." + base64.RawURLEncoding.EncodeToString(body)
	mac := hmac.New(sha256.New, []byte(s.Secret))
	_, _ = mac.Write([]byte(unsigned))
	return unsigned + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil)), nil
}
