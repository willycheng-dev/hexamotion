import assert from "node:assert/strict";
import { test } from "node:test";
import { DEG, HOME } from "../lib/kinematics";
import { Simulation } from "../lib/simulation";
import { cropTrace, focusMark, freezeTrace, tracePeriod, zoomTrace } from "../lib/trace-window";
import {
  asSample,
  axisKeys,
  fullCSV,
  seriesCSV,
  signal,
  signalWindow,
  nearest,
  dataBounds,
} from "../lib/signals";

test("All recorded signal samples and live signals agree, including six target coordinates", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.setPose([0.009, -0.011, HOME[2] + 0.02, 1.4 * DEG, -3 * DEG, 0.01]);
  s.spawn("ball", 0, 0, 0.09);
  s.startRecord();
  for (let i = 0; i < 240; i++) s.tick();
  assert.equal(s.record.length, 30);
  const rows = signalWindow(s);
  for (const [i, r] of s.record.entries()) assert.deepEqual(asSample(r), rows[i]);
  const leg = signal(rows, "length", 3);
  assert.equal(leg.samples[0].values[0], s.record[0].actuators[3].length * 1e3);
  const csv = fullCSV(rows).split("\r\n");
  assert.equal(csv.length, 31);
  for (const row of csv) assert.equal(row.split(",").length, 43);
  assert.equal(csv[0].split(",")[34], "A06_N");
  assert.equal(csv[0].split(",")[40], "A06_command_mm");
  for (const [j, row] of rows.entries()) {
    const item = s.record[j].actuators[3];
    assert.deepEqual(leg.samples[j].values, [
      item.length * 1000,
      item.target * 1000,
      item.command * 1000,
    ]);
    assert.deepEqual(csv[j + 1].split(",").slice(35, 41).map(Number), row.commands);
  }
  assert(
    leg.samples.some(
      ({ values: [actual, target, command] }) =>
        Math.abs(target - command) > 0.2 && Math.abs(actual - command) > 0.02,
    ),
  );
  for (const c of axisKeys) {
    const a = signal(rows, c);
    for (const r of a.samples) assert.equal(r.values[1] - r.values[0], r.values[2]);
    const range = dataBounds(a, [], 110);
    assert(range.has && range.high > range.low && range.step > 0);
    assert.equal(seriesCSV(a).split("\r\n").length, 31);
    assert.equal(nearest(a.samples, 0.49), 14);
  }
  // An experiment imported into another simulation has empty real-time history.
  const f = s.exportExperiment();
  s.loadExperiment(JSON.parse(JSON.stringify(f)));
  assert.equal(s.history.length, 0);
  assert(s.replay());
  s.seekReplay(0.55);
  const r = signalWindow(s);
  assert.equal(r.length, Math.floor(0.55 * 29) + 1);
  assert.deepEqual(r, rows.slice(0, r.length));
  s.endReplay();
  assert.equal(signalWindow(s).length, 0);
});

test("Missing samples in older frame files remain gaps, never fake zero-value measurements", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const f = s.snapshot();
  delete f.workJ;
  const h = asSample(f);
  for (const channel of ["ball", "speed", "work"] as const) {
    const series = signal([h], channel);
    assert(!dataBounds(series, [], 100).has);
    assert.equal(seriesCSV(series).split("\r\n")[1].split(",")[1], "");
  }
});

