package hanzi

import (
	"encoding/base64"
	"testing"
)

func TestHanziReviewRetainsCycle(t *testing.T) {
	p := Progress{Records: map[string]*Record{}, Today: "2026-12-31"}
	if !p.Apply(Action{Action: "manual", Texts: []string{"礼", "参差"}, Date: p.Today}, true) {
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
	var clean Record
	clean.addResult("watch", p.Today, false)
	if len(clean.Nodes) != 0 {
		t.Fatal(clean)
	}
	clean.addResult("correct", p.Today, false)
	if len(clean.Nodes) != 2 || clean.Nodes[0].Date != "2027-01-07" || clean.Nodes[1].Date != "2027-01-14" {
		t.Fatal(clean)
	}
}

func TestDictationScopeAndDates(t *testing.T) {
	p := Progress{Records: map[string]*Record{}, Today: "2027-01-07"}
	a := Action{Action: "dictation", Date: "2026-12-31", Scope: []string{"驰", "低", "低", "礼貌"}, Texts: []string{"驰", "驰", "参差"}}
	if p.Apply(a, false) || !p.Apply(a, true) || len(p.Records) != 4 {
		t.Fatal(p)
	}
	for _, key := range []string{"char:驰", "word:参差"} {
		r := p.Records[key]
		if r.Count != 1 || r.Cycle != "wrong" || *r.Errors != 1 || len(r.Nodes) != 5 || r.Nodes[0].Date != a.Date || r.Nodes[4].Date != "2027-01-15" {
			t.Fatal(r)
		}
	}
	for _, key := range []string{"char:低", "word:礼貌"} {
		r := p.Records[key]
		if r.Count != 1 || r.Cycle != "correct" || r.Result != "correct" || r.Practice != "dictation" || len(r.Nodes) != 2 || r.Nodes[0].Date != p.Today || r.Nodes[1].Date != "2027-01-14" {
			t.Fatal(r)
		}
	}
	r := p.Records["char:低"]
	r.addResult("correct", p.Today, true)
	if !p.Apply(a, true) || !r.Nodes[0].Done || r.Count != 2 || r.Last != p.Today {
		t.Fatal("duplicate submission reset review progress", r)
	}
	r.addResult("correct", "2027-01-13", true)
	if r.Nodes[1].Done {
		t.Fatal("second review was completed before day 14")
	}
	r.addResult("correct", "2027-01-14", true)
	if !r.Nodes[1].Done || r.LastDone != "2027-01-14" || len(r.Nodes) != 2 {
		t.Fatal("correct item should finish after two reviews", r)
	}
	if !p.Apply(Action{Action: "dictation", Date: p.Today, Scope: []string{"静", "静寂"}}, true) || p.Records["word:静寂"].Nodes[1].Date != "2027-01-21" {
		t.Fatal("all correct")
	}
}

func TestBackfilledDictationDoesNotReplaceNewerSchedule(t *testing.T) {
	p := Progress{Records: map[string]*Record{}, Today: "2027-01-07"}
	if !p.Apply(Action{Action: "dictation", Date: p.Today, Texts: []string{"礼貌"}}, true) ||
		!p.Apply(Action{Action: "dictation", Date: "2026-12-31", Scope: []string{"礼貌"}}, true) {
		t.Fatal("backfill failed")
	}
	r := p.Records["word:礼貌"]
	if r.First != "2026-12-31" || r.Last != p.Today || r.Count != 2 || r.Result != "wrong" || r.Nodes[0].Date != p.Today || len(r.Nodes) != 5 {
		t.Fatal(r)
	}
}

func TestRepeatedDictationKeepsPendingReviews(t *testing.T) {
	p := Progress{Records: map[string]*Record{}, Today: "2027-01-07"}
	if !p.Apply(Action{Action: "dictation", Date: "2026-12-31", Scope: []string{"低吟", "礼貌"}}, true) ||
		!p.Apply(Action{Action: "dictation", Date: p.Today, Scope: []string{"低吟", "礼貌"}, Texts: []string{"礼貌"}}, true) {
		t.Fatal("repeat failed")
	}
	correct, wrong := p.Records["word:低吟"], p.Records["word:礼貌"]
	if correct.Count != 2 || correct.Nodes[0].Date != p.Today || correct.Nodes[1].Date != "2027-01-14" {
		t.Fatal("implicit correct result postponed a scheduled review", correct)
	}
	if wrong.Cycle != "wrong" || wrong.Nodes[0].Date != p.Today {
		t.Fatal("new mistake was not scheduled for today", wrong)
	}
}

func TestCorrectReviewDates(t *testing.T) {
	p := Progress{Records: map[string]*Record{}, Today: "2027-01-07"}
	r := p.recordFor("驰")
	r.addResult("correct", "2026-12-31", false)
	r.Nodes = []hanziNode{{Date: "2027-01-04", Done: true}, {Date: "2027-01-10"}}
	p.UpdateCorrectDates()
	p.UpdateCorrectDates()
	if !r.Nodes[0].Done || r.Nodes[0].Date != "2027-01-04" || r.Nodes[1].Date != "2027-01-14" {
		t.Fatal(r)
	}
	r.addResult("wrong", "2027-01-14", true)
	if r.Cycle != "wrong" || len(r.Nodes) != 5 || r.Nodes[0].Date != "2027-01-14" {
		t.Fatal(r)
	}
}

func TestDictationValidation(t *testing.T) {
	p := Progress{Records: map[string]*Record{}, Today: "2027-01-07"}
	for _, a := range []Action{
		{Date: "2027-01-08", Scope: []string{"礼"}},
		{Date: "2027-01-07"},
		{Date: "2027-01-07", Scope: []string{"礼", "bad"}},
		{Date: "2027-01-07", Scope: []string{"礼"}, Texts: []string{"?"}},
	} {
		a.Action = "dictation"
		if p.Apply(a, true) || len(p.Records) > 0 {
			t.Fatal(a)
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
		glyph := Glyph{Char: "林", Reference: mask(192), Parts: []hanziPart{part(tc.left), part(tc.right)}}
		if glyph.Validate(false) != tc.want {
			t.Fatalf("unexpected validation for %+v", tc)
		}
		if tc.want && (glyph.Reference != nil || glyph.Parts[0].Area != 1) {
			t.Fatal("reference persisted or area not recomputed")
		}
	}
}
