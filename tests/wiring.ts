import assert from "node:assert/strict";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { actuatorMount, actuatorOrientation, motorOutlet } from "../lib/actuator-mount";
import { geometryIssue } from "../lib/calibration";
import { CableRod, harnessLength } from "../lib/cable-rod";
import {
  DEFAULT_GEOMETRY,
  HOME,
  actuatorDimensions,
  anchors,
  endpoints,
  limits,
  quaternion,
  type Pose,
} from "../lib/kinematics";
import { makeLeg, positionActuator } from "../lib/machined-model";
import { jacketRadius, ServiceCable } from "../lib/service-cable";

const up = new Vector3(0, 0, 1),
  identity = new Quaternion();
const n = CableRod.count;
test("Service leads keep their cut length, tangent and clearance across calibrated frames", (t) => {
  let seed = 17;
  const rnd = () => 2 * ((seed = (seed * 16807) % 2147483647) / 2147483647) - 1;
  const r = jacketRadius;
  const a = new Vector3(),
    b = new Vector3(),
    q = new Vector3(),
    leg = new Vector3(),
    out = new Vector3();
  let bend = 1,
    self = 1,
    box = 1,
    inlet = 1,
    boot = 1,
    sleeve = 1,
    base = 1,
    end = 0,
    stretch = 0,
    neighbours = 1;
  let fittings = 0,
    frames = 0,
    assemblies = 0;
  let worst = "";
  for (const baseRadius of [0.3, 0.35, 0.42, 0.49, 0.55])
    for (const topRadius of [0.2, 0.29, 0.38])
      for (const maxLength of [0.56, 0.68, 0.85]) {
        const g = {
          ...DEFAULT_GEOMETRY,
          baseRadius,
          topRadius,
          maxLength,
          minLength: maxLength * 0.53 + 0.0101,
        };
        if (geometryIssue(g)) continue;
        assemblies++;
        const cuts = harnessLength(g);
        const rods = anchors(g).base.map((anchor, i) => {
          const mount = actuatorMount(anchor);
          const radial = mount.cableSocket.clone().setZ(0).normalize();
          return { mount, radial, rod: new CableRod(cuts, i % 2 ? 1 : -1) };
        });
        const barrel = actuatorDimensions(maxLength).barrel;
        const check = (p: Pose) => {
          frames++;
          const ends = endpoints(p, g);
          for (let i = 0; i < 6; i++) {
            const { mount, radial, rod } = rods[i];
            leg.subVectors(ends.top[i], ends.base[i]).normalize();
            const motor = {
              position: ends.base[i],
              quaternion: actuatorOrientation(mount.neutral, identity, leg),
            };
            out.copy(up).applyQuaternion(motor.quaternion);
            const entry = motorOutlet(motor, barrel);
            const exit = mount.cableSocket;
            const path = rod.fit(entry, exit, out, up);
            const unit = cuts / n;
            fittings++;
            end = Math.max(end, path[0].distanceTo(entry), path[n].distanceTo(exit));
            if (end > 1e-8) assert.fail("open end " + end + " " + JSON.stringify({ i, g, p }));
            assert(a.subVectors(path[1], path[0]).normalize().dot(out) > 1 - 1e-10);
            assert(
              b
                .subVectors(path[n - 1], path[n])
                .normalize()
                .dot(up) >
                1 - 1e-10,
            );
            for (let j = 0; j <= n; j++) {
              const x = path[j];
              if (j) {
                a.subVectors(x, path[j - 1]);
                stretch = Math.max(stretch, Math.abs(a.length() - unit));
                if (j > 1)
                  bend = Math.min(
                    bend,
                    (unit * unit) /
                      b
                        .subVectors(path[j - 1], path[j - 2])
                        .sub(a)
                        .length(),
                  );
              }
              // Distances to the local envelope of the receiver, ferrule, barrel
              // and relief. Exclude the ends extending into their own glands.
              base = Math.min(base, x.z - 0.036 - r);
              q.subVectors(x, exit);
              const xx = Math.max(0, Math.abs(q.dot(radial)) - 0.042);
              const yy = Math.max(0, Math.abs(q.x * radial.y - q.y * radial.x) - 0.02);
              const zz = Math.max(0, q.z + 0.017);
              box = Math.min(box, Math.sqrt(xx * xx + yy * yy + zz * zz) - r);
              if (j < n - 3)
                inlet = Math.min(
                  inlet,
                  Math.hypot(Math.max(0, Math.hypot(q.x, q.y) - 0.012), Math.max(0, q.z)) - r,
                );
              q.subVectors(x, entry);
              const z = q.dot(out);
              if (j > 3)
                boot = Math.min(
                  boot,
                  Math.hypot(
                    Math.max(0, q.addScaledVector(out, -z).length() - 0.008),
                    Math.max(0, z),
                  ) - r,
                );
              q.subVectors(x, ends.base[i]);
              sleeve = Math.min(sleeve, q.addScaledVector(leg, -q.dot(leg)).length() - 0.034 - r);
              for (let k = 0; k <= j - 5; k++) {
                const gap = x.distanceToSquared(path[k]);
                if (gap < (self + 2 * r) ** 2) {
                  self = Math.sqrt(gap) - 2 * r;
                  worst = [baseRadius, topRadius, maxLength, i, j, k].join("/");
                }
              }
            }
            for (let j = 0; j < i; j++) {
              const other = rods[j].rod.points;
              if (path[0].distanceTo(other[0]) > 2 * cuts + 0.04) continue;
              for (const x of path)
                for (const y of other) neighbours = Math.min(neighbours, x.distanceToSquared(y));
            }
          }
        };
        check(HOME);
        for (let s = 0; s < 780; s++) {
          const p: Pose = [
            0.12 * rnd(),
            0.12 * rnd(),
            0.48 + 0.14 * rnd(),
            0.21 * rnd(),
            0.21 * rnd(),
            0.3 * rnd(),
          ];
          if (limits(p, g).valid) check(p);
        }
      }
  const adjacent = Math.sqrt(neighbours) - 2 * r;
  t.diagnostic(
    JSON.stringify({
      assemblies,
      frames,
      fittings,
      bend,
      self,
      box,
      inlet,
      boot,
      sleeve,
      base,
      adjacent,
      end,
      stretch,
      worst,
    }),
  );
  assert(fittings >= 41000 && stretch < 1e-10 && end < 1e-8);
  assert(
    bend > 0.01 &&
      self > 0.002 &&
      box > 0.004 &&
      inlet > 0.004 &&
      boot > 0.004 &&
      sleeve > 0.006 &&
      base > 0.02 &&
      adjacent > 0.01,
  );
});

