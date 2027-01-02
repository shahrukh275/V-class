// Command gateway puts one or more Rust classroom servers on the internet. It terminates TLS
// (optional), authenticates teacher requests, maps a teacher token to a shard, and reverse-proxies
// HTTP and SSE unchanged. Rooms are routed by the shard prefix the Rust server embeds in the room
// id, so students reach the same shard as their share link without a global share-id registry.
package main

import (
	"context"
	"crypto/sha256"
	"flag"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	teacherHeader   = "x-vclass-token"
	publisherHeader = "x-vclass-publisher"
	proxyHeader     = "x-vclass-proxy"
)

// Config is deliberately small: a legacy single upstream, or a sharded route file. No paid
// service and no external state.
type Config struct {
	Upstream      string
	TeacherTokens []string
	UpstreamToken string
	CertFile      string
	KeyFile       string
	RoutesFile    string
	Shards        []ShardConfig
	Teachers      map[string]string
	DataDir       string
}

type shard struct {
	id     string
	target *url.URL
	proxy  *httputil.ReverseProxy
	token  string
}

type gateway struct {
	shards        map[string]*shard
	teacherShards map[string]string // sha256(token) -> shard id
	defaultShard  string
	assessment    *Assessment
	register      *Register
	feed          *Feed
	hands         *Hands
	homework      *Homework
	roster        *Roster
	classStore    *ClassStore
	marks         *Marks
	sfu           *SFU
	turn          *TURN
	licences      *licenceBook
	limiter       *rateLimiter
}

func main() {
	listen := flag.String("listen", env("VCLASS_GATEWAY_LISTEN", ":8080"), "public listen address")
	upstream := flag.String("upstream", env("VCLASS_GATEWAY_UPSTREAM", "http://127.0.0.1:7777"), "legacy single classroom server")
	routes := flag.String("routes", env("VCLASS_GATEWAY_ROUTES", ""), "JSON file with shards and teacher-token mappings")
	tokens := flag.String("teacher-tokens", env("VCLASS_GATEWAY_TEACHERS", ""), "comma-separated teacher tokens (legacy single shard)")
	upstreamToken := flag.String("upstream-token", env("VCLASS_TOKEN", ""), "token the legacy classroom server expects")
	cert := flag.String("cert", env("VCLASS_GATEWAY_CERT", ""), "TLS certificate (optional)")
	key := flag.String("key", env("VCLASS_GATEWAY_KEY", ""), "TLS private key (optional)")
	data := flag.String("data", env("VCLASS_GATEWAY_DATA", ""), "directory for quiz/exam snapshots (optional)")
	flag.Parse()

	cfg := Config{CertFile: *cert, KeyFile: *key, DataDir: *data}
	if *routes != "" {
		cfg.RoutesFile = *routes
	} else {
		cfg.Upstream = *upstream
		cfg.TeacherTokens = splitTokens(*tokens)
		cfg.UpstreamToken = *upstreamToken
	}
	g, err := New(cfg)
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
		log.Printf("vclass-gateway: https %s -> %d shard(s)", *listen, len(g.shards))
		log.Fatal(server.ListenAndServeTLS(*cert, *key))
	}
	log.Printf("vclass-gateway: http %s -> %d shard(s)", *listen, len(g.shards))
	log.Fatal(server.ListenAndServe())
}

