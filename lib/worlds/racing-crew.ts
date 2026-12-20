import * as T from "three";
import type { WorldFrame } from "./types";
import { glovePrint, printRow, printSize, type RacingPrint } from "./racing-textile";

const TAU = Math.PI * 2;
const vector = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const graphite = 0x20252d,
  seam = 0x11161e,
  grip = 0x12151b,
  rubber = 0x16191c;
const ember = 0xe94720,
  paint = 0xff6b28,
  chalk = 0xe7edeb,
  cobalt = 0x323e4c;

type Section = [number, number, number, number, number]; // y, x, z, radii x/z in mm
type Point = [number, number, number];
type Shade = (row: number, u: number) => number;

class Panels {
  private points: number[] = [];
  private color: number[] = [];
  private uv: number[] = [];
  private seams: number[] = [];
  private faces: number[] = [];
  private rgb = new T.Color();
  private vertex(p: T.Vector3, pigment: number, gain = 1) {
    this.points.push(p.x * 0.001, p.y * 0.001, p.z * 0.001);
    this.uv.push(0.5, 0.01);
    const c = this.rgb.setHex(pigment);
    this.color.push(c.r * gain, c.g * gain, c.b * gain);
  }
  private connect(base: number, count: number, across: number, reverse: boolean, open = false) {
    for (let j = 0; j < count - 1; j++) {
      for (let i = 0; i < across - (open ? 1 : 0); i++) {
        const a = base + j * across + i,
          b = base + j * across + ((i + 1) % across);
        if (reverse) this.faces.push(a, b, a + across, b, b + across, a + across);
        else this.faces.push(a, a + across, b, b, a + across, b + across);
      }
    }
  }
  loft(rows: Section[], tone: number | Shade, n = 24, wrinkle = 0, print?: RacingPrint) {
    const base = this.points.length / 3;
    rows.forEach(([y, x, z, rx, rz], j) => {
      if (print) this.seams.push(this.points.length / 3, this.points.length / 3 + n);
      for (let i = 0; i < n + (print ? 1 : 0); i++) {
        const a = (i * TAU) / n,
          b = typeof tone === "number" ? tone : tone(j, a);
        const r =
          wrinkle *
          (0.22 * Math.sin(5 * a + j * 1.56) +
            0.35 * Math.sin(3 * a - j * 0.42) +
            0.23 * Math.sin(12 * a + 0.6 * j));
        this.vertex(
          vector(x + Math.cos(a) * (rx + r), y, z + Math.sin(a) * (rz + r)),
          print ? 0xffffff : b,
          0.944 + 0.056 * Math.cos(a * 3 + j / 6),
        );
        if (print) {
          this.uv[this.uv.length - 2] = i / n;
          this.uv[this.uv.length - 1] = 1 - printRow(print, y) / printSize;
        }
      }
    });
    this.connect(base, rows.length, n + (print ? 1 : 0), false, !!print);
  }
  // Tapered curved sections for the four folded fingers, thumb and piping.
  sweep(points: Point[], radius: number | number[], pigment: number | Shade, n = 8, steps = 2) {
    const path = new T.CatmullRomCurve3(
      points.map((p) => vector(...p)),
      false,
      "centripetal",
    );
    const k = (points.length - 1) * steps;
    const { normals, binormals } = path.computeFrenetFrames(k, false);
    const base = this.points.length / 3,
      v = new T.Vector3();
    for (let j = 0; j <= k; j++) {
      const a = path.getPointAt(j / k);
      const row = j / steps,
        first = Math.floor(row);
      const r =
        typeof radius === "number"
          ? radius
          : T.MathUtils.lerp(
              radius[first],
              radius[Math.min(radius.length - 1, first + 1)],
              row - first,
            );
      for (let i = 0; i < n; i++) {
        const u = (i * TAU) / n;
        v.copy(a)
          .addScaledVector(normals[j], Math.cos(u) * r)
          .addScaledVector(binormals[j], Math.sin(u) * r);
        this.vertex(v, typeof pigment === "number" ? pigment : pigment(row, u));
      }
    }
    this.connect(base, k + 1, n, true);
  }
  mesh(name: string, finish: T.MeshStandardMaterial) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    if (finish.map) g.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    // Coincident UVs along a cut need a common smoothed lighting normal.
    const a = new T.Vector3(),
      b = new T.Vector3(),
      normal = g.getAttribute("normal");
    for (let i = 0; i < this.seams.length; i += 2) {
      const l = this.seams[i],
        r = this.seams[i + 1];
      a.fromBufferAttribute(normal, l).add(b.fromBufferAttribute(normal, r)).normalize();
      normal.setXYZ(l, a.x, a.y, a.z);
      normal.setXYZ(r, a.x, a.y, a.z);
    }
    const m = new T.Mesh(g, finish);
    m.name = name;
    m.receiveShadow = true;
    return m;
  }
}

