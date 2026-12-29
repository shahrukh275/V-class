package main

import (
	"crypto/hmac"
	"crypto/sha1"
	"encoding/base64"
	"fmt"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"
)

// TURN hands the browser short-lived coturn credentials (RFC 5766 "TURN REST API"). The shared secret
// stays on the server; the browser receives a username of "<expiry>:<name>" and its HMAC, which coturn
// recomputes with `use-auth-secret`. A static credential in a build variable would be visible to every
// student and valid forever, which is exactly what this replaces.
type TURN struct {
	URLs   []string
	Secret string
	TTL    time.Duration
	now    func() time.Time
}

func NewTURNFromEnv() *TURN {
	raw := strings.TrimSpace(os.Getenv("VCLASS_TURN_URLS"))
	secret := strings.TrimSpace(os.Getenv("VCLASS_TURN_SECRET"))
	if raw == "" || secret == "" {
		return nil
	}
	var urls []string
	for _, part := range strings.Split(raw, ",") {
		if url := strings.TrimSpace(part); url != "" {
			urls = append(urls, url)
		}
	}
	if len(urls) == 0 {
		return nil
	}
	ttl := 3600
	if value, err := strconv.Atoi(strings.TrimSpace(os.Getenv("VCLASS_TURN_TTL"))); err == nil && value > 60 && value <= 86400 {
		ttl = value
	}
	return &TURN{URLs: urls, Secret: secret, TTL: time.Duration(ttl) * time.Second, now: time.Now}
}

// credential is the coturn REST pair for one name, valid until `now + TTL`.
func (t *TURN) credential(name string, at time.Time) (string, string) {
	if name == "" {
		name = "vclass"
	}
	if len(name) > 32 {
		name = name[:32]
	}
	username := fmt.Sprintf("%d:%s", at.Add(t.TTL).Unix(), name)
	mac := hmac.New(sha1.New, []byte(t.Secret))
	mac.Write([]byte(username))
	return username, base64.StdEncoding.EncodeToString(mac.Sum(nil))
}

func (t *TURN) ServeHTTP(w http.ResponseWriter, r *http.Request, authorized func(*http.Request) bool) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if !authorized(r) {
		http.Error(w, "a share ticket or teacher token is required", http.StatusUnauthorized)
		return
	}
	now := t.now()
	username, credential := t.credential(strings.TrimSpace(r.URL.Query().Get("name")), now)
	writeJSON(w, http.StatusOK, map[string]any{
		"urls":       t.URLs,
		"username":   username,
		"credential": credential,
		"ttl":        int(t.TTL.Seconds()),
		"expiresAt":  now.Add(t.TTL).Unix(),
	})
}
