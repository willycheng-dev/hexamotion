import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  Group,
  Mesh,
  MeshBasicMaterial,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Vector3,
  Raycaster,
  DoubleSide,
} from "three";
import { airframeShell, shellPoint } from "../lib/worlds/airframe-shell";
import {
  coarseRadius,
  farSegments,
  fineSegments,
  fitElevation,
  mapSide,
  terrainDetail,
} from "../lib/worlds/flight-terrain";
import { bend, controlFoil, driveFoil, hinge } from "../lib/worlds/airfoil";
import { altitudeLine } from "../lib/worlds/combiner";
import { pairScene, takeSource } from "../lib/cine-source";
import { makeRacingCrew } from "../lib/worlds/racing-crew";
import { cameraPose, dollyBetween } from "../lib/camera-move";
import { worldIds, newWorldFrame } from "../lib/worlds/types";
import { attachToSlab, motionReadings } from "../lib/worlds/seismic-office";
import { structuralDrift } from "../lib/worlds/seismic";
import { couplingPower } from "../lib/worlds/coupling";
import { steadyState } from "../lib/worlds/shaker-scope";
import {
  Handhold,
  strapLength,
  trackAngle,
  trackCurve,
  trackOffset,
  trackPhase,
} from "../lib/worlds/track-route";
import { StanceModel } from "../lib/worlds/stance-model";
import { SuspendedLamp, bulbDrop } from "../lib/worlds/suspended-lamp";
import { feed, instrumentReader } from "../lib/worlds/measure-feed";
import { ApplicationSession } from "../lib/applications";
import { Simulation } from "../lib/simulation";

test("Every camera and effect has its own full-size 384 × 230 still", () => {
  const shots = new Set<string>();
  for (const id of worldIds) {
    const count = id === "driving" ? 4 : id === "seismic" ? 3 : 2;
    for (let camera = 0; camera < 4; camera++) {
      for (let effect = 0; effect < count; effect++) {
        const name = id + "-" + camera + (effect ? "-v" + effect : "") + ".webp";
        const data = readFileSync(new URL("../public/worlds/views/" + name, import.meta.url));
        assert.equal(data.subarray(0, 4).toString(), "RIFF", name);
        assert.equal(data.readUInt32LE(4), data.length - 8, name);
        assert.equal(data.subarray(8, 16).toString(), "WEBPVP8X", name);
        assert.equal(data.readUIntLE(24, 3) + 1, 384, name);
        assert.equal(data.readUIntLE(27, 3) + 1, 230, name);
        assert.ok(data.length > 800, name);
        const key = data.toString("base64");
        assert.ok(!shots.has(key), name + " duplicates a different camera or condition");
        shots.add(key);
      }
    }
  }
  assert.equal(shots.size, 116);
});

test("Polar dolly around a rig keeps radius and follows the short arc", () => {
  const make = (a: number) =>
    cameraPose(new Vector3(2 * Math.cos(a), 2 * Math.sin(a), 0.81), new Vector3(0, 0, 0.81));
  const out = make(0);
  for (const [a, b] of [
    [0, Math.PI],
    [Math.PI - 0.47, -Math.PI + 0.37],
    [0, 0],
  ]) {
    for (let i = 0; i <= 500; i++) {
      dollyBetween(make(a), make(b), i / 500, out);
      assert.ok(Math.abs(out.aim.distanceTo(out.eye) - 2) < 1e-10);
      if (a > 1) assert.ok(out.eye.x < -1.7);
    }
  }
});

test("Track angle, curvature and sleeper coordinates describe the same route", () => {
  const ds = 0.002;
  for (let s = -110; s < 5000; s += 8.4) {
    const phase = trackPhase(s);
    for (const h of [-11, 0, 32, 84]) {
      const gradient = (trackOffset(h + ds, phase) - trackOffset(h - ds, phase)) / (2 * ds);
      assert.ok(Math.abs(gradient - Math.tan(trackAngle(h, phase))) < 1e-7);
      const curvature =
        (Math.tan(trackAngle(h + ds, phase)) - Math.tan(trackAngle(h - ds, phase))) / (2 * ds);
      assert.ok(Math.abs(curvature - trackCurve(s + h)) < 1e-8);
    }
  }
});

