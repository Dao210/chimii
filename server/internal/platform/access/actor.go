package access

import (
	"encoding/json"
	"net/http"

	workspaceguard "github.com/chimii-ai/chimii/server/internal/platform/workspace"
	"github.com/chimii-ai/chimii/server/internal/util"
	"github.com/jackc/pgx/v5/pgtype"
)

// Actor is bound to the authenticated request, never selected by the request body.
type Actor struct {
	WorkspaceID, UserID, ChildProfileID pgtype.UUID
	Role                                string
}

func Current(w http.ResponseWriter, r *http.Request) (Actor, bool) {
	deny := func(code int, msg string) (Actor, bool) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
		return Actor{}, false
	}
	ws, err := util.ParseUUID(workspaceguard.WorkspaceIDFromContext(r.Context()))
	if err != nil {
		return deny(400, "invalid workspace")
	}
	user, err := util.ParseUUID(r.Header.Get("X-User-ID"))
	if err != nil {
		return deny(401, "user not authenticated")
	}
	member, ok := workspaceguard.MemberFromContext(r.Context())
	if !ok || (member.UserID.Valid && member.UserID != user) || (member.WorkspaceID.Valid && member.WorkspaceID != ws) {
		return deny(403, "invalid membership")
	}
	actor := Actor{WorkspaceID: ws, UserID: user, Role: member.Role}
	if r.Header.Get("X-Actor-Source") == "child_session" {
		actor.ChildProfileID, err = util.ParseUUID(r.Header.Get("X-Child-Profile-ID"))
		if err != nil {
			return deny(401, "child profile is invalid")
		}
	}
	return actor, true
}

func (a Actor) Key() string {
	return ActorKey(a.ChildProfileID)
}

func ActorKey(child pgtype.UUID) string {
	if child.Valid {
		return util.UUIDToString(child)
	}
	return "parent"
}
