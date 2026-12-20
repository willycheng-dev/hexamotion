import type { Point2 } from "./drawn-path";
import type { BallData, RecordedFrame } from "./simulation";

/** A moving reference, in metres on the deck. Maze targets already have
 * their own field, with the radius and the checkpoint number. */
export type BallAim = Point2 & { speed?: number } & (
    | { kind: "center" }
    | { kind: "circle"; radius: number }
    | { kind: "path"; points?: Point2[] }
  );

/** Keep each path revision once in JSON, even across a five minute capture.
 * In-memory frames retain a shared curve so the circular buffer can discard
 * its oldest frame and the editor can seek to any time in constant time. */
export function packGuides(frames: RecordedFrame[]): RecordedFrame[] {
  let previous: Point2[] | undefined;
  return frames.map((f) => {
    const a = f.ballAim;
    if (a?.kind !== "path") {
      previous = undefined;
      return f;
    }
    if (!a.points || a.points !== previous) {
      previous = a.points;
      return f;
    }
    return { ...f, ballAim: { kind: "path", x: a.x, y: a.y, speed: a.speed } };
  });
}

const point = (p: Point2) => !!p && [p.x, p.y].every((n) => Number.isFinite(n) && Math.abs(n) < 1);

/** Operate on the copy of the frame list, without mutating imported data. */
export function restoreGuides(frames: RecordedFrame[]) {
  let previous: Point2[] | undefined;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i],
      a = f?.ballAim;
    if (a === undefined) {
      previous = undefined;
      continue;
    }
    if (!point(a) || !f.ballState || !optionalReading(a.speed, 0, 10)) return false;
    if (a.kind === "path") {
      if (a.points !== undefined) {
        if (!Array.isArray(a.points) || a.points.length !== 192 || !a.points.every(point))
          return false;
        previous = a.points;
      } else {
        if (!previous) return false;
        frames[i] = { ...f, ballAim: { ...a, points: previous } };
      }
    } else {
      previous = undefined;
      if (a.kind === "center") {
        if (a.x !== 0 || a.y !== 0) return false;
      } else if (
        a.kind !== "circle" ||
        !Number.isFinite(a.radius) ||
        a.radius < 0.02 ||
        a.radius > 0.18
      )
        return false;
    }
  }
  return true;
}

/** A new take, radius or revised drawing is a cut, never a straight line
 * across the deck. The same rule applies to a change of tracked ball. */
export function blendAim(a: RecordedFrame, b: RecordedFrame, u: number) {
  const from = a.ballAim,
    to = b.ballAim;
  if (
    !from ||
    !to ||
    from.kind !== to.kind ||
    from.kind === "center" ||
    a.ballState?.targetId !== b.ballState?.targetId ||
    (from.kind === "path" && to.kind === "path" && from.points !== to.points) ||
    (from.kind === "circle" && to.kind === "circle" && from.radius !== to.radius)
  )
    return from;
  return {
    ...from,
    x: from.x + (to.x - from.x) * u,
    y: from.y + (to.y - from.y) * u,
    speed: between(from.speed, to.speed, u),
  };
}

// Extra channels are optional so earlier experiments remain readable.
// Never substitute the live world's state for a missing recording channel.
type Basic = "x" | "y" | "speed" | "error" | "spin" | "lost" | "contact";
const countKeys = ["airborneCount", "lostCount", "contactCount", "controlledCount"] as const;
const channels = ["vx", "vy", "z", "ax", "ay", "rmsRadius"] as const;
export type RecordedBall = Pick<BallData, Basic> &
  Partial<
    Pick<
      BallData,
      "targetId" | (typeof countKeys)[number] | Exclude<(typeof channels)[number], "ax" | "ay">
    >
  > & { ax?: number; ay?: number; members?: string };

function optionalReading(n: number | undefined, min = -Infinity, max = Infinity) {
  return n === undefined || (Number.isFinite(n) && n >= min && n <= max);
}
export function validBallState(b: RecordedBall | undefined) {
  return (
    b === undefined ||
    (!!b &&
      (b.targetId == null || Number.isSafeInteger(b.targetId)) &&
      (b.members === undefined ||
        (typeof b.members === "string" &&
          b.members.length < 206 &&
          /^\d{1,16}(?:\/\d{1,16}){0,11}$/.test(b.members))) &&
      [b.x, b.y, b.speed, b.error, b.spin].every(Number.isFinite) &&
      typeof b.lost === "boolean" &&
      typeof b.contact === "boolean" &&
      channels.every((k) => optionalReading(b[k])) &&
      countKeys.every(
        (k) => b[k] === undefined || (Number.isInteger(b[k]) && optionalReading(b[k], 0, 12)),
      ))
  );
}

export function targetDistance(b: RecordedBall, aim?: Point2) {
  return aim ? Math.hypot(b.x - aim.x, b.y - aim.y) : b.error;
}
export function distanceLabel(f: RecordedFrame) {
  return f.gameTarget
    ? "距離目標"
    : f.ballAim && f.ballAim.kind !== "center"
      ? "追蹤誤差"
      : "中心距離";
}
function between(a: number | undefined, b: number | undefined, u: number) {
  return a === undefined || b === undefined ? a : a + (b - a) * u;
}
function sameSphere(a: RecordedBall, b: RecordedBall) {
  // First contact affects controller readiness, never the identity of one sphere.
  return (
    a.targetId === b.targetId &&
    (a.targetId !== null || (a.members === b.members && a.controlledCount === b.controlledCount))
  );
}
export function blendBall(a: RecordedFrame, b: RecordedFrame, u: number, aim?: Point2) {
  const s = a.ballState,
    t = b.ballState;
  if (!s || !t || !sameSphere(s, t) || s.lost !== t.lost) return s;
  const mix = (x: number, y: number) => x + (y - x) * u;
  const ball: RecordedBall = {
    ...s,
    x: mix(s.x, t.x),
    y: mix(s.y, t.y),
    speed: mix(s.speed, t.speed),
    spin: mix(s.spin, t.spin),
    error: mix(s.error, t.error),
  };
  for (const k of channels) ball[k] = between(s[k], t[k], u);
  ball.error = targetDistance(ball, a.gameTarget ?? aim);
  return ball;
}
export function recordedVector(f: RecordedFrame) {
  const b = f.ballState;
  if (
    !b ||
    b.z === undefined ||
    b.vx === undefined ||
    b.vy === undefined ||
    b.ax === undefined ||
    b.ay === undefined
  )
    return;
  const { targetId, x, y, z, vx, vy, ax, ay, lost } = b;
  return {
    targetId,
    x,
    y,
    z,
    vx,
    vy,
    ax,
    ay,
    lost,
    reference: f.gameTarget ?? f.ballAim ?? { x: 0, y: 0 },
  };
}
export function sameTarget(a: RecordedFrame, b: RecordedFrame) {
  if (
    !a.ballState ||
    !b.ballState ||
    !sameSphere(a.ballState, b.ballState) ||
    a.mazeId !== b.mazeId ||
    a.checkpoint !== b.checkpoint ||
    a.gameTarget?.x !== b.gameTarget?.x ||
    a.gameTarget?.y !== b.gameTarget?.y
  )
    return false;
  const f = a.ballAim,
    g = b.ballAim;
  if (f?.kind !== g?.kind) return false;
  if (f?.kind === "path" && g?.kind === "path") return f.points === g.points;
  if (f?.kind === "circle" && g?.kind === "circle") return f.radius === g.radius;
  return true;
}
