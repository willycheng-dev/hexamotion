import {
  actuatorDimensions,
  DEFAULT_GEOMETRY,
  endpoints,
  HOME,
  ik,
  jacobian,
  limits,
  solve,
  type Geometry,
} from "./kinematics";

// The settings editor and JSON loader must check exactly the same mechanics.
// A valid datum requires both enough travel and enough room inside the sleeve.
export function geometryIssue(g: Geometry) {
  if (
    !g ||
    !Object.keys(DEFAULT_GEOMETRY).every((k) => Number.isFinite(g[k as keyof Geometry])) ||
    g.baseRadius < 0.3 ||
    g.baseRadius > 0.55 ||
    g.topRadius < 0.2 ||
    g.topRadius > 0.38 ||
    g.minLength < 0.25 ||
    g.maxLength > 0.85 ||
    g.mass < 5 ||
    g.mass > 80 ||
    g.payload < 0 ||
    g.payload > 300 ||
    g.maxVelocity <= 0 ||
    g.maxVelocity > 0.3 ||
    g.maxAcceleration <= 0 ||
    g.maxAcceleration > 3 ||
    g.maxJerk <= 0 ||
    g.maxJerk > 40 ||
    g.maxForce <= 0 ||
    g.maxForce > 5000 ||
    g.tiltLimit <= 0 ||
    g.tiltLimit > Math.PI / 2 ||
    g.jointLimit <= 0 ||
    g.jointLimit > Math.PI / 2
  )
    return "幾何參數或限制無效";
  if (g.minLength >= g.maxLength) return "最長缸長必須大於最短缸長";
  if (actuatorDimensions(g.maxLength).rod + 0.01 > g.minLength + 1e-10)
    return "單級伸縮缸收納空間不足，請增加最短長度或縮短最大行程";
  const check = limits(HOME, g);
  if (check.angle >= g.jointLimit) return "原點接頭角度超限，請縮小兩個接點環的半徑差";
  if (!check.valid) return "新的幾何設定無法容納原點姿態";
  return "";
}

// A quasi-static reference only. J^T f cancels the gravity wrench about
// the deck origin (the point-load moment is −y for a positive x offset).
// Does not include moving links, fixtures, preload or dynamic accelerations.
export function calibration(g: Geometry, gravity: number, offset: number) {
  const points = endpoints(HOME, g);
  const length = ik(HOME, g)[0];
  const check = limits(HOME, g);
  const j = jacobian(HOME, g, [0, 0, 0, 0, 0, 0]);
  const reaction = [0, 0, (g.mass + g.payload) * gravity, 0, -g.payload * gravity * offset, 0];
  const forces = solve(
    j.map((_, i) => j.map((r) => r[i])),
    reaction,
  );
  const reserve = forces ? g.maxForce - Math.max(...forces.map(Math.abs)) : NaN;
  return {
    points,
    length,
    ...check,
    forces,
    reserve,
    clearance: g.minLength - actuatorDimensions(g.maxLength).rod - 0.01,
    issue: geometryIssue(g),
  };
}
