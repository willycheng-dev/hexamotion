import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { barrelMark, dressAlloy } from "./alloy";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { anchors, actuatorDimensions, type Geometry } from "./kinematics";
import {
  braceStory,
  carriages,
  chuck,
  footBoard,
  roofPlate,
  shaker,
  trackBase,
} from "./payload-bench";
import { Parts } from "./payload-parts";
import {
  marineScope,
  cameraHead,
  dockCollar,
  secondaryMirror,
  opticalTable,
} from "./payload-optics";
import { seatAssembly } from "./payload-seats";
import { plate } from "./base-casting";
import { actuatorMount, actuatorOrientation } from "./actuator-mount";

const TAU = Math.PI * 2;
const polar = (r: number, a: number, z = 0) => new T.Vector3(r * Math.cos(a), r * Math.sin(a), z);
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const alloy = "#a3acb1",
  bright = "#d9dede",
  graphite = "#303641",
  iron = "#555e64";
const seal = "#181c20",
  orange = "#ed591c",
  inset = "#272c30",
  ceramic = "#d6d4c9";
export type Finish =
  | "machined"
  | "polished"
  | "coated"
  | "rubber"
  | "satin"
  | "fabric"
  | "lens"
  | "mirror";
const finishSettings: Record<Finish, [number, number]> = {
  machined: [0.87, 0.29],
  polished: [0.94, 0.145],
  coated: [0.57, 0.41],
  rubber: [0.05, 0.64],
  fabric: [0.015, 0.8],
  lens: [0.34, 0.108],
  mirror: [0.97, 0.104],
  satin: [0.76, 0.56],
};

