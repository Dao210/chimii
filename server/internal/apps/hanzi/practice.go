package hanzi

import (
	"time"
	"unicode"
	"unicode/utf8"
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
type Record struct {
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
type Progress struct {
	Records  map[string]*Record `json:"records"`
	Position *hanziPosition     `json:"position,omitempty"`
	Zone     string             `json:"zone,omitempty"`
	Today    string             `json:"today"`
}
type Action struct {
	Revision int64              `json:"revision"`
	Action   string             `json:"action"`
	Date     string             `json:"date"`
	Texts    []string           `json:"texts"`
	Scope    []string           `json:"scope"`
	Review   bool               `json:"review"`
	Position *hanziPosition     `json:"position"`
	Keys     []string           `json:"keys"`
	Records  map[string]*Record `json:"records"`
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

// Recognize the previous +4/+10 schedule by its original learning event.
// Keep completed dates and imported schedules with other intervals intact.
func (rec *Record) updateCorrectDates() {
	if rec.Cycle != "correct" || len(rec.Nodes) != 2 || rec.Nodes[1].Done {
		return
	}
	first, err := time.Parse(time.DateOnly, rec.Nodes[0].Date)
	if err != nil || first.AddDate(0, 0, 6).Format(time.DateOnly) != rec.Nodes[1].Date {
		return
	}
	start := first.AddDate(0, 0, -4)
	for _, e := range rec.Events {
		if e.Result == "correct" && e.Source == "lesson" && e.Date == start.Format(time.DateOnly) {
			if !rec.Nodes[0].Done {
				rec.Nodes[0].Date = start.AddDate(0, 0, 7).Format(time.DateOnly)
			}
			rec.Nodes[1].Date = start.AddDate(0, 0, 14).Format(time.DateOnly)
			return
		}
	}
}

func (p *Progress) UpdateCorrectDates() {
	for _, r := range p.Records {
		r.updateCorrectDates()
	}
}

func (rec *Record) addResult(result, day string, review bool) {
	practice := "match"
	if result == "manual" {
		practice = "manual"
		result = "wrong"
	}
	if result == "watch" {
		practice = "anim"
	}
	rec.record(result, day, practice, review)
}

func (rec *Record) record(result, day, practice string, review bool) {
	rec.Count++
	if rec.First == "" || rec.First > day {
		rec.First = day
	}
	older := day < rec.Last
	if !older {
		rec.Last = day
		rec.Practice = practice
	}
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
	if !older || rec.Cycle == "" {
		rec.Result = result
	}
	if result == "wrong" {
		if rec.Errors == nil {
			rec.Errors = new(int)
		}
		(*rec.Errors)++
	}
	// Backfilled dictations must not rewind a more recent learning cycle.
	if older && rec.Cycle != "" {
		return
	}
	// A missed easy review becomes a mistake. Otherwise keep the current
	// cycle and complete at most one overdue node per local day.
	if review && !(result == "wrong" && rec.Cycle == "correct") {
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
	offsets := []int{7, 14}
	if result == "wrong" {
		offsets = []int{0, 2, 4, 7, 15}
	} else {
		// Re-testing a lesson must not keep postponing outstanding reviews.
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

// Only the items actually tested are implicitly correct. A manually entered
// mistake can also be outside the textbook, and always takes precedence.
func (p *Progress) dictation(a Action) bool {
	if !hanziDate(a.Date) || a.Date > p.Today || len(a.Scope) > 200 || len(a.Texts) > 200 {
		return false
	}
	results := make(map[string]string)
	for _, text := range a.Scope {
		results[text] = "correct"
	}
	for _, text := range a.Texts {
		results[text] = "wrong"
	}
	if len(results) == 0 || len(results) > 200 {
		return false
	}
	count := len(p.Records)
	for text := range results {
		if !validHanzi(text) {
			return false
		}
		if p.Records[hanziKind(text)+":"+text] == nil {
			count++
		}
	}
	if count > 5000 {
		return false
	}
	for text, result := range results {
		rec := p.recordFor(text)
		// Re-saving the same day must not reset a completed review or erase a mistake.
		duplicate := false
		for _, e := range rec.Events {
			if e.Practice == "dictation" && e.Date == a.Date && (e.Result == result || e.Result == "wrong") {
				duplicate = true
				break
			}
		}
		if !duplicate {
			rec.record(result, a.Date, "dictation", false)
		}
	}
	return true
}

func (p *Progress) recordFor(text string) *Record {
	kind := hanziKind(text)
	key := kind + ":" + text
	if p.Records[key] == nil {
		p.Records[key] = &Record{Key: key, Text: text, Kind: kind, Grades: []string{"g6s1"}, Nodes: []hanziNode{}}
	}
	return p.Records[key]
}

func (p *Progress) Apply(a Action, manage bool) bool {
	day := p.Today
	if manage {
		switch a.Action {
		case "dictation":
			return p.dictation(a)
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
				r.updateCorrectDates()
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
		if a.Review && p.Records[hanziKind(text)+":"+text] == nil {
			return false
		}
		p.recordFor(text).addResult(a.Action, day, a.Review)
	}
	return len(p.Records) <= 5000
}
