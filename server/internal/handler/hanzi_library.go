package handler

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/chimii-ai/chimii/server/internal/apps/hanzi"
	"github.com/chimii-ai/chimii/server/internal/platform/access"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
)

func (h *Handler) HanziLibrary(w http.ResponseWriter, r *http.Request) {
	actor, ok := access.Current(w, r)
	if !ok {
		return
	}
	ws, user, profile := actor.WorkspaceID, actor.UserID, actor.ChildProfileID
	draft := strings.HasSuffix(r.URL.Path, "/drafts")
	if profile.Valid && (draft || r.Method != http.MethodGet) {
		writeError(w, 403, "parent unlock required")
		return
	}
	scope := "library"
	if draft {
		scope = "drafts"
	}
	key := db.GetHanziStateParams{WorkspaceID: ws, ParentUserID: user, Scope: scope}
	data := map[string]hanzi.Glyph{}
	revision, ok := h.readHanzi(w, r, key, &data)
	if !ok {
		return
	}
	if r.Method == http.MethodGet {
		writeHanzi(w, data, revision)
		return
	}
	var req struct {
		Revision int64         `json:"revision"`
		Chars    []hanzi.Glyph `json:"chars"`
		Remove   string        `json:"remove"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 12<<20)).Decode(&req) != nil {
		writeError(w, 400, "invalid library")
		return
	}
	if req.Revision != revision {
		writeError(w, 409, "refresh library")
		return
	}
	if req.Remove != "" {
		delete(data, req.Remove)
	}
	for _, glyph := range req.Chars {
		if !glyph.Validate(draft) {
			writeError(w, 400, "invalid glyph")
			return
		}
		data[glyph.Char] = glyph
	}
	h.saveHanzi(w, r, key, data, revision)
}