test("Ball target and two path revisions survive export, scrubbing and replay without synthetic values", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const { presetPath } = await import("../lib/drawn-path");
  const { interpolated } = await import("../lib/replay");
  s.startRecord();
  s.spawn("ball", 0.071, 0, 0.045);
  const seconds = (d: number) => {
    for (let i = 0; i < d * 240; i++) s.tick();
  };
  seconds(0.2);
  assert(s.setCircle(true));
  seconds(2);
  assert(s.setPath(true));
  seconds(2);
  assert(s.configurePath(presetPath("heart")));
  seconds(2);
  assert(s.setPath(false));
  seconds(0.2);
  const rows = signalWindow(s);
  assert.equal(rows.length, s.record.length);
  for (const [i, r] of s.record.entries()) assert.deepEqual(asSample(r), rows[i]);
  for (const key of ["trackX", "trackY"] as const) {
    const a = signal(rows, key);
    assert(Number.isNaN(a.samples[0].values[1]));
    assert(Number.isNaN(a.samples.at(-1)!.values[2]));
    assert(a.samples.some((r) => Math.abs(r.values[1]) > 3));
    for (const r of a.samples) assert.equal(r.values[2], r.values[1] - r.values[0]);
  }
  const csv = fullCSV(rows).split("\r\n");
  assert.deepEqual(csv[0].split(",").slice(-2), ["ball_target_x_mm", "ball_target_y_mm"]);
  for (const [i, row] of rows.entries()) {
    assert.deepEqual(
      csv[i + 1]
        .split(",")
        .slice(-2)
        .map((v) => (v === "" ? NaN : Number(v))),
      [row.ballAimX, row.ballAimY],
    );
  }
  const saved = JSON.parse(JSON.stringify(s.exportExperiment()));
  const referenceFrames = JSON.stringify(s.record);
  const rawSize = referenceFrames.length;
  const packedSize = JSON.stringify(saved.recording).length;
  const paths = saved.recording.filter((f: any) => f.ballAim?.points);
  assert.equal(paths.length, 2);
  assert.notDeepEqual(paths[0].ballAim.points, paths[1].ballAim.points);
  assert(packedSize < rawSize * 0.65);
  t.diagnostic(JSON.stringify({ frames: rows.length, rawSize, packedSize }));
  s.loadExperiment(saved);
  assert.equal(JSON.stringify(s.record), referenceFrames);
  assert.equal(s.record.length, rows.length);
  const i = s.record.findIndex((f) => f.ballAim?.kind === "path");
  const a = s.record[i].ballAim,
    b = s.record[i + 1].ballAim;
  const half = interpolated(s.record, i + 0.5).ballAim;
  assert(a?.kind === "path" && b?.kind === "path" && half?.kind === "path");
  assert.equal(a.points, b.points);
  assert.equal(a.points, half.points);
  assert(Math.abs(half.x - (a.x + b.x) / 2) < 1e-10);
  assert(s.replay());
  s.seekReplay(1);
  assert.deepEqual(signalWindow(s), rows);
  s.seekReplay((i + 0.4) / (rows.length - 1));
  const marker = s.view().ballAim;
  assert(marker?.kind === "path" && marker.points === a.points);
  s.endReplay();
  // Reject an orphaned path, or geometry that could be passed to a renderer.
  const bad = structuredClone(saved);
  delete bad.recording[i].ballAim.points;
  s.loadExperiment(bad);
  assert.equal(s.record.length, 0);
  saved.recording[i].ballAim.points[42].y = "NaN";
  s.loadExperiment(saved);
  assert.equal(s.record.length, 0);
});

test("Changing a checkpoint is visible in the next live and recorded target sample", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.spawn("glass", 0, 0, 0.045);
  for (const x of [0.085, -0.119]) {
    s.playTarget = { x, y: 0.034, radius: 0.026 };
    s.sample();
    const f = s.snapshot(),
      r = s.history.at(-1)!;
    assert.deepEqual(asSample(f), r);
    assert.equal(r.ballAimX, x * 1000);
    assert.equal(r.ballAimY, 34);
  }
});

test("A new checkpoint starts a new trace. Scrubbing never borrows the live ball, reticle or arrows", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const { takeSource, trackingLine } = await import("../lib/cine-source");
  const { distanceLabel, recordedVector } = await import("../lib/ball-reference");
  s.startRecord();
  const id = s.spawn("wood", -0.06, 0.01, 0.08);
  assert(id);
  for (const x of [0.083, -0.011]) {
    s.playTarget = { x, y: 0.034, radius: 0.026 };
    for (let n = 0; n < 80; n++) s.tick();
  }
  const frames = s.record;
  assert.equal(frames.length, 20);
  assert.equal(trackingLine(frames, 9.5).length, 10);
  assert.equal(trackingLine(frames, 10).length, 1);
  assert.equal(trackingLine(frames, 19).length, 10);
  for (const f of frames) {
    const ball = f.ballState!,
      target = f.gameTarget!;
    assert.equal(distanceLabel(f), "距離目標");
    assert.equal(Math.hypot(ball.x - target.x, ball.y - target.y), ball.error);
    assert.deepEqual(recordedVector(f)?.reference, target);
  }
  const legacy = structuredClone(frames[11]);
  const ball = legacy.ballState!;
  delete ball.vx;
  delete ball.vy;
  ball.error = Math.hypot(ball.x, ball.y);
  assert.equal(recordedVector(legacy), undefined);
  assert.equal(trackingLine([legacy])[0], frames[11].ballState!.error * 1000);

  s.recording = false;
  const source = takeSource(s, "record")!;
  s.playTarget = null;
  s.clearObjects();
  s.spawn("glass", 0.11, 0.12, 0.45);
  assert(s.replay());
  for (const at of [16.5, 9.8, 4.3, 10.5, 19, 0]) {
    s.seekReplay(at / (frames.length - 1));
    const v = s.view(),
      take = source.at(at / 30);
    assert.deepEqual(v.gameTarget, frames[Math.floor(at)].gameTarget);
    assert.equal(v.ballVector!.targetId, id);
    assert.deepEqual(v.ballVector!.reference, v.gameTarget);
    assert.equal(v.ballState!.contactCount, take.state.ballState!.contactCount);
    for (const k of ["z", "vx", "vy", "ax", "ay"] as const)
      assert(Math.abs(v.ballVector![k] - take.view.ballVector![k]) < 1e-9);
  }
  s.endReplay();
  const data = JSON.parse(JSON.stringify(s.exportExperiment()));
  delete data.recording[0].ballState.vx;
  s.loadExperiment(data);
  assert.equal(s.record.length, 20);
  for (const [key, n] of [
    ["vx", "NaN"],
    ["z", null],
    ["lostCount", -1],
    ["contactCount", 14],
  ] as const) {
    const bad = structuredClone(data);
    bad.recording[4].ballState[key] = n;
    s.loadExperiment(bad);
    assert.equal(s.record.length, 0);
  }
});

