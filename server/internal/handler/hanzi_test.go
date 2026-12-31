package handler

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/chimii-ai/chimii/server/internal/auth"
	"github.com/chimii-ai/chimii/server/internal/middleware"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

func TestHanziReviewRetainsCycle(t *testing.T) {
	p := hanziProgress{Records: map[string]*hanziRecord{}, Today: "2026-12-31"}
	if !p.apply(hanziAction{Action: "manual", Texts: []string{"礼", "参差"}, Date: p.Today}, true) {
		t.Fatal("manual")
	}
	rec := p.Records["char:礼"]
	word := p.Records["word:参差"]
	if rec == nil || word == nil || len(rec.Nodes) != 5 || rec.Nodes[1].Date != "2027-01-02" || rec.Nodes[4].Date != "2027-01-15" {
		t.Fatal(p)
	}
	rec.addResult("watch", p.Today, true)
	rec.addResult("wrong", p.Today, true)
	if rec.Nodes[0].Done || *rec.Errors != 2 || rec.Result != "wrong" {
		t.Fatal(rec)
	}
	rec.addResult("correct", p.Today, true)
	if !rec.Nodes[0].Done || rec.Nodes[1].Done || rec.Nodes[1].Date != "2027-01-02" || len(rec.Nodes) != 5 {
		t.Fatal(rec)
	}
	rec.addResult("correct", "2027-01-18", true)
	rec.addResult("correct", "2027-01-18", true)
	if !rec.Nodes[1].Done || rec.Nodes[2].Done {
		t.Fatal("more than one daily node advanced")
	}
	rec.addResult("correct", "2027-01-19", false)
	if rec.Nodes[2].Date != "2027-01-04" || rec.Nodes[2].Done {
		t.Fatal("practice moved existing dates")
	}
	var clean hanziRecord
	clean.addResult("watch", p.Today, false)
	if len(clean.Nodes) != 0 {
		t.Fatal(clean)
	}
	clean.addResult("correct", p.Today, false)
	if len(clean.Nodes) != 2 || clean.Nodes[0].Date != "2027-01-04" || clean.Nodes[1].Date != "2027-01-10" {
		t.Fatal(clean)
	}
}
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
		req = req.WithContext(middleware.SetMemberContext(req.Context(), workspace, db.Member{}))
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
		Data     hanziProgress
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
	serve := middleware.Auth(testHandler.Queries, nil, nil)(middleware.RequireWorkspaceMember(testHandler.Queries)(http.HandlerFunc(testHandler.HanziMobile)))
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

func TestHanziPublishReconstructsReference(t *testing.T) {
	mask := func(b byte) *hanziMask {
		raw := make([]byte, 3200)
		raw[0] = b
		return &hanziMask{160, 160, base64.StdEncoding.EncodeToString(raw)}
	}
	part := func(b byte) hanziPart {
		return hanziPart{Label: "木", Color: "#123456", Box: []float64{0, 0, 1, 1}, Mask: mask(b)}
	}
	for _, tc := range []struct {
		left, right byte
		want        bool
	}{{128, 64, true}, {128, 128, false}, {128, 32, false}, {0, 64, false}} {
		glyph := hanziGlyph{Char: "林", Reference: mask(192), Parts: []hanziPart{part(tc.left), part(tc.right)}}
		if glyph.validate(false) != tc.want {
			t.Fatalf("unexpected validation for %+v", tc)
		}
		if tc.want && (glyph.Reference != nil || glyph.Parts[0].Area != 1) {
			t.Fatal("reference persisted or area not recomputed")
		}
	}
}
