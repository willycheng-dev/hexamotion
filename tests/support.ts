import { test } from "node:test";
import assert from "node:assert/strict";
import { Simulation, DT } from "../lib/simulation";
import { jacobian, HOME, DEG } from "../lib/kinematics";

function support(s: Simulation) {
  const J = jacobian(s.pose, s.geometry, s.basePose);
  return J[0].map((_, i) => J.reduce((sum, row, j) => sum + row[i] * s.actuators[j].force, 0));
}
function near(expected: number[], actual: number[], tolerance = 1e-4) {
  for (const [i, x] of expected.entries())
    assert(
      Math.abs(x - actual[i]) < tolerance,
      "expected " + x + ", got " + actual[i] + " at " + i,
    );
}
test("Kinematic support balances offset weight and sinusoidal forces at the actual center of mass", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.dynamic = false;
  s.initialize();
  s.setPayload(8, 0.06);
  for (let i = 0; i < 120; i++) s.tick();
  const W = 32 * 9.81;
  near([0, 0, W, 0, -8 * 0.06 * 9.81, 0], support(s));
  s.turbulence = true;
  const p = s.plate.worldCom(),
    x = p.x,
    z = p.z - s.pose[2];
  for (let i = 0; i < 480; i++) {
    s.tick();
    const ux = -15 * Math.sin(3.4 * s.time),
      uy = -10 * Math.sin(2.7 * s.time),
      uz = W - 4 * Math.cos(1.9 * s.time);
    near([ux, uy, uz, -z * uy, z * ux - x * uz, x * uy], support(s));
    assert.deepEqual(s.target, HOME);
  }
  s.stop();
  assert(!s.turbulence);
  s.release();
  s.tick();
  near([0, 0, W, 0, -8 * 0.06 * 9.81, 0], support(s));
});

test("Linear and angular impulse areas are preserved independently in kinematic telemetry", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.dynamic = false;
  s.initialize();
  for (let i = 0; i < 120; i++) s.tick();
  const base = support(s);
  const area = () => {
    const a = base.map(() => 0);
    for (let k = 0; k < 8; k++) {
      s.tick();
      for (const [j, x] of support(s).entries()) a[j] += (x - base[j]) * DT;
      assert.deepEqual(s.target, HOME);
    }
    s.tick();
    near(base, support(s));
    return a;
  };
  s.impulse();
  const linear = area();
  near([-1.2, 0.6, -0.25], linear);
  s.impulse("torque");
  const angular = area();
  near([0, 0, 0, -0.13, 0.1, 0], angular);
  t.diagnostic(JSON.stringify({ linear, angular }));
  s.impulse("torque");
  s.tick();
  s.stop();
  s.impulse();
  s.tick();
  near(base, support(s));
  s.release();
  s.tick();
  near(base, support(s));
});

test("Disabled drives consume zero current in either mode and finite readings survive rotating, off-axis loads", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  for (const d of [false, true]) {
    s.dynamic = d;
    s.initialize();
    s.setPayload(5, -0.087);
    s.setApplicationFixture("seismic");
    assert(s.setPose([0.008, 0, 0.494, DEG * 2, DEG * 4, -DEG * 1.5]));
    for (let i = 0; i < 360; i++) {
      s.tick();
      assert(
        s.actuators.every((a) =>
          [a.force, a.current, a.power, a.temperature].every(Number.isFinite),
        ),
      );
    }
    assert(!s.estop);
    const a = s.actuators[1];
    assert(Math.abs(a.force) > 1);
    a.failed = true;
    s.tick();
    assert.deepEqual([a.force, a.current, a.power], [0, 0, 0]);
  }
});
