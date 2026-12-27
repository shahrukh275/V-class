// Command gateway puts the local classroom on the internet without exposing the Rust server's
// loopback-only routes. It terminates TLS (optional), authenticates teacher requests with a
// gateway token, maps every co-teacher token to the one upstream token, and reverse-proxies HTTP
// and SSE unchanged. Students keep using the share ticket issued by the classroom server.
package main

import (
	"crypto/subtle"
	"flag"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"strings"
	"time"
)

const (
	teacherHeader   = "x-vclass-token"
	publisherHeader = "x-vclass-publisher"
	proxyHeader     = "x-vclass-proxy"
)

// Config is deliberately small: an upstream, a public listener, one or more teacher tokens, and
// the token the Rust server expects. No paid service and no external state.
type Config struct {
	Upstream      string
	TeacherTokens []string
	UpstreamToken string
	CertFile      string
	KeyFile       string
}

type gateway struct {
	upstream      *url.URL
	proxy         *httputil.ReverseProxy
	teacherTokens [][]byte
	upstreamToken string
	assessment    *Assessment
}

func main() {
	listen := flag.String("listen", env("VCLASS_GATEWAY_LISTEN", ":8080"), "public listen address")
	upstream := flag.String("upstream", env("VCLASS_GATEWAY_UPSTREAM", "http://127.0.0.1:7777"), "local classroom server")
	tokens := flag.String("teacher-tokens", env("VCLASS_GATEWAY_TEACHERS", ""), "comma-separated teacher tokens")
	upstreamToken := flag.String("upstream-token", env("VCLASS_TOKEN", ""), "token the classroom server expects")
	cert := flag.String("cert", env("VCLASS_GATEWAY_CERT", ""), "TLS certificate (optional)")
	key := flag.String("key", env("VCLASS_GATEWAY_KEY", ""), "TLS private key (optional)")
	flag.Parse()

	g, err := New(Config{
		Upstream:      *upstream,
		TeacherTokens: splitTokens(*tokens),
		UpstreamToken: *upstreamToken,
		CertFile:      *cert,
		KeyFile:       *key,
	})
	if err != nil {
		log.Fatalf("vclass-gateway: %v", err)
	}
	server := &http.Server{
		Addr:              *listen,
		Handler:           g,
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
	}
	if *cert != "" && *key != "" {
		log.Printf("vclass-gateway: https %s -> %s", *listen, *upstream)
		log.Fatal(server.ListenAndServeTLS(*cert, *key))
	}
	log.Printf("vclass-gateway: http %s -> %s", *listen, *upstream)
	log.Fatal(server.ListenAndServe())
}

// New builds the handler. It is exported for tests and for embedding the gateway in a larger
// process later; no global state.
func New(cfg Config) (http.Handler, error) {
	target, err := url.Parse(cfg.Upstream)
	if err != nil || target.Scheme == "" || target.Host == "" {
		return nil, errInvalidUpstream
	}
	proxy := httputil.NewSingleHostReverseProxy(target)
	proxy.FlushInterval = -1 // SSE must flush each event, not buffer it
	proxy.ModifyResponse = func(resp *http.Response) error {
		resp.Header.Set("X-Content-Type-Options", "nosniff")
		resp.Header.Set("Referrer-Policy", "no-referrer")
		if strings.HasPrefix(resp.Header.Get("Content-Type"), "text/event-stream") {
			resp.Header.Set("X-Accel-Buffering", "no")
		}
		return nil
	}
	proxy.ErrorHandler = func(w http.ResponseWriter, r *http.Request, err error) {
		log.Printf("vclass-gateway: upstream %s: %v", r.URL.Path, err)
		http.Error(w, "classroom server is not answering", http.StatusBadGateway)
	}
	g := &gateway{upstream: target, proxy: proxy, upstreamToken: cfg.UpstreamToken, assessment: NewAssessment()}
	for _, token := range cfg.TeacherTokens {
		if token != "" {
			g.teacherTokens = append(g.teacherTokens, []byte(token))
		}
	}
	// The upstream token is also a valid teacher token when the operator configured only one.
	if cfg.UpstreamToken != "" && !g.hasToken(cfg.UpstreamToken) {
		g.teacherTokens = append(g.teacherTokens, []byte(cfg.UpstreamToken))
	}
	return g, nil
}

