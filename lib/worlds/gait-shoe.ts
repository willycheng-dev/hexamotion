import * as T from "three";
import { batch, group, mat, mesh, tex, tube, v, wire, seeded, type XYZ } from "./experience-art";

// Last dimensions in millimetres, relative to the fitted ankle bone on the
// standing subject. x is towards the outside of either foot, z to the toes.
// Station, midline, half width, heel/toe rise, topline, crown.
const last = [
  [-72, 6, 0.02, 12, 55, 83],
  [-69, 6, 18, 7, 54, 102],
  [-64, 7, 27, 3, 53, 116],
  [-53, 8, 38, 0.4, 52, 125],
  [-40, 8, 43, 0, 51, 131],
  [-16, 9, 47, 0, 50, 133],
  [8, 10, 48, 0, 50, 134],
  [33, 10, 47, 0, 50, 133],
  [51, 10, 48, 0, 49, 123],
  [74, 10, 52, 0, 49, 110],
  [99, 10, 55, 0, 49, 93],
  [119, 10, 55, 0, 49, 83],
  [140, 9, 52, 0.5, 50, 79],
  [160, 8, 47, 2, 51, 76],
  [177, 7, 38, 5, 52, 73],
  [189, 7, 29, 7, 53, 69],
  [197, 6, 18, 9, 54, 64],
  [201, 6, 10, 11, 54, 59],
  [202, 6, 0.02, 12, 54, 55],
];

/** Monotonic station spacing with Hermite tangents. */
function at(z: number, n: number) {
  const i = T.MathUtils.clamp(
    last.findIndex((s) => s[0] >= z),
    1,
    last.length - 1,
  );
  const a = last[i - 1],
    b = last[i],
    p = last[Math.max(0, i - 2)],
    q = last[Math.min(i + 1, last.length - 1)];
  const l = b[0] - a[0];
  const u = T.MathUtils.clamp((z - a[0]) / l, 0, 1);
  const m = (b[n] - p[n]) / (b[0] - p[0]),
    k = (q[n] - a[n]) / (q[0] - a[0]);
  const value =
    a[n] + (b[n] - a[n]) * u * u * (3 - 2 * u) + u * (1 - u) * l * ((1 - u) * m - u * k);
  return n === 3 ? Math.max(0, value) : value;
}

function upper(t: number, z: number, depth = 0): XYZ {
  const y = at(z, 4);
  const curve = Math.pow(Math.max(0, 1 - t * t), 0.64);
  return [
    at(z, 1) + (at(z, 2) - 1.1) * t + depth * t,
    y + (at(z, 5) - y) * curve + depth * Math.sqrt(curve),
    z,
  ];
}
function wrap(
  parent: T.Group,
  paint: T.Material,
  start: number,
  end: number,
  steps: number,
  width: number,
  fn: (z: number, t: number) => XYZ,
  flip = false,
) {
  const geo = new T.BufferGeometry(),
    xyz = [],
    uv = [],
    index = [];
  for (let i = 0; i <= steps; i++) {
    const z = start + ((end - start) * i) / steps;
    for (let j = 0; j <= width; j++) {
      const t = j / width;
      xyz.push(...fn(z, t));
      uv.push(t, (z + 72) / 274);
      if (i * j === 0) continue;
      const b = i * (width + 1) + j,
        a = b - 1,
        c = b - width - 1,
        d = c - 1;
      if (flip) index.push(d, c, a, c, b, a);
      else index.push(d, a, c, c, a, b);
    }
  }
  geo.setIndex(index);
  geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return mesh(parent, geo, paint);
}

