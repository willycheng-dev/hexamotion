import type { WorldFrame } from "./types";

/** Clocked at controller rate instead of display rate. One bounded stream
 * covers the 15 s director buffer and the lead-in for its instruments. */
export type InstrumentPoint = {
  t: number;
  x: number;
  y: number;
  z: number;
  w?: number;
  floor5?: number;
  brace5?: number;
};
type Stream = { write: number; data: InstrumentPoint[] };
const channels = new WeakMap<WorldFrame, Stream>();
const archived = new WeakSet<WorldFrame>();
const capacity = 4096;

export function feed(
  f: WorldFrame,
  x: number,
  y: number,
  z: number,
  w = 0,
  floor5 = 0,
  brace5 = 0,
) {
  let stream = channels.get(f);
  if (!stream || (stream.write && stream.data[(stream.write - 1) % capacity].t > f.t)) {
    stream = { write: 0, data: [] };
    channels.set(f, stream);
  }
  const index = stream.write % capacity;
  const sample = (stream.data[index] ??= { t: 0, x: 0, y: 0, z: 0 });
  sample.t = f.t;
  sample.x = x;
  sample.y = y;
  sample.z = z;
  sample.w = w;
  sample.floor5 = floor5;
  sample.brace5 = brace5;
  stream.write++;
}

/** MotionSource freezes the simulator while the director uses its tape.
 * A snapshot only borrows the session ring; it cannot change its clock.
 * Playback frames contain numbers only, exactly like live frames. */
export function worldSnapshot(world: WorldFrame) {
  const snapshot = { ...world };
  const stream = channels.get(world);
  if (stream) channels.set(snapshot, stream);
  archived.add(snapshot);
  return snapshot;
}

export function onTape(f: WorldFrame) {
  return archived.has(f);
}

export interface Restart {
  fresh: boolean;
  oldest: number;
  end: number;
}
export function instrumentReader() {
  let start = 0,
    source: Stream | undefined;
  return (
    f: WorldFrame,
    push: (s: InstrumentPoint, sequence: number) => void,
    restore?: (change: Restart) => number | void,
  ) => {
    const stream = channels.get(f);
    if (!stream) return false;
    const oldest = Math.max(0, stream.write - capacity);
    let end = stream.write;
    // Upper bound. A subframe between controller ticks contains only data
    // measured up to that instant. No future readings leak into the plot.
    if (onTape(f)) {
      let low = oldest;
      while (low < end) {
        const mid = Math.floor((low + end) * 0.5);
        if (stream.data[mid % capacity].t <= f.t + 1e-8) low = mid + 1;
        else end = mid;
      }
    }
    if (source !== stream || start > end || start < oldest) {
      const from = restore?.({ fresh: source !== stream, oldest, end });
      start = Math.max(oldest, Math.min(end, from ?? oldest));
      source = stream;
    }
    while (start < end) {
      push(stream.data[start % capacity], start + 1);
      start++;
    }
    return true;
  };
}
