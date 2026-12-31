package main

import (
	"bufio"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
)

const maxAuditEntries = 200_000

// AuditEntry is one teacher-visible assessment event. The hash covers the previous hash and the
// whole entry, so changing or deleting a line in audit.jsonl breaks the chain at the next entry.
type AuditEntry struct {
	Seq    int64  `json:"seq"`
	At     int64  `json:"at"`
	Room   string `json:"room"`
	Event  string `json:"event"`
	Actor  string `json:"actor,omitempty"`
	Detail string `json:"detail,omitempty"`
	Prev   string `json:"prev"`
	Hash   string `json:"hash"`
}

type auditLog struct {
	mu      sync.Mutex
	path    string
	entries []AuditEntry
	last    string
}

func newAuditLog(path string) (*auditLog, error) {
	log := &auditLog{path: path}
	if path == "" {
		return log, nil
	}
	file, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		return log, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read assessment audit: %w", err)
	}
	defer file.Close()
	scanner := bufio.NewScanner(file)
	scanner.Buffer(make([]byte, 4096), 64*1024)
	last := ""
	for scanner.Scan() {
		line := scanner.Bytes()
		if len(line) == 0 {
			continue
		}
		var entry AuditEntry
		if err := json.Unmarshal(line, &entry); err != nil {
			return nil, fmt.Errorf("assessment audit is not valid JSON: %w", err)
		}
		if entry.Seq != int64(len(log.entries)+1) || entry.Prev != last || entry.Hash != auditHash(entry) {
			return nil, errors.New("assessment audit hash chain is broken")
		}
		if entry.Room == "" || len(entry.Room) > 64 || entry.Event == "" || len(entry.Event) > 40 {
			return nil, errors.New("assessment audit contains an invalid entry")
		}
		log.entries = append(log.entries, entry)
		last = entry.Hash
		if len(log.entries) > maxAuditEntries {
			return nil, errors.New("assessment audit is too large")
		}
	}
	if err := scanner.Err(); err != nil {
		return nil, fmt.Errorf("read assessment audit: %w", err)
	}
	log.last = last
	return log, nil
}

func auditHash(entry AuditEntry) string {
	payload, _ := json.Marshal(struct {
		Seq    int64  `json:"seq"`
		At     int64  `json:"at"`
		Room   string `json:"room"`
		Event  string `json:"event"`
		Actor  string `json:"actor"`
		Detail string `json:"detail"`
		Prev   string `json:"prev"`
	}{entry.Seq, entry.At, entry.Room, entry.Event, entry.Actor, entry.Detail, entry.Prev})
	sum := sha256.Sum256(payload)
	return hex.EncodeToString(sum[:])
}

// append is fail-closed for the caller: a mutation whose event cannot be written is not reported
// as successful. The snapshot itself is written first, so a retry is safe.
func (l *auditLog) append(room, event, actor, detail string, at int64) error {
	l.mu.Lock()
	defer l.mu.Unlock()
	if len(l.entries) >= maxAuditEntries {
		return errors.New("assessment audit is full")
	}
	entry := AuditEntry{
		Seq:    int64(len(l.entries) + 1),
		At:     at,
		Room:   room,
		Event:  event,
		Actor:  actor,
		Detail: detail,
		Prev:   l.last,
	}
	entry.Hash = auditHash(entry)
	line, err := json.Marshal(entry)
	if err != nil {
		return err
	}
	if l.path != "" {
		file, err := os.OpenFile(l.path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
		if err != nil {
			return fmt.Errorf("write assessment audit: %w", err)
		}
		_, writeErr := file.Write(append(line, '\n'))
		syncErr := file.Sync()
		closeErr := file.Close()
		if writeErr != nil {
			return fmt.Errorf("write assessment audit: %w", writeErr)
		}
		if syncErr != nil {
			return fmt.Errorf("sync assessment audit: %w", syncErr)
		}
		if closeErr != nil {
			return fmt.Errorf("close assessment audit: %w", closeErr)
		}
	}
	l.entries = append(l.entries, entry)
	l.last = entry.Hash
	return nil
}

func (l *auditLog) forRoom(room string) []AuditEntry {
	l.mu.Lock()
	defer l.mu.Unlock()
	out := make([]AuditEntry, 0)
	for _, entry := range l.entries {
		if entry.Room == room {
			out = append(out, entry)
		}
	}
	return out
}

func auditPath(dir string) string {
	return filepath.Join(dir, "audit.jsonl")
}
