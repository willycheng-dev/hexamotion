import { axisNames, displayPose, legs, numberAt } from "./signals";
import type { RecordedFrame } from "./simulation";

export type PairField = "length" | "pose" | "force";
type State = Pick<RecordedFrame, "actuators" | "pose">;

function reading(s: State, field: PairField, i: number) {
  if (field === "pose") return displayPose(s.pose, i);
  return field === "force" ? s.actuators[i].force : s.actuators[i].length * 1000;
}

export function signedReading(n: number, digits: number) {
  const s = numberAt(n, digits);
  return Number(s) > 0 ? "+" + s : s;
}

/** Difference of the actual readings, never of rounded displays or commands.
 *  Length is the joint-to-joint distance. Pose is XYZ relative to HOME in mm
 *  and roll/pitch/yaw in degrees, matching the live instrumentation. */
export function compareStates(a: State, b: State, field: PairField) {
  const names = field === "pose" ? axisNames : legs;
  const rows = names.map((name, i) => {
    const angle = field === "pose" && i >= 3;
    const unit: "mm" | "N" | "°" = field === "force" ? "N" : angle ? "°" : "mm";
    const from = reading(a, field, i),
      to = reading(b, field, i);
    return { name, from, to, unit, diff: to - from, digits: field === "force" ? 1 : 2 };
  });
  // Compare like units only. A tenth of a newton must never masquerade
  // as a full-scale impulse just because the other five legs are quiet.
  const spans: Record<string, number> = { mm: 1, "°": 1, N: 5 };
  for (const row of rows) spans[row.unit] = Math.max(spans[row.unit], Math.abs(row.diff));
  return rows.map((r) => ({ ...r, ratio: r.diff / spans[r.unit] }));
}

// Preserve low and high transients in time order. Min and max remain
// separate even when both fall in the same screen column on a long tape.
export function comparisonTrace(tape: State[], field: PairField, index: number) {
  const data = tape.map((f) => reading(f, field, index));
  const hi = Math.max(...data),
    lo = Math.min(...data);
  const span = Math.max(hi - lo, field === "force" ? 1 : 0.1);
  const y = (n: number) => 50 - (80 * (n - (hi + lo) / 2)) / span;
  const x = (i: number) => (1000 * i) / Math.max(1, data.length - 1);
  let path = "";
  const step = Math.max(1, Math.ceil(data.length / 350));
  const sample = (i: number) => {
    path += (path ? "L" : "M") + x(i).toFixed(1) + " " + y(data[i]).toFixed(1);
  };
  for (let i = 0; i < data.length; i += step) {
    let a = i,
      b = i;
    const end = Math.min(i + step, data.length);
    for (let j = i + 1; j < end; j++) {
      if (data[j] < data[a]) a = j;
      if (data[j] > data[b]) b = j;
    }
    if (!i && a && b) sample(0);
    sample(Math.min(a, b));
    if (a !== b) sample(Math.max(a, b));
    if (end === data.length && Math.max(a, b) < end - 1) sample(end - 1);
  }
  return { x, y, path };
}
