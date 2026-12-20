import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BracedTower,
  LEVEL,
  STORIES,
  SCENE_SCALE,
  members,
  rayMass,
  rayStiff,
  braceCount,
  braceStress,
  criticalLevel,
  floorX,
  shownX,
  steelE,
  tubeArea,
} from "../lib/worlds/seismic-model";
import { floorChannels, newWorldFrame } from "../lib/worlds/types";
import { earthHeight, roadPlane, roadForces, RideMode } from "../lib/worlds/circuit-profile";
import { resonantPeak, steadyState } from "../lib/worlds/shaker-scope";
import { Simulation } from "../lib/simulation";
import { ApplicationSession } from "../lib/applications";
import { instrumentReader, worldSnapshot } from "../lib/worlds/measure-feed";

const h = 1 / 120;
function near(a: number, b: number, tolerance = 1e-9) {
  assert.ok(Math.abs(a - b) < tolerance, a + " vs " + b + " within " + tolerance);
}

function energy(t: BracedTower) {
  let kinetic = 0,
    potential = 0;
  for (const [i, m] of members.entries()) {
    kinetic += (m.mass * t.v[i] ** 2) / 2;
    potential += (m.stiffness * (t.u[i] - (t.u[i - 1] ?? 0)) ** 2) / 2;
  }
  return potential + kinetic;
}

test("Pinned X braces recover the same elastic energy and horizontal shear as the story springs", () => {
  const f = newWorldFrame();
  assert.equal(floorX(f, 0), 0);
  for (const [i, name] of floorChannels.entries()) {
    const { stiffness, rise, span, length } = members[i];
    const dx = Math.cos(i) * 0.002;
    f[name] = floorX(f, i) + dx;
    const sigma = braceStress(f, i + 1) * 1e6;
    const directional = ((span / length) * rise) / LEVEL;
    assert.equal(Math.sign(sigma), Math.sign(dx));
    near(
      sigma / steelE,
      (Math.hypot(span + (dx * rise) / LEVEL, rise) -
        Math.hypot(span - (dx * rise) / LEVEL, rise)) /
        (2 * length),
      3e-11,
    );
    near(sigma * tubeArea * directional * braceCount, stiffness * dx, 1e-8);
    near((braceCount * length * tubeArea * sigma ** 2) / (2 * steelE), (stiffness * dx ** 2) / 2);
    near(shownX(f, i + 1, true), f[name] * SCENE_SCALE);
    near(shownX(f, i + 1, false), 0);
  }
  assert.equal(criticalLevel(f, 1), 5);
  assert.equal(criticalLevel(f, 2), 9);
  assert.ok(Math.abs(braceStress(f, criticalLevel(f, 0))) >= Math.abs(braceStress(f, 3)));
});

test("Nine stories stay still at rest and converge to the exact static solution for steady base acceleration", () => {
  const t = new BracedTower();
  for (let n = 0; n < 360; n++) t.step(0, h);
  assert.equal(energy(t), 0);
  const a = 0.21;
  for (let n = 0; n < 120 * 95; n++) t.step(a, h);
  let massAbove = 0;
  for (let i = STORIES - 1; i >= 0; i--) {
    massAbove += members[i].mass;
    const displacement = t.u[i] - (t.u[i - 1] ?? 0);
    near(displacement, (-a * massAbove) / members[i].stiffness, 5e-10);
    near(t.v[i], 0, 1e-8);
  }
});

test("Forced motion balances inertia, damping and shear on every floor. Free vibration loses energy", () => {
  const t = new BracedTower(),
    mirror = new BracedTower();
  for (let n = 1; n < 12 * 120; n++) {
    const ag = 0.62 * Math.sin(3.65 * h * n) + 0.55 * Math.sin(12.7 * h * n);
    t.step(ag, h);
    mirror.step(-ag, h);
    const internal = (i: number) =>
      i >= STORIES
        ? 0
        : members[i].stiffness *
          (t.u[i] - (t.u[i - 1] ?? 0) + rayStiff * (t.v[i] - (t.v[i - 1] ?? 0)));
    for (let i = 0; i < STORIES; i++) {
      const residual =
        members[i].mass * (t.a[i] + ag + rayMass * t.v[i]) + internal(i) - internal(i + 1);
      near(residual, 0, 5e-7);
      near(t.u[i], -mirror.u[i], 1e-15);
    }
  }
  t.step(0, h);
  const start = energy(t);
  let last = start;
  for (let n = 0; n < 120 * 14; n++) {
    t.step(0, h);
    const e = energy(t);
    assert.ok(e <= last + 1e-7);
    last = e;
  }
  assert.ok(start > 1 && last < start * 0.02);
});

test("The average acceleration integrator converges quadratically under step halving", () => {
  const at = (hz: number) => {
    const t = new BracedTower();
    for (let k = 1; k <= hz * 6; k++) t.step(0.22 * Math.sin((3.3 * k) / hz), 1 / hz);
    return t.u[8];
  };
  const ref = at(1920);
  const a = Math.abs(at(60) - ref),
    b = Math.abs(at(120) - ref),
    c = Math.abs(at(240) - ref);
  assert.ok(a / b > 3.5 && b / c > 3.5 && b < 0.0001, [a, b, c].join(" "));
});

