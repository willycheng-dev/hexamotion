import { clamp, fk, ik, limits, type Geometry, type Pose } from "./kinematics";

/** Cartesian command bounds in addition to the mechanical stroke and joint limits. */
export function clipCommand(p: Pose, g: Geometry): Pose {
  const maxima = [0.12, 0.12, 0.62, g.tiltLimit, g.tiltLimit, 0.3];
  return p.map((x, i) => clamp(x, i === 2 ? 0.34 : -maxima[i], maxima[i])) as Pose;
}

/** Solve a one-leg adjustment without silently moving the other five targets.
 * Seed from the last accepted command, not the lagging measured platform. */
export function solveStroke(
  lengths: number[],
  i: number,
  length: number,
  seed: Pose,
  g: Geometry,
  base: Pose,
) {
  const changed = lengths.slice();
  changed[i] = length;
  const result = fk(changed, seed, g, base);
  if (!result.valid || length < g.minLength || length > g.maxLength)
    return { ...result, valid: false };
  const pose = clipCommand(result.pose, g);
  const valid =
    pose.every((n, j) => Math.abs(n - result.pose[j]) < 1e-8) && limits(pose, g, base).valid;
  return { valid, pose, residual: result.residual };
}

/** Conservative numeric estimate for the manual ruler. This is a local
 * interval about the current pose, not a claim about all FK solutions.
 * Every request is solved again before changing the live command. */
export function strokeBand(seed: Pose, i: number, g: Geometry, base: Pose) {
  const lengths = ik(seed, g, base);
  const current = lengths[i];
  function edge(end: number) {
    let inner = current,
      outer = end;
    const reachable = (x: number) => solveStroke(lengths, i, x, seed, g, base).valid;
    for (let j = 1; j <= 8; j++) {
      const test = current + ((end - current) * j) / 8;
      if (!reachable(test)) {
        outer = test;
        break;
      }
      inner = test;
    }
    for (let n = 0; n < 15 && Math.abs(outer - inner) > 0.000005; n++) {
      const mid = (inner + outer) / 2;
      if (reachable(mid)) inner = mid;
      else outer = mid;
    }
    return inner;
  }
  return {
    low: Math.ceil(10000 * edge(g.minLength)) / 10,
    high: Math.floor(10000 * edge(g.maxLength)) / 10,
  };
}
