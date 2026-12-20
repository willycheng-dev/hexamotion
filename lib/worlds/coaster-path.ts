import { Matrix4, Quaternion, Vector3 } from "three";

export type Ground = (x: number, z: number) => number;
export const gauge = 1.44;
const n = 768;
const step = (2 * Math.PI) / n;
const advance = 0.76;
const up = new Vector3(0, 1, 0);
export const rideAngle = (phase: number) => phase / 8 - advance;

export function alpineHeight(data: Uint16Array, x: number, z: number) {
  const tx = Math.max(0, Math.min(255.99999, (x / 1420 + 0.5) * 256));
  const ty = Math.max(0, Math.min(255.99999, (z / 1420 + 0.5) * 256));
  const ix = Math.floor(tx),
    iy = Math.floor(ty);
  const u = tx - ix,
    v = ty - iy,
    i = iy * 257 + ix;
  // Match the actual triangle diagonal used by the terrain mesh.
  const value =
    u + v <= 1
      ? data[i] * (1 - u - v) + data[i + 1] * u + data[i + 257] * v
      : data[i + 258] * (u + v - 1) + data[i + 257] * (1 - u) + data[i + 1] * (1 - v);
  return (value * 1420) / 40320;
}

/** The sampled terrain has discontinuous slopes. Filter only its contribution
 * to the alignment. The film still has the original eight rises and sixteen
 * banks per circuit, phase locked to the seat commands. */
export class CoasterPath {
  private baseline = new Float64Array(n).fill(38);

  fit(ground: Ground) {
    const elevation = Float64Array.from(this.baseline, (_, i) =>
      ground(-95 + 106 * Math.sin(i * step), -168 + 69 * Math.cos(i * step)),
    );
    const half = 18;
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = -half + 1; j < half; j++) {
        sum += elevation[(i + j + n) % n] * (1 + Math.cos((Math.PI * j) / half));
      }
      this.baseline[i] = sum / (2 * half);
    }
  }

  // Periodic cubic B-spline. Height, gradient and curvature join at the seam.
  private rise(a: number) {
    const pos = a / step,
      k = Math.floor(pos),
      i = ((k % n) + n) % n;
    const u = pos - k,
      v = 1 - u,
      h = this.baseline;
    return (
      (h[(i + n - 1) % n] * v ** 3 +
        h[i] * (3 * u ** 3 - 6 * u * u + 4) +
        h[(i + 1) % n] * (3 * v ** 3 - 6 * v * v + 4) +
        h[(i + 2) % n] * u ** 3) /
      6
    );
  }

  point(a: number) {
    const phase = 8 * (a + advance);
    return new Vector3(
      -95 + 106 * Math.sin(a),
      this.rise(a) + 9 + 5.673 * Math.sin(phase) + 1.47 * Math.sin(2 * phase),
      -168 + 69 * Math.cos(a),
    );
  }

  frame(a: number) {
    const center = this.point(a);
    const tangent = this.point(a + 0.0001)
      .sub(this.point(a - 0.0001))
      .normalize();
    const bank = 0.116 * Math.sin(16 * (a + advance));
    const across = new Vector3()
      .crossVectors(tangent, up)
      .normalize()
      .applyAxisAngle(tangent, -bank);
    const normal = new Vector3().crossVectors(across, tangent).normalize();
    const q = new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(across, normal, tangent.clone().negate()),
    );
    const offset = (side: number, rise = 0) =>
      center.clone().addScaledVector(across, side).addScaledVector(normal, rise);
    return { center, normal, tangent, across, bank, q, offset };
  }
}
