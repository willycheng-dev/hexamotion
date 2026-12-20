// A/B the same physical poses with a nominal 60 Hz presentation clock and
// enough time to refresh all reflections on every sample. GPU readback here
// is for picture analysis only. Never use its timings as frame-rate results.
import { createServer } from "vite";
import kit from "./kit.cjs";
import serverKit from "./server.cjs";
const { save, snap } = kit;
const { chromium } = serverKit;
const data = { checks: [], issues: [], errors: [] };
const sizes = (process.env.ONLY || "960x614,398x386,480x241").split(",");
const stages = (process.env.STAGE || "midnight,inspection,hangar").split(",");
const count = Number(process.env.SAMPLE || 84);
const server = await createServer({
  mode: "zh",
  server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
  logLevel: "error",
});
let browser;
async function initialize({ quality, count }) {
  const [{ LabScene }, { Simulation }, { ApplicationSession }, { setDisplay }, { prepareLight }] =
    await Promise.all([
      import("/lib/scene.ts"),
      import("/lib/simulation.ts"),
      import("/lib/applications.ts"),
      import("/lib/render-profile.ts"),
      import("/lib/studio-light.ts"),
    ]);
  setDisplay({ quality });
  await prepareLight("softboxes");
  const sim = await Simulation.create();
  const app = new ApplicationSession(sim);
  const rig = new LabScene(document.querySelector("#stage"));
  const states = {};
  for (const kind of ["marine", "manual"]) {
    const poses = (states[kind] = []);
    sim.initialize();
    app.select(kind);
    if (kind === "marine") app.setInput(-0.58, 0.9);
    for (let i = -20; i < count; i++) {
      const q = i / count;
      if (kind === "manual" && i === 0)
        sim.setPose([0.018, -0.012, 0.467, 0.114, -0.057, 0.107], false, 0.57);
      if (kind === "manual" && i === Math.floor(count * 0.51))
        sim.setPose([-0.018, 0.004, 0.49, -0.093, 0.067, -0.078], false, 0.52);
      if (kind === "marine") app.setInput(0.77 * Math.sin(q * 3.14), 0.93);
      for (let j = 0; j < 4; j++) {
        app.tick();
        sim.tick();
      }
      if (i >= 0) poses.push(structuredClone(sim.view()));
    }
  }
  const thumb = document.createElement("canvas");
  thumb.width = 224;
  thumb.height = Math.round((224 * innerHeight) / innerWidth);
  const read = thumb.getContext("2d", { willReadFrequently: true, alpha: false });
  read.imageSmoothingEnabled = true;
  read.imageSmoothingQuality = "medium";
  function photo() {
    const w = thumb.width,
      h = thumb.height;
    read.drawImage(rig.renderer.domElement, 0, 0, w, h);
    const rgb = read.getImageData(0, 0, w, h).data;
    const luma = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++)
      luma[i] = (rgb[4 * i] * 54 + rgb[4 * i + 1] * 183 + rgb[4 * i + 2] * 19) >> 8;
    return luma;
  }
  function frame(kind, i, t) {
    const moving = kind === "orbit";
    const s = states[moving ? "manual" : "marine"][i];
    rig.update(s);
    const a = moving ? -0.57 + (1.14 * i) / (count - 1) : 0;
    const c = Math.cos(a),
      z = Math.sin(a);
    rig.camera.position.set(0.94 * c + 1.35 * z, 0.94 * z - 1.35 * c, moving ? 0.701 : 0.865);
    rig.controls.target.set(0, 0, moving ? 0.137 : 0.228);
    rig.controls.update();
    rig.renderStill(t);
  }
  function diff(first, next) {
    let total = 0,
      peak = 0,
      n = 0,
      base = 0;
    const start = Math.floor(first.length * 0.694);
    for (let i = 0; i < first.length; i++) {
      const d = Math.abs(first[i] - next[i]);
      total += d;
      peak = Math.max(peak, d);
      if (d > 22) n++;
      if (i >= start) base += d;
    }
    return {
      mean: total / first.length,
      ground: base / (first.length - start),
      peak,
      large: n / first.length,
    };
  }
  function set(stage) {
    rig.setStage(stage);
    return true;
  }
  async function sequence(kind) {
    const base = (window.review.epoch += 60000);
    const photos = [];
    const results = {
      kind,
      tier: rig.budget.tier,
      frames: count,
      repeats: 0,
      fixed: 0,
      exposure: 0,
      peakFlash: 0,
      meanChange: 0,
      peakChange: 0,
      peakGroundError: 0,
      peakPixels: 0,
      peakError: 0,
      peakWideError: 0,
      castShadows: 0,
      minContrast: Infinity,
      mirrors: 0,
      backing: [],
      lastShift: 0,
    };
    const pause = () => new Promise((ok) => requestAnimationFrame(ok));
    for (let i = 0; i < 3; i++) frame(kind, 0, base - 400 + i * 100);
    const a = photo();
    frame(kind, 0, base - 100);
    const b = photo();
    results.fixed = diff(a, b).mean;
    let previous, prevMean;
    for (let i = 0; i < count; i++) {
      const time = base + (i * 1000) / 60;
      frame(kind, i, time);
      const pixel = photo();
      const shift = Math.abs(rig.stage.last - time);
      if (rig.budget.limits.reflection) {
        if (shift < 0.01) results.mirrors++;
        results.lastShift = Math.max(results.lastShift, shift);
      }
      if (rig.key.shadow.map?.width) results.castShadows++;
      let sum = 0,
        lo = 255,
        hi = 0;
      for (let j = 0; j < pixel.length; j++) {
        const n = pixel[j];
        sum += n;
        lo = Math.min(lo, n);
        hi = Math.max(hi, n);
      }
      const mean = sum / pixel.length;
      results.exposure += mean / count;
      results.minContrast = Math.min(results.minContrast, hi - lo);
      if (previous) {
        const change = diff(previous, pixel);
        results.meanChange += change.mean / (count - 1);
        results.peakChange = Math.max(results.peakChange, change.mean);
        results.peakFlash = Math.max(results.peakFlash, Math.abs(mean - prevMean));
        if (change.peak === 0) results.repeats++;
      }
      photos.push(pixel);
      previous = pixel;
      prevMean = mean;
      if (i % 12 === 11) await pause();
    }
    // Leave the app, simulation state and budgets unmodified. The timestamp
    // is used only by the reflection cache in renderStill().
    for (let i = 0; i < count; i++) {
      frame(kind, i, base + 10000 + i * 100);
      const error = diff(photos[i], photo());
      results.peakGroundError = Math.max(results.peakGroundError, error.ground);
      results.peakError = Math.max(results.peakError, error.mean);
      results.peakPixels = Math.max(results.peakPixels, error.peak);
      results.peakWideError = Math.max(results.peakWideError, error.large);
      if (i % 12 === 11) await pause();
    }
    results.backing = [
      rig.renderer.domElement.width,
      rig.renderer.domElement.height,
      rig.key.shadow.map?.width ?? 0,
      rig.stage.reflection?.width ?? 0,
    ];
    for (const k in results)
      if (typeof results[k] === "number") results[k] = Math.round(results[k] * 1e5) / 1e5;
    return results;
  }
  window.review = { rig, sim, states, epoch: 10000, frame, sequence, set };
}
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.HEXAMOTION_CHROMIUM });
  for (const [index, size] of sizes.entries()) {
    const [width, height] = size.split("x").map(Number);
    const quality = process.env.QUALITY || ["high", "standard", "economy"][index % 3];
    const p = await browser.newPage({
      viewport: { width, height },
      isMobile: index > 0,
      hasTouch: index > 0,
      deviceScaleFactor: 1,
    });
    p.on("pageerror", (e) => data.errors.push({ size, error: e.message }));
    p.on("console", (m) => {
      if (m.type() === "error") data.errors.push({ size, error: m.text().slice(0, 300) });
    });
    await p.route("**/continuity.html", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}#stage{width:100vw;height:100vh}</style><div id="stage"></div>',
      }),
    );
    try {
      await p.goto(server.resolvedUrls.local[0] + "continuity.html");
      await p.evaluate(initialize, { quality, count });
      for (const stage of stages) {
        await p.evaluate((stage) => review.set(stage), stage);
        if (stage === "hangar") await p.waitForFunction(() => review.rig.stage.bay?.visible);
        for (const kind of ["still", "orbit"]) {
          const check = await p.evaluate((kind) => review.sequence(kind), kind);
          const key = size + "-" + stage + "-" + kind;
          data.checks.push({ key, quality, ...check });
          console.log(
            key,
            check.tier,
            check.minContrast,
            check.peakFlash,
            check.peakChange,
            check.fixed,
            check.peakGroundError,
            check.peakWideError,
            check.mirrors,
          );
          if (
            check.castShadows !== count ||
            check.peakFlash > 8 ||
            check.minContrast < 64 ||
            check.fixed > 0.1 ||
            check.peakGroundError > 0.12 ||
            check.peakWideError > 0.002 ||
            check.repeats > count * 0.25 ||
            (check.tier > 0 && check.mirrors !== count)
          )
            data.issues.push({ key, check });
          if (!process.env.DRY) await snap(p, key);
          save("continuity", data);
        }
      }
    } catch (e) {
      data.errors.push({ size, error: String(e) });
      console.log(size, String(e));
    } finally {
      await p.close();
      save("continuity", data);
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
if (data.issues.length || data.errors.length) process.exitCode = 1;
