import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { Simulation } from "../lib/simulation";
import { ApplicationSession } from "../lib/applications";
import { worldIds } from "../lib/worlds/types";
import { HOME } from "../lib/kinematics";
import { readMount } from "../lib/measurement-layer";
import { cutSpan, pairScene, takeSource, trimClip, trackingLine } from "../lib/cine-source";
import {
  changeShot,
  cameraTour,
  gateAngle,
  insertShot,
  lensAt,
  maxShots,
  moveShot,
  nearestShot,
} from "../lib/cine-camera";
import { filmGate, timecode } from "../lib/film-compositor";

const near = (a: number, b: number, epsilon = 1e-8) =>
  assert(Math.abs(a - b) < epsilon, `${a} vs ${b}`);

test("All thirteen worlds stay paired to their own rig on exact and interpolated cuts", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const apps = new ApplicationSession(s);
  pairScene(s, apps);
  const advance = (count: number) => {
    for (let i = 0; i < count; i++) {
      apps.tick();
      s.tick();
    }
  };
  for (const id of worldIds) {
    assert(apps.select(id));
    apps.setInput(0.63, -0.4);
    advance(240);
    const source = takeSource(s, "recent", id);
    assert(source, id);
    assert.equal(source.frames.length, 30, id);
    assert.equal(takeSource(s, "record", id), undefined);
    assert.equal(takeSource(s, "recent", id === "rail" ? "optics" : "rail"), undefined);
    const before = s.snapshot();
    let previous = Infinity;
    for (const q of [2, 1, 0.82, 0.33, 0.16, 0.056, 0.035, 0.001, 0, -0.4]) {
      const { state, world, view } = source.at(q);
      assert(world, id);
      assert(world.t <= previous);
      previous = world.t;
      for (const x of Object.values(world)) assert(Number.isFinite(x), id);
      near(world.deckX, state.pose[0]);
      near(world.deckY, state.pose[1]);
      near(world.deckZ + HOME[2], state.pose[2]);
      near(world.deckRoll, state.pose[3]);
      near(world.deckPitch, state.pose[4]);
      near(world.deckYaw, state.pose[5]);
      near(world.roll, view.target[3]);
      near(world.pitch, view.target[4]);
      near(world.specimen, state.specimenDisplacement ?? 0);
      near(world.baseHeave, state.basePose[2]);
      near(state.time, source.frames[0].time + Math.max(0, Math.min(q, source.duration)));
    }
    assert.deepEqual(s.snapshot(), before);
    const old = source.at(0.261).world;
    assert(apps.select(id));
    advance(64);
    assert.equal(takeSource(s, "recent", id)?.frames.length, 8);
    assert.deepEqual(source.at(0.261).world, old);
  }
  assert(apps.select("manual"));
  advance(80);
  const plain = takeSource(s, "recent")!;
  assert.equal(plain.frames.length, 10);
  assert.equal(plain.at(0).world, undefined);
});

test("Reversing across a target change separates tracking traces and follows the selected sphere", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.recent.enabled = true;
  const a = s.spawn("wood", -0.14, 0.07, 0.05),
    b = s.spawn("ball", 0.06, 0.04, 0.05);
  assert(a && b);
  s.ballControlMode = "selected";
  s.focusBallId = a;
  for (let i = 0; i < 6 * 240; i++) s.tick();
  const cut = s.recent.read().length;
  s.focusBallId = b;
  for (let i = 0; i < 4 * 8; i++) s.tick();
  const source = takeSource(s, "recent")!;
  assert.equal(trackingLine(source.frames).length, 4);
  assert.equal(trackingLine(source.frames, cut + 0.42).length, 1);
  assert.equal(trackingLine(source.frames, cut - 0.25).length, 150);
  for (const [j, id] of [
    [cut + 2, b],
    [cut - 0.25, a],
    [cut, b],
    [cut - 1, a],
  ]) {
    const { state, view } = source.at(j / 30);
    assert.equal(state.ballState?.targetId, id);
    const target = state.objects.find((v) => v.id === id)!;
    const focus = lensAt(cameraTour("follow"), 0.42, view);
    assert(focus.subject);
    near(focus.aim.x, target.position.x);
    near(focus.aim.y, target.position.y);
    near(focus.aim.z, target.position.z);
    near(
      trackingLine(source.frames, j).at(-1)!,
      source.frames[Math.floor(j)].ballState!.error * 1000,
    );
  }
  near(
    source.at((cut - 0.25) / 30).state.ballState!.error,
    source.frames[cut - 1].ballState!.error,
  );
});

