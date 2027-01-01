package build

import (
	"context"
	"fmt"
	"math"
	"slices"
)

// ManualAssemblyProfile binds the hand motions and the load case to the plan.
// The older profile only checks the seated press and release.
const ManualAssemblyProfile = "upright-stud-assembly-v2"

// HandlingProfile describes a reference trial, not a measured kit or a
// recommendation for how hard a person should press. PeakN is a total load.
type HandlingProfile struct {
	PeakN       float64 `json:"peak_n"`
	PressLimitN float64 `json:"press_limit_n"`
	FingerMM    float64 `json:"finger_mm"`
	MaxSpanMM   float64 `json:"max_span_mm"`
	StrokeMM    float64 `json:"stroke_mm"`
	ClearanceMM float64 `json:"clearance_mm"`
}

func ReferenceHandling() HandlingProfile {
	return HandlingProfile{PeakN: 35, PressLimitN: 35, FingerMM: 14, MaxSpanMM: 65, StrokeMM: 1.8, ClearanceMM: 0.5}
}

func (p HandlingProfile) validate() error {
	// Only nominal stud dimensions are supported by the contact geometry.
	if !(p.PeakN >= assemblyPress && p.PeakN <= p.PressLimitN && p.PressLimitN <= 100 &&
		p.FingerMM >= 8 && p.FingerMM <= 30 && p.MaxSpanMM >= 8 && p.MaxSpanMM <= 120 &&
		p.StrokeMM == 1.8 && p.ClearanceMM >= 0.1 && p.ClearanceMM <= 2) {
		return designError("unsupported finger dimensions, stroke or insertion force outside hand capacity")
	}
	return nil
}

// Offset is the world coordinate along the edge perpendicular to the grip.
// Slide is a signed grid translation from the table staging position.
type HandlingStep struct {
	PlacementID string  `json:"placement_id"`
	Grip        string  `json:"grip"`
	Axis        string  `json:"axis"`
	Offset      float64 `json:"offset"`
	SlideX      int     `json:"slide_x,omitempty"`
	SlideZ      int     `json:"slide_z,omitempty"`
	Hold        bool    `json:"hold_until_press,omitempty"`
}
type HandlingPlan struct {
	Profile HandlingProfile `json:"profile"`
	Steps   []HandlingStep  `json:"steps"`
}

// compressionPath includes only contacts whose location can send an
// additional vertical force to the table through compression alone.
type compressionPath struct {
	hull  []supportPoint
	lower map[supportPoint]int
}

func (g *assemblyGraph) compressionPaths() []compressionPath {
	paths := make([]compressionPath, len(g.nodes))
	for _, i := range slices.Backward(g.descending) {
		dest := make(map[supportPoint]int)
		pts := []supportPoint{}
		for _, q := range g.nodes[i].support.sites {
			if q.below < 0 || insideSupport(paths[q.below].hull, q.supportPoint) {
				pts = append(pts, q.supportPoint)
				dest[q.supportPoint] = q.below
			}
		}
		paths[i] = compressionPath{convexSupportHull(pts), dest}
	}
	return paths
}

func insideSupport(h []supportPoint, p supportPoint) bool {
	switch len(h) {
	case 0:
		return false
	case 1:
		return p == h[0]
	case 2:
		return math.Abs(supportCross(h[0], h[1], p)) < 1e-10 && (p.x-h[0].x)*(p.x-h[1].x)+(p.z-h[0].z)*(p.z-h[1].z) <= 1e-10
	}
	for j, a := range h {
		if supportCross(a, h[(j+1)%len(h)], p) < -1e-10 {
			return false
		}
	}
	return true
}

type supportShare struct{ fraction, x, z float64 }

