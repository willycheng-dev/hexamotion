import * as T from "three";
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
// Hull offsets by station, stern to stem. Cross sections flare progressively towards the deck.
const stations = [
  [-22, 3.5],
  [-21, 4.25],
  [-18, 4.65],
  [-11, 4.9],
  [0, 4.92],
  [7, 4.81],
  [12, 4.35],
  [17, 3.1],
  [20, 1.82],
  [22, 0.84],
  [23, 0.17],
];
const sections = [
  [-3.35, 0.055],
  [-3.05, 0.55],
  [-2.5, 0.78],
  [-1.65, 0.9],
  [-0.36, 0.96],
  [-0.13, 0.97],
  [0.1, 0.977],
  [1.22, 0.985],
  [2.4, 1],
  [2.55, 1.006],
  [2.67, 1.009],
  [3.05, 1.013],
];
function widthAt(x: number) {
  for (let i = 1; i < stations.length; i++) {
    if (x <= stations[i][0]) {
      const [x0, z0] = stations[i - 1],
        [x1, z1] = stations[i],
        t = T.MathUtils.clamp((x - x0) / (x1 - x0), 0, 1);
      return T.MathUtils.lerp(z0, z1, t);
    }
  }
  return 0.17;
}
const sheer = (x: number) => Math.max(0, x - 7) ** 1.62 * 0.019 + Math.max(-x - 14, 0) * 0.035;
function edge(x: number, y: number, widthRatio: number, side: number) {
  const fore = T.MathUtils.smoothstep(x, 12, 23),
    aft = 1 - T.MathUtils.smoothstep(x, -22, -15);
  const yc = (y + 3.35) / 6.4;
  return v(
    x + 0.98 * (yc - 0.5) * fore * 3.0 + aft * (1 - yc) * 1.1,
    y + sheer(x) * yc,
    widthAt(x) * widthRatio * side,
  );
}
export { stations, sections, widthAt, sheer, edge };

/** A strip between successive painted sections. The refracted-light lookup
 * and the visible hull share the diagonals, flare, bilge and sheer. */
export function hullBelt(j: number, sign: number) {
  const coords: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < stations.length; i++) {
    const x = stations[i][0];
    for (const k of [j - 1, j])
      coords.push(...edge(x, sections[k][0], sections[k][1], sign).toArray());
    if (i) {
      const l = i * 2;
      indices.push(l - 2, l, l - 1, l, l + 1, l - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** A two-dimensional half-breadth field in vessel coordinates, in metres.
 * Rasterize 220 triangles once instead of drawing a second full ocean scene.
 * R,G store 16-bit breadth scaled to 6.4 m, B is antifouling and A coverage.
 * Byte textures with bilinear filtering also work on low-power WebGL 2. */
export function waterlineProfile() {
  const width = 800,
    height = 360;
  const pixels = new Uint8Array(width * height * 4);
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (let j = 1; j < sections.length; j++) {
    const hull = hullBelt(j, 1);
    const index = hull.index!,
      p = hull.attributes.position;
    for (let k = 0; k < index.count; k += 3) {
      a.fromBufferAttribute(p, index.getX(k));
      b.fromBufferAttribute(p, index.getX(k + 1));
      c.fromBufferAttribute(p, index.getX(k + 2));
      const left = Math.floor((Math.min(a.x, b.x, c.x) + 24) * 16);
      const right = Math.floor((Math.max(a.x, b.x, c.x) + 24) * 16);
      const bottom = Math.floor((Math.min(a.y, b.y, c.y) + 4) * 40);
      const top = Math.floor((Math.max(a.y, b.y, c.y) + 4) * 40);
      const ux = b.x - a.x,
        uy = b.y - a.y,
        vx = c.x - a.x,
        vy = c.y - a.y;
      const cross = ux * vy - uy * vx;
      if (Math.abs(cross) < 1e-10) continue;
      for (let y = bottom; y <= top; y++)
        for (let x = left; x <= right; x++) {
          const dx = (x + 0.5) / 16 - 24 - a.x,
            dy = y / 40 - 4 - a.y;
          const u = (dx * vy - dy * vx) / cross,
            v = (dy * ux - dx * uy) / cross;
          if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
          const z = a.z * (1 - u - v) + b.z * u + c.z * v;
          const beam = Math.round((z * 65535) / 6.4);
          const i = 4 * (width * y + x);
          pixels[i] = beam >> 8;
          pixels[i + 1] = beam & 255;
          pixels[i + 2] = j <= 4 ? 255 : 0;
          pixels[i + 3] = 255;
        }
    }
    hull.dispose();
  }
  const texture = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.UnsignedByteType);
  texture.name = "Vessel half-breadth / 62.5 × 25 mm";
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
