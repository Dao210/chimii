package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5"
)

type hanziNode struct {
	Date string `json:"d"`
	Done bool   `json:"done"`
}
type hanziEvent struct {
	Date     string `json:"date"`
	Result   string `json:"result"`
	Practice string `json:"practiceType"`
	Source   string `json:"source,omitempty"`
	At       string `json:"at,omitempty"`
}
type hanziRecord struct {
	Key      string       `json:"key"`
	Text     string       `json:"text"`
	Kind     string       `json:"kind"`
	Py       []string     `json:"py"`
	Count    int          `json:"count"`
	Errors   *int         `json:"errCount,omitempty"`
	First    string       `json:"firstAt"`
	Last     string       `json:"lastAt"`
	Result   string       `json:"lastResult"`
	Practice string       `json:"lastPracticeType"`
	Cycle    string       `json:"cycle"`
	LastDone string       `json:"lastDone,omitempty"`
	Nodes    []hanziNode  `json:"nodes"`
	Grades   []string     `json:"gradeIds"`
	Events   []hanziEvent `json:"events"`
}
type hanziPosition struct {
	Text   string `json:"text"`
	Lesson int    `json:"lesson"`
	Mode   string `json:"mode"`
}
type hanziProgress struct {
	Records  map[string]*hanziRecord `json:"records"`
	Position *hanziPosition          `json:"position,omitempty"`
	Zone     string                  `json:"zone,omitempty"`
	Today    string                  `json:"today"`
}
type hanziAction struct {
	Revision int64                   `json:"revision"`
	Action   string                  `json:"action"`
	Date     string                  `json:"date"`
	Texts    []string                `json:"texts"`
	Review   bool                    `json:"review"`
	Position *hanziPosition          `json:"position"`
	Keys     []string                `json:"keys"`
	Records  map[string]*hanziRecord `json:"records"`
}

func validHanzi(s string) bool {
	if s == "" || utf8.RuneCountInString(s) > 8 {
		return false
	}
	for _, c := range s {
		if !unicode.Is(unicode.Han, c) {
			return false
		}
	}
	return true
}

func hanziKind(text string) string {
	if utf8.RuneCountInString(text) == 1 {
		return "char"
	}
	return "word"
}
func hanziDate(s string) bool {
	_, err := time.Parse(time.DateOnly, s)
	return err == nil
}

func (rec *hanziRecord) addResult(result, day string, review bool) {
	practice := "match"
	if result == "manual" {
		practice = "manual"
		result = "wrong"
	}
	if result == "watch" {
		practice = "anim"
	}
	rec.Count++
	if rec.First == "" || rec.First > day {
		rec.First = day
	}
	rec.Last = day
	rec.Practice = practice
	source := "lesson"
	if review {
		source = "review"
	}
	rec.Events = append(rec.Events, hanziEvent{day, result, practice, source, time.Now().UTC().Format(time.RFC3339)})
	if len(rec.Events) > 500 {
		rec.Events = rec.Events[len(rec.Events)-500:]
	}
	if result == "watch" {
		if rec.Result == "" {
			rec.Result = "watch"
		}
		return
	}
	rec.Result = result
	if result == "wrong" {
		if rec.Errors == nil {
			rec.Errors = new(int)
		}
		(*rec.Errors)++
	}
	// Review never replaces a cycle. At most one overdue node per local day.
	if review {
		if result == "correct" && rec.LastDone != day {
			for i, node := range rec.Nodes {
				if !node.Done && node.Date <= day {
					rec.Nodes[i].Done = true
					rec.LastDone = day
					break
				}
			}
		}
		return
	}
	offsets := []int{4, 10}
	if result == "wrong" {
		offsets = []int{0, 2, 4, 7, 15}
	} else {
		for _, node := range rec.Nodes {
			if !node.Done {
				return
			}
		}
	}
	rec.Cycle = result
	rec.LastDone = ""
	rec.Nodes = []hanziNode{}
	d, _ := time.Parse(time.DateOnly, day)
	for _, offset := range offsets {
		rec.Nodes = append(rec.Nodes, hanziNode{Date: d.AddDate(0, 0, offset).Format(time.DateOnly)})
	}
}

func (p *hanziProgress) apply(a hanziAction, manage bool) bool {
	day := p.Today
	if manage {
		switch a.Action {
		case "delete":
			for _, key := range a.Keys {
				delete(p.Records, key)
			}
			if len(p.Records) == 0 || (p.Position != nil && p.Records[hanziKind(p.Position.Text)+":"+p.Position.Text] == nil) {
				p.Position = nil
			}
			return true
		case "import":
			for key, r := range a.Records {
				if r == nil || !validHanzi(r.Text) || key != hanziKind(r.Text)+":"+r.Text || r.Count < 0 || (r.Errors != nil && *r.Errors < 0) || (r.LastDone != "" && !hanziDate(r.LastDone)) || !hanziDate(r.First) || !hanziDate(r.Last) || len(r.Nodes) > 32 || len(r.Events) > 500 {
					return false
				}
				for _, node := range r.Nodes {
					if !hanziDate(node.Date) {
						return false
					}
				}
				if p.Records[key] != nil {
					continue
				}
				r.Kind = hanziKind(r.Text)
				r.Key = key
				if r.Nodes == nil {
					r.Nodes = []hanziNode{}
				}
				if r.Events == nil {
					r.Events = []hanziEvent{}
				}
				if len(r.Grades) == 0 {
					r.Grades = []string{"g6s1"}
				}
				p.Records[key] = r
			}
			return len(p.Records) <= 5000
		case "manual":
			if !hanziDate(a.Date) || a.Date > day {
				return false
			}
			day = a.Date
			a.Review = false
		default:
			return false
		}
	} else {
		if a.Action != "watch" && a.Action != "correct" && a.Action != "wrong" {
			return false
		}
		if len(a.Texts) != 1 {
			return false
		}
		if pos := a.Position; pos != nil && !a.Review {
			if pos.Text != a.Texts[0] || pos.Lesson < 1 || pos.Lesson > 24 || (pos.Mode != "animate" && pos.Mode != "match") {
				return false
			}
			p.Position = pos
		}
	}
	if len(a.Texts) < 1 || len(a.Texts) > 200 {
		return false
	}
	for _, text := range a.Texts {
		if !validHanzi(text) {
			return false
		}
		kind := hanziKind(text)
		key := kind + ":" + text
		rec := p.Records[key]
		if rec == nil {
			if a.Review {
				return false
			}
			rec = &hanziRecord{Key: key, Text: text, Kind: kind, Grades: []string{"g6s1"}, Nodes: []hanziNode{}}
			p.Records[key] = rec
		}
		rec.addResult(a.Action, day, a.Review)
	}
	return len(p.Records) <= 5000
}

