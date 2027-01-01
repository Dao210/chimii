package build

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

func testBrick(id, part string, x, y int) Placement {
	return Placement{ID: id, PartID: "brick-" + part, X: x, Y: y, Step: y/3 + 1, Color: 4, Module: "main/core", Object: "main"}
}

func TestAssemblyCounterexamples(t *testing.T) {
	ctx := context.Background()
	small := []Placement{testBrick("base", "2x2", 0, 0), testBrick("left", "2x4", -3, 3), testBrick("right", "2x4", 1, 3)}
	if !Validate(small, UnlimitedInventory()).Buildable {
		t.Fatal("fixture no longer reproduces the grouped-step false positive")
	}
	for _, side := range []int{1, 2} {
		if _, err := VerifyAssembly(ctx, []Placement{small[0], small[side]}, StarterCatalog); err == nil {
			t.Fatal("unstable prefix accepted")
		}
	}
	if p, _, err := PlanAssembly(ctx, small, StarterCatalog); err == nil || len(p) != 0 {
		t.Fatal("balanced pair must not be placed simultaneously")
	}
	small[0] = testBrick("base", "2x4", -1, 0)
	if _, ev, err := PlanAssembly(ctx, small, StarterCatalog); err != nil || ev.Checked != 3 {
		t.Fatalf("wider base: %v", err)
	}
	blocked := []Placement{testBrick("base", "2x4", 0, 0), testBrick("pillar", "2x2", 0, 3), testBrick("cap", "2x4", 0, 6), testBrick("filler", "2x2", 2, 3)}
	blocked[3].Step = 4
	if !Validate(blocked, UnlimitedInventory()).Buildable {
		t.Fatal("must pass historical checks")
	}
	if _, err := VerifyAssembly(ctx, blocked, StarterCatalog); err == nil {
		t.Fatal("cannot insert through cap")
	}
	fixed, _, err := PlanAssembly(ctx, blocked, StarterCatalog)
	if err != nil || len(fixed) != 4 || fixed[3].ID != "cap" {
		t.Fatalf("assembly order: %+v %v", fixed, err)
	}
}

func TestAssemblyHouses(t *testing.T) {
	const path = "../../../tasks/evidence/brick-generation-optimization-2026-10-22/"
	for _, tc := range []struct {
		name   string
		height int
		count  int
	}{{"reference", 0, 291}, {"A", 3, 342}, {"B", 6, 345}} {
		t.Run(tc.name, func(t *testing.T) {
			var r AssemblyRecipe
			var saved CompileResult
			if tc.height == 0 {
				data, e := os.ReadFile(path + "authored-house.json")
				if e != nil {
					t.Fatal(e)
				}
				if e = json.Unmarshal(data, &saved); e != nil {
					t.Fatal(e)
				}
				r = saved.Recipe
			} else {
				data, e := os.ReadFile(path + "live-deepseek/low-architecture-recipe.json")
				if e != nil {
					t.Fatal(e)
				}
				if e = json.Unmarshal(data, &r); e != nil {
					t.Fatal(e)
				}
				for _, m := range r.Scene.Objects[0].Modules {
					for j, o := range m.Openings {
						if o.Height == 4 {
							m.Openings[j].Height = tc.height
						}
					}
				}
			}
			ctx := context.Background()
			catalog := sceneCatalog()
			cache := NewSceneCompileCache()
			if tc.height != 0 {
				// Rebuild the historical grouped order from the same source
				// via the retained v1 tiler. It must not poison the v2 cache.
				old := *r.Scene
				old.Version = 1
				legacy := r
				legacy.Scene = &old
				var e error
				saved, e = CompileSceneWithCache(ctx, legacy, UnlimitedInventory(), CatalogVersion, catalog, time.Unix(0, 0), cache)
				if e != nil {
					t.Fatal(e)
				}
			}
			if len(saved.Plan.Placements) != tc.count {
				t.Fatalf("changed baseline %d", len(saved.Plan.Placements))
			}
			ev, err := VerifyAssembly(ctx, saved.Plan.Placements, saved.Plan.Parts)
			if err == nil || !strings.Contains(err.Error(), "press point") {
				t.Fatalf("expected unverified press for original house, checked=%d: %v", ev.Checked, err)
			}
			t.Logf("original %d parts, stopped at brick %d: %v", tc.count, ev.Checked+1, err)
			start := time.Now()
			c, err := CompileSceneWithCache(ctx, r, UnlimitedInventory(), CatalogVersion, catalog, time.Unix(0, 0), cache)
			if err != nil {
				t.Fatal(err)
			}
			checkHouseReplay(t, saved.Plan, c, start)
			exportAssemblyFixture(t, "CHIMII_ASSEMBLY_OUTPUT", tc.name, c)
			t.Run("repair", func(t *testing.T) {
				// Repair the failing historical placements with only their original
				// part types available. The successful new tiling above is not input.
				saved.Recipe = r
				before, _ := json.Marshal(saved)
				start := time.Now()
				fixed, err := RepairScene(ctx, saved, saved.Plan.Parts, time.Unix(0, 0))
				if err != nil {
					t.Fatal(err)
				}
				after, _ := json.Marshal(saved)
				if !slices.Equal(before, after) {
					t.Fatal("repair mutated historical source")
				}
				checkHouseReplay(t, saved.Plan, fixed, start)
				rep := fixed.Plan.Validation.Evidence.AssemblyRepair
				if rep == nil || rep.Method != "retile" || rep.Reason != "press" || rep.Step != ev.Checked+1 ||
					rep.PlacementID != saved.Plan.Placements[ev.Checked].ID || rep.OriginalParts != tc.count ||
					rep.Removed == 0 || rep.Added == 0 || rep.OriginalParts-rep.Removed+rep.Added != len(fixed.Plan.Placements) {
					t.Fatalf("missing repair diagnosis: %+v", rep)
				}
				if fixed.Solver.Visited > maxSceneSearchNodes || fixed.Solver.Repairs < 1 || fixed.Solver.RepairNodes < 1 || fixed.Plan.Document.DesignHash != c.Plan.Document.DesignHash {
					t.Fatalf("unexpected solver result: %+v", fixed.Solver)
				}
				original := make(map[string]Placement)
				for _, q := range saved.Plan.Placements {
					original[q.ID] = q
				}
				for _, q := range fixed.Plan.Placements {
					if q.Y == 21 || q.Y == 36 || q.Y == 39 || (tc.height == 0 && (q.Y == 27 || q.Y == 30)) {
						continue
					}
					q.Step, q.Press = original[q.ID].Step, nil
					if q != original[q.ID] {
						t.Fatalf("touched an unrelated course: %s", q.ID)
					}
				}
				checkHandlingWidths(t, fixed.Plan.Placements, fixed.Plan.Parts, *fixed.Plan.Validation.Evidence.Assembly)
				t.Logf("verified repair: %+v", rep)
				exportAssemblyFixture(t, "CHIMII_ASSEMBLY_REPAIR_OUTPUT", tc.name, fixed)
			})
		})
	}
}

