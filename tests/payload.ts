import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { Simulation } from "../lib/simulation";
import { FIXTURE_MASS, type FixtureId } from "../lib/application-fixtures";
import { makeFixture, fixtureCollisionParts } from "../lib/machined-model";

const ids = Object.keys(FIXTURE_MASS).filter((i) => i !== "manual") as Exclude<
  FixtureId,
  "manual"
>[];

test("Every payload is seated on the deck, has a load path to its flange and matches its assigned mass", async (t) => {
  const sim = await Simulation.create();
  t.after(() => sim.dispose());
  const failures: string[] = [];
  for (const id of ids) {
    sim.setApplicationFixture(id);
    const parts = fixtureCollisionParts(id),
      cs = sim.fixtureColliders;
    const check = (valid: boolean, issue: string) => {
      if (!valid) failures.push(id + ": " + issue);
    };
    const mesh = makeFixture(id);
    const bounds = new T.Box3().setFromObject(mesh, true);
    const physical = new T.Box3();
    let faces = 0,
      draws = 0;
    mesh.traverse((node) => {
      if (node instanceof T.Mesh) {
        const g = node.geometry as T.BufferGeometry;
        faces += (g.getIndex()?.count ?? g.getAttribute("position").count) / 3;
        draws++;
        g.dispose();
        node.material.dispose();
      }
    });
    const supported = new Set<number>();
    for (const [i, part] of parts.entries()) {
      const h = new T.Box3().setFromArray(part);
      if (Math.abs(h.min.z - 0.022) < 0.00008) supported.add(i);
      physical.union(h);
    }
    check(Math.abs(bounds.min.z - 0.022) < 0.00008, "visible base " + bounds.min.z);
    check(Math.abs(physical.min.z - 0.022) < 0.00008, "base of contact hull " + physical.min.z);
    check(cs.length === parts.length, "invalid hull " + cs.length + " of " + parts.length);
    // GJK can return a nonzero separation at a degenerate join between
    // adjacent torus/dish sectors. Verify that the actual cooked Rapier
    // hulls have a shared face by checking for three non-collinear vertices.
    const verts = cs.map((c, j) => {
      const points = new Map<string, T.Vector3>();
      if (parts[j].primitive) return points;
      const cloud = c.vertices();
      for (let i = 0; i < cloud.length; i += 3) {
        const v = new T.Vector3()
          .fromArray(cloud, i)
          .applyQuaternion(c.rotation())
          .add(c.translation());
        points.set(
          v
            .toArray()
            .map((n) => Math.round(n * 1e7))
            .join(","),
          v,
        );
      }
      return points;
    });
    function sharedFace(i: number, j: number) {
      const a = verts[i],
        b = verts[j];
      if (cs[i].parent()?.handle !== cs[j].parent()?.handle) return false;
      let v0: T.Vector3 | undefined, v1: T.Vector3 | undefined;
      for (const [id, v] of a)
        if (b.has(id)) {
          if (!v0) v0 = v;
          else if (!v1) v1 = v.clone().sub(v0);
          else if (v.clone().sub(v0).cross(v1).lengthSq() > 1e-18) return true;
        }
      return false;
    }
    // Includes coincident joint and sleeve faces. Blocks with a visual gap
    // must not pass just because they belong to the same Rapier rigid body.
    for (let count = -1; count !== supported.size;) {
      count = supported.size;
      for (const [i, c] of cs.entries()) {
        if (supported.has(i)) continue;
        for (const j of supported) {
          const touch = c.contactCollider(cs[j], 0.0002);
          // Support-map iteration on small opposed parts can terminate
          // early in one direction, e.g. a tilted throttle and its lever.
          const separation = touch?.distance ?? Infinity;
          if (
            separation <= 0.0002 ||
            sharedFace(i, j) ||
            (cs[j].contactCollider(c, 0.0002)?.distance ?? Infinity) <= 0.0002
          ) {
            supported.add(i);
            break;
          }
        }
      }
    }
    check(
      supported.size === cs.length,
      "unattached " +
        cs
          .map((_, i) => i)
          .filter((i) => !supported.has(i))
          .join(","),
    );
    const mass = cs.reduce((m, h) => m + h.mass(), 0);
    check(Math.abs(mass - FIXTURE_MASS[id]) < 1e-5, "total mass " + mass);
    check(draws === (sim.specimen ? 2 : 1), "draw calls " + draws);
    check(faces > 0 && faces < 64000, "triangles " + faces);
    const deviation =
      Math.max(
        ...bounds.min
          .sub(physical.min)
          .toArray()
          .concat(bounds.max.sub(physical.max).toArray())
          .map(Math.abs),
      ) * 1000;
    check(deviation < 3.3, "delta between detail and contact extents " + deviation);
    t.diagnostic(
      [
        id,
        cs.length + " hulls",
        draws + " draws",
        faces + " tris",
        mass.toFixed(2) + " kg",
        "extent Δ " + deviation.toFixed(3) + " mm",
      ].join(" · "),
    );
  }
  assert.deepEqual(failures, []);
});

test("A dropped steel ball hits each mounted solid at its modelled elevation", async (t) => {
  const sim = await Simulation.create();
  t.after(() => sim.dispose());
  const a = 0.18;
  const probes: Record<(typeof ids)[number], [number, number, number]> = {
    flight: [0, 66, 217],
    driving: [0, 66, 217],
    rail: [0, 58, 192 + 33 / Math.cos(0.08) - 20 * Math.cos(0.08)],
    cinema: [0, 69, 211],
    marine: [0, 0, 147],
    camera: [-17, -65, 98],
    optics: [0, 0, 119],
    // The latch has 1.8 mm fillets. Offset to the centre of the outer
    // arc and add the radius along world +Z, not along the tilted faces.
    docking: [
      88 + 7.2 * Math.cos(a) - 17.2 * Math.sin(a),
      0,
      118 + 7.2 * Math.sin(a) + 17.2 * Math.cos(a) + 1.8,
    ],
    balance: [52, 0, 37.5],
    machining: [46, 0, 84.09],
    photonics: [53, 17, 93],
    seismic: [0, 0, 215],
    vibration: [-7, 0, 153.5],
  };
  sim.dynamic = false;
  const deviations: number[] = [];
  for (const id of ids) {
    sim.setApplicationFixture(id);
    sim.initialize();
    const [x, y, z] = probes[id],
      reference = sim.plate.translation().z;
    sim.spawn("steel", 0.001 * x, 0.001 * y, 0.001 * (z + 20 - 22 + 18));
    for (let k = 0; k < 38 && !sim.impacts.length; k++) sim.tick();
    const hit = sim.impacts[0];
    assert(
      hit && hit.force > 0 && sim.fixtureColliders.some((c) => c.handle === hit.other),
      id + " first hit",
    );
    const measured = 1000 * (hit.z - reference);
    const error = Math.abs(measured - z);
    t.diagnostic(
      id + " · reference " + z.toFixed(2) + " mm · impact " + measured.toFixed(3) + " mm",
    );
    deviations.push(error);
    assert(sim.objects[0].body.linvel().z > 0, id + " rebound");
  }
  assert(Math.max(...deviations) < 0.48, Math.max(...deviations) + " mm peak hit error");
});
