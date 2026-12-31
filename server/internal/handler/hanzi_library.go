package handler

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"

	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
)

type hanziMask struct {
	W   int    `json:"w"`
	H   int    `json:"h"`
	B64 string `json:"b64"`
}
type hanziPart struct {
	Category string     `json:"category,omitempty"`
	Label    string     `json:"label"`
	Color    string     `json:"color"`
	Box      []float64  `json:"bbox"`
	Area     int        `json:"area"`
	Mask     *hanziMask `json:"mask"`
}
type hanziGlyph struct {
	Reference *hanziMask  `json:"reference,omitempty"`
	Char      string      `json:"ch"`
	Whole     bool        `json:"whole"`
	Parts     []hanziPart `json:"instances"`
	Grades    []string    `json:"gradeIds,omitempty"`
	Pinyin    string      `json:"pinyin,omitempty"`
}

var hanziColor = regexp.MustCompile("^#[0-9a-fA-F]{6}$")

func (g *hanziGlyph) validate(draft bool) bool {
	if g.Parts == nil {
		g.Parts = []hanziPart{}
	}
	if m := g.Reference; m != nil {
		if m.W != 160 || m.H != 160 || len(m.B64) != 4268 {
			return false
		}
		if b, err := base64.StdEncoding.DecodeString(m.B64); err != nil || len(b) != 3200 {
			return false
		}
	}
	if !validHanzi(g.Char) || utf8.RuneCountInString(g.Char) != 1 || len(g.Parts) > 16 || len(g.Pinyin) > 48 {
		return false
	}
	if !draft && ((g.Whole && len(g.Parts) != 1) || (!g.Whole && len(g.Parts) < 2)) {
		return false
	}
	var occupied [3200]byte
	for i := range g.Parts {
		p := &g.Parts[i]
		if !hanziColor.MatchString(p.Color) || len(p.Category) > 48 || len(p.Label) > 128 || (!draft && strings.TrimSpace(p.Label) == "") {
			return false
		}
		b := p.Box
		if len(b) != 4 || b[0] < 0 || b[1] < 0 || b[2] > 1 || b[3] > 1 || b[0] >= b[2] || b[1] >= b[3] {
			return false
		}
		if p.Mask == nil {
			if draft || g.Whole {
				continue
			}
			return false
		}
		if len(p.Mask.B64) != 4268 || p.Mask.W != 160 || p.Mask.H != 160 {
			return false
		}
		mask, err := base64.StdEncoding.DecodeString(p.Mask.B64)
		if err != nil || len(mask) != 3200 {
			return false
		}
		x0, y0, x1, y1, area := 160, 160, 0, 0, 0
		for j, v := range mask {
			if v == 0 {
				continue
			}
			if !draft && occupied[j]&v != 0 {
				return false
			}
			occupied[j] |= v
			for k := 0; k < 8; k++ {
				if v&(128>>k) == 0 {
					continue
				}
				x, y := (8*j+k)%160, j/20
				x0 = min(x0, x)
				y0 = min(y0, y)
				x1 = max(x1, x+1)
				y1 = max(y1, y+1)
				area++
			}
		}
		if area == 0 {
			return false
		}
		p.Area = area
		p.Box = []float64{float64(x0) / 160, float64(y0) / 160, float64(x1) / 160, float64(y1) / 160}
	}
	if !draft && g.Reference != nil {
		// Check exact reconstruction without storing the parent's reference in the published library.
		ref, _ := base64.StdEncoding.DecodeString(g.Reference.B64)
		if !bytes.Equal(ref, occupied[:]) {
			return false
		}
		g.Reference = nil
	}
	return true
}

func (h *Handler) HanziLibrary(w http.ResponseWriter, r *http.Request) {
	ws, user, profile, ok := buildActorScope(w, r)
	if !ok {
		return
	}
	draft := strings.HasSuffix(r.URL.Path, "/drafts")
	if profile.Valid && (draft || r.Method != http.MethodGet) {
		writeError(w, 403, "parent unlock required")
		return
	}
	scope := "library"
	if draft {
		scope = "drafts"
	}
	key := db.GetHanziStateParams{WorkspaceID: ws, ParentUserID: user, Scope: scope}
	data := map[string]hanziGlyph{}
	revision, ok := h.readHanzi(w, r, key, &data)
	if !ok {
		return
	}
	if r.Method == http.MethodGet {
		writeHanzi(w, data, revision)
		return
	}
	var req struct {
		Revision int64        `json:"revision"`
		Chars    []hanziGlyph `json:"chars"`
		Remove   string       `json:"remove"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 12<<20)).Decode(&req) != nil {
		writeError(w, 400, "invalid library")
		return
	}
	if req.Revision != revision {
		writeError(w, 409, "refresh library")
		return
	}
	if req.Remove != "" {
		delete(data, req.Remove)
	}
	for _, glyph := range req.Chars {
		if !glyph.validate(draft) {
			writeError(w, 400, "invalid glyph")
			return
		}
		data[glyph.Char] = glyph
	}
	h.saveHanzi(w, r, key, data, revision)
}
