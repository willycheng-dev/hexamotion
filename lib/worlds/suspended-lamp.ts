import { Vector3 } from "three";

// The hanging reference is a damped spherical pendulum. Its axes are the
// scene axes (X right, Y up, Z depth). The *platform* uses Z for height.
// The same visual gain applies to each horizontal component. Limit the
// vector length, so a diagonal shake has the same gain as a lateral one.
export const bulbDrop = 0.84;
const damping = 1.68;
export class SuspendedLamp {
  readonly ray = new Vector3(0, -1, 0);
  readonly rate = new Vector3();
  private drive = new Vector3();
  private force = new Vector3();
  reset() {
    this.ray.set(0, -1, 0);
    this.rate.set(0, 0, 0);
    this.drive.set(0, 0, 0);
  }
  step(a: ArrayLike<number>, gravity: number, dt: number) {
    const { force, ray, rate, drive } = this;
    force.set(a[0], 0, a[1]).multiplyScalar(6).clampLength(0, 4);
    force.y = Math.max(-4, Math.min(4, a[2]));
    drive.lerp(force, -Math.expm1(-dt / 0.055));
    force.copy(drive).negate();
    force.y -= gravity;
    // Acceleration in the tangent plane of a unit sphere. Project after
    // the semi-implicit step to eliminate accumulated radial velocity.
    force.addScaledVector(ray, -force.dot(ray));
    rate.addScaledVector(force, dt / bulbDrop).multiplyScalar(Math.exp(-damping * dt));
    ray.addScaledVector(rate, dt).normalize();
    rate.addScaledVector(ray, -rate.dot(ray));
  }
}
