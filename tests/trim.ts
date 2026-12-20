import * as T from "three";
import { Batch, buildFixture, buildMovingSpecimen } from "../lib/machined-model";
import { payloadViews } from "../lib/payload-camera";
import { test } from "node:test";
import assert from "node:assert/strict";
// Millimetres. A conservative proximity test for detached decorations
// before the stock, finish and fastener batches become a single draw.
const tol = 0.075,
  limit = tol * tol;
type Face = { box: T.Box3; t: T.Triangle; pts: T.Vector3[] };
type Item = { id: number; box: T.Box3; triangles: Face[]; origin: number };
const v = () => new T.Vector3();
const closest = v(),
  ray = new T.Ray();
const dim = (q: T.Vector3) =>
  q
    .toArray()
    .map((n) => +n.toFixed(2))
    .join(",");
function inside(a: Item, b: Item) {
  const point = a.triangles[0].pts[0];
  if (!b.box.containsPoint(point)) return false;
  let count = 0;
  ray.origin.copy(point);
  ray.direction.set(0.891, 0.23, 0.388).normalize();
  for (const t of b.triangles)
    if (ray.intersectTriangle(t.t.a, t.t.b, t.t.c, false, closest)) count++;
  return count % 2 === 1;
}
function contact(a: Face, b: Face) {
  for (let i = 0; i < 3; i++) {
    const p = a.pts[i],
      q = a.pts[(i + 1) % 3];
    if (
      !b.box.containsPoint(p) &&
      !b.box.containsPoint(q) &&
      ((p.x < b.box.min.x && q.x < b.box.min.x) ||
        (p.x > b.box.max.x && q.x > b.box.max.x) ||
        (p.y < b.box.min.y && q.y < b.box.min.y) ||
        (p.y > b.box.max.y && q.y > b.box.max.y) ||
        (p.z < b.box.min.z && q.z < b.box.min.z) ||
        (p.z > b.box.max.z && q.z > b.box.max.z))
    )
      continue;
    if (b.t.closestPointToPoint(p, closest).distanceToSquared(p) <= limit) return true;
    ray.origin.copy(p);
    ray.direction.subVectors(q, p);
    const length = ray.direction.lengthSq();
    if (length < 1e-13) continue;
    ray.direction.normalize();
    if (
      ray.intersectTriangle(b.t.a, b.t.b, b.t.c, false, closest) &&
      closest.distanceToSquared(p) <= length + 1e-10
    )
      return true;
  }
  return false;
}
function overlap(a: Item, b: Item) {
  if (!a.box.intersectsBox(b.box)) return false;
  for (const k of a.triangles)
    if (k.box.intersectsBox(b.box)) {
      for (const j of b.triangles) {
        if (!k.box.intersectsBox(j.box)) continue;
        if (contact(k, j) || contact(j, k)) return true;
      }
    }
  return inside(a, b) || inside(b, a);
}
function extract(geo: T.BufferGeometry, id: number): Item {
  const g = geo.index ? geo.toNonIndexed() : geo,
    ps = g.getAttribute("position"),
    faces: Face[] = [];
  const box = new T.Box3();
  for (let j = 0; j < ps.count; j += 3) {
    const pts = [j, j + 1, j + 2].map((k) => v().fromBufferAttribute(ps, k).multiplyScalar(1000));
    const t = new T.Triangle(...pts);
    if (t.getArea() < 1e-9) continue;
    const h = new T.Box3().setFromPoints(pts);
    box.union(h);
    faces.push({ pts, t, box: h.expandByScalar(tol) });
  }
  assert(faces.length > 0);
  return { id, origin: id, box: box.expandByScalar(tol), triangles: faces };
}
test("Trim, hardware and wiring meet the fixture before material batching", (t) => {
  let count = 0;
  for (const id of Object.keys(payloadViews)) {
    const parts = new Batch();
    buildFixture(id, parts);
    buildMovingSpecimen(id, parts);
    const geometry = [...parts.bins.values()].flat();
    const props = geometry.map(extract);
    count += props.length;
    function root(k: number): number {
      const old = props[k].origin;
      return old === k ? k : (props[k].origin = root(old));
    }
    for (const b of props) {
      let r = root(b.id);
      for (const a of props) {
        if (a.id >= b.id) break;
        const s = root(a.id);
        if (r === s) continue;
        if (overlap(b, a)) {
          props[r].origin = s;
          r = s;
        }
      }
    }
    const main = root(props.find((m) => m.box.min.z <= 22.01)!.id);
    const loose = props.filter((m) => root(m.id) !== main);
    geometry.forEach((g) => g.dispose());
    assert.deepEqual(
      loose.map((m) => dim(m.box.getCenter(v()))),
      [],
      id + " isolated meshes in mm",
    );
  }
  t.diagnostic(count + " mesh parts checked across 13 payloads");
});
