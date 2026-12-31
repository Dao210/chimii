package circuit

import (
	"net/http"

	"github.com/chimii-ai/chimii/server/internal/platform/registry"
)

type API interface {
	ListCircuitKits(http.ResponseWriter, *http.Request)
	GetCircuitCatalog(http.ResponseWriter, *http.Request)
	GetCircuitInventory(http.ResponseWriter, *http.Request)
	SaveCircuitInventory(http.ResponseWriter, *http.Request)
	CreateCircuitCreation(http.ResponseWriter, *http.Request)
	ListCircuitCreations(http.ResponseWriter, *http.Request)
	GetCircuitCreation(http.ResponseWriter, *http.Request)
	UpdateCircuitProgress(http.ResponseWriter, *http.Request)
	ListCircuitTrials(http.ResponseWriter, *http.Request)
	CreateCircuitTrial(http.ResponseWriter, *http.Request)
}

// An empty child action is parent-only.
var Routes = []registry.Endpoint[API]{
	registry.Bind("GET", "/api/circuit/kits", "circuit:read", API.ListCircuitKits),
	registry.Bind("GET", "/api/circuit/catalog", "circuit:read", API.GetCircuitCatalog),
	registry.Bind("GET", "/api/circuit/inventory/{kitID}", "circuit:inventory:read", API.GetCircuitInventory),
	registry.Bind("PUT", "/api/circuit/inventory/{kitID}", "", API.SaveCircuitInventory),
	registry.Bind("POST", "/api/circuit/creations", "circuit:create", API.CreateCircuitCreation),
	registry.Bind("GET", "/api/circuit/creations", "circuit:read", API.ListCircuitCreations),
	registry.Bind("GET", "/api/circuit/creations/{id}", "circuit:read", API.GetCircuitCreation),
	registry.Bind("PUT", "/api/circuit/creations/{id}/progress", "circuit:progress", API.UpdateCircuitProgress),
	registry.Bind("GET", "/api/circuit/creations/{id}/trials", "circuit:trials", API.ListCircuitTrials),
	registry.Bind("POST", "/api/circuit/creations/{id}/trials", "circuit:trials", API.CreateCircuitTrial),
}
