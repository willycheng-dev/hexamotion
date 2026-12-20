import { anchors, type Geometry } from "./kinematics";

export type Band = { lo: number; hi: number };
/** Neutral orientation, base frame. Intersect the six stroke and joint cones at
 * each (x,y); dz must be positive. This is a kinematic bound, not a collision
 * or force guarantee. A moving ship carries this reference volume with it. */
export function levelEnvelope(g: Geometry) {
  const { top, base } = anchors(g);
  const offsets = top.map((v, i) => v.sub(base[i]));
  const floor = base[0].z;
  const min2 = g.minLength ** 2,
    max2 = g.maxLength ** 2;
  const maxSlope = Math.tan(Math.min(g.jointLimit, Math.PI / 2));
  function span(x: number, y: number): Band | null {
    let short = Infinity,
      long = 0;
    for (const offset of offsets) {
      const d = (offset.x + x) ** 2 + (offset.y + y) ** 2;
      if (d > max2) return null;
      short = Math.min(short, d);
      long = Math.max(long, d);
    }
    const lo = Math.max(
      0.18001,
      floor + Math.sqrt(Math.max(0, min2 - short)),
      floor + Math.sqrt(long) / maxSlope + 0.00001,
    );
    const hi = floor + Math.sqrt(max2 - long);
    return lo <= hi ? { lo, hi } : null;
  }
  const center = span(0, 0);
  function rim(angle: number) {
    const u = Math.cos(angle),
      v = Math.sin(angle);
    let lo = 0,
      hi = g.maxLength;
    for (let i = 0; i < 21; i++) {
      const r = (lo + hi) / 2;
      if (span(u * r, v * r)) lo = r;
      else hi = r;
    }
    return { x: lo * u, y: lo * v, r: lo };
  }
  return { span, rim, center };
}
