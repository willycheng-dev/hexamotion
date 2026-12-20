import { MathUtils, Vector3 } from "three";
import { clamp, DEG, HOME } from "./kinematics";
import { dollyBetween, type CameraPose } from "./camera-move";
import { readMount } from "./measurement-layer";
import { isSphere } from "./test-bodies";
import type { VisualState } from "./scene";

export type Mount = "stage" | "deck" | "leg" | "ball";
export type Move = "reveal" | "crane" | "orbit" | "bearing" | "follow" | "still";
export interface Lens {
  mm: number;
  iris: number;
  focus: number;
}
export interface Shot extends Lens {
  mount: Mount;
  leg: number;
  height: number;
  x: number;
  y: number;
  yaw: number;
  pitch: number;
  distance: number;
}
export interface CameraKey extends Shot {
  u: number;
  camera: number;
  variant: number;
}
export interface Framing extends CameraPose, Lens {
  subject: boolean;
  camera: number;
  variant: number;
}
const { lerp } = MathUtils;
const wrap = (n: number) => (((n % 360) + 540) % 360) - 180;
const base: Shot = {
  mount: "stage",
  leg: 0,
  x: 0,
  y: 0,
  height: 0,
  yaw: -54,
  pitch: 25,
  distance: 1.74,
  mm: 36,
  iris: 0.2,
  focus: 0,
};
export function cameraTour(kind: Move, camera = 0, variant = 0): CameraKey[] {
  const key = (u: number, o: Partial<Shot> = {}): CameraKey => ({
    ...base,
    ...o,
    u,
    camera,
    variant,
  });
  switch (kind) {
    case "still":
      return [key(0, { iris: 0 })];
    case "crane":
      return [
        key(0, { pitch: 8, yaw: -82, mm: 39, distance: 2.2 }),
        key(1, { pitch: 85, yaw: -92, mm: 39, distance: 1.86, height: -0.03, iris: 0.12 }),
      ];
    case "orbit":
      return [
        key(0, { pitch: 20, yaw: -95, distance: 1.86 }),
        key(1, { pitch: 24, yaw: 76, distance: 1.83 }),
      ];
    case "bearing":
      return [
        key(0, {
          mount: "leg",
          pitch: 10,
          yaw: -18,
          height: -0.113,
          distance: 0.72,
          mm: 54,
          iris: 0.68,
        }),
        key(1, {
          mount: "leg",
          pitch: 24,
          yaw: 22,
          height: 0.145,
          distance: 0.71,
          mm: 62,
          iris: 0.82,
        }),
      ];
    case "follow":
      return [
        key(0, { mount: "ball", pitch: 38, yaw: -54, distance: 0.646, mm: 52, iris: 0.52 }),
        key(1, { mount: "ball", pitch: 23, yaw: 11, distance: 0.78, mm: 54, iris: 0.68 }),
      ];
    default:
      return [
        key(0, { distance: 1.8, mm: 37, yaw: -76, pitch: 26 }),
        key(0.46, { distance: 1.73, mm: 36, yaw: -34, pitch: 16, iris: 0.31 }),
        key(0.74, {
          mount: "leg",
          height: -0.03,
          distance: 0.85,
          mm: 44,
          yaw: -4,
          pitch: 17,
          iris: 0.7,
        }),
        key(1, { yaw: 21, pitch: 34, distance: 1.88, mm: 37 }),
      ];
  }
}

function resolve(key: CameraKey, f: VisualState, fixture: number, exploded: boolean): Framing {
  const aim = new Vector3(0, 0, 0.192 + fixture * 0.43 + (exploded ? 0.12 : 0));
  let yaw = key.yaw,
    distance = key.distance,
    subject = true;
  if (key.mount === "stage") distance *= (1 + fixture * 0.9) * (exploded ? 1.31 : 1);
  if (key.mount === "deck" || key.mount === "ball") {
    aim.set(f.pose[0], f.pose[1], f.pose[2] + 0.035 + (exploded ? 0.25 : 0));
    if (key.mount === "ball") {
      const ball =
        f.objects.find(
          (o) => o.id === (f.ballVector?.targetId ?? f.ballState?.targetId) && isSphere(o.type),
        ) ?? f.objects.find((o) => isSphere(o.type));
      if (
        ball &&
        Math.abs(ball.position.z - HOME[2]) < 0.52 &&
        Math.hypot(ball.position.x, ball.position.y) < 0.7
      )
        aim.copy(ball.position);
      else subject = false;
    }
  }
  if (key.mount === "leg") {
    const { a, b } = readMount(f, key.leg);
    aim.lerpVectors(a, b, 0.48);
    yaw += Math.atan2(a.y - f.basePose[1], a.x - f.basePose[0]) / DEG;
    if (exploded) aim.z += 0.105;
  }
  aim.add(new Vector3(key.x, key.y, key.height));
  const h = key.pitch * DEG,
    r = distance * Math.cos(h);
  const eye = new Vector3(
    r * Math.cos(yaw * DEG),
    r * Math.sin(yaw * DEG),
    distance * Math.sin(h),
  ).add(aim);
  eye.z = Math.max(0.046, eye.z);
  return {
    aim,
    eye,
    subject,
    mm: key.mm,
    iris: key.iris,
    focus: key.focus,
    camera: key.camera,
    variant: key.variant,
  };
}
/** A lens key is evaluated on this frame's mechanism, not on a cached
 * mesh transform. Mounted shots follow the moving plate, bearing or ball. */
