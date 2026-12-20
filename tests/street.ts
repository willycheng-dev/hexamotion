import assert from "node:assert/strict";
import { test } from "node:test";
import { Group, Vector3, Mesh } from "three";
import { curbFleet } from "../lib/worlds/curb-fleet";
import { StreetMode, StreetMotion } from "../lib/worlds/street-motion";
import { seeded } from "../lib/worlds/experience-art";
import { parcels } from "../lib/worlds/urban-parcels";
import { newWorldFrame } from "../lib/worlds/types";
import { supportShare, supportSpan } from "../lib/worlds/stance-model";

test("two horizontal modes converge at the same energy at 120 and 480 Hz", () => {
  const a = new StreetMode(0.83, 0.252),
    b = new StreetMode(0.83, 0.252);
  for (let i = 0; i < 4800; i++) {
    const x = 0.78 * Math.sin(i * 0.043),
      z = 0.31 * Math.sin(i * 0.037);
    a.step(x, z, 1 / 120);
    for (let j = 0; j < 4; j++) b.step(x, z, 1 / 480);
    assert(Math.hypot(a.x - b.x, a.z - b.z, a.vx - b.vx, a.vz - b.vz) < 1e-12);
  }
  for (let i = 0; i < 2400; i++) a.step(0, 0, 1 / 120);
  assert(Math.hypot(a.x, a.z, a.vx, a.vz) < 1e-10);
});
test("a held acceleration deflects the canopy, poles and vehicles opposite the base", () => {
  const city = new StreetMotion(),
    f = newWorldFrame();
  for (let i = 0; i < 2400; i++) city.step(f, 1, (-0.5 * (i + 1)) / 120, 1 / 120);
  assert(f.crownX < f.postX && f.postX < 0);
  assert(f.crownZ > f.postZ && f.postZ > 0);
  for (const [x, z, hz] of [
    [f.crownX, f.crownZ, 0.83],
    [f.postX, f.postZ, 1.72],
    [f.vanX, f.vanZ, 1.31],
    [f.wagonX, f.wagonZ, 1.61],
  ]) {
    const k = (2 * Math.PI * hz) ** 2;
    assert(Math.abs(x * k + 1) < 1e-9 && Math.abs(z * k - 0.5) < 1e-9);
  }
});
test("skyline footprints remain separated and repeat for the same seed", () => {
  const data = parcels(seeded(751));
  assert.deepEqual(data, parcels(seeded(751)));
  const blocks = [...data.near, ...data.far];
  assert.equal(blocks.length, 122);
  for (const [i, [x, z, w, d]] of blocks.entries())
    for (const [u, v, a, b] of blocks.slice(i + 1)) {
      const gap = Math.max(Math.abs(x - u) - (w + a) * 0.5, Math.abs(z - v) - (d + b) * 0.5);
      assert(gap > 6, "parcel overlap " + JSON.stringify({ x, z, u, v, gap }));
    }
});
test("displayed foot load is the energy fraction used for the support sound", () => {
  assert.equal(supportShare(0), 0.5);
  for (let i = -100; i <= 100; i++) {
    const x = i * 0.0012;
    const l = supportShare(x),
      r = supportShare(-x);
    assert(Math.abs(l + r - 1) < 1e-14);
    assert(Math.abs((r - l) * supportSpan * 0.5 - x) < 1e-12);
    assert(Math.abs(Math.hypot(Math.sqrt(l), Math.sqrt(r)) - 1) < 1e-14);
  }
});

test("Parking bays have planted tyres with free wheel travel and reproducible suspension", (t) => {
  const ground = new Group(),
    fleet = curbFleet(ground);
  const frame = newWorldFrame(),
    wheel = new Vector3(),
    point = new Vector3();
  const fixed = fleet.assembly.children[0];
  ground.updateMatrixWorld(true);
  let min = 1,
    margin = 1,
    tyres = 0,
    travel = 0,
    bodyParts = 0;
  const staticGeometry = fixed.children.find(
    (item) => item instanceof Mesh && !item.material.transparent,
  ) as Mesh;
  const positions = staticGeometry.geometry.getAttribute("position");
  for (let i = 0; i < positions.count; i++) min = Math.min(min, positions.getY(i));
  assert(Math.abs(min + 0.12) < 0.00001, "wheel or road fixture below pavement");
  function check(x: number, z: number) {
    frame.vanX = x;
    frame.vanZ = z;
    frame.wagonX = x * 0.8;
    frame.wagonZ = z * 0.8;
    fleet.update(frame);
    ground.updateMatrixWorld(true);
    return fleet.cars.flatMap(({ suspended, site }) => {
      travel = Math.max(travel, suspended.quaternion.angleTo(ground.quaternion));
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          wheel.set(a * 1.43, 0.334, b * (site.service ? 0.821 : 0.786));
          // The wheel is fixed to the road. Inverse-transform to the local
          // chassis coordinates and use the actual bevelled wheel cut.
          point
            .copy(wheel)
            .sub(suspended.position)
            .applyQuaternion(suspended.quaternion.clone().invert());
          point.y += 0.5;
          margin = Math.min(
            margin,
            0.448 - 0.017 - 0.334 - Math.hypot(point.x - wheel.x, point.y - wheel.y),
          );
        }
      return suspended.matrixWorld.toArray();
    });
  }
  const zero = check(0, 0);
  for (const { suspended, site } of fleet.cars) {
    assert(suspended.children.length === 1, "batch the painted shell");
    bodyParts += suspended.children.length;
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        wheel.set(a * 1.43, 0, b * (site.service ? 0.821 : 0.786));
        suspended.parent!.localToWorld(wheel);
        let nearest = Infinity;
        for (let j = 0; j < positions.count; j++)
          nearest = Math.min(nearest, point.fromBufferAttribute(positions, j).distanceTo(wheel));
        assert(nearest < 0.063, "missing tyre at ground intersection");
        tyres++;
      }
  }
  const pose = check(0.006, -0.008);
  for (let i = 0; i < 720; i++)
    check(0.17 * Math.cos((i * Math.PI) / 360), 0.17 * Math.sin((i * Math.PI) / 360));
  assert.deepEqual(check(0.006, -0.008), pose);
  assert.deepEqual(check(0, 0), zero);
  assert(travel > 0.02 && travel < 0.04 && margin > 0.02 && tyres === 16);
  t.diagnostic(JSON.stringify({ tyres, min, margin, travel, bodyParts }));
});