// Parallel finishing passes on the base casting. Map in local metres so a
// change of camera or platform pose never makes the grain swim across the part.
function brushedFinish(geometry: T.BufferGeometry) {
  const pos = geometry.getAttribute("position");
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / 0.48;
    uv[i * 2 + 1] = (pos.getY(i) + pos.getZ(i)) / 0.48;
  }
  geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
  const n = 512;
  const pixels = new Uint8Array(n * n * 4);
  let seed = 6061;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < n; y++) {
    const grain = 192 + rand() * 47;
    let streak = 0;
    for (let x = 0; x < n; x++) {
      streak = streak * 0.94 + (rand() - 0.5) * 8;
      const i = (y * n + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.min(255, grain + streak + rand() * 6);
      pixels[i + 3] = 255;
    }
  }
  const texture = new T.DataTexture(pixels, n, n);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// Pack each rigid subassembly together except its UV-mapped panels. Geometry stays
// in metres, in the local frame of the corresponding physical component.
export type Primitive =
  | { kind: "ball"; center: T.Vector3; size: number }
  | { kind: "cylinder"; center: T.Vector3; rotation: T.Quaternion; radius: number; height: number }
  | { kind: "box"; center: T.Vector3; rotation: T.Quaternion; half: T.Vector3; radius: number };
export type ContactCloud = Float32Array & { primitive?: Primitive };

export class Batch {
  get colliding() {
    return this.collisionParts !== undefined;
  }
  bins = new Map<Finish, T.BufferGeometry[]>();
  constructor(private readonly collisionParts?: ContactCloud[]) {}
  solid(primitive: Primitive) {
    const cloud = this.collisionParts?.at(-1);
    if (cloud) cloud.primitive = primitive;
  }
  add(
    geo: T.BufferGeometry,
    color: string,
    finish: Finish = "machined",
    p = vec(),
    rot = new T.Euler(),
  ) {
    geo.rotateX(rot.x).rotateY(rot.y).rotateZ(rot.z).translate(p.x, p.y, p.z);
    if (this.collisionParts) {
      collectHullParts(geo, this.collisionParts);
      geo.dispose();
      return;
    }
    if (geo.index) {
      const raw = geo;
      geo = raw.toNonIndexed();
      raw.dispose();
    }
    geo.deleteAttribute("uv");
    const c = new T.Color(color);
    const colors = new Float32Array(geo.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = c.r;
      colors[i + 1] = c.g;
      colors[i + 2] = c.b;
    }
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    const bin = this.bins.get(finish) ?? [];
    bin.push(geo);
    this.bins.set(finish, bin);
  }
  cylinder(
    r: number,
    h: number,
    p: T.Vector3,
    color: string,
    finish: Finish = "machined",
    segments = 32,
    rTop = r,
  ) {
    this.add(new T.CylinderGeometry(rTop, r, h, segments).rotateX(Math.PI / 2), color, finish, p);
  }
  box(
    w: number,
    d: number,
    h: number,
    p: T.Vector3,
    color: string,
    finish: Finish = "machined",
    az = 0,
  ) {
    const size = Math.min(w, d, h);
    const geometry =
      size >= 0.005 && !this.collisionParts
        ? new RoundedBoxGeometry(w, d, h, 1, Math.min(0.0018, size * 0.17))
        : new T.BoxGeometry(w, d, h);
    this.add(geometry, color, finish, p, new T.Euler(0, 0, az));
  }
  rod(
    a: T.Vector3,
    b: T.Vector3,
    r: number,
    color: string,
    finish: Finish = "machined",
    sides = 18,
  ) {
    const d = b.clone().sub(a),
      q = new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), d.clone().normalize());
    this.add(
      new T.CylinderGeometry(r, r, d.length(), sides).applyQuaternion(q),
      color,
      finish,
      a.clone().lerp(b, 0.5),
    );
  }
  hose(points: T.Vector3[], radius: number, color: string, finish: Finish = "rubber") {
    this.add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points, false, "centripetal"),
        32,
        radius,
        8,
        false,
      ),
      color,
      finish,
    );
  }
  torus(
    r: number,
    t: number,
    p: T.Vector3,
    color: string,
    finish: Finish = "machined",
    segments = 64,
  ) {
    this.add(new T.TorusGeometry(r, t, 6, segments), color, finish, p);
  }
  turn(profile: number[][], color: string, finish: Finish = "machined", at = vec(), segments = 40) {
    const vertices = profile.map(([x, z]) => new T.Vector2(x, z));
    this.add(new T.LatheGeometry(vertices, segments).rotateX(Math.PI / 2), color, finish, at);
  }
  bolt(p: T.Vector3, r = 0.007) {
    const first = this.collisionParts?.length ?? 0;
    this.cylinder(r * 1.3, r * 0.12, p, inset, "rubber", 20);
    this.cylinder(r * 1.16, r * 0.18, p.clone().add(vec(0, 0, r * 0.12)), iron, "machined", 24);
    const head = [
      [1, 0.18],
      [1, 0.43],
      [0.92, 0.55],
      [0.5, 0.55],
      [0.45, 0.47],
    ].map((row) => row.map((v) => v * r));
    if (this.collisionParts) {
      // The through-bore algorithm is for open rings and dishes. Here a
      // stainless head is clamped flush against two thin washers. No loose
      // part can enter the socket (<4 mm across) or separate the washers.
      // Use their joint convex support, retaining the actual head bevel.
      const crown = new T.LatheGeometry(
        head.map(([x, z]) => new T.Vector2(x, z)),
        24,
      )
        .rotateX(Math.PI / 2)
        .translate(p.x, p.y, p.z);
      const cap = crown.getAttribute("position").array;
      const supports = this.collisionParts.splice(first);
      const shape = new Float32Array(
        supports.reduce((sum, array) => sum + array.length, cap.length),
      );
      let offset = 0;
      for (const points of supports) {
        shape.set(points, offset);
        offset += points.length;
      }
      shape.set(cap, offset);
      this.collisionParts.push(shape);
      crown.dispose();
      return;
    }
    this.turn(head, bright, "machined", p, 24);
    this.cylinder(r * 0.51, r * 0.06, p.clone().add(vec(0, 0, r * 0.44)), seal, "rubber", 16);
    this.cylinder(r * 0.43, r * 0.018, p.clone().add(vec(0, 0, r * 0.49)), "#090b0f", "coated", 6);
  }
  finish(name: string) {
    return this.pattern(name)();
  }
  /** Bake vertex data once per rebuild. Keep transforms and the load/cutaway
   * materials local to each part. The material factory reinstalls the CNC
   * shader hooks that Three's material.clone() would discard. */
  pattern(name: string) {
    const surfaces: Array<() => T.Mesh> = [];
    const merged: T.BufferGeometry[] = [];
    const turning = name === "servo housing" || name === "rod bearing";
    for (const [finish, bucket] of this.bins) {
      const [metalness, roughness] = finishSettings[finish];
      if (finish === "satin") {
        const geo = mergeGeometries(bucket)!;
        bucket.forEach((g) => g.dispose());
        surfaces.push(() => {
          const map = brushedFinish(geo);
          const m = new T.Mesh(
            geo,
            dressAlloy(
              new T.MeshStandardMaterial({
                vertexColors: true,
                metalness,
                roughness,
                map,
                roughnessMap: map,
              }),
              turning,
            ),
          );
          m.name = finish;
          m.castShadow = m.receiveShadow = true;
          return m;
        });
        continue;
      }
      const stock = new Uint16Array([
        Math.round(metalness * 65535),
        Math.round(roughness * 65535),
        finish === "rubber" || finish === "mirror"
          ? 0
          : finish === "fabric"
            ? 16384
            : finish === "lens"
              ? 40960
              : 65535,
        Math.round(65535 * (finish === "coated" ? 1 : finish === "machined" ? 0.58 : 0)),
      ]);
      for (const g of bucket) {
        const values = new Uint16Array(g.getAttribute("position").count * 4);
        for (let i = 0; i < values.length; i += 4) values.set(stock, i);
        g.setAttribute("stockFinish", new T.Uint16BufferAttribute(values, 4, true));
        merged.push(g);
      }
    }
    if (merged.length) {
      const geo = mergeGeometries(merged)!;
      merged.forEach((g) => g.dispose());
      surfaces.push(() => {
        const m = new T.Mesh(
          geo,
          dressAlloy(new T.MeshStandardMaterial({ vertexColors: true }), turning, false, true),
        );
        m.name = "alloys";
        m.castShadow = m.receiveShadow = true;
        return m;
      });
    }
    return () => {
      const group = new T.Group();
      group.name = name;
      for (const surface of surfaces) group.add(surface());
      return group;
    };
  }
}

