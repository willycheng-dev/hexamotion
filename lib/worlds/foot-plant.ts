import * as T from "three";
import type { WorldFrame } from "./types";

/** Lock each ankle transform in plate space. The upper body may sway, but
 * both knee bends and the attitude of each shoe are solved afresh. */
export function plantarIK(human: T.Group, stance: T.Group, plate: T.Group) {
  const zero = stance.position.clone(),
    p = new T.Vector3(),
    v = new T.Vector3(),
    axis = new T.Vector3();
  const wp = new T.Vector3(),
    knee = new T.Vector3(),
    wq = new T.Quaternion(),
    correction = new T.Quaternion(),
    base = new T.Quaternion();
  stance.rotation.set(0, 0, 0);
  stance.updateWorldMatrix(true, true);
  const rootToLocal = plate.matrixWorld.clone().invert();
  const inverse = plate.getWorldQuaternion(new T.Quaternion()).invert();
  const legs = ["Right", "Left"].map((key) => {
    const hip = human.getObjectByName(key + "UpLeg")!,
      shin = human.getObjectByName(key + "Leg")!,
      shoe = human.getObjectByName(key + "Foot")!;
    const m = shin.getWorldPosition(new T.Vector3()),
      a = hip.getWorldPosition(new T.Vector3()),
      b = shoe.getWorldPosition(new T.Vector3());
    const pole = m.clone().sub(a.clone().lerp(b, 0.5)).applyQuaternion(inverse);
    // Preserve flexion handedness. A near-straight rest pose still needs
    // a well-conditioned pole when the ankles line up with the hips.
    if (pole.lengthSq() < 0.000004 || pole.z < 0.001) pole.set(0, 0, 1);
    else pole.normalize();
    return {
      hip,
      shin,
      shoe,
      u: a.distanceTo(m),
      l: m.distanceTo(b),
      pole,
      plant: b.applyMatrix4(rootToLocal),
      local: shoe.getWorldQuaternion(new T.Quaternion()).premultiply(inverse),
      hip0: hip.quaternion.clone(),
      shin0: shin.quaternion.clone(),
      shoe0: shoe.quaternion.clone(),
      target: new T.Vector3(),
    };
  });
  function orient(from: T.Object3D, to: T.Object3D, goal: T.Vector3) {
    from.getWorldPosition(p);
    to.getWorldPosition(v).sub(p).normalize();
    correction.setFromUnitVectors(v, wp.subVectors(goal, p).normalize());
    from.parent!.getWorldQuaternion(base);
    wq.copy(base).invert().multiply(correction).multiply(base);
    from.quaternion.premultiply(wq).normalize();
    from.updateWorldMatrix(false, true);
  }
  return {
    legs,
    update(f: WorldFrame) {
      for (const leg of legs) {
        leg.hip.quaternion.copy(leg.hip0);
        leg.shin.quaternion.copy(leg.shin0);
        leg.shoe.quaternion.copy(leg.shoe0);
      }
      stance.position.copy(zero);
      stance.rotation.set(f.swayZ, 0, -f.swayX);
      stance.updateWorldMatrix(true, true);
      let drop = 0;
      for (const { target, hip, plant, u, l } of legs) {
        target.copy(plant).applyMatrix4(plate.matrixWorld);
        const h = hip.getWorldPosition(p),
          delta = v.subVectors(h, target);
        const cos = Math.max(0.62, delta.y / delta.length());
        drop = Math.max(drop, (delta.length() - u - l + 0.00018) / cos);
      }
      stance.position.y -= drop + 0.00015;
      stance.updateWorldMatrix(false, true);
      for (const { hip, shin, shoe, pole, target, u, l, local } of legs) {
        const origin = hip.getWorldPosition(p);
        const d = axis.subVectors(target, origin).length();
        axis.normalize();
        const projection = (u * u - l * l + d * d) / (2 * d);
        const radius = Math.sqrt(Math.max(0, u * u - projection * projection));
        const tangent = wp.copy(pole).transformDirection(plate.matrixWorld);
        tangent.addScaledVector(axis, -tangent.dot(axis)).normalize();
        knee.copy(origin).addScaledVector(axis, projection).addScaledVector(tangent, radius);
        orient(hip, shin, knee);
        orient(shin, shoe, target);
        plate.getWorldQuaternion(wq);
        shoe.parent!.getWorldQuaternion(base).invert();
        shoe.quaternion.copy(base).multiply(wq).multiply(local).normalize();
        shoe.updateWorldMatrix(false, true);
      }
    },
  };
}

// The one-link controller supplies the measured support-frame lean. Solve
// balance cues in that same frame. Avoid cumulative rotations on seek or pause.
export function posturalPose(human: T.Group, stance: T.Group) {
  const frame = stance.getWorldQuaternion(new T.Quaternion());
  const offset = new T.Quaternion(),
    rotation = new T.Euler();
  function rotate(name: string) {
    const joint = human.getObjectByName(name)!;
    const rest = joint.quaternion.clone();
    const local = joint.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(frame);
    const undo = local.clone().invert().multiply(rest);
    return (x: number, z: number) => {
      offset.setFromEuler(rotation.set(x, 0, z, "ZXY"));
      joint.quaternion.copy(local).multiply(offset).multiply(undo).normalize();
    };
  }
  const neck = rotate("Neck");
  const arms = [-1, 1].map((side) => {
    const name = side < 0 ? "Right" : "Left";
    return { side, arm: rotate(name + "Arm"), elbow: rotate(name + "ForeArm") };
  });
  return (f: WorldFrame) => {
    const x = f.swayX + f.deckPitch,
      z = f.swayZ + f.deckRoll;
    const effort = Math.min(1, Math.hypot(f.copX, f.copZ) * 11.2);
    // Stabilise the gaze and abduct the arms in proportion to the estimated
    // balance correction. Motion at the elbows is an illustration, not a
    // second human dynamics model.
    neck(-0.819 * z, 0.819 * x);
    for (const { side, arm, elbow } of arms) {
      arm(
        0.88 * z + 0.31 * f.copZ - 0.048 * effort,
        side * 0.154 * effort - 0.912 * x - 0.48 * f.copX,
      );
      elbow(-0.163 * effort, 0.032 * side * effort);
    }
  };
}