export function lensAt(
  keys: CameraKey[],
  u: number,
  f: VisualState,
  fixture = 0,
  exploded = false,
) {
  const i = segment(keys, u);
  const k = keys[i],
    next = keys[i + 1];
  const a = resolve(k, f, fixture, exploded);
  if (!next || u <= k.u) return a;
  const b = resolve(next, f, fixture, exploded);
  const w = progress(k, next, u);
  const focus = (p: Framing) => p.focus || p.eye.distanceTo(p.aim);
  if (a.focus || b.focus) a.focus = lerp(focus(a), focus(b), w);
  dollyBetween(a, b, w, a);
  a.iris = lerp(a.iris, b.iris, w);
  a.mm = lerp(a.mm, b.mm, w);
  a.subject = a.subject && b.subject;
  return a;
}
export const maxShots = 16;
const margin = 0.012;
function segment(keys: CameraKey[], u: number) {
  let i = 0;
  while (i + 1 < keys.length && u >= keys[i + 1].u) i++;
  return i;
}
function progress(a: CameraKey, b: CameraKey, u: number) {
  const w = clamp((u - a.u) / (b.u - a.u), 0, 1);
  return w * w * (3 - 2 * w);
}
export function nearestShot(keys: CameraKey[], u: number) {
  return keys.reduce((id, k, i) => (Math.abs(k.u - u) < Math.abs(keys[id].u - u) ? i : id), 0);
}
export function keyAt(keys: CameraKey[], u: number) {
  const i = segment(keys, u),
    a = keys[i],
    b = keys[i + 1];
  if (!b || u <= a.u) return { ...a, u };
  const w = progress(a, b, u);
  const k = { ...a, u };
  if (a.mount === b.mount) {
    for (const attr of ["x", "y", "height", "pitch", "mm", "iris"] as const)
      k[attr] = lerp(a[attr], b[attr], w);
    k.yaw = wrap(a.yaw + wrap(b.yaw - a.yaw) * w);
    k.distance = Math.exp(lerp(Math.log(a.distance), Math.log(b.distance), w));
    if (a.focus && b.focus) k.focus = lerp(a.focus, b.focus, w);
  }
  return k;
}
export function insertShot(keys: CameraKey[], u: number) {
  u = clamp(u, 0, 1);
  const near = nearestShot(keys, u);
  if (keys.length >= maxShots || Math.abs(keys[near].u - u) < margin) return keys;
  return [...keys, keyAt(keys, clamp(u, 0, 1))].sort((a, b) => a.u - b.u);
}
export function moveShot(keys: CameraKey[], i: number, u: number) {
  const target = clamp(
    u,
    i > 0 ? keys[i - 1].u + margin : 0,
    i < keys.length - 1 ? keys[i + 1].u - margin : 1,
  );
  return keys.map((key, j) => (i === j ? { ...key, u: target } : key));
}

export function changeShot(key: CameraKey, change: Partial<Shot>): CameraKey {
  const k = { ...key, ...change };
  if (Math.abs(k.yaw) > 180) k.yaw = wrap(k.yaw);
  k.pitch = clamp(k.pitch, 2, 89.9);
  k.distance = clamp(k.distance, 0.35, 3.7);
  k.x = clamp(k.x, -0.52, 0.52);
  k.y = clamp(k.y, -0.52, 0.52);
  k.height = clamp(k.height, -0.235, 0.46);
  k.mm = clamp(k.mm, 21, 90);
  k.iris = clamp(k.iris, 0, 1);
  k.focus = k.focus ? clamp(k.focus, 0.12, 5.5) : 0;
  return k;
}
/** Vertical 24 mm gate. When changing to portrait retain a horizontal
 * safety gate for the mechanism instead of cutting off its side mounts. */
export function gateAngle(mm: number, aspect: number) {
  return (2 * Math.atan((12 / mm) * Math.max(1, 1.06 / aspect))) / DEG;
}
