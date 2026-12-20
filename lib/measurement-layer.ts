import * as T from "three";
import { DEG, endpoints, ik, quaternion, type Geometry, type Pose } from "./kinematics";
import type { VisualState } from "./scene";
import { levelEnvelope } from "./reach";

const V = T.Vector3;
const up = new V(0, 0, 1);
export const diagnostics = [
  "force",
  "stress",
  "target",
  "reach",
  "trace",
  "joint",
  "solve",
  "level",
] as const;
export type Diagnostic = (typeof diagnostics)[number] | "off";
export function readMount(s: VisualState, index: number) {
  const e = endpoints(s.pose, s.geometry, s.basePose);
  const frame = s.legFrames?.[index];
  const a = frame ? new V().copy(frame.base) : e.base[index];
  const b = frame ? new V().copy(frame.top) : e.top[index];
  const v = b.clone().sub(a);
  const baseAngle = v.angleTo(up.clone().applyQuaternion(quaternion(s.basePose))) / DEG;
  const topAngle = v.angleTo(up.clone().applyQuaternion(quaternion(s.pose))) / DEG;
  const request = ik(s.target, s.geometry, s.basePose)[index];
  const measured = s.actuators[index]?.length ?? v.length();
  const remaining = Math.min(measured - s.geometry.minLength, s.geometry.maxLength - measured);
  const force = s.actuators[index]?.force ?? 0;
  return {
    a,
    b,
    v,
    baseAngle,
    topAngle,
    request,
    measured,
    remaining,
    force,
    load: Math.abs(force) / s.geometry.maxForce,
  };
}

function linework(points: number[], color: number, opacity: number, depthTest = false) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  const lines = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      depthTest,
      toneMapped: false,
    }),
  );
  lines.renderOrder = 6;
  return lines;
}
export function reachWire(g: Geometry) {
  const reach = levelEnvelope(g);
  const surface = new T.Group();
  if (!reach.center) return surface;
  const grid: number[] = [],
    rim: number[] = [],
    flats: number[] = [];
  const count = 72,
    n = 8;
  let last: VPair[] = [];
  type VPair = [T.Vector3, T.Vector3];
  function segment(arr: number[], a: T.Vector3, b: T.Vector3) {
    arr.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  for (let i = 0; i <= count; i++) {
    const outer = reach.rim((Math.PI * 2 * i) / count);
    const row: VPair[] = [];
    for (let j = 0; j <= n; j++) {
      const x = (outer.x * j) / n,
        y = (outer.y * j) / n;
      const b = reach.span(x, y);
      if (!b) continue;
      const a: VPair = [new V(x, y, b.lo), new V(x, y, b.hi)];
      row.push(a);
      for (const side of [0, 1]) {
        if (i > 0 && last[j]) segment(j === n ? rim : grid, last[j][side], a[side]);
        if (i % 4 === 0 && i !== count && j > 0) segment(grid, row[j - 1][side], a[side]);
      }
      if (j === n && i % 3 === 0) segment(rim, a[0], a[1]);
    }
    last = row;
  }
  segment(flats, new V(0, 0, reach.center.lo), new V(0, 0, reach.center.hi));
  surface.add(
    linework(grid, 0x5ed9f7, 0.35),
    linework(rim, 0x9ffaea, 0.93),
    linework(flats, 0xffb869, 1),
  );
  return surface;
}

function nodeMarker(color: number) {
  const group = new T.Group();
  const geo = new T.SphereGeometry(0.009, 16, 10);
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      opacity: 0.96,
      toneMapped: false,
    }),
  );
  mesh.renderOrder = 11;
  group.add(mesh);
  const ring = new T.Mesh(
    new T.RingGeometry(0.018, 0.0205, 48),
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      depthTest: false,
      side: T.DoubleSide,
      toneMapped: false,
    }),
  );
  ring.renderOrder = 11;
  group.add(ring);
  return group;
}
function strokes(segments: number, color: number, opacity = 0.92) {
  const l = linework(
    Array.from({ length: segments * 6 }, () => 0),
    color,
    opacity,
  );
  l.frustumCulled = false;
  return l;
}
function fill(stroke: T.LineSegments, points: T.Vector3[]) {
  const p = stroke.geometry.attributes.position;
  points.forEach((pt, i) => p.setXYZ(i, pt.x, pt.y, pt.z));
  stroke.geometry.setDrawRange(0, points.length);
  p.needsUpdate = true;
}