test("Standing model returns to equilibrium and bounds the pressure estimate", () => {
  const m = new StanceModel(),
    f = newWorldFrame();
  let peak = 0;
  for (let i = 0; i < 1300; i++) {
    const a = i < 236 ? 5 * Math.sin(i * 0.043) : 0;
    m.step(f, a, -a, 0, 0, 9.81, 1 / 120);
    peak = Math.max(peak, Math.abs(f.copZ));
    assert(Math.abs(f.copX) <= 0.123 && Math.abs(f.copZ) <= 0.087);
  }
  assert(peak > 0.04);
  assert(Math.abs(f.copX) + Math.abs(f.copZ) < 1e-8);
});

test("Coupling field, RMS reference, samples and frame history stay in instrument units", () => {
  assert.equal(couplingPower(0, 0), 100);
  assert.ok(Math.abs(couplingPower(12, 0) - 100 / Math.E) < 1e-9);
  assert.equal(couplingPower(12, 0), couplingPower(0, -9));
  assert.equal(steadyState(0, 0.1), 1);
  assert.ok(Math.abs(steadyState(1.02, 0.04) - Math.hypot(1, 0.08) / 0.08) < 1e-9);
  const read = instrumentReader();
  const f = newWorldFrame();
  const a: number[] = [];
  for (let i = 1; i <= 4735; i++) {
    f.t = i / 120;
    feed(f, i, i * 2, i * 4);
    if (i % 11 === 0) read(f, (p) => a.push(p.x));
  }
  read(f, (p) => a.push(p.x));
  read(f, (p) => a.push(p.x));
  assert.equal(a.length, 4735);
  assert(a.every((x, i) => x === i + 1));
  const next = newWorldFrame();
  feed(next, 1, 2, 4);
  read(next, (p) => a.push(p.z));
  assert.equal(a.at(-1), 4);
});

test("Camera selections can survive a restart but never leak into the next scenario", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const a = new ApplicationSession(s);
  assert.ok(a.select("driving"));
  a.shot.camera = 3;
  a.shot.variant = 1;
  for (let i = 0; i < 121; i++) {
    a.tick();
    s.tick();
  }
  const before = [...s.pose];
  s.paused = true;
  a.shot.camera = 1;
  a.tick();
  assert.deepEqual(s.pose, before);
  s.paused = false;
  assert.ok(a.select("driving"));
  assert.deepEqual(a.shot, { camera: 1, variant: 1 });
  assert.ok(a.select("seismic"));
  assert.deepEqual(a.shot, { camera: 0, variant: 0 });
});

test("Both glove contacts follow the released wheel without stretching either arm", () => {
  const glb = readFileSync(new URL("../public/worlds/driving/racing-458.glb", import.meta.url));
  const tree = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  const hub = tree.nodes.find((n: { name: string }) => n.name === "steering_wheel");
  const frame = newWorldFrame(),
    body = new Group(),
    wheel = new Group();
  const rest = new Quaternion().fromArray(hub.rotation);
  wheel.position.fromArray(hub.translation);
  body.add(wheel);
  const crew = makeRacingCrew(body);
  crew.mount(wheel);
  const parts = (suffix: string) => body.children.filter((o) => o.name.endsWith(suffix));
  const upper = parts("sleeve"),
    lower = parts("gauntlet");
  const palms = wheel.children.filter((o) => o.name.endsWith("glove"));
  assert.equal(palms.length, 2);
  let maxError = 0;
  const axis = new Vector3(0, 1, 0);
  for (let i = 0; i <= 900; i++) {
    frame.steering = i / 450 - 1;
    wheel.quaternion
      .copy(rest)
      .multiply(new Quaternion().setFromAxisAngle(axis, frame.steering * 4.36));
    crew.update(frame, i % 2 === 1, wheel);
    for (let j = 0; j < 2; j++) {
      const elbow = new Vector3(0, 0.287, 0)
        .applyQuaternion(upper[j].quaternion)
        .add(upper[j].position);
      const wrist = new Vector3(0, 0.26, 0)
        .applyQuaternion(lower[j].quaternion)
        .add(lower[j].position);
      const contact = palms[j].localToWorld(new Vector3(0.208, -0.069, -0.024));
      const shoulder = new Vector3(-0.346 + (j ? 1 : -1) * 0.183, 0.836, 0.126);
      assert.ok(upper[j].position.distanceTo(shoulder) < 0.048);
      assert.equal(upper[j].scale.y, 1);
      assert.equal(lower[j].scale.y, 1);
      maxError = Math.max(maxError, elbow.distanceTo(lower[j].position), wrist.distanceTo(contact));
    }
  }
  assert.ok(maxError < 1e-8, "wrist or elbow gap " + maxError);
});