test("Local traces do not slide when a plate is carried or yawed through the room", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const { PlaybackPaths } = await import("../lib/replay");
  const { quaternion } = await import("../lib/kinematics");
  const { Vector3 } = await import("three");
  const frames = Array.from({ length: 40 }, (_, i) => {
    const f = s.snapshot();
    f.time = i / 30;
    f.pose[0] = i * 0.001;
    f.pose[5] = i * 0.03;
    const point = new Vector3(0.083, -0.033, 0.042)
      .applyQuaternion(quaternion(f.pose))
      .add(new Vector3().fromArray(f.pose));
    f.objects = [{ id: 1, type: "ball", position: point, rotation: { x: 0, y: 0, z: 0, w: 1 } }];
    return f;
  });
  const paths = new PlaybackPaths();
  for (const i of [1, 2, 17, 10, 11, 39]) {
    const trail = paths.read(frames, i).get(1)!;
    assert(Math.abs(trail.at(0).y - trail.at(trail.length - 1).y) > 0.002);
    for (let j = 0; j < trail.length; j++) {
      assert(Math.abs(trail.at(j).deckX - 0.083) < 1e-8);
      assert(Math.abs(trail.at(j).deckY + 0.033) < 1e-8);
    }
  }
});

test("A/B stay keyed to the captured samples through pinch, pan and a change of period", (t) => {
  const source = {
    ...signal([], "surge"),
    samples: Array.from({ length: 905 }, (_, i) => ({ t: i / 30, values: [i, i + 8, 8] })),
  };
  const data = { ...source, samples: source.samples.slice(750, 901) };
  const held = freezeTrace(data, {
    history: () => source,
    period: 5,
    setPeriod: () => {},
    tracking: false,
  });
  assert.equal(held.source.samples.length, 901);
  assert.deepEqual(cropTrace(held), data);
  const { a, b } = held.cursor;
  assert(a >= 750 && b > a);
  // The live chart has advanced by four ticks. A frozen capture ends at row 900.
  assert.equal(held.source.samples.at(-1)!.t, 30);
  assert.equal(source.samples.at(-1)!.t, 904 / 30);
  const all = tracePeriod(held, 30);
  assert.equal(all.first, 0);
  assert.equal(cropTrace(all).samples.length, 901);
  const short = tracePeriod(all, 2);
  assert.equal(cropTrace(short).samples.length, 61);
  assert.equal(short.cursor.a, a);
  assert.equal(short.cursor.b, b);
  const narrow = zoomTrace(short, 1, 0.5, 0.5);
  assert.equal(narrow.steps, 15);
  const move = zoomTrace(narrow, narrow.steps, 0.3, 0.9);
  assert.equal(move.first, narrow.first - 9);
  const recall = focusMark(move, "b");
  assert.equal(recall.cursor.b, b);
  assert.equal(recall.cursor.a, a);
  assert.equal(recall.cursor.active, "b");
  assert(recall.first <= b && recall.first + recall.steps >= b);
  const raw = seriesCSV(cropTrace(recall)).trim().split(/\r?\n/);
  assert.equal(raw.length, 17);
  assert.equal(+raw[1].split(",")[0], source.samples[recall.first].t);
  let iterations = 0;
  for (let target = -150; target <= 1300; target += 7)
    for (let t = 0; t <= 10; t++) {
      const v = zoomTrace(held, target, 0.7, t / 10);
      const r = cropTrace(v).samples;
      assert.deepEqual(v.cursor, held.cursor);
      assert(v.first >= 0 && v.steps >= 15 && v.steps <= 900 && v.first + v.steps <= 900);
      assert.equal(r.length, v.steps + 1);
      assert(Number.isInteger(v.first));
      const z = focusMark(v, "a");
      assert(z.cursor.a >= z.first && z.cursor.a <= z.first + z.steps);
      iterations++;
    }
  t.diagnostic(iterations + " protected cursor and sampling cases");
});

