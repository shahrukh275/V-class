package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	maxFeedBody  = 8 << 20 // one request, including the multipart envelope
	maxFeedFile  = 5 << 20 // one PDF/image
	maxFeedRooms = 4096
	maxFeedPosts = 200
	maxFeedFiles = 100
	maxFeedBytes = 64 << 20  // per room
	maxFeedTotal = 256 << 20 // across all rooms, so a hostile room set cannot exhaust the gateway
	maxFeedText  = 2_000
)

// Feed is the online room's notice board and private inbox. Teacher posts are public to the
// room; student messages and exam-paper photos are private and only the teacher can read them.
// With a data directory, metadata and file blobs are snapshotted beside the gateway so a restart
// does not clear the class; without one it stays in memory.
type Feed struct {
	mu    sync.Mutex
	rooms map[string]*roomFeed
	bytes int
	dir   string
}

type roomFeed struct {
	posts []Post
	files map[string]storedFile
	bytes int
}

type Post struct {
	ID       string `json:"id"`
	Kind     string `json:"kind"`
	Author   string `json:"author"`
	Name     string `json:"name,omitempty"`
	Text     string `json:"text,omitempty"`
	URL      string `json:"url,omitempty"`
	File     string `json:"file,omitempty"`
	Filename string `json:"filename,omitempty"`
	Mime     string `json:"mime,omitempty"`
	Size     int    `json:"size,omitempty"`
	Private  bool   `json:"private,omitempty"`
	At       int64  `json:"at"`
}

type storedFile struct {
	name    string
	mime    string
	data    []byte
	private bool
}

func NewFeed() *Feed {
	return &Feed{rooms: map[string]*roomFeed{}}
}