test("Hanging reference conserves cable length, reverses direction with the deck and damps to plumb", () => {
  const p = new SuspendedLamp(),
    q = new SuspendedLamp(),
    dt = 1 / 120;
  let peak = 0;
  for (let i = 0; i < 2400; i++) {
    const wave = i > 660 ? 0 : Math.sin(i * dt * 3.1) * 0.48;
    p.step([wave, 0, 0], 9.81, dt);
    q.step([0, -wave, 0], 9.81, dt);
    peak = Math.max(peak, Math.abs(p.ray.x));
    assert.ok(Math.abs(p.ray.length() * bulbDrop - 0.84) < 1e-12);
    assert.ok(Math.abs(p.ray.dot(p.rate)) < 1e-12);
    assert.ok(Math.abs(p.ray.x + q.ray.z) < 1e-11);
    assert.ok(Math.abs(p.ray.z) + Math.abs(q.ray.x) < 1e-12);
    const angle = Math.atan2(q.ray.x, -q.ray.y),
      depth = Math.asin(q.ray.z);
    const preview = new Vector3(0, -1, 0)
      .applyAxisAngle(new Vector3(1, 0, 0), -depth)
      .applyAxisAngle(new Vector3(0, 0, 1), angle);
    assert.ok(q.ray.distanceTo(preview) < 1e-10);
  }
  assert.ok(peak > 0.16 && peak < 0.88);
  assert.ok(p.ray.y < -0.999999 && q.ray.y < -0.999999);
  for (let i = 0; i < 2000; i++) p.step([0.24, 0.32, 0], 9.81, dt);
  assert.ok(p.ray.distanceTo(new Vector3(-0.24 * 6, -9.81, -0.32 * 6).normalize()) < 1e-5);
  p.reset();
  assert.deepEqual(p.ray.toArray(), [0, -1, 0]);
  for (let i = 0; i < 260; i++) p.step([0, 0, 0], 0, dt);
  assert.equal(p.rate.length(), 0);
});

test("Office and ceiling stay rigid under both signs of X drift and screens show unamplified millimetres", () => {
  const f = newWorldFrame(),
    p = new Vector3(0.121, 0.915, 0.431),
    q = new Vector3(0.882, 2.007, 1.185);
  f.deckX = 0.006;
  f.deckY = -0.011;
  for (let i = -40; i <= 40; i++) {
    f.specimen = i / 1000;
    const top = structuralDrift(f.specimen, 5),
      bottom = structuralDrift(f.specimen, 4);
    const slope = (top - bottom) / 3.32;
    const wall = new Matrix4().makeShear(0, 0, slope, 0, 0, 0).setPosition(top, 3.32, 0);
    wall.multiply(new Matrix4().makeTranslation(0, -3.32, 0));
    for (const height of [0.329, 3.04]) {
      const rigid = wall.clone().multiply(attachToSlab(new Matrix4(), slope, height));
      const separation = p.clone().applyMatrix4(rigid).distanceTo(q.clone().applyMatrix4(rigid));
      assert.ok(Math.abs(separation - p.distanceTo(q)) < 1e-10);
      const reference = new Vector3(0.313, height, 0.25);
      assert.ok(
        reference.clone().applyMatrix4(wall).distanceTo(reference.applyMatrix4(rigid)) < 1e-10,
      );
    }
    const [gx, roof, gy, local] = motionReadings(f, structuralDrift, 90);
    assert.deepEqual([gx, roof, gy], [6, i, -11]);
    assert.ok(Math.abs(local - i * (1 - Math.cos((5 * Math.PI) / 18))) < 1e-10);
  }
});

