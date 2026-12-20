import { test } from "node:test";
import assert from "node:assert/strict";
import { Simulation } from "../lib/simulation";
import { estimateFlight } from "../lib/launch";
import { DEG } from "../lib/kinematics";

test("Slow replay and random seeks preserve every body and do not overwrite an explicit experiment", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.recent.enabled = true;
  s.startRecord();
  s.spawn("glass", 0, 0.03, 0.12);
  for (let i = 0; i < 240; i++) s.tick();
  s.recording = false;
  const recording = JSON.stringify(s.record);
  for (let i = 0; i < 240 * 15; i++) s.tick();
  s.spawn("rubber", -0.08, -0.06, 0.2);
  for (let i = 0; i < 124; i++) s.tick();
  assert.equal(s.recent.length, 450);
  const last = s.snapshot();
  s.paused = true;
  s.speed = 2;
  s.replay(true);
  s.speed = 0.25;
  const a = s.playback.at(-1)!,
    b = s.playback.at(-2)!;
  assert(Math.abs(a.time - s.playback[0].time - 449 / 30) < 1e-8);
  s.seekReplay(448.5 / 449);
  let view = s.view();
  assert.equal(view.objects.length, 2);
  assert(view.tracks!.has(view.objects[1].id));
  const z = view.objects[1].position.z;
  assert(Math.abs(z - (a.objects[1].position.z + b.objects[1].position.z) / 2) < 1e-8);
  const q = view.objects[1].rotation;
  assert(Math.abs(Math.hypot(q.x, q.y, q.z, q.w) - 1) < 2e-6);
  s.seekReplay(0);
  view = s.view();
  assert.equal(view.objects.length, 1);
  assert.equal(view.tracks!.size, 1);
  s.seekReplay(1);
  assert.deepEqual(s.view().objects, a.objects);
  assert.deepEqual(s.snapshot(), last);
  s.endReplay();
  assert(s.paused);
  assert.equal(s.speed, 2);
  assert.equal(JSON.stringify(s.record), recording);
  assert.deepEqual(s.view().objects, last.objects);
  s.replay();
  s.stop();
  assert(!s.replaying && s.estop);
  s.replay(true);
  assert(!s.replaying);
  s.release();
  s.initialize();
  assert.equal(s.recent.length, 0);
});
test("Launch estimate resolves deck angle, microgravity and the no-contact case", () => {
  const c = { x: 0.01, y: -0.05, height: 0.22, azimuth: 0, elevation: 0, speed: 0.4 };
  for (const g of [1.62, 9.81, 15]) {
    const a = estimateFlight(c, { x: 0, y: 0, z: -g });
    assert(Math.abs(a.hit - Math.sqrt(0.4 / g)) < 1e-6);
    assert(Math.abs(a.spot!.z - 0.042) < 1e-6);
    const b = estimateFlight(c, { x: 0, y: -g * Math.sin(7 * DEG), z: -g * Math.cos(7 * DEG) });
    assert(Math.abs(b.spot!.y + 0.05 + 0.2 * Math.tan(7 * DEG)) < 1e-6);
  }
  assert.equal(estimateFlight(c, { x: 0, y: 0, z: 0 }).spot, null);
  assert(estimateFlight({ ...c, elevation: -10 }, { x: 0, y: 0, z: 0 }).spot);
});