func (f *Feed) ServeHTTP(w http.ResponseWriter, r *http.Request, authorized func(*http.Request) bool) {
	room, action, fileID, ok := feedPath(r.URL.Path)
	if !ok {
		http.NotFound(w, r)
		return
	}
	switch action {
	case "feed":
		switch r.Method {
		case http.MethodGet:
			f.list(w, room, false)
		case http.MethodPost:
			if !authorized(r) {
				http.Error(w, "teacher token required", http.StatusUnauthorized)
				return
			}
			f.post(w, r, room, false)
		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	case "inbox":
		switch r.Method {
		case http.MethodGet:
			if !authorized(r) {
				http.Error(w, "teacher token required", http.StatusUnauthorized)
				return
			}
			f.list(w, room, true)
		case http.MethodPost:
			f.post(w, r, room, true)
		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	case "upload":
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		f.upload(w, r, room, authorized)
	case "file":
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		f.download(w, r, room, fileID, authorized)
	default:
		http.NotFound(w, r)
	}
}

func feedPath(path string) (room, action, fileID string, ok bool) {
	const prefix = "/api/gateway/room/"
	if !strings.HasPrefix(path, prefix) {
		return "", "", "", false
	}
	rest := strings.Trim(strings.TrimPrefix(path, prefix), "/")
	parts := strings.Split(rest, "/")
	if len(parts) < 2 || len(parts) > 3 || parts[0] == "" || !validRoom(parts[0]) {
		return "", "", "", false
	}
	room = parts[0]
	action = parts[1]
	if len(parts) == 3 {
		fileID = parts[2]
	}
	switch action {
	case "feed", "inbox", "upload":
		return room, action, "", len(parts) == 2
	case "file":
		return room, action, fileID, len(parts) == 3 && strings.HasPrefix(fileID, "f-")
	default:
		return "", "", "", false
	}
}

func (f *Feed) post(w http.ResponseWriter, r *http.Request, room string, private bool) {
	body, err := io.ReadAll(io.LimitReader(r.Body, maxFeedBody+1))
	if err != nil || len(body) > maxFeedBody {
		http.Error(w, "message is too large", http.StatusRequestEntityTooLarge)
		return
	}
	var incoming struct {
		Kind string `json:"kind"`
		Name string `json:"name"`
		Text string `json:"text"`
		URL  string `json:"url"`
	}
	if err := json.Unmarshal(body, &incoming); err != nil {
		http.Error(w, "message is not valid JSON", http.StatusBadRequest)
		return
	}
	incoming.Kind = strings.TrimSpace(incoming.Kind)
	incoming.Name = cleanName(incoming.Name)
	incoming.Text = strings.TrimSpace(incoming.Text)
	incoming.URL = strings.TrimSpace(incoming.URL)
	if incoming.Kind != "message" && incoming.Kind != "link" {
		http.Error(w, "kind must be message or link", http.StatusBadRequest)
		return
	}
	if private && incoming.Name == "" {
		http.Error(w, "a student message needs a name", http.StatusBadRequest)
		return
	}
	if incoming.Kind == "message" && (incoming.Text == "" || len(incoming.Text) > maxFeedText) {
		http.Error(w, "message needs 1..2000 characters", http.StatusBadRequest)
		return
	}
	if incoming.Kind == "link" {
		if len(incoming.URL) > 500 || !isHTTPURL(incoming.URL) {
			http.Error(w, "link must be an http(s) URL", http.StatusBadRequest)
			return
		}
		if len(incoming.Text) > maxFeedText {
			http.Error(w, "link caption is too long", http.StatusBadRequest)
			return
		}
	}
	post := Post{
		ID:      newID("p"),
		Kind:    incoming.Kind,
		Author:  "teacher",
		Name:    incoming.Name,
		Text:    incoming.Text,
		URL:     incoming.URL,
		Private: private,
		At:      time.Now().UnixMilli(),
	}
	if private {
		post.Author = "student"
	}
	if err := f.add(room, post); err != nil {
		http.Error(w, err.Error(), http.StatusTooManyRequests)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "post": post})
}

func (f *Feed) upload(w http.ResponseWriter, r *http.Request, room string, authorized func(*http.Request) bool) {
	teacher := authorized(r)
	if !teacher && hasTeacherCredential(r) {
		http.Error(w, "teacher token is not valid", http.StatusUnauthorized)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxFeedBody)
	if err := r.ParseMultipartForm(maxFeedFile + 1<<20); err != nil {
		http.Error(w, "upload is too large or not multipart", http.StatusRequestEntityTooLarge)
		return
	}
	defer func() { _ = r.MultipartForm.RemoveAll() }()
	name := cleanName(r.FormValue("name"))
	if !teacher && name == "" {
		http.Error(w, "a student upload needs a name", http.StatusBadRequest)
		return
	}
	caption := strings.TrimSpace(r.FormValue("caption"))
	if len(caption) > maxFeedText {
		http.Error(w, "caption is too long", http.StatusBadRequest)
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		http.Error(w, "a file is required", http.StatusBadRequest)
		return
	}
	defer func() { _ = file.Close() }()
	data, err := readLimited(file, maxFeedFile)
	if err != nil {
		http.Error(w, err.Error(), http.StatusRequestEntityTooLarge)
		return
	}
	mime := http.DetectContentType(data)
	if !allowedUpload(mime) {
		http.Error(w, "only PDF, PNG, JPEG or WebP files are accepted", http.StatusUnsupportedMediaType)
		return
	}
	filename := safeFilename(header.Filename)
	post := Post{
		ID:       newID("p"),
		Kind:     "file",
		Author:   "teacher",
		Name:     name,
		Text:     caption,
		File:     newID("f"),
		Filename: filename,
		Mime:     mime,
		Size:     len(data),
		Private:  !teacher,
		At:       time.Now().UnixMilli(),
	}
	if !teacher {
		post.Author = "student"
	}
	if err := f.addFile(room, post, storedFile{name: filename, mime: mime, data: data, private: post.Private}); err != nil {
		http.Error(w, err.Error(), http.StatusTooManyRequests)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "post": post})
}

func (f *Feed) list(w http.ResponseWriter, room string, private bool) {
	f.mu.Lock()
	entry := f.rooms[room]
	posts := []Post{}
	if entry != nil {
		for _, post := range entry.posts {
			if post.Private == private {
				posts = append(posts, post)
			}
		}
	}
	f.mu.Unlock()
	writeJSON(w, http.StatusOK, map[string]any{"posts": posts})
}

