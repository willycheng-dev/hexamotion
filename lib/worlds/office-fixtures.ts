import * as T from "three";
import {
  batch,
  box,
  group,
  mat,
  mesh,
  seeded,
  tex,
  tube,
  turn,
  wire,
  type XYZ,
} from "./experience-art";

const tau = 2 * Math.PI;
export const deckSurface = 0.329;
export type ChairPlacement = { x: number; z: number; yaw: number };

// A small veneer sample shared by the writing surfaces. For the floor,
// stagger the end joints and give each plank its own earlywood and knots.
export function walnut(floor = false) {
  const seed = seeded(0x88aff9);
  const grain = tex(
    (p, w, h) => {
      const rows = floor ? 16 : 6;
      const pitch = h / rows;
      for (let j = 0; j < rows; j++) {
        let x = floor ? -w * seed() * 0.68 : 0;
        while (x < w) {
          const width = floor ? w * (0.33 + seed() * 0.368) : w + 1;
          const tone = seed() * 20;
          const y = pitch * j;
          p.fillStyle =
            "rgb(" + (115 + tone) + " " + (80 + 0.9 * tone) + " " + (57 + 0.76 * tone) + ")";
          p.fillRect(x, y, width, pitch);
          const knot = x + width * seed(),
            bending = (seed() - 0.5) * 0.41 * pitch;
          p.save();
          p.beginPath();
          p.rect(x, y, width, pitch);
          p.clip();
          for (let k = -8; k < pitch + 12; k++) {
            const y0 = y + k,
              phase = seed() * 0.75;
            p.lineWidth = 0.51 + seed() * 0.86;
            p.strokeStyle = k % 2 ? "#ffd5ac35" : "#40241462";
            p.beginPath();
            for (let i = 0; i < 34; i++) {
              const f = i / 33,
                r = x + width * f;
              const v =
                y0 +
                bending * Math.exp(-((r - knot) ** 2 / 1790 + (y0 - y - pitch / 2) ** 2 / 278));
              p.lineTo(r, v + 0.85 * Math.sin(f * 17.6 + j + phase) + 0.66 * seed());
            }
            p.stroke();
          }
          p.fillStyle = "#29151191";
          p.fillRect(x, y, width, 0.96);
          p.fillRect(x, y, 0.95, pitch);
          p.fillStyle = "#ffe3bb55";
          p.fillRect(x, y + 1, width, 1);
          p.restore();
          x += width;
        }
      }
    },
    1024,
    512,
  );
  if (floor) {
    grain.wrapS = grain.wrapT = T.RepeatWrapping;
    grain.repeat.set(3.34, 5.1);
  }
  return new T.MeshStandardMaterial({
    map: grain,
    roughness: floor ? 0.56 : 0.459,
    metalness: 0.045,
  });
}