function textile() {
  const yarn = tex(
    (c, w, h) => {
      const rand = seeded(7391);
      c.fillStyle = "#173440";
      c.fillRect(0, 0, w, h);
      c.lineWidth = 2;
      for (let j = 0; j < h; j += 8)
        for (let i = 0; i <= w; i += 10) {
          const bright = rand(),
            d = i + (j % 16 ? 0 : 5);
          c.strokeStyle = bright > 0.66 ? "#69858e" : bright < 0.2 ? "#395660" : "#516f79";
          c.beginPath();
          c.moveTo(d - 3, j);
          c.lineTo(d + 1, j + 4);
          c.lineTo(d + 3, j + 2);
          c.stroke();
          if (j > 634 && j < 914 && d > 87 && d <= w - 87 && i % 30 === 0 && j % 24 === 0) {
            c.fillStyle = "#0e242b";
            c.beginPath();
            c.ellipse(d, j, 5, 8, 0, 0, 6.29);
            c.fill();
          }
        }
    },
    500,
    1024,
  );
  return new T.MeshStandardMaterial({
    map: yarn,
    color: 0xd9efff,
    roughness: 0.84,
    metalness: 0,
    bumpMap: yarn,
    bumpScale: 0.0012,
  });
}
function footwear() {
  const sole = mat(0xe2e5d9, 0.01, 0.589),
    tread = mat(0x162331, 0.04, 0.79);
  const welt = mat(0x3c5b68, 0.068, 0.712),
    piping = mat(0xfd913e, 0.153, 0.466),
    eye = mat(0x849295, 0.57, 0.32);
  const lace = mat(0xf9f5e1, 0.032, 0.81),
    coating = mat(0x193340, 0.097, 0.554);
  const g = new T.Group();
  // Knit ankle collar continues under the trouser cuff.
  tube(g, coating, [6, 69, 0], [6, 148, 0], 48, 28, 42);
  const collar = mesh(g, new T.TorusGeometry(42.3, 4.86, 6, 30), tread, 6, 140, 0);
  collar.rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    const band = (paint: T.Material, y0: number, y1: number, out: number, relief = 0) => {
      wrap(
        g,
        paint,
        -72,
        202,
        56,
        4,
        (z, t) => {
          const y = 14 + at(z, 3),
            high = at(z, 4) + 0.8;
          const u = y0 + t * (y1 - y0);
          const a = Math.min(1, at(z, 2) * 0.122);
          return [
            at(z, 1) + side * (at(z, 2) + a * (out + Math.sin(t * Math.PI) * relief)),
            y + (high - y) * u,
            z,
          ];
        },
        side > 0,
      );
    };
    band(tread, 0, 0.219, -0.46, 0.73);
    band(sole, 0.216, 0.928, 0.21, 1.04);
    band(coating, 0.914, 1.015, 0.245, 0.37);
    band(piping, 0.794, 0.852, 0.762, 0.29);
    for (let j = 0; j < 10; j++) {
      const z = -29 + j * 21.8;
      const a = 14 + at(z, 3);
      const pts: XYZ[] = [0, 0.27, 0.62, 1].map((r) => {
        const s = z - 4 * r;
        return [at(s, 1) + side * (at(s, 2) + 0.392), a + 2.6 + r * 4.9, s];
      });
      wire(g, tread, pts, 0.634, 4);
    }
  }
  wrap(
    g,
    tread,
    -72,
    202,
    48,
    1,
    (z, t) => [at(z, 1) + (2 * t - 1) * (at(z, 2) - 0.4), 14 + at(z, 3), z],
    true,
  );
  wrap(g, textile(), -72, 202, 56, 30, (z, t) => upper(t * 2 - 1, z));
  // Flexible bumper over the toe and darker padded tongue.
  wrap(g, coating, 178, 202, 12, 30, (z, t) =>
    upper(2 * t - 1, Math.min(202, z + (19 * (1 - (2 * t - 1) ** 2) * (202 - z)) / 24), 0.85),
  );
  wrap(g, coating, 37, 144, 26, 14, (z, t) => upper(0.46 * (2 * t - 1), z, 1.67));
  for (const side of [-1, 1]) {
    const rail = (z: number) => 0.472 - 0.0018 * (z - 65);
    wrap(
      g,
      welt,
      37,
      143,
      27,
      7,
      (z, t) => upper((rail(z) + 0.22 * t - 0.078) * side, z, 2.321),
      side < 0,
    );
    const seam = (k: number) =>
      Array.from({ length: 14 }, (_, i) => {
        const z = 43 + i * 7.34;
        return upper((rail(z) + k) * side, z, 2.574);
      });
    wire(g, piping, seam(0.12), 0.636, 21);
    for (let k = 0; k < 3; k++) {
      const start = 12 + k * 17;
      wrap(
        g,
        k === 1 ? piping : coating,
        start,
        start + 52,
        10,
        3,
        (z, t) => {
          const d = (z - start) / 52;
          return upper((0.988 - 0.319 * d + 0.069 * t * d) * side, z, 1.869);
        },
        side < 0,
      );
    }
    for (let i = 0; i < 6; i++) {
      const z = 59 + 15 * i,
        t = rail(z) * side;
      const port = mesh(g, new T.TorusGeometry(3.92, 1.36, 6, 16), eye, ...upper(t, z, 3.98));
      const along = v(...upper(t, z + 1)).sub(v(...upper(t, z - 1)));
      const cross = v(...upper(t + 0.03, z)).sub(v(...upper(t - 0.03, z)));
      port.quaternion.setFromUnitVectors(v(0, 0, 1), along.cross(cross).normalize());
      if (i === 5) continue;
      const route: XYZ[] = Array.from({ length: 7 }, (_, j) => {
        const r = j / 6,
          a = z + 15 * r;
        return upper(
          rail(a) * (1 - 2 * r) * side,
          a,
          3.8 + (side > 0 ? 5.59 : 1.57) * Math.sin(r * Math.PI),
        );
      });
      wire(g, lace, route, 2.243, 11);
    }
  }
  wire(
    g,
    lace,
    Array.from({ length: 7 }, (_, j) => upper((j - 3) * 0.123, 134, 5.272)),
    2.174,
    9,
  );
  wrap(g, piping, 140, 148, 3, 5, (z, r) => upper((r - 0.5) * 0.379, z, 2.724));
  batch(g, true);
  g.scale.setScalar(0.001);
  return g;
}

