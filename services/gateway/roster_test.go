package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// rosterCall is a student or teacher call that also carries the roll's student token.
func rosterCall(t *testing.T, h http.Handler, method, path string, body any, teacher bool, token string) *httptest.ResponseRecorder {
	t.Helper()
	var raw []byte
	if body != nil {
		var err error
		raw, err = json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, bytes.NewReader(raw))
	if teacher {
		req.Header.Set(teacherHeader, "teacher-a")
	}
	if token != "" {
		req.Header.Set(studentHeader, token)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// joinRoom puts a roll on a room and returns the token of the student at index.
func joinRoom(t *testing.T, h http.Handler, room string, names []string, index int) string {
	t.Helper()
	rec := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/"+room, map[string]any{"names": names}, true, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("publish the roll: %d %s", rec.Code, rec.Body.String())
	}
	view := decodeView(t, rec)
	entries := view["entries"].([]any)
	code := entries[index].(map[string]any)["code"].(string)
	joined := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/"+room+"/join", map[string]any{"code": code}, false, "")
	if joined.Code != http.StatusOK {
		t.Fatalf("join: %d %s", joined.Code, joined.Body.String())
	}
	answer := decodeView(t, joined)
	if answer["name"] == "" || answer["token"] == "" {
		t.Fatalf("join must answer a name and a token: %v", answer)
	}
	return answer["token"].(string)
}

func TestRosterPublishJoinAndCodes(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")

	rec := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/s_a_room9", map[string]any{"names": []string{"রহিম", "করিম", "জবা"}}, true, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("publish: %d %s", rec.Code, rec.Body.String())
	}
	view := decodeView(t, rec)
	entries := view["entries"].([]any)
	if len(entries) != 3 {
		t.Fatalf("three names must make three entries: %v", entries)
	}
	seen := map[string]bool{}
	for index, raw := range entries {
		entry := raw.(map[string]any)
		if int(entry["roll"].(float64)) != index+1 {
			t.Fatalf("roll numbers must follow the typed order: %v", entry)
		}
		code := entry["code"].(string)
		if len(code) != rosterCodeLength {
			t.Fatalf("a code is six characters: %q", code)
		}
		for _, bad := range []string{"0", "O", "1", "I", "L"} {
			if bytes.Contains([]byte(code), []byte(bad)) {
				t.Fatalf("a code must be readable aloud, %q holds %q", code, bad)
			}
		}
		if seen[code] {
			t.Fatalf("two students share the code %q", code)
		}
		seen[code] = true
	}
}

func TestRosterRefusesARepeatedName(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	rec := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/s_a_room10", map[string]any{"names": []string{"রহিম", "করিম", "রহিম"}}, true, "")
	if rec.Code != http.StatusConflict {
		t.Fatalf("a repeated name must be refused: %d %s", rec.Code, rec.Body.String())
	}
	answer := decodeView(t, rec)
	if answer["error"] == nil || answer["duplicates"] == nil {
		t.Fatalf("the refusal must name the duplicate: %v", answer)
	}
}

func TestRosterNeedsTheTeacherTokenToPublish(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	rec := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/s_a_room11", map[string]any{"names": []string{"রহিম"}}, false, "")
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("a student must not publish the roll: %d %s", rec.Code, rec.Body.String())
	}
}

func TestJoinRefusesAWrongCodeAndSaysNothingElse(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	joinRoom(t, h, "s_a_room12", []string{"রহিম"}, 0)

	rec := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/s_a_room12/join", map[string]any{"code": "ZZZZZZ"}, false, "")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("a wrong code must not join: %d %s", rec.Code, rec.Body.String())
	}
	// the student answer carries the name and the token, never the roll
	joined := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/s_a_room12/join", map[string]any{"code": "ZZZZZZ"}, false, "")
	if bytes.Contains(joined.Body.Bytes(), []byte("entries")) {
		t.Fatalf("a failed join must not leak the roll: %s", joined.Body.String())
	}
}

