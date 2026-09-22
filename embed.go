//go:build embed

package webui

import (
	"embed"
	"io/fs"
)

//go:embed all:dist
var distFS embed.FS

// FS is the built SPA (web/dist), embedded when compiled with -tags embed.
var FS fs.FS = mustSub()

func mustSub() fs.FS {
	s, err := fs.Sub(distFS, "dist")
	if err != nil {
		panic(err)
	}
	return s
}