func (g *gateway) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if strings.HasPrefix(r.URL.Path, "/api/gateway/assessment/") {
		g.assessment.ServeHTTP(w, r, g.authorized)
		return
	}
	if r.URL.Path == "/api/gateway/health" {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = w.Write([]byte(`{"ok":true,"gateway":"online"}`))
		return
	}
	if g.needsTeacher(r) && !g.authorized(r) {
		w.Header().Set("WWW-Authenticate", `Bearer realm="vclass-teacher"`)
		http.Error(w, "teacher token required", http.StatusUnauthorized)
		return
	}
	// The upstream must never learn a gateway token; it only knows its own token and a single
	// publisher id, so several teacher windows share the room instead of fighting the lease.
	authorized := g.authorized(r)
	if authorized {
		if q := r.URL.Query(); q.Has("token") {
			q.Del("token")
			r.URL.RawQuery = q.Encode()
		}
	}
	if authorized && g.upstreamToken != "" {
		r.Header.Set(teacherHeader, g.upstreamToken)
		if r.URL.Path == "/api/classroom" || strings.HasPrefix(r.URL.Path, "/api/classroom/") {
			r.Header.Set(publisherHeader, "gateway")
		}
	}
	r.Header.Set(proxyHeader, "1")
	r.Header.Set("X-Forwarded-Host", r.Host)
	if r.TLS != nil {
		r.Header.Set("X-Forwarded-Proto", "https")
	} else {
		r.Header.Set("X-Forwarded-Proto", "http")
	}
	g.proxy.ServeHTTP(w, r)
}

// needsTeacher is the gateway's defense for routes the Rust server would otherwise trust because
// the reverse proxy makes every request look loopback. Relay state/audio/RTC already carry the
// upstream token, so they are not in this list; share/list/create and store/commands/system/AI are.
func (g *gateway) needsTeacher(r *http.Request) bool {
	path := r.URL.Path
	switch {
	case path == "/api/commands", strings.HasPrefix(path, "/api/commands/"):
		return true
	case path == "/api/sessions", strings.HasPrefix(path, "/api/sessions/"):
		return true
	case path == "/api/system", strings.HasPrefix(path, "/api/system/"):
		return true
	case path == "/api/ai", strings.HasPrefix(path, "/api/ai/"):
		return true
	case path == "/api/share":
		return true // create/list; /api/share/{id}/info|open are public
	case strings.HasPrefix(path, "/api/share/"):
		rest := strings.TrimPrefix(path, "/api/share/")
		parts := strings.Split(strings.Trim(rest, "/"), "/")
		return len(parts) == 1 || (len(parts) == 2 && parts[1] == "revoke")
	}
	return false
}

func (g *gateway) authorized(r *http.Request) bool {
	candidates := []string{r.Header.Get(teacherHeader)}
	if token := r.URL.Query().Get("token"); token != "" {
		candidates = append(candidates, token)
	}
	if cookie, err := r.Cookie("vclass_gateway"); err == nil {
		candidates = append(candidates, cookie.Value)
	}
	for _, candidate := range candidates {
		if candidate == "" {
			continue
		}
		for _, token := range g.teacherTokens {
			if subtle.ConstantTimeCompare([]byte(candidate), token) == 1 {
				return true
			}
		}
	}
	return false
}

func (g *gateway) hasToken(value string) bool {
	for _, token := range g.teacherTokens {
		if subtle.ConstantTimeCompare([]byte(value), token) == 1 {
			return true
		}
	}
	return false
}

func splitTokens(value string) []string {
	var out []string
	for _, token := range strings.Split(value, ",") {
		if token = strings.TrimSpace(token); token != "" {
			out = append(out, token)
		}
	}
	return out
}

func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

var errInvalidUpstream = &url.Error{Op: "gateway", URL: "", Err: errMissingUpstream{}}

type errMissingUpstream struct{}

func (errMissingUpstream) Error() string { return "upstream must be an absolute http(s) URL" }
