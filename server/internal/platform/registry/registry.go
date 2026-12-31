// Package registry contains the compiled catalog of built-in applications.
package registry

import "slices"

type Definition struct {
	Creation string
	ID       string
	Workflow string
	Features []string
}

func Lookup(id string) (Definition, bool) {
	for _, app := range catalog {
		if app.ID == id {
			return app, true
		}
	}
	return Definition{}, false
}

func IDs(feature string) []string {
	var ids []string
	for _, app := range catalog {
		if feature == "" || slices.Contains(app.Features, feature) {
			ids = append(ids, app.ID)
		}
	}
	return ids
}

func ByWorkflow(workflow string) (Definition, bool) {
	for _, app := range catalog {
		if workflow != "" && app.Workflow == workflow {
			return app, true
		}
	}
	return Definition{}, false
}