test("A short trace or a static frequency study retains its sampling semantics", () => {
  const short = {
    ...signal([], "work"),
    samples: [
      { t: 0, values: [1] },
      { t: 0.013, values: [2] },
    ],
  };
  const h = freezeTrace(short);
  assert.deepEqual(cropTrace(zoomTrace(h, 20, 0.2, 0.3)), short);
  assert.equal(focusMark(h, "b", 999).cursor.b, 1);
  assert.equal(focusMark(h, "a", -2).cursor.a, 0);
  assert.throws(() => freezeTrace({ ...short, samples: [] }));
  const hz = {
    ...short,
    xUnit: "Hz",
    samples: Array.from({ length: 41 }, (_, i) => ({ t: 2 ** (i / 8), values: [i] })),
  };
  const run = freezeTrace(hz);
  const clip = zoomTrace(run, 8, 0.5, 0.5);
  assert.equal(clip.first, 16);
  assert.deepEqual(cropTrace(clip).samples, hz.samples.slice(16, 25));
  assert.equal(tracePeriod(clip, 30), clip);
});

import { compareStates, comparisonTrace, signedReading } from "../lib/review-pair";
import { interpolated } from "../lib/replay";
import { MeasurementLayer } from "../lib/measurement-layer";
import { Line, LineSegments, Vector3 } from "three";
import { quaternion, type Pose } from "../lib/kinematics";
import { reviewSignal } from "../lib/review-track";

test("Pin and playhead use interpolated actuator values, not rounded commands", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.startRecord();
  s.setPose([0.022, -0.018, HOME[2] + 0.023, 4 * DEG, -3 * DEG, 0.032]);
  for (let j = 0; j < 450; j++) s.tick();
  const raw = JSON.stringify(s.record);
  s.replay();
  const anchor = interpolated(s.playback, 3.125);
  s.seekReplay(23.625 / (s.playback.length - 1));
  const live = s.view();
  const lengths = compareStates(anchor, live, "length");
  const forces = compareStates(anchor, live, "force");
  const pose = compareStates(anchor, live, "pose");
  assert.equal(lengths.length, 6);
  assert(lengths.some((r) => Math.abs(r.diff) > 0.01));
  for (let i = 0; i < 6; i++) {
    assert.equal(lengths[i].from, anchor.actuators[i].length * 1000);
    assert.equal(lengths[i].to, live.actuators[i].length * 1000);
    assert.equal(forces[i].diff, live.actuators[i].force - anchor.actuators[i].force);
    assert.equal(forces[i].unit, "N");
    const expected = (live.pose[i] - anchor.pose[i]) * (i < 3 ? 1000 : 1 / DEG);
    assert(Math.abs(pose[i].diff - expected) < 1e-9);
    assert.equal(pose[i].unit, i < 3 ? "mm" : "°");
    assert(Math.abs(pose[i].ratio) <= 1);
    assert(Math.abs(compareStates(live, anchor, "length")[i].diff + lengths[i].diff) < 1e-9);
  }
  assert.equal(signedReading(-0.004, 2), "0.00");
  assert.equal(signedReading(0.001, 2), "0.00");
  assert.equal(signedReading(1.0551, 2), "+1.06");
  assert.equal(JSON.stringify(s.record), raw);
});

