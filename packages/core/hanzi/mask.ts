import type { Part, Glyph } from "./schemas";
export function bits(part: Part) {
  const buf = part.mask ? atob(part.mask.b64) : "";
  return Uint8Array.from(buf, (c) => c.charCodeAt(0));
}
export function maskedPart(source: Part, mask: Uint8Array): Part {
  let left = 160,
    top = 160,
    right = 0,
    bottom = 0,
    area = 0;
  for (let i = 0; i < 25600; i++) {
    if (!(mask[i >> 3]! & (128 >> i % 8))) continue;
    const x = i % 160,
      y = Math.floor(i / 160);
    left = Math.min(left, x);
    right = Math.max(right, x + 1);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + 1);
    area++;
  }
  return {
    ...source,
    area,
    bbox: area
      ? [left / 160, top / 160, right / 160, bottom / 160]
      : source.bbox,
    mask: area
      ? { w: 160, h: 160, b64: btoa(String.fromCharCode(...mask)) }
      : null,
  };
}
export function validGlyph(g: Glyph, reference?: Uint8Array) {
  if (g.whole) return g.instances.length === 1;
  if (g.instances.length < 2) return false;
  const occupied = new Uint8Array(3200);
  for (const p of g.instances) {
    if (!p.label.trim() || !p.mask) return false;
    const m = bits(p);
    if (m.length !== 3200 || !m.some(Boolean)) return false;
    for (let j = 0; j < m.length; j++) {
      if (occupied[j]! & m[j]!) return false;
      occupied[j] = occupied[j]! | m[j]!;
    }
  }
  return !reference || reference.every((v, j) => occupied[j] === v);
}
export function maskUnion(g: Glyph) {
  const result = new Uint8Array(3200);
  for (const part of g.instances)
    bits(part).forEach((v, i) => {
      result[i] = result[i]! | v;
    });
  return result;
}
