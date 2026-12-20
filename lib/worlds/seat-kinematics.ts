import { Matrix4, Quaternion, Vector3 } from "three";
import type { WorldFrame } from "./types";

export type SeatPose = Pick<
  WorldFrame,
  "deckX" | "deckY" | "deckZ" | "deckPitch" | "deckRoll" | "deckYaw"
>;

/** Origin at the moving carriage's neutral datum. +Y up, +Z aft, lengths
 * in metres. The side pairs mirror each other through the aisle plane.
 * Nonparallel chords matter here. A rectangular grid of matching rows
 * looks convincing but loses two independent wrenches at level. */
const plan = [
  [1.452, -0.5, 1.042, -0.56],
  [0.292, 0.52, 0.614, 0.258],
  [0.937, 0.01, 1.209, 0.325],
] as const;
// Distances measured along a leg from the fixed ball centre. The floating
// sleeve splits the throw evenly. Its lip stays clear of the outer seal.
export const seatStock = { baseEnd: 0.275, middleLength: 0.207, shaftLength: 0.308 };
export const seatLegs = [-1, 1].flatMap((side) =>
  plan.map(([bx, bz, tx, tz], slot) => {
    const base = new Vector3(side * bx, -0.521, bz);
    const local = new Vector3(side * tx, -0.121, tz);
    const rest = local.clone().sub(base).normalize();
    const radial = new Vector3(rest.z, 0, -rest.x).normalize();
    if (radial.z < 0 === (slot !== 1)) radial.negate();
    const mount = new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(new Vector3().crossVectors(rest, radial), rest, radial),
    );
    const feed = base.clone().addScaledVector(radial, 0.231).addScaledVector(rest, 0.104);
    feed.y = -0.555;
    return { side, slot, base, local, rest, mount, feed };
  }),
);

export function poseSeats(
  pod: { position: Vector3; rotation: import("three").Euler },
  origin: Vector3,
  f: SeatPose,
) {
  pod.position.set(origin.x + 2 * f.deckX, origin.y + 2 * f.deckZ, origin.z - 2 * f.deckY);
  pod.rotation.set(-f.deckPitch, f.deckYaw, f.deckRoll, "YXZ");
}

export class SeatLeg {
  readonly direction = new Vector3();
  readonly bearing = new Vector3();
  readonly orientation = new Quaternion();
  readonly connector = new Vector3();
  readonly outlet = new Vector3();
  length = 0;
  sleeve = 0;
  constructor(readonly points: (typeof seatLegs)[number]) {}
  solve(offset: Vector3, attitude: Quaternion) {
    const { local, base, rest, mount } = this.points;
    this.bearing.copy(local).applyQuaternion(attitude).add(offset);
    this.length = this.direction.subVectors(this.bearing, base).length();
    this.direction.divideScalar(this.length);
    // Swing about the installed bearing, with no free rotation about the rod.
    this.orientation.setFromUnitVectors(rest, this.direction).multiply(mount);
    this.sleeve = this.length * 0.5 + 0.091;
    this.connector.set(0, 0.104, 0.086).applyQuaternion(this.orientation).add(base);
    this.outlet.set(0, 0, 1).applyQuaternion(this.orientation);
    return this;
  }
}
