import { clamp, type Geometry } from "./kinematics";

export const servoInterval = 1 / 240;
const DT = servoInterval;
type Command = {
  target: number;
  command: number;
  commandVelocity: number;
  commandAcceleration: number;
};
// Sum the discrete braking curve. This keeps target velocity attainable
// without exceeding the configured jerk on the way back to zero acceleration.
export function accelerationCap(g: Geometry, margin: number) {
  if (margin <= 0) return 0;
  const da = g.maxJerk * DT;
  // Largest a such that sum_{i=0..n-1} (a - i·da)·DT ≤ margin.
  // The knee between n and n+1 samples is da·DT·n(n+1)/2.
  const n = Math.max(1, Math.ceil((Math.sqrt(1 + (8 * margin) / (da * DT)) - 1) / 2));
  return Math.min(g.maxAcceleration, margin / (DT * n) + da * (n - 1) * 0.5);
}

export function stepCommand(a: Command, g: Geometry, damping: number) {
  // In the linear region this is the original second-order feedback law,
  // e'' + 2ζω e' + ω² e = 0. Hard jerk limiting alone introduces enough
  // phase lag for large steps to oscillate indefinitely. Start braking as a
  // function of both remaining travel and velocity error. Conservative
  // S-curve envelopes reserve part of the available jerk for retargeting.
  const wn = 18 / Math.sqrt(1 + (g.payload / g.mass) * 0.25);
  const remaining = a.target - a.command;
  const limit = Math.min(
    g.maxVelocity,
    Math.sqrt(g.maxAcceleration * Math.abs(remaining)),
    0.72 * Math.cbrt(g.maxJerk * remaining * remaining),
  );
  const desired = clamp((wn * remaining) / (2 * damping), -limit, limit);
  const speedError = desired - a.commandVelocity;
  const cap = Math.min(
    Math.sqrt(g.maxJerk * Math.abs(speedError)),
    accelerationCap(g, g.maxVelocity - Math.sign(speedError) * a.commandVelocity),
  );
  const acc = clamp(2 * damping * wn * speedError, -cap, cap);
  a.commandAcceleration += clamp(acc - a.commandAcceleration, -g.maxJerk * DT, g.maxJerk * DT);
  a.commandVelocity += a.commandAcceleration * DT;
  a.command = clamp(a.command + a.commandVelocity * DT, g.minLength, g.maxLength);
}

export function stepResponse(g: Geometry, damping: number) {
  const span = Math.max(0, Math.min(0.05, g.maxLength - g.minLength));
  const start = (g.maxLength + g.minLength - span) / 2;
  const a = { target: start + span, command: start, commandVelocity: 0, commandAcceleration: 0 };
  const points = [];
  for (let i = 0; i <= 720; i++) {
    points.push({
      t: i * servoInterval,
      position: (a.command - start) * 1000,
      velocity: a.commandVelocity * 1000,
      acceleration: a.commandAcceleration,
    });
    stepCommand(a, g, damping);
  }
  return { points, span: span * 1000 };
}
