/**
 * A continuous height field in metres for the infield, circuit and shoulders.
 * The survey is analytic in world XZ. Its value and both derivatives agree
 * across the finish line and anywhere two different meshes meet.
 */
const hills = [
  [1.63, 0.02, 0.009, 1.62],
  [1.12, 0.014, -0.024, -0.27],
  [0.29, 0.042, 0.037, 0.8],
] as const;

export function earthHeight(x: number, z: number) {
  let metres = 0;
  for (const [r, a, b, phase] of hills) metres += r * Math.sin(a * x + b * z + phase);
  return metres;
}
export const pavementDepth = 0.045;

/** Grade along the car's nose, crossfall to the driver's right, and normal
 * curvature along the heading. Derivatives use plan distance. The tangential
 * acceleration of the path is accounted for separately in the ride model. */
export function roadPlane(x: number, z: number, heading: number) {
  const s = Math.sin(heading),
    c = Math.cos(heading);
  let y = 0,
    dx = 0,
    dz = 0,
    curvature = 0;
  for (const [r, a, b, phase] of hills) {
    const arg = a * x + b * z + phase;
    const h = r * Math.sin(arg),
      g = r * Math.cos(arg);
    y += h;
    dx += a * g;
    dz += b * g;
    curvature -= h * (s * a - c * b) ** 2;
  }
  return { y, dx, dz, grade: s * dx - c * dz, crossfall: c * dx + s * dz, curvature };
}

export type RoadPlane = ReturnType<typeof roadPlane>;

/** Small-slope projection. Positive load compresses the suspension. The
 * travel below is relative to the stationary ride height, after static sag. */
export function roadForces(
  ground: RoadPlane,
  speed: number,
  accel: number,
  lateral: number,
  gravity: number,
) {
  const { grade, crossfall, curvature } = ground;
  const travel = speed * speed * curvature + accel * grade + lateral * crossfall;
  const normal = 1 / Math.sqrt(1 + ground.dx ** 2 + ground.dz ** 2);
  return {
    drive: (accel + gravity * grade) / Math.sqrt(1 + grade * grade),
    right: (lateral + gravity * crossfall) / Math.sqrt(1 + crossfall * crossfall),
    excitation: travel * normal,
  };
}
export class RideMode {
  private rate = 0;
  offset = 0;
  reset() {
    this.offset = 0;
    this.rate = 0;
  }
  // Damped heave mode with progressive travel stops. Two substeps per
  // application tick keep the response independent of rendering rate.
  step(acceleration: number, dt: number) {
    const omega = 2 * Math.PI * 1.96;
    const d = dt * 0.5;
    for (let i = 0; i < 2; i++) {
      const bump = Math.sign(this.offset) * Math.max(0, Math.abs(this.offset) - 0.013);
      this.rate -=
        d *
        (acceleration + 2 * 0.71 * omega * this.rate + omega * omega * this.offset + 1250 * bump);
      this.offset += this.rate * d;
    }
    return this.offset;
  }
}