// New builds the handler. It is exported for tests and for embedding the gateway in a larger
// process later; no global state.
func New(cfg Config) (*gateway, error) {
	var shardConfigs []ShardConfig
	teacherMap := map[string]string{}
	if cfg.RoutesFile != "" {
		loaded, teachers, _, err := loadRoutes(cfg.RoutesFile)
		if err != nil {
			return nil, err
		}
		shardConfigs = loaded
		teacherMap = teachers
	} else if len(cfg.Shards) > 0 {
		shardConfigs = cfg.Shards
		teacherMap = cfg.Teachers
	} else {
		shardConfigs = []ShardConfig{{ID: "default", Upstream: cfg.Upstream, Token: cfg.UpstreamToken}}
		for _, token := range cfg.TeacherTokens {
			if token = strings.TrimSpace(token); token != "" {
				teacherMap[token] = "default"
			}
		}
	}
	if len(shardConfigs) == 0 {
		return nil, errInvalidUpstream
	}

	assessment, err := NewAssessmentAt(cfg.DataDir)
	if err != nil {
		return nil, err
	}
	register, err := NewRegisterAt(cfg.DataDir)
	if err != nil {
		return nil, err
	}
	feed, err := NewFeedAt(cfg.DataDir)
	if err != nil {
		return nil, err
	}
	homework, err := NewHomeworkAt(cfg.DataDir)
	if err != nil {
		return nil, err
	}
	hands, err := NewHandsAt(cfg.DataDir)
	if err != nil {
		return nil, err
	}
	marks, err := NewMarksAt(cfg.DataDir)
	if err != nil {
		return nil, err
	}
	// The mark sheet is derived, so it holds no rows of its own: it reads the register, the homework book
	// and the live quiz through these three pointers.
	marks.Attach(register, homework, assessment)
	g := &gateway{shards: map[string]*shard{}, teacherShards: map[string]string{}, assessment: assessment, register: register, feed: feed, hands: hands, homework: homework, roster: NewRosterAt(cfg.DataDir), classStore: NewClassStoreAt(classStoreDir(cfg.DataDir)), marks: marks, sfu: NewSFUFromEnv(), turn: NewTURNFromEnv(), licences: newLicenceBook(cfg.RoutesFile), limiter: rateLimitFromEnv(os.Getenv)}
	// the roll decides whether a room's student writes need a token (ADR-117)
	register.roster = g.roster
	assessment.roster = g.roster
	homework.roster = g.roster
	// one room trail for the whole room: a quiz publish, a roll open and a reissued code land in the same chain, so
	// `/api/gateway/assessment/{room}/audit` answers "what happened in this class" (ADR-156)
	g.roster.audit = assessment.audit
	register.audit = assessment.audit
	for _, config := range shardConfigs {
		if err := validShard(config); err != nil {
			return nil, err
		}
		if _, exists := g.shards[config.ID]; exists {
			return nil, errInvalidUpstream
		}
		built, err := newShard(config)
		if err != nil {
			return nil, err
		}
		g.shards[config.ID] = built
		if g.defaultShard == "" {
			g.defaultShard = config.ID
		}
		// The upstream token is also a teacher token, so a single-shard deployment works without
		// a routes file and a shard can always be administered by its own operator.
		if config.Token != "" {
			g.teacherShards[tokenKey(config.Token)] = config.ID
		}
	}
	for token, id := range teacherMap {
		if token = strings.TrimSpace(token); token == "" {
			continue
		}
		if _, exists := g.shards[id]; !exists {
			return nil, errInvalidUpstream
		}
		g.teacherShards[tokenKey(token)] = id
	}
	if len(g.teacherShards) == 0 {
		return nil, errInvalidUpstream
	}
	return g, nil
}

func newShard(config ShardConfig) (*shard, error) {
	target, err := url.Parse(config.Upstream)
	if err != nil || (target.Scheme != "http" && target.Scheme != "https") || target.Host == "" {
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
		log.Printf("vclass-gateway: shard %s upstream %s: %v", config.ID, r.URL.Path, err)
		http.Error(w, "classroom server is not answering", http.StatusBadGateway)
	}
	return &shard{id: config.ID, target: target, proxy: proxy, token: config.Token}, nil
}

