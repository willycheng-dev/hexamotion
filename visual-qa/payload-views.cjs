// Usage: SHOTS=none PAYLOADS=all node visual-qa/optics.cjs.
// The existing LabScene test owns the Vite entry, browser and GL connection.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");

module.exports = async function capturePayloads(page, folder, result) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const ids = await page.evaluate(async () => {
    const { Simulation } = await import("/lib/simulation.ts");
    const { payloadViews } = await import("/lib/payload-camera.ts");
    const rig = window.rig3;
    rig.setRenderingActive(false);
    rig.setStage("midnight");
    rig.outputGate(1292, 816);
    rig.lens.focus = 0;
    rig.lens.aperture = 0;
    rig.camera.fov = 36.6;
    rig.camera.updateProjectionMatrix();
    window.bench = await Simulation.create();
    return Object.keys(payloadViews);
  });
  assert.equal(ids.length, 13);
  const mounts = process.env.PAYLOADS === "all" ? ids : process.env.PAYLOADS.split(",");
  const views = (process.env.PAYLOAD_ANGLES || "load,reverse,side").split(",");
  const stage = path.resolve("public/stage/cameras");
  let before;
  for (const name of mounts)
    for (const angle of views) {
      const frame = await page.evaluate(
        async ({ name, angle }) => {
          const rig = window.rig3,
            s = window.bench;
          if (s.fixtureId !== name) {
            s.setApplicationFixture(name);
            s.initialize();
            for (let k = 0; k < 12; k++) s.tick();
            rig.update(s.view());
          }
          rig.preset("payload");
          const aim = rig.controls.target,
            eye = rig.camera.position;
          const d = eye.distanceTo(aim);
          if (angle === "reverse") eye.set(-0.6, 0.87, 0.58).normalize().multiplyScalar(d).add(aim);
          if (angle === "side") eye.set(0.91, -0.23, 0.1).normalize().multiplyScalar(d).add(aim);
          if (angle === "plan") eye.set(0, -0.005, d).add(aim);
          rig.controls.update();
          rig.camera.updateMatrixWorld();
          const img = rig.printStill();
          const Vector3 = eye.constructor;
          const box = {
            min: new Vector3(Infinity, Infinity, Infinity),
            max: new Vector3(-Infinity, -Infinity, -Infinity),
            expandByPoint(point) {
              this.min.min(point);
              this.max.max(point);
            },
          };
          let count = 0,
            triangles = 0;
          const pos = new Vector3();
          rig.fixture.traverse((m) => {
            if (!m.isMesh) return;
            const g = m.geometry,
              attr = g.getAttribute("position");
            count++;
            triangles += (g.index?.count ?? attr.count) / 3;
            for (let j = 0; j < attr.count; j++)
              box.expandByPoint(
                pos.fromBufferAttribute(attr, j).applyMatrix4(m.matrixWorld).project(rig.camera),
              );
          });
          const snap = document.createElement("canvas");
          const encode = (w, h, format = "jpeg") => {
            snap.width = w;
            snap.height = h;
            const g = snap.getContext("2d");
            g.imageSmoothingEnabled = true;
            g.imageSmoothingQuality = "high";
            g.drawImage(img, 0, 0, w, h);
            return snap.toDataURL("image/" + format, 0.935).split(",")[1];
          };
          return {
            id: s.fixtureId,
            count,
            triangles,
            memory: rig.renderer.info.memory,
            bounds: [box.min.x, box.min.y, box.max.x, box.max.y],
            photo: encode(969, 612),
            icon: angle === "load" ? encode(342, 216, "webp") : "",
          };
        },
        { name, angle },
      );
      const key = name + "-" + angle,
        { photo, icon, ...stats } = frame;
      result.views[key] = stats;
      fs.writeFileSync(path.join(folder, key + ".jpg"), Buffer.from(photo, "base64"));
      if (icon) {
        const data = Buffer.from(icon, "base64");
        fs.writeFileSync(path.join(folder, key + ".webp"), data);
        if (process.env.SWATCHES)
          fs.writeFileSync(path.join(stage, "payload-" + name + ".webp"), data);
      }
      assert.equal(stats.id, name);
      const limit = Math.max(...stats.bounds.map(Math.abs));
      assert(Number.isFinite(limit));
      if (limit > 0.95) result.errors.push("framing " + key + " " + limit);
      if (angle === "load") {
        const m = stats.memory;
        before ??= { ...m };
        console.log(
          name,
          stats.triangles,
          stats.bounds.map((v) => v.toFixed(2)).join(","),
          m.textures,
          m.geometries,
        );
        if (m.textures > before.textures + 3 || m.geometries > before.geometries + 4)
          result.errors.push("retained GL resources? " + name);
      }
    }
  result.tracking = await page.evaluate(async () => {
    const { localTarget } = await import("/lib/payload-camera.ts");
    const r = window.rig3,
      s = window.bench,
      results = [];
    r.outputGate();
    r.setRenderingActive(true);
    // Use the actual update and present phases. Check a held pose, a moving
    // specimen and the 220 mm drawing offset in both directions.
    const frame = (state) => {
      r.update(state);
      r.present(performance.now());
      const anchor = localTarget(r.application, state.specimenDisplacement ?? 0);
      r.top.localToWorld(anchor);
      const panel = r.fixture.getObjectByName("Deck sensor display");
      return {
        drift: anchor.distanceTo(r.controls.target),
        display: panel?.material.map.image.toDataURL(),
      };
    };
    for (const name of ["rail", "camera", "vibration", "seismic"]) {
      s.setApplicationFixture(name);
      s.initialize();
      r.update(s.view());
      r.preset("payload");
      r.controls.update();
      const first = frame(s.view()),
        hold = frame(s.view());
      s.followHand([0.008, -0.01, 0.4715, 0.069, -0.025, 0.033]);
      for (let i = 0; i < 148; i++) s.tick();
      const state = s.view(),
        moved = frame(state),
        again = frame(state);
      r.exploded = true;
      const high = frame(state);
      r.exploded = false;
      const low = frame(state);
      const maxDrift = Math.max(
        first.drift,
        hold.drift,
        moved.drift,
        again.drift,
        high.drift,
        low.drift,
      );
      const hasPanel = name !== "seismic";
      results.push({
        name,
        maxDrift,
        mm: 1000 * (state.specimenDisplacement || 0),
        stable: first.display === hold.display && again.display === moved.display,
        changed: !hasPanel || (!!first.display && first.display !== moved.display),
      });
    }
    r.setRenderingActive(false);
    s.dispose();
    return results;
  });
  for (const row of result.tracking) {
    if (row.maxDrift > 1e-6 || !row.changed || !row.stable)
      result.errors.push("camera " + JSON.stringify(row));
  }
};