// The steering hub has local +X to the right, +Y away from the driver
// and +Z up the face. The measured grip section is centred on Y=18 mm.
// Construct the right hand in that basis. The left uses the mirrored mesh.
function racingGlove(textile: T.MeshStandardMaterial) {
  const g = new Panels();
  g.loft(
    [
      [-92, 212, -40, 3, 4],
      [-80, 210, -35, 26, 29],
      [-63, 206, -28, 34, 35],
      [-50, 201, -19, 34, 37],
      [-41, 198, -12, 33, 41],
      [-35, 196, -6, 31, 43],
      [-27, 193, -1, 31, 46],
      [-17, 191, 6, 31, 47],
      [-9, 194, 11, 27, 48],
      [-2, 198, 13, 21, 46],
      [6, 200, 14, 16, 43],
      [16, 201, 17, 11, 39],
      [22, 204, 19, 2, 4],
    ],
    (j, u) =>
      j < 3 ? graphite : Math.cos(u) < -0.48 ? grip : Math.cos(u) > 0.37 ? cobalt : graphite,
    28,
    2.9,
    textile.map ? "palm" : undefined,
  );
  // The palm stays open around the rim. The inner pads curl over the far
  // side, with a shorter little finger and staggered knuckle positions.
  for (let i = 0; i < 4; i++) {
    const x = [154, 162, 165, 166][i],
      z = [51, 28, 5, -16][i];
    const size = [1, 1.03, 0.98, 0.9][i];
    g.sweep(
      [
        [x + 28, -6, z - 5],
        [x + 33, 8, z - 1],
        [x + 32, 25, z + 1],
        [x + 24, 40, z + 1],
        [x + 9, 48, z],
        [x - 5, 46, z - 1],
        [x - 14, 37, z - 2],
        [x - 14, 33, z - 2],
      ],
      [10, 12.4, 11.3, 11.8, 11.3, 10.7, 8, 1].map((k) => k * size),
      (row) =>
        row < 1.9 ? graphite : row < 2.24 ? chalk : row < 3.1 ? ember : row < 5.5 ? graphite : seam,
      10,
      3,
    );
    g.sweep(
      [
        [x + 26, -8, z + 3],
        [x + 37, 6, z + 6],
        [x + 38, 23, z + 6],
        [x + 30, 37, z + 6],
      ],
      1.25,
      seam,
      5,
      2,
    );
  }
  // Thenar pad and opposing thumb, fitted above the carbon spoke.
  g.sweep(
    [
      [189, -50, -9],
      [174, -34, 15],
      [159, -25, 32],
      [148, -19, 47],
      [139, -14, 57],
      [132, -3, 61],
      [129, 7, 60],
      [129, 13, 59],
      [130, 15, 59],
    ],
    [14, 21, 19, 16, 14, 13, 11, 7, 1],
    (j, u) => (j < 2 ? graphite : j > 4.5 && Math.cos(u) > 0.4 ? grip : cobalt),
    14,
    3,
  );
  g.sweep(
    [
      [182, -47, 10],
      [168, -42, 24],
      [151, -35, 43],
      [142, -31, 53],
      [131, -23, 64],
      [122, -9, 66],
    ],
    1.24,
    ember,
  );
  g.sweep(
    [
      [174, -53, 2],
      [161, -39, 17],
      [146, -29, 29],
      [134, -21, 43],
      [127, -15, 55],
    ],
    0.68,
    seam,
  );
  // Orange backhand insert, sewn edge and two short reflective stripes.
  g.sweep(
    [
      [215, -48, -45],
      [221, -43, -29],
      [225, -38, -8],
      [222, -32, 9],
      [214, -24, 29],
      [203, -17, 45],
    ],
    [1.2, 5.2, 5.5, 5.6, 4.2, 0.8],
    ember,
    8,
    4,
  );
  g.sweep(
    [
      [225, -39, -38],
      [230, -36, -18],
      [228, -27, 6],
      [218, -19, 26],
      [207, -15, 40],
    ],
    1.42,
    chalk,
  );
  g.sweep(
    [
      [223, -32, -39],
      [225, -24, -20],
      [226, -16, 0],
      [217, -9, 26],
      [205, -7, 40],
    ],
    1.1,
    seam,
  );
  g.sweep(
    [
      [189, -39, 30],
      [192, -32, 40],
      [188, -25, 48],
      [180, -16, 54],
      [174, -10, 59],
    ],
    [1.3, 3.5, 4.1, 4.3, 1],
    ember,
  );
  g.sweep(
    [
      [195, -37, 36],
      [194, -28, 45],
      [189, -20, 51],
      [182, -14, 56],
    ],
    1.72,
    chalk,
  );
  return g.mesh("HX-06 · fitted glove", textile);
}

