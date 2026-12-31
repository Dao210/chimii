package access

import (
	"net/http/httptest"
	"testing"

	workspaceguard "github.com/chimii-ai/chimii/server/internal/platform/workspace"
	"github.com/chimii-ai/chimii/server/internal/util"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/google/uuid"
)

func TestActorRejectsMismatchedMembershipAndInvalidChild(t *testing.T) {
	ws, user, child := uuid.NewString(), uuid.NewString(), uuid.NewString()
	r := httptest.NewRequest("GET", "/", nil)
	r = r.WithContext(workspaceguard.SetMemberContext(r.Context(), ws, db.Member{UserID: util.MustParseUUID(user), WorkspaceID: util.MustParseUUID(ws), Role: "member"}))
	r.Header.Set("X-User-ID", uuid.NewString())
	if _, ok := Current(httptest.NewRecorder(), r); ok {
		t.Fatal("wrong member")
	}
	r.Header.Set("X-User-ID", user)
	r.Header.Set("X-Actor-Source", "child_session")
	if _, ok := Current(httptest.NewRecorder(), r); ok {
		t.Fatal("missing child")
	}
	r.Header.Set("X-Child-Profile-ID", child)
	a, ok := Current(httptest.NewRecorder(), r)
	if !ok || a.Role != "member" || a.ChildProfileID != util.MustParseUUID(child) {
		t.Fatal(a)
	}
}
