package main

import (
	"embed"
	"fmt"
	"io/fs"
	"net"
	"net/http"
)

//go:embed dist
var assets embed.FS

func main() {
	content, err := fs.Sub(assets, "dist")
	if err != nil {
		panic(err)
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		panic(err)
	}
	handler := http.StripPrefix("/nested/ui/", http.FileServer(http.FS(content)))
	fmt.Println("RICE_UI_EMBED_URL=http://" + listener.Addr().String() + "/nested/ui/")
	err = http.Serve(listener, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", "default-src 'self'")
		handler.ServeHTTP(w, r)
	}))
	if err != nil {
		panic(err)
	}
}
