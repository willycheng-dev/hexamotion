import { Vector3 } from "three";
import { DEG } from "./kinematics";
import type { FixtureId } from "./application-fixtures";

// The control desk is read over the driver's shoulder. For the flatter
// fixtures, a higher angle exposes the fiducial marks or mating surfaces.
interface Framing {
  y: number;
  z: number;
  range: number;
  yaw: number;
  elevation: number;
}
export const payloadViews: Record<Exclude<FixtureId, "manual">, Framing> = {
  flight: { y: 0, z: 110, range: 500, yaw: -61, elevation: 28 },
  driving: { y: -14, z: 107, range: 525, yaw: -53, elevation: 29 },
  rail: { y: -25, z: 102, range: 541, yaw: 31, elevation: 37 },
  cinema: { y: 6, z: 109, range: 495, yaw: -66, elevation: 24 },
  camera: { y: -12, z: 63, range: 339, yaw: -62, elevation: 19 },
  marine: { y: -6, z: 79, range: 342, yaw: -57, elevation: 15 },
  optics: { y: 0, z: 68, range: 462, yaw: -82, elevation: 24 },
  docking: { y: 0, z: 70, range: 503, yaw: -57, elevation: 33 },
  balance: { y: 0, z: 31, range: 450, yaw: -79, elevation: 62 },
  machining: { y: 0, z: 53, range: 351, yaw: -68, elevation: 42 },
  photonics: { y: 0, z: 56, range: 410, yaw: -70, elevation: 34 },
  seismic: { y: 0, z: 108, range: 519, yaw: -60, elevation: 19 },
  vibration: { y: 0, z: 82, range: 459, yaw: -58, elevation: 24 },
};
export function payloadView(id: string) {
  return Object.hasOwn(payloadViews, id) ? payloadViews[id as keyof typeof payloadViews] : null;
}
export function localTarget(id: string, slide: number, target = new Vector3()) {
  const item = payloadView(id);
  const x = id === "vibration" || id === "seismic" ? slide : 0;
  return target.set(x, (item?.y ?? 0) * 0.001, (item?.z ?? 35) * 0.001);
}
export function trackingEye(id: string, aim: Vector3) {
  const { range, yaw, elevation } = payloadView(id) ?? payloadViews.driving;
  const h = elevation * DEG,
    a = yaw * DEG,
    r = range * 0.001;
  return new Vector3(Math.cos(a) * Math.cos(h), Math.sin(a) * Math.cos(h), Math.sin(h))
    .multiplyScalar(r)
    .add(aim);
}
