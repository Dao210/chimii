package hanzi

import (
	"net/http"

	"github.com/chimii-ai/chimii/server/internal/platform/registry"
)

type API interface {
	HanziAccess(http.ResponseWriter, *http.Request)
	HanziMobile(http.ResponseWriter, *http.Request)
	HanziProgress(http.ResponseWriter, *http.Request)
	HanziLibrary(http.ResponseWriter, *http.Request)
}

// An empty child action is parent-only.
var Routes = []registry.Endpoint[API]{
	registry.Bind("GET", "/api/hanzi/access", "hanzi:read", API.HanziAccess),
	registry.Bind("POST", "/api/hanzi/redeem", "", API.HanziAccess),
	registry.Bind("GET", "/api/hanzi/mobile", "", API.HanziMobile),
	registry.Bind("GET", "/api/hanzi/progress", "hanzi:read", API.HanziProgress),
	registry.Bind("POST", "/api/hanzi/practice", "hanzi:practice", API.HanziProgress),
	registry.Bind("POST", "/api/hanzi/records", "", API.HanziProgress),
	registry.Bind("GET", "/api/hanzi/library", "hanzi:read", API.HanziLibrary),
	registry.Bind("PUT", "/api/hanzi/library", "", API.HanziLibrary),
	registry.Bind("GET", "/api/hanzi/drafts", "", API.HanziLibrary),
	registry.Bind("PUT", "/api/hanzi/drafts", "", API.HanziLibrary),
}
