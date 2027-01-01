package build

import (
	"context"
	"errors"
	"math"
	"slices"
	"testing"
	"time"
)

func checkHandlingWidths(t *testing.T, placements []Placement, cat PartCatalog, expected AssemblyEvidence) {
	t.Helper()
	ctx := context.Background()
	for _, width := range []float64{12, 14, 16, 18, 20, 22} {
		h := ReferenceHandling()
		h.FingerMM = width
		s, err := manualReplay(ctx, placements, cat, h, nil)
		if err != nil || s.Evidence != expected {
			t.Fatalf("replan at %.0f mm: %v", width, err)
		}
		for i, q := range s.Placements {
			saved := placements[i]
			if q.ID != saved.ID || q.Y > 0 && (q.Press == nil || saved.Press == nil || *q.Press != *saved.Press) {
				t.Fatalf("unexpected change at %.0f mm, step %d", width, i+1)
			}
		}
		if _, err := manualReplay(ctx, placements, cat, h, s.Handling); err != nil {
			t.Fatalf("bad instructions at %.0f mm: %v", width, err)
		}
	}
}

func TestAssemblyManualCounterexamples(t *testing.T) {
	ctx, cat, profile := context.Background(), sceneCatalog(), ReferenceHandling()
	small := []Placement{testBrick("base", "2x2", 0, 0), testBrick("left", "2x4", -3, 3), testBrick("right", "2x4", 1, 3)}
	wide := slices.Clone(small)
	wide[0] = testBrick("base", "2x4", -1, 0)
	blocked := []Placement{testBrick("bottom", "2x4", 0, 0), testBrick("pillar", "2x2", 0, 3), testBrick("cap", "2x4", 0, 6), testBrick("filler", "2x2", 2, 3)}
	reordered := slices.Clone(blocked)
	reordered[2], reordered[3] = reordered[3], reordered[2]
	for _, tc := range []struct {
		name, method string
		input        []Placement
	}{
		{"small", "retile", small}, {"blocked", "reorder", blocked},
		{"wide", "", wide}, {"reordered", "", reordered},
	} {
		t.Run(tc.name, func(t *testing.T) {
			raw, err := manualReplay(ctx, tc.input, cat, profile, nil)
			if (err != nil) != (tc.method != "") || err != nil && raw.Handling != nil {
				t.Fatalf("unexpected result before repair: %v", err)
			}
			s, err := RepairManualAssembly(ctx, tc.input, cat, len(tc.input), profile)
			if err != nil || s.Handling == nil || s.Evidence.Checked != len(tc.input) {
				t.Fatalf("incomplete repair: %v", err)
			}
			if tc.method != "" {
				if s.Repair == nil || s.Repair.Method != tc.method {
					t.Fatalf("wrong correction: %+v", s.Repair)
				}
			} else if s.Repair != nil || !slices.EqualFunc(tc.input, s.Placements, func(a, b Placement) bool {
				return a.ID == b.ID && placementShape(a) == placementShape(b)
			}) {
				t.Fatal("changed an already valid control")
			}
			if _, err := manualReplay(ctx, s.Placements, cat, profile, s.Handling); err != nil {
				t.Fatal(err)
			}
			checkHandlingWidths(t, s.Placements, cat, s.Evidence)
		})
	}
}

func TestAssemblyInsertionNoEarlyClutch(t *testing.T) {
	ctx := context.Background()
	cat := sceneCatalog()
	h := ReferenceHandling()
	// The final brick of this tower is supported only over the free end
	// of a cantilever. The earlier 1 N seated test misses this push.
	floor := testBrick("floor", "2x4", 0, 0)
	floor.PartID = "wide-6"
	p := []Placement{floor, testBrick("base", "2x4", 0, 3), testBrick("beam", "2x4", 1, 6), testBrick("top", "1x1", 4, 9)}
	if _, err := VerifyAssembly(ctx, p, cat); err != nil {
		t.Fatal(err)
	}
	var fault *assemblyFault
	s, err := manualReplay(ctx, p, cat, h, nil)
	if !errors.As(err, &fault) || fault.index != 3 || fault.kind != "insertion" || s.Placements != nil {
		t.Fatalf("expected insertion rejection, got %v", err)
	}
	// Unsafe until pressed. The free end must be kept in hand until the
	// pressing finger has taken over, even though the seated model is stable.
	p[0] = testBrick("base", "2x4", 0, 0)
	p[1] = testBrick("beam", "2x4", 2, 3)
	valid, err := manualReplay(ctx, p[:2], cat, h, nil)
	if err != nil || !valid.Handling.Steps[1].Hold {
		t.Fatalf("missing handoff %v", err)
	}
	h.FingerMM = 30
	h.ClearanceMM = 1
	if s, err = manualReplay(ctx, p[:2], cat, h, nil); err == nil || s.Handling != nil {
		t.Fatal("overlapping fingers passed")
	}
}