func TestRegisterUsesTheRollNameWhenTheRoomHasOne(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "s_a_room13"
	token := joinRoom(t, h, room, []string{"রহিম আহমেদ", "করিম"}, 0)

	rec := rosterCall(t, h, http.MethodPost, "/api/gateway/attendance/"+room, nil, true, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("open the register: %d %s", rec.Code, rec.Body.String())
	}

	// a typed name cannot invent a row: the roll is the only way in
	refused := rosterCall(t, h, http.MethodPost, "/api/gateway/attendance/"+room+"/present", map[string]any{"name": "কেউ একজন"}, false, "")
	if refused.Code != http.StatusUnauthorized {
		t.Fatalf("a room with a roll must refuse a tokenless check-in: %d %s", refused.Code, refused.Body.String())
	}

	// and the check-in lands on the roll's spelling, not the typed one
	ok := rosterCall(t, h, http.MethodPost, "/api/gateway/attendance/"+room+"/present", map[string]any{"name": "rahim"}, false, token)
	if ok.Code != http.StatusOK {
		t.Fatalf("check-in with a token: %d %s", ok.Code, ok.Body.String())
	}
	view := decodeView(t, rosterCall(t, h, http.MethodGet, "/api/gateway/attendance/"+room, nil, true, ""))
	students := view["students"].([]any)
	if len(students) != 1 {
		t.Fatalf("one token must make one row: %v", students)
	}
	if name := students[0].(map[string]any)["name"].(string); name != "রহিম আহমেদ" {
		t.Fatalf("the row must carry the roll's name, got %q", name)
	}
}

func TestARoomWithoutARollKeepsTheOldBehaviour(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "s_a_room14"
	if rec := rosterCall(t, h, http.MethodPost, "/api/gateway/attendance/"+room, nil, true, ""); rec.Code != http.StatusOK {
		t.Fatalf("open: %d %s", rec.Code, rec.Body.String())
	}
	rec := rosterCall(t, h, http.MethodPost, "/api/gateway/attendance/"+room+"/present", map[string]any{"name": "নাম ছাড়া ক্লাস"}, false, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("a class without a roll still checks in by name: %d %s", rec.Code, rec.Body.String())
	}
}

func TestHomeworkAndQuizTakeTheRollName(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "s_a_room15"
	token := joinRoom(t, h, room, []string{"রহিম"}, 0)

	// a quiz answer without the token is refused
	published := rosterCall(t, h, http.MethodPost, "/api/gateway/assessment/"+room, map[string]any{
		"title":     "কুইজ",
		"mode":      "quiz",
		"questions": []map[string]any{{"id": "q1", "prompt": "২ + ২ = ?", "options": []string{"৩", "৪"}}},
		"open":      true,
	}, true, "")
	if published.Code != http.StatusOK {
		t.Fatalf("publish a quiz: %d %s", published.Code, published.Body.String())
	}
	noToken := rosterCall(t, h, http.MethodPost, "/api/gateway/assessment/"+room+"/answer", map[string]any{"student": "যে কেউ", "question": "q1", "choice": 1}, false, "")
	if noToken.Code != http.StatusUnauthorized {
		t.Fatalf("a room with a roll must refuse a tokenless answer: %d %s", noToken.Code, noToken.Body.String())
	}
	withToken := rosterCall(t, h, http.MethodPost, "/api/gateway/assessment/"+room+"/answer", map[string]any{"student": "যে কেউ", "question": "q1", "choice": 1}, false, token)
	if withToken.Code != http.StatusOK {
		t.Fatalf("answer with a token: %d %s", withToken.Code, withToken.Body.String())
	}
	results := decodeView(t, rosterCall(t, h, http.MethodGet, "/api/gateway/assessment/"+room+"/results", nil, true, ""))
	if !bytes.Contains(mustJSON(t, results), []byte("রহিম")) {
		t.Fatalf("the answer must be filed under the roll's name: %v", results)
	}
}

func mustJSON(t *testing.T, value any) []byte {
	t.Helper()
	data, err := json.Marshal(value)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return data
}

