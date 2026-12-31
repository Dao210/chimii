package handler

import (
	"net/http"
	"net/url"

	"github.com/chimii-ai/chimii/server/internal/auth"
	"github.com/chimii-ai/chimii/server/internal/middleware"
	"github.com/chimii-ai/chimii/server/internal/platform/access"
)

// The authenticated native app opens the same first-party web origin in an
// isolated WebView. Reuse the verified login JWT (no new token or longer
// lifetime). The URL never contains a credential or a supplied redirect.
func (h *Handler) HanziMobile(w http.ResponseWriter, r *http.Request) {
	token, ok := middleware.LoginBearer(r)
	if !ok || r.Header.Get("X-Client-Platform") != "mobile" || r.Header.Get("Origin") != "" {
		writeError(w, 403, "mobile login required")
		return
	}
	actor, ok := access.Current(w, r)
	if !ok {
		return
	}
	ws := actor.WorkspaceID
	workspace, err := h.Queries.GetWorkspace(r.Context(), ws)
	if err != nil {
		writeError(w, 404, "workspace not found")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	if err := auth.SetAuthCookies(w, token); err != nil {
		writeError(w, 500, "could not open practice")
		return
	}
	http.SetCookie(w, &http.Cookie{Name: "chimii_logged_in", Value: "1", Path: "/", SameSite: http.SameSiteStrictMode, Secure: r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https"})
	http.Redirect(w, r, "/"+url.PathEscape(workspace.Slug)+"/hanzi", http.StatusSeeOther)
}