function gauntlet(textile: T.MeshStandardMaterial) {
  // Profile runs from elbow to wrist. The gauntlet covers the end of the
  // suit, so that it remains tucked inside the glove during a correction.
  const g = new Panels();
  g.loft(
    [
      [-41, 0, 0, 2, 2],
      [-26, 0, 0, 45, 44],
      [-2, 0, 0, 54, 54],
      [34, 0, 0, 54, 57],
      [43, 0, 0, 49, 51],
      [53, 0, 0, 56, 56],
      [68, 0, 0, 49, 53],
      [82, 0, 0, 54, 56],
      [97, 0, 0, 49, 53],
      [119, 0, 0, 50, 52],
      [126, 0, 0, 45, 48],
      [134, 0, 0, 48, 51],
      [157, 0, 0, 42, 46],
      [171, 0, 0, 44, 46],
      [186, 0, 0, 38, 41],
      [196, 0, 0, 35, 39],
    ],
    (j, u) => (Math.abs(Math.cos(u - 0.35)) < 0.082 ? seam : j < 5 ? graphite : cobalt),
    28,
    4.4,
  );
  g.loft(
    [
      [129, 0, 0, 47, 51],
      [132, 0, 0, 53, 57],
      [135, 0, 0, 54, 58],
      [138, 0, 0, 53, 57],
      [148, 0, 0, 51, 54],
      [173, 0, 0, 45, 49],
      [183, 0, 0, 45, 48],
      [191, 0, 0, 43, 46],
      [201, 0, 0, 41, 44],
      [205, 0, 0, 39, 43],
      [208, 0, 0, 41, 44],
      [213, 0, 0, 41, 44],
      [215, 0, 0, 39, 43],
      [217, 0, 0, 39, 43],
      [221, 0, 0, 38, 42],
      [224, 0, 0, 39, 42],
      [227, 0, 0, 39, 42],
      [230, 0, 0, 37, 40],
      [235, 0, 0, 37, 39],
      [244, 0, 0, 35, 38],
      [253, 0, 0, 33, 38],
      [263, 0, 0, 34, 37],
      [272, 0, 0, 32, 35],
      [283, 0, 0, 24, 28],
      [287, 0, 0, 7, 9],
    ],
    (j, u) => {
      if (j < 2 || j === 6 || j === 17 || j === 20) return grip;
      if (j === 3 || j === 13 || j === 14) return chalk;
      if (j === 2 || (j >= 8 && j <= 11)) return ember;
      if (j >= 17) return graphite;
      return Math.abs(Math.sin(u + 0.24)) < 0.42 ? cobalt : seam;
    },
    36,
    2.13,
    textile.map ? "cuff" : undefined,
  );
  // Parallel seams at the outer edges of the extended cuff.
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5 + 0.18;
    const points: Point[] = [];
    for (const [y, r] of [
      [135, 57],
      [148, 54],
      [161, 51],
      [176, 48],
      [193, 45],
    ]) {
      points.push([Math.cos(a) * (r - 2), y, Math.sin(a) * (r + 1)]);
    }
    g.sweep(points, 0.85, graphite, 5);
  }
  return g.mesh("HX-06 · gauntlet", textile);
}