function chairBack() {
  // Outside moulding and the recessed textile follow the same lumbar profile.
  const shape = [
    [0.798, 0.129, 0.211, 0.014],
    [0.829, 0.2, 0.239, 0.032],
    [0.875, 0.232, 0.249, 0.032],
    [0.946, 0.219, 0.23, 0.031],
    [1.032, 0.217, 0.221, 0.034],
    [1.105, 0.238, 0.243, 0.033],
    [1.224, 0.254, 0.284, 0.036],
    [1.299, 0.244, 0.31, 0.036],
    [1.328, 0.208, 0.32, 0.031],
    [1.334, 0.167, 0.323, 0.025],
  ];
  const xyz: number[] = [],
    uv: number[] = [],
    ix: number[] = [];
  const n = 24;
  const round = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.52);
  for (let row = 0; row < shape.length; row++) {
    const [y, w, z, d] = shape[row];
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        x = round(Math.cos(a));
      xyz.push(w * x, y, z + d * round(Math.sin(a)) - 0.062 * x * x);
      uv.push(0.5 + 0.5 * x, (y - 0.79) / 0.548);
      if (row + 1 === shape.length) continue;
      const j = i + row * n,
        k = ((i + 1) % n) + row * n;
      ix.push(j, j + n, k, k, j + n, k + n);
    }
  }
  for (let i = 1; i < n - 1; i++) {
    const last = n * (shape.length - 1);
    ix.push(0, i, i + 1, last, last + i + 1, last + i);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function seats(parent: T.Group, locations: ChairPlacement[]) {
  const stamp = new T.Group();
  const alloy = mat(0x75828b, 0.78, 0.32),
    rim = mat(0x20272e, 0.34, 0.5);
  const amber = mat(0xba461c, 0.04, 0.52),
    shell = mat(0x414953, 0.17, 0.491);
  const twill = tex(
    (p, w, h) => {
      p.fillStyle = "#353a3e";
      p.fillRect(0, 0, w, h);
      const g = p.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, "#1a1f24");
      g.addColorStop(0.28, "#3a454e");
      g.addColorStop(0.6, "#485059");
      g.addColorStop(1, "#171d22");
      p.fillStyle = g;
      p.fillRect(0, 0, w, h);
      for (let i = 0; i < h; i += 4) {
        p.fillStyle = "#aabbc72f";
        p.fillRect(0, i, w, 1);
        p.fillStyle = "#090e1988";
        p.fillRect(0, i + 1, w, 1);
      }
      for (let side = 0; side < 2; side++) {
        p.fillStyle = "#ffffff32";
        p.fillRect(side ? 232 : 20, 0, 3, h);
        p.fillStyle = "#181e23";
        p.fillRect(side ? 236 : 16, 0, 4, h);
      }
    },
    256,
    256,
  );
  const fabric = new T.MeshStandardMaterial({ map: twill, roughness: 0.931 });
  mesh(stamp, chairBack(), fabric);
  box(stamp, amber, [0.5, 0.097, 0.489], [0, 0.746, -0.022], 0.047);
  box(stamp, rim, [0.452, 0.043, 0.401], [0, 0.686, 0.002], 0.021);
  box(stamp, rim, [0.212, 0.068, 0.234], [0, 0.646, 0.016]);
  turn(
    stamp,
    alloy,
    [
      [0.066, 0.379],
      [0.062, 0.448],
      [0.04, 0.468],
      [0.039, 0.585],
      [0.049, 0.6],
      [0.049, 0.662],
    ],
    "y",
    [0, 0, 0],
    12,
  );
  // Five independent fork and caster assemblies. The tread is tangent
  // to the wood at deckSurface. Swivels and gas spring have no scale animation.
  for (let j = 0; j < 5; j++) {
    const leg = group(stamp);
    leg.rotation.y = (j * tau) / 5 + 0.14;
    tube(leg, rim, [0, 0.452, 0], [0, 0.409, 0.289], 0.033, 6, 0.016);
    tube(leg, alloy, [0, 0.456, 0], [0, 0.418, 0.281], 0.022, 6, 0.012);
    const fork = group(leg, 0, 0, 0.286);
    fork.rotation.y = 0.47 * Math.sin(j * 4);
    box(fork, rim, [0.053, 0.051, 0.043], [0, 0.389, 0]);
    tube(fork, shell, [-0.031, 0.361, 0.007], [0.031, 0.361, 0.007], 0.032, 9);
    tube(fork, rim, [-0.033, 0.361, 0.007], [0.033, 0.361, 0.007], 0.016, 8);
  }
  for (const sign of [-1, 1]) {
    wire(
      stamp,
      rim,
      [
        [0, 0.668, 0.044],
        [sign * 0.234, 0.672, 0.04],
        [sign * 0.278, 0.749, 0.035],
        [sign * 0.278, 0.931, 0.025],
      ],
      0.017,
      5,
    );
    box(stamp, rim, [0.063, 0.038, 0.238], [sign * 0.278, 0.948, 0.041], 0.014);
    wire(
      stamp,
      shell,
      [
        [sign * 0.034, 0.669, 0.108],
        [sign * 0.047, 0.764, 0.287],
        [sign * 0.173, 0.957, 0.246],
        [sign * 0.191, 1.212, 0.292],
        [sign * 0.186, 1.28, 0.305],
      ],
      0.016,
      7,
    );
    wire(
      stamp,
      amber,
      [
        [sign * 0.061, 0.824, 0.289],
        [sign * 0.051, 0.886, 0.281],
        [sign * 0.162, 1.018, 0.219],
      ],
      0.009,
      5,
    );
  }
  wire(
    stamp,
    shell,
    [
      [-0.207, 1.272, 0.262],
      [-0.187, 1.326, 0.304],
      [0, 1.348, 0.344],
      [0.187, 1.326, 0.304],
      [0.207, 1.272, 0.262],
    ],
    0.014,
    9,
  );
  box(stamp, rim, [0.177, 0.046, 0.027], [0, 1.28, 0.346], 0.011);
  box(stamp, amber, [0.099, 0.013, 0.01], [0, 1.28, 0.361]);
  batch(stamp, true);
  const chairs: T.InstancedMesh[] = [];
  const pose = new T.Object3D();
  for (const part of stamp.children) {
    if (!(part instanceof T.Mesh)) continue;
    const copies = new T.InstancedMesh(part.geometry, part.material, locations.length);
    copies.name = "L05 · task chairs";
    copies.receiveShadow = true;
    locations.forEach(({ x, z, yaw }, i) => {
      pose.position.set(x, 0, z);
      pose.rotation.y = yaw;
      pose.updateMatrix();
      copies.setMatrixAt(i, pose.matrix);
    });
    parent.add(copies);
    chairs.push(copies);
  }
  return () => {
    for (const chair of chairs) chair.dispose();
  };
}

