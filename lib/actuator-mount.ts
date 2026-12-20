import { Matrix4, Quaternion, Vector3 } from "three";

const UP = new Vector3(0, 0, 1);
const LOCAL_AXIS = new Vector3(0, 1, 0);

/** Installation datum of the lower seat. Local +Y is the stroke and +Z faces the cable socket. */
export function actuatorMount(anchor: Vector3) {
  const azimuth = Math.atan2(anchor.y, anchor.x);
  const radial = new Vector3(Math.cos(azimuth), Math.sin(azimuth), 0);
  const tangent = new Vector3(radial.y, -radial.x, 0);
  const neutral = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(tangent, UP, radial.negate()),
  );
  // Centre each connector rail on the web between two casting windows.
  const bay = ((Math.floor(azimuth / (Math.PI / 3)) + 0.5) * Math.PI) / 3;
  const cableSocket = new Vector3(Math.cos(bay), Math.sin(bay), 0)
    .multiplyScalar(Math.hypot(anchor.x, anchor.y) * 0.68)
    .setZ(0.102);
  return { neutral, cableSocket };
}

/** Swing the installed cylinder onto its measured axis without adding any twist at the seat. */
export function actuatorOrientation(mount: Quaternion, foundation: Quaternion, direction: Vector3) {
  const installed = foundation.clone().multiply(mount);
  const upright = LOCAL_AXIS.clone().applyQuaternion(installed);
  return new Quaternion().setFromUnitVectors(upright, direction).multiply(installed);
}

/** Centre of the moulded motor relief. The sleeve is built in Z-up
 * coordinates, then rotated to local +Y. Position is in the rig frame. */
export function motorOutlet(
  leg: { position: Vector3; quaternion: Quaternion },
  barrel: number,
  target = new Vector3(),
) {
  return target
    .set(0, (0.092 * barrel) / 0.345, 0.0635)
    .applyQuaternion(leg.quaternion)
    .add(leg.position);
}
