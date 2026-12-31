package handler

import (
	"encoding/json"
	"net/http"
	"slices"
	"strings"

	"github.com/chimii-ai/chimii/server/internal/platform/registry"
)

// Client capabilities only filter presentation. They never grant permissions.
func clientApps(r *http.Request) []string {
	value := r.Header.Get("X-Client-Capabilities")
	if !strings.HasPrefix(value, "apps=") {
		return []string{"hanzi", "build", "circuit"}
	}
	selected := strings.Split(strings.TrimPrefix(value, "apps="), ",")
	return slices.DeleteFunc(registry.IDs(""), func(id string) bool { return !slices.Contains(selected, id) })
}

func (a workspaceApps) project(ids []string) workspaceApps {
	var result workspaceApps
	for _, id := range a.Pinned {
		if _, ok := registry.Lookup(id); ok && slices.Contains(ids, id) {
			result.Pinned = append(result.Pinned, id)
		}
	}
	result.Default = a.Default
	if !result.valid() && len(result.Pinned) > 0 {
		result.Default = result.Pinned[0]
	}
	return result
}

func (a *workspaceApps) preserveOtherApps(old workspaceApps, supported []string) {
	for _, id := range old.Pinned {
		if !slices.Contains(supported, id) && !slices.Contains(a.Pinned, id) {
			a.Pinned = append(a.Pinned, id)
			if old.Default == id {
				a.Default = id
			}
		}
	}
}

func projectWorkspace(r *http.Request, w WorkspaceResponse) WorkspaceResponse {
	w.AvailableApps = clientApps(r)
	var config workspaceApps
	if json.Unmarshal(w.AppConfig, &config) == nil {
		visible := config.project(w.AvailableApps)
		w.AppConfig = nil
		if len(visible.Pinned) > 0 {
			w.AppConfig, _ = json.Marshal(visible)
		}
	}
	return w
}
