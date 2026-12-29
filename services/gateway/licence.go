package main

import (
	"bytes"
	"os"
	"strings"
	"sync"
	"time"
)

// A licence is a teacher token with an end date, because the classroom is sold by the month and paid
// by hand: the operator runs `scripts/issue-license.mjs renew`, the gateway picks the new file up
// without a restart, and an unpaid licence stops working on its own instead of being remembered.
type Licence struct {
	Name      string `json:"name"`
	Shard     string `json:"shard"`
	ExpiresAt string `json:"expiresAt"` // YYYY-MM-DD, the last day it works
	Note      string `json:"note,omitempty"`
}

// licenceBook holds the parsed licences by token hash, plus the file mtime so an edit is noticed.
// The raw token is never kept: the matching is by sha256, as everywhere else in this gateway.
type licenceBook struct {
	path    string
	mu      sync.Mutex
	byHash  map[string]licenceEntry
	lastRaw []byte
	checked time.Time
	today   func() time.Time
}

type licenceEntry struct {
	licence Licence
	expires time.Time
}

func newLicenceBook(path string) *licenceBook {
	book := &licenceBook{path: path, byHash: map[string]licenceEntry{}, today: time.Now}
	if path != "" {
		book.reload(true)
	}
	return book
}

// reload re-reads the routes file when its bytes changed. A bad edit keeps the previous licences:
// losing a class because of a typo in a JSON edit at midnight would be worse than honouring the old
// file. Bytes are compared rather than the mtime, because a renewal can land inside the same second.
func (b *licenceBook) reload(force bool) {
	if b.path == "" {
		return
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if !force && time.Since(b.checked) < 5*time.Second {
		return
	}
	b.checked = time.Now()
	raw, err := os.ReadFile(b.path)
	if err != nil || (!force && bytes.Equal(raw, b.lastRaw)) {
		return
	}
	_, _, licences, err := parseRoutes(raw)
	if err != nil {
		return
	}
	next := map[string]licenceEntry{}
	for token, licence := range licences {
		token = strings.TrimSpace(token)
		if token == "" || licence == nil {
			continue
		}
		expires, err := time.Parse("2006-01-02", strings.TrimSpace(licence.ExpiresAt))
		if err != nil {
			continue
		}
		next[tokenKey(token)] = licenceEntry{licence: *licence, expires: expires}
	}
	b.byHash = next
	b.lastRaw = raw
}

// lookup answers with the shard a live licence allows, or with the expiry of a dead one so the
// teacher can be told why the class stopped instead of seeing "token required".
func (b *licenceBook) lookup(token string) (shard string, expired *time.Time) {
	b.reload(false)
	b.mu.Lock()
	defer b.mu.Unlock()
	entry, ok := b.byHash[tokenKey(token)]
	if !ok {
		return "", nil
	}
	// the licence covers its last day entirely, in the server's own time zone
	if !b.today().Before(entry.expires.Add(24 * time.Hour)) {
		lastDay := entry.expires
		return "", &lastDay
	}
	return entry.licence.Shard, nil
}

func (b *licenceBook) list() []Licence {
	b.reload(false)
	b.mu.Lock()
	defer b.mu.Unlock()
	out := make([]Licence, 0, len(b.byHash))
	for _, entry := range b.byHash {
		out = append(out, entry.licence)
	}
	return out
}
