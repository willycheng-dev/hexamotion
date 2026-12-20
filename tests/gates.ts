import assert from "node:assert/strict";
import { test } from "node:test";
import { Simulation } from "../lib/simulation";
import { MAZES } from "../lib/mazes";
import { Vector3, Quaternion } from "three";
const tide = MAZES.find((m) => m.id === "tide")!;
test("Gates run on a local slide, transmit force and stall against the ball", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.installMaze(tide);
  const gate = s.gates[0];
  s.spawn("ball", 0.075, -0.061, 0.045);
  let pushed = 0,
    collisions = 0,
    resisted = 0,
    limit = 0,
    drift = 0;
  for (let i = 0; i < 810; i++) {
    s.tick();
    const ball = s.trackedBalls[0];
    const slide = gate.position,
      other = s.gates[1].position;
    s.world.contactPair(s.objects[0].body.collider(0), gate.body.collider(0), (m) => {
      if (m.numSolverContacts()) collisions++;
    });
    const local = new Vector3()
      .copy(gate.body.translation())
      .sub(s.plate.translation())
      .applyQuaternion(new Quaternion().copy(s.plate.rotation()).invert());
    drift = Math.max(drift, Math.abs(local.y + 0.061), Math.abs(local.z - 0.05));
    pushed = Math.max(pushed, ball.x - 0.075);
    resisted = Math.max(resisted, -other - slide);
    limit = Math.max(limit, Math.abs(other), Math.abs(slide));
    assert(!ball.lost && ball.z > 0.025);
  }
  t.diagnostic(JSON.stringify({ pushed, collisions, resisted, limit, drift }));
  assert(collisions > 0 && pushed > 0.012 && resisted > 0.012);
  assert(limit <= 0.0602 && drift < 0.0002);
  const atBrake = gate.position;
  s.stop();
  for (let i = 0; i < 520; i++) s.tick();
  assert(Math.abs(gate.position - atBrake) < 0.001);
  s.release();
  for (let i = 0; i < 520; i++) s.tick();
  assert(Math.abs(gate.position - atBrake) > 0.025);
});
test("Maze replay keeps the board, exact measured travels and course progress", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.installMaze(tide);
  s.spawn("ball", tide.start.x, tide.start.y, 0.043);
  s.startRecord();
  for (let i = 0; i < 480; i++) s.tick();
  assert.equal(s.record.length, 60);
  const exp = s.exportExperiment();
  s.loadExperiment(JSON.parse(JSON.stringify(exp)));
  assert.equal(s.maze, null);
  s.replay();
  assert.equal(s.view().maze, tide);
  for (const f of exp.recording) {
    const v = s.view();
    assert.deepEqual(v.gateOffsets, f.gateOffsets);
    assert.deepEqual(v.objects, f.objects);
    assert.equal(v.checkpoint, 0);
    assert.equal(v.time, f.time);
    for (let k = 0; k < 8; k++) s.tick();
  }
  assert(s.paused);
  exp.recording[0].gateOffsets = [300, 0.02];
  s.loadExperiment(exp);
  assert.equal(s.record.length, 0);
});

import { PlaySession } from "../lib/play-session";
test("Changing activity, retry or starting a fresh game never releases the brake", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const p = new PlaySession(s);
  p.startMaze(MAZES.indexOf(tide));
  for (let i = 0; i < 90; i++) {
    s.tick();
    p.tick();
  }
  assert(p.active);
  s.stop();
  p.tick();
  assert(!p.active);
  p.retry();
  assert(s.estop && !p.active);
  p.selectMode("free");
  assert.equal(s.maze, null);
  assert(s.estop);
  assert.equal(s.brake.length, 6);
  p.startChallenge("energy");
  assert(s.estop && !p.active);
  s.release();
  p.startChallenge("energy");
  assert(p.active);
});
