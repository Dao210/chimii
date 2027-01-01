package build

// Prefer spans supported at both ends. Leave a bearing row for the next
// brick if it must cross an opening. This heuristic never waives validation.
func (s *shapeSearch) overhangPenalty(cell DesignVector, sx, sz int) int {
	penalty := 0
	for _, axis := range []DesignVector{{X: 1}, {Z: 1}} {
		length, width := sx, sz
		if axis.Z != 0 {
			length, width = width, length
		}
		for row := 0; row < width; row++ {
			start := DesignVector{cell.X + row*axis.Z, cell.Y, cell.Z + row*axis.X}
			first, last := length, -1
			for i := 0; i < length; i++ {
				if _, ok := s.occupied[DesignVector{start.X + i*axis.X, start.Y - 1, start.Z + i*axis.Z}]; ok {
					first, last = min(first, i), i
				}
			}
			if last < 0 {
				continue
			}
			penalty = max(penalty, 210*max(first, length-1-last))
			if last == length-1 {
				next := DesignVector{start.X + length*axis.X, start.Y, start.Z + length*axis.Z}
				if s.target[next] == s.target[cell] {
					next.Y--
					if _, ok := s.occupied[next]; !ok {
						penalty = max(penalty, 470)
					}
				}
			}
		}
	}
	return penalty
}
