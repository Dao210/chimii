package build

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"slices"
	"sort"
	"time"
)

// Replaying an existing plan can require several complete static solves.
// Interactive generation instead shares the shorter scene deadline.
const assemblyRepairTimeout = 90 * time.Second

// AssemblyRepairEvidence describes a verified change relative to the input.
// Step is the one-based input ordinal, even for historical grouped steps.
type AssemblyRepairEvidence struct {
	Method        string `json:"method"`
	Reason        string `json:"reason"`
	Step          int    `json:"step"`
	PlacementID   string `json:"placement_id"`
	RelatedID     string `json:"related_id,omitempty"`
	OriginalParts int    `json:"original_parts"`
	Removed       int    `json:"removed"`
	Added         int    `json:"added"`
}

type AssemblySolution struct {
	Handling   *HandlingPlan
	Placements []Placement
	Evidence   AssemblyEvidence
	Repair     *AssemblyRepairEvidence
}

func sceneTilingParts(catalog PartCatalog, assembly bool) []PartSpec {
	var parts []PartSpec
	for _, p := range catalog {
		if (assembly && assemblyPart(p)) || (!assembly && IsShapePartEligible(p)) {
			parts = append(parts, p)
		}
	}
	sort.Slice(parts, func(i, j int) bool { return parts[i].ID < parts[j].ID })
	return parts
}

// One target per object. Target cells include module ownership and colour.
// Missing contacts may be repairable. Missing or overlapping volume is not.
func assemblyTarget(parts []Placement, catalog PartCatalog) (designTarget, error) {
	target := designTarget{}
	checked := map[string]bool{}
	for _, p := range parts {
		spec := catalog[p.PartID]
		if !checked[p.PartID] {
			if spec.ID != p.PartID || !assemblyPart(spec) {
				return nil, assemblyError(p, "unknown assembly part")
			}
			checked[p.PartID] = true
		}
		size := orientedSizeWith(p, catalog)
		for x := 0; x < size.x; x++ {
			for z := 0; z < size.z; z++ {
				for y := 0; y < spec.PlatesY; y++ {
					k := DesignVector{p.X + x, p.Y + y, p.Z + z}
					if _, exists := target[k]; exists {
						return nil, assemblyError(p, "overlapping input")
					}
					target[k] = targetCell{p.Module, p.Color}
				}
			}
		}
	}
	return target, nil
}

// RepairAssembly works on an ordered, immutable placement list. It never
// substitutes a larger base or modifies holes to gain an extra support.
func RepairAssembly(ctx context.Context, input []Placement, catalog PartCatalog, exactCount int) (AssemblySolution, error) {
	ctx, cancel := context.WithTimeout(ctx, assemblyRepairTimeout)
	defer cancel()
	return repairAssembly(&searchBudget{ctx: ctx, limit: maxSceneSearchNodes}, input, sceneTilingParts(catalog, true), catalog, exactCount, nil)
}

func repairAssembly(budget *searchBudget, input []Placement, parts []PartSpec, catalog PartCatalog, exactCount int, scene *SceneSpec) (AssemblySolution, error) {
	ctx := budget.ctx
	if err := ctx.Err(); err != nil {
		return AssemblySolution{}, err
	}
	if exactCount != 0 && exactCount != len(input) {
		return AssemblySolution{}, &BuildError{Code: BuildErrorCountUnsupported, Cause: fmt.Errorf("exact count %d does not match compiled %d", exactCount, len(input))}
	}
	ordered, ev, originalErr := PlanAssembly(ctx, input, catalog)
	if originalErr == nil {
		solution := AssemblySolution{Placements: ordered, Evidence: ev}
		for i, p := range input {
			if p.ID != ordered[i].ID {
				_, reason := VerifyAssembly(ctx, input, catalog)
				if err := ctx.Err(); err != nil {
					return AssemblySolution{}, err
				}
				var fault *assemblyFault
				if !errors.As(reason, &fault) {
					fault = &assemblyFault{index: i, bearing: -1, kind: "order"}
				}
				solution.Repair = describeRepair(input, fault, "reorder")
				break
			}
			if p.Press != nil && (ordered[i].Press == nil || *ordered[i].Press != *p.Press) && solution.Repair == nil {
				solution.Repair = describeRepair(input, &assemblyFault{index: i, bearing: -1, kind: "press"}, "press")
			}
		}
		return solution, nil
	}
	if err := ctx.Err(); err != nil {
		return AssemblySolution{}, err
	}

	// A failed reverse search can report the last reaction at the table.
	// Locate the first unsafe forward placement and its actual load path.
	_, failure := VerifyAssembly(ctx, input, catalog)
	if err := ctx.Err(); err != nil {
		return AssemblySolution{}, err
	}
	var fault *assemblyFault
	if !errors.As(failure, &fault) {
		return AssemblySolution{}, originalErr
	}
	repair := describeRepair(input, fault, "retile")
	groups := map[string][]Placement{}
	var ids []string
	for _, p := range input {
		if _, seen := groups[p.Object]; !seen {
			ids = append(ids, p.Object)
		}
		groups[p.Object] = append(groups[p.Object], p)
	}
	if len(ids) > 1 {
		// Disjoint grounded objects can have independent faults. Fix each in
		// isolation and replay the whole scene to catch cross-object blockers.
		var joined []Placement
		for _, id := range ids {
			group := groups[id]
			var sub *SceneSpec
			if scene != nil {
				for _, o := range scene.Objects {
					if o.ID == id {
						sub = &SceneSpec{Version: scene.Version, Objects: []SceneObject{o}}
						break
					}
				}
			}
			count := 0
			if exactCount > 0 {
				count = len(group)
			}
			piece, err := repairAssembly(budget, group, parts, catalog, count, sub)
			if err != nil {
				return AssemblySolution{}, err
			}
			joined = append(joined, piece.Placements...)
		}
		fixed, ev, err := PlanAssembly(ctx, joined, catalog)
		if err != nil {
			return AssemblySolution{}, err
		}
		repair.Removed, repair.Added = assemblyChanges(input, fixed)
		if repair.Removed == 0 && repair.Added == 0 {
			repair.Method = "reorder"
		}
		return AssemblySolution{Placements: fixed, Evidence: ev, Repair: repair}, nil
	}
	return retileAssembly(budget, input, parts, catalog, exactCount, scene, repair, failure)
}

