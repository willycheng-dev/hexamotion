import assert from "node:assert/strict";
import test from "node:test";
import { Simulation } from "../lib/simulation";
import { MAZES } from "../lib/mazes";
import { spheres } from "../lib/test-bodies";
import { lqrGain, PredictiveController, BallController, DEFAULT_CONTROL } from "../lib/controllers";

test("A ball crossing deck height inside a cutout never triggers floor contact", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.dynamic = false;
  for (const hole of MAZES[2].holes) {
    s.initialize();
    s.installMaze(MAZES[2]);
    s.spawn("ball", hole.x, hole.y, 0.08);
    let reached = false;
    for (let i = 0; i < 90; i++) {
      s.tick();
      if (Math.abs(s.ball!.z - 0.042) < 0.01) reached = true;
      assert.equal(s.ball!.contact, false);
      assert.equal(s.ball!.contactCount, 0);
      assert.equal(s.ball!.airborneCount + s.ball!.lostCount, 1);
    }
    assert(reached && s.ball!.lost);
  }
});

test("A low falling ball waits for floor contact before circle tracking, through five material changes", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  for (const type of spheres) {
    s.initialize();
    s.spawn(type, 0.08, 0, 0.12);
    s.setCircle(true);
    let contact = -1,
      noFloor = 0;
    for (let i = 0; i < 750; i++) {
      s.tick();
      const b = s.ball!;
      const touching = s.trackedBalls[0].contact;
      assert.equal(+touching, b.contactCount);
      assert.equal(b.totalCount, b.contactCount + b.airborneCount + b.lostCount);
      if (!touching && Math.abs(b.z - 0.042) < 0.014) noFloor++;
      if (touching && contact === -1) contact = i;
      if (contact === -1) {
        assert.equal(s.circleTarget.phase, "waiting");
        assert(s.time < 0.19);
      }
    }
    t.diagnostic(JSON.stringify({ type, contact, noFloor }));
    assert(contact >= 33 && contact <= 38);
    assert(noFloor > 0, "At least one low flight sample should remain ungrounded");
    assert(!s.ball!.lost && s.ball!.contact);
    assert.equal(s.circleTarget.phase, "capture");
  }
});

test("Tracking uses measured gravity, sphere inertia and centroid weighting, including zero gravity", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.control.kind = "LQR";
  s.control.rate = 60;
  s.gravity = 3.71;
  s.initialize();
  const validate = (factor: number) => {
    assert(Math.abs(s.rollingResponse - factor * s.gravity) < 1e-10);
    assert.deepEqual(s.controller.gain, lqrGain(1 / 60, 1, 3, s.rollingResponse));
  };
  s.spawn("ball", -0.065, 0, 0.045);
  validate(3 / 5);
  s.spawn("steel", 0.065, 0, 0.045);
  validate(5 / 7);
  s.ballControlMode = "group";
  s.measure();
  validate((3 / 5 + 5 / 7) / 2);
  s.ballControlMode = "selected";
  s.focusBallId = s.objects[0].id;
  s.measure();
  validate(3 / 5);
  s.clearObjects();
  validate(3 / 5);
  const solver = new PredictiveController();
  assert(Math.abs(solver.predict(0.08, 0, 30, 0.12, s.rollingResponse)) > 0);
  assert.equal(solver.predict(0.08, 0, 30, 0.12, 0), 0);
  s.gravity = 0;
  s.initialize();
  s.spawn("glass", 0, 0, 0.045);
  s.setAuto(true);
  for (let k = 0; k < 90; k++) s.tick();
  assert.deepEqual(s.controller.gain, [0, 0]);
  assert(s.target.every(Number.isFinite));
  assert(!s.ball!.contact);
});

test("A 58 mm orbit capped to 69.6 mm/s keeps steel and shell tracking bounded at two gravities", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  for (const g of [9.81, 3.71])
    for (const algorithm of ["PID", "LQR"] as const) {
      for (const type of ["ball", "steel"] as const) {
        s.gravity = g;
        s.control.kind = algorithm;
        s.initialize();
        s.spawn(type, 0.075, 0, 0.045);
        s.configureCircle({ radius: 0.058, speed: 0.103 });
        assert(s.setCircle(true));
        assert(Math.abs(s.circleEffectiveSpeed - 0.0696) < 1e-9);
        let sum = 0,
          count = 0;
        for (let frame = 0; frame < 240 * 12; frame++) {
          s.tick();
          if (frame >= 240 * 7) {
            sum += s.ball!.error ** 2;
            count++;
          }
        }
        const rmsMM = Math.sqrt(sum / count) * 1000;
        t.diagnostic(JSON.stringify({ g, algorithm, type, rmsMM }));
        const limit =
          g === 9.81 ? (algorithm === "PID" ? 3.6 : 2.5) : algorithm === "PID" ? 8.5 : 4.8;
        assert.equal(s.ball!.lost, false);
        assert(
          rmsMM < limit,
          algorithm + " " + type + " " + g + " m/s² orbit RMS " + rmsMM + " mm",
        );
      }
    }
});

test("Adaptive feedback has one clock per axis and the same response after swapping x and y", () => {
  const a = new BallController(),
    b = new BallController();
  const options = { ...DEFAULT_CONTROL, kind: "Adaptive" as const };
  function command(c: BallController, x: number, y: number) {
    return c.run(x, y, 0, 0, options, 1 / 120, 0.14);
  }
  const first = command(a, 0.05, 0.01);
  const swapped = command(b, 0.01, 0.05);
  assert.equal(first.pitch, -swapped.roll);
  assert.equal(first.roll, -swapped.pitch);
  for (let step = 1; step < 1200; step++) command(a, 0.05, 0.01);
  assert(Math.abs(a.last[0] + 0.05 * options.kp * 1.15) < 1e-11);
  assert(Math.abs(a.last[1] + 0.01 * options.kp * 0.95) < 1e-11);
  a.reset();
  assert.deepEqual(command(a, 0.05, 0.01), first);
});
