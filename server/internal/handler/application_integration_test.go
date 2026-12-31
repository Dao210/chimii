package handler

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"net/url"
	"testing"

	workspaceguard "github.com/chimii-ai/chimii/server/internal/platform/workspace"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
)

func TestNarrowClientKeepsOtherPins(t *testing.T) {
	ws := deletionWorkspace(t)
	ctx := context.Background()
	if _, err := testPool.Exec(ctx, `UPDATE workspace SET app_config='{"pinned_apps":["circuit","build"],"default_app":"circuit"}' WHERE id=$1`, ws); err != nil {
		t.Fatal(err)
	}
	req := withURLParam(newRequest("PATCH", "/api/workspaces/"+ws, map[string]any{"app_config": workspaceApps{[]string{"hanzi"}, "hanzi"}}), "id", ws)
	req.Header.Set("X-Client-Capabilities", "apps=build,hanzi")
	w := httptest.NewRecorder()
	testHandler.UpdateWorkspace(w, req)
	var v struct {
		Apps workspaceApps `json:"app_config"`
	}
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &v) != nil || v.Apps.Default != "hanzi" || len(v.Apps.Pinned) != 1 {
		t.Fatal(w.Code, w.Body.String())
	}
	stored, err := testHandler.Queries.GetWorkspace(ctx, parseUUID(ws))
	var saved workspaceApps
	if err != nil || json.Unmarshal(stored.AppConfig, &saved) != nil || saved.Default != "circuit" || len(saved.Pinned) != 2 || saved.Pinned[0] != "hanzi" {
		t.Fatal(err, saved)
	}
}

func TestCreationSourcesPageTogetherAndFilterBeforePaging(t *testing.T) {
	ws := deletionWorkspace(t)
	ctx := context.Background()
	for _, sql := range []string{
		`INSERT INTO build_creation(workspace_id,creator_user_id,session_id,title,prompt,archetype,recipe,build_plan,validation,ldraw_mpd,current_step,created_at) SELECT $1,$2,gen_random_uuid(),'brick','test','robot','{}','{}','{"step_count":2}','0 test',1,'2026-12-01T00:00:00Z' FROM generate_series(1,27)`,
		`INSERT INTO circuit_creation(workspace_id,creator_user_id,actor_key,client_request_id,request_hash,document,created_at) SELECT $1,$2,'parent',gen_random_uuid(),'test','{"title":"electronic","prompt":"light","project":{"steps":[]}}','2026-12-01T00:00:00Z' FROM generate_series(1,24)`,
	} {
		if _, err := testPool.Exec(ctx, sql, ws, testUserID); err != nil {
			t.Fatal(err)
		}
	}
	type page struct {
		Creations []struct {
			ID   string
			Kind string
		}
		Next string `json:"next_cursor"`
	}
	list := func(path, apps, cursor string) page {
		t.Helper()
		req := newRequest("GET", path+"?before="+url.QueryEscape(cursor), nil)
		if apps != "" {
			req.Header.Set("X-Client-Capabilities", "apps="+apps)
		}
		req = req.WithContext(workspaceguard.SetMemberContext(ctx, ws, db.Member{WorkspaceID: parseUUID(ws), UserID: parseUUID(testUserID)}))
		w := httptest.NewRecorder()
		testHandler.ListInventions(w, req)
		var out page
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &out) != nil {
			t.Fatal(w.Code, w.Body.String())
		}
		return out
	}
	first := list("/api/build/inventions", "", "")
	second := list("/api/creations", "build,circuit", first.Next)
	if len(first.Creations) != 40 || first.Next == "" || len(second.Creations) != 11 || second.Next != "" {
		t.Fatal("invalid page boundary")
	}
	seen := map[string]bool{}
	for _, v := range append(first.Creations, second.Creations...) {
		if seen[v.ID] {
			t.Fatal("duplicate")
		}
		seen[v.ID] = true
	}
	subset := list("/api/creations", "circuit", "")
	if len(subset.Creations) != 24 || subset.Next != "" {
		t.Fatal("filtered page")
	}
	for _, v := range subset.Creations {
		if v.Kind != "circuit" {
			t.Fatal(v.Kind)
		}
	}
}
