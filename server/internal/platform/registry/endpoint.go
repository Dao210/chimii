package registry

import "net/http"

// Endpoint binds the actual handler and the child policy to one route.
type Endpoint[T any] struct {
	Method, Path, ChildAction string
	Handle                    func(T, http.ResponseWriter, *http.Request)
}

func Bind[T any](method, path, action string, handle func(T, http.ResponseWriter, *http.Request)) Endpoint[T] {
	return Endpoint[T]{method, path, action, handle}
}
