package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestRateLimiterSpendsBurstThenRefuses(t *testing.T) {
	limiter := newRateLimiter(1, 3)
	clock := time.Unix(1_800_000_000, 0)
	limiter.now = func() time.Time { return clock }

	for i := 0; i < 3; i++ {
		if !limiter.allow("ip:10.0.0.1") {
			t.Fatalf("request %d should have been allowed inside the burst", i+1)
		}
	}
	if limiter.allow("ip:10.0.0.1") {
		t.Fatal("the fourth request should have been refused")
	}
	// one token a second at this rate: half a second is not enough
	clock = clock.Add(500 * time.Millisecond)
	if limiter.allow("ip:10.0.0.1") {
		t.Fatal("half a refill should not buy a request")
	}
	clock = clock.Add(600 * time.Millisecond)
	if !limiter.allow("ip:10.0.0.1") {
		t.Fatal("a full refill should buy a request")
	}
}

func TestRateLimiterKeepsClientsApart(t *testing.T) {
	limiter := newRateLimiter(0.001, 1)
	if !limiter.allow("ip:a") {
		t.Fatal("the first client should pass")
	}
	if limiter.allow("ip:a") {
		t.Fatal("the first client is spent")
	}
	// a second class must not inherit the first class's spending
	if !limiter.allow("ip:b") {
		t.Fatal("another client should still pass")
	}
}

func TestRateLimiterNeverGrowsPastItsCeiling(t *testing.T) {
	limiter := newRateLimiter(0.001, 1)
	for i := 0; i < rateMaxClients+50; i++ {
		limiter.allow("ip:" + strings.Repeat("x", 1) + string(rune('a'+i%26)) + itoa(i))
	}
	if len(limiter.buckets) > rateMaxClients {
		t.Fatalf("bucket map grew to %d, past the %d ceiling", len(limiter.buckets), rateMaxClients)
	}
}

func TestRateLimiterIsOffWhenTheCeilingIsZero(t *testing.T) {
	if rateLimitFromEnv(func(key string) string { return "" }) == nil {
		t.Fatal("the default limiter should exist")
	}
	off := rateLimitFromEnv(func(key string) string {
		if key == "VCLASS_RATE_PER_SECOND" {
			return "0"
		}
		return ""
	})
	if off != nil {
		t.Fatal("VCLASS_RATE_PER_SECOND=0 must turn the ceiling off for a benchmark")
	}
}

func TestRateKeyPrefersTheTeacherTokenAndNeverStoresIt(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/api/gateway/store/room-a", nil)
	request.RemoteAddr = "203.0.113.9:5555"
	request.Header.Set(teacherHeader, "teacher-secret-token")

	key := rateKey(request)
	if strings.Contains(key, "teacher-secret-token") {
		t.Fatalf("the key must not carry the credential: %s", key)
	}
	if !strings.HasPrefix(key, "token:") {
		t.Fatalf("expected a token key, got %q", key)
	}

	// two teachers behind one address are still two keys, and a student falls back to the address
	other := httptest.NewRequest(http.MethodGet, "/api/gateway/store/room-b", nil)
	other.RemoteAddr = request.RemoteAddr
	other.Header.Set(teacherHeader, "another-token")
	if rateKey(other) == key {
		t.Fatal("two different teachers must not share one bucket")
	}
	student := httptest.NewRequest(http.MethodGet, "/api/classroom/s_a_1/state", nil)
	student.RemoteAddr = "198.51.100.4:1234"
	if got := rateKey(student); got != "ip:198.51.100.4" {
		t.Fatalf("a student should be keyed by address, got %q", got)
	}
}

func TestRateKeyIgnoresForwardedFor(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/api/classroom/s_a_1/state", nil)
	request.RemoteAddr = "198.51.100.4:1234"
	request.Header.Set("X-Forwarded-For", "10.9.9.9")
	if got := rateKey(request); got != "ip:198.51.100.4" {
		t.Fatalf("a client-chosen header must not pick the bucket: %q", got)
	}
}

func TestGatewayAnswersTooManyRequests(t *testing.T) {
	g := &gateway{limiter: newRateLimiter(0.001, 1)}
	first := httptest.NewRecorder()
	g.ServeHTTP(first, httptest.NewRequest(http.MethodGet, "/api/gateway/store/room-a", nil))
	if first.Code == http.StatusTooManyRequests {
		t.Fatal("the first request should reach the router")
	}
	second := httptest.NewRecorder()
	g.ServeHTTP(second, httptest.NewRequest(http.MethodGet, "/api/gateway/store/room-a", nil))
	if second.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429, got %d", second.Code)
	}
	if second.Header().Get("Retry-After") != "1" {
		t.Fatal("a refused request must say when to come back")
	}
	if !strings.Contains(second.Body.String(), "rate_limited") {
		t.Fatalf("expected a rate_limited body, got %s", second.Body.String())
	}

	// health is exempt: it is how a dead shard is detected
	for i := 0; i < 5; i++ {
		probe := httptest.NewRecorder()
		g.ServeHTTP(probe, httptest.NewRequest(http.MethodGet, "/api/gateway/health", nil))
		if probe.Code == http.StatusTooManyRequests {
			t.Fatal("a health probe must never be rate limited")
		}
	}
}

func itoa(value int) string {
	if value == 0 {
		return "0"
	}
	digits := ""
	for value > 0 {
		digits = string(rune('0'+value%10)) + digits
		value /= 10
	}
	return digits
}
