import type { RecordedFrame, Sample, Simulation } from "./simulation";
import { DEG, HOME, type Pose } from "./kinematics";

export const seriesColors = ["#f0f8ff", "#5be6cb", "#ff9763", "#9ab7ff", "#ecc870", "#dc9ddd"];
const comparisonColors = ["#71E5CB", "#FF9A60", "#e0ebff"];
export const axisNames = ["X", "Y", "Z", "Roll", "Pitch", "Yaw"] as const;
export const axisKeys = ["surge", "sway", "heave", "roll", "pitch", "yaw"] as const;
export type Axis = (typeof axisKeys)[number];
export type Channel =
  | Axis
  | "ball"
  | "trackX"
  | "trackY"
  | "speed"
  | "force"
  | "work"
  | "length"
  | "load"
  | "travel"
  | "error";
export type TraceRow = { t: number; values: number[] };
export interface Signal {
  key: string;
  xUnit: string;
  unit: string;
  names: string[];
  color: string[];
  samples: TraceRow[];
  // Suppress sub-pixel noise on idle axes. The readout still shows the measured values.
  minimumSpan: number;
  zero?: boolean;
}
export const displayPose = (pose: Pose, i: number) =>
  i < 3 ? (pose[i] - HOME[i]) * 1000 : pose[i] / DEG;
export const displayToAxis = (n: number, i: number) => (i < 3 ? HOME[i] + n / 1000 : n * DEG);
export const numberAt = (v: number | undefined, digits = 2) =>
  v != null && Number.isFinite(v)
    ? Math.abs(v) < 0.5 * 10 ** -digits
      ? (0).toFixed(digits)
      : v.toFixed(digits)
    : "—";
const saved = new WeakMap<RecordedFrame, Sample>();
export function asSample(f: RecordedFrame): Sample {
  const cached = saved.get(f);
  if (cached) return cached;
  const [x, y, z, roll, pitch, yaw] = f.pose.map((_, i) => displayPose(f.pose, i));
  const target = displayPose(f.target, 4);
  const aim = f.ballState && !f.ballState.lost ? (f.gameTarget ?? f.ballAim) : undefined;
  const r = {
    t: f.time,
    reference: f.target,
    targets: f.actuators.map((a) => a.target * 1000),
    commands: f.actuators.map((a) => a.command * 1000),
    ballAimX: aim ? aim.x * 1000 : NaN,
    ballAimY: aim ? aim.y * 1000 : NaN,
    ballPresent: !!f.ballState,
    ballX: (f.ballState?.x ?? 0) * 1000,
    ballY: (f.ballState?.y ?? 0) * 1000,
    ballV: f.ballState?.speed ?? 0,
    x,
    y,
    z,
    roll,
    pitch,
    yaw,
    target,
    actual: pitch,
    error: (f.target[4] - f.pose[4]) / DEG,
    lengths: f.actuators.map((a) => a.length * 1000),
    forces: f.actuators.map((a) => a.force),
    energy: f.workJ ?? NaN,
  };
  saved.set(f, r);
  return r;
}

/** Replay reads the captured run, never the most recent live experiment.
 * Older recordings without ball data or work leave an explicit gap. */