func (g *gateway) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// one ceiling for every public door. Health is exempt: it is the cheap answer a dead-shard probe reads.
	if r.URL.Path != "/api/gateway/health" && g.limited(w, r) {
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/gateway/room/") {
		g.feed.ServeHTTP(w, r, func(req *http.Request) bool {
			_, ok := g.authorizedShard(req)
			return ok
		})
		return
	}
	if r.URL.Path == "/api/gateway/turn" {
		if g.turn == nil {
			http.Error(w, "TURN is not configured", http.StatusServiceUnavailable)
			return
		}
		g.turn.ServeHTTP(w, r, func(req *http.Request) bool {
			_, ok := g.authorizedShard(req)
			return ok
		})
		return
	}
	if r.URL.Path == "/api/gateway/sfu/token" {
		if g.sfu == nil {
			http.Error(w, "LiveKit is not configured", http.StatusServiceUnavailable)
			return
		}
		g.sfu.ServeHTTP(w, r, func(req *http.Request) bool {
			_, ok := g.authorizedShard(req)
			return ok
		})
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/gateway/hand/") {
		g.hands.ServeHTTP(w, r, func(req *http.Request) bool {
			_, ok := g.authorizedShard(req)
			return ok
		})
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/gateway/assignments/") {
		g.homework.ServeHTTP(w, r, func(req *http.Request) bool {
			_, ok := g.authorizedShard(req)
			return ok
		})
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/gateway/marks/") {
		g.marks.ServeHTTP(w, r, func(req *http.Request) bool {
			_, ok := g.authorizedShard(req)
			return ok
		})
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/gateway/roster/") {
		g.roster.ServeHTTP(w, r, func(req *http.Request) bool {
			_, ok := g.authorizedShard(req)
			return ok
		})
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/gateway/attendance/") {
		g.register.ServeHTTP(w, r, func(req *http.Request) bool {
			_, ok := g.authorizedShard(req)
			return ok
		})
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/gateway/store/") {
		g.classStore.ServeHTTP(w, r, func(req *http.Request) bool {
			_, ok := g.authorizedShard(req)
			return ok
		})
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/gateway/assessment/") {
		g.assessment.ServeHTTP(w, r, func(req *http.Request) bool {
			_, ok := g.authorizedShard(req)
			return ok
		})
		return
	}
	if r.URL.Path == "/api/gateway/shards" {
		probes := g.probeShards(r.Context())
		ok := true
		for _, probe := range probes {
			if !probe.OK {
				ok = false
			}
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": ok, "shards": probes})
		return
	}
	if r.URL.Path == "/api/gateway/health" {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = w.Write([]byte(`{"ok":true,"gateway":"online","shards":` + strconv.Itoa(len(g.shards)) + `}`))
		return
	}
	shardID, authorized := g.authorizedShard(r)
	if g.needsTeacher(r) && !authorized {
		if expired := g.expiredLicence(r); expired != nil {
			writeJSON(w, http.StatusForbidden, map[string]any{
				"ok":        false,
				"error":     "licence_expired",
				"message":   "এই শিক্ষকের সাবস্ক্রিপশন শেষ হয়েছে · this teacher's subscription has ended",
				"expiresAt": expired.Format("2006-01-02"),
			})
			return
		}
		w.Header().Set("WWW-Authenticate", `Bearer realm="vclass-teacher"`)
		http.Error(w, "teacher token required", http.StatusUnauthorized)
		return
	}
	if authorized {
		if q := r.URL.Query(); q.Has("token") {
			q.Del("token")
			r.URL.RawQuery = q.Encode()
		}
	}
	selected := g.shardFor(r, shardID)
	if selected == nil {
		http.Error(w, "unknown classroom shard", http.StatusBadGateway)
		return
	}
	// The upstream must never learn a gateway token; it only knows its own token and a single
	// publisher id, so several teacher windows share the room instead of fighting the lease.
	if authorized && selected.token != "" {
		r.Header.Set(teacherHeader, selected.token)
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
	selected.proxy.ServeHTTP(w, r)
}

// ShardProbe is one shard's reachability, for the operator's status page and tests. It is a probe,
// not a health verdict for a room: a shard can answer /api/health while one classroom is broken.
type ShardProbe struct {
	ID     string `json:"id"`
	OK     bool   `json:"ok"`
	Status int    `json:"status,omitempty"`
	Error  string `json:"error,omitempty"`
}

// probeShards asks every shard's cheap /api/health in parallel with a short timeout, so one dead
// shard does not hide the others. The gateway does not proxy this call, so the answer is the
// gateway's own view of the fleet.
func (g *gateway) probeShards(ctx context.Context) []ShardProbe {
	probes := make([]ShardProbe, 0, len(g.shards))
	var mu sync.Mutex
	var wg sync.WaitGroup
	client := &http.Client{Timeout: 900 * time.Millisecond}
	for id, shard := range g.shards {
		wg.Add(1)
		go func(id string, target *url.URL) {
			defer wg.Done()
			probe := ShardProbe{ID: id}
			url := strings.TrimRight(target.String(), "/") + "/api/health"
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
			if err != nil {
				probe.Error = "bad shard URL"
			} else if res, err := client.Do(req); err != nil {
				probe.Error = "unreachable"
			} else {
				probe.Status = res.StatusCode
				probe.OK = res.StatusCode >= 200 && res.StatusCode < 300
				_ = res.Body.Close()
				if !probe.OK {
					probe.Error = "unhealthy"
				}
			}
			mu.Lock()
			probes = append(probes, probe)
			mu.Unlock()
		}(id, shard.target)
	}
	wg.Wait()
	sort.Slice(probes, func(i, j int) bool { return probes[i].ID < probes[j].ID })
	return probes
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
	case strings.HasPrefix(path, "/api/gateway/store/"):
		return true // the class book is the teacher's own lesson, never a student read
	case path == "/api/share":
		return true // create/list; /api/share/{id}/info|open are public
	case strings.HasPrefix(path, "/api/recordings/"):
		// a student may list and watch a recording with the room's share ticket; only writing and
		// deleting a file is the teacher's. The shard checks the ticket on the read path.
		return r.Method == http.MethodPost || r.Method == http.MethodDelete
	case strings.HasPrefix(path, "/api/share/"):
		rest := strings.TrimPrefix(path, "/api/share/")
		parts := strings.Split(strings.Trim(rest, "/"), "/")
		return len(parts) == 1 || (len(parts) == 2 && parts[1] == "revoke")
	}
	return false
}

