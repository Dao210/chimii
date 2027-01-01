package build

import "math"

// Vertical loads are stored as force and its first moments in N and N-studs.
// An interface contributes the SAME reaction to both bodies with opposite signs.
type verticalLoad struct{ f, x, z float64 }

func (l *verticalLoad) add(f float64, p supportPoint) {
	l.f += f
	l.x += f * p.x
	l.z += f * p.z
}

type bearing struct {
	supportPoint
	below int // -1 denotes the unanchored table
}

type brickSupport struct {
	weight       verticalLoad
	sites        []bearing
	mean, center supportPoint
	xx, xz, zz   float64
	hull         []supportPoint
}

func (s *brickSupport) prepare() {
	points := make([]supportPoint, len(s.sites))
	n := float64(len(points))
	for i, q := range s.sites {
		points[i] = q.supportPoint
		s.mean.x += q.x / n
		s.mean.z += q.z / n
	}
	for _, q := range points {
		x, z := q.x-s.mean.x, q.z-s.mean.z
		s.xx += x * x
		s.xz += x * z
		s.zz += z * z
	}
	s.hull = convexSupportHull(points)
}

// First try the least-squares affine pressure field. A witness is sufficient:
// if a lower joint cannot carry these reactions we must not claim the entire
// physical problem is infeasible. The planner must find another witness or stop.
func (s *brickSupport) distribute(l verticalLoad, forces []float64) bool {
	if s.sites[0].below < 0 {
		if l.f <= 0 {
			return false
		}
		p := s.sites[0]
		q := s.sites[3]
		u, v := (l.x/l.f-p.x)/(q.x-p.x), (l.z/l.f-p.z)/(q.z-p.z)
		if u < 0 || u > 1 || v < 0 || v > 1 {
			return false
		}
		forces[0], forces[1], forces[2], forces[3] = l.f*(1-u)*(1-v), l.f*(1-u)*v, l.f*u*(1-v), l.f*u*v
		return true
	}
	dx, dz := l.x-l.f*s.mean.x, l.z-l.f*s.mean.z
	det := s.xx*s.zz - s.xz*s.xz
	ax, az := (dx*s.zz-dz*s.xz)/det, (dz*s.xx-dx*s.xz)/det
	for i, q := range s.sites {
		f := l.f/float64(len(s.sites)) + ax*(q.x-s.mean.x) + az*(q.z-s.mean.z)
		if f < 0 {
			return s.boundedReactions(l, forces)
		}
		forces[i] = f
	}
	return true
}

// A common tensile offset turns the signed problem into a compression-only
// one. The resultant must lie in the convex hull. Find the smallest offset
// satisfying every edge inequality, then distribute on a containing triangle.
func (s *brickSupport) boundedReactions(l verticalLoad, forces []float64) bool {
	n := float64(len(forces))
	pull := math.Max(0, -l.f/n)
	for i, a := range s.hull {
		b := s.hull[(i+1)%len(s.hull)]
		deficit := (b.z-a.z)*(l.x-a.x*l.f) - (b.x-a.x)*(l.z-a.z*l.f)
		pull = math.Max(pull, deficit/(n*supportCross(a, b, s.mean)))
	}
	if pull > assemblyPullLimit {
		return false
	}
	for i := range forces {
		forces[i] = -pull
	}
	total := l.f + n*pull
	if total <= 1e-12 {
		return true
	} // residual is checked by the caller
	p := supportPoint{(l.x + n*pull*s.mean.x) / total, (l.z + n*pull*s.mean.z) / total}
	a := s.hull[0]
	for i := 2; i < len(s.hull); i++ {
		b, c := s.hull[i-1], s.hull[i]
		area := supportCross(a, b, c)
		u, v, w := supportCross(b, c, p)/area, supportCross(c, a, p)/area, supportCross(a, b, p)/area
		if min(u, v, w) < -1e-9 {
			continue
		}
		for j, q := range s.sites {
			switch q.supportPoint {
			case a:
				forces[j] += total * max(0, u)
			case b:
				forces[j] += total * max(0, v)
			case c:
				forces[j] += total * max(0, w)
			}
		}
		return true
	}
	return false
}

type loadWitness struct{ residual, ratio float64 }

// Only verified equilibria may be returned. Recompute ALL transmitted forces
// on the active prefix, including the full load path through earlier bricks.
func (g *assemblyGraph) balance(active []bool, pressed int, point supportPoint) (loadWitness, int) {
	var proof loadWitness
	clear(g.loads)
	if pressed >= 0 {
		g.loads[pressed].add(assemblyPress, point)
	}
	for _, i := range g.descending {
		if !active[i] {
			continue
		}
		s := &g.nodes[i].support
		l := g.loads[i]
		l.f += s.weight.f
		l.x += s.weight.x
		l.z += s.weight.z
		var scratch [48]float64 // at most twelve studs in the reference mass table
		if len(s.sites) > len(scratch) {
			return proof, i
		}
		forces := scratch[:len(s.sites)]
		if !s.distribute(l, forces) {
			return proof, i
		}
		var actual verticalLoad
		for j, c := range s.sites {
			f := forces[j]
			if c.below < 0 {
				if f < 0 {
					return proof, i
				}
			} else {
				if !active[c.below] || f < -assemblyPullLimit {
					return proof, i
				}
				proof.ratio = max(proof.ratio, -4*f/assemblyClutch)
				g.loads[c.below].add(f, c.supportPoint)
			}
			actual.add(f, c.supportPoint)
		}
		proof.residual = max(proof.residual, math.Abs(actual.f-l.f), math.Abs(actual.x-l.x), math.Abs(actual.z-l.z))
		if !(proof.residual <= assemblyTolerance) {
			return proof, i
		}
	}
	return proof, -1
}