// codesOf reads the roll's name → code map.
func codesOf(t *testing.T, h http.Handler, room string) map[string]string {
	t.Helper()
	rec := rosterCall(t, h, http.MethodGet, "/api/gateway/roster/"+room, nil, true, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("read the roll: %d %s", rec.Code, rec.Body.String())
	}
	view := decodeView(t, rec)
	out := map[string]string{}
	for _, raw := range view["entries"].([]any) {
		entry := raw.(map[string]any)
		out[entry["name"].(string)] = entry["code"].(string)
	}
	return out
}

func TestRosterRepublishKeepsTheCodesOfTheNamesThatStay(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/roster/s_a_keep"
	if rec := rosterCall(t, h, http.MethodPost, room, map[string]any{"names": []string{"রহিম", "করিম", "জবা"}}, true, ""); rec.Code != http.StatusOK {
		t.Fatalf("publish: %d %s", rec.Code, rec.Body.String())
	}
	before := codesOf(t, h, "s_a_keep")

	// এক ছাত্র বাদ, একজন নতুন: বাকিদের কোড অপরিবর্তিত থাকতে হবে
	if rec := rosterCall(t, h, http.MethodPost, room, map[string]any{"names": []string{"রহিম", "জবা", "নতুন"}}, true, ""); rec.Code != http.StatusOK {
		t.Fatalf("republish: %d %s", rec.Code, rec.Body.String())
	}
	after := codesOf(t, h, "s_a_keep")

	if len(after) != 3 {
		t.Fatalf("the roll should hold three names: %v", after)
	}
	if after["রহিম"] != before["রহিম"] || after["জবা"] != before["জবা"] {
		t.Fatalf("a name that stayed must keep its code: before %v after %v", before, after)
	}
	if _, gone := after["করিম"]; gone {
		t.Fatalf("the removed name is still on the roll: %v", after)
	}
	if after["নতুন"] == "" || after["নতুন"] == before["রহিম"] {
		t.Fatalf("the new name needs a code of its own: %v", after)
	}
	// the old code of the removed child no longer joins
	if rec := rosterCall(t, h, http.MethodPost, room+"/join", map[string]any{"code": before["করিম"]}, false, ""); rec.Code != http.StatusNotFound {
		t.Fatalf("a removed student's code must not join: %d %s", rec.Code, rec.Body.String())
	}
}

func TestRosterRotateOneCodeAndEndTheOldAuthority(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/roster/s_a_rotate"
	oldToken := joinRoom(t, h, "s_a_rotate", []string{"রহিম", "করিম"}, 0)
	oldCode := codesOf(t, h, "s_a_rotate")["রহিম"]

	rec := rosterCall(t, h, http.MethodPost, room+"/rotate", map[string]any{"name": "রহিম"}, true, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("rotate: %d %s", rec.Code, rec.Body.String())
	}
	fresh := codesOf(t, h, "s_a_rotate")
	if fresh["রহিম"] == oldCode {
		t.Fatalf("the code should have changed: %v", fresh)
	}
	if fresh["করিম"] == "" {
		t.Fatalf("the other student must keep their row: %v", fresh)
	}
	// the old code cannot join, the new one can
	if rec := rosterCall(t, h, http.MethodPost, room+"/join", map[string]any{"code": oldCode}, false, ""); rec.Code != http.StatusNotFound {
		t.Fatalf("the old code must stop working: %d", rec.Code)
	}
	joined := rosterCall(t, h, http.MethodPost, room+"/join", map[string]any{"code": fresh["রহিম"]}, false, "")
	if joined.Code != http.StatusOK {
		t.Fatalf("the new code must join: %d %s", joined.Code, joined.Body.String())
	}
	// the token minted from the old code is dead too
	answer := decodeView(t, joined)
	newToken := answer["token"].(string)
	if newToken == oldToken {
		t.Fatalf("a reissued code must mint a new token")
	}
	check := rosterCall(t, h, http.MethodPost, "/api/gateway/attendance/s_a_rotate/present", map[string]any{}, false, oldToken)
	if check.Code != http.StatusUnauthorized {
		t.Fatalf("the old token must be refused: %d %s", check.Code, check.Body.String())
	}
}