// Write a nonnegative combination of at most three vertices of a convex
// contact polygon, including degenerate one-point and line supports.
func compressionWeights(h []supportPoint, p supportPoint, out *[3]supportShare) bool {
	if !insideSupport(h, p) {
		return false
	}
	a := h[0]
	out[0] = supportShare{1, a.x, a.z}
	if len(h) == 1 {
		return true
	}
	if len(h) == 2 {
		b := h[1]
		dx, dz := b.x-a.x, b.z-a.z
		t := min(1, max(0, ((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)))
		out[0].fraction = 1 - t
		out[1] = supportShare{t, b.x, b.z}
		return true
	}
	for j := 2; j < len(h); j++ {
		b, c := h[j-1], h[j]
		area := supportCross(a, b, c)
		u, v, w := supportCross(b, c, p)/area, supportCross(c, a, p)/area, supportCross(a, b, p)/area
		if min(u, v, w) < -1e-10 {
			continue
		}
		out[0].fraction = max(0, u)
		out[1] = supportShare{max(0, v), b.x, b.z}
		out[2] = supportShare{max(0, w), c.x, c.z}
		return true
	}
	return false
}

// Superpose this incremental witness on the already checked gravity state
// immediately BEFORE adding i. New, sliding contacts cannot pull. The two
// endpoint witnesses interpolate for any vertical force in [1, peak] over
// the stroke. Horizontal contact coordinates are invariant under vertical
// motion. The previous gravity reactions and their tensile limits persist.
func (g *assemblyGraph) insertLoad(paths []compressionPath, active []bool, i int, point supportPoint, force float64) (float64, bool) {
	clear(g.loads)
	g.loads[i] = g.nodes[i].support.weight
	g.loads[i].add(force, point)
	residual := 0.0
	for _, k := range g.descending {
		load := g.loads[k]
		if load.f == 0 {
			continue
		}
		if !active[k] || load.f < 0 {
			return 0, false
		}
		var split [3]supportShare
		if !compressionWeights(paths[k].hull, supportPoint{load.x / load.f, load.z / load.f}, &split) {
			return 0, false
		}
		var actual verticalLoad
		for _, q := range split {
			if q.fraction == 0 {
				continue
			}
			at := supportPoint{q.x, q.z}
			f := load.f * q.fraction
			lower, ok := paths[k].lower[at]
			if !ok || f < 0 {
				return 0, false
			}
			if lower >= 0 {
				g.loads[lower].add(f, at)
			}
			actual.add(f, at)
		}
		residual = max(residual, math.Abs(actual.f-load.f), math.Abs(actual.x-load.x), math.Abs(actual.z-load.z))
	}
	return residual, residual <= assemblyTolerance
}

// manualReplay either generates a complete motion sequence or checks the
// supplied one. Nothing from cached connections or validation is trusted.
func manualReplay(ctx context.Context, parts []Placement, cat PartCatalog, profile HandlingProfile, required *HandlingPlan) (AssemblySolution, error) {
	if err := profile.validate(); err != nil {
		return AssemblySolution{}, err
	}
	if required != nil && (len(required.Steps) != len(parts) || required.Profile != profile) {
		return AssemblySolution{}, designError("incomplete handling plan")
	}
	g, err := makeAssemblyGraph(ctx, parts, cat)
	if err != nil {
		return AssemblySolution{}, err
	}
	paths := g.compressionPaths()
	active := make([]bool, len(parts))
	out := slices.Clone(parts)
	ev := AssemblyEvidence{Profile: ManualAssemblyProfile, PressN: assemblyPress, ClutchPerStudN: assemblyClutch}
	guide := &HandlingPlan{Profile: profile, Steps: make([]HandlingStep, len(parts))}
	var prior loadWitness
	for i, p := range parts {
		if err := ctx.Err(); err != nil {
			return AssemblySolution{}, err
		}
		fail := func(reason string, j int) (AssemblySolution, error) {
			return AssemblySolution{}, recoverableAssemblyError(p, i, j, reason, fmt.Sprintf("unverified manual assembly at step %d (%s)", i+1, reason))
		}
		if j := g.blocker(i, active); j >= 0 {
			return fail("blocked", j)
		}
		for _, j := range g.nodes[i].below {
			if !active[j] {
				return fail("order", j)
			}
		}
		active[i] = true
		var motion HandlingStep
		var press *AssemblyPress
		if p.Y == 0 {
			motion = g.findGrip(i, cat, profile, nil, false)
		} else {
			// A release of the pinch before pressing is allowed only if the
			// gravity witness uses no tensile reaction on the new joint.
			// No earlier brick can rest on this one during vertical insertion.
			s := &g.nodes[i].support
			rest := make([]float64, len(s.sites))
			canRest := s.distribute(s.weight, rest) && slices.Min(rest) >= 0
			feasible := false
			for _, point := range preferredPoints(g.nodes[i].presses, p.Press) {
				if required != nil && (p.Press == nil || p.Press.X != point.x || p.Press.Z != point.z) {
					continue
				}
				preload, ok := g.insertLoad(paths, active, i, point, assemblyPress)
				if !ok {
					continue
				}
				peak, ok := g.insertLoad(paths, active, i, point, profile.PeakN)
				if !ok || prior.residual+max(peak, preload) > assemblyTolerance {
					continue
				}
				feasible = true
				pt := &AssemblyPress{X: point.x, Z: point.z}
				motion = g.findGrip(i, cat, profile, pt, !canRest)
				if motion.Grip == "" {
					continue
				}
				press = pt
				ev.MaximumResidual = max(ev.MaximumResidual, prior.residual+max(peak, preload))
				ev.Pressed++
				break
			}
			if !feasible {
				return fail("insertion", -1)
			}
		}
		if motion.Grip == "" {
			return fail("access", -1)
		}
		if required != nil && (motion != required.Steps[i] || p.Step != i+1 || (p.Y == 0 && p.Press != nil)) {
			return fail("access", -1)
		}
		released, bad := g.balance(active, -1, supportPoint{})
		if bad >= 0 {
			return fail("release", bad)
		}
		prior = released
		ev.MaximumPullRatio = max(ev.MaximumPullRatio, released.ratio)
		ev.MaximumResidual = max(ev.MaximumResidual, released.residual)
		ev.Checked++
		out[i].Step = i + 1
		out[i].Press = press
		guide.Steps[i] = motion
	}
	if err := ctx.Err(); err != nil {
		return AssemblySolution{}, err
	}
	return AssemblySolution{Placements: out, Evidence: ev, Handling: guide}, nil
}

func preferredPoints(points []supportPoint, saved *AssemblyPress) []supportPoint {
	if saved != nil {
		for k, p := range points {
			if p.x == saved.X && p.z == saved.Z && k > 0 {
				out := slices.Clone(points)
				copy(out[1:k+1], points[:k])
				out[0] = p
				return out
			}
		}
	}
	return points
}