test("Film gates tile the sensor without gaps and respect safe dimensions for all feeds", () => {
  let count = 0;
  for (const quality of ["hd", "full"] as const)
    for (const ratio of ["wide", "square", "tall"] as const)
      for (const layout of ["world", "rig", "inset", "pair"] as const)
        for (const scale of [0.5, 2 / 3, 0.75, 1]) {
          const g = filmGate({ ratio, layout, quality, overlay: "clean" }, scale);
          assert(Number.isInteger(g.w / 2) && Number.isInteger(g.h / 2));
          const expected = { wide: 16 / 9, tall: 9 / 16, square: 1 };
          assert(Math.abs(g.h * expected[ratio] - g.w) <= 2);
          let area = 0;
          for (const r of [g.rig, g.world]) {
            if (!r) continue;
            assert(r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0);
            assert(r.x + r.w <= g.w && r.y + r.h <= g.h);
            area += r.w * r.h;
          }
          assert.equal(g.inset, layout === "inset");
          if (g.inset) {
            assert(g.rig && g.world);
            assert.equal(g.world.w, g.w);
            assert.equal(g.rig.w, g.rig.h);
          } else assert.equal(area, g.w * g.h);
          count++;
        }
  assert.equal(count, 96);
  assert.equal(timecode(1 / 30), "00:00:01");
  assert.equal(timecode(1799 / 30), "00:59:29");
  assert.equal(timecode(60), "01:00:00");
});

test("Trim handles cannot cross or exceed the 60 second writer limit", () => {
  for (const length of [1 / 30, 0.75, 12, 15, 120, 284, 9000 / 30]) {
    let cut = { start: 0, end: length, speed: 1 };
    for (let i = 0; i < 1200; i++) {
      const t = (Math.cos(i) * 0.7 + 0.5) * length;
      cut = trimClip(
        length,
        cut,
        i % 3 === 0 ? { start: t } : i % 3 === 1 ? { end: t } : { speed: t },
      );
      assert(cut.start >= -1e-9 && cut.end <= length + 1e-9);
      assert(cut.speed >= 0.25 && cut.speed <= 2);
      assert(cutSpan(cut) <= 60 + 1e-8 && cut.end - cut.start >= 1 / 30 - 1e-9);
    }
  }
});

test("Saved takes survive new recordings. All six inspection targets project to the optical axis", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.startRecord();
  s.spawn("rubber", 0.06, 0.04, 0.21);
  for (let i = 0; i < 240; i++) s.tick();
  const recorded = takeSource(s, "record");
  assert(recorded);
  s.startRecord();
  s.initialize();
  assert.equal(recorded.frames.length, 30);
  const camera = new PerspectiveCamera();
  camera.up.set(0, 0, 1);
  const f = recorded.at(0.234).view;
  const follow = lensAt(cameraTour("follow"), 0.5, f);
  assert(follow.subject && follow.aim.distanceTo(new Vector3().copy(f.objects[0].position)) < 1e-8);
  assert(!lensAt(cameraTour("follow"), 0.26, { ...f, objects: [] }).subject);
  for (let i = 0; i < 6; i++) {
    const track = cameraTour("bearing").map((k) => ({ ...k, leg: i }));
    for (let a = 0; a <= 30; a++) {
      const sample = recorded.at(a / 30).view;
      const { a: base, b: top } = readMount(sample, i);
      const lens = lensAt(track, a / 30, sample);
      const site = base.lerp(top, 0.48);
      near(lens.aim.x, site.x);
      near(lens.aim.y, site.y);
      site.z = lens.aim.z;
      for (const aspect of [9 / 16, 1, 16 / 9]) {
        camera.position.copy(lens.eye);
        camera.lookAt(lens.aim);
        camera.aspect = aspect;
        camera.fov = gateAngle(lens.mm, aspect);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        const p = site.clone().project(camera);
        near(p.x, 0);
        near(p.y, 0);
        assert(p.z > -1 && p.z < 1);
      }
    }
  }
  for (const kind of ["follow", "bearing", "orbit", "crane", "reveal", "still"] as const) {
    const track = cameraTour(kind);
    let last = lensAt(track, 0, f);
    for (let j = 0; j <= 600; j++) {
      const view = lensAt(track, j / 600, f);
      assert(view.eye.z > 0.045 && view.eye.distanceTo(view.aim) > 0.53, kind);
      assert(view.eye.distanceTo(last.eye) < 0.055, `${kind} discontinuity at ${j}`);
      last = view;
    }
  }
  const sweep = [
    { ...cameraTour("still")[0], yaw: 0 },
    { ...cameraTour("still")[0], u: 1, yaw: 180 },
  ];
  for (let i = 0; i < 201; i++)
    near(lensAt(sweep, i / 200, f).eye.distanceTo(sweepCenter()), sweep[0].distance);
  function sweepCenter() {
    return new Vector3(0, 0, 0.192);
  }
});

