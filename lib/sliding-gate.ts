import RAPIER from "@dimforge/rapier3d-compat";
import { Vector3 } from "three";
import type { Gate } from "./mazes";

// A force-limited linear stage. Its anchor follows the tilting plate. A
// stalled gate cannot teleport through a ball, even during a missed frame.
export class SlidingGate {
  readonly slider: RAPIER.PrismaticImpulseJoint;
  readonly body: RAPIER.RigidBody;
  private clock = 0;
  private hold: number | null = null;
  private readonly stiffness: number;
  private readonly damping: number;
  constructor(
    world: RAPIER.World,
    readonly deck: RAPIER.RigidBody,
    readonly spec: Gate,
  ) {
    const anchor = { x: spec.x, y: spec.y, z: 0.05 };
    const p = new Vector3().copy(anchor).applyQuaternion(deck.rotation()).add(deck.translation());
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setRotation(deck.rotation())
        .setCcdEnabled(true)
        .setCanSleep(false),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(spec.w / 2, spec.d / 2, 0.028)
        .setMass(0.064)
        .setFriction(0.19)
        .setRestitution(0.085),
      this.body,
    );
    this.slider = world.createImpulseJoint(
      RAPIER.JointData.prismatic(anchor, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }),
      deck,
      this.body,
      true,
    ) as RAPIER.PrismaticImpulseJoint;
    this.slider.setContactsEnabled(false);
    this.slider.setLimits(-spec.travel, spec.travel);
    this.slider.configureMotorModel(RAPIER.MotorModel.ForceBased);
    this.slider.setMotorMaxForce(0.23);
    const omega = 37;
    this.stiffness = this.body.mass() * omega ** 2;
    this.damping = 2 * 0.91 * this.body.mass() * omega;
    this.drive(0, false);
  }
  drive(dt: number, brake: boolean) {
    if (brake) this.hold ??= this.position;
    else {
      this.hold = null;
      this.clock += dt;
    }
    const s = this.spec;
    const requested =
      this.hold ?? s.sense * s.travel * Math.sin((2 * Math.PI * this.clock) / s.period);
    this.slider.configureMotorPosition(requested, this.stiffness, this.damping);
  }
  // Always measure the relative travel; never display the requested position.
  get position() {
    const axis = new Vector3(1, 0, 0).applyQuaternion(this.deck.rotation());
    return (
      new Vector3().copy(this.body.translation()).sub(this.deck.translation()).dot(axis) -
      this.spec.x
    );
  }
}