func TestRosterRotateNeedsTheTeacherAndAKnownName(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/roster/s_a_rotate2"
	if rec := rosterCall(t, h, http.MethodPost, room, map[string]any{"names": []string{"রহিম"}}, true, ""); rec.Code != http.StatusOK {
		t.Fatalf("publish: %d", rec.Code)
	}
	if rec := rosterCall(t, h, http.MethodPost, room+"/rotate", map[string]any{"name": "রহিম"}, false, ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("a student must not reissue a code: %d", rec.Code)
	}
	if rec := rosterCall(t, h, http.MethodPost, room+"/rotate", map[string]any{"name": "কেউ নেই"}, true, ""); rec.Code != http.StatusNotFound {
		t.Fatalf("an unknown name is a 404: %d", rec.Code)
	}
	if rec := rosterCall(t, h, http.MethodPost, "/api/gateway/roster/s_a_empty/rotate", map[string]any{"name": "রহিম"}, true, ""); rec.Code != http.StatusNotFound {
		t.Fatalf("a room with no roll is a 404: %d", rec.Code)
	}
}

// A rotation is a security event: the card says why the code changed, and the reason survives a restart because it
// lives in the roll file beside the codes (ADR-141).
func TestARotateReasonRidesOnTheCardAndSurvivesARestart(t *testing.T) {
	dir := t.TempDir()
	serve := func(r *Roster, method, path string, body map[string]any) *httptest.ResponseRecorder {
		var reader io.Reader
		if body != nil {
			encoded, _ := json.Marshal(body)
			reader = bytes.NewReader(encoded)
		}
		req := httptest.NewRequest(method, path, reader)
		req.Header.Set("Authorization", "Bearer teacher-a")
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req, func(req *http.Request) bool { return req.Header.Get("Authorization") == "Bearer teacher-a" })
		return rec
	}

	first := NewRosterAt(dir)
	if rec := serve(first, http.MethodPost, "/api/gateway/roster/s_a_reason", map[string]any{"names": []string{"রহিম"}}); rec.Code != http.StatusOK {
		t.Fatalf("publish: %d %s", rec.Code, rec.Body.String())
	}
	rotated := serve(first, http.MethodPost, "/api/gateway/roster/s_a_reason/rotate", map[string]any{"name": "রহিম", "reason": "  কার্ড\nহারিয়ে গেছে  "})
	if rotated.Code != http.StatusOK {
		t.Fatalf("rotate: %d %s", rotated.Code, rotated.Body.String())
	}
	entry := decodeView(t, rotated)["entry"].(map[string]any)
	if entry["rotateReason"] != "কার্ড হারিয়ে গেছে" {
		t.Fatalf("the reason should be stored trimmed and on one line: %v", entry["rotateReason"])
	}
	if entry["rotatedAt"].(float64) <= 0 {
		t.Fatalf("a rotation carries its time: %v", entry["rotatedAt"])
	}

	// a second process reads the same data directory: the reason is part of the card, not of the process
	second := NewRosterAt(dir)
	view := decodeView(t, serve(second, http.MethodGet, "/api/gateway/roster/s_a_reason", nil))
	again := view["entries"].([]any)[0].(map[string]any)
	if again["rotateReason"] != "কার্ড হারিয়ে গেছে" {
		t.Fatalf("the reason must survive a restart: %v", again["rotateReason"])
	}
}

func TestARotateReasonIsCappedAndStripped(t *testing.T) {
	if got := cleanRotateReason("a\tb\nc"); got != "a b c" {
		t.Fatalf("control characters become spaces: %q", got)
	}
	if got := cleanRotateReason(strings.Repeat("ক", 200)); len([]rune(got)) != maxRotateReason {
		t.Fatalf("a reason is capped at %d runes: %d", maxRotateReason, len([]rune(got)))
	}
	if got := cleanRotateReason("   "); got != "" {
		t.Fatalf("a blank reason is empty: %q", got)
	}
}
