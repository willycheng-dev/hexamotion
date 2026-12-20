import * as T from "three";
import { CableRod } from "./cable-rod";

const sections = CableRod.count;
export const jacketRadius = 0.00475;
export const seatLeadLength = 0.242;
const nan = () => new T.Vector3(NaN, NaN, NaN);

// Printed once in the jacket's material coordinates. Nothing is projected
// from the screen, so even the tiny tracer rings stay on the moving cable.
function printJacket(length: number, index: number) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ed611d";
  ctx.fillRect(0, 0, c.width, c.height);
  const mm = c.width / (length * 1000);
  ctx.fillStyle = "#5a3220";
  for (const offset of [12, 15])
    ctx.fillRect(offset * mm, 0, mm * (offset === 12 ? 1.45 : 0.65), 128);
  ctx.fillStyle = "#f5b275";
  ctx.fillRect((length * 1000 - 13) * mm, 0, mm * 0.9, 128);
  ctx.fillRect((length * 1000 - 15) * mm, 0, mm * 0.55, 128);
  ctx.fillStyle = "#532f20";
  ctx.font = "bold 13px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const y of [32, 96]) {
    ctx.fillText("HX-06  /  A0" + (index + 1), c.width * 0.51, y);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 3; i++) ctx.fillRect(c.width * 0.51 + sign * (68 + i * 8), y - 2, 3, 4);
    }
  }
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Sweep the physical lead with a rotation-minimising frame, anchored at the
 * strain relief. No Frenet frame flips when a bend becomes almost straight. */
export class ServiceCable extends T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> {
  readonly rod: CableRod;
  private readonly sides: number;
  private readonly x: Float64Array;
  private readonly y: Float64Array;
  private tangent = new T.Vector3();
  private lastT = new T.Vector3();
  private n = new T.Vector3();
  private b = new T.Vector3();
  private first = nan();
  private last = nan();
  private initial = nan();
  private vertical = nan();
  constructor(length: number, index: number, kind: "rig" | "sensor" | "cinema" = "rig") {
    const geometry = new T.BufferGeometry();
    const marked = kind === "rig" && typeof document !== "undefined";
    const material = new T.MeshStandardMaterial({
      color: marked ? "#ffffff" : "#ed611d",
      metalness: 0.085,
      roughness: 0.46,
      map: marked ? printJacket(length, index) : null,
    });
    super(geometry, material);
    this.name = "Service lead " + (index + 1);
    this.rod = new CableRod(length, index % 2 ? 1 : -1, kind === "cinema");
    this.sides = kind === "rig" ? 16 : 10;
    const stride = this.sides + 1;
    this.x = Float64Array.from({ length: stride }, (_, i) =>
      Math.cos((i * 2 * Math.PI) / this.sides),
    );
    this.y = Float64Array.from({ length: stride }, (_, i) =>
      Math.sin((i * 2 * Math.PI) / this.sides),
    );
    const vertices = (sections + 1) * stride;
    for (const attr of ["position", "normal"])
      geometry.setAttribute(
        attr,
        new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(T.DynamicDrawUsage),
      );
    const indices = [],
      uv = [];
    for (let i = 0; i <= sections; i++)
      for (let j = 0; j < stride; j++) {
        uv.push(i / sections, 1 - j / this.sides);
        if (i === sections || j === this.sides) continue;
        const a = i * stride + j;
        indices.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
      }
    geometry.setIndex(indices);
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    this.frustumCulled = false;
    this.castShadow = true;
    this.receiveShadow = true;
  }
  updateAnchors(start: T.Vector3, end: T.Vector3, departure: T.Vector3, up: T.Vector3) {
    if (
      this.first.distanceToSquared(start) < 1e-14 &&
      this.last.distanceToSquared(end) < 1e-14 &&
      this.initial.distanceToSquared(departure) < 1e-14 &&
      this.vertical.distanceToSquared(up) < 1e-14
    )
      return;
    this.first.copy(start);
    this.last.copy(end);
    this.initial.copy(departure);
    this.vertical.copy(up);
    const path = this.rod.fit(start, end, departure, up);
    const pos = this.geometry.getAttribute("position"),
      norm = this.geometry.getAttribute("normal");
    const { n, b, tangent: t, lastT: q } = this;
    for (let i = 0; i <= sections; i++) {
      const p = path[i];
      t.subVectors(path[Math.min(i + 1, sections)], path[Math.max(i - 1, 0)]).normalize();
      if (!i) {
        n.copy(up).addScaledVector(t, -t.dot(up));
        if (n.lengthSq() < 1e-10) n.set(1, 0, 0).addScaledVector(t, -t.x);
      } else {
        const h = -n.dot(t) / Math.max(1e-10, 1 + q.dot(t));
        n.addScaledVector(t, h).addScaledVector(q, h);
      }
      n.normalize();
      b.crossVectors(t, n).normalize();
      q.copy(t);
      for (let j = 0; j <= this.sides; j++) {
        const c = this.x[j],
          s = this.y[j];
        const x = n.x * c + b.x * s,
          y = n.y * c + b.y * s,
          z = n.z * c + b.z * s;
        const k = i * (this.sides + 1) + j;
        pos.setXYZ(k, p.x + jacketRadius * x, p.y + jacketRadius * y, p.z + jacketRadius * z);
        norm.setXYZ(k, x, y, z);
      }
    }
    pos.needsUpdate = true;
    norm.needsUpdate = true;
  }
}