// Local upper/lower contours share the real deck's radius and orientation.
// The orange target is offset 2 mm for clearance. The cyan replay reference
// follows the exterior faces of the plate itself and is drawn through it.
function deckContour(pose: Pose, g: Geometry, witness = false) {
  const q = quaternion(pose);
  const center = new V(pose[0], pose[1], pose[2]);
  const transform = (v: T.Vector3) => v.applyQuaternion(q).add(center);
  const at = (i: number, z: number) => {
    const a = ((i + 0.5) * Math.PI) / 3,
      r = g.topRadius + 0.043;
    return transform(new V(Math.cos(a) * r, Math.sin(a) * r, z));
  };
  const top = witness ? 0.022 : 0.024;
  const bottom = witness ? -0.016 : -0.014;
  const points: T.Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    points.push(
      at(i, top),
      at(i + 1, top),
      at(i, bottom),
      at(i + 1, bottom),
      at(i, top),
      at(i, bottom),
    );
  }
  if (witness) {
    // A small asymmetric +X reticle makes pure yaw visible.
    const p = (x: number, y: number) => transform(new V(x, y, top));
    points.push(
      p(-0.022, 0),
      p(0.044, 0),
      p(0, -0.022),
      p(0, 0.022),
      p(0.034, 0.007),
      p(0.044, 0),
      p(0.034, -0.007),
      p(0.044, 0),
    );
  }
  return { at, points, center };
}

export class MeasurementLayer extends T.Group {
  mode: Diagnostic = "off";
  index = 3;
  private origin = nodeMarker(0xff9053);
  private pin = nodeMarker(0x77ffde);
  private offsets = strokes(10, 0xffad6d);
  private axis = strokes(20, 0x6affd9);
  private arc = strokes(40, 0xffbc70);
  referencePose: Pose | null = null;
  private reference = strokes(22, 0x64ffdf, 0.9);
  private previousPose?: Pose;
  private previousRadius?: number;
  private target = strokes(42, 0xff9459, 0.89);
  private trail = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.98,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  private times: number[] = [];
  private pts: T.Vector3[] = [];
  private relative = new V();
  private basis = new V();
  private side = new V();
  private anchor = new V();
  private cross = new V();
  private traceId?: string;
  private replayTrace = false;
  private recordedCount = 0;
  constructor() {
    super();
    this.visible = false;
    const gradient = [];
    for (let i = 0; i < 180; i++) {
      const t = i / 179;
      gradient.push(0.05 + 0.76 * t * t * t, 0.12 + 0.82 * t, 0.24 + 0.5 * t);
    }
    this.trail.geometry.setAttribute(
      "position",
      new T.BufferAttribute(new Float32Array(540), 3).setUsage(T.DynamicDrawUsage),
    );
    this.trail.geometry.setAttribute("color", new T.Float32BufferAttribute(gradient, 3));
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 10;
    this.add(
      this.origin,
      this.pin,
      this.axis,
      this.offsets,
      this.arc,
      this.target,
      this.trail,
      this.reference,
    );
    this.trail.name = "deck-trail";
    this.reference.name = "replay-reference";
    this.reference.visible = false;
  }
  face(camera: T.Camera) {
    if (!this.visible) return;
    this.pin.quaternion.copy(camera.quaternion);
    this.origin.quaternion.copy(camera.quaternion);
  }
  clearTrace() {
    this.pts = [];
    this.times = [];
    this.recordedCount = 0;
    this.trail.geometry.setDrawRange(0, 0);
  }
  get traceCount() {
    return this.recordedCount || this.pts.length;
  }

