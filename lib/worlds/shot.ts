import * as T from "three";

export type Vec3 = [number, number, number];

const eye = new T.Vector3(),
  axis = new T.Vector3(),
  focus = new T.Vector3();
const { degToRad, radToDeg, clamp, smoothstep } = T.MathUtils;

/** Narrow windows need horizontal clearance and a longer working distance.
 * Keep a real focal length on tall phones. Changing only FOV distorts the silhouettes.
 * targetAspect is the framing of the full shot at the supplied vertical FOV. */
export function frame(
  camera: T.PerspectiveCamera,
  aspect: number,
  from: Vec3,
  at: Vec3,
  degrees: number,
  targetAspect: number,
  offsetY = 0,
) {
  const ratio = Math.max(0.17, aspect);
  const scale = Math.max(1, targetAspect / ratio);
  const zoom = Math.min(
    1 + (scale - 1) * 0.45,
    Math.tan(degToRad(38)) / Math.tan(degToRad(degrees / 2)),
  );
  const fov = 2 * radToDeg(Math.atan(Math.tan(degToRad(0.5 * degrees)) * zoom));
  focus.set(...at);
  eye
    .set(...from)
    .sub(focus)
    .multiplyScalar(scale / zoom);
  camera.position.addVectors(eye, focus);
  camera.up.set(0, 1, 0);
  camera.lookAt(focus);
  updateLens(camera, aspect, fov, offsetY);
  return eye.length();
}
export function updateLens(camera: T.PerspectiveCamera, aspect: number, fov: number, offsetY = 0) {
  if (
    camera.aspect !== aspect ||
    camera.fov !== fov ||
    camera.projectionMatrix.elements[9] !== offsetY
  ) {
    camera.aspect = aspect;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    if (offsetY) {
      camera.projectionMatrix.elements[9] = offsetY;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
  }
}
export const cabinFov = (aspect: number, fov: number) =>
  clamp(fov + 8 * (1 - smoothstep(aspect, 0.45, 1.5)), 25, 90);
export function cabin(
  camera: T.PerspectiveCamera,
  aspect: number,
  seat: T.Object3D,
  from: Vec3,
  direction: Vec3,
  fov: number,
) {
  seat.updateWorldMatrix(true, false);
  camera.position.set(...from).applyMatrix4(seat.matrixWorld);
  camera.up.set(0, 1, 0).transformDirection(seat.matrixWorld);
  axis
    .set(...direction)
    .transformDirection(seat.matrixWorld)
    .add(camera.position);
  camera.lookAt(axis);
  updateLens(camera, aspect, cabinFov(aspect, fov));
}
export function portrait(aspect: number) {
  return 1 - smoothstep(aspect, 0.55, 1.53);
}
export function glowStamp(size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!,
    r = size / 2;
  const gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
  for (const [u, a] of [
    [0, 1],
    [0.06, 0.96],
    [0.12, 0.58],
    [0.22, 0.22],
    [0.48, 0.063],
    [0.74, 0.017],
    [1, 0],
  ])
    gradient.addColorStop(u, "rgba(255,255,255," + a + ")");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const stamp = new T.CanvasTexture(c);
  stamp.name = "Optical falloff";
  return stamp;
}
export function halo(
  parent: T.Object3D,
  stamp: T.Texture,
  color: T.ColorRepresentation,
  position: Vec3,
  r: number,
  opacity = 1,
) {
  const material = new T.SpriteMaterial({
    map: stamp,
    color,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    opacity,
  });
  const spot = new T.Sprite(material);
  parent.add(spot);
  spot.position.set(...position);
  spot.scale.set(r, r, 1);
  return spot;
}