/** Retire only the shoe UV islands of the bundled participant. Preserve
 * the original skinning, skeleton and source asset for calibration. */
function removeTrainers(plate: T.Group) {
  const body = plate.getObjectByName("Mesh");
  if (!(body instanceof T.SkinnedMesh) || body.material.name !== "m006_body") return;
  const g = body.geometry,
    src = g.getIndex(),
    uv = g.getAttribute("uv");
  if (!src || !uv) return;
  const v = new T.Vector3(),
    inverse = plate.matrixWorld.clone().invert();
  const exclude = new Uint8Array(uv.count);
  for (let i = 0; i < uv.count; i++) {
    if (uv.getY(i) < 0.6) continue;
    body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld).applyMatrix4(inverse);
    if (v.y < 0.2) exclude[i] = 1;
  }
  const keep: number[] = [];
  for (let i = 0; i < src.count; i += 3) {
    const a = src.getX(i),
      b = src.getX(i + 1),
      c = src.getX(i + 2);
    if (!(exclude[a] && exclude[b] && exclude[c])) keep.push(a, b, c);
  }
  g.setIndex(keep);
}
/** The soles follow the actual skinned feet, never a screen-space decal. */
export function fitShoes(plate: T.Group, legs: { shoe: T.Object3D; plant: T.Vector3 }[]) {
  removeTrainers(plate);
  const pair = footwear();
  // Penumbra in the same coordinates as the fitted tread. Preserve the dark
  // contact immediately around the sole even when the load map is enabled.
  const footprint = tex(
    (c, w, h) => {
      c.setTransform(w / 278, 0, 0, h / 426, w * 0.5, h * 0.5 - (65 * h) / 426);
      c.beginPath();
      for (let z = -72; z <= 202; z++) c.lineTo(at(z, 1) + at(z, 2), z);
      for (let z = 202; z >= -72; z--) c.lineTo(at(z, 1) - at(z, 2), z);
      c.closePath();
      c.lineJoin = "round";
      c.fillStyle = "#07111f";
      c.fill();
      for (let i = 64; i > 0; i--) {
        c.lineWidth = i * 1.42;
        c.strokeStyle =
          "rgba(3,11,14," + (0.191 * Math.exp(-i / 5) + 0.041 * Math.exp(-i / 23)) + ")";
        c.stroke();
      }
    },
    256,
    392,
  );
  const shadow = new T.MeshBasicMaterial({
    map: footprint,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  for (const { shoe, plant } of legs) {
    const s = Math.sign(plant.x);
    const support = group(plate, plant.x, 0, plant.z);
    support.rotation.y = 0.228 * s;
    support.scale.x = s;
    support.name = "HX · runner " + (s < 0 ? "R" : "L");
    support.add(pair.clone());
    const shade = mesh(support, new T.PlaneGeometry(0.278, 0.426), shadow, 0, 0.018, 0.065);
    shade.rotation.x = -Math.PI / 2;
    shade.castShadow = shade.receiveShadow = false;
    shade.renderOrder = 4;
    support.updateWorldMatrix(true, true);
    // Keep exact handedness even under a reflected ancestor.
    support.matrix.premultiply(shoe.matrixWorld.clone().invert().multiply(plate.matrixWorld));
    support.matrixAutoUpdate = false;
    shoe.add(support);
  }
}
