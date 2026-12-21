// Local transport for the AnimeLib CDN which requires TLS 1.3 on webOS 4.
package main

import (
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"
)

func main() {
	pem, err := os.ReadFile(os.Args[1])
	roots := x509.NewCertPool()
	if err != nil || !roots.AppendCertsFromPEM(pem) {
		os.Exit(1)
	}
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		os.Exit(2)
	}
	defer ln.Close()
	go func() { io.Copy(io.Discard, os.Stdin); ln.Close() }()
	client := &http.Client{Transport: &http.Transport{
		TLSClientConfig:       &tls.Config{RootCAs: roots, MinVersion: tls.VersionTLS13},
		ResponseHeaderTimeout: 10 * time.Second, TLSHandshakeTimeout: 8 * time.Second,
		DialContext:     (&net.Dialer{Timeout: 7 * time.Second}).DialContext,
		MaxConnsPerHost: 4, IdleConnTimeout: 30 * time.Second, DisableCompression: true,
	}, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	valid := regexp.MustCompile("^/uploads/converted_videos/anime/([0-9]+/players/[0-9]+/)?[a-zA-Z0-9._-]+[.]mp4$")
	ranges := regexp.MustCompile("^bytes=[0-9]+-[0-9]*$")
	srv := &http.Server{ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 10 * time.Second, MaxHeaderBytes: 4096}
	srv.Handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		file := r.URL.EscapedPath()
		part := r.Header.Get("Range")
		if r.Method != "GET" || !valid.MatchString(file) || strings.Contains(file, "..") || (part != "" && !ranges.MatchString(part)) {
			w.WriteHeader(400)
			return
		}
		req, e := http.NewRequestWithContext(r.Context(), "GET", "https://video2.cdnlibs.org/"+file, nil)
		if e != nil {
			w.WriteHeader(400)
			return
		}
		req.Header.Set("Referer", "https://animelib.org/")
		req.Header.Set("User-Agent", "Mozilla/5.0 (Web0S; Linux/SmartTV)")
		if part != "" {
			req.Header.Set("Range", part)
		}
		res, e := client.Do(req)
		if e != nil {
			w.WriteHeader(502)
			return
		}
		defer res.Body.Close()
		for _, k := range []string{"Content-Length", "Content-Type", "Content-Range", "Accept-Ranges"} {
			if v := res.Header.Get(k); v != "" {
				w.Header().Set(k, v)
			}
		}
		w.WriteHeader(res.StatusCode)
		io.Copy(w, res.Body)
	})
	fmt.Println(ln.Addr().(*net.TCPAddr).Port)
	srv.Serve(ln)
}
