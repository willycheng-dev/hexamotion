import { MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from "three";
import type { WorldId, WorldView } from "./types";

interface Hold {
  freeze(): boolean;
  dissolve(remaining: number): void;
}

// Only these camera pairs share a clear exterior route around their subject.
// Glass, cabin interiors, monitors, probes and cutaways use an optical dissolve.
const routes: Partial<Record<WorldId, readonly [number, number]>> = {
  flight: [0, 3],
  driving: [0, 3],
  marine: [0, 3],
  docking: [0, 3],
  balance: [0, 1],
};
export function jointRoute(id: WorldId, a: number, b: number) {
  const pair = routes[id];
  return (
    !!pair &&
    Math.floor(a / 4) === Math.floor(b / 4) &&
    Math.min(a % 4, b % 4) === pair[0] &&
    Math.max(a % 4, b % 4) === pair[1]
  );
}
const twist = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const blend = (from: number, to: number, w: number) => from + (to - from) * w;

/** Camera and point of focus in a Y-up shot. The orbit stays outside the
 * subject, even when an aircraft changes from a close pass to a tail view. */
class View {
  readonly aim = new Vector3();
  distance = 0;
  azimuth = 0;
  elevation = 0;
  focal = 0;
  shift = 0;
  read(camera: PerspectiveCamera, distance: number) {
    const z = this.aim.set(0, 0, 1).applyQuaternion(camera.quaternion);
    this.azimuth = Math.atan2(z.x, z.z);
    this.elevation = Math.asin(MathUtils.clamp(z.y, -1, 1));
    this.distance = distance;
    this.aim.multiplyScalar(-distance).add(camera.position);
    const e = camera.projectionMatrix.elements;
    this.focal = e[5];
    this.shift = e[9];
    return this;
  }
}

/** Used exclusively for a live human-operated shot change. No timing state
 * is carried to recorded samples, deterministic replay, thumbnails or PNGs. */
export class CameraTransition {
  private old?: View;
  private destination = new View();
  private delta = new Vector3();
  private now = new Vector3();
  private backup = new Vector3();
  private rotation = new Quaternion();
  private sensor = new Matrix4();
  private unproject = new Matrix4();
  private seen = false;
  private started = -1;
  private duration = 0;
  private reference = 0;
  private overlap = false;
  readonly kind: "orbit" | "dissolve" | "arrive";
  constructor(
    id: WorldId,
    subject: WorldView,
    from: number,
    to: number,
    hold: Hold,
    entry = false,
    interrupted = false,
  ) {
    if (entry) {
      this.kind = "arrive";
      this.duration = 480;
      hold.dissolve(0);
    } else if (!interrupted && jointRoute(id, from, to) && subject.optics?.focus) {
      this.kind = "orbit";
      this.old = new View().read(subject.camera, subject.optics.focus);
      hold.dissolve(0);
    } else {
      this.kind = "dissolve";
      this.overlap = hold.freeze();
      this.duration = from % 4 === to % 4 ? 248 : 264;
    }
  }
  /** Temporarily expose the interpolated camera to the physical renderer,
   * restoring the exact requested shot before any other consumer sees it. */
  expose(world: WorldView, hold: Hold, draw: () => void, stamp?: number) {
    const time = stamp ?? performance.now();
    const first = this.started < 0;
    if (first) this.started = time;
    const optics = world.optics;
    const focus = optics?.focus;
    const camera = world.projection?.()?.camera ?? world.camera;
    const arc = this.old;
    if (arc && focus) {
      const to = this.destination.read(camera, focus);
      if (!this.seen) {
        this.delta.subVectors(arc.aim, to.aim);
        this.reference = to.azimuth;
        const angle =
          Math.abs(twist(arc.azimuth - to.azimuth)) + Math.abs(arc.elevation - to.elevation) * 0.56;
        this.duration = Math.min(798, 411 + angle * 137);
        this.seen = true;
      }
    }
    const t = this.duration ? MathUtils.clamp((time - this.started) / this.duration, 0, 1) : 1;
    if (t >= 1) {
      hold.dissolve(0);
      draw();
      return false;
    }
    const amount = 1 - t * t * (3 - 2 * t);
    this.backup.copy(camera.position);
    this.rotation.copy(camera.quaternion);
    this.sensor.copy(camera.projectionMatrix);
    this.unproject.copy(camera.projectionMatrixInverse);
    const e = camera.projectionMatrix.elements;
    try {
      if (arc && optics && focus) {
        const to = this.destination;
        const angle = twist(arc.azimuth - this.reference);
        const yaw = to.azimuth + angle * amount;
        const pitch = blend(to.elevation, arc.elevation, amount);
        const gain = 1 + 0.065 * Math.sin(Math.PI * amount) ** 2;
        const distance =
          Math.exp(blend(Math.log(to.distance), Math.log(arc.distance), amount)) * gain;
        this.now.copy(to.aim).addScaledVector(this.delta, amount);
        camera.position
          .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
          .multiplyScalar(distance)
          .add(this.now);
        camera.lookAt(this.now);
        optics.focus = distance;
        e[5] = blend(to.focal, arc.focal, amount);
        e[0] = e[5] / camera.aspect;
        e[9] = blend(to.shift, arc.shift, amount);
      } else {
        if (this.overlap) hold.dissolve(1 - MathUtils.smoothstep(t, 0, 0.72));
        // A short optical push. The principal point stays fixed: the image
        // sensors, alignment targets and horizon do not drift sideways.
        const zoom = 1 + (this.kind === "arrive" ? 0.036 : 0.019) * amount;
        e[0] *= zoom;
        e[5] *= zoom;
      }
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      draw();
      // A first visit may have to upload textures or link an additional
      // shader. Start the clock when the first new frame can be presented.
      if (first && stamp === undefined) this.started = performance.now();
    } finally {
      camera.position.copy(this.backup);
      camera.quaternion.copy(this.rotation);
      camera.projectionMatrix.copy(this.sensor);
      camera.projectionMatrixInverse.copy(this.unproject);
      camera.updateMatrixWorld();
      if (arc && optics) optics.focus = focus;
    }
    return true;
  }
}
