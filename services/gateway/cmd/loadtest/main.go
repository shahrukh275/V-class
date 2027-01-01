// Command loadtest measures how one classroom board fans out to many students. It is the answer to
// "can 100 students follow one board?" for the SSE relay, and it says nothing about WebRTC media:
// camera and microphone traffic has its own path (see docs/06-delivery/mvp-verification.md).
//
//	go run ./cmd/loadtest -base http://127.0.0.1:12000 -token <teacher token> -viewers 100
//
// Every viewer holds a real SSE stream with a real share ticket, and every published snapshot carries a
// nanosecond stamp in the class title, so the latency below is the whole path: publish, fan out, parse.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"net/http"
	"net/http/cookiejar"
	"os"
	"sort"
	"strings"
	"sync"
	"time"
)

type sample struct {
	mu       sync.Mutex
	latency  []time.Duration
	dropped  int
	received int
}

func (s *sample) add(d time.Duration) {
	s.mu.Lock()
	s.latency = append(s.latency, d)
	s.received++
	s.mu.Unlock()
}

func (s *sample) drop() {
	s.mu.Lock()
	s.dropped++
	s.mu.Unlock()
}

func (s *sample) summary() (count int, p50, p95, p99, max time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.latency) == 0 {
		return 0, 0, 0, 0, 0
	}
	sorted := append([]time.Duration(nil), s.latency...)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i] < sorted[j] })
	at := func(q float64) time.Duration {
		index := int(float64(len(sorted)-1) * q)
		return sorted[index]
	}
	return len(sorted), at(0.5), at(0.95), at(0.99), sorted[len(sorted)-1]
}

func main() {
	base := flag.String("base", "http://127.0.0.1:12000", "classroom server base URL")
	token := flag.String("token", "", "teacher publish token (required)")
	viewers := flag.Int("viewers", 100, "how many student streams to open")
	rounds := flag.Int("rounds", 20, "how many snapshots to publish")
	interval := flag.Duration("interval", 250*time.Millisecond, "time between published snapshots")
	timeout := flag.Duration("timeout", 15*time.Second, "how long to wait for a stream or a snapshot")
	flag.Parse()
	if *token == "" {
		fmt.Fprintln(os.Stderr, "a teacher token is required: -token <token>")
		os.Exit(2)
	}

	ctx, cancel := context.WithTimeout(context.Background(), time.Duration(*rounds+2)*(*interval+*timeout))
	defer cancel()

	share, err := createShare(ctx, *base, *token)
	if err != nil {
		fmt.Fprintf(os.Stderr, "could not create a share: %v\n", err)
		os.Exit(1)
	}
	jar, err := openShare(ctx, *base, share)
	if err != nil {
		fmt.Fprintf(os.Stderr, "could not open the share: %v\n", err)
		os.Exit(1)
	}

	fmt.Printf("room %s · share %s · %d viewers · %d rounds\n", share.Room, share.ID, *viewers, *rounds)

	stats := &sample{}
	var wg sync.WaitGroup
	ready := make(chan struct{}, *viewers)
	started := time.Now()
	for index := 0; index < *viewers; index++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			streamViewer(ctx, *base, share.Room, jar, stats, ready)
		}()
	}
	// every stream must be open before the first snapshot, or the first latency figure is meaningless
	for index := 0; index < *viewers; index++ {
		select {
		case <-ready:
		case <-time.After(*timeout):
			fmt.Fprintf(os.Stderr, "only %d of %d viewers opened a stream in %s\n", index, *viewers, *timeout)
			os.Exit(1)
		}
	}
	opened := time.Since(started)

	publisher := &http.Client{Timeout: *timeout}
	for round := 0; round < *rounds; round++ {
		stamp := time.Now().UnixNano()
		body := fmt.Sprintf(`{"title":"load t=%d","subject":"load","revision":%d}`, stamp, round+1)
		request, err := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("%s/api/classroom/%s/state", *base, share.Room), strings.NewReader(body))
		if err != nil {
			fmt.Fprintf(os.Stderr, "publish: %v\n", err)
			os.Exit(1)
		}
		request.Header.Set("content-type", "application/json")
		request.Header.Set("x-vclass-token", *token)
		request.Header.Set("x-vclass-publisher", "loadtest")
		request.Header.Set("x-vclass-revision", fmt.Sprint(round+1))
		response, err := publisher.Do(request)
		if err != nil {
			fmt.Fprintf(os.Stderr, "publish: %v\n", err)
			os.Exit(1)
		}
		response.Body.Close()
		if response.StatusCode != http.StatusOK && response.StatusCode != http.StatusCreated {
			fmt.Fprintf(os.Stderr, "publish answered %d\n", response.StatusCode)
			os.Exit(1)
		}
		time.Sleep(*interval)
	}
	// let the last snapshot land before reading the numbers
	time.Sleep(2 * time.Second)
	cancel()
	wg.Wait()

	count, p50, p95, p99, worst := stats.summary()
	fmt.Printf("opened %d streams in %s\n", *viewers, opened.Round(time.Millisecond))
	fmt.Printf("snapshots received %d · dropped %d\n", count, stats.dropped)
	if count > 0 {
		fmt.Printf("fan-out latency p50 %s · p95 %s · p99 %s · max %s\n",
			p50.Round(time.Microsecond), p95.Round(time.Microsecond), p99.Round(time.Microsecond), worst.Round(time.Microsecond))
	}
}