func checkHouseReplay(t *testing.T, original BuildPlan, c CompileResult, start time.Time) {
	t.Helper()
	ctx := context.Background()
	p := c.Plan
	if !maps.Equal(assemblyCells(original), assemblyCells(p)) {
		t.Fatal("module, colour or occupied cells changed")
	}
	if !p.Validation.Buildable || p.PhysicsProfileVersion != ManualAssemblyProfile || p.Handling == nil || len(p.Handling.Steps) != len(p.Steps) || p.Validation.Evidence.Physical != "not_tested" || p.Validation.Evidence.Assembly == nil || len(p.Steps) != len(p.Placements) || p.Validation.StepCount != len(p.Steps) || p.ContentHash != physicalContentHash(p) {
		t.Fatal("inconsistent proof or steps")
	}
	raised := 0
	for i, q := range p.Placements {
		if q.Y > 0 {
			raised++
		}
		if q.Step != i+1 || p.Steps[i].Number != q.Step || !slices.Equal(p.Steps[i].AddedPlacementIDs, []string{q.ID}) || (q.Y > 0) != (q.Press != nil) {
			t.Fatalf("bad instruction at step %d: %+v", i+1, q)
		}
	}
	ev, err := VerifyAssemblyPlan(ctx, p)
	if err != nil || ev != *p.Validation.Evidence.Assembly || ev.Checked != len(p.Steps) || ev.Pressed != raised || ev.MaximumResidual > assemblyTolerance || ev.MaximumPullRatio > 0.60000001 {
		t.Fatalf("failed fresh replay: %+v %v", ev, err)
	}
	t.Logf("same volume, %d steps, %d presses, max residual %.3g, max pull ratio %.3f, %s", ev.Checked, ev.Pressed, ev.MaximumResidual, ev.MaximumPullRatio, time.Since(start))
}

func exportAssemblyFixture(t *testing.T, outputKey, name string, c CompileResult) {
	t.Helper()
	if output := os.Getenv(outputKey); output != "" {
		if err := os.MkdirAll(output, 0700); err != nil {
			t.Fatal(err)
		}
		data, err := json.Marshal(c)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(filepath.Join(output, name+".json"), data, 0600); err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(filepath.Join(output, name+".mpd"), []byte(c.MPD), 0600); err != nil {
			t.Fatal(err)
		}
	}
}