func TestAssemblyHandAccessAndOrder(t *testing.T) {
	ctx, cat, h := context.Background(), sceneCatalog(), ReferenceHandling()
	p := []Placement{testBrick("base", "2x4", 0, 0), testBrick("post", "1x1", 0, 3), testBrick("wall", "1x1", 0, 6), testBrick("last", "1x1", 1, 3)}
	if _, err := VerifyAssembly(ctx, p, cat); err != nil {
		t.Fatal(err)
	}
	var fault *assemblyFault
	_, err := manualReplay(ctx, p, cat, h, nil)
	if !errors.As(err, &fault) || fault.kind != "access" || fault.index != 3 {
		t.Fatalf("finger should hit wall, got %v", err)
	}
	s, err := RepairManualAssembly(ctx, p, cat, 4, h)
	if err != nil || s.Repair == nil || s.Repair.Method != "reorder" || s.Repair.Reason != "access" || s.Placements[3].ID != "wall" {
		t.Fatalf("missing order repair %+v %v", s.Repair, err)
	}
	if _, err = manualReplay(ctx, s.Placements, cat, h, s.Handling); err != nil {
		t.Fatal(err)
	}
}

func TestAssemblyHandlingLimitsAndTampering(t *testing.T) {
	ctx, cat := context.Background(), sceneCatalog()
	c, err := CompileScene(ctx, splitBeamScene(), UnlimitedInventory(), CatalogVersion, cat, time.Unix(0, 0))
	if err != nil {
		t.Fatal(err)
	}
	if c.Plan.Handling == nil || c.Plan.Handling.Profile != ReferenceHandling() {
		t.Fatal("missing reference conditions")
	}
	h := ReferenceHandling()
	h.PeakN = 15
	h.FingerMM = 16
	other, err := RepairSceneWithHandling(ctx, c, cat, time.Unix(0, 0), h)
	if err != nil || other.Plan.ContentHash == c.Plan.ContentHash {
		t.Fatalf("unbound conditions %v", err)
	}
	if _, err = VerifyAssemblyPlan(ctx, other.Plan); err != nil {
		t.Fatal(err)
	}
	for _, peak := range []float64{0, 36, math.NaN(), math.Inf(1)} {
		h.PeakN = peak
		s, e := RepairSceneWithHandling(ctx, c, cat, time.Unix(0, 0), h)
		if e == nil || s.MPD != "" || s.Plan.Validation.Buildable {
			t.Fatalf("unsafe force %v accepted", peak)
		}
	}
	for _, change := range []func(*BuildPlan){
		func(p *BuildPlan) { p.Handling = nil },
		func(p *BuildPlan) { p.Handling.Steps = p.Handling.Steps[:1] },
		func(p *BuildPlan) { p.Handling.Steps[1].Axis = "invalid" },
		func(p *BuildPlan) { p.Handling.Steps[1].SlideZ = 2 },
		func(p *BuildPlan) { p.Handling.Steps[1].Hold = !p.Handling.Steps[1].Hold },
		func(p *BuildPlan) { p.Handling.Profile.PressLimitN = 10 },
		func(p *BuildPlan) { p.Placements[1].Press = &AssemblyPress{X: 63.5, Z: 1.5} },
	} {
		plan := c.Plan
		guide := *plan.Handling
		guide.Steps = slices.Clone(guide.Steps)
		plan.Handling = &guide
		plan.Placements = slices.Clone(plan.Placements)
		change(&plan)
		if physicalContentHash(plan) == c.Plan.ContentHash {
			t.Fatal("handling change not bound to content")
		}
		plan.ContentHash = physicalContentHash(plan)
		if _, err := VerifyAssemblyPlan(ctx, plan); err == nil {
			t.Fatal("forged handling accepted")
		}
	}
}
