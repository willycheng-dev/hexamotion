import type { RigidBody } from "@dimforge/rapier3d-compat";
import { Quaternion, Vector3 } from "three";
import { jacobian, solve, type Geometry, type Pose } from "./kinematics";

export const appliedWave = (time: number) =>
  new Vector3(15 * Math.sin(time * 3.4), 10 * Math.sin(time * 2.7), 4 * Math.cos(time * 1.9));

type XYZ = { x: number; y: number; z: number };
const vec = (v: XYZ) => new Vector3(v.x, v.y, v.z);

/** I expressed about the body's center of mass, in world axes. */
function spinMoment(body: RigidBody, omega: Vector3, alpha: Vector3) {
  const local = new Quaternion().copy(body.principalInertiaLocalFrame());
  const basis = new Quaternion().copy(body.rotation()).multiply(local).normalize();
  const inverse = basis.clone().invert(),
    inertia = vec(body.principalInertia());
  const I = (v: Vector3) =>
    v.clone().applyQuaternion(inverse).multiply(inertia).applyQuaternion(basis);
  return I(alpha).add(omega.clone().cross(I(omega)));
}

/** Estimate the support wrench for the prescribed motion. A kinematic
 * platform does not yield to an impulse. Spread each impulse over exactly
 * one 30 Hz measurement interval to make its integral observable, without
 * moving the servos. No part of this calculation drives a physics body. */
export class KinematicLoads {
  private impulses: { force: Vector3; torque: Vector3; left: number }[] = [];
  private lastOmega = new Vector3();
  private slider?: { body: RigidBody; omega: Vector3; velocity: Vector3 };
  constructor(
    private dt: number,
    private interval = 8,
  ) {}

  clearInputs() {
    this.impulses.length = 0;
  }
  estimate(
    plate: RigidBody,
    slider: RigidBody | undefined,
    pose: Pose,
    base: Pose,
    g: Geometry,
    gravity: number,
    acceleration: Pose,
    impulse: Vector3,
    angularImpulse: Vector3,
    wave: Vector3 | undefined,
  ) {
    const dt = this.dt;
    if (impulse.lengthSq() || angularImpulse.lengthSq()) {
      const rate = 1 / (this.interval * dt);
      this.impulses.push({
        force: impulse.clone().multiplyScalar(rate),
        torque: angularImpulse.clone().multiplyScalar(rate),
        left: this.interval,
      });
    }

    const origin = vec(plate.translation()),
      r = vec(plate.worldCom()).sub(origin);
    const omega = vec(plate.angvel()),
      alpha = omega
        .clone()
        .sub(this.lastOmega)
        .multiplyScalar(1 / dt);
    this.lastOmega.copy(omega);
    // a_G = a_O + alpha × r + omega × (omega × r).
    const force = new Vector3(acceleration[0], acceleration[1], acceleration[2] + gravity)
      .add(alpha.clone().cross(r))
      .add(omega.clone().cross(omega.clone().cross(r)))
      .multiplyScalar(plate.mass());
    if (wave) force.sub(wave);
    const moment = spinMoment(plate, omega, alpha);
    for (let i = this.impulses.length - 1; i >= 0; i--) {
      const q = this.impulses[i];
      force.sub(q.force);
      moment.sub(q.torque);
      if (--q.left === 0) this.impulses.splice(i, 1);
    }
    // Rapier applies the linear disturbances at the center of mass.
    moment.add(r.cross(force));
    if (slider) {
      const w = vec(slider.angvel()),
        v = vec(slider.linvel());
      const last = this.slider?.body === slider ? this.slider : undefined;
      const a = v
        .clone()
        .sub(last?.velocity ?? v)
        .multiplyScalar(1 / dt);
      const dw = w
        .clone()
        .sub(last?.omega ?? w)
        .multiplyScalar(1 / dt);
      a.z += gravity;
      const support = a.multiplyScalar(slider.mass());
      force.add(support);
      moment.add(vec(slider.worldCom()).sub(origin).cross(support)).add(spinMoment(slider, w, dw));
      this.slider = { body: slider, omega: w, velocity: v };
    } else this.slider = undefined;

    const rows = jacobian(pose, g, base);
    return solve(
      rows[0].map((_, i) => rows.map((row) => row[i])),
      [...force.toArray(), ...moment.toArray()],
    );
  }
}