test("Key editing protects adjacent keys, wraps orbit and preserves the last detent", () => {
  let keys = cameraTour("orbit");
  assert.equal(changeShot(keys[0], { yaw: 180 }).yaw, 180);
  assert.equal(changeShot(keys[0], { yaw: 181 }).yaw, -179);
  assert.equal(insertShot(keys, 2), keys);
  assert.equal(insertShot(keys, -0.1), keys);
  keys = insertShot(keys, 0.5);
  near(keys[1].yaw, (-95 + 76) / 2);
  const old = JSON.stringify(keys);
  const moved = moveShot(keys, 1, 1.2);
  assert.equal(JSON.stringify(keys), old);
  assert(moved[1].u < 1 && nearestShot(moved, 1) === 2);
  for (let i = 1; i < 60; i++) keys = insertShot(keys, i * 0.03125);
  assert.equal(keys.length, maxShots);
  for (let i = 0; i < keys.length; i++) {
    for (const delta of [-3, 2, -0.03, 0.98]) {
      keys = moveShot(keys, i, delta);
      assert(keys.every((k, j) => !j || k.u > keys[j - 1].u));
    }
  }
});

import { mp4File } from "../lib/iso-media";

test("Movie index precedes media and resolves interleaved video and audio samples byte for byte", async () => {
  const packets = (us: number[], stride: number) =>
    us.map((t, i) => ({
      us: t,
      key: i % 2 === 0,
      data: new Uint8Array(31 + i * 3).fill(i + stride),
    }));
  const video = {
    config: new Uint8Array([1, 66, 0, 40]),
    samples: packets([0, 33333, 100000, 200000], 30),
    width: 1080,
    height: 1920,
  };
  const audio = {
    config: new Uint8Array([17, 144]),
    samples: packets(
      [0, 21333, 42666, 64000, 85333, 106666, 128000, 149333, 170666, 192000, 213333, 234666],
      120,
    ),
    sampleRate: 48000,
    channels: 2,
  };
  for (const sound of [audio, undefined]) {
    const blob = mp4File(video, sound, 0.25);
    const b = Buffer.from(await blob.arrayBuffer());
    const index = b.indexOf("moov") - 4,
      data = b.indexOf("mdat") - 4;
    assert(index > 0 && index < data && b.readUInt32BE(index) === data - index);
    assert.equal(data + b.readUInt32BE(data), b.length);
    assert.equal(b.indexOf("soun") > 0, !!sound);
    const stts = b.indexOf("stts");
    assert.equal(b.readUInt32BE(stts + 8), 4);
    assert.deepEqual(
      [0, 1, 2, 3].map((i) => b.readUInt32BE(stts + 16 + i * 8)),
      [3000, 6000, 9000, 4500],
    );
    let pos = -1;
    for (const values of [video.samples, audio.samples]) {
      if (!sound && values === audio.samples) continue;
      pos = b.indexOf("stco", pos + 1);
      assert(pos > 0);
      assert.equal(b.readUInt32BE(pos + 8), values.length);
      for (let i = 0; i < values.length; i++) {
        const offset = b.readUInt32BE(pos + 12 + 4 * i),
          sample = values[i].data;
        assert(offset >= data + 8);
        assert.deepEqual(b.subarray(offset, offset + sample.length), Buffer.from(sample));
      }
    }
  }
  assert.throws(() => mp4File({ ...video, samples: video.samples.slice(1) }, audio, 0.25));
  assert.throws(() => mp4File({ ...video, samples: packets([4, 3, 2], 1) }, audio, 0.25));
  assert.throws(() => mp4File(video, { ...audio, samples: [] }, 0.25));
});

import { getEventListeners } from "node:events";
import { waitForDevice } from "../lib/film-ready";

test("Recorder setup gives control back on a blocked codec, cancellation and a late driver reply", async () => {
  const driver = new AbortController();
  const stalled = Promise.withResolvers<string>();
  const pending = waitForDevice(stalled.promise, driver.signal, 10_000);
  assert.equal(getEventListeners(driver.signal, "abort").length, 1);
  driver.abort();
  assert.equal(await pending, undefined);
  assert.equal(getEventListeners(driver.signal, "abort").length, 0);
  stalled.reject(Error("unplugged"));
  const next = new AbortController();
  assert.equal(await waitForDevice(new Promise<never>(() => {}), next.signal, 12), undefined);
  assert.equal(getEventListeners(next.signal, "abort").length, 0);
  assert.equal(await waitForDevice(Promise.resolve("ready"), next.signal, 50), "ready");
  assert.equal(await waitForDevice(Promise.resolve("stale"), driver.signal, 50), undefined);
  await assert.rejects(
    waitForDevice(Promise.reject(Error("unavailable")), next.signal, 60),
    /unavailable/,
  );
  assert.equal(getEventListeners(next.signal, "abort").length, 0);
});
