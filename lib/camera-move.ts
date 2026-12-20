import { MathUtils, Vector3 } from "three";
import { quietMotion } from "./render-profile";

export interface CameraPose {
  eye: Vector3;
  aim: Vector3;
}
export function cameraPose(eye: Vector3, aim: Vector3) {
  return { eye: eye.clone(), aim: aim.clone() };
}
/** Interpolate in a Z-up polar frame. A sweep between opposite sides must not
 * fly through the mechanism. A top view inherits its neighbour's azimuth. */
export function dollyBetween(from: CameraPose, to: CameraPose, w: number, out: CameraPose) {
  if (w === 0 || w === 1) {
    const p = w === 0 ? from : to;
    out.eye.copy(p.eye);
    out.aim.copy(p.aim);
    return out;
  }
  const a = from.eye.clone().sub(from.aim),
    b = to.eye.clone().sub(to.aim);
  const radius = Math.exp(
    MathUtils.lerp(Math.log(Math.max(0.05, a.length())), Math.log(Math.max(0.05, b.length())), w),
  );
  let h0 = Math.atan2(a.y, a.x),
    h1 = Math.atan2(b.y, b.x);
  const r = Math.hypot(a.x, a.y),
    s = Math.hypot(b.x, b.y);
  if (r < 0.002) h0 = h1;
  if (s < 0.002) h1 = h0;
  const az = h0 + Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0)) * w;
  const el = MathUtils.lerp(Math.atan2(a.z, r), Math.atan2(b.z, s), w);
  const xy = radius * Math.cos(el);
  out.aim.lerpVectors(from.aim, to.aim, w);
  out.eye.set(Math.cos(az) * xy, Math.sin(az) * xy, Math.sin(el) * radius).add(out.aim);
  return out;
}

export class CameraMove {
  private track?: { a: CameraPose; b: CameraPose; start: number; duration: number };
  private orbitTime = 0;
  constructor(private camera: CameraPose) {}
  start(target: CameraPose, duration = 650) {
    const { aim, eye } = this.camera;
    this.orbitTime = 0;
    if (quietMotion()) {
      this.cancel();
      eye.copy(target.eye);
      aim.copy(target.aim);
      return;
    }
    this.track = { a: cameraPose(eye, aim), b: target, start: performance.now(), duration };
  }
  /** Carry a close-up with its mount. During a transition the subject
   * moves at the far key only. Preserve a user's orbit, zoom and pan. */
  follow(delta: Vector3) {
    const target = this.track?.b ?? this.camera;
    target.aim.add(delta);
    target.eye.add(delta);
  }
  cancel() {
    this.orbitTime = 0;
    this.track = undefined;
  }
  update(now: number, orbit: boolean) {
    if (this.track) {
      const { start, duration, a, b } = this.track;
      const t = MathUtils.clamp((now - start) / duration, 0, 1);
      dollyBetween(a, b, t * t * t * (t * (t * 6 - 15) + 10), this.camera);
      if (t === 1) this.track = undefined;
      return;
    }
    if (!orbit) {
      this.orbitTime = 0;
      return;
    }
    const dt = MathUtils.clamp(now - (this.orbitTime || now), 0, 70) * 0.000093;
    this.orbitTime = now;
    const { eye, aim } = this.camera;
    const dx = eye.x - aim.x,
      dy = eye.y - aim.y;
    eye.x = aim.x + dx * Math.cos(dt) - dy * Math.sin(dt);
    eye.y = aim.y + dx * Math.sin(dt) + dy * Math.cos(dt);
  }
}
