package handler

import (
	"encoding/json"
	"net/http"
	"slices"
	"time"

	"github.com/chimii-ai/chimii/server/internal/platform/access"
	"github.com/chimii-ai/chimii/server/internal/platform/registry"
	"github.com/chimii-ai/chimii/server/internal/util"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5/pgtype"
)

func (h *Handler) ListInventions(w http.ResponseWriter, r *http.Request) {
	actor, ok := access.Current(w, r)
	if !ok {
		return
	}
	ws, user, child := actor.WorkspaceID, actor.UserID, actor.ChildProfileID
	p := db.ListInventionSummariesParams{WorkspaceID: ws, CreatorUserID: user, ChildProfileID: child, ActorKey: actor.Key(), PageSize: 41}
	for _, id := range clientApps(r) {
		if app, ok := registry.Lookup(id); ok && app.Creation != "" {
			p.Kinds = append(p.Kinds, app.Creation)
		}
	}
	if len(p.Kinds) == 0 {
		writeJSON(w, 200, map[string]any{"creations": []any{}, "next_cursor": ""})
		return
	}
	if cursor := r.URL.Query().Get("before"); cursor != "" {
		var v struct {
			Time time.Time
			ID   string
			Kind string
		}
		if json.Unmarshal([]byte(cursor), &v) != nil {
			writeError(w, 400, "invalid cursor")
			return
		}
		id, err := util.ParseUUID(v.ID)
		if err != nil || v.Time.IsZero() || !slices.Contains(p.Kinds, v.Kind) {
			writeError(w, 400, "invalid cursor")
			return
		}
		p.BeforeTime = pgtype.Timestamptz{Time: v.Time, Valid: true}
		p.BeforeID = id
		p.BeforeKind = v.Kind
	}
	rows, err := h.Queries.ListInventionSummaries(r.Context(), p)
	if err != nil {
		writeError(w, 500, "could not load creations")
		return
	}
	next := ""
	if len(rows) > 40 {
		rows = rows[:40]
		v := rows[39]
		encoded, _ := json.Marshal(map[string]any{"Time": v.CreatedAt.Time, "ID": uuidToString(v.ID), "Kind": v.Kind})
		next = string(encoded)
	}
	writeJSON(w, 200, map[string]any{"creations": rows, "next_cursor": next})
}
