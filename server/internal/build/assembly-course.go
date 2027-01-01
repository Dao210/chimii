package build

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"slices"
	"sort"
)

type courseCell struct{ x, z int }
type courseCandidate struct {
	part  Placement
	cells []courseCell
	score int
}

func footprint(p Placement, cat PartCatalog) []courseCell {
	size := orientedSizeWith(p, cat)
	cells := make([]courseCell, 0, size.x*size.z)
	for z := p.Z; z < p.Z+size.z; z++ {
		for x := p.X; x < p.X+size.x; x++ {
			cells = append(cells, courseCell{x, z})
		}
	}
	return cells
}

// A stud inside the convex hull of supported studs has a downward
// compression path. Use centres to prune the search only. Replay checks
// the actual four contact samples, all brick weights and both load limits.
func supportedCells(cells []courseCell, below map[courseCell]bool) []courseCell {
	var points []supportPoint
	for _, c := range cells {
		if below[c] {
			points = append(points, supportPoint{float64(c.x), float64(c.z)})
		}
	}
	h := convexSupportHull(points)
	var safe []courseCell
	for _, c := range cells {
		if insideSupport(h, supportPoint{float64(c.x), float64(c.z)}) {
			safe = append(safe, c)
		}
	}
	return safe
}

// A short cantilever may have room for the brick yet no room for the
// pressing finger before the pinch is released. Prune even in free space.
func handoffPossible(p Placement, cells []courseCell, below map[courseCell]bool, cat PartCatalog, h HandlingProfile) bool {
	var pts []supportPoint
	for _, c := range cells {
		if _, ok := below[c]; ok {
			for _, dx := range []float64{.35, .65} {
				for _, dz := range []float64{.35, .65} {
					pts = append(pts, supportPoint{float64(c.x) + dx, float64(c.z) + dz})
				}
			}
		}
	}
	a, d := cells[0], cells[len(cells)-1]
	if insideSupport(convexSupportHull(pts), supportPoint{float64(a.x+d.x+1) / 2, float64(a.z+d.z+1) / 2}) {
		return true
	}
	g := assemblyGraph{parts: []Placement{p}}
	for _, c := range cells {
		if below[c] && g.findGrip(0, cat, h, &AssemblyPress{float64(c.x) + .5, float64(c.z) + .5}, true).Grip != "" {
			return true
		}
	}
	return false
}

func unsupportedEdges(cells []courseCell, below map[courseCell]bool, press bool) int {
	x0, z0, x1, z1 := 100, 100, -100, -100
	for _, c := range cells {
		if ok, exists := below[c]; exists && (!press || ok) {
			x0, z0 = min(c.x, x0), min(c.z, z0)
			x1, z1 = max(x1, c.x), max(z1, c.z)
		}
	}
	a, b := cells[0], cells[len(cells)-1]
	return x0 - a.x + b.x - x1 + z0 - a.z + b.z - z1
}

