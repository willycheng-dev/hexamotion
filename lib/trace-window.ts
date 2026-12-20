import type { Cursor } from "./plot";
import type { Signal } from "./signals";

export type TraceWindow = {
  source: Signal;
  // Both marker indices address the frozen source, never the cropped result.
  cursor: Cursor;
  first: number;
  steps: number;
  rate: number;
};
export type TimeBase = {
  period: number;
  history: () => Signal;
  setPeriod: (seconds: number) => void;
  tracking: boolean;
};
const bound = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi));
const rate = 30;

export function freezeTrace(data: Signal, timeBase?: TimeBase): TraceWindow {
  const rows = data.samples,
    n = rows.length;
  if (!n) throw new RangeError("Cannot freeze an empty trace");
  // React can paint a few ticks behind the instrument. Preserve exactly the
  // points touched; prepend history without adding any future samples.
  const prefix = timeBase
    ? timeBase
        .history()
        .samples.filter((row) => row.t < rows[0].t)
        .slice(0, 900)
    : [];
  const first = prefix.length;
  const source = first ? { ...data, samples: prefix.concat(rows) } : data;
  return {
    source,
    first,
    steps: timeBase ? Math.round(timeBase.period * rate) : n - 1,
    rate: timeBase ? rate : 0,
    cursor: {
      a: first + Math.floor((n - 1) * 0.33),
      b: first + Math.round((n - 1) * 0.77),
      active: "a",
    },
  };
}
export function cropTrace(h: TraceWindow): Signal {
  return { ...h.source, samples: h.source.samples.slice(h.first, h.first + h.steps + 1) };
}
const lastStart = (h: TraceWindow, steps: number) =>
  Math.max(0, h.source.samples.length - 1 - steps);

export function focusMark(h: TraceWindow, key: "a" | "b", index = h.cursor[key]): TraceWindow {
  const i = bound(index, 0, h.source.samples.length - 1);
  const offscreen = i < h.first || i > h.first + h.steps;
  const first = offscreen
    ? bound(i - Math.round(h.steps * 0.5), 0, lastStart(h, h.steps))
    : h.first;
  return { ...h, first, cursor: { ...h.cursor, active: key, [key]: i } };
}

/** Zoom around a time coordinate; moving both fingers translates the window.
 * Clamp the range in whole sample intervals so that PNG, CSV and cursors agree. */
export function zoomTrace(h: TraceWindow, newSteps: number, pivot: number, destination: number) {
  const total = h.source.samples.length - 1;
  const steps = bound(
    Math.round(newSteps),
    h.rate ? rate / 2 : Math.min(total, 6),
    h.rate ? rate * 30 : total,
  );
  const anchor = h.first + pivot * h.steps;
  const first = bound(Math.round(anchor - destination * steps), 0, lastStart(h, steps));
  return { ...h, steps, first };
}

export function tracePeriod(h: TraceWindow, seconds: number) {
  if (!h.rate || !h.steps) return h;
  const { a, b, active } = h.cursor,
    steps = Math.round(seconds * h.rate);
  const centre = Math.abs(a - b) <= steps ? (a + b) * 0.5 : h.cursor[active];
  return zoomTrace(h, steps, (centre - h.first) / h.steps, 0.5);
}