// Mutations only accept commands. A stale request, including a retry after a
// lost response, cannot consume a second node or overwrite another device.
func (h *Handler) HanziProgress(w http.ResponseWriter, r *http.Request) {
	ws, user, profile, ok := buildActorScope(w, r)
	if !ok {
		return
	}
	manage := strings.HasSuffix(r.URL.Path, "/records")
	requested := r.URL.Query().Get("profile_id")
	if profile.Valid {
		if manage || (requested != "" && requested != uuidToString(profile)) {
			writeError(w, 403, "parent unlock required")
			return
		}
	} else {
		profile, ok = parseUUIDOrBadRequest(w, requested, "profile_id")
		if !ok {
			return
		}
	}
	if _, err := h.Queries.GetChildProfileForParent(r.Context(), db.GetChildProfileForParentParams{WorkspaceID: ws, ParentUserID: user, ID: profile}); err != nil {
		if !errors.Is(err, pgx.ErrNoRows) {
			writeError(w, 500, "could not read profile")
			return
		}
		writeError(w, 404, "profile not found")
		return
	}
	key := db.GetHanziStateParams{WorkspaceID: ws, ParentUserID: user, Scope: "profile:" + uuidToString(profile)}
	p := hanziProgress{Records: map[string]*hanziRecord{}}
	revision, ok := h.readHanzi(w, r, key, &p)
	if !ok {
		return
	}
	if p.Zone == "" {
		if u, err := h.Queries.GetUser(r.Context(), user); err == nil && u.Timezone.Valid {
			p.Zone = u.Timezone.String
		}
		if p.Zone == "" {
			p.Zone = r.URL.Query().Get("tz")
		}
	}
	loc, err := time.LoadLocation(p.Zone)
	if err != nil || loc == nil || p.Zone == "" || p.Zone == "Local" {
		loc = time.UTC
		p.Zone = "UTC"
	}
	p.Today = time.Now().In(loc).Format(time.DateOnly)
	if r.Method == http.MethodGet {
		writeHanzi(w, p, revision)
		return
	}
	var a hanziAction
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 12<<20)).Decode(&a) != nil {
		writeError(w, 400, "invalid practice")
		return
	}
	if a.Revision != revision {
		writeError(w, 409, "refresh progress")
		return
	}
	if !p.apply(a, manage) {
		writeError(w, 400, "invalid practice")
		return
	}
	h.saveHanzi(w, r, key, p, revision)
}
func writeHanzi(w http.ResponseWriter, data any, revision int64) {
	writeJSON(w, 200, map[string]any{"revision": revision, "data": data})
}
func (h *Handler) readHanzi(w http.ResponseWriter, r *http.Request, key db.GetHanziStateParams, dst any) (int64, bool) {
	row, err := h.Queries.GetHanziState(r.Context(), key)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, true
	}
	if err != nil || json.Unmarshal(row.Data, dst) != nil {
		writeError(w, 500, "could not load practice data")
		return 0, false
	}
	return row.Revision, true
}
func (h *Handler) saveHanzi(w http.ResponseWriter, r *http.Request, key db.GetHanziStateParams, value any, revision int64) {
	raw, err := json.Marshal(value)
	if err != nil || len(raw) > 12<<20 {
		writeError(w, 413, "practice data too large")
		return
	}
	tx, err := h.TxStarter.Begin(r.Context())
	if err != nil {
		writeError(w, 500, "could not begin practice update")
		return
	}
	defer tx.Rollback(r.Context())
	q := h.Queries.WithTx(tx)
	if err = lockWorkspaceMemberForScopedWrite(r.Context(), q, key.WorkspaceID, key.ParentUserID); err != nil {
		writeError(w, 404, "membership not found")
		return
	}
	row, err := q.SaveHanziState(r.Context(), db.SaveHanziStateParams{WorkspaceID: key.WorkspaceID, ParentUserID: key.ParentUserID, Scope: key.Scope, Data: raw, ExpectedRevision: revision})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, 409, "refresh practice data")
		return
	}
	if err != nil || tx.Commit(r.Context()) != nil {
		writeError(w, 500, "could not save practice data")
		return
	}
	writeHanzi(w, value, row.Revision)
}
