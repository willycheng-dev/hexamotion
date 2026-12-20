import * as T from "three";

type Profile = [number, number, number, number, number];
export type FoilKind = "aileron" | "elevator";
type Planform = {
  sections: Profile[];
  start: number;
  end: number;
  depth: number;
  nose: number;
};
const forms: Record<FoilKind, Planform> = {
  aileron: {
    // Transverse station, LE, TE, rise (metres) and thickness / chord.
    sections: [
      [1.28, 5.25, -7.25, -0.69, 0.125],
      [3.8, 3.86, -7.07, -0.54, 0.105],
      [7.3, 1.85, -6.8, -0.3, 0.088],
      [12.6, -1.3, -6.48, 0.18, 0.072],
      [16.9, -4.03, -6.1, 0.78, 0.058],
      [17.25, -4.53, -5.99, 1.05, 0.052],
    ],
    start: 10.67,
    end: 16.36,
    depth: 0.257,
    nose: 0.068,
  },
  elevator: {
    sections: [
      [0.92, -11.8, -18.42, 1.17, 0.105],
      [3, -13, -18.45, 1.36, 0.085],
      [6.8, -15.95, -18.97, 1.76, 0.06],
      [7.05, -16.42, -19.02, 1.78, 0.045],
    ],
    start: 1.49,
    end: 6.79,
    depth: 0.337,
    nose: 0.071,
  },
};

const { lerp, clamp } = T.MathUtils;
export function bend(span: number) {
  return Math.pow(Math.max(0, (Math.abs(span) - 6.7) / 11), 1.84);
}
function profile(kind: FoilKind, z: number) {
  const list = forms[kind].sections;
  const j = list.findIndex((p) => p[0] >= z);
  if (j <= 0) return j === 0 ? list[0] : list[list.length - 1];
  const a = list[j - 1],
    b = list[j],
    u = (z - a[0]) / (b[0] - a[0]);
  return a.map((s, i) => lerp(s, b[i], u)) as Profile;
}

