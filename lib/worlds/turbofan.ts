import * as T from "three";

/** Swept fan vanes in local engine coordinates. X is forward. Pitch,
 * stagger and section camber vary from the hub to the shroud. */
export function fanVanes(count: number) {
  const xyz: number[] = [],
    uv: number[] = [],
    tri: number[] = [];
  const n = 11,
    k = 6;
  for (let j = 0; j < count; j++) {
    const start = xyz.length / 3;
    const azimuth = (j * 2 * Math.PI) / count;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const r = 0.274 + 0.694 * u;
      const sweep = azimuth + 0.211 * u - 0.123 * u * u + 0.072 * u ** 6;
      const edge = 1.517 + 0.061 * u - 0.085 * u * u;
      for (let l = 0; l <= k; l++) {
        const v = l / k;
        const angle = sweep + v * (0.171 + 0.026 * u) + 0.018 * Math.sin(Math.PI * v);
        const x = edge - (0.128 + 0.021 * u) * v + 0.025 * Math.sin(v * Math.PI);
        xyz.push(x, r * Math.cos(angle), r * Math.sin(angle));
        uv.push(v, u);
        if (i && l) {
          const d = start + i * (k + 1) + l,
            a = d - k - 2;
          tri.push(a, d - 1, a + 1, a + 1, d - 1, d);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(tri);
  g.computeVertexNormals();
  return g;
}

export const cone: [number, number][] = [
  [1.35, 0.301],
  [1.53, 0.286],
  [1.74, 0.195],
  [1.846, 0.096],
  [1.884, 0.047],
  [1.894, 0.0005],
];

/** Painted alignment mark laid on the lathed spinner and rigidly
 * attached to the same rotor as the blades. */
export function spiral() {
  const position: number[] = [],
    tri: number[] = [];
  for (let i = 0; i <= 96; i++) {
    const q = i / 96;
    const r = 0.028 + 0.231 * q;
    const j = cone.findIndex((p) => p[1] < r);
    const [a, b] = cone[j - 1],
      [c, d] = cone[j];
    const x = a + ((r - b) / (d - b)) * (c - a) + 0.0027;
    for (const side of [-1, 1]) {
      const theta = q * 7.02 + ((0.011 * side) / r) * (1 - 0.41 * q);
      position.push(x, r * Math.cos(theta), r * Math.sin(theta));
    }
    const p = i * 2;
    if (i) tri.push(p - 2, p - 1, p, p, p - 1, p + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setIndex(tri);
  g.computeVertexNormals();
  return g;
}

export function hatch(a: number, offset: number, origin: T.Vector3) {
  const part = new T.BoxGeometry(0.206, 0.026, 0.072);
  part.rotateX(a);
  return part.translate(
    origin.x + offset,
    origin.y + 1.239 * Math.cos(a),
    origin.z + 1.239 * Math.sin(a),
  );
}
