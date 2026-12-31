package apps

import (
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/chimii-ai/chimii/server/internal/platform/registry"
	"github.com/go-chi/chi/v5"
)

func TestAppContracts(t *testing.T) {
	r := chi.NewRouter()
	Mount(r, nil)
	seen := map[string]bool{}
	if err := chi.Walk(r, func(_, path string, _ http.Handler, _ ...func(http.Handler) http.Handler) error {
		parts := strings.Split(path, "/")
		if len(parts) >= 4 {
			seen[parts[2]] = true
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	for _, id := range registry.IDs("") {
		if cleaners[id] == nil || !seen[id] {
			t.Fatalf("incomplete module %s", id)
		}
	}
	want := []string{"build:create", "creations:read", "creations:export", "creations:progress", "inventory:read", "inventory:write", "circuit:create", "circuit:read", "circuit:progress", "circuit:inventory:read", "circuit:trials", "hanzi:read", "hanzi:practice"}
	for _, cap := range want {
		if !slices.Contains(ChildActions(), cap) {
			t.Fatalf("missing capability %s", cap)
		}
	}
	for _, path := range []string{"/api/circuit/creations//progress", "/api/hanzi/records", "/api/build/catalog/sync", "/api/hanzi/../records", "/api/circuit/inventory/a/extra"} {
		if ChildAllowed("GET", path) || ChildAllowed("PUT", path) {
			t.Fatal(path)
		}
	}
}

func TestChildPolicyFollowsRoutePrecedence(t *testing.T) {
	p := newChildPolicy()
	p.add("GET", "/api/sample/{id}", "sample:read")
	p.add("GET", "/api/sample/manage", "")
	if p.allowed("GET", "/api/sample/manage") || !p.allowed("GET", "/api/sample/123") || p.allowed("POST", "/api/sample/123") {
		t.Fatal("unexpected child access")
	}
	defer func() {
		if recover() == nil {
			t.Fatal("duplicate route was accepted")
		}
	}()
	p.add("GET", "/api/sample/manage", "sample:read")
}