// Exact cover of a single affected course. Unlike the general tiler the
// branching cell is the one with the fewest remaining pressure-safe spans.
func coverCourse(b *searchBudget, old []Placement, below map[courseCell]bool, parts []PartSpec, cat PartCatalog, variant int, locked bool, h HandlingProfile) ([]Placement, bool) {
	target := map[courseCell]targetCell{}
	previous := map[Placement]Placement{}
	for _, p := range old {
		for _, cell := range footprint(p, cat) {
			target[cell] = targetCell{p.Module, p.Color}
		}
		previous[placementShape(p)] = p
	}
	keys := slices.SortedFunc(maps.Keys(target), func(a, b courseCell) int {
		if a.z != b.z {
			return a.z - b.z
		}
		return a.x - b.x
	})
	choices := map[courseCell][]*courseCandidate{}
	for _, c := range keys {
		if b.exhausted() {
			return nil, false
		}
		value := target[c]
		for _, spec := range parts {
			for rot := 0; rot <= 90; rot += 90 {
				if rot == 90 && spec.StudsX == spec.StudsZ {
					continue
				}
				p := Placement{Object: old[0].Object, Module: value.Node, Color: value.Color, PartID: spec.ID, X: c.x, Y: old[0].Y, Z: c.z, Rotation: rot}
				cells := footprint(p, cat)
				contacts, ready := 0, 0
				matches := true
				for _, k := range cells {
					if v, ok := target[k]; !ok || v != value {
						matches = false
						break
					}
					if ok, exists := below[k]; exists {
						contacts++
						if ok {
							ready++
						}
					}
				}
				if !matches || contacts < minimumSupportEngagement(p, cat) || ready == 0 || variant != 0 && !handoffPossible(p, cells, below, cat, h) {
					continue
				}
				score := 20*len(cells) - 40*unsupportedEdges(cells, below, false) - 20*unsupportedEdges(cells, below, true)
				// Try preservation first, then favour a wide load path,
				// then favour long spans bearing at both ends.
				switch variant {
				case 1:
					score += 200*ready - 200*unsupportedEdges(cells, below, true)
				case 2:
					score += 120*len(cells) - 150*unsupportedEdges(cells, below, false)
				}
				if orig, ok := previous[p]; ok {
					p = orig
					if variant == 0 {
						score += 500
					}
				} else {
					p.ID = fmt.Sprintf("%s:%d:%d:%d", p.Module, p.X, p.Y, p.Z)
				}
				candidate := &courseCandidate{p, cells, score}
				for _, k := range cells {
					choices[k] = append(choices[k], candidate)
				}
			}
		}
	}
	for _, options := range choices {
		sort.SliceStable(options, func(i, j int) bool { return options[i].score > options[j].score })
	}
	var out []Placement
	busy := map[courseCell]bool{}
	start := b.used
	var walk func() bool
	walk = func() bool {
		if b.used-start >= 2048 || !b.consume(true) {
			return false
		}
		if len(busy) == len(keys) {
			return !locked || len(out) == len(old)
		}
		if (locked && len(out) >= len(old)) || len(out) >= maxObjectParts {
			return false
		}
		var best []*courseCandidate
		for _, k := range keys {
			if busy[k] {
				continue
			}
			var valid []*courseCandidate
		candidates:
			for _, q := range choices[k] {
				for _, v := range q.cells {
					if busy[v] {
						continue candidates
					}
				}
				valid = append(valid, q)
				if best != nil && len(valid) >= len(best) {
					break
				}
			}
			if len(valid) == 0 {
				return false
			}
			if best == nil || len(valid) < len(best) {
				best = valid
			}
		}
		for _, q := range best {
			for _, k := range q.cells {
				busy[k] = true
			}
			out = append(out, q.part)
			if walk() {
				return true
			}
			out = out[:len(out)-1]
			for _, k := range q.cells {
				delete(busy, k)
			}
		}
		return false
	}
	if !walk() {
		return nil, false
	}
	return out, true
}

func rebuildCourses(b *searchBudget, input []Placement, parts []PartSpec, cat PartCatalog, variant int, locked bool, h HandlingProfile) ([]Placement, bool) {
	grouped := map[string]map[int][]Placement{}
	var ids []string
	for _, p := range input {
		if grouped[p.Object] == nil {
			ids = append(ids, p.Object)
			grouped[p.Object] = map[int][]Placement{}
		}
		grouped[p.Object][p.Y] = append(grouped[p.Object][p.Y], p)
	}
	var out []Placement
	for _, id := range ids {
		stack := grouped[id]
		below := map[courseCell]bool{}
		count := 0
		for _, y := range slices.Sorted(maps.Keys(stack)) {
			layer := stack[y]
			if y > 0 && slices.ContainsFunc(layer, func(p Placement) bool {
				cells := footprint(p, cat)
				return len(supportedCells(cells, below)) == 0 || !handoffPossible(p, cells, below, cat, h)
			}) {
				var ok bool
				b.repairAttempts++
				layer, ok = coverCourse(b, layer, below, parts, cat, variant, locked, h)
				if !ok {
					return nil, false
				}
			}
			next := map[courseCell]bool{}
			for _, p := range layer {
				cells := footprint(p, cat)
				for _, c := range cells {
					next[c] = y == 0
				}
				for _, c := range supportedCells(cells, below) {
					next[c] = true
				}
			}
			count += len(layer)
			if count > maxObjectParts || len(out)+len(layer) > MaxSceneParts {
				return nil, false
			}
			out = append(out, layer...)
			below = next
		}
	}
	return sceneSteps(out, cat), true
}

