package build

import "math"

// Each contact is one sparse column of the equilibrium matrix, with moments
// relative to each brick's centre. The table has no reaction of its own.
type contactColumn struct {
	a, b           int
	ax, az, bx, bz float64
	lower          float64
}

func (c contactColumn) product(v []float64) float64 {
	f := v[c.a] + v[c.a+1]*c.ax + v[c.a+2]*c.az
	if c.b >= 0 {
		f -= v[c.b] + v[c.b+1]*c.bx + v[c.b+2]*c.bz
	}
	return f
}
func (c contactColumn) add(v []float64, f float64) {
	v[c.a] += f
	v[c.a+1] += f * c.ax
	v[c.a+2] += f * c.az
	if c.b >= 0 {
		v[c.b] -= f
		v[c.b+1] -= f * c.bx
		v[c.b+2] -= f * c.bz
	}
}

// A single downward pass may miss a valid redistribution through neighbouring
// beams. Solve the coupled equality system on the free contacts and clamp
// violating contacts to their lower bounds. This bounded search is incomplete.
// Only a directly checked primal witness is evidence of feasibility.
func (g *assemblyGraph) coupled(active []bool, pressed int, point supportPoint) (loadWitness, bool) {
	n := 3 * len(active)
	rhs := make([]float64, n)
	cols := make([]contactColumn, 0, 16*len(active))
	for i, ok := range active {
		if !ok {
			continue
		}
		s := &g.nodes[i].support
		rhs[3*i] = s.weight.f
		if i == pressed {
			rhs[3*i] += assemblyPress
			rhs[3*i+1] = assemblyPress * (point.x - s.center.x)
			rhs[3*i+2] = assemblyPress * (point.z - s.center.z)
		}
		for _, q := range s.sites {
			c := contactColumn{a: 3 * i, b: -1, ax: q.x - s.center.x, az: q.z - s.center.z}
			if q.below >= 0 {
				if !active[q.below] {
					return loadWitness{}, false
				}
				b := g.nodes[q.below].support.center
				c.b, c.bx, c.bz, c.lower = 3*q.below, q.x-b.x, q.z-b.z, -assemblyPullLimit
			}
			cols = append(cols, c)
		}
	}
	y, r, p, ap := make([]float64, n), make([]float64, n), make([]float64, n), make([]float64, n)
	free := cols
	clamped := make([]contactColumn, 0)
	for pass := 0; pass < 12; pass++ {
		copy(r, rhs)
		for _, c := range clamped {
			c.add(r, -c.lower)
		}
		clear(y)
		copy(p, r)
		// Conjugate gradients on A A^T y = rhs, f = A^T y.
		sq := dotAssembly(r, r)
		for iter := 0; sq > 1e-17 && iter < min(n*2, 1200); iter++ {
			if iter%16 == 0 && g.ctx.Err() != nil {
				return loadWitness{}, false
			}
			clear(ap)
			for _, c := range free {
				c.add(ap, c.product(p))
			}
			alpha := sq / dotAssembly(p, ap)
			if !(alpha > 0 && alpha < 1e10) {
				return loadWitness{}, false
			}
			for j := range y {
				y[j] += alpha * p[j]
				r[j] -= alpha * ap[j]
			}
			next := dotAssembly(r, r)
			for j := range p {
				p[j] = r[j] + next/sq*p[j]
			}
			sq = next
		}
		if !(sq <= 1e-17) {
			return loadWitness{}, false
		}
		keep := free[:0]
		for _, c := range free {
			if c.product(y) < c.lower-1e-9 {
				clamped = append(clamped, c)
			} else {
				keep = append(keep, c)
			}
		}
		if len(keep) != len(free) {
			free = keep
			continue
		}
		var proof loadWitness
		clear(r)
		for _, c := range clamped {
			c.add(r, c.lower)
			proof.ratio = max(proof.ratio, -4*c.lower/assemblyClutch)
		}
		for _, c := range free {
			f := max(c.lower, c.product(y))
			c.add(r, f)
			proof.ratio = max(proof.ratio, -4*f/assemblyClutch)
		}
		for j := range r {
			proof.residual = max(proof.residual, math.Abs(r[j]-rhs[j]))
		}
		return proof, proof.residual <= assemblyTolerance && proof.ratio <= 1
	}
	return loadWitness{}, false
}

func dotAssembly(a, b []float64) float64 {
	var sum float64
	for i := range a {
		sum += a[i] * b[i]
	}
	return sum
}