test("Replay deck witness uses world ZYX, updates radius and stays out of live or exploded views", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const frame = s.view();
  const m = new MeasurementLayer();
  const pose: Pose = [0.02, -0.008, 0.484, 0.13, -0.06, 0.16];
  m.referencePose = pose;
  const read = m.getObjectByName("replay-reference");
  assert(read instanceof LineSegments);
  m.update(frame, false);
  assert(!m.visible && !read.visible);
  const review = { ...frame, playback: true };
  m.update(review, false);
  assert(m.visible && read.visible);
  assert.equal(read.geometry.drawRange.count, 44);
  for (const change of [0, 0.024]) {
    const geometry = { ...s.geometry, topRadius: s.geometry.topRadius + change };
    m.update({ ...review, geometry }, false);
    const data = read.geometry.attributes.position;
    const first = new Vector3().fromBufferAttribute(data, 0);
    const r = geometry.topRadius + 0.043;
    const expected = new Vector3((r * Math.sqrt(3)) / 2, r / 2, 0.022)
      .applyQuaternion(quaternion(pose))
      .add(new Vector3(...pose.slice(0, 3)));
    assert(first.distanceTo(expected) < 1e-6);
  }
  m.mode = "solve";
  m.update(review, false);
  assert(read.visible && m.children.filter((c) => c.visible).length >= 4);
  m.update(review, true);
  assert(!m.visible && !read.visible);
  m.referencePose = null;
  m.update(review, false);
  assert(m.visible && !read.visible);
  m.mode = "off";
  m.update(review, false);
  assert(!m.visible);
});

test("Long recordings keep both one-frame transients and single lost ball gaps", () => {
  const series = Array.from({ length: 9000 }, (_, i) => ({
    pose: [0, 0, 0.48, 0, 0, (i === 2102 ? -4 : i === 2103 ? 8 : 0) * DEG] as Pose,
    actuators: [],
    ballState: { lost: i === 2139, speed: 1.12 },
  }));
  const graph = comparisonTrace(series, "pose", 5);
  assert(graph.path.includes(" 90.0L"));
  assert(graph.path.includes(" 10.0L"));
  assert(graph.path.endsWith("L1000.0 63.3"));
  assert.equal(graph.y(-4), 90);
  assert.equal(graph.y(8), 10);
  const path = reviewSignal(series).stroke;
  assert.equal(path.split("M").length - 1, 2);
});

test("Exact replay seeks agree with the scope without discarding fractional scrubs", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.startRecord();
  for (let i = 0; i < 450 * 8; i++) s.tick();
  assert.equal(s.record.length, 450);
  assert(s.replay());
  for (let frame = 0; frame < s.record.length; frame++) {
    s.seekReplay(frame / 449);
    assert.equal(s.replayIndex, frame);
    assert.equal(s.replayFrame, s.record[frame]);
  }
  for (const cursor of [31, 31.125, 31.999, 32]) {
    s.seekReplay(cursor / 449);
    assert(Math.abs(s.replayIndex - cursor) < 1e-12);
    const expected = s.record[Math.floor(cursor)];
    assert.equal(s.replayFrame, expected);
    assert.deepEqual(signalWindow(s).at(-1), asSample(expected));
  }
});

test("MPC experiment imports and exports keep the solver's prediction horizon", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  for (const [requested, actual] of [
    [4, 10],
    [100, 60],
    [33.6, 34],
    [30, 30],
  ]) {
    const data = structuredClone(s.exportExperiment());
    data.control.kind = "MPC";
    data.control.horizon = requested;
    s.loadExperiment(data);
    assert.equal(s.control.kind, "MPC");
    assert.equal(s.control.horizon, actual);
    assert.equal(s.exportExperiment().control.horizon, actual);
  }
});

test("Scrubbing rebuilds the deck trail from recorded turns and never bridges gaps or live time", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const m = new MeasurementLayer();
  m.mode = "trace";
  const line = m.getObjectByName("deck-trail");
  assert(line instanceof Line);
  const state = s.view();
  const frames = Array.from({ length: 181 }, (_, i) => ({
    time: i / 30,
    fixtureId: state.fixtureId,
    pose: [0.03 * Math.cos(i / 20), 0.03 * Math.sin(i / 20), 0.48, 0, 0, 0] as Pose,
  }));
  function jump(index: number) {
    m.update(
      { ...state, ...frames[index], playback: true, recordedDeck: { frames, index } },
      false,
    );
    return m.traceCount;
  }
  assert.equal(jump(0), 1);
  assert.equal(jump(120), 91);
  const geometry = line.geometry;
  const middle = new Vector3().fromBufferAttribute(
    geometry.attributes.position,
    geometry.drawRange.start + 45,
  );
  assert(middle.distanceTo(new Vector3().fromArray(frames[75].pose)) < 1e-6);
  assert.equal(jump(9), 10);
  frames[50].time -= 0.23;
  assert.equal(jump(56), 6);
  frames[52].fixtureId = "other" as typeof state.fixtureId;
  assert.equal(jump(56), 4);
  m.update({ ...state, time: 2 }, false);
  assert.equal(m.traceCount, 1);
  m.mode = "off";
  m.update(state, false);
  assert.equal(m.traceCount, 0);
  assert.equal(geometry.drawRange.count, 0);
});
