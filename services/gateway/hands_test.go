package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func handRequest(t *testing.T, h http.Handler, method, path string, body any, teacher bool) *httptest.ResponseRecorder {
	t.Helper()
	return assessmentRequest(t, h, method, path, body, teacher)
}

func TestHandRaiseIsPublicAndTheListNeedsTeacher(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/hand/s_a_hand1"

	rec := handRequest(t, h, http.MethodPost, room, map[string]any{"name": "  রহিম   আহমেদ "}, false)
	if rec.Code != http.StatusOK {
		t.Fatalf("raise: %d %s", rec.Code, rec.Body.String())
	}
	view := decodeView(t, rec)
	if view["count"].(float64) != 1 {
		t.Fatalf("one student should raise one hand: %v", view)
	}
	if rec := handRequest(t, h, http.MethodPost, room, map[string]any{"name": "রহিম আহমেদ"}, false); rec.Code != http.StatusOK {
		t.Fatalf("repeat raise: %d %s", rec.Code, rec.Body.String())
	}
	if rec := handRequest(t, h, http.MethodGet, room, nil, false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("a student must not read the waiting list: %d", rec.Code)
	}
	rec = handRequest(t, h, http.MethodGet, room, nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("teacher list: %d %s", rec.Code, rec.Body.String())
	}
	view = decodeView(t, rec)
	hands := view["hands"].([]any)
	if len(hands) != 1 {
		t.Fatalf("a repeated raise must not add a second hand: %v", hands)
	}
	row := hands[0].(map[string]any)
	if row["name"] != "রহিম আহমেদ" || row["at"].(float64) <= 0 {
		t.Fatalf("unexpected hand: %v", row)
	}
}

func TestTeacherLowersOneHandOrClearsTheRoom(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/hand/s_a_hand2"
	for _, name := range []string{"Rima", "Karim"} {
		if rec := handRequest(t, h, http.MethodPost, room, map[string]any{"name": name}, false); rec.Code != http.StatusOK {
			t.Fatalf("raise %s: %d", name, rec.Code)
		}
	}
	rec := handRequest(t, h, http.MethodDelete, room+"?name=Rima", nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("lower: %d %s", rec.Code, rec.Body.String())
	}
	if view := decodeView(t, rec); view["count"].(float64) != 1 {
		t.Fatalf("one hand should remain: %v", view)
	}
	rec = handRequest(t, h, http.MethodDelete, room, nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("clear: %d %s", rec.Code, rec.Body.String())
	}
	if view := decodeView(t, rec); view["count"].(float64) != 0 {
		t.Fatalf("clear must empty the room: %v", view)
	}
	if rec := handRequest(t, h, http.MethodDelete, room+"?name=Nobody", nil, true); rec.Code != http.StatusNotFound {
		t.Fatalf("lowering an absent hand: %d", rec.Code)
	}
}

func TestHandRefusesAnEmptyNameAndKeepsRoomsApart(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	if rec := handRequest(t, h, http.MethodPost, "/api/gateway/hand/s_a_hand3", map[string]any{"name": "   "}, false); rec.Code != http.StatusBadRequest {
		t.Fatalf("empty name: %d", rec.Code)
	}
	handRequest(t, h, http.MethodPost, "/api/gateway/hand/s_a_hand4", map[string]any{"name": "A"}, false)
	handRequest(t, h, http.MethodPost, "/api/gateway/hand/s_a_hand5", map[string]any{"name": "B"}, false)
	rec := handRequest(t, h, http.MethodGet, "/api/gateway/hand/s_a_hand4", nil, true)
	if view := decodeView(t, rec); view["count"].(float64) != 1 {
		t.Fatalf("room isolation: %v", view)
	}
}

func TestHandSurvivesGatewayRestart(t *testing.T) {
	dir := t.TempDir()
	h := gatewayAt(t, dir)
	room := "/api/gateway/hand/s_a_hand6"
	if rec := handRequest(t, h, http.MethodPost, room, map[string]any{"name": "Nabila"}, false); rec.Code != http.StatusOK {
		t.Fatalf("raise: %d %s", rec.Code, rec.Body.String())
	}
	restarted := gatewayAt(t, dir)
	rec := handRequest(t, restarted, http.MethodGet, room, nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("after restart: %d %s", rec.Code, rec.Body.String())
	}
	if view := decodeView(t, rec); view["count"].(float64) != 1 {
		t.Fatalf("the waiting list must survive a restart: %v", view)
	}
}

func TestHandRoomIsCapped(t *testing.T) {
	h := newGateway(t, "http://127.0.0.1:1")
	room := "/api/gateway/hand/s_a_hand7"
	for i := 0; i < maxHandsPerRoom; i++ {
		if rec := handRequest(t, h, http.MethodPost, room, map[string]any{"name": fmt.Sprintf("S%03d", i)}, false); rec.Code != http.StatusOK {
			t.Fatalf("raise %d: %d %s", i, rec.Code, rec.Body.String())
		}
	}
	if rec := handRequest(t, h, http.MethodPost, room, map[string]any{"name": "overflow"}, false); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("the %dth hand must be refused: %d", maxHandsPerRoom+1, rec.Code)
	}
}
