import type { WorldFrame } from "./types";

export const supportSpan = 0.279;
/** Load fraction on the viewer's left in the frontal view. */
export function supportShare(x: number) {
  return Math.max(0.027, Math.min(0.973, 0.5 - x / supportSpan));
}

type Posture = { angle: number; rate: number; load: number };
const axis = (): Posture => ({ angle: 0, rate: 0, load: 0 });
/** Single-link feedback response in the support frame. Reference height
 * 0.97 m, damped closed-loop pole pair at 5.3 rad/s. Pressure centre is a
 * moment-balance estimate clipped to the stance. This is not clinical data. */
export class StanceModel {
  x = axis();
  z = axis();
  step(
    f: WorldFrame,
    ax: number,
    ay: number,
    pitch: number,
    roll: number,
    gravity: number,
    dt: number,
  ) {
    const h = 0.97,
      w = 5.3,
      zeta = 0.602;
    const advance = (a: Posture, acceleration: number, tilt: number, limit: number) => {
      const bias = Math.sin(tilt);
      const torque = -w * w * a.angle - 2 * zeta * w * a.rate;
      const dd = torque - acceleration / h + (gravity * bias) / h;
      a.rate += dd * dt;
      a.angle = Math.min(0.096, Math.max(-0.096, a.angle + a.rate * dt));
      a.load = Math.max(
        -limit,
        Math.min(limit, h * (a.angle - (h * torque) / Math.max(gravity, 0.5))),
      );
    };
    advance(this.x, ax, pitch, 0.123);
    advance(this.z, -ay, roll, 0.087);
    f.swayX = this.x.angle;
    f.swayZ = this.z.angle;
    f.copX = this.x.load;
    f.copZ = this.z.load;
  }
}
