import assert from "node:assert/strict";
import { test } from "node:test";
import { Simulation, DT } from "../lib/simulation";
import { spheres, specimens, formation } from "../lib/test-bodies";
import { TRAIL_SAMPLES } from "../lib/body-trail";

test("Five equal-diameter solids and shells give different measured contact responses", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const heights = new Map<string, number>();
  const readings = [];
  for (const type of spheres) {
    s.initialize();
    s.spawn(type, 0, 0, 0.18);
    const obj = s.objects[0],
      collider = obj.body.collider(0);
    assert(Math.abs(obj.body.mass() - specimens[type].mass) < 1e-6);
    assert(Math.abs(collider.radius() - 0.02) < 1e-6);
    let up = 0,
      height = 0;
    for (let i = 0; i < 200; i++) {
      s.tick();
      if (s.impacts.length > 0 && obj.body.linvel().z >= -0.05) {
        up = Math.max(up, obj.body.linvel().z);
        height = Math.max(height, s.trackedBalls[0].z - 0.042);
      }
    }
    assert.ok(up > 0 && height > 0, type);
    assert(s.impacts.length);
    assert(s.impacts.every((a, i, h) => !i || a.time - h[i - 1].time >= 0.026));
    const hit = s.impacts[0];
    assert(Math.abs(hit.nx) + Math.abs(hit.ny) < 0.01 && Math.abs(hit.nz) > 0.95);
    assert(Math.abs(hit.z - 0.502) < 0.009);
    assert.equal(s.tracks.get(obj.id)!.length, 50);
    heights.set(type, height);
    readings.push({
      type,
      grams: Math.round(obj.body.mass() * 1e4) / 10,
      mm: Math.round(height * 1e4) / 10,
      impact: Math.round(hit.force * 100) / 100,
      at: hit.time,
    });
    const friction = collider.friction();
    s.setSurface(0.42, 0.39);
    assert(collider.friction() < friction);
    s.setSurface(0.7, 0.45);
  }
  t.diagnostic(JSON.stringify(readings));
  assert(heights.get("steel")! < heights.get("wood")!);
  assert(heights.get("wood")! < heights.get("ball")!);
  assert(heights.get("ball")! < heights.get("glass")!);
  assert(heights.get("glass")! < heights.get("rubber")!);
});
test("Trails are independent of refresh, use fixed capacity, and reset with the world", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  for (const [j, p] of formation(5).entries()) s.spawn(spheres[j], p.x, p.y, p.height, p.vx, p.vy);
  s.ballControlMode = "group";
  for (let i = 0; i < 800; i++) s.tick();
  assert.equal(s.trackedBalls.length, 5);
  assert.equal(s.tracks.size, 5);
  for (const [id, path] of s.tracks) {
    assert.equal(path.length, TRAIL_SAMPLES);
    assert(Math.abs(path.at(0).time - (s.time - 4 * DT * (TRAIL_SAMPLES - 1))) < 1e-9);
    const obj = s.objects.find((o) => o.id === id)!;
    assert.equal(path.kind, obj.type);
    assert.equal(path.at(path.length - 1).z, obj.body.translation().z);
  }
  s.clearObjects();
  assert.equal(s.tracks.size, 0);
  assert.equal(s.impacts.length, 0);
  s.spawn("glass");
  s.initialize();
  assert.equal(s.tracks.size, 0);
});

import { DEG, HOME } from "../lib/kinematics";
test("A hollow sphere rolls from rest on a shallow slope, across multiple headings", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  for (const [tilt, bearing] of [
    [0.5, 0],
    [1, 90],
    [1.5, 145],
    [3.5, 225],
  ]) {
    s.initialize();
    const theta = tilt * DEG,
      x = Math.cos(bearing * DEG),
      y = Math.sin(bearing * DEG);
    s.spawn("ball", -0.08 * x, -0.08 * y, 0.045);
    for (let k = 0; k < 215; k++) s.tick();
    assert(s.ball!.contact && s.ball!.speed < 0.002);
    assert(s.setPose([0, 0, HOME[2], -theta * y, theta * x, 0], true, 0.25));
    for (let k = 0; k < 156; k++) s.tick();
    const previous = s.ball!.vx * x + s.ball!.vy * y;
    for (let k = 0; k < 60; k++) s.tick();
    const speed = s.ball!.vx * x + s.ball!.vy * y;
    const observed = (speed - previous) / (60 * DT);
    const predicted = (s.gravity * Math.sin(theta) * 3) / 5;
    assert(s.ball!.contact);
    t.diagnostic(JSON.stringify({ tilt, bearing, previous, speed, observed, predicted }));
    assert(previous > 0 && Math.abs(observed / predicted - 1) < 0.12);
    assert(Math.abs(s.ball!.spin * 0.02 - speed) < 0.004);
  }
});

test("A tap near the rim and jitter on a moving deck have zero throw speed", async () => {
  const { pointerCast } = await import("../lib/launch");
  const origin = { x: 0.225, y: 0 },
    finger = { x: 0.272, y: 0.043 };
  for (const height of [undefined, 0.12, 0.44]) {
    const still = pointerCast(origin, finger, finger, 0, height);
    const contact = pointerCast(origin, finger, { x: 0.274, y: 0.039 }, 3.95, height);
    assert.equal(still.x, origin.x);
    assert.equal(still.speed, 0);
    assert.equal(contact.speed, 0);
    const forward = pointerCast(origin, finger, { x: 0.272, y: 0.143 }, 60, height);
    assert.equal(forward.height, height ?? 0.12);
    assert.equal(forward.azimuth, 90);
    assert(Math.abs(forward.speed - (height ? 0.316 : 0.25)) < 1e-10);
    const full = pointerCast(origin, finger, { x: 8, y: 0 }, 400, height);
    assert.equal(full.speed, height ? 1.08 : 0.85);
  }
});