func assemblyCells(plan BuildPlan) designTarget {
	cells := designTarget{}
	for _, p := range plan.Placements {
		s := orientedSizeWith(p, plan.Parts)
		for x := p.X; x < p.X+s.x; x++ {
			for z := p.Z; z < p.Z+s.z; z++ {
				for y := p.Y; y < p.Y+plan.Parts[p.PartID].PlatesY; y++ {
					cells[DesignVector{x, y, z}] = targetCell{p.Module, p.Color}
				}
			}
		}
	}
	return cells
}

func TestAssemblyRejectsInvalidInputs(t *testing.T) {
	ctx := context.Background()
	a, b := testBrick("a", "2x4", 0, 0), testBrick("b", "2x2", 0, 3)
	for name, change := range map[string]func(*Placement){
		"overlap":      func(p *Placement) { p.Y = 0 },
		"gap":          func(p *Placement) { p.Y = 6 },
		"misaligned":   func(p *Placement) { p.Y = 1 },
		"unsupported":  func(p *Placement) { p.X = 4 },
		"disconnected": func(p *Placement) { p.Y, p.X = 0, 4 },
		"duplicate":    func(p *Placement) { p.ID = a.ID },
		"rotation":     func(p *Placement) { p.Rotation = 45 },
		"unmodelled":   func(p *Placement) { p.PartID = "plate-2x2" },
		"cross_object": func(p *Placement) { p.Object = "other" },
		"one_stud":     func(p *Placement) { p.X, p.Z = 3, 1 },
		"forged_press": func(p *Placement) { p.Press = &AssemblyPress{0.25, 0.5} },
	} {
		t.Run(name, func(t *testing.T) {
			q := b
			change(&q)
			if _, err := VerifyAssembly(ctx, []Placement{a, q}, StarterCatalog); err == nil {
				t.Fatal("accepted invalid brick")
			}
		})
	}
	c := CatalogCopy(StarterCatalog)
	c[b.PartID].Connectors[0].X++
	if _, err := VerifyAssembly(ctx, []Placement{a, b}, c); err == nil {
		t.Fatal("accepted shifted connector")
	}
	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	if _, _, err := PlanAssembly(cancelled, []Placement{a, b}, StarterCatalog); !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
}

func TestAssemblyReordersForBalanceAndBindsPress(t *testing.T) {
	ctx := context.Background()
	parts := []Placement{testBrick("base", "2x2", 0, 0), testBrick("arm", "2x4", -3, 3), testBrick("counterweight", "2x2", 1, 3)}
	if _, err := VerifyAssembly(ctx, parts, StarterCatalog); err == nil {
		t.Fatal("unbalanced prefix passed")
	}
	ordered, ev, err := PlanAssembly(ctx, parts, StarterCatalog)
	if err != nil || ordered[1].ID != "counterweight" || ev.Pressed != 2 {
		t.Fatalf("missed feasible counterweight-first order %v %v", ordered, err)
	}
	if parts[1].ID != "arm" || parts[2].Step != 2 || parts[2].Press != nil {
		t.Fatal("mutated input")
	}
	plan := BuildPlan{PhysicsProfileVersion: AssemblyProfile, Placements: ordered, Parts: StarterCatalog, Steps: deriveSteps(ordered, len(ordered))}
	plan.ContentHash = physicalContentHash(plan)
	if _, err = VerifyAssemblyPlan(ctx, plan); err != nil {
		t.Fatal(err)
	}
	original := ordered[1].Press
	ordered[1].Press = nil
	if plan.ContentHash == physicalContentHash(plan) {
		t.Fatal("press was not bound by content hash")
	}
	plan.ContentHash = physicalContentHash(plan)
	if _, err = VerifyAssemblyPlan(ctx, plan); err == nil {
		t.Fatal("accepted missing press")
	}
	ordered[1].Press = original
	plan.ContentHash = physicalContentHash(plan)
	plan.Steps[1].AddedPlacementIDs = []string{"arm"}
	if _, err = VerifyAssemblyPlan(ctx, plan); err == nil {
		t.Fatal("accepted swapped step")
	}
}

func TestAssemblySceneNeverReturnsUnverifiedPlan(t *testing.T) {
	r := splitBeamScene()
	c, err := CompileScene(context.Background(), r, UnlimitedInventory(), CatalogVersion, StarterCatalog, time.Unix(0, 0))
	if err == nil || c.Plan.Validation.Buildable || len(c.Plan.Placements) > 0 || len(c.MPD) > 0 || c.Solver == nil || c.Solver.Status != "assembly_unverified" {
		t.Fatalf("expected a failed assembly gate, got %+v %v", c.Solver, err)
	}
}
