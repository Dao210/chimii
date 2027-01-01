package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/chimii-ai/chimii/server/internal/apps/hanzi"
	workspaceguard "github.com/chimii-ai/chimii/server/internal/platform/workspace"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5"
)

// Mutations only accept commands. A stale request, including a retry after a
// lost response, cannot consume a second node or overwrite another device.
func (h *Handler) HanziProgress(w http.ResponseWriter, r *http.Request) {
	manage := strings.HasSuffix(r.URL.Path, "/records")
	learner, ok := h.requireHanziAccess(w, r, manage)
	if !ok {
		return
	}
	ws, user, profile := learner.WorkspaceID, learner.ParentUserID, learner.ProfileID
	key := db.GetHanziStateParams{WorkspaceID: ws, ParentUserID: user, Scope: "profile:" + uuidToString(profile)}
	p := hanzi.Progress{Records: map[string]*hanzi.Record{}}
	revision, ok := h.readHanzi(w, r, key, &p)
	if !ok {
		return
	}
	if p.Zone == "" {
		if u, err := h.Queries.GetUser(r.Context(), user); err == nil && u.Timezone.Valid {
			p.Zone = u.Timezone.String
		}
		if p.Zone == "" {
			p.Zone = r.URL.Query().Get("tz")
		}
	}
	loc, err := time.LoadLocation(p.Zone)
	if err != nil || loc == nil || p.Zone == "" || p.Zone == "Local" {
		loc = time.UTC
		p.Zone = "UTC"
	}
	p.Today = time.Now().In(loc).Format(time.DateOnly)
	p.UpdateCorrectDates()
	if r.Method == http.MethodGet {
		writeHanzi(w, p, revision)
		return
	}
	var a hanzi.Action
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 12<<20)).Decode(&a) != nil {
		writeError(w, 400, "invalid practice")
		return
	}
	if a.Revision != revision {
		writeError(w, 409, "refresh progress")
		return
	}
	if !p.Apply(a, manage) {
		writeError(w, 400, "invalid practice")
		return
	}
	h.saveHanzi(w, r, key, p, revision)
}
func writeHanzi(w http.ResponseWriter, data any, revision int64) {
	writeJSON(w, 200, map[string]any{"revision": revision, "data": data})
}
func (h *Handler) readHanzi(w http.ResponseWriter, r *http.Request, key db.GetHanziStateParams, dst any) (int64, bool) {
	row, err := h.Queries.GetHanziState(r.Context(), key)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, true
	}
	if err != nil || json.Unmarshal(row.Data, dst) != nil {
		writeError(w, 500, "could not load practice data")
		return 0, false
	}
	return row.Revision, true
}
func (h *Handler) saveHanzi(w http.ResponseWriter, r *http.Request, key db.GetHanziStateParams, value any, revision int64) {
	raw, err := json.Marshal(value)
	if err != nil || len(raw) > 12<<20 {
		writeError(w, 413, "practice data too large")
		return
	}
	tx, err := h.TxStarter.Begin(r.Context())
	if err != nil {
		writeError(w, 500, "could not begin practice update")
		return
	}
	defer tx.Rollback(r.Context())
	q := h.Queries.WithTx(tx)
	if err = workspaceguard.LockWrite(r.Context(), q, key.WorkspaceID, key.ParentUserID); err != nil {
		writeError(w, 404, "membership not found")
		return
	}
	row, err := q.SaveHanziState(r.Context(), db.SaveHanziStateParams{WorkspaceID: key.WorkspaceID, ParentUserID: key.ParentUserID, Scope: key.Scope, Data: raw, ExpectedRevision: revision})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, 409, "refresh practice data")
		return
	}
	if err != nil || tx.Commit(r.Context()) != nil {
		writeError(w, 500, "could not save practice data")
		return
	}
	writeHanzi(w, value, row.Revision)
}