function section(station: Profile, u: number, surface: number, side: number) {
  const [z, lead, trail, h, thick] = station;
  const chord = lead - trail;
  const half =
    5 *
    chord *
    thick *
    (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
  return new T.Vector3(
    lerp(lead, trail, u),
    h + 0.048 * chord * u * (1 - u) + surface * half,
    z * side,
  );
}
export function hinge(kind: FoilKind, side: number) {
  const { start, end, depth } = forms[kind];
  const root = section(profile(kind, start), 1 - depth, 0, side);
  const tip = section(profile(kind, end), 1 - depth, 0, side);
  const axis = tip.clone().sub(root).normalize().multiplyScalar(side);
  return { root, tip, axis };
}

/**
 * Cut away the moving panel from a two-sided cambered foil. Back the slot
 * and close its four ends. A single indexed surface carries three relative
 * targets. With coefficients bend, sin(theta), 1-cos(theta) Rodrigues'
 * rotation is exact, even along a swept three-dimensional hinge. Static
 * panels have zero rotational displacement. Port and starboard retain
 * separate hinges, but no per-frame CPU vertex upload is needed.
 */
export function controlFoil(kind: FoilKind, side: number) {
  const { start, end, sections, nose } = forms[kind];
  const { axis, root, tip } = hinge(kind, side);
  const z0 = sections[0][0],
    z1 = sections[sections.length - 1][0];
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const tipLift: number[] = [],
    spin: number[] = [],
    base: number[] = [];
  const motion: number[] = [];
  const cross = new T.Vector3(),
    plane = new T.Vector3(),
    offset = new T.Vector3();
  const crossAt = (p: T.Vector3) => {
    cross.crossVectors(axis, p);
    plane.crossVectors(axis, cross);
  };
  function vertex(v: T.Vector3, u: number, z: number, moving: boolean) {
    position.push(v.x, v.y, v.z);
    uv.push(u, (z - z0) / (z1 - z0));
    tipLift.push(0, kind === "aileron" ? bend(z) : 0, 0);
    if (moving) {
      crossAt(offset.subVectors(v, root));
      spin.push(...cross.toArray());
      base.push(...plane.toArray());
    } else {
      spin.push(0, 0, 0);
      base.push(0, 0, 0);
    }
    motion.push(+moving);
    return motion.length - 1;
  }
  function tile(a: number, b: number, c: number, d: number, upper: boolean) {
    if (upper === side > 0) index.push(a, b, c, c, b, d);
    else index.push(a, c, b, c, d, b);
  }
  // Split normals across a cut, otherwise the end walls smear a visible
  // highlight a whole station inboard of each moving surface.
  function rim(a: number, b: number, c: number, d: number, front: boolean) {
    const copy = (i: number) =>
      vertex(
        new T.Vector3().fromArray(position, i * 3),
        uv[i * 2],
        Math.abs(position[i * 3 + 2]),
        !!motion[i],
      );
    tile(copy(a), copy(b), copy(c), copy(d), front);
  }
  // Shared spanwise stations keep rivets, dihedral and the flex curve
  // together on opposite sides of the inspection gap.
  function patch(a: number, b: number, part: "join" | "fixed" | "panel") {
    const moving = part === "panel";
    const stations = [
      a,
      ...[start, ...sections.map((p) => p[0]), end]
        .filter((u) => u > a && u < b)
        .sort((x, y) => x - y),
      b,
    ];
    let last: number[][] | undefined;
    const n = part === "fixed" ? 26 : 11;
    for (let k = 0; k < stations.length - 1; k++) {
      const count = Math.max(2, Math.ceil((stations[k + 1] - stations[k]) / 0.455));
      for (let i = k === 0 ? 0 : 1; i <= count; i++) {
        const z = lerp(stations[k], stations[k + 1], i / count);
        const outer = profile(kind, z);
        const fraction = clamp((z - start) / (end - start), 0, 1);
        const center = root.clone().lerp(tip, fraction);
        const chord = outer[1] - outer[2];
        const h = (outer[1] - center.x) / chord;
        const cut = z < start || z > end ? 1 - forms[kind].depth : h;
        const lip = cut - (nose * 0.68) / chord;
        const lo = moving ? cut + (nose * 0.28) / chord : part === "join" ? lip : 0;
        const hi = part === "fixed" ? lip : 1;
        const row = [[], []] as number[][];
        const cap = (i === 0 && k === 0) || (i === count && k === stations.length - 2);
        for (let j = 0; j <= n; j++) {
          const u = lerp(lo, hi, (1 - Math.cos((Math.PI * j) / n)) / 2);
          for (const face of [0, 1]) {
            const p = section(outer, u, face ? -1 : 1, side);
            // Ease the two lips towards the hinge. A radius on the nose
            // clears the stationary rear spar as the panel rotates.
            if (moving && j === 0) p.y = lerp(p.y, center.y, 0.437);
            row[face].push(vertex(p, u, z, moving));
            if (last && j)
              tile(last[face][j - 1], last[face][j], row[face][j - 1], row[face][j], !face);
          }
          if (last && ((moving && !j) || (part === "fixed" && j === n && z > start && z <= end))) {
            rim(last[0][j], last[1][j], row[0][j], row[1][j], !j);
          }
          if (cap && j) rim(row[0][j - 1], row[0][j], row[1][j - 1], row[1][j], i === 0);
        }
        last = row;
      }
    }
  }
  patch(z0, start, "join");
  patch(z0, z1, "fixed");
  patch(start + 0.019, end - 0.019, "panel");
  patch(end, z1, "join");
  const g = new T.BufferGeometry();
  const attr = (v: number[]) => new T.Float32BufferAttribute(v, 3);
  g.setAttribute("position", attr(position));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const normal = g.getAttribute("normal");
  const liftNormals: number[] = [],
    rotation: number[] = [],
    radial: number[] = [];
  for (let i = 0; i < motion.length; i++) {
    const z = position[3 * i + 2];
    const u = new T.Vector3().fromBufferAttribute(normal, i);
    const dy = kind === "aileron" ? (bend(z + 0.002) - bend(z - 0.002)) / 0.004 : 0;
    const v = new T.Vector3(u.x, u.y, u.z - u.y * dy).normalize().sub(u);
    liftNormals.push(v.x, v.y, v.z);
    if (motion[i]) {
      crossAt(u);
      rotation.push(...cross.toArray());
      radial.push(...plane.toArray());
    } else {
      rotation.push(0, 0, 0);
      radial.push(0, 0, 0);
    }
  }
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [attr(tipLift), attr(spin), attr(base)];
  g.morphAttributes.normal = [attr(liftNormals), attr(rotation), attr(radial)];
  return g;
}

export function driveFoil(mesh: T.Mesh, lift: number, angle: number) {
  const target = mesh.morphTargetInfluences!;
  target[0] = lift;
  target[1] = Math.sin(angle);
  target[2] = 1 - Math.cos(angle);
}
