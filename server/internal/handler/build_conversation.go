package handler

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/chimii-ai/chimii/server/internal/platform/access"
	"github.com/chimii-ai/chimii/server/internal/platform/ai"
	"github.com/chimii-ai/chimii/server/internal/util"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func buildRequestHash(v any) string {
	b := ai.JSON(v)
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

type buildMessageResponse struct {
	ID        string          `json:"id"`
	Sequence  int64           `json:"sequence"`
	SessionID string          `json:"session_id"`
	Role      string          `json:"role"`
	Kind      string          `json:"kind"`
	Content   string          `json:"content"`
	Metadata  json.RawMessage `json:"metadata"`
	CreatedAt string          `json:"created_at"`
}

func buildMessageResponseOf(v db.AIMessage) buildMessageResponse {
	return buildMessageResponse{uuidToString(v.ID), v.Sequence, uuidToString(v.SessionID), v.Role, v.Kind, v.Content, v.Metadata, v.CreatedAt.Time.UTC().Format(time.RFC3339)}
}

// Called inside the same fenced transaction as the outcome. Polling never
// appends messages; one deterministic event represents a committed outcome.
func appendBuildOutcome(ctx context.Context, q *db.Queries, id pgtype.UUID) error {
	s, err := q.GetAISessionForWorker(ctx, id)
	if err != nil {
		return err
	}
	if s.Status != "completed" && s.Status != "clarifying" && s.Status != "failed" {
		return nil
	}
	v := toBuildSessionResponse(s)
	kind, content := "message", v.Summary
	if s.Status == "clarifying" && v.Question != nil {
		kind, content = "question", v.Question.Prompt
	}
	if s.Status == "failed" {
		kind = "error"
		content = v.Message
		if content == "" {
			content = v.Error
		}
	}
	if s.ResultID.Valid {
		kind = "result"
	}
	_, err = q.AppendAIMessage(ctx, db.AppendAIMessageParams{ConversationID: s.ConversationID, SessionID: s.ID, Role: "assistant", Kind: kind, Content: content, EventKey: fmt.Sprintf("session:%s:%d:%s", uuidToString(s.ID), s.Revision, s.Status), Metadata: ai.JSON(v)})
	return err
}

func (h *Handler) GetBuildConversation(w http.ResponseWriter, r *http.Request) {
	actor, ok := access.Current(w, r)
	if !ok {
		return
	}
	ws, user, child := actor.WorkspaceID, actor.UserID, actor.ChildProfileID
	id, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "conversationID"), "conversation")
	if !ok {
		return
	}
	// Reads use the same parent-management policy as existing Build artifacts.
	root, err := h.Queries.GetAISessionInWorkspace(r.Context(), db.GetAISessionInWorkspaceParams{ID: id, WorkspaceID: ws, CreatorUserID: user, ChildProfileID: child})
	if err != nil || root.ConversationID != id {
		writeError(w, 404, "conversation not found")
		return
	}
	before := int64(0)
	if value := r.URL.Query().Get("before"); value != "" {
		before, err = strconv.ParseInt(value, 10, 64)
		if err != nil || before <= 0 {
			writeError(w, 400, "invalid cursor")
			return
		}
	}
	latest, err := h.Queries.LatestAIConversationSession(r.Context(), id)
	if err != nil {
		writeError(w, 500, "could not load conversation")
		return
	}
	rows, err := h.Queries.ListAIMessages(r.Context(), db.ListAIMessagesParams{ConversationID: id, BeforeSequence: before, PageSize: 51})
	if err != nil {
		writeError(w, 500, "could not load messages")
		return
	}
	next := ""
	if len(rows) > 50 {
		rows = rows[:50]
		next = strconv.FormatInt(rows[49].Sequence, 10)
	}
	items := make([]buildMessageResponse, 0, len(rows))
	for i := len(rows) - 1; i >= 0; i-- {
		items = append(items, buildMessageResponseOf(rows[i]))
	}
	var result *buildSessionResponse
	if row, e := h.Queries.LatestAIConversationResult(r.Context(), id); e == nil {
		v := toBuildSessionResponse(row)
		result = &v
	} else if !errors.Is(e, pgx.ErrNoRows) {
		writeError(w, 500, "could not load result")
		return
	}
	writeJSON(w, 200, map[string]any{"id": uuidToString(id), "session": toBuildSessionResponse(latest), "result": result, "messages": items, "next_cursor": next})
}

// The caller holds the actor advisory lock and membership lock. Continuations
// use exact actor scope, even when a parent may read a child's old conversation.
func (h *Handler) continueBuildRequest(w http.ResponseWriter, r *http.Request, q *db.Queries, req createBuildSessionRequest, ws, user, child pgtype.UUID, hash string) (pgtype.UUID, *db.AISession, bool) {
	pathID := chi.URLParam(r, "conversationID")
	if pathID == "" {
		return pgtype.UUID{}, nil, true
	}
	id, err := util.ParseUUID(pathID)
	if err != nil {
		writeError(w, 400, "invalid conversation")
		return id, nil, false
	}
	root, err := q.LockAISessionForAnswer(r.Context(), db.LockAISessionForAnswerParams{ID: id, WorkspaceID: ws, CreatorUserID: user, ChildProfileID: child})
	if err != nil || root.ConversationID != id {
		writeError(w, 404, "conversation not found")
		return id, nil, false
	}
	if prior, e := q.GetAIMessageByEvent(r.Context(), db.GetAIMessageByEventParams{ConversationID: id, EventKey: "request:" + req.ClientRequestID}); e == nil {
		if prior.RequestHash != hash {
			writeError(w, 409, "request ID already used for different content")
			return id, nil, false
		}
		s, e := q.GetAISessionForWorker(r.Context(), prior.SessionID)
		if e != nil {
			writeError(w, 500, "could not replay message")
			return id, nil, false
		}
		writeJSON(w, 202, toBuildSessionResponse(s))
		return id, nil, false
	} else if !errors.Is(e, pgx.ErrNoRows) {
		writeError(w, 500, "could not check message")
		return id, nil, false
	}
	latest, err := q.LatestAIConversationSession(r.Context(), id)
	if err != nil {
		writeError(w, 500, "could not load conversation")
		return id, nil, false
	}
	if req.ExpectedSessionID != uuidToString(latest.ID) || req.ExpectedRevision != latest.Revision {
		writeError(w, 409, "conversation changed; refresh before sending")
		return id, nil, false
	}
	if latest.ExpiresAt.Time.After(time.Now()) && (latest.Status == "queued" || latest.Status == "generating") {
		writeError(w, 409, "conversation is busy; wait or cancel")
		return id, nil, false
	}
	return id, &latest, true
}
