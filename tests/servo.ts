import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_GEOMETRY as g } from "../lib/kinematics";
import { stepCommand, stepResponse, servoInterval as dt, accelerationCap } from "../lib/servo";

test("acceleration cap reaches but never crosses the discrete velocity margin", () => {
  for (const maxJerk of [2, 3.7, 18, 40]) {
    const cfg = { ...g, maxJerk, maxAcceleration: 3 };
    for (let i = 0; i <= 2048; i++) {
      const budget = i / 5000;
      const a = accelerationCap(cfg, budget);
      let used = 0;
      for (let acc = a; acc > 0; acc -= dt * maxJerk) used += acc * dt;
      assert(used <= budget + 1e-11);
      if (a < 3) assert(Math.abs(used - budget) < 1e-11);
    }
  }
});

test("step planner settles the low-jerk 85 kg case seen in the calibration preview", () => {
  const { points } = stepResponse(
    { ...g, mass: 35, payload: 85, maxVelocity: 0.232, maxAcceleration: 2.1, maxJerk: 15 },
    1.05,
  );
  assert.equal(points.length, 721);
  for (const p of points.slice(-240)) {
    assert(Math.abs(p.position - 50) < 0.02);
    assert(Math.abs(p.velocity) < 0.2);
  }
});

test("432 single-axis moves respect speed, acceleration, jerk and converge for a fixed target", () => {
  let count = 0,
    escape = 0,
    peakTail = 0;
  for (const [mass, payload] of [
    [5, 0],
    [5, 300],
    [35, 85],
    [24, 50],
  ])
    for (const damping of [0.6, 1.05, 1.8])
      for (const maxVelocity of [0.075, 0.275])
        for (const maxJerk of [2, 16, 40])
          for (const maxAcceleration of [0.4, 3])
            for (const amp of [0.01, 0.05, 0.25]) {
              const opts = { ...g, mass, payload, maxVelocity, maxJerk, maxAcceleration };
              const a = {
                command: 0.4,
                target: 0.4 + amp,
                commandVelocity: 0,
                commandAcceleration: 0,
              };
              let tail = 0;
              for (let i = 0; i < 2160; i++) {
                const acc = a.commandAcceleration;
                stepCommand(a, opts, damping);
                assert(Math.abs(a.commandAcceleration) <= maxAcceleration + 1e-7);
                assert(Math.abs(a.commandAcceleration - acc) <= maxJerk * dt + 1e-7);
                assert(Math.abs(a.commandVelocity) <= maxVelocity + 1e-7);
                if (i > 2160 - 0.33 / dt) tail = Math.max(tail, Math.abs(a.command - a.target));
              }
              peakTail = Math.max(peakTail, tail);
              if (tail > 0.0002) escape++;
              count++;
            }
  console.log({ count, escape, peakTailMm: peakTail * 1e3 });
  assert.equal(count, 432);
  assert.equal(escape, 0);
});