/** Partition non-convex rings and the dish into closed angular sectors, preserving the centre openings. */
function collectHullParts(geometry: T.BufferGeometry, parts: Float32Array[]) {
  const pos = geometry.getAttribute("position");
  const sectorPoints = (
    start: number,
    end: number,
    indices: number[],
    vertex: (i: number, j: number) => number,
  ) => {
    const points = [];
    for (let i = start; i <= end; i++)
      for (const j of indices) {
        const p = vertex(i, j);
        points.push(pos.getX(p), pos.getY(p), pos.getZ(p));
      }
    parts.push(new Float32Array(points));
  };
  if (geometry instanceof T.TorusGeometry) {
    const { tubularSegments: s, radialSegments: n } = geometry.parameters;
    const row = Array.from({ length: n + 1 }, (_, i) => i);
    for (let k = 0; k < 16; k++)
      sectorPoints(
        Math.floor((k * s) / 16),
        Math.floor(((k + 1) * s) / 16),
        row,
        (i, j) => j * (s + 1) + i,
      );
  } else if (geometry instanceof T.LatheGeometry) {
    const { segments: s, points } = geometry.parameters,
      n = points.length;
    for (let k = 0; k < 16; k++)
      for (let j = 0; j < n / 2 - 1; j++) {
        sectorPoints(
          Math.floor((k * s) / 16),
          Math.floor(((k + 1) * s) / 16),
          [j, j + 1, n - 2 - j, n - 1 - j],
          (i, j) => i * n + j,
        );
      }
  } else {
    const points = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) points.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
    parts.push(points);
  }
}
function makeLabel(text: string, w: number, h: number, inverse = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = inverse ? "#d4d6cd" : "#25292c";
  ctx.fillRect(0, 0, 768, 160);
  ctx.fillStyle = "#f56828";
  ctx.fillRect(15, 15, 14, 130);
  ctx.fillStyle = inverse ? "#202326" : "#eae9de";
  ctx.font = "bold 78px Arial";
  ctx.fillText(text, 54, 91);
  ctx.font = "24px monospace";
  ctx.fillText("HEXAMOTION   /   SIX AXIS", 56, 132);
  for (let i = 0; i < 27; i++) {
    const bw = i % 4 === 0 ? 3 : 6;
    ctx.fillRect(615 + i * 4.3, 29, bw, 68);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const plane = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshStandardMaterial({
      map,
      roughness: 0.5,
      metalness: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  plane.name = "identification plate";
  return plane;
}
function rotaryFace(radius: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d")!,
    c = 512;
  ctx.fillStyle = "#20252b";
  ctx.fillRect(0, 0, 1024, 1024);
  // Deterministic lathe marks, bolt pattern, and engraved angle scale.
  let seed = 261;
  for (let i = 1; i < c; i++) {
    seed = (seed * 16807) % 2147483647;
    ctx.strokeStyle = "rgba(" + (seed % 3 ? "255,255,255" : "0,0,0") + "," + (seed % 8) / 115 + ")";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(c, c, i, 0, TAU);
    ctx.stroke();
  }
  for (const r of [0.32, 0.53, 0.74, 0.83, 0.965]) {
    ctx.lineWidth = r > 0.9 ? 3 : 1.4;
    ctx.strokeStyle = "#778084";
    ctx.beginPath();
    ctx.arc(c, c, c * r, 0, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 120; i++) {
    const a = (i * TAU) / 120,
      from = i % 10 === 0 ? 0.83 : i % 5 === 0 ? 0.875 : 0.91;
    ctx.strokeStyle = i % 30 === 0 ? "#ff7738" : "#b6b7ae";
    ctx.lineWidth = i % 5 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(c + c * from * Math.cos(a), c + c * from * Math.sin(a));
    ctx.lineTo(c + c * 0.937 * Math.cos(a), c + c * 0.937 * Math.sin(a));
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    ctx.fillStyle = "#c4c6c1";
    ctx.font = "20px monospace";
    ctx.textAlign = "center";
    ctx.save();
    ctx.translate(c + c * 0.77 * Math.cos(a), c + c * 0.77 * Math.sin(a));
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(String(i * 30).padStart(3, "0"), 0, 5);
    ctx.restore();
  }
  ctx.strokeStyle = "#c5c9c7";
  ctx.lineWidth = 2;
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    ctx.beginPath();
    ctx.moveTo(c + c * 0.12 * Math.cos(a), c + c * 0.12 * Math.sin(a));
    ctx.lineTo(c + c * 0.27 * Math.cos(a), c + c * 0.27 * Math.sin(a));
    ctx.stroke();
  }
  ctx.fillStyle = "#ec773c";
  ctx.beginPath();
  ctx.arc(c, c, 5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#c7c9c3";
  ctx.textAlign = "center";
  ctx.font = "bold italic 34px Arial";
  ctx.fillText("HX–06", c, c * 1.701);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.Mesh(
    new T.CircleGeometry(radius, 96),
    new T.MeshStandardMaterial({ map, roughness: 0.51, metalness: 0.36, envMapIntensity: 0.31 }),
  );
}
function addClevis(top: Batch, a0: T.Vector3) {
  top.cylinder(0.03, 0.012, a0.clone().setZ(-0.016), iron, "machined", 32);
  const az = Math.atan2(a0.y, a0.x),
    tangent = vec(-Math.sin(az), Math.cos(az));
  for (const sign of [-1, 1]) {
    const seat = a0.clone().addScaledVector(tangent, 0.02 * sign);
    top.box(0.034, 0.008, 0.023, seat.clone().setZ(-0.014), graphite, "coated", az);
    top.rod(
      seat.clone().addScaledVector(tangent, -0.005),
      seat.clone().addScaledVector(tangent, 0.005),
      0.012,
      alloy,
      "machined",
      20,
    );
  }
  // The through-pin is clamped in the platen clevis; the spherical rod
  // bearing can swing around the pin without turning it with the piston.
  top.rod(
    a0.clone().addScaledVector(tangent, -0.027),
    a0.clone().addScaledVector(tangent, 0.027),
    0.0105,
    bright,
    "polished",
    18,
  );
  for (const side of [-1, 1]) {
    top.rod(
      a0.clone().addScaledVector(tangent, side * 0.027),
      a0.clone().addScaledVector(tangent, side * 0.0285),
      0.0078,
      iron,
      "machined",
      20,
    );
    top.rod(
      a0.clone().addScaledVector(tangent, side * 0.0285),
      a0.clone().addScaledVector(tangent, side * 0.0291),
      0.0041,
      seal,
      "rubber",
      6,
    );
  }
}
export function makeClevisSet(g: Geometry) {
  const set = new Batch();
  for (const at of anchors(g).top) addClevis(set, at);
  return set.finish("Maze platen clevis set");
}

export function makePlates(g: Geometry) {
  const { base: baseAnchors, top: topAnchors } = anchors(g);
  const base = new Batch(),
    top = new Batch();
  const R = g.baseRadius + 0.072,
    r = g.topRadius + 0.043;
  base.add(plate(R - 0.007, -0.046, 0.015, 0, 0.002, true), graphite, "coated");
  base.add(plate(R, -0.031, 0.061, 0, 0.0035, true), graphite, "coated");
  base.add(plate(R - 0.002, 0.027, 0.008, 0, 0.001, true), "#525b65", "satin");
  // Socket-head screws, adjustable feet, elastomer isolators, and clevis pin bearings.
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6,
      p = polar(R * 0.83, a, -0.061);
    base.cylinder(0.042, 0.022, p, seal, "rubber");
    base.cylinder(0.035, 0.009, p.clone().add(vec(0, 0, 0.012)), alloy, "machined");
    base.cylinder(0.022, 0.013, p.clone().add(vec(0, 0, 0.021)), iron, "machined", 6);
    base.bolt(polar(R * 0.88, a, 0.035), 0.009);
    for (const offset of [-0.15, 0.15]) base.bolt(polar(R * 0.84, a + offset, 0.035), 0.0048);
    const b = baseAnchors[i],
      az = Math.atan2(b.y, b.x),
      t = vec(-Math.sin(az), Math.cos(az));
    base.cylinder(0.038, 0.004, vec(b.x, b.y, 0.036), seal, "rubber", 40);
    base.turn(
      [
        [0.037, 0.038],
        [0.037, 0.042],
        [0.034, 0.044],
        [0.011, 0.044],
      ],
      iron,
      "machined",
      vec(b.x, b.y, 0),
    );
    for (const sign of [-1, 1]) {
      const normal = vec(Math.cos(az), Math.sin(az), 0);
      const bearing = (d: number) => b.clone().addScaledVector(t, d * sign);
      base.rod(bearing(0.0305), bearing(0.0323), 0.017, graphite, "coated", 32);
      base.rod(bearing(0.032), bearing(0.034), 0.0149, "#ce7833", "machined", 28);
      base.rod(bearing(0.034), bearing(0.036), 0.0142, iron, "machined", 28);
      base.rod(bearing(0.036), bearing(0.037), 0.0103, alloy, "machined", 22);
      base.rod(bearing(0.037), bearing(0.0374), 0.0062, seal, "rubber", 6);
      base.bolt(
        b
          .clone()
          .addScaledVector(normal, sign * 0.027)
          .setZ(0.0442),
        0.0043,
      );
    }
    for (const sign of [-1, 1]) {
      const at = b.clone().addScaledVector(t, sign * 0.023);
      base.box(0.045, 0.012, 0.036, at.clone().setZ(0.058), graphite, "coated", az);
      base.rod(
        at.clone().addScaledVector(t, -0.007),
        at.clone().addScaledVector(t, 0.007),
        0.021,
        iron,
        "machined",
        32,
      );
    }
    base.rod(
      b.clone().addScaledVector(t, -0.035),
      b.clone().addScaledVector(t, 0.035),
      0.0128,
      bright,
      "polished",
    );
    const plug = actuatorMount(b).cableSocket;
    const bay = Math.atan2(plug.y, plug.x);
    const radial = vec(Math.cos(bay), Math.sin(bay), 0);
    const box = (offset: number, z: number, side = 0) =>
      plug
        .clone()
        .addScaledVector(radial, offset)
        .addScaledVector(vec(-radial.y, radial.x, 0), side)
        .setZ(z);
    base.box(0.106, 0.043, 0.005, box(0, 0.0374), seal, "rubber", bay);
    base.box(0.105, 0.042, 0.005, box(0, 0.0415), iron, "machined", bay);
    base.box(0.081, 0.038, 0.034, box(0, 0.061), graphite, "coated", bay);
    base.box(0.084, 0.039, 0.003, box(0, 0.078), iron, "machined", bay);
    // Recessed channel index, cover split and socket relief. All of the
    // marks share the two existing batches on the casting.
    for (const side of [-1, 1]) {
      base.box(0.08, 0.0008, 0.0013, box(0, 0.0749, side * 0.019), seal, "rubber", bay);
      base.box(0.04, 0.00086, 0.0077, box(0, 0.0647, side * 0.0191), seal, "rubber", bay);
      base.box(0.028, 0.00088, 0.0024, box(-0.0034, 0.0648, side * 0.0193), orange, "coated", bay);
      for (const tick of [0, 1])
        base.box(
          0.00165,
          0.00091,
          0.0024,
          box(0.014 + 0.0032 * tick, 0.0648, side * 0.0193),
          ceramic,
          "coated",
          bay,
        );
      for (const mount of [-1, 1]) {
        const at = (d: number) => box(mount * 0.032, 0.061, side * d);
        base.rod(at(0.0187), at(0.02), 0.00249, iron, "machined", 16);
        base.rod(at(0.0199), at(0.02022), 0.00128, seal, "rubber", 6);
      }
    }
    for (const sign of [-1, 1]) {
      base.bolt(box(sign * 0.045, 0.044), 0.0048);
      for (let j = 0; j < 4; j++)
        base.box(
          0.003,
          0.03,
          0.006,
          box(sign * (0.017 + j * 0.0064), 0.082),
          iron,
          "machined",
          bay,
        );
    }
    base.cylinder(0.014, 0.005, box(0, 0.082), seal, "rubber");
    base.cylinder(0.013, 0.007, box(0, 0.087), alloy, "machined", 6);
    base.cylinder(0.01, 0.007, box(0, 0.093), graphite, "coated");
    base.cylinder(0.009, 0.007, box(0, 0.099), orange, "coated");
    base.torus(0.009, 0.00115, box(0, 0.096), seal, "rubber", 20);
    base.torus(0.009, 0.00089, box(0, 0.101), iron, "machined", 24);
    for (let i = 0; i < 3; i++) {
      const start = box(0.049 + i * 0.0026, 0.061),
        end = box(0.0506 + i * 0.0026, 0.061);
      base.rod(start, end, 0.00526, seal, "rubber", 12);
    }
    // Power loom runs along the web from the junction housing to the saddle.
    const g0 = b.clone().multiplyScalar(0.94).setZ(0.047);
    base.hose([g0, g0.clone().setZ(0.062), box(0.066, 0.063), box(0.038, 0.061)], 0.004, seal);
    base.rod(box(0.041, 0.061), box(0.049, 0.061), 0.007, alloy, "machined", 6);
  }
  top.add(plate(r - 0.004, -0.016, 0.01, Math.PI / 6, 0.0018), graphite, "coated");
  top.add(plate(r, -0.006, 0.025, Math.PI / 6, 0.0021), alloy);
  top.add(plate(r - 0.003, 0.017, 0.005, Math.PI / 6, 0.0008), "#84898e", "satin");
  const disc = r * 0.65;
  top.torus(disc * 1.034, 0.00074, vec(0, 0, 0.0222), orange, "coated", 120);
  for (const ratio of [1.06, 1.015]) top.torus(disc * ratio, 0.0008, vec(0, 0, 0.0221), iron);
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6 + Math.PI / 6;
    const a0 = topAnchors[i];
    addClevis(top, a0);
    for (const side of [-1, 1]) {
      const p = polar(r * 0.8, a + side * 0.11, 0.0219);
      top.bolt(p, 0.0058);
    }
    // Recessed threaded ports around the outer work face.
    const port = polar(r * 0.82, a, 0.0221);
    top.cylinder(0.009, 0.0006, port, iron, "machined", 24);
    top.cylinder(0.0068, 0.0007, port.clone().setZ(0.0225), inset, "rubber", 20);
    const smaller = polar(r * 0.76, a + Math.PI / 6, 0.0221);
    top.cylinder(0.006, 0.0006, smaller, graphite, "machined", 24);
  }
  // Optical datum, stainless inspection ring and split rim at the centre bore.
  base.torus(R * 0.244, 0.0017, vec(0, 0, 0.035), iron, "machined", 92);
  base.torus(R * 0.256, 0.00048, vec(0, 0, 0.035), alloy, "polished", 92);
  for (let i = 0; i < 12; i++) base.bolt(polar(R * 0.29, (i * TAU) / 12, 0.035), 0.0039);
  // Dowel-mounted serial plate with a turned rim. Its backing sits flush
  // on the outside flat of the casting, clear of both rolled shoulders.
  const badge = R * Math.cos(Math.PI / 6) + 0.0035;
  base.add(
    new RoundedBoxGeometry(0.169, 0.00153, 0.032, 2, 0.00066),
    alloy,
    "machined",
    vec(0, -badge - 0.00071, -0.002),
  );
  for (const side of [-1, 1]) {
    const at = (d: number) => vec(side * 0.079, -badge - d, -0.002);
    base.rod(at(0.00132), at(0.00198), 0.00321, graphite, "coated", 18);
    base.rod(at(0.00191), at(0.00238), 0.00247, bright, "machined", 18);
    base.rod(at(0.00231), at(0.00243), 0.00113, seal, "coated", 6);
  }
  const lower = base.finish("fixed base assembly"),
    upper = top.finish("moving platen assembly");
  const surface = lower.getObjectByName("satin") as T.Mesh<
    T.BufferGeometry,
    T.MeshStandardMaterial
  >;
  const plateMaterial = surface.material;
  const apply = plateMaterial.onBeforeCompile.bind(plateMaterial);
  plateMaterial.customProgramCacheKey = () => "ao-base";
  plateMaterial.onBeforeCompile = (shader, renderer) => {
    apply(shader, renderer);
    shader.uniforms.pitch = { value: g.baseRadius };
    shader.fragmentShader =
      "uniform float pitch;\n" +
      shader.fragmentShader.replace(
        "#include <aomap_fragment>",
        `
      #include <aomap_fragment>
      float ring=length(milling.xy);
      float a=atan(milling.y,milling.x);
      float sector=(fract(a*.95492966+.5)-.5)*1.04719755;
      float h=abs(fract(.477465*a+.5)-.5)*2.0943951-.20943951;
      vec2 seat=vec2(cos(h),sin(h))*ring-vec2(pitch,0.);
      float side=.5235988-abs(sector);
      vec2 frame=abs(vec2(cos(side),sin(side))*ring-vec2(.68*pitch,0.));
      float gap=max(length(seat)-.035,0.);
      float support=length(max(vec2(0.),frame-vec2(.05,.019)));
      float visibility=(1.-.52*exp(-gap*68.))*(1.-.65*exp(-support*92.));
      reflectedLight.indirectSpecular*=visibility;
      reflectedLight.indirectDiffuse*=visibility;
      reflectedLight.directSpecular*=visibility;
    `,
      );
  };
  const face = rotaryFace(disc);
  face.position.z = 0.0223;
  face.receiveShadow = true;
  upper.add(face);
  const basePlate = makeLabel("HX–06", 0.148, 0.028, true);
  const faceAngle = -Math.PI / 2;
  basePlate.position.copy(polar(badge + 0.00156, faceAngle, -0.002));
  basePlate.quaternion.setFromRotationMatrix(
    new T.Matrix4().makeBasis(vec(1, 0, 0), vec(0, 0, 1), vec(0, -1, 0)),
  );
  lower.add(basePlate);
  const warning = makeLabel("S6 · 240", r * 0.21, r * 0.034);
  warning.position.copy(polar(r * 0.738, -Math.PI / 2, 0.0225));
  upper.add(warning);
  return { lower, upper };
}

export function makeLeg(index: number, geometry: Geometry) {
  return actuatorPattern(geometry)(index);
}

export function actuatorPattern(geometry: Geometry) {
  // The local actuator axis is +Y in the scene, +Z while machining its parts.
  const rigid = new Batch(),
    rodEnd = new Batch();
  rigid.add(new T.SphereGeometry(0.019, 24, 16), alloy, "polished");
  rigid.cylinder(0.018, 0.037, vec(0, 0, 0.028), bright, "polished");
  rigid.cylinder(0.032, 0.026, vec(0, 0, 0.054), graphite, "coated", 24);
  rigid.cylinder(0.031, 0.151, vec(0, 0, 0.143), "#a4a7a5", "machined", 48);
  rigid.turn(
    [
      [0.026, 0.041],
      [0.033, 0.043],
      [0.033, 0.048],
      [0.031, 0.049],
    ],
    iron,
    "machined",
  );
  rigid.turn(
    [
      [0.032, 0.049],
      [0.033, 0.05],
      [0.033, 0.052],
      [0.032, 0.053],
    ],
    orange,
    "coated",
  );
  rigid.turn(
    [
      [0.031, 0.074],
      [0.0319, 0.076],
      [0.0319, 0.079],
      [0.031, 0.08],
    ],
    graphite,
    "coated",
  );
  rigid.turn(
    [
      [0.031, 0.206],
      [0.0319, 0.207],
      [0.0319, 0.211],
      [0.031, 0.212],
    ],
    iron,
    "machined",
  );
  rigid.turn(
    [
      [0.031, 0.217],
      [0.034, 0.219],
      [0.034, 0.222],
      [0.032, 0.224],
    ],
    alloy,
    "machined",
  );
  rigid.turn(
    [
      [0.031, 0.232],
      [0.0338, 0.234],
      [0.0338, 0.237],
      [0.031, 0.239],
    ],
    iron,
    "machined",
  );
  for (let i = 0; i < 3; i++) {
    rigid.cylinder(0.0332, 0.001, vec(0, 0, 0.224 + i * 0.003), seal, "rubber", 38);
  }
  for (const side of [-1, 1]) {
    rigid.box(0.003, 0.026, 0.08, vec(side * 0.0304, 0, 0.147), graphite, "coated");
    for (const z of [0.111, 0.183])
      rigid.rod(vec(side * 0.031, 0, z), vec(side * 0.0328, 0, z), 0.002, alloy, "machined", 6);
  }
  rigid.cylinder(0.033, 0.013, vec(0, 0, 0.07), iron, "machined", 24);
  rigid.cylinder(0.033, 0.023, vec(0, 0, 0.226), graphite, "coated", 32);
  rigid.cylinder(0.031, 0.012, vec(0, 0, 0.243), orange, "coated", 36);
  rigid.cylinder(0.029, 0.014, vec(0, 0, 0.253), bright, "polished", 32, 0.024);
  rigid.cylinder(0.021, 0.004, vec(0, 0, 0.262), seal, "rubber");
  rigid.cylinder(0.019, 0.074, vec(0, 0, 0.299), alloy, "machined", 42);
  rigid.turn(
    [
      [0.019, 0.264],
      [0.021, 0.265],
      [0.021, 0.27],
      [0.019, 0.271],
    ],
    iron,
    "machined",
  );
  rigid.turn(
    [
      [0.019, 0.3225],
      [0.021, 0.324],
      [0.021, 0.329],
      [0.019, 0.33],
    ],
    iron,
    "machined",
  );
  rigid.turn(
    [
      [0.019, 0.338],
      [0.02, 0.342],
      [0.017, 0.345],
      [0.0125, 0.345],
    ],
    bright,
    "polished",
  );
  rigid.torus(0.0201, 0.0009, vec(0, 0, 0.327), orange, "coated", 36);
  // Moulded wiper and dust boot at the rod outlet. Remains attached to barrel.
  rigid.turn(
    [
      [0.0156, 0.343],
      [0.0156, 0.351],
      [0.014, 0.352],
      [0.0129, 0.352],
    ],
    seal,
    "rubber",
    vec(),
    36,
  );
  for (const dz of [0.3455, 0.3477, 0.3499])
    rigid.torus(0.0157, 0.0011, vec(0, 0, dz), "#222a30", "rubber", 28);
  rigid.cylinder(0.02, 0.011, vec(0, 0, 0.337), iron, "machined", 24);
  rigid.cylinder(0.016, 0.003, vec(0, 0, 0.344), seal, "rubber");
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4 + Math.PI / 4;
    rigid.rod(polar(0.031, a, 0.073), polar(0.031, a, 0.225), 0.0023, bright, "polished", 10);
    rigid.cylinder(0.005, 0.006, polar(0.029, a, 0.234), alloy, "machined", 6);
  }
  const a = -Math.PI / 2,
    off = (r: number, h: number) => polar(r, a, h);
  rigid.box(0.022, 0.009, 0.081, off(0.03, 0.145), iron, "coated");
  // The encoder connector and its relief ribs travel with the fixed barrel.
  rigid.rod(off(0.029, 0.092), off(0.05, 0.092), 0.0085, iron, "machined", 6);
  rigid.rod(off(0.048, 0.092), off(0.055, 0.092), 0.007, seal, "rubber");
  for (let i = 0; i < 4; i++)
    rigid.rod(
      off(0.052 + i * 0.0026, 0.092),
      off(0.0538 + i * 0.0026, 0.092),
      0.0077,
      seal,
      "rubber",
      18,
    );
  rigid.rod(off(0.054, 0.092), off(0.064, 0.092), 0.0066, seal, "rubber", 20);
  rigid.rod(off(0.041, 0.092), off(0.044, 0.092), 0.0092, orange, "coated", 24);
  for (let i = 0; i < 6; i++)
    rigid.box(0.016, 0.0015, 0.0018, off(0.035, 0.12 + i * 0.007), ceramic, "coated");
  // Offset servo body, gearbox, and heat-sink fins are rigidly fastened to the sleeve.
  rigid.box(0.043, 0.067, 0.031, vec(0, 0.022, 0.06), iron, "machined");
  rigid.cylinder(0.019, 0.09, vec(0, 0.044, 0.117), graphite, "coated", 12);
  rigid.cylinder(0.022, 0.012, vec(0, 0.044, 0.165), iron, "machined", 16);
  for (let j = 0; j < 8; j++) {
    const a = (j * TAU) / 8;
    rigid.box(
      0.004,
      0.006,
      0.067,
      vec(0.019 * Math.cos(a), 0.044 + 0.019 * Math.sin(a), 0.119),
      inset,
      "coated",
      a,
    );
  }
  rigid.cylinder(0.023, 0.008, vec(0, 0.044, 0.07), orange, "coated", 20);
  rigid.cylinder(0.018, 0.003, vec(0, 0.044, 0.172), graphite, "coated", 28);
  rigid.cylinder(0.011, 0.002, vec(0, 0.044, 0.174), seal, "rubber", 28);
  rigid.cylinder(0.008, 0.001, vec(0, 0.044, 0.1755), iron, "machined", 24);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI * 0.5;
    rigid.bolt(polar(0.014, a, 0.1735).add(vec(0, 0.044, 0)), 0.0021);
  }
  const housing = rigid.pattern("servo housing");
  const { barrel, rod } = actuatorDimensions(geometry.maxLength);
  rodEnd.cylinder(0.018, 0.027, vec(0, 0, -0.025), graphite, "coated", 20);
  rodEnd.cylinder(0.017, 0.007, vec(0, 0, -0.041), bright, "polished", 6);
  rodEnd.add(new T.SphereGeometry(0.02, 24, 16), graphite, "machined");
  rodEnd.cylinder(0.016, 0.003, vec(0, 0, -0.046), iron, "machined", 28);
  rodEnd.torus(0.014, 0.0012, vec(0, 0, -0.047), seal, "rubber", 24);
  const bearing = rodEnd.pattern("rod bearing");
  const shaft = new T.CylinderGeometry(0.013, 0.013, rod, 28);
  return (index: number) => {
    const sleeve = housing();
    if (typeof document !== "undefined") sleeve.add(barrelMark(index));
    sleeve.scale.z = barrel / 0.345;
    sleeve.rotation.x = -Math.PI / 2;
    const end = bearing();
    end.rotation.x = -Math.PI / 2;
    const upper = new T.Group();
    upper.name = "upper";
    upper.add(end);
    const piston = new T.Mesh(
      shaft,
      dressAlloy(
        new T.MeshStandardMaterial({ color: "#dce2e3", metalness: 0.98, roughness: 0.17 }),
        true,
        true,
      ),
    );
    piston.name = "shaft";
    piston.castShadow = true;
    piston.receiveShadow = true;
    const leg = new T.Group();
    leg.name = "Actuator " + (index + 1);
    leg.userData.actuator = index;
    leg.add(sleeve, piston, upper);
    return Object.assign(leg, { sleeve, piston, upper });
  };
}

