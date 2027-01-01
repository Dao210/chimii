package handler

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/chimii-ai/chimii/server/internal/apps/hanzi"
	"github.com/chimii-ai/chimii/server/internal/platform/access"
	workspaceguard "github.com/chimii-ai/chimii/server/internal/platform/workspace"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5"
)

func (h *Handler) hanziLearner(w http.ResponseWriter, r *http.Request, parentOnly bool) (db.HasHanziAccessParams, bool) {
	var key db.HasHanziAccessParams
	actor, ok := access.Current(w, r)
	if !ok {
		return key, false
	}
	key.WorkspaceID, key.ParentUserID, key.ProfileID = actor.WorkspaceID, actor.UserID, actor.ChildProfileID
	requested := r.URL.Query().Get("profile_id")
	if key.ProfileID.Valid {
		if parentOnly || (requested != "" && requested != uuidToString(key.ProfileID)) {
			writeError(w, 403, "parent unlock required")
			return key, false
		}
	} else {
		key.ProfileID, ok = parseUUIDOrBadRequest(w, requested, "profile_id")
		if !ok {
			return key, false
		}
	}
	_, err := h.Queries.GetChildProfileForParent(r.Context(), db.GetChildProfileForParentParams{
		WorkspaceID: key.WorkspaceID, ParentUserID: key.ParentUserID, ID: key.ProfileID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, 404, "profile not found")
		return key, false
	}
	if err != nil {
		writeError(w, 500, "could not read profile")
		return key, false
	}
	return key, true
}

func (h *Handler) requireHanziAccess(w http.ResponseWriter, r *http.Request, parentOnly bool) (db.HasHanziAccessParams, bool) {
	key, ok := h.hanziLearner(w, r, parentOnly)
	if !ok {
		return key, false
	}
	active, err := h.Queries.HasHanziAccess(r.Context(), key)
	if err != nil {
		writeError(w, 500, "could not check access")
		return key, false
	}
	if !active {
		writeError(w, 403, "activation required")
	}
	return key, active
}

func (h *Handler) HanziAccess(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	key, ok := h.hanziLearner(w, r, r.Method == http.MethodPost)
	if !ok {
		return
	}
	ctx := r.Context()
	if r.Method == http.MethodGet {
		active, err := h.Queries.HasHanziAccess(ctx, key)
		if err != nil {
			writeError(w, 500, "could not check access")
			return
		}
		writeJSON(w, 200, map[string]bool{"active": active})
		return
	}
	var input struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&input); err != nil {
		writeError(w, 400, "invalid code")
		return
	}
	hash, valid := hanzi.CodeHash(input.Code)
	if !valid {
		writeError(w, 400, "invalid or unavailable code")
		return
	}
	tx, err := h.TxStarter.Begin(ctx)
	if err != nil {
		writeError(w, 500, "could not start activation")
		return
	}
	defer tx.Rollback(ctx)
	q := h.Queries.WithTx(tx)
	if err := workspaceguard.LockWrite(ctx, q, key.WorkspaceID, key.ParentUserID); err != nil {
		writeError(w, 404, "membership not found")
		return
	}
	// Serialize requests for one learner before touching any one-time code.
	if _, err = q.LockHanziLearner(ctx, db.LockHanziLearnerParams(key)); err != nil {
		writeError(w, 404, "profile not found")
		return
	}
	active, err := q.HasHanziAccess(ctx, key)
	if err != nil {
		writeError(w, 500, "could not check access")
		return
	}
	if !active {
		n, err := q.RedeemHanziCode(ctx, db.RedeemHanziCodeParams{
			WorkspaceID: key.WorkspaceID, ParentUserID: key.ParentUserID,
			ProfileID: key.ProfileID, CodeHash: hash,
		})
		if err != nil {
			writeError(w, 500, "could not activate")
			return
		}
		if n == 0 {
			writeError(w, 400, "invalid or unavailable code")
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		writeError(w, 500, "could not confirm activation")
		return
	}
	writeJSON(w, 200, map[string]bool{"active": true})
}
