package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/chimii-ai/chimii/server/internal/apps/hanzi"
	"github.com/chimii-ai/chimii/server/internal/auth"
	"github.com/chimii-ai/chimii/server/internal/middleware"
	workspaceguard "github.com/chimii-ai/chimii/server/internal/platform/workspace"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

func TestHanziWorkspaceConfig(t *testing.T) {
	for _, c := range []workspaceApps{{nil, "hanzi"}, {[]string{"hanzi"}, "build"}, {[]string{"hanzi", "hanzi"}, "hanzi"}, {[]string{"unknown"}, "unknown"}} {
		if c.valid() {
			t.Fatalf("accepted %+v", c)
		}
	}
	if !(workspaceApps{[]string{"hanzi"}, "hanzi"}).valid() {
		t.Fatal("default rejected")
	}
}
func TestHanziIdentityAndRevision(t *testing.T) {
	workspace := deletionWorkspace(t)
	var profile string
	if err := testPool.QueryRow(context.Background(), `INSERT INTO child_profile(workspace_id,parent_user_id,display_name,pin_hash) VALUES($1,$2,'student','test') RETURNING id`, workspace, testUserID).Scan(&profile); err != nil {
		t.Fatal(err)
	}
	request := func(method, resource, id, body, child string, want int) string {
		t.Helper()
		req := httptest.NewRequest(method, "/api/hanzi/"+resource+"?tz=Asia%2FShanghai&profile_id="+id, strings.NewReader(body))
		req.Header.Set("X-User-ID", testUserID)
		if child != "" {
			req.Header.Set("X-Actor-Source", "child_session")
			req.Header.Set("X-Child-Profile-ID", child)
		}
		req = req.WithContext(workspaceguard.SetMemberContext(req.Context(), workspace, db.Member{}))
		out := httptest.NewRecorder()
		if resource == "library" || resource == "drafts" {
			testHandler.HanziLibrary(out, req)
		} else {
			testHandler.HanziProgress(out, req)
		}
		if out.Code != want {
			t.Fatalf("%s %s got %d want %d: %s", method, resource, out.Code, want, out.Body.String())
		}
		return out.Body.String()
	}
	other := uuid.NewString()
	request("GET", "progress", other, "", "", 404)
	request("GET", "progress", other, "", profile, 403)
	request("POST", "records", profile, "{}", profile, 403)
	request("GET", "drafts", profile, "", profile, 403)
	request("PUT", "library", profile, "{}", profile, 403)
	request("POST", "practice", profile, `{"action":"delete"}`, profile, 400)
	body := `{"revision":0,"action":"wrong","texts":["驰"]}`
	request("POST", "practice", "", body, profile, 200)
	request("POST", "practice", "", body, profile, 409)
	result := request("GET", "progress", profile, "", "", 200)
	var v struct {
		Revision int
		Data     hanzi.Progress
	}
	if err := json.Unmarshal([]byte(result), &v); err != nil || v.Revision != 1 || len(v.Data.Records) != 1 || v.Data.Records["char:驰"].Count != 1 {
		t.Fatal(result)
	}
	request("POST", "practice", profile, `{"revision":1,"action":"correct","texts":["驰"],"review":true}`, profile, 200)
	request("POST", "records", profile, `{"revision":2,"action":"delete","keys":["char:驰"]}`, "", 200)
	request("PUT", "library", "", `{"revision":0,"chars":[{"ch":"字","instances":[]}]}`, "", 400)
	request("PUT", "drafts", "", `{"revision":0,"chars":[{"ch":"字","instances":[]}]}`, "", 200)
	result = request("GET", "library", "", "", profile, 200)
	if strings.Contains(result, "字") {
		t.Fatal("draft escaped into published library")
	}
}

func TestHanziNativeEntry(t *testing.T) {
	ws := deletionWorkspace(t)
	slug := "cleanup-" + ws
	token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{"sub": testUserID, "exp": time.Now().Add(time.Hour).Unix()}).SignedString(auth.JWTSecret())
	if err != nil {
		t.Fatal(err)
	}
	serve := middleware.Auth(testHandler.Queries)(middleware.RequireWorkspaceMember(testHandler.Queries)(http.HandlerFunc(testHandler.HanziMobile)))
	for _, tc := range []struct {
		cookie       bool
		origin, slug string
		want         int
	}{
		{false, "", slug, 303},
		{true, "", slug, 403},
		{false, "https://example.org", slug, 403},
		{false, "", "missing-" + ws, 404},
	} {
		req := httptest.NewRequest("GET", "/api/hanzi/mobile", nil)
		req.Header.Set("X-Client-Platform", "mobile")
		req.Header.Set("X-Workspace-Slug", tc.slug)
		req.Header.Set("Origin", tc.origin)
		if tc.cookie {
			req.AddCookie(&http.Cookie{Name: auth.AuthCookieName, Value: token})
		} else {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		out := httptest.NewRecorder()
		serve.ServeHTTP(out, req)
		if out.Code != tc.want {
			t.Fatalf("expected %d got %d: %s", tc.want, out.Code, out.Body)
		}
		if out.Code == 303 {
			if out.Header().Get("Location") != "/"+slug+"/hanzi" || strings.Contains(out.Body.String(), token) {
				t.Fatal("invalid mobile redirect")
			}
			valid := false
			for _, c := range out.Result().Cookies() {
				if c.Name == auth.AuthCookieName && c.Value == token && c.HttpOnly {
					valid = true
				}
			}
			if !valid {
				t.Fatal("missing private login cookie")
			}
		} else if len(out.Result().Cookies()) != 0 {
			t.Fatal("unexpected cookie")
		}
	}
}
