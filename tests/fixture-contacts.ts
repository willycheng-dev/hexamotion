import assert from "node:assert/strict";
import { test } from "node:test";
import { Simulation } from "../lib/simulation";
import { FIXTURE_MASS } from "../lib/application-fixtures";

test("Contact with fasteners and fins, including the eccentric edge of the moving tray", async (t) => {
  const sim = await Simulation.create();
  t.after(() => sim.dispose());
  // Isolate vertical contact by holding the plate at home. The sliding
  // specimen, ball, joints, CCD and solver still use their normal settings.
  sim.dynamic = false;
  for (const id of ["machining", "vibration"] as const) {
    sim.setApplicationFixture(id);
    const tray = id === "vibration";
    const centres = tray
      ? [-0.048, 0.048].flatMap((x) => [-0.031, 0.031].map((y) => [x, y]))
      : Array.from({ length: 8 }, (_, i) => [
          0.046 * Math.cos((i * Math.PI) / 4),
          0.046 * Math.sin((i * Math.PI) / 4),
        ]);
    const errors: number[] = [],
      surface: number[] = [];
    for (const [x, y] of centres)
      for (const offset of tray ? [0, 0.008] : [0, 0.00275]) {
        sim.initialize();
        const mass = sim.fixtureColliders.reduce((sum, c) => sum + c.mass(), 0);
        assert(Math.abs(mass - FIXTURE_MASS[id]) < 0.00001);
        if (sim.specimen) {
          assert(sim.specimen.body.isCcdEnabled());
          const com = sim.specimen.body.localCom();
          assert(Math.hypot(com.x, com.y) < 1e-6);
          assert(Math.abs(sim.specimen.body.mass() - 1.4) < 1e-5);
        }
        const z0 = sim.plate.translation().z;
        const head = tray ? 0.1432 : 0.08409;
        const ux = tray ? Math.sign(x) : x / 0.046,
          uy = tray ? 0 : y / 0.046;
        // At the centre of a shaker fastener, the 40 mm sphere hits a
        // higher fin first. Move outwards to reach the bevel of the cap.
        const fin = tray && !offset;
        const distance = fin ? Math.hypot(0.01, 0.003) : Math.max(0, offset - 0.00368);
        const height = (fin ? 0.1535 : head) + Math.sqrt(0.02 ** 2 - distance ** 2);
        sim.spawn("steel", x + ux * offset, y + uy * offset, height - 0.022 + 0.012);
        const ball = sim.objects[0].body;
        assert(ball.isCcdEnabled());
        let lowest = Infinity;
        for (let step = 0; step < 35; step++) {
          sim.tick();
          lowest = Math.min(lowest, ball.translation().z - z0);
          if (sim.impacts.length) break;
        }
        const hit = sim.impacts[0];
        assert(hit && hit.force > 0 && sim.fixtureColliders.some((c) => c.handle === hit.other));
        // Rebound is relative to the contact normal. A glancing collision
        // with a fin redirects the sphere even as it continues downward.
        const v = ball.linvel();
        assert((v.x * hit.nx + v.y * hit.ny + v.z * hit.nz) * hit.nz > 0);
        assert(fin ? v.x * x > 0 && v.y * y > 0 : v.z > 0);
        const error = Math.abs(lowest - height) * 1000;
        const face = Math.abs(hit.z - z0 - (fin ? 0.1535 : head)) * 1000;
        assert(error < 1, "sphere centre at the first solver tick, mm: " + error);
        assert(face < 0.32, "reported contact relative to the machined surface, mm: " + face);
        errors.push(error);
        surface.push(face);
      }
    t.diagnostic(
      id +
        " · " +
        errors.length +
        " impacts, max height error " +
        Math.max(...errors).toFixed(4) +
        " mm at the first tick, face " +
        Math.max(...surface).toFixed(4) +
        " mm",
    );
  }
});