// expiredLicence answers with the last valid day of a licence that has run out, so the teacher
// sees "subscription ended" instead of a generic 401.
func (g *gateway) expiredLicence(r *http.Request) *time.Time {
	if g.licences == nil {
		return nil
	}
	candidates := []string{r.Header.Get(teacherHeader), r.URL.Query().Get("token")}
	if cookie, err := r.Cookie("vclass_gateway"); err == nil {
		candidates = append(candidates, cookie.Value)
	}
	for _, candidate := range candidates {
		if candidate == "" {
			continue
		}
		if _, expired := g.licences.lookup(candidate); expired != nil {
			return expired
		}
	}
	return nil
}

func (g *gateway) authorizedShard(r *http.Request) (string, bool) {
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
		if g.licences != nil {
			if _, expired := g.licences.lookup(candidate); expired != nil {
				continue // a paid licence past its last day authorises nothing
			}
		}
		if id, ok := g.teacherShards[tokenKey(candidate)]; ok {
			return id, true
		}
	}
	return "", false
}

func (g *gateway) shardFor(r *http.Request, teacherShard string) *shard {
	if teacherShard != "" {
		if selected := g.shards[teacherShard]; selected != nil {
			return selected
		}
	}
	if room := roomFromRequest(r); room != "" {
		for id, selected := range g.shards {
			if strings.HasPrefix(room, roomPrefix(id)) {
				return selected
			}
		}
	}
	return g.shards[g.defaultShard]
}

func tokenKey(value string) string {
	sum := sha256.Sum256([]byte(value))
	return string(sum[:])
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