func (f *Feed) download(w http.ResponseWriter, r *http.Request, room, fileID string, authorized func(*http.Request) bool) {
	f.mu.Lock()
	entry := f.rooms[room]
	file, ok := storedFile{}, false
	if entry != nil {
		file, ok = entry.files[fileID]
	}
	f.mu.Unlock()
	if !ok {
		http.NotFound(w, r)
		return
	}
	if file.private && !authorized(r) {
		http.Error(w, "teacher token required", http.StatusUnauthorized)
		return
	}
	w.Header().Set("Content-Type", file.mime)
	w.Header().Set("Content-Length", fmt.Sprintf("%d", len(file.data)))
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'")
	disposition := "attachment"
	if strings.HasPrefix(file.mime, "image/") {
		disposition = "inline"
	}
	w.Header().Set("Content-Disposition", disposition+`; filename="`+file.name+`"`)
	_, _ = w.Write(file.data)
}

func (f *Feed) add(room string, post Post) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	entry, err := f.room(room)
	if err != nil {
		return err
	}
	if len(entry.posts) >= maxFeedPosts {
		return fmt.Errorf("room feed is full")
	}
	entry.posts = append(entry.posts, post)
	if err := f.saveLocked(); err != nil {
		entry.posts = entry.posts[:len(entry.posts)-1]
		f.dropEmpty(room, entry)
		return err
	}
	return nil
}

func (f *Feed) addFile(room string, post Post, file storedFile) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	entry, err := f.room(room)
	if err != nil {
		return err
	}
	if len(entry.posts) >= maxFeedPosts || len(entry.files) >= maxFeedFiles {
		return fmt.Errorf("room feed is full")
	}
	if _, exists := entry.files[post.File]; exists {
		return fmt.Errorf("room feed is full")
	}
	if entry.bytes+len(file.data) > maxFeedBytes {
		return fmt.Errorf("room file storage is full")
	}
	if f.bytes+len(file.data) > maxFeedTotal {
		return fmt.Errorf("gateway file storage is full")
	}
	if f.dir != "" {
		path := f.filePath(room, post.File)
		if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
			return err
		}
		if err := writeFileAtomic(path, file.data, 0o600); err != nil {
			return err
		}
	}
	entry.posts = append(entry.posts, post)
	entry.files[post.File] = file
	entry.bytes += len(file.data)
	f.bytes += len(file.data)
	if err := f.saveLocked(); err != nil {
		entry.posts = entry.posts[:len(entry.posts)-1]
		delete(entry.files, post.File)
		entry.bytes -= len(file.data)
		f.bytes -= len(file.data)
		if f.dir != "" {
			_ = os.Remove(f.filePath(room, post.File))
		}
		f.dropEmpty(room, entry)
		return err
	}
	return nil
}

func (f *Feed) room(id string) (*roomFeed, error) {
	entry := f.rooms[id]
	if entry == nil {
		if len(f.rooms) >= maxFeedRooms {
			return nil, fmt.Errorf("too many room feeds")
		}
		entry = &roomFeed{files: map[string]storedFile{}}
		f.rooms[id] = entry
	}
	return entry, nil
}

func readLimited(r io.Reader, limit int) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(r, int64(limit)+1))
	if err != nil {
		return nil, err
	}
	if len(data) > limit {
		return nil, fmt.Errorf("file is too large")
	}
	return data, nil
}

func allowedUpload(mime string) bool {
	switch mime {
	case "application/pdf", "image/png", "image/jpeg", "image/webp":
		return true
	default:
		return false
	}
}

func isHTTPURL(raw string) bool {
	target, err := url.Parse(raw)
	return err == nil && (target.Scheme == "http" || target.Scheme == "https") && target.Host != ""
}

func cleanName(raw string) string {
	clean := strings.TrimSpace(strings.Join(strings.Fields(raw), " "))
	runes := []rune(clean)
	if len(runes) > 64 {
		clean = string(runes[:64])
	}
	return clean
}

func safeFilename(raw string) string {
	name := filepath.Base(strings.ReplaceAll(raw, "\\", "/"))
	name = strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f || r == '"' || r == ';' {
			return -1
		}
		return r
	}, name)
	if name == "" || name == "." || name == ".." {
		return "upload"
	}
	runes := []rune(name)
	if len(runes) > 120 {
		name = string(runes[:120])
	}
	return name
}

func hasTeacherCredential(r *http.Request) bool {
	return r.Header.Get(teacherHeader) != "" || r.URL.Query().Get("token") != "" || func() bool {
		_, err := r.Cookie("vclass_gateway")
		return err == nil
	}()
}
