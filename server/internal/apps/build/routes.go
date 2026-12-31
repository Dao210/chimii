package build

import (
	"net/http"

	"github.com/chimii-ai/chimii/server/internal/platform/registry"
)

type API interface {
	GetBuildCatalog(http.ResponseWriter, *http.Request)
	ListBuildCatalogParts(http.ResponseWriter, *http.Request)
	GetLDrawCatalogSyncStatus(http.ResponseWriter, *http.Request)
	CreateLDrawCatalogSync(http.ResponseWriter, *http.Request)
	GetBuildCatalogPart(http.ResponseWriter, *http.Request)
	GetBrickInventory(http.ResponseWriter, *http.Request)
	PutBrickInventory(http.ResponseWriter, *http.Request)
	DeleteBrickInventory(http.ResponseWriter, *http.Request)
	ListBuildCreations(http.ResponseWriter, *http.Request)
	GetBuildCreation(http.ResponseWriter, *http.Request)
	GetBuildProgress(http.ResponseWriter, *http.Request)
	UpdateBuildProgress(http.ResponseWriter, *http.Request)
	ExportBuildCreationMPD(http.ResponseWriter, *http.Request)
}

// An empty child action is parent-only.
var Routes = []registry.Endpoint[API]{
	registry.Bind("GET", "/api/build/catalog", "build:create", API.GetBuildCatalog),
	registry.Bind("GET", "/api/build/catalog/parts", "build:create", API.ListBuildCatalogParts),
	registry.Bind("GET", "/api/build/catalog/sync", "", API.GetLDrawCatalogSyncStatus),
	registry.Bind("POST", "/api/build/catalog/sync", "", API.CreateLDrawCatalogSync),
	registry.Bind("GET", "/api/build/catalog/{catalogVersion}/parts/{partID}", "build:create", API.GetBuildCatalogPart),
	registry.Bind("GET", "/api/build/inventory", "inventory:read", API.GetBrickInventory),
	registry.Bind("PUT", "/api/build/inventory", "inventory:write", API.PutBrickInventory),
	registry.Bind("DELETE", "/api/build/inventory", "inventory:write", API.DeleteBrickInventory),
	registry.Bind("GET", "/api/build/creations", "creations:read", API.ListBuildCreations),
	registry.Bind("GET", "/api/build/creations/{id}", "creations:read", API.GetBuildCreation),
	registry.Bind("GET", "/api/build/creations/{id}/progress", "creations:read", API.GetBuildProgress),
	registry.Bind("PUT", "/api/build/creations/{id}/progress", "creations:progress", API.UpdateBuildProgress),
	registry.Bind("GET", "/api/build/creations/{id}/export.mpd", "creations:export", API.ExportBuildCreationMPD),
}