test("Cabin suspension resists abrupt roll and settles against residual lateral load", () => {
  for (const g of [1.62, 9.81, 20]) {
    for (const cant of [-0.14, 0.1, 0]) {
      const handle = new Handhold();
      const a = 0.061 * g;
      const first = handle.step(a, cant, g, 1 / 120);
      assert.ok(Math.abs(cant - first) < 0.001);
      let angle = 0;
      for (let i = 0; i < 1680; i++) angle = handle.step(a, cant, g, 1 / 120);
      const error = a * Math.cos(cant) - g * Math.sin(cant);
      const normal = g * Math.cos(cant) + a * Math.sin(cant);
      assert.ok(Math.abs(Math.tan(angle) + error / normal) < 0.00001);
      assert.ok(
        Math.abs(
          Math.hypot(strapLength * Math.cos(angle), strapLength * Math.sin(angle)) - strapLength,
        ) < 1e-9,
      );
      assert.ok(Math.abs(angle - handle.step(a, cant + 0.057, g, 1 / 120) + 0.057) < 0.003);
    }
  }
  const lunar = new Handhold();
  for (let i = 0; i < 1600; i++) {
    const angle = lunar.step(0.77 * Math.cos(i * 0.012), -0.09, 0, 1 / 120);
    assert.ok(Math.abs(angle) <= 0.560001);
  }
});

test("Articulated airfoils preserve distance to both ends of each three-dimensional pivot", () => {
  const p = new Vector3(),
    q = new Vector3();
  for (const kind of ["aileron", "elevator"] as const)
    for (const side of [-1, 1]) {
      const g = controlFoil(kind, side);
      const m = new Mesh(g, new MeshBasicMaterial());
      const { root, tip } = hinge(kind, side);
      const count = g.attributes.position.count;
      let moving = 0,
        fixed = 0;
      for (const angle of [-0.235, 0.193, 0]) {
        driveFoil(m, 0.53, angle);
        for (let i = 0; i < count; i++) {
          p.fromBufferAttribute(g.attributes.position, i);
          m.getVertexPosition(i, q);
          if (kind === "aileron") q.y -= 0.53 * bend(p.z);
          if (q.distanceTo(p) > 0.001 && angle) {
            assert.ok(Math.abs(q.distanceTo(root) - p.distanceTo(root)) < 2e-6);
            assert.ok(Math.abs(q.distanceTo(tip) - p.distanceTo(tip)) < 2e-6);
            moving++;
          } else if (angle) fixed++;
          else assert.ok(p.distanceTo(q) < 2e-6);
        }
      }
      assert.ok(fixed > 500 && moving > 200);
      g.dispose();
      m.material.dispose();
    }
});

test("The combiner projects the reference elevation through the pilot eye during pitch, yaw and bank", () => {
  const up = new Vector3(0, 1, 0);
  const rad = Math.PI / 180;
  for (const roll of [-11, -4, 0, 6, 10]) {
    for (const pitch of [-7, 0, 5]) {
      const q = new Group();
      q.rotation.set(roll * rad, 0.051, pitch * rad, "YZX");
      const local = up.clone().applyQuaternion(q.quaternion.clone().invert());
      for (const z of [-0.218, -0.104, 0, 0.104, 0.218])
        for (const degrees of [-10, -5, 0, 5, 10]) {
          const point = new Vector3(0.862, altitudeLine(local, 0.862, z, degrees), z);
          const elevation = Math.asin(point.normalize().applyQuaternion(q.quaternion).y);
          assert.ok(Math.abs(elevation - degrees * rad) < 1e-8);
        }
    }
  }
});

test("The flight track and control surfaces survive out-of-order film seeks, independent of draw rate", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const a = new ApplicationSession(s);
  pairScene(s, a);
  assert.ok(a.select("flight"));
  const dt = 1 / 120;
  let x = 3300,
    z = 1000,
    h = 5500,
    previous = -1,
    positive = 0,
    negative = 0;
  for (let i = 0; i < 2400; i++) {
    a.setInput(i < 1200 ? 1 : -1, 1);
    a.tick();
    s.tick();
    const f = a.world;
    if (previous === f.t) continue;
    previous = f.t;
    const horizontal = Math.cos(f.pitch) * f.speed * dt;
    x += horizontal * Math.cos(0.66 - f.heading);
    z -= horizontal * Math.sin(0.66 - f.heading);
    h += f.speed * dt * Math.sin(f.pitch);
    positive = Math.max(positive, f.aileron);
    negative = Math.min(negative, f.aileron);
    assert.ok(Math.hypot(f.groundX - x, f.groundZ - z, f.altitude - h) < 1e-6);
  }
  assert.ok(positive > 0.13 && negative < -0.13 && h > 5590);
  const take = takeSource(s, "recent", "flight")!;
  const sample = take.at(3.652).world!;
  assert.ok(take.at(8.6).world!.altitude > sample.altitude + 25);
  take.at(0.3);
  take.at(7);
  assert.deepEqual(take.at(3.652).world, sample);
});

