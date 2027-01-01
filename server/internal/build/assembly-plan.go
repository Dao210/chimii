package build

import (
	"context"
	"fmt"
	"sort"
	"strings"
)

const (
	AssemblyProfile = "upright-stud-assembly-v1"
	assemblyClutch  = 0.98
	assemblyPress   = 1.0
	// Reserve 40% of the assumed clutch envelope. This is a planning
	// margin, not a measured factor of safety for a physical kit.
	assemblyPullLimit = 0.60 * assemblyClutch / 4
	assemblyTolerance = 1e-7
)

// Press coordinates are in the same world stud grid as the placement.
type AssemblyPress struct {
	X float64 `json:"x"`
	Z float64 `json:"z"`
}

type AssemblyEvidence struct {
	Profile          string  `json:"profile"`
	Checked          int     `json:"checked"`
	Pressed          int     `json:"pressed"`
	PressN           float64 `json:"press_n"`
	ClutchPerStudN   float64 `json:"clutch_per_stud_n"`
	MaximumResidual  float64 `json:"maximum_residual"`
	MaximumPullRatio float64 `json:"maximum_pull_ratio"`
}

type assemblyNode struct {
	support      brickSupport
	below, above []int
	presses      []supportPoint
}

type assemblyGraph struct {
	ctx        context.Context
	parts      []Placement
	nodes      []assemblyNode
	descending []int
	loads      []verticalLoad
}

// Only located, recoverable failures may trigger retiling. Invalid catalog
// metadata, collisions and bad identifiers never reach the repair search.
type assemblyFault struct {
	index, bearing int
	kind           string
	detail         string
}

func (e *assemblyFault) Error() string { return e.detail }

func recoverableAssemblyError(p Placement, index, bearing int, kind, detail string) error {
	return &BuildError{Code: BuildErrorStructureInvalid, Cause: &assemblyFault{
		index: index, bearing: bearing, kind: kind,
		detail: fmt.Sprintf("assembly %s at (%d,%d,%d): %s", p.ID, p.X, p.Y, p.Z, detail),
	}}
}

func assemblyError(p Placement, reason string) error {
	return &BuildError{Code: BuildErrorStructureInvalid, Cause: fmt.Errorf("assembly %s at (%d,%d,%d): %s", p.ID, p.X, p.Y, p.Z, reason)}
}

// A full, regular stud/receptor grid makes each occupied column an exact
// insertion constraint. No bounding-box inference for wheels or other shapes.
func assemblyPart(p PartSpec) bool {
	m, ok := referenceBrickMass[strings.ToLower(p.LDrawID)]
	if !ok || m.x != p.StudsX || m.z != p.StudsZ || p.PlatesY != 3 ||
		p.OriginYOffsetLDU != 0 || p.OriginCenterZOffsetLDU != 0 ||
		p.Bounds.MinX != float64(-m.x*10) || p.Bounds.MinZ != float64(-m.z*10) ||
		(p.Bounds.MinY != 0 && p.Bounds.MinY != -4) ||
		p.Occupancy.Profile != "stud_tube_rect" || p.Occupancy.GroundContactProfile != "footprint" ||
		!IsShapePartEligible(p) {
		return false
	}
	grid := rectangularConnectors(m.x, m.z, 3, true, true)
	if len(p.Connectors) != len(grid) {
		return false
	}
	type pin struct {
		x, y, z         int
		kind, direction string
	}
	pins := map[pin]bool{}
	for _, q := range p.Connectors {
		pins[pin{q.X, q.Y, q.Z, q.Kind, q.Direction}] = true
	}
	for _, q := range grid {
		if !pins[pin{q.X, q.Y, q.Z, q.Kind, q.Direction}] {
			return false
		}
	}
	return true
}

