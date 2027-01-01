package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestChildCapabilitiesAllowsOnlyChildProductSurface(t *testing.T) {
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) })
	handler := ChildCapabilities(next)
	for _, test := range []struct {
		method string
		path   string
		want   int
	}{
		{http.MethodPost, "/api/build/sessions", http.StatusNoContent},
		{http.MethodGet, "/api/build/conversations/one", http.StatusNoContent},
		{http.MethodPost, "/api/build/conversations/one/messages", http.StatusNoContent},
		{http.MethodDelete, "/api/build/conversations/one", http.StatusForbidden},
		{http.MethodPost, "/api/build/conversations/one/messages/extra", http.StatusForbidden},
		{http.MethodGet, "/api/hanzi/progress", http.StatusNoContent},
		{http.MethodGet, "/api/hanzi/access", http.StatusNoContent},
		{http.MethodPost, "/api/hanzi/redeem", http.StatusForbidden},
		{http.MethodGet, "/api/hanzi/library", http.StatusNoContent},
		{http.MethodPost, "/api/hanzi/practice", http.StatusNoContent},
		{http.MethodPost, "/api/hanzi/records", http.StatusForbidden},
		{http.MethodPut, "/api/hanzi/library", http.StatusForbidden},
		{http.MethodGet, "/api/hanzi/mobile", http.StatusForbidden},
		{http.MethodGet, "/api/hanzi/drafts", http.StatusForbidden},
		{http.MethodGet, "/api/build/inventions", http.StatusNoContent},
		{http.MethodGet, "/api/circuit/catalog", http.StatusNoContent},
		{http.MethodGet, "/api/circuit/kits", http.StatusNoContent},
		{http.MethodGet, "/api/circuit/inventory/kit", http.StatusNoContent},
		{http.MethodPut, "/api/circuit/inventory/kit", http.StatusForbidden},
		{http.MethodGet, "/api/circuit/inventory/kit/extra", http.StatusForbidden},
		{http.MethodGet, "/api/circuit/creations/one/trials", http.StatusNoContent},
		{http.MethodPost, "/api/circuit/creations/one/trials", http.StatusNoContent},
		{http.MethodPut, "/api/circuit/creations/one/trials", http.StatusForbidden},
		{http.MethodPost, "/api/circuit/creations/one/trials/extra", http.StatusForbidden},
		{http.MethodGet, "/api/circuit/creations", http.StatusNoContent},
		{http.MethodPost, "/api/circuit/creations", http.StatusNoContent},
		{http.MethodGet, "/api/circuit/creations/one", http.StatusNoContent},
		{http.MethodPut, "/api/circuit/creations/one/progress", http.StatusNoContent},
		{http.MethodDelete, "/api/circuit/creations/one", http.StatusForbidden},
		{http.MethodPut, "/api/circuit/catalog", http.StatusForbidden},
		{http.MethodPut, "/api/circuit/creations/one/document", http.StatusForbidden},
		{http.MethodPut, "/api/circuit/creations/one/progress/extra", http.StatusForbidden},
		{http.MethodGet, "/api/build/catalog", http.StatusNoContent},
		{http.MethodGet, "/api/build/catalog/parts", http.StatusNoContent},
		{http.MethodGet, "/api/build/catalog/ldraw-official-2026-08-d2a695/parts/3001.dat", http.StatusNoContent},
		{http.MethodGet, "/api/build/catalog/ldraw-official-2026-08-d2a695/parts/parts%2F4624.dat", http.StatusNoContent},
		{http.MethodGet, "/api/build/inventory", http.StatusNoContent},
		{http.MethodPut, "/api/build/inventory", http.StatusNoContent},
		{http.MethodDelete, "/api/build/inventory", http.StatusNoContent},
		{http.MethodGet, "/api/build/creations/one", http.StatusNoContent},
		{http.MethodGet, "/api/build/creations/one/progress", http.StatusNoContent},
		{http.MethodPut, "/api/build/creations/one/progress", http.StatusNoContent},
		{http.MethodPost, "/api/build/creations/one/progress", http.StatusForbidden},
		{http.MethodGet, "/api/build/creations/one/export.mpd", http.StatusNoContent},
		{http.MethodPost, "/api/build/sessions/one/answers", http.StatusNoContent},
		{http.MethodPost, "/api/build/sessions/one/cancel", http.StatusNoContent},
		{http.MethodPost, "/api/child-mode/exit", http.StatusNoContent},
		{http.MethodDelete, "/api/build/creations/one", http.StatusForbidden},
		{http.MethodPost, "/api/build/creations/one/archive", http.StatusForbidden},
		{http.MethodGet, "/api/build/internal/catalog", http.StatusForbidden},
		{http.MethodGet, "/api/issues", http.StatusForbidden},
		{http.MethodGet, "/api/agents", http.StatusForbidden},
		{http.MethodGet, "/api/builder-secrets", http.StatusForbidden},
		{http.MethodPatch, "/api/me", http.StatusForbidden},
	} {
		req := httptest.NewRequest(test.method, test.path, nil)
		req.Header.Set("X-Actor-Source", "child_session")
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, req)
		if recorder.Code != test.want {
			t.Errorf("%s %s = %d, want %d", test.method, test.path, recorder.Code, test.want)
		}
	}
}

func TestChildCapabilitiesDoesNotRestrictParent(t *testing.T) {
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) })
	req := httptest.NewRequest(http.MethodDelete, "/api/issues/one", nil)
	recorder := httptest.NewRecorder()
	ChildCapabilities(next).ServeHTTP(recorder, req)
	if recorder.Code != http.StatusNoContent {
		t.Fatalf("parent request = %d", recorder.Code)
	}
}