type share struct {
	ID   string `json:"id"`
	Room string `json:"room"`
}

func createShare(ctx context.Context, base, token string) (share, error) {
	var out struct {
		Share share `json:"share"`
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/api/share", strings.NewReader(`{}`))
	if err != nil {
		return share{}, err
	}
	request.Header.Set("content-type", "application/json")
	request.Header.Set("x-vclass-token", token)
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return share{}, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK && response.StatusCode != http.StatusCreated {
		return share{}, fmt.Errorf("the classroom answered %d", response.StatusCode)
	}
	if err := json.NewDecoder(response.Body).Decode(&out); err != nil {
		return share{}, err
	}
	if out.Share.ID == "" || out.Share.Room == "" {
		return share{}, fmt.Errorf("the share answer has no id or room")
	}
	return out.Share, nil
}

// openShare trades the share id for the ticket cookie a student's stream needs; one jar serves every viewer.
func openShare(ctx context.Context, base string, target share) (*cookiejar.Jar, error) {
	jar, err := cookiejar.New(nil)
	if err != nil {
		return nil, err
	}
	client := &http.Client{Jar: jar, Timeout: 10 * time.Second}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, fmt.Sprintf("%s/api/share/%s/open", base, target.ID), strings.NewReader(`{}`))
	if err != nil {
		return nil, err
	}
	request.Header.Set("content-type", "application/json")
	response, err := client.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK && response.StatusCode != http.StatusCreated {
		return nil, fmt.Errorf("open answered %d", response.StatusCode)
	}
	return jar, nil
}

// streamViewer holds one student stream open and times every snapshot it receives.
func streamViewer(ctx context.Context, base, room string, jar *cookiejar.Jar, stats *sample, ready chan<- struct{}) {
	client := &http.Client{Jar: jar}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("%s/api/classroom/%s/stream", base, room), nil)
	if err != nil {
		stats.drop()
		ready <- struct{}{}
		return
	}
	response, err := client.Do(request)
	if err != nil {
		stats.drop()
		ready <- struct{}{}
		return
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK && response.StatusCode != http.StatusCreated {
		stats.drop()
		ready <- struct{}{}
		return
	}
	ready <- struct{}{}
	scanner := bufio.NewScanner(response.Body)
	scanner.Buffer(make([]byte, 0, 64*1024), 8*1024*1024)
	for scanner.Scan() {
		line := scanner.Text()
		if !strings.HasPrefix(line, "data:") {
			continue
		}
		payload := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
		index := strings.Index(payload, "load t=")
		if index < 0 {
			continue
		}
		rest := payload[index+len("load t="):]
		end := strings.IndexByte(rest, '"')
		if end < 0 {
			continue
		}
		var stamp int64
		if _, err := fmt.Sscan(rest[:end], &stamp); err != nil || stamp == 0 {
			continue
		}
		stats.add(time.Duration(time.Now().UnixNano() - stamp))
	}
}