/** Pose all moving parts from the two measured joint centers, including
 * legacy recordings that have no orientation or contain free sleeve roll. */
export function positionActuator(
  leg: ReturnType<typeof makeLeg>,
  base: T.Vector3,
  top: T.Vector3,
  neutralMount: T.Quaternion,
  foundation: T.Quaternion,
  rodLength: number,
) {
  const direction = top.clone().sub(base);
  const length = direction.length();
  direction.normalize();
  leg.position.copy(base);
  leg.quaternion.copy(actuatorOrientation(neutralMount, foundation, direction));
  leg.piston.position.y = length - rodLength / 2;
  leg.upper.position.y = length;
  return direction;
}

// Use the same dimensional model for visual geometry and fixture contact shapes.
export function buildFixture(id: string, b: Batch) {
  if (["flight", "driving", "rail", "cinema"].includes(id)) {
    seatAssembly(id, b);
  } else if (id === "marine") {
    marineScope(new Parts(b));
  } else if (id === "camera") {
    cameraHead(new Parts(b));
  } else if (id === "optics") {
    secondaryMirror(new Parts(b));
  } else if (id === "docking") {
    dockCollar(new Parts(b));
  } else if (id === "balance") {
    footBoard(new Parts(b));
  } else if (id === "machining") {
    chuck(new Parts(b));
  } else if (id === "photonics") {
    opticalTable(new Parts(b));
  } else if (id === "seismic" || id === "vibration") {
    trackBase(new Parts(b));
    b.box(0.225, 0.142, 0.0135, vec(0, 0, 0.02875), graphite);
    for (const y of [-0.05, 0.05]) {
      b.rod(vec(-0.103, y, 0.042), vec(0.103, y, 0.042), 0.004, bright, "polished");
      for (const x of [-0.105, 0.105]) b.box(0.012, 0.018, 0.019, vec(x, y, 0.038), iron);
    }
  }
}

