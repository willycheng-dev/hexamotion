import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Vector3 } from "three";
import { alpineHeight, CoasterPath, rideAngle, gauge } from "../lib/worlds/coaster-path";
import { railSweep } from "../lib/worlds/coaster-rails";

const image = readFileSync(new URL("../public/worlds/flight/oberland.elev", import.meta.url));
const raster = new Uint16Array(image.buffer, image.byteOffset, image.byteLength / 2);
const ground = (x: number, z: number) => alpineHeight(raster, x, z);
const path = new CoasterPath();
path.fit(ground);
const tau = Math.PI * 2;

test("Coaster track, car and gates share a banked, grade independent gauge and a closed camera frame", (t) => {
  let minClear = Infinity,
    worstCurve = 0,
    maxAngle = 0,
    run = 0;
  let last = path.frame(0);
  for (let i = 0; i <= 16384; i++) {
    const phase = (8 * tau * i) / 16384;
    const a = rideAngle(phase) + 0.76,
      f = path.frame(a);
    const at = f.offset(-0.72),
      to = f.offset(0.72);
    assert(Math.abs(at.distanceTo(to) - 1.44) < 1e-10);
    assert(Math.abs(f.normal.dot(f.tangent)) + Math.abs(f.across.dot(f.tangent)) < 1e-10);
    assert(Math.abs(f.bank - 0.116 * Math.sin(16 * (a + 0.76))) < 1e-12);
    assert(new Vector3(0, 0, -1).applyQuaternion(f.q).distanceTo(f.tangent) < 1e-9);
    assert(new Vector3(0, 1, 0).applyQuaternion(f.q).distanceTo(f.normal) < 1e-9);
    for (const point of [at, to, f.offset(0, -0.59)]) {
      minClear = Math.min(minClear, point.y - ground(point.x, point.z));
    }
    const dx = f.center.distanceTo(last.center);
    run += dx;
    if (dx > 0) worstCurve = Math.max(worstCurve, f.tangent.angleTo(last.tangent) / dx);
    maxAngle = Math.max(maxAngle, Math.abs(Math.asin(f.tangent.y)));
    last = f;
  }
  t.diagnostic(JSON.stringify({ minClear, worstCurve, run, maxAngle }));
  assert(minClear > 1.7 && worstCurve < 0.16 && maxAngle < 0.88);
  const end = path.frame(tau);
  assert(end.center.distanceTo(path.frame(0).center) < 1e-10);
  assert(end.normal.distanceTo(path.frame(0).normal) < 1e-10);
});

test("All pairs of manufactured rails keep their center spacing through slopes and the seam", (t) => {
  const sweeps = [railSweep(path, -1), railSweep(path, 1)];
  const profile = 14;
  const [a, b] = sweeps.map((g) => g.getAttribute("position"));
  let error = 0;
  assert.equal(a.count, 784 * profile);
  for (let i = 0; i < a.count; i++) {
    const p = new Vector3().fromBufferAttribute(a, i);
    const q = new Vector3().fromBufferAttribute(b, i);
    error = Math.max(error, Math.abs(p.distanceTo(q) - gauge));
  }
  for (const sweep of sweeps) {
    const pos = sweep.getAttribute("position");
    const normal = sweep.getAttribute("normal");
    const ids = sweep.index!.array;
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3(),
      n = new Vector3();
    for (let i = 0; i < ids.length; i += 3) {
      a.fromBufferAttribute(pos, ids[i]);
      b.fromBufferAttribute(pos, ids[i + 1]).sub(a);
      c.fromBufferAttribute(pos, ids[i + 2]).sub(a);
      n.fromBufferAttribute(normal, ids[i]);
      assert(b.cross(c).normalize().dot(n) > 0.85);
    }
    sweep.dispose();
  }
  t.diagnostic(JSON.stringify({ pairs: a.count, maxGaugeErrorMM: error * 1000 }));
  assert(error < 0.000045);
});