// Bent leaves with a raised central vein. Build the planter and foliage
// before merging the opaque furnishings. No billboard follows the camera.
export function planter(set: T.Group, pos: XYZ, size: number, seed: number) {
  const rnd = seeded(seed),
    stand = group(set, ...pos);
  stand.scale.setScalar(size);
  const porcelain = mat("#b9bbaa", 0.12, 0.49),
    soil = mat("#2b2118", 0, 0.96);
  turn(
    stand,
    porcelain,
    [
      [0.118, 0],
      [0.141, 0.02],
      [0.178, 0.312],
      [0.181, 0.325],
      [0.17, 0.342],
      [0.15, 0.337],
      [0.148, 0.304],
    ],
    "y",
    [0, 0, 0],
    18,
  );
  tube(stand, soil, [0, 0.301, 0], [0, 0.31, 0], 0.153, 14);
  const xyz: number[] = [],
    rgb: number[] = [],
    ix: number[] = [];
  const light = new T.Color(),
    shade = new T.Color("#254027"),
    lime = new T.Color("#739f42");
  for (let k = 0; k < 28; k++) {
    const start = xyz.length / 3;
    const a = k * 2.4 + 0.38 * rnd(),
      dx = Math.cos(a),
      dz = Math.sin(a);
    const length = 0.38 + 0.44 * rnd(),
      span = 0.093 + 0.28 * rnd(),
      bend = 0.6 * rnd();
    const tint = rnd();
    for (let j = 0; j <= 7; j++) {
      const t = j / 7,
        h = 0.299 + length * (t - bend * t * t * t),
        r = 0.044 + span * t * t;
      for (let i = -1; i <= 1; i++) {
        const w = i * (0.003 + 0.078 * Math.sin(t * Math.PI) ** 0.68);
        xyz.push(dx * r + dz * w, h + (i ? 0 : 0.015 * Math.sin(t * Math.PI)), dz * r - dx * w);
        light.copy(shade).lerp(lime, 0.15 * tint + 0.37 * t + 0.17 * (1 - Math.abs(i)));
        rgb.push(light.r, light.g, light.b);
      }
      if (j === 7) continue;
      for (let i = 0; i < 2; i++) {
        const b = start + j * 3 + i;
        ix.push(b, b + 1, b + 3, b + 1, b + 4, b + 3);
      }
    }
  }
  const blades = new T.BufferGeometry();
  blades.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  blades.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  blades.setIndex(ix);
  blades.computeVertexNormals();
  mesh(
    stand,
    blades,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.64 }),
  );
}
