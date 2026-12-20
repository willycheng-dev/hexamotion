import { clamp, DEG, HOME, ik, limits, type Pose, type Geometry } from "./kinematics";
export type PoseKey = { t: number; pose: Pose };
export type RepeatStyle = "once" | "loop" | "mirror";
export const maximumKeys = 30;
export const legBounds = [120, 120, 140, 12, 12, 17];
export const emptyBase: Pose = [0, 0, 0, 0, 0, 0];

export const isPose = (p: unknown): p is Pose =>
  Array.isArray(p) && p.length === 6 && p.every(Number.isFinite);
const plausible = (p: Pose) =>
  p.every(
    (v, i) =>
      Math.abs(v - HOME[i]) <= (i < 2 ? 0.12 : i === 2 ? 0.14 : i === 5 ? 0.3 : Math.PI / 2) + 1e-8,
  );
export function readKeys(raw: unknown): PoseKey[] {
  if (!Array.isArray(raw)) return [];
  const keys = raw
    .filter(
      (f) =>
        f && Number.isFinite(f.t) && f.t >= 0 && f.t <= 3600 && isPose(f.pose) && plausible(f.pose),
    )
    .sort((a, b) => a.t - b.t)
    .filter((f, i, all) => !i || f.t > all[i - 1].t)
    .slice(0, maximumKeys);
  // Preserve intervals when deleting the first key or reading an older edit.
  const t0 = keys[0]?.t ?? 0;
  return keys.map((f) => ({ t: f.t - t0, pose: [...f.pose] as Pose }));
}
export function trajectoryLength(keys: PoseKey[], style: RepeatStyle) {
  const duration = keys.at(-1)?.t ?? 0;
  if (style === "mirror") return 2 * duration;
  if (
    style === "loop" &&
    keys.length > 1 &&
    keys[0].pose.some((v, i) => Math.abs(v - keys.at(-1)!.pose[i]) > 1e-9)
  )
    return duration + 2;
  return duration;
}
function mix(first: Pose, next: Pose, u: number): Pose {
  if (u <= 0) return [...first];
  if (u >= 1) return [...next];
  const k = u * u * (3 - 2 * u);
  return first.map((v, i) => v + (next[i] - v) * k) as Pose;
}
// Common clock for the scrubber and the 240 Hz simulation. A mismatched
// end pose blends home to the first key rather than teleporting at t = 0.
export function trajectoryPose(keys: PoseKey[], style: RepeatStyle, time: number): Pose {
  const end = keys.at(-1);
  if (!end) return [...HOME];
  if (!(end.t > 0) || keys.length < 2) return [...end.pose];
  const total = trajectoryLength(keys, style);
  let t = Math.max(0, time);
  if (style === "once") t = Math.min(t, total);
  else t %= total;
  if (t > end.t && style === "mirror") t = total - t;
  if (t > end.t && style === "loop")
    return mix(end.pose, keys[0].pose, (t - end.t) / (total - end.t));
  const i = keys.findIndex((f) => f.t >= t);
  if (i < 0) return [...end.pose];
  if (!i) return [...keys[0].pose];
  const a = keys[i - 1],
    b = keys[i];
  return mix(a.pose, b.pose, clamp((t - a.t) / (b.t - a.t), 0, 1));
}
export function assessTrajectory(
  keys: PoseKey[],
  style: RepeatStyle,
  g: Geometry,
  base: Pose = emptyBase,
) {
  const positions = keys.slice();
  const total = trajectoryLength(keys, style);
  if (style === "loop" && keys.length > 1 && total > keys.at(-1)!.t)
    positions.push({ t: total, pose: keys[0].pose });
  let peak = 0,
    margin = Infinity,
    badIndex = -1;
  const points: { t: number; pose: Pose; lengths: number[] }[] = [];
  for (let i = 0; i < positions.length; i++) {
    const b = positions[i],
      a = positions[Math.max(0, i - 1)];
    if (
      !isPose(b.pose) ||
      !plausible(b.pose) ||
      !Number.isFinite(b.t) ||
      b.t > 3600 ||
      (!i ? b.t !== 0 : b.t <= a.t)
    )
      return { badIndex: i, peak, margin, points };
    for (let k = i ? 1 : 32; k <= 32; k++) {
      const pose = mix(a.pose, b.pose, k / 32);
      const t = a.t + ((b.t - a.t) * k) / 32;
      const check = limits(pose, g, base),
        lengths = ik(pose, g, base);
      const prior = points.at(-1);
      if (prior)
        for (let leg = 0; leg < 6; leg++)
          peak = Math.max(peak, Math.abs(lengths[leg] - prior.lengths[leg]) / (t - prior.t));
      margin = Math.min(margin, check.stroke);
      if (!check.valid && badIndex === -1) badIndex = i;
      points.push({ t, pose, lengths });
    }
  }
  return { badIndex, peak, margin, points };
}
export function trainingMotion(): PoseKey[] {
  return [
    { t: 0, pose: [...HOME] },
    { t: 1.6, pose: [0.035, -0.022, 0.52, 2.5 * DEG, -5 * DEG, 7 * DEG] },
    { t: 3.4, pose: [-0.025, 0.03, 0.45, -4 * DEG, 3 * DEG, -8 * DEG] },
    { t: 5.2, pose: [...HOME] },
  ];
}