export function buildMovingSpecimen(id: string, b: Batch) {
  if (id === "seismic" || id === "vibration") {
    carriages(new Parts(b));
    for (const y of [-0.05, 0.05]) b.box(0.049, 0.014, 0.012, vec(0, y, 0.046), graphite, "coated");
  }
  if (id === "seismic") {
    for (let j = 0; j < 4; j++) {
      const z = 0.055 + j * 0.052;
      b.box(0.128, 0.11, 0.008, vec(0, 0, z), alloy);
      if (j < 3) {
        braceStory(new Parts(b), j);
        for (const x of [-0.054, 0.054])
          for (const y of [-0.045, 0.045]) b.box(0.008, 0.009, 0.052, vec(x, y, z + 0.026), iron);
      }
    }
    roofPlate(new Parts(b));
  } else if (id === "vibration") {
    shaker(new Parts(b));
    b.box(0.142, 0.118, 0.01, vec(0, 0, 0.056), iron);
    b.box(0.112, 0.073, 0.08, vec(0, 0, 0.101), ceramic, "coated");
    for (const x of [-0.048, 0.048])
      for (const y of [-0.031, 0.031]) b.bolt(vec(x, y, 0.141), 0.004);
    for (let i = 0; i < 6; i++)
      b.box(0.006, 0.056, 0.013, vec(-0.035 + i * 0.014, 0, 0.147), graphite);
  }
}

export function makeFixture(id: string) {
  const batch = new Batch();
  buildFixture(id, batch);
  const fixture = batch.finish("Application fixture · " + id);
  if (id === "seismic" || id === "vibration") {
    const moving = new Batch();
    buildMovingSpecimen(id, moving);
    fixture.add(moving.finish("moving-specimen"));
  }
  return fixture;
}

export function fixtureCollisionParts(
  id: string,
  part: "all" | "fixed" | "moving" = "all",
): ContactCloud[] {
  const parts: ContactCloud[] = [];
  if (part !== "moving") buildFixture(id, new Batch(parts));
  if (part !== "fixed") buildMovingSpecimen(id, new Batch(parts));
  return parts;
}