export function signalWindow(s: Simulation, windowSeconds = 30): Sample[] {
  const n = Math.round(windowSeconds * 30) + 1;
  if (s.replaying) {
    const right = Math.floor(s.replayIndex) + 1;
    return s.playback.slice(Math.max(0, right - n), right).map(asSample);
  }
  return s.history.slice(-n);
}
export const legName = (i: number) => "A" + String(i + 1).padStart(2, "0");
export const legs = Array.from({ length: 6 }, (_, i) => legName(i));
export function signal(samples: Sample[], channel: Channel, index = 0): Signal {
  const i = Math.min(5, Math.max(0, index)),
    axis = axisKeys.indexOf(channel as Axis);
  const plot = (
    key: string,
    unit: string,
    names: string[],
    minimumSpan: number,
    values: (s: Sample) => number[],
    color = seriesColors,
    zero = false,
  ): Signal => ({
    key,
    unit,
    xUnit: "s",
    names,
    color,
    samples: samples.map((s) => ({ t: s.t, values: values(s) })),
    minimumSpan,
    zero,
  });
  if (axis >= 0)
    return plot(
      axisNames[axis],
      axis < 3 ? "mm" : "°",
      ["實際", "目標", "誤差"],
      axis < 3 ? 1 : 0.2,
      (h) => {
        const actual = [h.x, h.y, h.z, h.roll, h.pitch, h.yaw][axis];
        const target = displayPose(h.reference, axis);
        return [actual, target, target - actual];
      },
      comparisonColors,
    );
  if (channel === "ball")
    return plot("球心", "mm", ["X", "Y"], 3, (h) =>
      h.ballPresent ? [h.ballX, h.ballY] : [NaN, NaN],
    );
  if (channel === "trackX" || channel === "trackY") {
    const x = channel === "trackX";
    return plot(
      x ? "追蹤 X" : "追蹤 Y",
      "mm",
      ["實際", "目標", "誤差"],
      3,
      (h) => {
        const actual = h.ballPresent ? (x ? h.ballX : h.ballY) : NaN,
          aim = x ? h.ballAimX : h.ballAimY;
        return [actual, aim, aim - actual];
      },
      comparisonColors,
    );
  }
  if (channel === "speed")
    return plot(
      "球速",
      "m/s",
      ["球速"],
      0.02,
      (h) => [h.ballPresent ? h.ballV : NaN],
      ["#65eacf"],
      true,
    );
  if (channel === "length")
    return plot(
      legName(i) + " · " + "長度",
      "mm",
      ["實際", "目標", "伺服"],
      0.5,
      (h) => [h.lengths[i], h.targets[i], h.commands[i]],
      ["#71E5CB", "#FF9A60", "#B6C8FF"],
    );
  if (channel === "error")
    return plot("六腿誤差", "mm", legs, 0.1, (h) => h.lengths.map((v, j) => h.targets[j] - v));
  if (channel === "force")
    return plot(legName(i) + " · " + "推力", "N", ["軸向力"], 2, (h) => [h.forces[i]], ["#ffaf73"]);
  if (channel === "load") return plot("六腿推力", "N", legs, 2, (h) => h.forces);
  if (channel === "travel") return plot("六腿長度", "mm", legs, 0.5, (h) => h.lengths);
  return plot("機械功", "J", ["機械功"], 1, (h) => [h.energy], ["#ffae72"], true);
}
export function fullCSV(rows: Sample[]) {
  const head = [
    "t",
    "pitch_target_deg",
    "pitch_actual_deg",
    "ball_x_mm",
    "ball_y_mm",
    "energy_J",
    "ball_speed_m_s",
    "x_mm",
    "y_mm",
    "z_mm",
    "roll_deg",
    "yaw_deg",
    "x_target_mm",
    "y_target_mm",
    "z_target_mm",
    "roll_target_deg",
    "yaw_target_deg",
    ...legs.flatMap((k) => [k + "_mm", k + "_target_mm", k + "_N"]),
    ...legs.map((k) => k + "_command_mm"),
    "ball_target_x_mm",
    "ball_target_y_mm",
  ];
  const body = rows.map((s) =>
    [
      s.t,
      s.target,
      s.actual,
      s.ballPresent ? s.ballX : NaN,
      s.ballPresent ? s.ballY : NaN,
      s.energy,
      s.ballPresent ? s.ballV : NaN,
      s.x,
      s.y,
      s.z,
      s.roll,
      s.yaw,
      ...[0, 1, 2, 3, 5].map((j) => displayPose(s.reference, j)),
      ...s.lengths.flatMap((n, j) => [n, s.targets[j], s.forces[j]]),
      ...s.commands,
      s.ballAimX,
      s.ballAimY,
    ]
      .map((v) => (Number.isFinite(v) ? String(v) : ""))
      .join(","),
  );
  return [head.join(","), ...body].join("\r\n");
}
export function seriesCSV(s: Signal) {
  const head = [s.xUnit, ...s.names.map((k) => k + " (" + s.unit + ")")].join(",");
  return (
    "\ufeff" +
    [
      head,
      ...s.samples.map((r) =>
        [r.t, ...r.values].map((v) => (Number.isFinite(v) ? String(v) : "")).join(","),
      ),
    ].join("\r\n")
  );
}
export function nearest(rows: TraceRow[], value: number) {
  let a = 0,
    b = rows.length - 1;
  while (a < b) {
    const m = (a + b) >> 1;
    if (rows[m].t < value) a = m + 1;
    else b = m;
  }
  if (a > 0 && value - rows[a - 1].t < rows[a].t - value) return a - 1;
  return a;
}
export function usefulStep(span: number, targetCount: number) {
  const desired = span / Math.max(1, targetCount);
  const order = 10 ** Math.floor(Math.log10(Math.max(1e-9, desired)));
  const k = desired / order;
  return order * (k <= 1 ? 1 : k <= 2 ? 2 : k <= 2.5 ? 2.5 : k <= 5 ? 5 : 10);
}
export function dataBounds(series: Signal, hidden: number[], gridHeight: number) {
  let min = Infinity,
    max = -Infinity;
  for (const row of series.samples) {
    for (let j = 0; j < row.values.length; j++) {
      const value = row.values[j];
      if (!Number.isFinite(value) || hidden.includes(j)) continue;
      if (value < min) min = value;
      if (value > max) max = value;
    }
  }
  const has = min !== Infinity;
  if (!has) max = min = 0;
  if (series.zero) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  const center = (min + max) * 0.5;
  const span = Math.max(series.minimumSpan, (max - min) * 1.14);
  const step = usefulStep(span, Math.max(2, Math.min(9, Math.floor(gridHeight / 29))));
  const low = Math.floor((series.zero && min >= 0 ? 0 : center - span * 0.5) / step) * step;
  const high = Math.ceil((center + span * 0.5) / step) * step;
  return { low, high: Math.max(low + step, high), step, has };
}
