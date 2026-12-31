package handler

import (
	"slices"
	"testing"
)

func TestAppConfigProjection(t *testing.T) {
	original := workspaceApps{Pinned: []string{"build", "circuit", "absent-app"}, Default: "absent-app"}
	known := []string{"hanzi", "build", "circuit"}
	view := original.project(known)
	if view.Default != "build" || !slices.Equal(view.Pinned, []string{"build", "circuit"}) {
		t.Fatal(view)
	}
	view.preserveOtherApps(original, known)
	if view.Default != "absent-app" || !slices.Equal(view.Pinned, original.Pinned) {
		t.Fatal(view)
	}
	if original.valid() {
		t.Fatal("unexpected app accepted")
	}
}
