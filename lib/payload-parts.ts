import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Batch, Finish } from "./machined-model";

// Workshop dimensions in millimetres, Z up, front on the negative Y side.
// Keep merge, materials, physical contacts and disposal in the rig's Batch.
export type Pt = [number, number, number];
export const mm = ([x, y, z]: Pt) => new T.Vector3(x * 0.001, y * 0.001, z * 0.001);
export const ring = (r: number, a: number, z: number): Pt => [r * Math.cos(a), r * Math.sin(a), z];
export const tau = 2 * Math.PI;
export const dual = [-1, 1];
export const black = "#161a1e",
  gun = "#343e47",
  steel = "#828e98",
  chrome = "#d2d7d8",
  ceramic = "#dad8ce",
  amber = "#ff651e",
  ice = "#77ded2",
  brass = "#d79c56";

// Rounded-rectangle sections (height, full width/depth, centre, corner).
// Off-centre rings give the shell a varying rake, taper and shoulder line.
// The same vertex cloud also defines the support hull for the physics pass.
type Section = [number, number, number, number, number, number];
function skin(sections: Section[], steps: number) {
  const vertices: number[] = [],
    faces: number[] = [];
  const n = (steps + 1) * 4,
    m = sections.length;
  for (let k = 0; k < m; k++) {
    const [z, w, d, x, y, corner] = sections[k],
      r = Math.min(corner, w * 0.49, d * 0.49);
    for (let i = 0; i < 4; i++) {
      const sx = i === 0 || i === 3 ? 1 : -1,
        sy = i < 2 ? 1 : -1;
      for (let j = 0; j <= steps; j++) {
        const a = ((i + j / steps) * Math.PI) / 2;
        vertices.push(
          x + sx * (w / 2 - r) + r * Math.cos(a),
          y + sy * (d / 2 - r) + r * Math.sin(a),
          z,
        );
      }
    }
    if (k === 0) continue;
    for (let i = 0; i < n; i++) {
      const p = (k - 1) * n + i,
        q = (k - 1) * n + ((i + 1) % n);
      faces.push(p, q, q + n, p, q + n, p + n);
    }
  }
  // Independent ends keep the edge sharp without flattening the lower bevel.
  for (let end = 0; end < 2; end++) {
    const begin = vertices.length / 3,
      start = end * (m - 1) * n * 3;
    vertices.push(...vertices.slice(start, start + n * 3));
    for (let i = 1; i < n - 1; i++) {
      if (end) faces.push(begin, begin + i, begin + i + 1);
      else faces.push(begin, begin + i + 1, begin + i);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g.scale(0.001, 0.001, 0.001);
}
export class Parts {
  constructor(readonly b: Batch) {}
  get contact() {
    return this.b.colliding;
  }
  shell(
    s: Section[],
    c: string,
    f: Finish = "coated",
    steps = 4,
    welts?: [number, string, number][],
  ) {
    this.b.add(skin(s, steps), c, f);
    if (!welts || this.contact) return;
    // Pick the same corner sample on successive sections so piping follows
    // the cut of the panel instead of crossing through the upholstery.
    for (const [angle, color, width] of welts) {
      const dx = Math.cos(angle),
        dy = Math.sin(angle);
      const edge: Pt[] = [];
      for (const [z, w, d, x, y, corner] of s) {
        const r = Math.min(corner, w * 0.49, d * 0.49);
        const v: Pt = [
          x + Math.sign(dx) * (w * 0.5 - r) + dx * r,
          y + Math.sign(dy) * (d * 0.5 - r) + dy * r,
          z,
        ];
        const a = edge.at(-1);
        if (a)
          for (const t of [0.15, 0.5, 0.85])
            edge.push([a[0] + (v[0] - a[0]) * t, a[1] + (v[1] - a[1]) * t, a[2] + (z - a[2]) * t]);
        edge.push(v);
      }
      this.wire(edge, width, color, "fabric", edge.length + 8);
    }
  }
  // Flexible webbing transported along a centreline, with a contrasting
  // woven edge. The side folds over the cushion in the same local frame.
  strap(points: Pt[], width: number, side: Pt, color: string, stitch: string) {
    if (this.contact) return;
    const n = 24,
      curve = new T.CatmullRomCurve3(points.map(mm), false, "centripetal");
    const pos: number[] = [],
      index: number[] = [],
      thread = [[], []] as T.Vector3[][];
    const vec = new T.Vector3(...side);
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        a = curve.getPointAt(u),
        d = curve.getTangentAt(u);
      const w = vec.clone().addScaledVector(d, -d.dot(vec)).normalize();
      const normal = w.clone().cross(d).normalize();
      for (const [j, s] of dual.entries()) {
        const e = a.clone().addScaledVector(w, s * width * 0.0005);
        pos.push(
          ...e.clone().addScaledVector(normal, 0.0011).toArray(),
          ...e.clone().addScaledVector(normal, -0.0011).toArray(),
        );
        thread[j].push(e.addScaledVector(w, -s * 0.001).addScaledVector(normal, 0.00121));
      }
      if (i) {
        const v = (i - 1) * 4;
        for (const [j, k] of [
          [0, 2],
          [2, 3],
          [3, 1],
          [1, 0],
        ])
          index.push(v + j, v + k, v + j + 4, v + j + 4, v + k, v + k + 4);
      }
    }
    const shape = new T.BufferGeometry().setIndex(index);
    shape.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    shape.computeVertexNormals();
    this.b.add(shape, color, "fabric");
    for (const path of thread)
      for (let i = 0; i < n; i++) {
        this.b.rod(path[i], path[i].clone().lerp(path[i + 1], 0.62), 0.0003, stitch, "fabric", 5);
      }
  }

  box(size: Pt, at: Pt, c: string, f: Finish = "coated", angles: Pt = [0, 0, 0], corner = 0) {
    const [x, y, z] = size;
    const g =
      corner > 0 && !this.contact
        ? new RoundedBoxGeometry(x, y, z, corner > 4 ? 3 : 1, corner)
        : new T.BoxGeometry(x, y, z);
    this.b.add(g.scale(0.001, 0.001, 0.001), c, f, mm(at), new T.Euler(...angles));
    if (this.contact)
      this.b.solid({
        kind: "box",
        center: mm(at),
        half: mm(size).multiplyScalar(0.5),
        radius: Math.min(corner, Math.min(...size) * 0.49) * 0.001,
        rotation: new T.Quaternion().setFromEuler(new T.Euler(...angles, "ZYX")),
      });
  }
  bar(a: Pt, b: Pt, r: number, c: string, f: Finish = "machined", n = 16) {
    this.b.rod(mm(a), mm(b), r * 0.001, c, f, n);
    if (this.contact && n >= 16) {
      const u = mm(a),
        v = mm(b),
        axis = v.clone().sub(u);
      this.b.solid({
        kind: "cylinder",
        height: axis.length(),
        radius: r * 0.001,
        center: u.lerp(v, 0.5),
        rotation: new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()),
      });
    }
  }
  disc(at: Pt, r: number, h: number, c: string, f: Finish = "machined", n = 32, rEnd = r) {
    this.b.cylinder(r * 0.001, h * 0.001, mm(at), c, f, n, rEnd * 0.001);
    if (this.contact && n >= 16 && rEnd === r)
      this.b.solid({
        kind: "cylinder",
        height: h * 0.001,
        radius: r * 0.001,
        center: mm(at),
        rotation: new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2),
      });
  }
  sphere(at: Pt, size: Pt, c: string, f: Finish = "rubber") {
    const sides = Math.max(...size) > 30 ? (this.contact ? 28 : 56) : 20;
    this.b.add(
      new T.SphereGeometry(0.001, sides, Math.ceil(sides * 0.3) * 2).scale(...size),
      c,
      f,
      mm(at),
    );
    if (this.contact && size.every((v) => v === size[0]))
      this.b.solid({ kind: "ball", size: size[0] * 0.001, center: mm(at) });
  }
  screw(at: Pt, r = 2.35) {
    this.b.bolt(mm(at), r * 0.001);
  }
  // Non-structural trim below the contact envelope can share the same finish.
  wire(poly: Pt[], r: number, c: string, f: Finish = "rubber", count = 14) {
    if (this.contact) return;
    const path = new T.CatmullRomCurve3(poly.map(mm), false, "centripetal");
    this.b.add(new T.TubeGeometry(path, count, r * 0.001, 6, false), c, f);
  }
  loop(
    at: Pt,
    r: number,
    section: number,
    c: string,
    f: Finish = "machined",
    a: Pt = [0, 0, 0],
    n = 48,
  ) {
    this.b.add(
      new T.TorusGeometry(r * 0.001, section * 0.001, 8, n),
      c,
      f,
      mm(at),
      new T.Euler(...a),
    );
  }
  // Radially aligned slot, spoke, lug or tick on an index ring.
  slot(r: number, a: number, z: number, size: Pt, color: string, f: Finish = "machined") {
    this.box(size, ring(r, a, z), color, f, [0, 0, a]);
  }
  markings(radius: number, z: number, n: number, step: number, color: string, depth = 0.24) {
    if (this.contact) return;
    for (let i = 0; i < n; i++) {
      const h = i % step === 0 ? 4 : 2;
      this.slot(
        radius - h / 2,
        (tau * i) / n,
        z,
        [h, i % step === 0 ? 1.1 : 0.6, depth],
        color,
        "coated",
      );
    }
  }
}

export function pedestal(p: Parts, radius: number, z: number) {
  if (p.contact) return;
  const z0 = z - 1.1;
  p.loop([0, 0, z0], radius - 0.25, 0.75, steel, "polished");
  p.loop([0, 0, 24.5], radius - 0.23, 0.52, black, "rubber");
  for (let i = 0; i < 8; i++) p.screw(ring(radius - 6, ((i + 0.5) * tau) / 8, z), 2.45);
}