  // Replay can jump in either direction. Reconstruct the actual preceding
  // three seconds, stopping at fixture changes and gaps in the recording.
  private recordedTrail(s: VisualState, tape: NonNullable<VisualState["recordedDeck"]>) {
    const geometry = this.trail.geometry;
    const positions = geometry.attributes.position;
    const { frames, index } = tape;
    const now = s.time ?? 0;
    let next = now;
    let start = positions.count - 1;
    positions.setXYZ(start, s.pose[0], s.pose[1], s.pose[2]);
    for (let i = Math.ceil(index) - 1; i >= 0 && start > 0; i--) {
      const f = frames[i];
      if (
        !f ||
        f.fixtureId !== s.fixtureId ||
        f.time >= next ||
        next - f.time > 0.1 ||
        now - f.time > 3 + 1e-8
      )
        break;
      positions.setXYZ(--start, f.pose[0], f.pose[1], f.pose[2]);
      next = f.time;
    }
    this.recordedCount = positions.count - start;
    geometry.setDrawRange(start, this.recordedCount);
    positions.needsUpdate = true;
  }
  update(s: VisualState, split: boolean) {
    const mode = this.mode;
    if (
      this.traceId !== s.fixtureId ||
      this.replayTrace !== !!s.playback ||
      (mode !== "trace" && this.traceCount)
    ) {
      this.replayTrace = !!s.playback;
      this.clearTrace();
      this.traceId = s.fixtureId;
    }
    const pose = !split && s.playback ? this.referencePose : null;
    this.reference.visible = !!pose;
    if (!pose) {
      this.previousPose = undefined;
    } else if (pose !== this.previousPose || s.geometry.topRadius !== this.previousRadius) {
      fill(this.reference, deckContour(pose, s.geometry, true).points);
      this.previousPose = pose;
      this.previousRadius = s.geometry.topRadius;
    }
    this.visible = (mode !== "off" || !!pose) && !split;
    if (!this.visible) return;
    this.origin.visible =
      this.pin.visible =
      this.offsets.visible =
      this.arc.visible =
      this.axis.visible =
        false;
    this.trail.visible = mode === "trace";
    this.target.visible = mode === "target" || mode === "solve";
    const center = this.anchor.set(s.pose[0], s.pose[1], s.pose[2]);
    if (this.target.visible) {
      const e = endpoints(s.target, s.geometry, s.basePose);
      const { at, points, center: desired } = deckContour(s.target, s.geometry);
      for (let i = 0; i < 6; i++) {
        if (mode === "solve" || i === this.index) points.push(e.base[i], e.top[i]);
        if (mode === "target") points.push(at(i, 0.024), desired);
      }
      fill(this.target, points);
    }
    if (mode === "trace") {
      if (s.playback && s.recordedDeck) this.recordedTrail(s, s.recordedDeck);
      else {
        const t = s.time ?? 0,
          tail = this.times.at(-1);
        if (tail !== undefined && (tail > t || t - tail > 0.1)) this.clearTrace();
        if (!this.times.length || t - (tail ?? 0) >= 1 / 60 - 1e-6) {
          this.pts.push(center.clone());
          this.times.push(t);
          while (this.times.length > 180 || t - this.times[0] > 3) {
            this.times.shift();
            this.pts.shift();
          }
          const d = this.trail.geometry;
          const start = 180 - this.pts.length;
          this.pts.forEach((pt, i) => d.attributes.position.setXYZ(start + i, pt.x, pt.y, pt.z));
          d.setDrawRange(start, this.pts.length);
          d.attributes.position.needsUpdate = true;
        }
      }
      this.pin.visible = true;
      this.pin.position.copy(center);
    }
    if (mode === "solve" || mode === "joint") {
      const e = readMount(s, this.index);
      this.pin.visible = this.origin.visible = this.axis.visible = this.offsets.visible = true;
      this.origin.position.copy(e.a);
      this.pin.position.copy(e.b);
      fill(this.axis, [e.a, e.b]);
      if (mode === "solve") {
        const x = new V(e.b.x, e.a.y, e.a.z),
          y = new V(e.b.x, e.b.y, e.a.z);
        fill(this.offsets, [e.a, x, x, y, y, e.b]);
      } else {
        this.arc.visible = true;
        const normal = this.basis.set(0, 0, 1).applyQuaternion(quaternion(s.basePose));
        const dir = e.v.normalize();
        const angle = e.baseAngle * DEG;
        const side = this.side.copy(dir).addScaledVector(normal, -dir.dot(normal)).normalize();
        const radius = 0.103,
          pts = [];
        const at = (a: number) =>
          e.a
            .clone()
            .addScaledVector(normal, Math.cos(a) * radius)
            .addScaledVector(side, Math.sin(a) * radius);
        for (let i = 0; i < 34; i++) pts.push(at((angle * i) / 34), at((angle * (i + 1)) / 34));
        fill(this.arc, pts);
        fill(this.offsets, [
          e.a,
          e.a.clone().addScaledVector(normal, 0.18),
          e.b,
          e.b.clone().addScaledVector(new V(0, 0, 1).applyQuaternion(quaternion(s.pose)), -0.12),
        ]);
      }
    }
    if (mode === "level") {
      this.offsets.visible = this.axis.visible = true;
      const bx = this.relative.set(1, 0, 0).applyQuaternion(quaternion(s.basePose));
      const by = this.cross.set(0, 1, 0).applyQuaternion(quaternion(s.basePose));
      const px = this.basis.set(1, 0, 0).applyQuaternion(quaternion(s.pose));
      const py = this.side.set(0, 1, 0).applyQuaternion(quaternion(s.pose));
      const span = s.geometry.topRadius + 0.14;
      const arms = (x: T.Vector3, y: T.Vector3) => [
        center.clone().addScaledVector(x, -span),
        center.clone().addScaledVector(x, span),
        center.clone().addScaledVector(y, -span),
        center.clone().addScaledVector(y, span),
      ];
      const points = arms(bx, by);
      const reference = arms(new V(1, 0, 0), new V(0, 1, 0));
      this.target.visible = true;
      this.target.material.color.setHex(0xeaf6ff);
      fill(this.target, reference);
      fill(this.offsets, points);
      fill(this.axis, arms(px, py));
    } else this.target.material.color.setHex(0xff9459);
  }
}
