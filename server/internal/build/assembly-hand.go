package build

import "math"

const studMM = 8.0
const brickMM = 9.6

// Distances from the centre line of a swept, upright finger to the
// conservative brick envelope. A straight opening/slide is axis aligned.
type sweepMM struct{ x0, z0, x1, z1 float64 }

func (s sweepMM) clear(b sweepMM, r float64) bool {
	dx := max(0, b.x0-s.x1, s.x0-b.x1)
	dz := max(0, b.z0-s.z1, s.z0-b.z1)
	return dx*dx+dz*dz >= r*r
}
func handBox(p Placement, catalog PartCatalog) sweepMM {
	size := orientedSizeWith(p, catalog)
	return sweepMM{float64(p.X) * studMM, float64(p.Z) * studMM, float64(p.X+size.x) * studMM, float64(p.Z+size.z) * studMM}
}

// The sections are swept all the way from above. The minimum height
// therefore decides vertical clearance for approach and withdrawal alike.
// The pads open 1 mm laterally before lifting. At handoff the two pinch
// fingers and the pressing finger must also fit at the same time.
func (g *assemblyGraph) findGrip(i int, cat PartCatalog, h HandlingProfile, press *AssemblyPress, hold bool) HandlingStep {
	p := g.parts[i]
	box := handBox(p, cat)
	r := h.FingerMM / 2
	y := float64(p.Y) * 3.2
	raised := 0.0
	if p.Y > 0 {
		raised = h.StrokeMM
	}
	type obstacle struct {
		area sweepMM
		top  float64
	}
	var others []obstacle
	for _, q := range g.parts[:i] {
		top := float64(q.Y)*3.2 + brickMM + h.StrokeMM
		if top+h.ClearanceMM > y+raised+3 {
			others = append(others, obstacle{handBox(q, cat), top})
		}
	}
	free := func(sweep sweepMM, low float64) bool {
		for _, o := range others {
			if o.top+h.ClearanceMM > low+1e-9 && !sweep.clear(o.area, r+h.ClearanceMM) {
				return false
			}
		}
		return true
	}
	var tip sweepMM
	if press != nil {
		x, z := press.X*studMM, press.Z*studMM
		tip = sweepMM{x, z, x, z}
		// The centre contacts one stud. The shoulder is above coplanar
		// studs and its full width must clear higher neighbouring courses.
		if !free(tip, y+brickMM+h.StrokeMM+h.ClearanceMM) {
			return HandlingStep{}
		}
	}
	try := func(b sweepMM, grip string) HandlingStep {
		axes := [2]string{"x", "z"}
		// Prefer opposing outer studs to pinching the same stud. For a
		// side grip the shorter span is usually easier to hold.
		if (grip == "stud" && b.x1-b.x0 < b.z1-b.z0) || (grip == "side" && b.x1-b.x0 > b.z1-b.z0) {
			axes[0], axes[1] = axes[1], axes[0]
		}
		for _, axis := range axes {
			lo, hi, first, last := b.x0, b.x1, b.z0, b.z1
			if axis == "z" {
				lo, hi, first, last = first, last, lo, hi
			}
			low := y + raised + 3
			if grip == "stud" {
				// Grip the outer studs while the moving brick is still one stud
				// height above its seat. Require at least 1 mm of exposed height.
				lo += 1.6
				hi -= 1.6
				low = y + raised + brickMM + h.ClearanceMM
				if h.StrokeMM-h.ClearanceMM < 1 {
					continue
				}
			}
			if hi-lo > h.MaxSpanMM {
				continue
			}
			// Try the middle rows before the ends.
			rows := int((last - first) / studMM)
			for n := 0; n < rows; n++ {
				k := rows/2 + n/2
				if n%2 == 1 {
					k = rows/2 - (n+1)/2
				}
				offset := first + (float64(k)+.5)*studMM
				a, c := sweepMM{lo - r - 1, offset, lo - r, offset}, sweepMM{hi + r, offset, hi + r + 1, offset}
				if axis == "z" {
					a = sweepMM{a.z0, a.x0, a.z1, a.x1}
					c = sweepMM{c.z0, c.x0, c.z1, c.x1}
				}
				if hold && (!a.clear(tip, 2*r+h.ClearanceMM) || !c.clear(tip, 2*r+h.ClearanceMM)) {
					continue
				}
				if free(a, low) && free(c, low) {
					return HandlingStep{PlacementID: p.ID, Grip: grip, Axis: axis, Offset: offset / studMM, Hold: hold}
				}
			}
		}
		return HandlingStep{}
	}
	if step := try(box, "side"); step.Grip != "" {
		return step
	}
	if p.Y > 0 {
		return try(box, "stud")
	}
	// Ground pieces have no engaged studs. When a direct pinch is blocked,
	// lower onto free tabletop and guide along a clear strip to the target.
	// No dropping, lifting through other bricks or moving seated pieces.
	for _, dir := range [][2]int{{1, 0}, {0, 1}, {-1, 0}, {0, -1}} {
		for d := 1; d <= 128; d++ {
			dx, dz := float64(d*dir[0])*studMM, float64(d*dir[1])*studMM
			stage := sweepMM{box.x0 + dx, box.z0 + dz, box.x1 + dx, box.z1 + dz}
			strip := sweepMM{min(stage.x0, box.x0), min(stage.z0, box.z0), max(stage.x1, box.x1), max(stage.z1, box.z1)}
			blocked := false
			for _, o := range others {
				if strip.x0 < o.area.x1 && strip.x1 > o.area.x0 && strip.z0 < o.area.z1 && strip.z1 > o.area.z0 {
					blocked = true
					break
				}
			}
			if blocked {
				break
			}
			x, z := box.x0+4, box.z0+4
			if !free(sweepMM{math.Min(x, x+dx), math.Min(z, z+dz), math.Max(x, x+dx), math.Max(z, z+dz)}, brickMM+h.StrokeMM+h.ClearanceMM) {
				continue
			}
			if step := try(stage, "side"); step.Grip != "" {
				step.SlideX = -d * dir[0]
				step.SlideZ = -d * dir[1]
				return step
			}
		}
	}
	return HandlingStep{}
}
