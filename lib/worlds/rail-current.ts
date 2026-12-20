import * as T from "three";
import { group, mat, batch, tube, box, wire } from "./experience-art";

// A single-arm collector carried by the motor car. The shoe rides the
// underside of the contact wire even when the car rolls on a bend.
// All dimensions are metres in the yawing (non-tilting) truck frame.
const upper = 1.143,
  lower = 1.087;
const padY = 5.629 - 0.069;
const mountY = 3.115;
const z1 = -2.092,
  z2 = -1.489;
const span = z2 - z1;
export function hingeAt(y: number) {
  const dy = padY - y;
  const length = Math.hypot(dy, span);
  const axial = (lower * lower - upper * upper + length * length) / (2 * length);
  const side = Math.sqrt(Math.max(0, lower * lower - axial * axial));
  return {
    y: y + (axial * dy - side * span) / length,
    z: z1 + (axial * span + side * dy) / length,
  };
}

export function currentCollector(vehicle: T.Group, body: T.Group) {
  const rig = group(vehicle),
    base = group(body, 0, 0, z1);
  const insulator = mat(0x704332, 0.3, 0.285),
    iron = mat(0x404449, 0.713, 0.352);
  const arm = mat(0xb64023, 0.441, 0.356),
    carbon = mat(0x18181d, 0.642, 0.335);
  const copper = mat(0xc18a51, 0.79, 0.389);
  for (const s of [-1, 1]) {
    const x = s * 0.491;
    tube(base, insulator, [x, 2.79, 0], [x, 3.079, 0], 0.046, 10);
    for (let i = 0; i < 4; i++)
      tube(base, insulator, [x, 2.893 + i * 0.041, 0], [x, 2.912 + i * 0.041, 0], 0.089, 10, 0.061);
    box(base, iron, [0.169, 0.135, 0.611], [x, 3.065, -0.078]);
  }
  tube(base, iron, [-0.543, mountY, 0], [0.543, mountY, 0], 0.072, 12);
  // The crossed two-link linkage folds forward in the train centre plane.
  const elbow = group(rig),
    shoe = group(rig, 0, padY, z2);
  const a = group(rig),
    b = group(rig);
  tube(elbow, iron, [-0.319, 0, 0], [0.319, 0, 0], 0.077, 12);
  for (const s of [-1, 1]) {
    const leg = 0.241 * s;
    tube(a, arm, [leg, 0, 0], [leg, lower, 0], 0.055, 10);
    tube(b, arm, [leg * 0.69, 0, 0], [leg * 0.69, upper, 0], 0.033, 9);
    tube(b, copper, [leg * 0.71, 0, -0.14], [leg * 0.71, upper, -0.129], 0.019, 8);
    tube(elbow, iron, [leg, 0, 0], [leg * 0.7, -0.05, -0.128], 0.036, 9);
    tube(shoe, iron, [leg * 0.69, -0.073, -0.113], [leg, -0.028, 0], 0.032, 9);
    tube(shoe, iron, [leg * 0.69, 0, 0], [leg, -0.028, 0], 0.036, 9);
    for (const d of [-1, 1]) {
      wire(
        shoe,
        iron,
        [
          [s * 0.217, 0, d * 0.087],
          [s * 0.643, 0.012, d * 0.087],
          [s * 0.854, 0, d * 0.087],
          [s * 0.998, -0.134, d * 0.051],
        ],
        0.021,
        8,
      );
    }
    tube(shoe, iron, [leg, -0.028, -0.126], [leg, -0.028, 0.126], 0.035, 9);
    box(shoe, carbon, [1.54, 0.061, 0.059], [0, 0.0385, s * 0.087]);
  }
  for (const g of [a, b, elbow, shoe]) batch(g, true);
  return () => {
    const tilt = body.rotation.z;
    const x = -mountY * Math.sin(tilt),
      y = body.position.y + mountY * Math.cos(tilt);
    const hinge = hingeAt(y);
    elbow.position.set(x, hinge.y, hinge.z);
    shoe.position.x = x;
    a.position.set(x, y, z1);
    a.rotation.x = Math.atan2(hinge.z - z1, hinge.y - y);
    b.position.copy(elbow.position);
    b.rotation.x = Math.atan2(z2 - hinge.z, padY - hinge.y);
  };
}