function jacket(textile: T.MeshStandardMaterial) {
  const cloth = new Panels();
  cloth.loft(
    [
      [-274, 0, 5, 163, 127],
      [-207, 0, 5, 173, 124],
      [-92, 0, -2, 172, 129],
      [-29, 0, -4, 203, 128],
      [6, 0, 1, 215, 110],
      [35, 0, 8, 188, 95],
      [54, 0, 9, 123, 80],
      [64, 0, 8, 97, 81],
      [85, 0, 11, 91, 83],
    ],
    (j, u) => (j > 6 ? seam : Math.abs(Math.sin(u)) < 0.41 ? cobalt : graphite),
    30,
    3.2,
  );
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++)
      cloth.sweep(
        [
          [side * 106 + i * 9, 39, 70],
          [side * 119 + i * 9, 53, -21],
          [side * 119 + i * 9, 27, -78],
          [side * 110 + i * 9, 0, -96],
          [side * 98 + i * 9, -68, -117],
          [side * 64 + i * 9, -161, -132],
          [side * 40 + i * 9, -213, -126],
        ],
        6,
        Math.abs(i) === 2 ? 0x8f2014 : ember,
      );
  }
  const vest = cloth.mesh("HX-06 · suit and harness", textile);
  vest.position.set(-0.346, 0.829, 0.129);
  const upper = new Panels();
  upper.loft(
    [
      [-35, 0, 0, 5, 5],
      [-16, 0, 0, 48, 45],
      [4, 0, 0, 70, 71],
      [40, 0, 0, 69, 69],
      [62, 0, 0, 65, 64],
      [71, 0, 0, 65, 64],
      [77, 0, 0, 66, 65],
      [87, 0, 0, 64, 64],
      [94, 0, 0, 64, 66],
      [128, 0, 0, 63, 63],
      [149, 0, 0, 59, 60],
      [172, 0, 0, 64, 63],
      [184, 0, 0, 57, 58],
      [197, 0, 0, 61, 61],
      [226, 0, 0, 55, 57],
      [248, 0, 0, 61, 59],
      [266, 0, 0, 57, 56],
      [284, 0, 0, 54, 53],
      [309, 0, 0, 37, 37],
      [321, 0, 0, 2, 3],
    ],
    (j) => (j === 6 || j === 7 ? ember : j === 8 ? chalk : j < 8 ? cobalt : graphite),
    23,
    3,
  );
  return { vest, arm: upper.mesh("HX-06 · sleeve", textile) };
}

function helmet() {
  const shell = new Panels();
  // Visor opening, lower air dam, chin bar, crown and floating rear lip.
  shell.loft(
    [
      [-141, 0, 18, 82, 87],
      [-137, 0, 9, 105, 121],
      [-129, 0, -8, 116, 157],
      [-113, 0, -19, 122, 173],
      [-106, 0, -21, 125, 174],
      [-97, 0, -18, 127, 173],
      [-64, 0, -12, 133, 170],
      [-54, 0, -8, 138, 168],
      [-41, 0, -1, 139, 163],
      [-35, 0, 0, 141, 162],
      [-14, 0, 1, 143, 161],
      [10, 0, 3, 142, 160],
      [39, 0, 4, 139, 159],
      [59, 0, 7, 136, 155],
      [73, 0, 8, 132, 151],
      [92, 0, 10, 122, 136],
      [109, 0, 12, 107, 119],
      [127, 0, 12, 86, 96],
      [142, 0, 12, 58, 62],
      [151, 0, 12, 27, 31],
      [153, 0, 12, 0, 0],
    ],
    (j, a) => {
      if (j <= 3 || j === 9 || j === 13) return graphite;
      const chevron = Math.sin(a * 2 + 0.64 + 0.17 * j);
      if (j < 8) return j === 6 ? ember : chalk;
      if (j >= 10 && j <= 12 && Math.sin(a) < -0.12) return 0x091c27;
      if (j === 14) return paint;
      if (j > 14 && chevron < -0.33) return chevron < -0.8 ? graphite : ember;
      if (j === 11) return 0xc43518;
      return 0xf0ebe1;
    },
    52,
  );
  for (const s of [-1, 1]) {
    shell.sweep(
      [
        [s * 134, 5, -27],
        [s * 143, 5, -27],
        [s * 146, 5, -27],
        [s * 146.3, 5, -27],
        [s * 146.8, 5, -27],
      ],
      [21, 21, 16, 8, 0.5],
      (j) => (j < 1 ? rubber : j < 2 ? paint : seam),
      18,
    );
    shell.sweep(
      [
        [s * 75, 96, 120],
        [s * 68, 90, 154],
        [s * 56, 80, 159],
      ],
      6,
      cobalt,
    );
  }
  const head = shell.mesh(
    "HX-06 · full face helmet",
    new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.22, roughness: 0.26 }),
  );
  head.position.set(-0.346, 1.004, 0.13);
  return head;
}

