import { Quaternion, Vector3 } from "three";
import { blendAim, blendBall } from "./ball-reference";
import type { RecordedFrame } from "./simulation";
import { quaternion, type Pose } from "./kinematics";
import { BodyTrail } from "./body-trail";
import { isSphere } from "./test-bodies";

export const recordingHz = 30;
// Converting seconds or normalized progress back to a sample can land one
// floating-point step below the intended frame. Preserve deliberate subframes.
export function exactFrame(index: number) {
  const whole = Math.round(index);
  return Math.abs(index - whole) <= 2 * Number.EPSILON * Math.max(1, index) ? whole : index;
}
const capacity = recordingHz * 15;
/** Separate from an explicit experiment. The rolling buffer never replaces
 * the operator's saved run or tries to integrate rigid bodies backwards. */
export class RecentFrames {
  private samples: RecordedFrame[] = [];
  private cursor = 0;
  enabled = false;
  onFrame?: (frame: RecordedFrame) => void;
  get length() {
    return this.samples.length;
  }
  reset() {
    this.samples = [];
    this.cursor = 0;
  }
  write(frame: RecordedFrame) {
    this.samples[this.cursor++ % capacity] = frame;
    this.onFrame?.(frame);
  }
  read() {
    const index = (this.cursor - this.length) % capacity;
    return index
      ? [...this.samples.slice(index), ...this.samples.slice(0, index)]
      : [...this.samples];
  }
}

type Vec = { x: number; y: number; z: number };
type Quat = Vec & { w: number };
export function interpolated(frames: RecordedFrame[], index: number): RecordedFrame {
  const i = Math.floor(index),
    a = frames[i],
    b = frames[i + 1],
    u = index - i;
  if (!b || u < 1e-9 || a.fixtureId !== b.fixtureId || a.mazeId !== b.mazeId) return a;
  const mix = (x: number, y: number) => x + (y - x) * u;
  const vec = (p: Vec, q: Vec) => ({ x: mix(p.x, q.x), y: mix(p.y, q.y), z: mix(p.z, q.z) });
  const rotation = (p: Quat, q: Quat) => {
    const { x, y, z, w } = new Quaternion().copy(p).slerp(new Quaternion().copy(q), u);
    return { x, y, z, w };
  };
  const pose = (p: Pose, q: Pose) => p.map((x, j) => mix(x, q[j])) as Pose;
  const ballAim = blendAim(a, b, u);
  return {
    ...a,
    time: mix(a.time, b.time),
    workJ: a.workJ === undefined ? undefined : mix(a.workJ, b.workJ ?? a.workJ),
    ballAim,
    ballState: blendBall(a, b, u, ballAim),
    pose: pose(a.pose, b.pose),
    basePose: pose(a.basePose, b.basePose),
    target: pose(a.target, b.target),
    gateOffsets: a.gateOffsets?.map((x, j) => mix(x, b.gateOffsets?.[j] ?? x)),
    legFrames:
      a.legFrames && b.legFrames
        ? a.legFrames.map((leg, j) => {
            const r = b.legFrames![j];
            return {
              base: vec(leg.base, r.base),
              top: vec(leg.top, r.top),
              rotation: rotation(leg.rotation, r.rotation),
            };
          })
        : a.legFrames,
    specimenDisplacement:
      a.specimenDisplacement == null
        ? undefined
        : mix(a.specimenDisplacement, b.specimenDisplacement ?? 0),
    actuators: a.actuators.map((motor, j) => {
      const m = b.actuators[j];
      return {
        ...motor,
        length: mix(motor.length, m.length),
        force: mix(motor.force, m.force),
        velocity: mix(motor.velocity, m.velocity),
        acceleration: mix(motor.acceleration, m.acceleration),
        current: mix(motor.current, m.current),
        power: mix(motor.power, m.power),
        temperature: mix(motor.temperature, m.temperature),
        travel: mix(motor.travel, m.travel),
        command: mix(motor.command, m.command),
        commandVelocity: mix(motor.commandVelocity, m.commandVelocity),
        commandAcceleration: mix(motor.commandAcceleration, m.commandAcceleration),
        target: mix(motor.target, m.target),
      };
    }),
    objects: a.objects.map((o) => {
      const q = b.objects.find((m) => o.id === m.id && o.type === m.type);
      return q
        ? {
            ...o,
            position: vec(o.position, q.position),
            rotation: rotation(o.rotation, q.rotation),
          }
        : o;
    }),
  };
}

export class PlaybackPaths {
  readonly lines = new Map<number, BodyTrail>();
  private index = -1;
  reset() {
    this.lines.clear();
    this.index = -1;
  }
  read(frames: RecordedFrame[], index: number) {
    const at = Math.floor(index);
    if (at === this.index) return this.lines;
    if (at < this.index || at > this.index + 3) this.reset();
    const first = this.index < 0 ? Math.max(0, at - 72) : this.index + 1;
    for (let i = first; i <= at; i++) {
      const frame = frames[i];
      if (!frame.objects.length) continue;
      const q = quaternion(frame.pose).invert(),
        origin = new Vector3().fromArray(frame.pose);
      for (const o of frame.objects)
        if (isSphere(o.type)) {
          const deck = new Vector3().copy(o.position).sub(origin).applyQuaternion(q);
          const track = this.lines.get(o.id) ?? new BodyTrail(o.type);
          const prev = track.length ? track.at(track.length - 1) : null;
          if (prev)
            track.push(
              {
                x: (o.position.x + prev.x) / 2,
                y: (o.position.y + prev.y) / 2,
                z: (o.position.z + prev.z) / 2,
              },
              (frame.time + prev.time) / 2,
              { x: (deck.x + prev.deckX) / 2, y: (deck.y + prev.deckY) / 2 },
            );
          track.push(o.position, frame.time, deck);
          this.lines.set(o.id, track);
        }
    }
    this.index = at;
    for (const id of this.lines.keys())
      if (!frames[at].objects.some((o) => o.id === id)) this.lines.delete(id);
    return this.lines;
  }
}
