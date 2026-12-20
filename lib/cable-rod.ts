import { Vector3 } from "three";
import type { Geometry } from "./kinematics";

/** A manufactured harness changes when the frame is rebuilt, never with
 * the current leg extension. Includes the return to the vertical socket. */
export function harnessLength(g: Pick<Geometry, "baseRadius" | "topRadius" | "maxLength">) {
  return (
    Math.max(0.148, 0.31 * g.baseRadius + 0.039) +
    0.09 * (g.maxLength - 0.68) +
    0.125 * Math.max(g.topRadius - 0.29, 0)
  );
}

const count = 33,
  last = count - 1;
const vectors = (n: number) => Array.from({ length: n }, () => new Vector3());
const sine = Float64Array.from({ length: count }, (_, i) =>
  i === last ? 0 : Math.sin((Math.PI * i) / last),
);
const cosine = Float64Array.from({ length: count }, (_, i) => Math.cos((Math.PI * i) / last));

// Thomas factors of I - k Δ, with the two end tangents clamped. Constant
// for every lead and pose. The response to unit load is also precomputed.
const k = 0.032 * count * count;
const factor = new Float64Array(count),
  compliance = new Float64Array(count);
for (let i = 1; i < last; i++) {
  factor[i] = 1 / (1 + 2 * k - k * k * factor[i - 1]);
  compliance[i] = (1 + k * compliance[i - 1]) * factor[i];
}
for (let i = last - 1; i > 0; i--) compliance[i] += k * factor[i] * compliance[i + 1];
const total = compliance.reduce((v, x) => v + x, 0);

/** Quasi-static discrete rod. The two end directions are the actual glands,
 * not look-at vectors between connectors. Two implicit bending steps reduce
 * curvature, with a 3D reaction enforcing endpoint closure after each step.
 * Integrating unit tangents enforces every segment's material length. No
 * history or wall clock, so seeking and reversing reproduce the same lead.
 * This visual approximation does not add unknown cable forces to the rig. */
export class CableRod {
  static readonly count = count;
  readonly points = vectors(count + 1);
  private readonly base = vectors(count);
  private readonly tangent = vectors(count);
  private readonly target = new Vector3();
  private readonly reaction = new Vector3();
  private readonly cross = new Vector3();
  constructor(
    readonly length: number,
    readonly side: number,
    readonly cinema = false,
  ) {}
  fit(start: Vector3, end: Vector3, out: Vector3, up: Vector3) {
    const { base, target, reaction, cross } = this;
    target.subVectors(end, start);
    // An invalid imported frame can put the motor beyond the reach of the
    // harness. Only then draw a taut continuation instead of a broken mesh.
    const step = Math.max(this.length, target.length() + 0.012) / count;
    cross.crossVectors(up, out).normalize().multiplyScalar(this.side);
    const y = target.dot(cross);
    // A gentle lateral turn on small frames keeps the rising and returning
    // parts apart even when both glands lie in almost the same plane.
    const h = Math.max(0, Math.min(1, (0.056 - y) / 0.037));
    const roll = this.cinema ? -2.35 : -2.35 * h * h * (3 - 2 * h);
    target.multiplyScalar(1 / step);
    for (let i = 0; i < count; i++) {
      const c = cosine[i];
      base[i]
        .copy(out)
        .multiplyScalar((1 + c) * 0.5)
        .addScaledVector(up, (c - 1) * 0.5)
        .addScaledVector(cross, sine[i] * (c * c - 0.25) * roll);
    }
    reaction
      .copy(target)
      .multiplyScalar(0.55 / count)
      .addScaledVector(out, -0.65)
      .addScaledVector(up, 0.65);
    this.close(sine);
    for (let j = 0; j < 2; j++) {
      this.relax();
      reaction.copy(target);
      for (let i = 0; i < count; i++) reaction.sub(base[i]);
      reaction.multiplyScalar(1 / total);
      this.close(compliance);
    }
    const points = this.points;
    points[0].copy(start);
    for (let i = 0; i < count; i++)
      points[i + 1].copy(points[i]).addScaledVector(this.tangent[i], step);
    return points;
  }
  private relax() {
    const t = this.tangent,
      p = this.base;
    for (let i = 1; i < last; i++) {
      // Projected second difference on the unit sphere. The radial correction
      // keeps steep turns from collapsing while the tangent field diffuses.
      const radial = 2 - t[i].dot(t[i - 1]) - t[i].dot(t[i + 1]);
      p[i]
        .copy(t[i])
        .multiplyScalar(1 + k * radial)
        .addScaledVector(p[i - 1], k)
        .multiplyScalar(factor[i]);
    }
    for (let i = last - 1; i > 0; i--) p[i].addScaledVector(p[i + 1], k * factor[i]);
  }
  private close(profile: Float64Array) {
    const { base, tangent, target, reaction: f } = this;
    for (let it = 0; it < 10; it++) {
      let ex = target.x,
        ey = target.y,
        ez = target.z;
      let xx = 0,
        xy = 0,
        xz = 0,
        yy = 0,
        yz = 0,
        zz = 0;
      for (let i = 0; i < count; i++) {
        const v = tangent[i].copy(base[i]).addScaledVector(f, profile[i]);
        const inv = 1 / Math.max(1e-12, v.length());
        const { x, y, z } = v.multiplyScalar(inv);
        ex -= x;
        ey -= y;
        ez -= z;
        // d normalize(v)/dv = (I-ttᵀ)/|v|. Only six independent entries.
        const w = profile[i] * inv;
        xx += w * (1 - x * x);
        yy += w * (1 - y * y);
        zz += w * (1 - z * z);
        xy -= w * x * y;
        xz -= w * x * z;
        yz -= w * y * z;
      }
      if (ex * ex + ey * ey + ez * ez < 1e-14) return;
      const a = yy * zz - yz * yz,
        b = xz * yz - xy * zz,
        c = xy * yz - xz * yy;
      const d = xx * zz - xz * xz,
        e = xz * xy - yz * xx,
        g = xx * yy - xy * xy;
      const inv = 1 / Math.max(1e-12, xx * a + xy * b + xz * c);
      const x = (a * ex + b * ey + c * ez) * inv,
        y = (b * ex + d * ey + e * ez) * inv,
        z = (c * ex + e * ey + g * ez) * inv;
      const scale = 0.3 / Math.max(0.3, Math.sqrt(x * x + y * y + z * z));
      f.x += scale * x;
      f.y += scale * y;
      f.z += scale * z;
    }
  }
}
