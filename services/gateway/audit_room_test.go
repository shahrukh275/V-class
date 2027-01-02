package main

import (
	"encoding/json"
	"net/http"
	"testing"
)

// The room trail is one chain per room, and the quiz is no longer the only writer: a roll publish, a reissued code and
// a roll call land in the same place, so the teacher can answer "what happened in this class" from one read (ADR-156).
func TestTheRoomTrailCarriesTheRollAndTheRollCall(t *testing.T) {
	var seen seen
	up := upstream(t, &seen)
	defer up.Close()
	h := newGateway(t, up.URL)
	room := "s_a_auditrail"

	if rec := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/"+room, map[string]any{"names": []string{"Rahim", "Fatima"}}, true, ""); rec.Code != http.StatusOK {
		t.Fatalf("publish roll: %d %s", rec.Code, rec.Body.String())
	}
	if rec := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/"+room+"/rotate", map[string]any{"name": "Fatima", "reason": "card lost"}, true, ""); rec.Code != http.StatusOK {
		t.Fatalf("rotate: %d %s", rec.Code, rec.Body.String())
	}
	if rec := rosterCall(t, h, http.MethodPost, "/api/gateway/attendance/"+room, nil, true, ""); rec.Code != http.StatusOK {
		t.Fatalf("open roll: %d %s", rec.Code, rec.Body.String())
	}
	if rec := rosterCall(t, h, http.MethodDelete, "/api/gateway/attendance/"+room, nil, true, ""); rec.Code != http.StatusOK {
		t.Fatalf("close roll: %d %s", rec.Code, rec.Body.String())
	}

	// a student may not read the trail
	if rec := rosterCall(t, h, http.MethodGet, "/api/gateway/assessment/"+room+"/audit", nil, false, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("audit without a teacher token: %d", rec.Code)
	}
	rec := rosterCall(t, h, http.MethodGet, "/api/gateway/assessment/"+room+"/audit", nil, true, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("audit: %d %s", rec.Code, rec.Body.String())
	}
	var trail struct {
		Entries []AuditEntry `json:"entries"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &trail); err != nil {
		t.Fatalf("audit json: %v", err)
	}
	events := make([]string, 0, len(trail.Entries))
	for _, entry := range trail.Entries {
		events = append(events, entry.Event)
	}
	want := []string{"roster.publish", "roster.rotate", "roll.open", "roll.close"}
	if len(events) != len(want) {
		t.Fatalf("the trail should carry %v, saw %v", want, events)
	}
	for index := range want {
		if events[index] != want[index] {
			t.Fatalf("the trail should carry %v, saw %v", want, events)
		}
	}
	if trail.Entries[0].Detail != "2 names" || trail.Entries[1].Detail != "Fatima · card lost" {
		t.Fatalf("the detail should name what changed: %+v", trail.Entries)
	}
	previous := ""
	for _, entry := range trail.Entries {
		if entry.Room != room {
			t.Fatalf("an entry names another room: %+v", entry)
		}
		if entry.Prev != previous || entry.Hash != auditHash(entry) {
			t.Fatalf("broken chain: %+v", entry)
		}
		previous = entry.Hash
	}
}

// A second room's trail must not show the first room's events: the audit is read per room, and a classroom link is not a
// fleet-wide log.
func TestOneRoomsTrailDoesNotShowAnothers(t *testing.T) {
	var seen seen
	up := upstream(t, &seen)
	defer up.Close()
	h := newGateway(t, up.URL)
	if rec := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/s_a_first", map[string]any{"names": []string{"Rahim"}}, true, ""); rec.Code != http.StatusOK {
		t.Fatalf("publish: %d %s", rec.Code, rec.Body.String())
	}
	rec := rosterCall(t, h, http.MethodGet, "/api/gateway/assessment/s_a_second/audit", nil, true, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("audit: %d %s", rec.Code, rec.Body.String())
	}
	var trail struct {
		Entries []AuditEntry `json:"entries"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &trail); err != nil {
		t.Fatalf("audit json: %v", err)
	}
	if len(trail.Entries) != 0 {
		t.Fatalf("a second room showed another room's trail: %+v", trail.Entries)
	}
}
