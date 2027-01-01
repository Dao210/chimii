package build

import (
	"context"
	"reflect"
	"testing"
	"time"
)

func splitBeamScene() AssemblyRecipe {
	return AssemblyRecipe{Version: 4, Title: "Beam", Scene: &SceneSpec{Version: 2, Brief: "Symmetric cantilevers", Objects: []SceneObject{{
		ID: "main", Label: "Beam", Family: "architecture", Modules: []Construction{
			{ID: "base", Label: "Base", Kind: "solid", Role: "structure", Size: DesignVector{2, 3, 2}, Color: 4},
			{ID: "beam", Label: "Beam", Kind: "solid", Role: "subject", Position: DesignVector{-3, 3, 0}, Size: DesignVector{8, 3, 2}, Color: 15},
		},
	}}}}
}

func TestAssemblyRepairSplitBeam(t *testing.T) {
	ctx := context.Background()
	r := splitBeamScene()
	cat := sceneCatalog()
	base := testBrick("base", "2x2", 0, 0)
	base.Module = "main/base"
	left, right := testBrick("left", "2x4", -3, 3), testBrick("right", "2x4", 1, 3)
	left.Module, right.Module = "main/beam", "main/beam"
	left.Color, right.Color = 15, 15
	input := []Placement{base, left, right}
	raw := CompileResult{Recipe: r, Plan: BuildPlan{Placements: input, CatalogVersion: CatalogVersion}}
	raw.Recipe.Constraints.PartCount = 3
	raw.Recipe.Metadata = map[string]string{"scene_review_hash": "old", "scene_review_note": "old", "scene_review_visual": "old", "parent_hash": "parent"}
	c, err := RepairScene(ctx, raw, cat, time.Unix(0, 0))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(input, []Placement{base, left, right}) {
		t.Fatal("modified original input")
	}
	if len(raw.Recipe.Metadata) != 4 || !reflect.DeepEqual(c.Recipe.Metadata, map[string]string{"parent_hash": "parent"}) {
		t.Fatal("stale review carried over or source metadata mutated")
	}
	if len(c.Plan.Placements) != 3 || c.Plan.Placements[0] != base || !reflect.DeepEqual(assemblyCells(c.Plan), assemblyCells(BuildPlan{Placements: input, Parts: cat})) {
		t.Fatalf("unexpected change: %+v", c.Plan.Placements)
	}
	for _, p := range c.Plan.Placements[1:] {
		if cat[p.PartID].LDrawID != "3008.dat" {
			t.Fatalf("expected two continuous spans, got %+v", c.Plan.Placements)
		}
	}
	rep := c.Plan.Validation.Evidence.AssemblyRepair
	if rep == nil || rep.Method != "retile" || rep.Removed != 2 || rep.Added != 2 || rep.OriginalParts != 3 {
		t.Fatalf("invalid audit: %+v", rep)
	}
	if _, err = VerifyAssemblyPlan(ctx, c.Plan); err != nil {
		t.Fatal(err)
	}
	reversed, err := RepairAssembly(ctx, []Placement{base, right, left}, cat, 3)
	if err != nil || !reflect.DeepEqual(reversed.Placements, c.Plan.Placements) {
		t.Fatalf("right-first cantilever did not converge to the same repair: %v", err)
	}
	again, err := RepairScene(ctx, c, cat, time.Unix(0, 0))
	if err != nil || again.Plan.ContentHash != c.Plan.ContentHash || again.Plan.Validation.Evidence.AssemblyRepair != nil {
		t.Fatalf("repaired a valid plan twice: %v", err)
	}
}

func TestAssemblyRepairOrderOnly(t *testing.T) {
	raw := []Placement{testBrick("base", "2x4", 0, 0), testBrick("pillar", "2x2", 0, 3), testBrick("cap", "2x4", 0, 6), testBrick("filler", "2x2", 2, 3)}
	raw[3].Step = 4
	ctx := context.Background()
	solution, err := RepairAssembly(ctx, raw, StarterCatalog, 4)
	if err != nil || solution.Repair == nil || solution.Repair.Method != "reorder" ||
		solution.Repair.Reason != "order" || solution.Repair.Step != 3 || solution.Repair.PlacementID != "cap" || solution.Repair.RelatedID != "filler" ||
		solution.Repair.Removed != 0 || solution.Placements[3].ID != "cap" || solution.Evidence.Checked != 4 {
		t.Fatalf("expected order-only repair, got %+v %v", solution, err)
	}
}

