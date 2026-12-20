import { test } from "node:test";
import assert from "node:assert/strict";
import { Simulation } from "../lib/simulation";
import { DEG, DEFAULT_GEOMETRY, HOME } from "../lib/kinematics";
import { parseCommand, compileProgram } from "../lib/commands";
import {
  trainingMotion,
  readKeys,
  trajectoryPose,
  trajectoryLength,
  assessTrajectory,
} from "../lib/trajectory";

test("console and script grammar keep units and reject a broken script before movement", () => {
  for (const text of [
    "pose roll 7mm",
    "pose x 12deg",
    "pose roll --1deg",
    "actuator 8 length 400mm",
    "throw",
    "wait -4",
    "wait 10001",
  ])
    assert.equal(parseCommand(text), null);
  for (const text of [
    "pose roll -.2deg",
    "pose z 7.5 mm",
    "actuator 2 length 478mm",
    "controller pid",
    "controller cascaded PID",
    "controller adaptive",
    "wait 0",
  ])
    assert.notEqual(parseCommand(text), null);
  assert.equal(compileProgram("# wait\npose x 2mm\nhome\nxyz").error, 4);
  assert.equal(compileProgram("home\n".repeat(300)).error, 101);
  assert.equal(compileProgram("wait 20\nwait 200\n# reset").duration, 220);
});

test("program executes on the simulation clock, including reset, cancellation and an E-stop within the same tick", async () => {
  const s = await Simulation.create();
  try {
    const run = (n: number) => {
      for (let i = 0; i < n; i++) s.tick();
    };
    const arm = (text: string) => s.script.start(compileProgram(text));
    assert(!arm("pose roll 5deg\nhello"));
    run(20);
    assert.deepEqual(s.target, HOME);
    assert(arm("reset\npose pitch 5deg\nwait 500\nhome\nwait 500\nball.spawn\ncenter on"));
    run(120);
    assert.equal(s.target[4], 5 * DEG);
    assert.equal(s.objects.length, 0);
    run(120);
    assert.deepEqual(s.target, HOME);
    assert.equal(s.objects.length, 0);
    run(1);
    assert.equal(s.objects.length, 1);
    assert(s.auto);
    assert.equal(s.script.status, "done");
    arm("home\nwait 100\nreset");
    run(5);
    s.script.stop();
    run(60);
    assert.equal(s.objects.length, 1);
    arm("wait 100\nball.spawn");
    run(2);
    s.stop();
    s.release();
    run(100);
    assert.equal(s.objects.length, 1);
    arm("estop\nreset\nball.spawn");
    run(100);
    assert(s.estop);
    assert.equal(s.objects.length, 1);
    assert(!s.command("reset"));
    s.release();
    s.clearObjects();
    arm("ball.spawn\n".repeat(13));
    run(2);
    assert.equal(s.script.status, "error");
    assert.equal(s.objects.length, 12);
  } finally {
    s.dispose();
  }
});

test("smooth, finite pose cuts with a first frame at zero and no loop seam jump", async () => {
  const keys = trainingMotion().slice(0, -1);
  assert.equal(trajectoryLength(keys, "mirror"), 6.8);
  assert.equal(trajectoryLength(keys, "loop"), 5.4);
  assert.equal(trajectoryLength(trainingMotion(), "loop"), 5.2);
  for (const mode of ["once", "mirror", "loop"] as const) {
    const end = trajectoryLength(keys, mode);
    const last = mode === "once" ? keys.at(-1)!.pose : HOME;
    assert.deepEqual(trajectoryPose(keys, mode, end), last);
    for (const dt of [-0.0001, 0.0001])
      trajectoryPose(keys, mode, end + dt).forEach((x, i) => assert(Math.abs(x - last[i]) < 1e-7));
    assert.equal(assessTrajectory(keys, mode, DEFAULT_GEOMETRY).badIndex, -1);
  }
  assert.equal(readKeys([{}, null, 1, keys[2], keys[2], keys[1]]).length, 2);
  assert.equal(readKeys([keys[1], keys[2]])[0].t, 0);
  const s = await Simulation.create();
  try {
    s.trajectory = keys;
    s.trajectoryStyle = "once";
    assert(s.startTrajectory());
    for (let i = 1; i <= 1248; i++) {
      s.tick();
      if (i % 2 === 0)
        s.target.forEach((n, k) =>
          assert(Math.abs(n - trajectoryPose(keys, "once", i / 240)[k]) < 1e-6),
        );
    }
    assert.equal(s.scenario, "manual");
    s.pose.forEach((x, i) => assert(Math.abs(x - keys.at(-1)!.pose[i]) < 0.002));
    s.trajectory = [keys[0], { t: 2, pose: [0, 0, 0.48, 0.2, 0.2, 0] }];
    assert(!s.startTrajectory());
  } finally {
    s.dispose();
  }
});

test("recorded rig dimensions survive recalibration and old JSON remains readable", async () => {
  const s = await Simulation.create();
  try {
    s.startRecord();
    for (let i = 0; i < 100; i++) s.tick();
    s.recording = false;
    const old = JSON.parse(JSON.stringify(s.exportExperiment()));
    assert(s.applySettings({ ...s.geometry, baseRadius: 0.455 }));
    assert(s.replay());
    assert.equal(s.view().geometry.baseRadius, 0.42);
    s.endReplay();
    assert.equal(s.view().geometry.baseRadius, 0.455);
    const json = JSON.parse(JSON.stringify(s.exportExperiment()));
    assert(s.loadExperiment(json));
    s.replay();
    assert.equal(s.view().geometry.baseRadius, 0.42);
    s.endReplay();
    delete old.recordingGeometry;
    delete old.trajectoryStyle;
    assert(s.loadExperiment(old));
    assert.equal(s.record.length, 12);
    delete old.recording[3].actuators[5].temperature;
    assert(s.loadExperiment(old));
    assert.equal(s.record.length, 0);
    const id = s.plate;
    old.geometry.mass = 1e20;
    assert(!s.loadExperiment(old));
    assert.equal(s.plate, id);
    s.stop();
    assert(!s.loadExperiment(json));
    assert(s.estop);
  } finally {
    s.dispose();
  }
});
