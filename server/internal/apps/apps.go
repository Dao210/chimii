// Package apps composes application modules. Applications never import siblings.
package apps

import (
	"net/http"
	"slices"
	"strings"

	"github.com/chimii-ai/chimii/server/internal/platform/registry"
	"github.com/go-chi/chi/v5"
)

func mount[T any](r chi.Router, endpoints []registry.Endpoint[T], h T) {
	for _, e := range endpoints {
		r.MethodFunc(e.Method, e.Path, func(w http.ResponseWriter, r *http.Request) { e.Handle(h, w, r) })
	}
}

// Index every route so a parent-only literal takes priority over a child
// wildcard exactly as it does in the application router.
type childPolicy struct {
	routes   *chi.Mux
	bindings map[string]string
}

func newChildPolicy() *childPolicy {
	return &childPolicy{routes: chi.NewRouter(), bindings: make(map[string]string)}
}

func (p *childPolicy) add(method, path, action string) {
	key := method + " " + path
	if _, exists := p.bindings[key]; exists {
		panic("duplicate app route " + key)
	}
	p.routes.MethodFunc(method, path, func(http.ResponseWriter, *http.Request) {})
	p.bindings[key] = action
}

func (p *childPolicy) allowed(method, path string) bool {
	if strings.Contains(path, "//") {
		return false
	}
	pattern := p.routes.Find(chi.NewRouteContext(), method, path)
	return pattern != "" && p.bindings[method+" "+pattern] != ""
}

var policy = newChildPolicy()
var actions []string

func register[T any](app string, endpoints []registry.Endpoint[T]) {
	if _, ok := registry.Lookup(app); app != "" && !ok {
		panic("missing app " + app)
	}
	for _, e := range endpoints {
		if (app != "" && !strings.HasPrefix(e.Path, "/api/"+app+"/")) || e.Handle == nil {
			panic("invalid app route " + e.Path)
		}
		policy.add(e.Method, e.Path, e.ChildAction)
		if e.ChildAction == "" {
			continue
		}
		if !slices.Contains(actions, e.ChildAction) {
			actions = append(actions, e.ChildAction)
		}
	}
}

func ChildActions() []string {
	result := slices.Clone(actions)
	slices.Sort(result)
	return result
}

func ChildAllowed(method, path string) bool { return policy.allowed(method, path) }
