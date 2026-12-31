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
	if len(clean.Nodes) != 2 || clean.Nodes[0].Date != "2027-01-04" || clean.Nodes[1].Date != "2027-01-10" {
		t.Fatal(clean)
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
