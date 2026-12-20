import assert from "node:assert/strict";
import { test } from "node:test";
import { Group, PerspectiveCamera, Scene } from "three";
import { SoundField, source } from "../lib/worlds/acoustics";
import { stormLight, stormRoll } from "../lib/worlds/squall";
import type { WorldView } from "../lib/worlds/types";

test("an orbit changes the audible side of two otherwise identical engines", () => {
  const scene = new Scene(),
    camera = new PerspectiveCamera();
  const aircraft = new Group();
  scene.add(aircraft);
  const world: WorldView = {
    camera,
    scene,
    update() {},
    sources: [source(aircraft, 38, -5.47), source(aircraft, 38, 5.47)],
  };
  const listener = new SoundField();
  camera.position.z = 38;
  listener.sample(world);
  const [a, b] = listener.paths;
  assert.equal(listener.count, 2);
  assert(a.pan < -0.12 && b.pan > 0.12);
  assert.equal(a.pan, -b.pan);
  assert.equal(a.gain, b.gain);
  const front = a.pan,
    level = a.gain,
    tone = a.tone;
  camera.position.z = -38;
  camera.lookAt(0, 0, 0);
  listener.sample(world);
  assert(Math.abs(a.pan + front) < 1e-7);
  assert(a.pan > 0 && b.pan < 0);
  camera.position.z = 38;
  listener.sample(world);
  assert(a.tone < tone && a.gain < level);
  aircraft.visible = false;
  aircraft.position.set(12, 0, 77);
  listener.sample(world);
  assert(a.pan < 0 && b.pan < 0);
  aircraft.position.z = 194;
  listener.sample(world);
  assert(a.gain < level * 0.77);
  assert(a.tone < tone * 0.6);
  world.sources = undefined;
  listener.sample(world);
  assert.equal(listener.count, 0);
});

test("hidden and pivoted close-ups retain a finite, continuous stereo image", () => {
  const scene = new Scene(),
    camera = new PerspectiveCamera();
  const car = new Group(),
    wheel = new Group();
  car.position.x = 2;
  scene.add(car);
  car.add(wheel);
  wheel.position.x = -2;
  const world: WorldView = {
    camera,
    scene,
    update() {},
    sources: [source(wheel, 4.4), source(wheel, 4.4, 0.35), source(wheel, 4.4, -0.35)],
  };
  const listener = new SoundField();
  let previous = -1;
  for (let i = -1200; i <= 1200; i++) {
    camera.position.x = -0.002 * i;
    wheel.rotation.y = i * 0.001;
    listener.sample(world);
    assert.equal(listener.count, 3);
    const [center, left, right] = listener.paths;
    assert(center.pan > previous);
    if (i === 0) {
      assert.equal(center.pan, 0);
      assert.equal(center.distance, 0);
      assert.equal(left.pan, -right.pan);
    }
    for (const path of listener.paths) {
      assert(Math.abs(path.pan) < 0.921);
      assert(path.gain > 0 && path.gain <= 1.15);
      assert(Number.isFinite(path.tone) && Number.isFinite(path.distance));
    }
    if (i > -1200) assert(center.pan - previous < 0.007);
    previous = center.pan;
  }
});

test("storm discharge and two falling echoes follow simulation time on seek", () => {
  for (let loop = 0; loop < 8; loop++) {
    const time = loop * 16.8 + 6.3;
    assert(stormLight(time) > 0.999);
    assert.equal(stormRoll(time), 0);
    assert.equal(stormRoll(time + 1.7), 0);
    assert(stormRoll(time + 1.98) > 0.61);
    assert(stormRoll(time + 6) < 0.17);
    assert.equal(stormRoll(time + 9.6), 0);
    assert(Math.abs(stormRoll(time + 2.318) - stormRoll(8.618)) < 1e-10);
  }
});
