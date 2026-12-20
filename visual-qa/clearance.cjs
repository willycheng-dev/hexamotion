// Measure what the operator can see, including geometry that moves during the
// startup stroke. Purely observational Three.js devtools hook in the test page.
// The production app does not expose a test camera or alter the simulation.
const { run, save, snap } = require("./kit.cjs");

function watchScene() {
  const tools = (window.__THREE_DEVTOOLS__ = new EventTarget());
  const castings = ["moving platen assembly", "fixed base assembly"];
  tools.addEventListener("observe", ({ detail: object }) => {
    if (!object.isScene) return;
    const before = object.onBeforeRender;
    let parts;
    object.onBeforeRender = function (...args) {
      before.apply(this, args);
      const [renderer, scene, camera] = args;
      if (!camera.isPerspectiveCamera || camera.position.z <= 0) return;
      if (window.projection?.scene === scene && window.projection.camera === camera) return;
      if (!renderer.domElement.closest(".studio .viewer .stage")) return;
      if (!parts?.every(Boolean)) parts = castings.map((name) => scene.getObjectByName(name));
      if (parts.every(Boolean)) window.projection = { scene, camera, parts };
    };
  });
}

function sample() {
  const { camera, parts } = window.projection;
  const stage = document.querySelector(".studio .viewer .stage");
  const viewport = stage.querySelector(".webgl").getBoundingClientRect();
  const width = viewport.width,
    height = viewport.height;
  const bounds = (selector) => {
    const r = stage.querySelector(selector)?.getBoundingClientRect();
    if (!r?.width || !r?.height) return null;
    return [
      r.left - viewport.left,
      r.top - viewport.top,
      r.right - viewport.left,
      r.bottom - viewport.top,
    ];
  };
  const controls = {
    gesture: bounds(".feed-selector"),
    measure: bounds(".open-meter"),
    toolbar: bounds(".view-toolbar"),
    id: bounds(".model-id"),
    axis: bounds(".axis"),
  };
  const check = Object.entries(controls).filter(([, r]) => r);
  const pv = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
  const fix = (n) => Math.round(n * 10) / 10;
  const groups = parts.map((group) => {
    let count = 0,
      xmin = Infinity,
      xmax = -Infinity,
      ymin = Infinity,
      ymax = -Infinity;
    const clear = check.map(() => Infinity);
    group.traverseVisible((mesh) => {
      const a = mesh.geometry?.attributes.position;
      if (!mesh.isMesh || !a || mesh.material?.visible === false) return;
      const e = pv.clone().multiply(mesh.matrixWorld).elements;
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i),
          y = a.getY(i),
          z = a.getZ(i);
        const w = e[3] * x + e[7] * y + e[11] * z + e[15];
        const px = (width / 2) * (1 + (e[0] * x + e[4] * y + e[8] * z + e[12]) / w);
        const py = (height / 2) * (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w);
        xmin = Math.min(xmin, px);
        xmax = Math.max(xmax, px);
        ymin = Math.min(ymin, py);
        ymax = Math.max(ymax, py);
        for (let k = 0; k < check.length; k++) {
          const r = check[k][1];
          // Signed L-infinity distance to an axis-aligned control.
          clear[k] = Math.min(clear[k], Math.max(r[0] - px, r[1] - py, px - r[2], py - r[3]));
        }
        count++;
      }
    });
    return {
      count,
      box: [xmin, ymin, xmax, ymax].map(fix),
      edge: fix(Math.min(xmin, ymin, width - xmax, height - ymax)),
      gap: Object.fromEntries(check.map(([key], i) => [key, fix(clear[i])])),
    };
  });
  return {
    time: Math.round(performance.now()),
    width,
    height,
    controls,
    groups,
    boot: !!document.querySelector(".boot-step"),
    fov: fix(camera.fov),
  };
}

run(async (browser, url) => {
  const sizes = (
    process.env.ONLY || "1440x900,1024x768,768x1024,390x844,844x390,320x480,568x320,280x600,653x280"
  ).split(",");
  const report = { checks: [], issues: [], errors: [] };
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    for (const size of sizes) {
      const id = lang + "-" + size,
        [width, height] = size.split("x").map(Number);
      const touch = Math.min(width, height) < 700 || width === 768;
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
        reducedMotion: "no-preference",
      });
      const record = { id, frames: [], gaps: {} };
      report.checks.push(record);
      try {
        page.on("pageerror", (err) => report.errors.push({ id, error: err.message }));
        await page.addInitScript(watchScene);
        await page.goto(url + "?lang=" + lang, { timeout: 60000 });
        await page.waitForFunction(
          () =>
            window.projection &&
            !!document.querySelector(".feed-selector") &&
            !document.querySelector("#launch-preview")?.getClientRects().length,
          undefined,
          { timeout: 60000 },
        );
        const start = Date.now();
        do {
          const frame = await page.evaluate(sample);
          record.frames.push(frame);
          if (!process.env.DRY && !record.shot && Date.now() - start > 870 && frame.boot) {
            await snap(page, id + "-rise");
            record.shot = true;
          }
          if (!frame.boot && record.frames.length >= 2) break;
          await page.waitForTimeout(155);
        } while (Date.now() - start < 9000);
        await page.waitForTimeout(340);
        record.frames.push(await page.evaluate(sample));
        if (!process.env.DRY) await snap(page, id + "-park");
        if (!record.frames.some((f) => f.boot) || record.frames.at(-1).boot)
          report.issues.push({ id, why: "incomplete startup observation" });
        for (const f of record.frames) {
          if (!f.controls.gesture || !f.controls.measure || f.groups.some((g) => g.count < 1000)) {
            report.issues.push({ id, why: "missing control or geometry" });
            break;
          }
          for (const g of f.groups) {
            for (const [key, value] of Object.entries({ ...g.gap, edge: g.edge })) {
              if (!Number.isFinite(value)) throw Error("Non-finite projection");
              record.gaps[key] = Math.min(record.gaps[key] ?? Infinity, value);
            }
          }
        }
        for (const [key, value] of Object.entries(record.gaps)) {
          const margin = key === "edge" ? 4 : key === "id" || key === "axis" ? 3 : 6;
          if (value < margin) report.issues.push({ id, key, value, margin });
        }
        console.log(id, record.frames.length, JSON.stringify(record.gaps));
      } catch (error) {
        report.errors.push({ id, error: String(error) });
        console.log(id, String(error));
      } finally {
        await page.close();
        save("clearance", report);
      }
    }
  }
  if (report.errors.length || report.issues.length) process.exitCode = 1;
});