test("Director seeks restore instrument samples at 120 Hz without leaking the future or editing the live feed", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const app = new ApplicationSession(s);
  pairScene(s, app);
  for (const id of [
    "machining",
    "vibration",
    "photonics",
    "camera",
    "seismic",
    "balance",
  ] as const) {
    assert.ok(app.select(id));
    const ticks = id === "machining" ? 10560 : 1440;
    for (let i = 0; i < ticks; i++) {
      app.setInput(Math.sin(i / 80) * 0.81, Math.cos(i / 95) * 0.73);
      app.tick();
      s.tick();
    }
    const tape = takeSource(s, "recent", id)!;
    const read = instrumentReader();
    let history: number[][] = [];
    function check(f: typeof app.world) {
      const ok = read(
        f,
        (p, n) => history.push([n, p.t, p.x, p.y, p.z, p.w ?? 0]),
        () => {
          history = [];
        },
      );
      assert.equal(ok, true, id);
      const first = history[0],
        last = history.at(-1)!;
      assert.ok(last[1] <= f.t + 1e-8 && f.t - last[1] < 0.00834, id);
      assert.ok(history.length === last[0] - first[0] + 1);
      assert.ok(history.every((q) => q.every(Number.isFinite)));
      return history.slice();
    }
    const live = check(app.world);
    if (id === "machining") assert.equal(live.length, 4096);
    const early = check(tape.at(0.7836).world!);
    const middle = check(tape.at(2.608).world!);
    assert.ok(middle.length - early.length >= 218);
    check(tape.at(tape.duration - 0.12).world!);
    assert.deepEqual(check(tape.at(0.7836).world!), early);
    assert.deepEqual(check(tape.at(2.608).world!), middle);
    assert.deepEqual(check(app.world), live);
  }
});

test("Oberland terrain has no gaps at a mirrored tile edge or detail transition", (t) => {
  const data = readFileSync(new URL("../public/worlds/flight/oberland.elev", import.meta.url));
  const field = new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2);
  const patch = (n: number) => new PlaneGeometry(mapSide, mapSide, n, n).rotateX(-Math.PI / 2);
  const fine = patch(fineSegments),
    far = patch(farSegments);
  assert.throws(() => fitElevation(field.subarray(1), fine, far));
  fitElevation(field, fine, far);
  const small = far.attributes.position,
    pts = fine.attributes.position;
  const p = fine.attributes.parentSlope,
    f = fine.attributes.normal;
  const stride = fineSegments / farSegments;
  let maxGap = 0,
    maxOriginal = 0,
    maxFace = 0,
    edgeCount = 0;
  for (let i = 0; i <= fineSegments; i++)
    for (let j = 0; j <= fineSegments; j++) {
      const n = i * (fineSegments + 1) + j;
      assert.equal(pts.getY(n), field[n]);
      const row = Math.min(farSegments - 1, Math.floor(i / stride));
      const col = Math.min(farSegments - 1, Math.floor(j / stride));
      const s = i / stride - row,
        r = j / stride - col;
      const tri = (row * farSegments + col) * 6 + (r + s > 1 ? 3 : 0);
      // Evaluate the actual index buffer. At a detail swap the fine mesh must
      // be coplanar with its parent triangle across the entire face.
      const a = new Vector3().fromBufferAttribute(small, far.index!.getX(tri));
      const b = new Vector3().fromBufferAttribute(small, far.index!.getX(tri + 1));
      const c = new Vector3().fromBufferAttribute(small, far.index!.getX(tri + 2));
      const face = b.sub(a).cross(c.sub(a)).normalize();
      const delta = new Vector3(pts.getX(n), p.getW(n), pts.getZ(n)).sub(a);
      maxFace = Math.max(maxFace, Math.abs(face.dot(delta)));
      const seamX = j === 0 || j === fineSegments,
        seamZ = i === 0 || i === fineSegments;
      if (!seamX && !seamZ) continue;
      if (seamX) {
        assert.equal(f.getX(n), 0);
        assert.equal(p.getX(n), 0);
      }
      if (seamZ) {
        assert.equal(f.getZ(n), 0);
        assert.equal(p.getZ(n), 0);
      }
      const linear = seamX ? s : r;
      const first =
        (row + Number(i === fineSegments)) * (farSegments + 1) + col + Number(j === fineSegments);
      const h0 = small.getY(first);
      const last = (seamX ? i : j) === fineSegments;
      const h1 = last ? h0 : small.getY(first + (seamX ? farSegments + 1 : 1));
      const h = h0 * (1 - linear) + h1 * linear;
      maxGap = Math.max(maxGap, Math.abs(h - p.getW(n)));
      maxOriginal = Math.max(maxOriginal, Math.abs(h - pts.getY(n)));
      edgeCount++;
    }
  assert.equal(edgeCount, fineSegments * 4);
  assert(maxOriginal > 100);
  assert(maxGap < 0.0001);
  assert(maxFace < 0.00001);
  for (const f of [-1, 1])
    for (let d = 0; d <= coarseRadius; d += 5) {
      assert(terrainDetail(f * (mapSide / 2 + d), 0));
      assert(terrainDetail(0, f * (mapSide / 2 + d)));
    }
  assert(!terrainDetail(mapSide, 0));
  assert(!terrainDetail(0, mapSide));
  fine.dispose();
  far.dispose();
  t.diagnostic(JSON.stringify({ vertices: field.length, edgeCount, maxOriginal, maxGap, maxFace }));
});