func TestAssemblyRepairAutomatic(t *testing.T) {
	ctx, cat, now := context.Background(), sceneCatalog(), time.Unix(0, 0)
	r, cache := splitBeamScene(), NewSceneCompileCache()
	var first CompileResult
	for i, stock := range []InventorySnapshot{UnlimitedInventory(), NewInventorySnapshot(true, 1, nil)} {
		c, err := CompileSceneWithCache(ctx, r, stock, CatalogVersion, cat, now, cache)
		if err != nil {
			t.Fatal(err)
		}
		rep := c.Plan.Validation.Evidence.AssemblyRepair
		if rep == nil || rep.Method != "retile" || rep.Removed != 2 || rep.Added != 2 || c.Solver.Repairs != 1 || c.Solver.RepairAttempts == 0 {
			t.Fatalf("missing automatic repair: %+v %+v", rep, c.Solver)
		}
		if ev, err := VerifyAssemblyPlan(ctx, c.Plan); err != nil || ev != *c.Plan.Validation.Evidence.Assembly {
			t.Fatalf("cannot replay delivery: %+v %v", ev, err)
		}
		if i == 0 {
			first = c
		} else if c.Plan.ContentHash != first.Plan.ContentHash || *rep != *first.Plan.Validation.Evidence.AssemblyRepair ||
			!reflect.DeepEqual(c.Plan.Connections, first.Plan.Connections) || c.MPD != first.MPD {
			t.Fatal("cache or inventory affected the repair")
		}
	}
	// An otherwise stable sequence must still meet the original interface.
	first.Recipe.Scene.Objects[0].Interfaces = []AssemblyInterface{{ID: "joint", A: "base", B: "beam", MinimumConnections: 8}}
	refused, err := RepairScene(ctx, first, cat, now)
	if err == nil || refused.Plan.Validation.Buildable || len(refused.Plan.Placements) != 0 || refused.MPD != "" {
		t.Fatalf("returned an unverified joint: %v", err)
	}
}

func TestAssemblyRepairPress(t *testing.T) {
	raw := []Placement{testBrick("base", "2x2", 0, 0), testBrick("top", "2x2", 0, 3)}
	ctx := context.Background()
	raw[1].Press = &AssemblyPress{X: 1.5, Z: 1.5}
	s, err := RepairAssembly(ctx, raw, StarterCatalog, 2)
	if err != nil || s.Repair != nil || !reflect.DeepEqual(raw, s.Placements) {
		t.Fatalf("changed a correct saved press: %+v %v", s, err)
	}
	raw[1].Press = &AssemblyPress{X: 9.5, Z: 1.5}
	s, err = RepairAssembly(ctx, raw, StarterCatalog, 2)
	if err != nil || s.Repair == nil || s.Repair.Method != "press" || s.Repair.Step != 2 || raw[1].Press.X != 9.5 || s.Placements[1].Press.X >= 2 {
		t.Fatalf("expected press-only repair: %+v %v", s, err)
	}
	if _, err = VerifyAssembly(ctx, s.Placements, StarterCatalog); err != nil {
		t.Fatal(err)
	}
}

func TestAssemblyRepairRefusesUnsafeOrIncomplete(t *testing.T) {
	ctx, cat := context.Background(), sceneCatalog()
	raw := []Placement{testBrick("base", "2x2", 0, 0), testBrick("left", "2x4", -3, 3), testBrick("right", "2x4", 1, 3)}
	checkFailure := func(s AssemblySolution, err error) {
		t.Helper()
		if err == nil || s.Placements != nil || s.Repair != nil || s.Evidence.Checked != 0 {
			t.Fatalf("unverified output: %+v %v", s, err)
		}
	}
	checkFailure(RepairAssembly(ctx, raw, StarterCatalog, 0))
	checkFailure(RepairAssembly(ctx, raw, cat, 4))
	s, err := repairAssembly(&searchBudget{ctx: ctx, limit: 1}, raw, sceneTilingParts(cat, true), cat, 0, nil)
	checkFailure(s, err)
	if code, _ := BuildErrorCode(err); code != BuildErrorSearchLimit {
		t.Fatalf("missing limit: %v", err)
	}
	canceled, cancel := context.WithCancel(ctx)
	cancel()
	checkFailure(RepairAssembly(canceled, raw, cat, 0))
	for _, mutate := range []func(*Placement){
		func(p *Placement) { p.X = -2 }, func(p *Placement) { p.ID = "left" },
		func(p *Placement) { p.Rotation = 30 }, func(p *Placement) { p.PartID = "unknown" },
	} {
		bad := append([]Placement(nil), raw...)
		mutate(&bad[2])
		checkFailure(RepairAssembly(ctx, bad, cat, 0))
	}
	raw[0].Module, raw[1].Module, raw[2].Module = "main/base", "main/beam", "main/beam"
	raw[1].Color = 15 // second half is still the wrong colour
	source := CompileResult{Recipe: splitBeamScene(), Plan: BuildPlan{Placements: raw}}
	refused, err := RepairScene(ctx, source, cat, time.Unix(0, 0))
	if err == nil || refused.Plan.Validation.Buildable || refused.Plan.Placements != nil || refused.MPD != "" {
		t.Fatalf("accepted input inconsistent with desired colours: %v", err)
	}
}

func TestAssemblyRepairMultipleObjects(t *testing.T) {
	raw := []Placement{testBrick("base", "2x2", 0, 0), testBrick("left", "2x4", -3, 3), testBrick("right", "2x4", 1, 3)}
	for _, p := range raw {
		p.ID, p.Object, p.Module = "second-"+p.ID, "second", "second/core"
		p.Z += 8
		raw = append(raw, p)
	}
	ctx, cat := context.Background(), sceneCatalog()
	s, err := RepairAssembly(ctx, raw, cat, 6)
	if err != nil || s.Repair == nil || s.Repair.Removed != 4 || s.Repair.Added != 4 || len(s.Placements) != 6 {
		t.Fatalf("unexpected multi-object repair: %+v %v", s, err)
	}
	ev, err := VerifyAssembly(ctx, s.Placements, cat)
	if err != nil || ev != s.Evidence || ev.Checked != 6 {
		t.Fatalf("bad combined assembly: %+v %v", ev, err)
	}
}
