//go:build !embed

package webui

import (
	"errors"
	"io/fs"
	"testing"
)

func TestFSDoesNotExposeAnIndexWithoutEmbedTag(t *testing.T) {
	f, err := FS.Open("index.html")
	if f != nil {
		_ = f.Close()
		t.Fatal("FS.Open(index.html) returned a file without the embed tag")
	}
	if !errors.Is(err, fs.ErrNotExist) {
		t.Fatalf("FS.Open(index.html) error = %v, want fs.ErrNotExist", err)
	}
}
