import { recordedVector, sameTarget, targetDistance } from "./ball-reference";
import { MAZES } from "./mazes";
import { clamp, type Geometry } from "./kinematics";
import { PlaybackPaths, interpolated, recordingHz, exactFrame } from "./replay";
import type { RecordedFrame, Simulation } from "./simulation";
import type { VisualState } from "./scene";
import type { ApplicationSession } from "./applications";
import type { WorldFrame, WorldId } from "./worlds/types";
import { worldSnapshot } from "./worlds/measure-feed";
import { isWorld } from "./worlds/types";

type Pair = { id: WorldId; frame: WorldFrame };
export type MotionFrame = {
  index: number;
  state: RecordedFrame;
  view: VisualState;
  world?: WorldFrame;
};
const paired = new WeakMap<RecordedFrame, Pair>();

/** Associate the exact world state with the mechanics sample. A weak key
 * lets the same ring evict both; recording files keep the original schema.
 * This never saves video pixels or browser input. */
export function pairScene(sim: Simulation, apps: ApplicationSession) {
  sim.recent.enabled = true;
  sim.recent.onFrame = (frame) => {
    const id = apps.current.id;
    if (isWorld(id)) paired.set(frame, { id, frame: worldSnapshot(apps.world) });
  };
}

function blendWorld(frames: RecordedFrame[], index: number) {
  const i = Math.floor(index),
    a = paired.get(frames[i]),
    b = paired.get(frames[i + 1]);
  if (!a) return;
  const f = worldSnapshot(a.frame);
  if (!b || b.id !== a.id || a.frame.t > b.frame.t) return f;
  for (const k of Object.keys(f) as (keyof WorldFrame)[]) {
    f[k] += (b.frame[k] - f[k]) * (index - i);
  }
  return f;
}
/** Up to five seconds, ending at the displayed frame. A new tracked
 * object starts a new line, including when trimming or seeking backwards. */
export function trackingLine(frames: RecordedFrame[], index = frames.length - 1) {
  const points: number[] = [];
  const end = Math.min(frames.length - 1, Math.floor(index + 1e-8));
  for (let i = end; i >= 0 && points.length < 150; i--) {
    const state = frames[i].ballState;
    if (!state || state.lost || !sameTarget(frames[end], frames[i])) break;
    points.push(targetDistance(state, frames[i].gameTarget ?? frames[i].ballAim) * 1000);
  }
  return points.reverse();
}
export class MotionSource {
  private trails = new PlaybackPaths();
  constructor(
    readonly frames: RecordedFrame[],
    private g: Geometry,
    private gravity: number,
  ) {}
  get duration() {
    return Math.max(0, this.frames.length - 1) / recordingHz;
  }
  at(time: number): MotionFrame {
    const index = exactFrame(clamp(time * recordingHz, 0, this.frames.length - 1));
    const state = interpolated(this.frames, index);
    return {
      index,
      state,
      world: blendWorld(this.frames, index),
      view: {
        ...state,
        playback: true,
        recordedDeck: { frames: this.frames, index },
        ballVector: recordedVector(state),
        geometry: this.g,
        gravity: this.gravity,
        tracks: this.trails.read(this.frames, index),
        maze: MAZES.find((m) => m.id === state.mazeId) ?? null,
      },
    };
  }
}
export type Medium = "live" | "recent" | "record";
export function takeSource(sim: Simulation, medium: Medium, id?: WorldId) {
  if (medium === "live" || (id && medium === "record")) return;
  let frames = medium === "recent" ? sim.recent.read() : sim.record.slice();
  if (medium === "recent") {
    let i = frames.length - 1;
    while (i >= 0) {
      const pair = paired.get(frames[i]),
        next = frames[i + 1] && paired.get(frames[i + 1]);
      if (pair?.id !== id || (pair && next && pair.frame.t > next.frame.t)) break;
      i--;
    }
    frames = frames.slice(i + 1);
  }
  if (frames.length < 2) return;
  return new MotionSource(
    frames,
    { ...(medium === "recent" ? sim.geometry : (sim.recordGeometry ?? sim.geometry)) },
    sim.gravity,
  );
}
export interface Trim {
  start: number;
  end: number;
  speed: number;
}
export function cutSpan(cut: Trim) {
  return (cut.end - cut.start) / cut.speed;
}
export function trimClip(length: number, cut: Trim, update: Partial<Trim>): Trim {
  const min = Math.min(1 / recordingHz, length);
  const speed = clamp(update.speed ?? cut.speed, 0.25, 2);
  let start = clamp(update.start ?? cut.start, 0, length - min);
  let end = clamp(update.end ?? cut.end, min, length);
  if (update.end !== undefined) start = clamp(start, Math.max(0, end - 60 * speed), end - min);
  else end = clamp(end, start + min, Math.min(length, start + 60 * speed));
  return { start, end, speed };
}
