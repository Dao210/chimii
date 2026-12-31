package middleware

import (
	"net/http"

	"github.com/chimii-ai/chimii/server/internal/apps"
)

// ChildCapabilities is the authoritative product boundary for mch_ sessions.
// Frontend menu hiding is presentational; this middleware prevents a child
// token from calling parent/work-management APIs directly.
func ChildCapabilities(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Actor-Source") != "child_session" {
			next.ServeHTTP(w, r)
			return
		}
		path := r.URL.EscapedPath()
		if path == "" {
			path = r.URL.Path
		}
		allowed := (path == "/api/me" && r.Method == http.MethodGet) ||
			((path == "/api/workspaces" || path == "/api/workspaces/") && r.Method == http.MethodGet) ||
			(path == "/api/child-mode" && r.Method == http.MethodGet) ||
			(path == "/api/child-mode/exit" && r.Method == http.MethodPost) ||
			apps.ChildAllowed(r.Method, path)
		if !allowed {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"error":"parent unlock required","code":"child_capability_denied"}`))
			return
		}
		next.ServeHTTP(w, r)
	})
}