// RepairManualAssembly is the reference-profile gate for placement-only
// callers. Scene compilation additionally enforces the recipe and interfaces.
func RepairManualAssembly(ctx context.Context, input []Placement, cat PartCatalog, count int, profile HandlingProfile) (AssemblySolution, error) {
	ctx, cancel := context.WithTimeout(ctx, assemblyRepairTimeout)
	defer cancel()
	return planWithHandling(&searchBudget{ctx: ctx, limit: maxSceneSearchNodes}, input, sceneTilingParts(cat, true), cat, count, nil, profile)
}

func planWithHandling(b *searchBudget, input []Placement, parts []PartSpec, cat PartCatalog, count int, scene *SceneSpec, profile HandlingProfile) (AssemblySolution, error) {
	if err := profile.validate(); err != nil {
		return AssemblySolution{}, err
	}
	base, err := repairAssembly(b, input, parts, cat, count, scene)
	if err != nil {
		return AssemblySolution{}, err
	}
	sol, err := manualReplay(b.ctx, base.Placements, cat, profile, nil)
	if err == nil {
		sol.Repair = base.Repair
		if sol.Repair == nil {
			for i, p := range input {
				if p.Press != nil && *p.Press != *sol.Placements[i].Press {
					sol.Repair = describeRepair(input, &assemblyFault{index: i, bearing: -1, kind: "press"}, "press")
					break
				}
			}
		}
		return sol, nil
	}
	var fault *assemblyFault
	if !errors.As(err, &fault) {
		return AssemblySolution{}, err
	}
	last := err
	for variant := -1; variant < 3 && !b.exhausted(); variant++ {
		var candidate []Placement
		if variant < 0 {
			if fault.kind != "access" {
				continue
			}
			candidate = sceneSteps(base.Placements, cat)
		} else {
			var ok bool
			candidate, ok = rebuildCourses(b, base.Placements, parts, cat, variant, count > 0, profile)
			if !ok {
				continue
			}
		}
		if count > 0 && len(candidate) != count {
			continue
		}
		trial, e := manualReplay(b.ctx, candidate, cat, profile, nil)
		if e != nil {
			last = e
			continue
		}
		if scene != nil {
			if !validateScenePlacements(trial.Placements, scene, cat).Buildable {
				continue
			}
			plan := BuildPlan{Placements: trial.Placements, Connections: deriveExactConnections(trial.Placements, cat)}
			if _, e := inspectAssemblyInterfaces(plan, *scene, cat); e != nil {
				last = e
				continue
			}
		}
		rep := base.Repair
		if rep == nil {
			rep = describeRepair(input, fault, "reorder")
		}
		rep.Removed, rep.Added = assemblyChanges(input, trial.Placements)
		if rep.Removed > 0 {
			rep.Method = "retile"
		}
		trial.Repair = rep
		b.repairs++
		return trial, nil
	}
	if e := b.ctx.Err(); e != nil {
		return AssemblySolution{}, e
	}
	if b.exhausted() {
		return AssemblySolution{}, &BuildError{Code: BuildErrorSearchLimit, Cause: last}
	}
	return AssemblySolution{}, last
}
