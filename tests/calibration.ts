import { test } from "node:test";
import assert from "node:assert/strict";
import { calibration, geometryIssue } from "../lib/calibration";
import { DEFAULT_GEOMETRY as spec, HOME, jacobian } from "../lib/kinematics";

test("datum load diagram solves the six static wrench components including eccentric loads", () => {
  for (const payload of [0, 45, 125, 300])
    for (const gravity of [0, 1.6, 9.81, 20])
      for (const x of [-0.15, 0, 0.12]) {
        const g = { ...spec, payload };
        const { forces: f, issue, points, reserve } = calibration(g, gravity, x);
        assert.equal(issue, "");
        assert.ok(f);
        const J = jacobian(HOME, g, [0, 0, 0, 0, 0, 0]);
        const expected = [0, 0, (g.mass + g.payload) * gravity, 0, -payload * gravity * x, 0];
        for (const [k, value] of expected.entries()) {
          assert(Math.abs(J.reduce((sum, row, i) => sum + row[k] * f[i], 0) - value) < 1e-8);
          const u = points.top[k].clone().sub(points.base[k]).normalize();
          if (!x || !payload) assert(Math.abs(f[k] * u.z - expected[2] / 6) < 1e-8);
        }
        assert(Math.abs(reserve + Math.max(...f.map(Math.abs)) - spec.maxForce) < 1e-8);
      }
});

test("dimension guards reject an impossible stroke, collapsed assembly and non-finite fields", () => {
  for (const field of Object.keys(spec)) {
    assert.ok(geometryIssue({ ...spec, [field]: NaN }));
    assert.ok(geometryIssue({ ...spec, [field]: Infinity }));
  }
  assert.ok(geometryIssue({ ...spec, minLength: 0.36 }));
  assert.ok(geometryIssue({ ...spec, maxLength: 0.45 }));
  assert.ok(geometryIssue({ ...spec, baseRadius: 0.55, topRadius: 0.2, jointLimit: 0.5 }));
  assert.ok(geometryIssue({ ...spec, maxLength: 0.5, minLength: 0.5 }));
  assert.equal(geometryIssue({ ...spec, baseRadius: 0.4, minLength: 0.41 }), "");
});