test("Swept jacket stays attached to the rendered barrel and is invariant to a rigid change of frame", (t) => {
  const g = DEFAULT_GEOMETRY,
    i = 4;
  const model = makeLeg(i, g),
    seat = actuatorMount(anchors(g).base[i]);
  const lead = new ServiceCable(harnessLength(g), i),
    path = lead.rod.points;
  const { barrel, rod } = actuatorDimensions(g.maxLength);
  const frame: Pose = [0.01, -0.018, 0.035, -0.12, 0.13, 0.22];
  const rotation = quaternion(frame),
    offset = new Vector3(frame[0], frame[1], frame[2]);
  const normal = new Vector3(),
    pt = new Vector3(),
    aa = new Vector3(),
    bb = new Vector3();
  const geometry = lead.geometry;
  const pos = geometry.getAttribute("position"),
    uv = geometry.getAttribute("uv"),
    norm = geometry.getAttribute("normal");
  const stride = pos.count / (n + 1);
  let radius = 0,
    flip = 1,
    rigid = 0,
    slip = 0,
    change = 0;
  const measure = (pose: Pose) => {
    const e = endpoints(pose, g);
    positionActuator(model, e.base[i], e.top[i], seat.neutral, identity, rod);
    const start = motorOutlet(model, barrel);
    const visual = model.sleeve.localToWorld(new Vector3(0, -0.0635, 0.092));
    const out = up.clone().applyQuaternion(model.quaternion);
    assert(visual.distanceTo(start) < 1e-10);
    lead.updateAnchors(start, seat.cableSocket, out, up);
    for (let j = 0; j <= n; j++)
      for (let k = 0; k < stride; k++) {
        const a = j * stride + k;
        normal.fromBufferAttribute(norm, a);
        pt.fromBufferAttribute(pos, a).sub(path[j]);
        radius = Math.max(radius, Math.abs(pt.length() - jacketRadius));
        assert(normal.dot(pt) > jacketRadius - 0.00001);
        slip = Math.max(slip, Math.abs(uv.getX(a) - j / n));
        if (j > 0) flip = Math.min(flip, aa.fromBufferAttribute(norm, a - stride).dot(normal));
      }
    const v = Float32Array.from(pos.array);
    lead.updateAnchors(
      visual.applyQuaternion(rotation).add(offset),
      seat.cableSocket.clone().applyQuaternion(rotation).add(offset),
      out.applyQuaternion(rotation),
      up.clone().applyQuaternion(rotation),
    );
    for (let j = 0; j < pos.count; j++) {
      rigid = Math.max(
        rigid,
        aa
          .fromArray(v, 3 * j)
          .applyQuaternion(rotation)
          .add(offset)
          .distanceTo(bb.fromBufferAttribute(pos, j)),
      );
    }
    return v;
  };
  const home = measure(HOME);
  let previous: Float32Array | undefined;
  for (let k = 0; k <= 360; k++) {
    const a = (2 * Math.PI * k) / 360;
    const x = measure([
      0.057 * Math.sin(a),
      0.06 * Math.cos(a),
      0.48 + 0.065 * Math.sin(3 * a),
      0.08 * Math.sin(2 * a),
      0.09 * Math.cos(a),
      0.17 * Math.sin(a),
    ]);
    if (previous)
      for (let j = 0; j < x.length; j += 3) {
        const gap = aa.fromArray(x, j).distanceToSquared(bb.fromArray(previous, j));
        change = Math.max(change, gap);
      }
    previous = x;
  }
  assert.deepEqual(measure(HOME), home);
  t.diagnostic(JSON.stringify({ radius, flip, rigid, slip, maxStep: Math.sqrt(change) }));
  assert(radius < 1e-7 && flip > 0.8 && rigid < 1e-7 && slip < 1e-7 && Math.sqrt(change) < 0.002);
  geometry.dispose();
  lead.material.dispose();
});
