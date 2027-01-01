package handler

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/chimii-ai/chimii/server/internal/apps/hanzi"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
)

func (h *Handler) HanziLibrary(w http.ResponseWriter, r *http.Request) {
	draft := strings.HasSuffix(r.URL.Path, "/drafts")
	learner, ok := h.requireHanziAccess(w, r, draft || r.Method != http.MethodGet)
	if !ok {
		return
	}
	ws, user := learner.WorkspaceID, learner.ParentUserID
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
