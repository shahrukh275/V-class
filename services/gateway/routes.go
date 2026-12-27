package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
)

// ShardConfig describes one Rust classroom server behind the gateway. A shard owns a room prefix
// such as "s_a_"; the Rust server must be started with VCLASS_ROOM_PREFIX=a so every room it
// creates is routable from the share link alone.
type ShardConfig struct {
	ID       string `json:"id"`
	Upstream string `json:"upstream"`
	Token    string `json:"token"`
}

// RouteConfig is the on-disk multi-shard layout. Teachers maps a gateway teacher token to a shard
// id; a teacher may only create shares on that shard. Rooms route by their prefix, which is why a
// student can reach the right shard without a global share-id registry.
type RouteConfig struct {
	Shards   []ShardConfig     `json:"shards"`
	Teachers map[string]string `json:"teachers"`
}

var shardID = regexp.MustCompile(`^[a-z0-9]{1,8}$`)

func loadRoutes(path string) ([]ShardConfig, map[string]string, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, nil, fmt.Errorf("read routes: %w", err)
	}
	var cfg RouteConfig
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return nil, nil, fmt.Errorf("parse routes: %w", err)
	}
	return cfg.Shards, cfg.Teachers, nil
}

func validShard(cfg ShardConfig) error {
	if !shardID.MatchString(cfg.ID) {
		return fmt.Errorf("shard id %q must be 1-8 lowercase letters or digits", cfg.ID)
	}
	target, err := url.Parse(cfg.Upstream)
	if err != nil || (target.Scheme != "http" && target.Scheme != "https") || target.Host == "" {
		return fmt.Errorf("shard %q: %w", cfg.ID, errInvalidUpstream)
	}
	return nil
}

func roomPrefix(id string) string {
	return "s_" + id + "_"
}

// roomFromRequest finds the room without reading a body. Share links carry room in the query;
// classroom and assessment routes carry it in the path.
func roomFromRequest(r *http.Request) string {
	if room := r.URL.Query().Get("room"); room != "" {
		return room
	}
	for _, marker := range []string{"/api/classroom/", "/api/gateway/assessment/"} {
		if index := strings.Index(r.URL.Path, marker); index >= 0 {
			rest := r.URL.Path[index+len(marker):]
			if slash := strings.IndexByte(rest, '/'); slash >= 0 {
				rest = rest[:slash]
			}
			return rest
		}
	}
	return ""
}
