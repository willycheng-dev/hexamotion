import assert from "node:assert/strict";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { hullBelt, sections, waterlineProfile } from "../lib/worlds/hull-profile";
import { seaIOR } from "../lib/worlds/marine-optics";

// Independent triangle intersections, separate from the half-breadth texture.
const material = new MeshBasicMaterial({ side: DoubleSide });
const panels = sections.slice(1).map((_, i) => new Mesh(hullBelt(i + 1, 1), material));
const map = waterlineProfile();
const { width, height } = map.image;
const data = map.image.data!;
assert.equal(data.length, width * height * 4);
function beam(x: number, y: number) {
  const i = (x + 24) * 16 - 0.5,
    j = (y + 4) * 40;
  const left = Math.floor(i),
    top = Math.floor(j);
  let breadth = 0;
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 2; c++) {
      const u = left + c,
        v = top + r;
      if (u < 0 || v < 0 || u >= width || v >= height) continue;
      const p = 4 * (v * width + u);
      breadth +=
        (((data[p] * 256 + data[p + 1]) * 6.4) / 65535) *
        (1 - Math.abs(i - u)) *
        (1 - Math.abs(j - v));
    }
  return breadth;
}
const caster = new Raycaster();
let total = 0,
  contacts = 0,
  falseHits = 0,
  red = 0,
  skin = 0;
const errors: number[] = [];
for (const x of [-19.4, -16.25, -11.6, -6, -3, 0.15, 5.98, 8, 11.11, 13, 14.9, 16, 18.75, 20]) {
  for (const y of [-1.1, -0.7, -0.3, 0.15, 0.4, 0.8, 1.25]) {
    const aim = new Vector3(x, y, 10);
    caster.set(aim, new Vector3(0, 0, -1));
    const hit = caster.intersectObjects(panels)[0];
    assert(hit);
    const breadth = beam(x, y);
    skin = Math.max(skin, Math.abs(breadth - hit.point.z));
    for (const angle of [39, 52, 63, 75, 83]) {
      const theta = (angle * Math.PI) / 180;
      const transmitted = Math.asin(Math.sin(theta) / seaIOR);
      const direction = new Vector3(0, -Math.cos(transmitted), -Math.sin(transmitted));
      for (const reach of [0.15, 0.375, 0.54]) {
        const start = new Vector3(x, y, breadth + reach);
        caster.set(start, direction);
        const plate = caster.intersectObjects(panels)[0];
        total++;
        const intersect = plate && plate.distance <= 5.56;
        if (intersect) {
          contacts++;
          if (plate.point.y < -0.5) red++;
        }
        const stride = Math.min(0.695, ((start.y + 3.36) / Math.max(0.2, -direction.y)) * 0.125);
        let prior = reach,
          travel = Infinity;
        for (let k = 1; k <= 8; k++) {
          const p = start.clone().addScaledVector(direction, stride * k);
          let gap = p.z - beam(p.x, p.y);
          let lo = stride * (k - 1),
            hi = stride * k;
          if (k > 1 && gap > prior && prior < 0.135) {
            let mid = lo,
              step = stride,
              best = prior;
            for (let j = 0; j < 8 && best > 0; j++) {
              step *= 0.5;
              const l = start.clone().addScaledVector(direction, mid - step);
              const r = start.clone().addScaledVector(direction, mid + step);
              const left = l.z - beam(l.x, l.y),
                right = r.z - beam(r.x, r.y);
              if (Math.min(left, right) < best) {
                mid += left < right ? -step : step;
                best = Math.min(left, right);
              }
            }
            if (best <= 0) {
              hi = mid;
              gap = best;
              lo -= stride;
              const before = start.clone().addScaledVector(direction, lo);
              prior = before.z - beam(before.x, before.y);
            }
          }
          if (gap <= 0) {
            let f0 = prior,
              f1 = gap;
            for (let j = 0; j < 6; j++) {
              travel = lo + (hi - lo) * Math.min(1, Math.max(0, f0 / Math.max(f0 - f1, 1e-5)));
              const q = start.clone().addScaledVector(direction, travel);
              const residual = q.z - beam(q.x, q.y);
              if (Math.abs(residual) < 0.0001) break;
              if (residual > 0) {
                lo = travel;
                f0 = residual;
              } else {
                hi = travel;
                f1 = residual;
              }
            }
            break;
          }
          prior = gap;
        }
        if (Number.isFinite(travel)) {
          if (intersect) errors.push(Math.abs(plate.distance - travel));
          else falseHits++;
        }
      }
    }
  }
}
errors.sort((a, b) => a - b);
const p95 = errors[Math.floor(errors.length * 0.95)];
console.log({
  total,
  contacts,
  falseHits,
  coatingHits: red,
  matched: errors.length,
  skinErrorMm: skin * 1e3,
  pathP95Mm: p95 * 1e3,
  worstMm: errors.at(-1)! * 1e3,
});
assert(skin < 0.001);
assert(red > 500);
assert(errors.length > 1300);
assert(p95 < 0.0005);
assert(errors.at(-1)! < 0.023);
assert.equal(errors.length, contacts);
assert.equal(falseHits, 0);
map.dispose();
for (const pane of panels) pane.geometry.dispose();
material.dispose();
