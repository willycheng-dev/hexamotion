import assert from "node:assert/strict";
import { test } from "node:test";
import { plate, baseCastingMesh } from "../lib/base-casting";

test("cast shoulders keep shared normals, a round through bore and flat seats", () => {
  for (const [radius, bevel] of [
    [0.492, 0.0035],
    [0.33, 0.0021],
    [0.49, 0.001],
  ]) {
    const casting = plate(radius, -0.031, 0.061, 0, bevel, true);
    const p = casting.getAttribute("position"),
      n = casting.getAttribute("normal");
    let bore = 0,
      total = 0,
      arc = 0,
      worst = 1;
    const matched = new Map<string, number[]>();
    const stations = new Set<string>();
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const a = n.getX(i),
        b = n.getY(i),
        c = n.getZ(i);
      assert(Math.abs(Math.hypot(a, b, c) - 1) < 1e-5);
      if (Math.abs(z + 0.031) < 1e-7 || Math.abs(z - 0.03) < 1e-7) {
        assert((z < 0 ? -1 : 1) * c > 0.999);
      }
      const tag = [x, y, z].join(",");
      const old = matched.get(tag);
      if (old) {
        worst = Math.min(worst, a * old[0] + b * old[1] + c * old[2]);
        total++;
      }
      matched.set(tag, [a, b, c]);
      const r = Math.hypot(x, y);
      if (Math.abs(r - (radius * 0.235 - bevel)) < 0.000002 && Math.abs(c) < 0.01) {
        assert((a * x + b * y) / r < -0.99999);
        stations.add([x, y].join(","));
        bore++;
      }
      if (Math.abs(Math.abs(c) - Math.SQRT1_2) < 0.0001) arc++;
    }
    assert(stations.size === 96 && total > 3000 && bore > 96 && arc > 600);
    assert(worst > 0.99999, "split shading normal " + worst);
    casting.dispose();
  }
});

test("round bore remains open in the collision mesh", () => {
  const { vertices } = baseCastingMesh(0.42);
  const r = 0.492 * 0.235 - 0.002;
  let lo = 1,
    segments = 0;
  for (let i = 0; i < vertices.length; i += 3) {
    const d = Math.hypot(vertices[i], vertices[i + 1]);
    lo = Math.min(lo, d);
    if (Math.abs(d - r) < 0.000002) segments++;
  }
  assert(segments > 96 && Math.abs(lo - r) < 0.000002);
  assert(r * (1 - Math.cos(Math.PI / 96)) < 0.000065);
});