func makeAssemblyGraph(ctx context.Context, parts []Placement, catalog PartCatalog) (*assemblyGraph, error) {
	n := len(parts)
	if n < 1 || n > MaxSceneParts {
		return nil, designError("assembly outside part budget")
	}
	g := &assemblyGraph{ctx: ctx, parts: parts, nodes: make([]assemblyNode, n), loads: make([]verticalLoad, n)}
	ids := map[string]bool{}
	checked := map[string]bool{}
	columns := map[[2]int][]int{}
	for i, p := range parts {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		spec := catalog[p.PartID]
		if !checked[p.PartID] {
			if spec.ID != p.PartID || !assemblyPart(spec) {
				return nil, assemblyError(p, "unverified part mass, geometry or connectors for "+p.PartID)
			}
			checked[p.PartID] = true
		}
		size := orientedSizeWith(p, catalog)
		if p.ID == "" || ids[p.ID] || p.Rotation < 0 || p.Rotation > 270 || p.Rotation%90 != 0 ||
			p.Y < 0 || p.Y > 125 || p.Y%3 != 0 ||
			p.X < -64 || p.X > 64-size.x || p.Z < -64 || p.Z > 64-size.z {
			return nil, assemblyError(p, "invalid placement")
		}
		ids[p.ID] = true
		g.descending = append(g.descending, i)
		for x := p.X; x < p.X+size.x; x++ {
			for z := p.Z; z < p.Z+size.z; z++ {
				key := [2]int{x, z}
				columns[key] = append(columns[key], i)
			}
		}
	}
	parents := make([]int, n)
	for i := range parents {
		parents[i] = i
	}
	root := func(i int) int {
		for i != parents[i] {
			parents[i] = parents[parents[i]]
			i = parents[i]
		}
		return i
	}
	sort.SliceStable(g.descending, func(i, j int) bool { return parts[g.descending[i]].Y > parts[g.descending[j]].Y })
	for i, p := range parts {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		node := &g.nodes[i]
		s := &node.support
		size := orientedSizeWith(p, catalog)
		weight := referenceBrickMass[strings.ToLower(catalog[p.PartID].LDrawID)].grams * 0.00981
		s.center = supportPoint{float64(p.X) + float64(size.x)/2, float64(p.Z) + float64(size.z)/2}
		s.weight.add(weight, s.center)
		for x := p.X; x < p.X+size.x; x++ {
			for z := p.Z; z < p.Z+size.z; z++ {
				for _, j := range columns[[2]int{x, z}] {
					if j == i {
						continue
					}
					other := parts[j]
					switch {
					case other.Y == p.Y:
						return nil, assemblyError(p, "collision with "+other.ID)
					case other.Y > p.Y:
						node.above = append(node.above, j)
					case other.Y+3 == p.Y:
						if p.Object != other.Object {
							return nil, assemblyError(p, "cross-object stud contact")
						}
						parents[root(i)] = root(j)
						node.below = append(node.below, j)
						node.presses = append(node.presses, supportPoint{float64(x) + 0.5, float64(z) + 0.5})
						for _, dx := range []float64{0.35, 0.65} {
							for _, dz := range []float64{0.35, 0.65} {
								s.sites = append(s.sites, bearing{supportPoint{float64(x) + dx, float64(z) + dz}, j})
							}
						}
					}
				}
			}
		}
		if p.Y == 0 {
			for _, x := range []int{p.X, p.X + size.x} {
				for _, z := range []int{p.Z, p.Z + size.z} {
					s.sites = append(s.sites, bearing{supportPoint{float64(x), float64(z)}, -1})
				}
			}
		} else if len(node.below) < minimumSupportEngagement(p, catalog) {
			return nil, recoverableAssemblyError(p, i, -1, "support", "insufficient seated studs")
		}
		s.prepare()
	}
	objects := map[string]int{}
	for i, p := range parts {
		if r, ok := objects[p.Object]; ok && root(i) != r {
			return nil, recoverableAssemblyError(p, i, -1, "disconnected", "disconnected final object")
		}
		objects[p.Object] = root(i)
	}
	return g, nil
}

func (g *assemblyGraph) blocker(i int, active []bool) int {
	for _, j := range g.nodes[i].above {
		if active[j] {
			return j
		}
	}
	return -1
}

// Press only on the centre of an engaged stud, never a cantilever tip.
// The vertical contact patch fits inside the already checked insertion sweep.
func (g *assemblyGraph) press(i int, active []bool, required *AssemblyPress) (*AssemblyPress, loadWitness, int) {
	points := g.nodes[i].presses
	bad := -1
	if required != nil {
		bad = i
		points = nil
		for _, pt := range g.nodes[i].presses {
			if required.X == pt.x && required.Z == pt.z {
				points = []supportPoint{pt}
				break
			}
		}
	}
	for _, point := range points {
		proof, failed := g.balance(active, i, point)
		if failed < 0 {
			return &AssemblyPress{X: point.x, Z: point.z}, proof, -1
		}
		bad = failed
	}
	for _, point := range points {
		if proof, ok := g.coupled(active, i, point); ok {
			return &AssemblyPress{X: point.x, Z: point.z}, proof, -1
		}
	}
	return nil, loadWitness{}, bad
}

