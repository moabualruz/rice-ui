//go:build !embed

// Package webui exposes the built SPA as an fs.FS. By default (no `embed` build tag) it is empty, so
// `go build ./...` and CI work without a compiled frontend; the production binary is built with
// `-tags embed` (after `npm run build`) to bundle web/dist. See deploy docs.
package webui

import "io/fs"

// FS is the embedded SPA filesystem; empty unless built with -tags embed.
var FS fs.FS = emptyFS{}

type emptyFS struct{}

func (emptyFS) Open(string) (fs.File, error) { return nil, fs.ErrNotExist }