func describeRepair(input []Placement, fault *assemblyFault, method string) *AssemblyRepairEvidence {
	rep := &AssemblyRepairEvidence{Method: method, Reason: fault.kind, Step: fault.index + 1, PlacementID: input[fault.index].ID, OriginalParts: len(input)}
	if fault.bearing >= 0 && fault.bearing != fault.index {
		rep.RelatedID = input[fault.bearing].ID
	}
	return rep
}

func retileAssembly(budget *searchBudget, local []Placement, parts []PartSpec, catalog PartCatalog, count int, scene *SceneSpec, repair *AssemblyRepairEvidence, failure error) (AssemblySolution, error) {
	ctx := budget.ctx
	at := repair.Step - 1
	target, err := assemblyTarget(local, catalog)
	if err != nil {
		return AssemblySolution{}, err
	}
	cells := sortedTargetCells(target)
	for _, region := range repairRegions(local, at, catalog) {
		if budget.exhausted() {
			break
		}
		for variant := 0; variant < 2 && !budget.exhausted(); variant++ {
			search := &shapeSearch{
				assembly: true, budget: budget, start: budget.used, limit: min(1024, 32*len(region)), catalog: catalog, parts: parts,
				target: target, cells: cells, occupied: map[DesignVector]int{}, remaining: map[inventoryKey]int{},
				inventory: UnlimitedInventory(), maxParts: maxObjectParts, exactCount: count, variant: variant, seamPriority: variant > 0,
			}
			budget.repairAttempts++
			for i, p := range local {
				if !region[i] {
					search.seedPlacement(p)
				}
			}
			frozen := len(search.placements)
			search.normalize = func(candidate []Placement) []Placement {
				out := slices.Clone(candidate)
				for i := frozen; i < len(out); i++ {
					out[i].Object = local[at].Object
				}
				return out
			}
			var result AssemblySolution
			tries := 0
			search.accept = func(candidate []Placement) bool {
				removed, added := assemblyChanges(local, candidate)
				if removed == 0 && added == 0 {
					return false
				}
				tries++
				if tries >= 3 {
					search.limited = true
				}
				next, err := assemblyTarget(candidate, catalog)
				if err != nil || !maps.Equal(target, next) {
					return false
				}
				all := sceneSteps(candidate, catalog)
				fixed, evidence, err := PlanAssembly(ctx, all, catalog)
				if err != nil {
					return false
				}
				if scene != nil {
					if !validateScenePlacements(fixed, scene, catalog).Buildable {
						return false
					}
					plan := BuildPlan{Placements: fixed, Connections: deriveExactConnections(fixed, catalog)}
					if _, err := inspectAssemblyInterfaces(plan, *scene, catalog); err != nil {
						return false
					}
				}
				repair.Removed, repair.Added = removed, added
				result = AssemblySolution{Placements: fixed, Evidence: evidence, Repair: repair}
				return true
			}
			if search.walk(0) {
				if err := ctx.Err(); err != nil {
					return AssemblySolution{}, err
				}
				budget.repairs++
				return result, nil
			}
		}
	}
	if ctx.Err() != nil {
		return AssemblySolution{}, ctx.Err()
	}
	if budget.exhausted() {
		return AssemblySolution{}, &BuildError{Code: BuildErrorSearchLimit, Cause: failure}
	}
	return AssemblySolution{}, failure
}

// Grow through touching bricks, starting on the failed course, then include
// the bearing course and finally the adjacent load path. Never cross objects.
func repairRegions(parts []Placement, at int, catalog PartCatalog) []map[int]bool {
	var regions []map[int]bool
	y := parts[at].Y
	for _, extent := range []struct{ lo, hi, limit int }{{y, y, 8}, {y - 3, y, 64}, {y - 6, y + 3, 96}} {
		queue := []int{at}
		seen := map[int]bool{at: true}
		for k := 0; k < len(queue) && len(queue) < extent.limit; k++ {
			for i, p := range parts {
				if !seen[i] && p.Y >= extent.lo && p.Y <= extent.hi && solidPartsTouch(parts[queue[k]], p, catalog) {
					seen[i] = true
					queue = append(queue, i)
					if len(queue) == extent.limit {
						break
					}
				}
			}
		}
		if len(regions) == 0 || !maps.Equal(regions[len(regions)-1], seen) {
			regions = append(regions, seen)
		}
	}
	return regions
}

func placementShape(p Placement) Placement { p.ID, p.Step, p.Press = "", 0, nil; return p }

func assemblyChanges(before, after []Placement) (int, int) {
	original := map[Placement]bool{}
	for _, p := range before {
		original[placementShape(p)] = true
	}
	same := 0
	for _, p := range after {
		if original[placementShape(p)] {
			same++
		}
	}
	return len(before) - same, len(after) - same
}