test("The HX-306 airframe is closed through both rows of recessed, independently glazed apertures", (t) => {
  const body = airframeShell();
  const skin = [body.shell, body.rims, body.seals, body.panes];
  const vertices = new Map<string, number>(),
    edges = new Map<number, { n: number; sum: number }>();
  let triangles = 0;
  for (const g of skin) {
    const indices = g.getIndex()!,
      p = g.attributes.position;
    const ids = Array.from({ length: p.count }, (_, i) => {
      const key = new Vector3()
        .fromBufferAttribute(p, i)
        .toArray()
        .map((v) => Math.round(v * 1e5))
        .join("/");
      assert(!key.includes("NaN"));
      if (!vertices.has(key)) vertices.set(key, vertices.size);
      return vertices.get(key)!;
    });
    function add(a: number, b: number) {
      const from = ids[a],
        to = ids[b];
      assert.notEqual(from, to);
      const key = Math.min(from, to) * 1e6 + Math.max(from, to);
      const stat = edges.get(key) ?? { n: 0, sum: 0 };
      stat.n++;
      stat.sum += Math.sign(to - from);
      edges.set(key, stat);
    }
    for (let i = 0; i < indices.count; i += 3) {
      const a = indices.getX(i),
        b = indices.getX(i + 1),
        c = indices.getX(i + 2);
      add(a, b);
      add(b, c);
      add(c, a);
      triangles++;
    }
  }
  let open = 0,
    backward = 0;
  for (const edge of edges.values()) {
    if (edge.n !== 2) open++;
    else if (edge.sum !== 0) backward++;
  }
  const sides = [1, -1].map((sign) => body.windows.filter((a) => a.side === sign).length);
  assert.equal(sides[0], sides[1]);
  assert(sides[0] >= 28);
  t.diagnostic(JSON.stringify({ triangles, open, backward, sides, edges: edges.size }));
  assert.equal(open, 0);
  assert.equal(backward, 0);
  const mat = new MeshBasicMaterial({ side: DoubleSide });
  const parts = skin.map((g) => new Mesh(g, mat));
  for (const { x, a } of body.windows) {
    const point = shellPoint(x, a);
    const origin = shellPoint(x, a, 0.6);
    const ray = new Raycaster(origin, point.clone().sub(origin).normalize(), 0, 1);
    const first = ray.intersectObjects(parts, false)[0];
    assert(first && first.object === parts[3]);
    const depth = point.distanceTo(first.point);
    assert(depth >= 0.0119 && depth < 0.0129, "sealed pane depth " + depth);
  }
  for (const g of skin) g.dispose();
  mat.dispose();
});
