import type { RecordedFrame } from "./simulation";

type Sample = {
  pose: RecordedFrame["pose"];
  ballState?: Pick<NonNullable<RecordedFrame["ballState"]>, "speed" | "lost">;
};
export type ReviewSignal = ReturnType<typeof reviewSignal>;

// The ZYX platform's normal has world-Z projection cos(roll)*cos(pitch).
// Ignore invalid ball samples, including time spent beyond the deck.
export function speed(f: Sample) {
  const b = f.ballState;
  return b && !b.lost && Number.isFinite(b.speed) ? Math.max(0, b.speed * 1000) : null;
}
export function tilt(f: Sample) {
  const p = f.pose;
  const n = Math.cos(p[3]) * Math.cos(p[4]);
  return Number.isFinite(n) ? (Math.acos(Math.max(-1, Math.min(n, 1))) * 180) / Math.PI : null;
}
function maximum(data: (number | null)[]) {
  let value = 0,
    index = 0;
  data.forEach((v, i) => {
    if (v !== null && v > value) {
      value = v;
      index = i;
    }
  });
  return { value, index };
}

export function reviewSignal(frames: readonly Sample[]) {
  const velocities = frames.map(speed);
  const ballPeak = maximum(velocities);
  const ball = ballPeak.value >= 0.5;
  const values = ball ? velocities : frames.map(tilt);
  const { value, index } = ball ? ballPeak : maximum(values);
  const last = Math.max(1, frames.length - 1);
  const peak = frames.length > 1 && value >= (ball ? 0.5 : 0.01) ? index : null;

  // A 5-minute experiment can contain 9000 states. Keep one physical maximum
  // per bin, retaining its true time and never filling gaps between lost balls.
  const bins = Math.min(360, values.length);
  let stroke = "",
    shade = "",
    from = 0,
    lastX = 0,
    previousIndex = -1,
    connected = false;
  function finish() {
    if (connected) shade += "L" + lastX + " 100H" + from + "Z";
    connected = false;
  }
  for (let j = 0; j < bins; j++) {
    const start = Math.floor((j * values.length) / bins);
    const end = Math.floor(((j + 1) * values.length) / bins);
    let winner = -1,
      best = -1;
    for (let i = start; i < end; i++) {
      const v = values[i];
      if (v !== null && v > best) {
        best = v;
        winner = i;
      }
    }
    if (winner < 0) {
      finish();
      continue;
    }
    // A gap need not occupy a whole bin. A single lost frame inside a
    // long recording must also break the line between adjacent maxima.
    for (let i = previousIndex + 1; connected && i < winner; i++) {
      if (values[i] === null) finish();
    }
    previousIndex = winner;
    const x = Math.round((winner / last) * 2000);
    const y = peak == null ? 95 : Math.round(95 - (79 * best) / value);
    if (!connected) from = x;
    const point = (connected ? "L" : "M") + x + " " + y;
    stroke += point;
    shade += point;
    connected = true;
    lastX = x;
  }
  finish();
  return { values, peak, ball, value, stroke, shade, last };
}

const limit = (n: number, max: number) => Math.min(max, Math.max(0, n));

/** Positions are counted in recorded frames. A substep is 1/8 frame. */
export function beginSeek(track: ReviewSignal, index: number, width: number, x: number, y: number) {
  const { last, peak } = track;
  width = Math.max(1, width);
  const pick = peak !== null && Math.abs(x - (width * peak) / last) <= Math.min(10, width * 0.061);
  const here = Math.abs(x - (width * index) / last) <= 6;
  const at = pick ? peak : here ? index : limit((x * last) / width, last);
  return { last, width, top: y, x, fine: false, at, pick };
}
export type RailDrag = ReturnType<typeof beginSeek>;

// Fine mode is relative to the finger, never to a new viewport. Preserve the
// subframe remainder between moves and use hysteresis at the mode boundary.
export function moveSeek(held: RailDrag, x: number, y: number) {
  const fine = Math.abs(y - held.top) >= (held.fine ? 17 : 31);
  const scale = held.last / held.width;
  const gain = held.fine || fine ? Math.min(0.2, scale / 8) : scale;
  const at = limit(held.at + (x - held.x) * gain, held.last);
  return { ...held, x, at, fine, pick: false };
}

export const sampleSeek = (drag: RailDrag) => Math.round(drag.at * 8) / 8;
