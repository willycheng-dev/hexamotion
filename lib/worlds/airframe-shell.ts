import * as T from "three";

const section = [
  [-19.6, 1.12, 0.06],
  [-18.7, 1.07, 0.37],
  [-17, 0.86, 0.83],
  [-14.1, 0.44, 1.51],
  [-11.3, 0.14, 1.89],
  [-8.4, 0.02, 2.01],
  [-3.5, 0, 2.04],
  [6.5, 0, 2.04],
  [11.7, 0, 2.03],
  [13.3, -0.02, 1.99],
  [14.8, -0.11, 1.82],
  [16.2, -0.24, 1.48],
  [17.7, -0.43, 0.98],
  [18.72, -0.54, 0.47],
  [19.12, -0.57, 0.035],
];
const shellCurve = new T.CatmullRomCurve3(section.map(([x, y, r]) => new T.Vector3(x, y, r)));
const stations = shellCurve.getPoints(136);
const aft = section[0][0],
  fore = section[section.length - 1][0];
export const xUV = (x: number) => (x - aft) / (fore - aft);

export function shellPoint(x: number, angle: number, clearance = 0) {
  let i = 1;
  while (i < stations.length - 1 && stations[i].x < x) i++;
  const a = stations[i - 1],
    b = stations[i];
  const u = T.MathUtils.clamp((x - a.x) / (b.x - a.x), 0, 1);
  const radius = T.MathUtils.lerp(a.z, b.z, u) + clearance;
  return new T.Vector3(
    x,
    T.MathUtils.lerp(a.y, b.y, u) - Math.cos(angle) * radius * 1.045,
    Math.sin(angle) * radius,
  );
}

const tau = Math.PI * 2;
const pitch = 0.68;
const span = 32;
const first = -10.6;
const n = 6;
const bayMin = first - 0.5 * pitch;
const bayMax = bayMin + span * pitch;
const radius = 0.182;
const portAngle = (0.184 + 14.5 / 768) * tau;
const door = [-1.2, 1.3];
export const paneCount = 8;

type Aperture = { x: number; a: number; bay: number; side: number };

/** Continuous skin, machined window seats, elastomer and a separate
 * curved pane. Only the boundary positions are shared across finishes,
 * so a polished edge never interpolates a rubber normal or cabin UV. */
export function airframeShell() {
  const at = shellPoint,
    toUV = xUV;
  function surface() {
    const xyz: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    const add = (p: T.Vector3, u: number, v: number) => {
      xyz.push(p.x, p.y, p.z);
      uv.push(u, v);
      return xyz.length / 3 - 1;
    };
    const face = (a: number, b: number, c: number) => indices.push(a, b, c);
    const quad = (a: number, b: number, c: number, d: number) => indices.push(a, b, c, c, d, a);
    function connect(a: number[], b: number[]) {
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length;
        quad(a[i], a[j], b[j], b[i]);
      }
    }
    function bake() {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    }
    return { add, face, quad, connect, bake };
  }
  const shell = surface(),
    rims = surface(),
    seals = surface(),
    panes = surface();
  const windows: Aperture[] = [];
  const row = [Math.PI - portAngle, Math.PI + portAngle];
  const angles = Array.from({ length: 97 }, (_, i) => (i * tau) / 96).filter((theta) =>
    row.every((a) => Math.abs(theta - a) > radius + 0.006),
  );
  for (const a of row) for (let i = 0; i <= n; i++) angles.push(a + radius * ((2 * i) / n - 1));
  angles.sort((a, b) => a - b);
  const x0 = stations.filter((a) => a.x < bayMin - 0.016).map((p) => p.x);
  const xs = [
    ...x0,
    ...Array.from({ length: n * span + 1 }, (_, i) => bayMin + (pitch * i) / n),
    ...stations.filter((a) => a.x > bayMax + 0.016).map((p) => p.x),
  ];
  const edge = new Map<number, Set<number>>();
  const seat = (x: number, theta: number) => shell.add(at(x, theta), toUV(x), theta / tau);
  for (const x of xs) for (const a of angles) seat(x, a);
  const index = (i: number, j: number) => i * angles.length + j;

  // Cut the rectangular surrounds from the parametric surface. A common
  // perimeter avoids alpha-tested holes and their unstable distant mip levels.
  for (const a of row)
    for (let bay = 0; bay < span; bay++) {
      const x = first + pitch * bay;
      if (door.some((d) => Math.abs(x - d) < 0.47)) continue;
      const i0 = x0.length + bay * n,
        j0 = angles.findIndex((b) => Math.abs(b - (a - radius)) < 1e-7);
      for (let i = 0; i < n; i++) {
        if (!edge.has(i + i0)) edge.set(i + i0, new Set());
        const skip = edge.get(i + i0)!;
        for (let j = 0; j < n; j++) skip.add(j + j0);
      }
      const outer: number[] = [],
        pattern: number[][] = [];
      for (let side = 0; side < 4; side++)
        for (let s = 0; s < n; s++) {
          const i = [s, n, n - s, 0][side],
            j = [0, s, n, n - s][side];
          outer.push(index(i + i0, j + j0));
          const u = (i * 2) / n - 1,
            v = (j * 2) / n - 1;
          const len = (Math.abs(u) ** 2.69 + Math.abs(v) ** 2.69) ** (1 / 2.69);
          pattern.push([u / len, v / len]);
        }
      const slot = (bay * 13 + (a < Math.PI ? 4 : 1)) % paneCount;
      const ring = (part: ReturnType<typeof surface>, scale: number, lift: number) =>
        pattern.map(([u, v]) => {
          const station = x + u * 0.155 * scale,
            theta = a + v * 0.113 * scale;
          const p = at(station, theta, lift);
          if (part === panes)
            return panes.add(
              p,
              (slot + 0.5 + u * 0.464) / paneCount,
              0.5 + v * 0.464 * (a < Math.PI ? 1 : -1),
            );
          return part.add(p, toUV(station), theta / tau);
        });
      shell.connect(outer, ring(shell, 1.14, 0));
      const lip = ring(rims, 1.065, 0.011);
      rims.connect(ring(rims, 1.14, 0), lip);
      rims.connect(lip, ring(rims, 1, 0.008));
      seals.connect(ring(seals, 1, 0.008), ring(seals, 0.922, -0.018));
      const edgePane = ring(panes, 0.922, -0.018);
      const centre = panes.add(at(x, a, -0.012), (slot + 0.5) / paneCount, 0.5);
      for (let k = 0; k < edgePane.length; k++)
        panes.face(edgePane[k], edgePane[(k + 1) % edgePane.length], centre);
      windows.push({ x, a, bay, side: a < Math.PI ? 1 : -1 });
    }
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < angles.length - 1; j++) {
      if (edge.get(i)?.has(j)) continue;
      shell.quad(index(i, j), index(i + 1, j), index(i + 1, j + 1), index(i, j + 1));
    }
  for (const end of [0, xs.length - 1]) {
    const cap = stations[end === 0 ? 0 : stations.length - 1];
    const centre = shell.add(new T.Vector3(cap.x, cap.y, 0), toUV(cap.x), 0.5);
    for (let k = 0; k < angles.length - 1; k++) {
      const a = index(end, k),
        b = index(end, k + 1);
      if (!end) shell.face(a, b, centre);
      else shell.face(b, a, centre);
    }
  }
  return {
    shell: shell.bake(),
    rims: rims.bake(),
    seals: seals.bake(),
    panes: panes.bake(),
    windows,
  };
}
