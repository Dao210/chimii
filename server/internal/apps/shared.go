package apps

import (
	"net/http"

	"github.com/chimii-ai/chimii/server/internal/platform/registry"
)

// Retain installed-client URLs for the platform conversation and works APIs.
type SharedAPI interface {
	CreateBuildSession(http.ResponseWriter, *http.Request)
	GetBuildConversation(http.ResponseWriter, *http.Request)
	ListInventions(http.ResponseWriter, *http.Request)
	GetBuildSession(http.ResponseWriter, *http.Request)
	SubmitBuildAnswers(http.ResponseWriter, *http.Request)
	CancelBuildSession(http.ResponseWriter, *http.Request)
}

var sharedRoutes = []registry.Endpoint[SharedAPI]{
	registry.Bind("GET", "/api/creations", "creations:read", SharedAPI.ListInventions),
	registry.Bind("POST", "/api/build/sessions", "build:create", SharedAPI.CreateBuildSession),
	registry.Bind("GET", "/api/build/conversations/{conversationID}", "build:create", SharedAPI.GetBuildConversation),
	registry.Bind("POST", "/api/build/conversations/{conversationID}/messages", "build:create", SharedAPI.CreateBuildSession),
	registry.Bind("GET", "/api/build/inventions", "creations:read", SharedAPI.ListInventions),
	registry.Bind("GET", "/api/build/sessions/{id}", "build:create", SharedAPI.GetBuildSession),
	registry.Bind("POST", "/api/build/sessions/{id}/answers", "build:create", SharedAPI.SubmitBuildAnswers),
	registry.Bind("POST", "/api/build/sessions/{id}/cancel", "build:create", SharedAPI.CancelBuildSession),
}