test("The same tower advances off camera. Pause, arbitrary tape access and re-entry preserve measurement semantics", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const apps = new ApplicationSession(s);
  assert.ok(apps.select("seismic"));
  apps.setInput(0, 0.72);
  for (let i = 0; i < 1440; i++) {
    apps.tick();
    s.tick();
  }
  const f = { ...apps.world },
    snap = worldSnapshot(apps.world);
  assert.ok(Math.abs(f.floor9) > 0.01);
  assert.ok(Math.abs(f.braceLamp) > 0.0001);
  assert.equal(apps.shot.variant, 0);
  s.paused = true;
  apps.shot.variant = 2;
  apps.shot.camera = 1;
  // A UI pause suppresses explicit physics steps, while the observer
  // still receives ticks. Simulation.tick() itself is a deliberate single step.
  for (let k = 0; k < 46; k++) apps.tick();
  assert.deepEqual(apps.world, f);
  s.paused = false;
  for (let k = 0; k < 240; k++) {
    apps.tick();
    s.tick();
  }
  assert.notEqual(apps.world.floor9, f.floor9);
  const reader = instrumentReader();
  let tLast = -1,
    stress = 0,
    roof = 0,
    l05 = 0;
  reader(snap, (p) => {
    tLast = p.t;
    stress = p.brace5 ?? NaN;
    roof = p.w ?? NaN;
    l05 = p.floor5 ?? NaN;
  });
  near(tLast, f.t);
  near(stress, braceStress(f, 5));
  near(roof, f.floor9);
  near(l05, f.floor5);
  assert.ok(apps.select("manual"));
  assert.ok(apps.select("seismic"));
  for (const k of floorChannels) near(apps.world[k], 0);
  near(apps.world.braceLamp, 0);
});

test("Analytic road grade, crossfall and dynamic curvature agree with independent mesh height samples", () => {
  for (let j = 0; j < 180; j++) {
    const x = 139 * Math.sin(j * 0.1),
      z = 102 * Math.cos(j * 0.07),
      a = 0.8 * j;
    const p = roadPlane(x, z, a);
    const y = (u: number, v: number) =>
      earthHeight(x + u * Math.sin(a) + v * Math.cos(a), z - u * Math.cos(a) + v * Math.sin(a));
    const d = 0.01;
    near(p.y, y(0, 0));
    near(p.grade, (y(d, 0) - y(-d, 0)) / (2 * d), 4e-9);
    near(p.crossfall, (y(0, d) - y(0, -d)) / (2 * d), 4e-9);
    near(p.curvature, (y(d, 0) + y(-d, 0) - 2 * y(0, 0)) / d ** 2, 1e-9);
    const speed = 22,
      acc = -3,
      lateral = 4,
      dt = 0.0002;
    const path = (k: number) => y(speed * k + 0.5 * acc * k * k, 0.5 * lateral * k * k);
    const accY = (path(dt) + path(-dt) - 2 * path(0)) / dt ** 2;
    near(
      roadForces(p, speed, acc, lateral, 9.81).excitation,
      accY / Math.hypot(1, p.dx, p.dz),
      1e-6,
    );
  }
});

test("Uphill acceleration loads the rear. Heave compresses over a dip, then settles without bias", () => {
  const level = { dx: 0, dz: 0, y: 0, grade: 0, crossfall: 0, curvature: 0 };
  assert.deepEqual(roadForces(level, 25, 0, 0, 9.81), { drive: 0, right: 0, excitation: 0 });
  const slope = roadForces({ ...level, grade: 0.035, dx: 0.035 }, 25, 0, 0, 9.81);
  assert.ok(slope.drive > 0);
  near(slope.right, 0);
  const a = new RideMode(),
    b = new RideMode();
  for (let n = 0; n < 300; n++) {
    a.step(0.72, h);
    b.step(-0.72, h);
    near(a.offset, -b.offset);
  }
  near(a.offset, -0.72 / (2 * Math.PI * 1.96) ** 2, 1e-8);
  for (let n = 0; n < 300; n++) a.step(0, h);
  near(a.offset, 0, 1e-8);
  a.step(55, h);
  a.reset();
  near(a.step(0, h), 0);
});

test("The displayed resonant peak is a maximum of the displacement ratio over the damping control range", () => {
  for (let i = 0; i <= 160; i++) {
    const damping = 0.04 + i * 0.001;
    const frequency = resonantPeak(damping);
    const ratio = steadyState(frequency, damping);
    assert.ok(frequency < 1.02 && frequency > 0.97);
    for (const delta of [-0.4, -0.05, -0.0002, 0.0002, 0.05, 0.37])
      assert.ok(steadyState(frequency + delta, damping) < ratio);
    near(
      (steadyState(frequency + 0.000001, damping) - steadyState(frequency - 0.000001, damping)) /
        0.000002,
      0,
      1e-6,
    );
  }
});

test("Pressure centre and RMS sweep points keep their units through a recorded controller frame", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const a = new ApplicationSession(s);
  for (const id of ["balance", "vibration"] as const) {
    assert.ok(a.select(id));
    a.setInput(0.54, 0.47);
    for (let i = 0; i < 3 * 240; i++) {
      a.tick();
      s.tick();
      if (i % 21 !== 0) continue;
      const f = worldSnapshot(a.world);
      const seen = { x: NaN, y: NaN, t: NaN, z: NaN, w: NaN };
      instrumentReader()(f, (p) => Object.assign(seen, p));
      near(seen.t, f.t);
      if (id === "balance") {
        near(seen.x, f.planeX);
        near(seen.y, f.planeY);
        near(seen.z, 1000 * f.copX);
        near(seen.w, 1000 * f.copZ);
      } else {
        near(seen.z, f.frequency);
        near(seen.w, f.metric);
      }
    }
  }
});