export function makeRacingCrew(body: T.Group) {
  const textile = new T.MeshStandardMaterial({
    vertexColors: true,
    map: glovePrint(),
    metalness: 0.022,
    roughness: 0.78,
  });
  const glove = racingGlove(textile),
    sleeve = gauntlet(textile);
  const { vest, arm } = jacket(textile),
    head = helmet();
  body.add(vest, head);
  // Upper arm and forearm meet at an elbow constrained by a pole vector.
  // The steering hub drives the hand pose, independent of the camera.
  const direction = new T.Vector3(),
    normal = new T.Vector3(),
    along = vector(0, 1, 0);
  const sides = [-1, 1].map((side) => {
    const hand = side < 0 ? glove.clone() : glove;
    hand.scale.x = side;
    const fore = side < 0 ? sleeve.clone() : sleeve;
    const upper = side < 0 ? arm.clone() : arm;
    const anchor = vector(-0.346 + side * 0.183, 0.836, 0.126),
      shoulder = anchor.clone();
    const wrist = vector(side * 0.208, -0.069, -0.024);
    const elbow = new T.Vector3(),
      end = new T.Vector3();
    body.add(upper, fore);
    return { hand, fore, upper, side, anchor, shoulder, wrist, elbow, end };
  });
  const U = 0.287,
    L = 0.26;
  return {
    mount(wheel: T.Object3D) {
      for (const s of sides) wheel.add(s.hand);
    },
    update(f: WorldFrame, inside: boolean, wheel?: T.Object3D) {
      head.visible = vest.visible = !inside;
      head.rotation.set(
        -0.065 + 0.027 * f.longitudinal,
        -0.52 * f.steering,
        -f.suspensionRoll * 1.7,
        "YXZ",
      );
      head.position.x = -0.346 + 0.013 * Math.tanh(f.lateral * 0.19);
      head.position.z = 0.137 + 0.0027 * f.longitudinal;
      for (const { side, upper, fore, anchor, shoulder, wrist, end, elbow } of sides) {
        upper.visible = !inside;
        if (wheel) {
          // The released car's steering node lives at the root of the sprung assembly.
          end.copy(wrist).applyQuaternion(wheel.quaternion).add(wheel.position);
        } else end.set(-0.346 + side * 0.186, 0.79, -0.271);
        direction.subVectors(end, anchor);
        const span = Math.max(0.001, direction.length());
        direction.multiplyScalar(1 / span);
        // Protract the shoulder for the far hand. The longest reach in
        // the wheel envelope is 580 mm, with less than 48 mm protraction.
        const shift = Math.max(0, span - 0.49) * 0.53;
        shoulder.copy(anchor).addScaledVector(direction, shift);
        const d = span - shift;
        const a = T.MathUtils.clamp((U * U - L * L + d * d) / (2 * d), 0, U);
        const h = Math.sqrt(Math.max(0, U * U - a * a));
        normal.set(side * 0.37, -1, 0.11);
        normal.addScaledVector(direction, -normal.dot(direction)).normalize();
        elbow.copy(shoulder).addScaledVector(direction, a).addScaledVector(normal, h);
        upper.position.copy(shoulder);
        upper.quaternion.setFromUnitVectors(
          along,
          direction.subVectors(elbow, shoulder).normalize(),
        );
        fore.position.copy(elbow);
        direction.subVectors(end, elbow);
        fore.quaternion.setFromUnitVectors(along, direction.normalize());
      }
    },
  };
}
