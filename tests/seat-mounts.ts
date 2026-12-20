import assert from "node:assert/strict";
import { test } from "node:test";
import { Line3, Object3D, Quaternion, Ray, Vector3 } from "three";
import { ApplicationSession } from "../lib/applications";
import { solve } from "../lib/kinematics";
import { Simulation } from "../lib/simulation";
import { ServiceCable, seatLeadLength } from "../lib/service-cable";
import { SeatLeg, poseSeats, seatLegs, seatStock } from "../lib/worlds/seat-kinematics";

const vertical = new Vector3(0, 1, 0);
const origin = new Vector3();
const legs = () => seatLegs.map((m) => new SeatLeg(m));
function mapWrench(bearings: SeatLeg[], centre: Vector3) {
  return bearings.map((b) => {
    const arm = b.bearing.clone().sub(centre);
    const torque = arm.cross(b.direction);
    return [...b.direction.toArray(), ...torque.toArray()];
  });
}

test("D6 seat plate has six independent support directions and shares its central vertical weight", (t) => {
  const supports = legs().map((leg) => leg.solve(origin, new Quaternion()));
  const rows = mapWrench(supports, origin);
  const axial = solve(
    rows[0].map((_, i) => rows.map((row) => row[i])),
    [0, 1, 0, 0, 0, 0],
  );
  assert(axial, "Singular neutral support");
  const shares = axial.map((v, i) => v * rows[i][1]);
  assert(shares.every((n) => n > 0.15 && n < 0.18));
  assert(Math.abs(shares.reduce((a, b) => a + b) - 1) < 1e-10);
  t.diagnostic(
    "Neutral vertical reaction shares = " +
      shares.map((f) => (100 * f).toFixed(2) + "%").join(", "),
  );
});

test("Cinema banks retain pin engagement, cable clearance and rank through a full ride", async (t) => {
  const sim = await Simulation.create();
  t.after(() => sim.dispose());
  const app = new ApplicationSession(sim);
  assert(app.select("cinema"));
  const pod = new Object3D(),
    supports = legs();
  const wires = [0, 1].map((i) => new ServiceCable(seatLeadLength, i, "cinema"));
  t.after(() => {
    for (const wire of wires) {
      wire.geometry.dispose();
      wire.material.dispose();
    }
  });
  let lo = Infinity,
    hi = 0,
    margin = Infinity,
    clear = Infinity,
    slots = Infinity,
    rank = 0,
    twist = 0,
    lead = Infinity;
  const q = new Quaternion(),
    normal = new Vector3(),
    point = new Vector3(),
    a = new Ray(),
    b = new Line3();
  for (let i = 0; i < 7200; i++) {
    app.setInput(i < 2400 ? 1 : Math.cos(i / 193), i < 3800 ? 1 : Math.sign(Math.sin(i / 139)));
    app.tick();
    sim.tick();
    poseSeats(pod, origin, app.world);
    normal.copy(vertical).applyQuaternion(pod.quaternion);
    for (const link of supports) {
      const { direction, orientation, points, length, sleeve } = link.solve(
        pod.position,
        pod.quaternion,
      );
      lo = Math.min(lo, length);
      hi = Math.max(hi, length);
      const swing = q.copy(orientation).multiply(points.mount.clone().invert());
      twist = Math.max(
        twist,
        Math.abs(swing.x * points.rest.x + swing.y * points.rest.y + swing.z * points.rest.z),
      );
      assert(
        point.copy(vertical).applyQuaternion(orientation).distanceToSquared(direction) < 1e-16,
      );
      assert(direction.y > 0.35 && normal.dot(direction) > 0.35, "joint outside swivel cone");
      const bottom = sleeve - seatStock.middleLength,
        tail = length - seatStock.shaftLength;
      margin = Math.min(
        margin,
        bottom - 0.071, // floating tube clears its lower bearing
        seatStock.baseEnd - bottom, // inside the fixed barrel
        sleeve - 0.022 - seatStock.baseEnd, // moving wiper clears the outer seal
        tail - bottom - 0.008, // rod doesn't hit the middle end cap
        sleeve - tail, // rod still engaged
        length - 0.067 - (sleeve + 0.005),
      ); // shoulder and outer lip
      if (i % 24 === 0) {
        const wire = wires[points.side === 1 ? 1 : 0];
        wire.updateAnchors(link.connector, points.feed, link.outlet, vertical);
        const path = wire.rod.points;
        assert(path.at(-1)!.distanceTo(points.feed) < 1e-7);
        let routed = 0;
        for (let n = 1; n < path.length; n++) routed += path[n].distanceTo(path[n - 1]);
        assert(Math.abs(routed - seatLeadLength) < 1e-7);
        const pos = wire.geometry.getAttribute("position");
        for (let k = 0; k < pos.count; k++) {
          point.fromBufferAttribute(pos, k);
          const floor = point.y + 0.583,
            ceiling = point.sub(pod.position).dot(normal) + 0.065;
          lead = Math.min(lead, floor, -ceiling);
        }
      }
    }
    for (let j = 0; j < supports.length; j++) {
      const first = supports[j];
      a.set(first.points.base, first.direction);
      for (let k = j + 1; k < supports.length; k++) {
        const second = supports[k];
        b.set(second.points.base, second.bearing);
        let distance = a.distanceSqToSegment(b.start, b.end, point);
        if (point.distanceToSquared(a.origin) > first.length ** 2) {
          distance = b
            .closestPointToPoint(first.bearing, true, point)
            .distanceToSquared(first.bearing);
        }
        clear = Math.min(clear, Math.sqrt(distance) - 0.116);
      }
    }
    if (i % 12 === 0) {
      const rows = mapWrench(supports, pod.position);
      for (let j = 0; j < 6; j++) {
        const solution = solve(
          rows,
          rows.map((_, index) => (index === j ? 1 : 0)),
        );
        assert(solution, "singular actuators");
        for (let k = 0; k < 6; k++) {
          const projection = rows[k].reduce((acc, c, n) => acc + c * solution[n], 0);
          assert(Math.abs(projection - (k === j ? 1 : 0)) < 1e-10);
        }
      }
      rank++;
      for (const x of [-1.925, 1.925])
        for (const z of [-0.73, 0.73]) {
          point.set(x, -0.065, z).applyQuaternion(pod.quaternion).add(pod.position);
          slots = Math.min(slots, point.y + 0.583);
        }
    }
  }
  const report = { lo, hi, margin, shaftSeparation: clear, deckToBase: slots, lead, twist, rank };
  t.diagnostic(JSON.stringify(report));
  assert(lo > 0.42 && hi < 0.728);
  assert(margin > 0.004 && clear > 0.035 && slots > 0.135 && lead > 0.01);
  assert(twist < 1e-9);
  assert.equal(rank, 600);
});
