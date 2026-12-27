package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

const feedStoreSchema = 1

type persistedFeed struct {
	Schema int                          `json:"schema"`
	Rooms  map[string]persistedFeedRoom `json:"rooms"`
}

type persistedFeedRoom struct {
	Posts []Post                   `json:"posts"`
	Files map[string]persistedFile `json:"files"`
}

type persistedFile struct {
	Name    string `json:"name"`
	Mime    string `json:"mime"`
	Size    int    `json:"size"`
	Private bool   `json:"private"`
}

// NewFeedAt loads the class-feed metadata and file blobs saved beside the gateway. An empty
// directory keeps the old in-memory behaviour. A corrupt or oversized store fails startup.
func NewFeedAt(dir string) (*Feed, error) {
	f := NewFeed()
	f.dir = dir
	if dir == "" {
		return f, nil
	}
	if err := os.MkdirAll(filepath.Join(dir, "feed-files"), 0o700); err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(dir, "feed.json"))
	if os.IsNotExist(err) {
		return f, nil
	}
	if err != nil {
		return nil, err
	}
	var disk persistedFeed
	if err := json.Unmarshal(data, &disk); err != nil {
		return nil, err
	}
	if disk.Schema != feedStoreSchema || len(disk.Rooms) > maxFeedRooms {
		return nil, fmt.Errorf("feed.json is not a valid V-Class feed store")
	}
	for room, saved := range disk.Rooms {
		if len(room) == 0 || len(room) > 64 || !validRoom(room) || len(saved.Posts) > maxFeedPosts || len(saved.Files) > maxFeedFiles {
			return nil, fmt.Errorf("feed.json has an invalid room")
		}
		entry := &roomFeed{posts: append([]Post(nil), saved.Posts...), files: map[string]storedFile{}}
		for _, post := range entry.posts {
			if !validSavedPost(post) {
				return nil, fmt.Errorf("feed.json has an invalid post")
			}
		}
		for id, meta := range saved.Files {
			if !validFileID(id) || meta.Size < 0 || meta.Size > maxFeedFile || meta.Name == "" || safeFilename(meta.Name) != meta.Name || !allowedUpload(meta.Mime) {
				return nil, fmt.Errorf("feed.json has an invalid file")
			}
			blob, err := os.ReadFile(filepath.Join(dir, "feed-files", room, id))
			if err != nil {
				return nil, err
			}
			if len(blob) != meta.Size || http.DetectContentType(blob) != meta.Mime {
				return nil, fmt.Errorf("feed file %s does not match its metadata", id)
			}
			entry.files[id] = storedFile{name: meta.Name, mime: meta.Mime, data: blob, private: meta.Private}
			entry.bytes += len(blob)
			f.bytes += len(blob)
		}
		if entry.bytes > maxFeedBytes || f.bytes > maxFeedTotal {
			return nil, fmt.Errorf("feed store is too large")
		}
		for _, post := range entry.posts {
			if post.Kind != "file" {
				continue
			}
			file, ok := entry.files[post.File]
			if !ok || file.private != post.Private || file.name != post.Filename || file.mime != post.Mime || len(file.data) != post.Size {
				return nil, fmt.Errorf("feed post %s has no matching file", post.ID)
			}
		}
		f.rooms[room] = entry
	}
	return f, nil
}

func validSavedPost(post Post) bool {
	if post.ID == "" || !strings.HasPrefix(post.ID, "p-") || post.At <= 0 || (post.Author != "teacher" && post.Author != "student") {
		return false
	}
	if post.Private != (post.Author == "student") {
		return false
	}
	if cleanName(post.Name) != post.Name || len(post.Text) > maxFeedText {
		return false
	}
	switch post.Kind {
	case "message":
		return post.Text != "" && post.File == "" && post.URL == ""
	case "link":
		return isHTTPURL(post.URL) && len(post.URL) <= 500 && post.File == ""
	case "file":
		return validFileID(post.File) && post.Filename != "" && safeFilename(post.Filename) == post.Filename && allowedUpload(post.Mime) && post.Size >= 0 && post.Size <= maxFeedFile
	default:
		return false
	}
}

func validFileID(id string) bool {
	if len(id) != 18 || !strings.HasPrefix(id, "f-") {
		return false
	}
	for _, c := range id[2:] {
		if !((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f')) {
			return false
		}
	}
	return true
}

func (f *Feed) saveLocked() error {
	if f.dir == "" {
		return nil
	}
	disk := persistedFeed{Schema: feedStoreSchema, Rooms: map[string]persistedFeedRoom{}}
	for room, entry := range f.rooms {
		files := map[string]persistedFile{}
		for id, file := range entry.files {
			files[id] = persistedFile{Name: file.name, Mime: file.mime, Size: len(file.data), Private: file.private}
		}
		disk.Rooms[room] = persistedFeedRoom{Posts: append([]Post(nil), entry.posts...), Files: files}
	}
	data, err := json.Marshal(disk)
	if err != nil {
		return err
	}
	return writeFileAtomic(filepath.Join(f.dir, "feed.json"), data, 0o600)
}

func (f *Feed) filePath(room, id string) string {
	return filepath.Join(f.dir, "feed-files", room, id)
}

func (f *Feed) dropEmpty(room string, entry *roomFeed) {
	if len(entry.posts) == 0 && len(entry.files) == 0 {
		delete(f.rooms, room)
	}
}