// VerifyAssembly checks the supplied order, one physical placement at a time.
// It never sorts a bad sequence into a good one or trusts saved connections.
func VerifyAssembly(ctx context.Context, parts []Placement, catalog PartCatalog) (AssemblyEvidence, error) {
	g, err := makeAssemblyGraph(ctx, parts, catalog)
	if err != nil {
		return AssemblyEvidence{}, err
	}

	ev := AssemblyEvidence{Profile: AssemblyProfile, PressN: assemblyPress, ClutchPerStudN: assemblyClutch}
	active := make([]bool, len(g.parts))
	for i, p := range g.parts {
		if err := ctx.Err(); err != nil {
			return ev, err
		}
		if j := g.blocker(i, active); j >= 0 {
			return ev, recoverableAssemblyError(p, i, j, "blocked", "blocked vertical insertion by "+g.parts[j].ID)
		}
		for _, j := range g.nodes[i].below {
			if !active[j] {
				return ev, recoverableAssemblyError(p, i, j, "order", "missing earlier support "+g.parts[j].ID)
			}
		}
		active[i] = true
		press, loaded, bad := g.press(i, active, p.Press)
		if ctx.Err() != nil {
			return ev, ctx.Err()
		}
		if bad >= 0 {
			return ev, recoverableAssemblyError(p, i, bad, "press", "no verified press point; load path at "+g.parts[bad].ID)
		}
		released, bad := g.balance(active, -1, supportPoint{})
		if bad >= 0 {
			return ev, recoverableAssemblyError(p, i, bad, "release", "no verified equilibrium after release at "+g.parts[bad].ID)
		}
		if press != nil {
			ev.Pressed++
		}
		ev.MaximumPullRatio = max(ev.MaximumPullRatio, loaded.ratio, released.ratio)
		ev.MaximumResidual = max(ev.MaximumResidual, loaded.residual, released.residual)
		ev.Checked++
	}
	return ev, ctx.Err()
}

// PlanAssembly searches backwards over exposed bricks. Removal must preserve
// the remaining structure and its inverse must admit a seated press. Always
// rebuild the graph and independently replay the resulting forward order.
func PlanAssembly(ctx context.Context, parts []Placement, catalog PartCatalog) ([]Placement, AssemblyEvidence, error) {
	g, err := makeAssemblyGraph(ctx, parts, catalog)
	if err != nil {
		return nil, AssemblyEvidence{}, err
	}
	active := make([]bool, len(parts))
	for i := range active {
		active[i] = true
	}
	if _, bad := g.balance(active, -1, supportPoint{}); bad >= 0 {
		return nil, AssemblyEvidence{}, assemblyError(parts[bad], "final equilibrium unverified")
	}
	result := make([]Placement, len(parts))
	budget := len(parts)*2 + 64
	var failure error
	var remove func(int) bool
	remove = func(n int) bool {
		if n == 0 {
			return true
		}
		for i := len(parts) - 1; i >= 0; i-- {
			if ctx.Err() != nil || budget <= 0 {
				return false
			}
			if !active[i] || g.blocker(i, active) >= 0 {
				continue
			}
			budget--
			press, _, bad := g.press(i, active, parts[i].Press)
			if bad >= 0 && parts[i].Press != nil {
				press, _, bad = g.press(i, active, nil)
			}
			if bad >= 0 {
				if failure == nil {
					failure = assemblyError(parts[i], "no verified press point; load path at "+parts[bad].ID)
				}
				continue
			}
			active[i] = false
			if _, bad := g.balance(active, -1, supportPoint{}); bad < 0 {
				result[n-1] = parts[i]
				result[n-1].Step = n
				result[n-1].Press = press
				if remove(n - 1) {
					return true
				}
			} else if failure == nil {
				failure = assemblyError(parts[i], "unstable remainder after removal at "+parts[bad].ID)
			}
			active[i] = true
		}
		return false
	}
	if !remove(len(parts)) {
		if ctx.Err() != nil {
			return nil, AssemblyEvidence{}, ctx.Err()
		}
		if budget <= 0 {
			return nil, AssemblyEvidence{}, &BuildError{Code: BuildErrorSearchLimit, Cause: fmt.Errorf("disassembly search limit: %v", failure)}
		}
		return nil, AssemblyEvidence{}, failure
	}
	ev, err := VerifyAssembly(ctx, result, catalog)
	if err != nil {
		return nil, AssemblyEvidence{}, err
	}
	return result, ev, nil
}

// VerifyAssemblyPlan replays the instructions exactly as delivered. Historical
// grouped orders can be explored with VerifyAssembly but cannot earn this profile.
func VerifyAssemblyPlan(ctx context.Context, plan BuildPlan) (AssemblyEvidence, error) {
	manual := plan.PhysicsProfileVersion == ManualAssemblyProfile
	if (!manual && plan.PhysicsProfileVersion != AssemblyProfile) || manual != (plan.Handling != nil) || len(plan.Steps) != len(plan.Placements) || plan.ContentHash != physicalContentHash(plan) {
		return AssemblyEvidence{}, designError("assembly profile, content or step count mismatch")
	}
	for i, p := range plan.Placements {
		step := plan.Steps[i]
		if p.Step != i+1 || step.Number != p.Step || len(step.AddedPlacementIDs) != 1 || step.AddedPlacementIDs[0] != p.ID || (p.Y > 0) != (p.Press != nil) {
			return AssemblyEvidence{}, assemblyError(p, "invalid single-brick instruction")
		}
	}
	if manual {
		sol, err := manualReplay(ctx, plan.Placements, plan.Parts, plan.Handling.Profile, plan.Handling)
		if err != nil {
			return AssemblyEvidence{}, err
		}
		return sol.Evidence, nil
	}
	return VerifyAssembly(ctx, plan.Placements, plan.Parts)
}
