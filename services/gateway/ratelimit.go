package main

import (
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"sync"
	"time"
)

// The public listener is the only door to every classroom, so it needs a ceiling before the shard does: one client
// that opens a thousand connections must not be able to spend a school's whole capacity. This is a token bucket per
// client, not a user quota — a teacher is still only a token, and a student is still only a room link.
//
// The limits are generous on purpose. A student sends audio frames at up to 40 a second on `/audio`, and the board
// stream is one long request, so a per-second ceiling in the hundreds throttles an abuser without touching a class.

const (
	ratePerSecondDefault = 120
	rateBurstDefault     = 240
	// a few thousand buckets is a few hundred kilobytes; pruning keeps an address-hopping client from growing the map
	rateMaxClients = 4096
)

type rateBucket struct {
	tokens float64
	last   time.Time
}

type rateLimiter struct {
	perSecond float64
	burst     float64
	now       func() time.Time
	mu        sync.Mutex
	buckets   map[string]*rateBucket
}

func newRateLimiter(perSecond, burst float64) *rateLimiter {
	return &rateLimiter{
		perSecond: perSecond,
		burst:     burst,
		now:       time.Now,
		buckets:   make(map[string]*rateBucket),
	}
}

// allow spends one token for the key, refilling by the time that has passed since the last look.
func (l *rateLimiter) allow(key string) bool {
	if l == nil || l.perSecond <= 0 || l.burst <= 0 {
		return true
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	entry, ok := l.buckets[key]
	if !ok {
		if len(l.buckets) >= rateMaxClients {
			l.pruneLocked(now)
			if len(l.buckets) >= rateMaxClients {
				// the table is full of live clients: refuse rather than grow without a bound
				return false
			}
		}
		l.buckets[key] = &rateBucket{tokens: l.burst - 1, last: now}
		return true
	}
	elapsed := now.Sub(entry.last).Seconds()
	if elapsed > 0 {
		entry.tokens += elapsed * l.perSecond
		if entry.tokens > l.burst {
			entry.tokens = l.burst
		}
		entry.last = now
	}
	if entry.tokens < 1 {
		return false
	}
	entry.tokens -= 1
	return true
}

// pruneLocked drops the buckets that are already full again: a full bucket carries no information.
func (l *rateLimiter) pruneLocked(now time.Time) {
	for key, entry := range l.buckets {
		if entry.tokens+now.Sub(entry.last).Seconds()*l.perSecond >= l.burst {
			delete(l.buckets, key)
		}
	}
}

// rateKey prefers the teacher token, so one school behind a single address is not throttled by another, and falls back
// to the socket address. `X-Forwarded-For` is deliberately ignored: Caddy sets it, but a client that reaches the
// gateway directly can set it too, and a header a client chooses is not a rate-limit key.
func rateKey(r *http.Request) string {
	candidates := []string{r.Header.Get(teacherHeader), r.URL.Query().Get("token")}
	if cookie, err := r.Cookie("vclass_gateway"); err == nil {
		candidates = append(candidates, cookie.Value)
	}
	for _, candidate := range candidates {
		if candidate == "" {
			continue
		}
		// the map holds a short hash, never the credential itself
		return "token:" + fmt.Sprintf("%x", []byte(tokenKey(candidate))[:8])
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	return "ip:" + host
}

// limited reports whether this request was refused, writing the answer if it was.
func (g *gateway) limited(w http.ResponseWriter, r *http.Request) bool {
	if g == nil || g.limiter == nil {
		return false
	}
	key := rateKey(r)
	if g.limiter.allow(key) {
		return false
	}
	w.Header().Set("Retry-After", "1")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusTooManyRequests)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"ok":      false,
		"error":   "rate_limited",
		"message": "অনেক বেশি অনুরোধ — এক সেকেন্ড পরে আবার চেষ্টা করুন · too many requests — try again in a second",
	})
	return true
}

// rateLimitFromEnv reads `VCLASS_RATE_PER_SECOND` / `VCLASS_RATE_BURST`; 0 turns the ceiling off for a benchmark.
func rateLimitFromEnv(getenv func(string) string) *rateLimiter {
	perSecond := ratePerSecondDefault
	burst := rateBurstDefault
	if raw := getenv("VCLASS_RATE_PER_SECOND"); raw != "" {
		if value, err := strconv.Atoi(raw); err == nil && value >= 0 {
			perSecond = value
		}
	}
	if raw := getenv("VCLASS_RATE_BURST"); raw != "" {
		if value, err := strconv.Atoi(raw); err == nil && value >= 0 {
			burst = value
		}
	}
	if perSecond == 0 || burst == 0 {
		return nil
	}
	return newRateLimiter(float64(perSecond), float64(burst))
}
