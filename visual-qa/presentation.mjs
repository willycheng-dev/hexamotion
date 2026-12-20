// Read the actual transforms submitted to Three on each *moving* frame.
// Only loaded in a local Vite test tab. No production telemetry or globals.
import { createServer } from "vite";
import assert from "node:assert/strict";
import kit from "./kit.cjs";
import serverKit from "./server.cjs";

const { live, save } = kit;
const { chromium } = serverKit;
const sizes = (process.env.ONLY || "1440x900,390x844,844x390")
  .split(",")
  .map((s) => s.split("x").map(Number));
const scenes = (process.env.WORLDS || "all").split(",");
const clock = Number(process.env.SAMPLE || 1750);
const server = await createServer({
  mode: "zh",
  server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
  logLevel: "error",
});
let browser;
const report = { observations: [], errors: [] };
async function instrument() {
  const [{ LabScene }, { WorldLens }, { quaternion, HOME }] = await Promise.all([
    import("/lib/scene.ts"),
    import("/lib/worlds/world-lens.ts"),
    import("/lib/kinematics.ts"),
  ]);
  let last = null,
    serial = 0;
  const rig = LabScene.prototype,
    stage = WorldLens.prototype;
  const renderRig = rig.renderStill,
    renderStage = stage.render;
  rig.renderStill = function (...args) {
    const result = renderRig.apply(this, args);
    const { top, lastState: s } = this;
    if (s)
      last = {
        serial: ++serial,
        t: document.timeline.currentTime,
        id: s.fixtureId,
        p: top.position.toArray(),
        q: top.quaternion.clone(),
        target: s.target.slice(),
        time: s.time,
      };
    return result;
  };
  stage.render = function (world, f, id, ...args) {
    const result = renderStage.call(this, world, f, id, ...args);
    const m = window.samples;
    if (!m || id !== m.id || !last) return result;
    const t = document.timeline.currentTime;
    const q = quaternion([f.deckX, f.deckY, f.deckZ, f.deckRoll, f.deckPitch, f.deckYaw]);
    const position =
      1e6 * Math.hypot(f.deckX - last.p[0], f.deckY - last.p[1], f.deckZ + HOME[2] - last.p[2]);
    const orientation = Math.max(0, 1 - Math.abs(q.dot(last.q)));
    const target = Math.hypot(
      f.targetX - last.target[0],
      f.targetY - last.target[1],
      f.targetZ + HOME[2] - last.target[2],
      f.roll - last.target[3],
      f.pitch - last.target[4],
      f.yaw - last.target[5],
    );
    const gap = t - last.t;
    if (position > 0.001 || orientation > 1e-11 || target > 1e-11 || gap !== 0 || last.id !== id) {
      m.errors++;
      if (m.events.length < 4)
        m.events.push({ gap, position, orientation, target, tick: last.time, rig: last.id });
    }
    m.submissions++;
    m.maxGap = Math.max(m.maxGap, Math.abs(gap));
    m.maxPositionMicrons = Math.max(m.maxPositionMicrons, position);
    m.maxOrientation = Math.max(m.maxOrientation, orientation);
    m.maxTarget = Math.max(m.maxTarget, target);
    const p = [...last.p, ...last.q.toArray()];
    if (m.p && Math.hypot(...m.p.map((x, i) => x - p[i])) > 1e-8) m.changed++;
    m.p = p;
    return result;
  };
}
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.HEXAMOTION_CHROMIUM || undefined });
  const origin = server.resolvedUrls.local[0];
  for (const [width, height] of sizes) {
    const touch = width < 1025 || height > width;
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
      deviceScaleFactor: touch ? 2 : 1,
    });
    const tap = (selector) =>
      touch ? page.locator(selector).first().tap() : page.locator(selector).first().click();
    page.on("pageerror", (e) => report.errors.push(e.message));
    const ids =
      scenes[0] === "all"
        ? [
            "flight",
            "driving",
            "marine",
            "seismic",
            "optics",
            "docking",
            "rail",
            "cinema",
            "camera",
            "balance",
            "machining",
            "vibration",
            "photonics",
          ]
        : scenes;
    const size = width + "x" + height;
    await page.goto(origin + "?lang=zh-Hant&scene=" + ids[0], { timeout: 75000 });
    await live(page, ids[0]);
    const menu =
      (await page.locator(".studio").getAttribute("data-compact")) === "true"
        ? ".studio>.mobile-dock button:nth-child(2)"
        : ".mast-nav button:first-child";
    await page.evaluate(instrument);
    for (const [i, id] of ids.entries()) {
      if (i) {
        await tap(menu);
        await tap('dialog[open] [data-row="' + id + '"] .catalog-item');
        await live(page, id);
      }
      await page.waitForTimeout(490);
      await page.evaluate(
        ({ id, size }) => {
          window.samples = {
            id,
            size,
            submissions: 0,
            changed: 0,
            maxGap: 0,
            maxPositionMicrons: 0,
            maxOrientation: 0,
            maxTarget: 0,
            errors: 0,
            events: [],
          };
        },
        { id, size },
      );
      const area = page.locator(".world-window");
      for (const key of ["ArrowUp", "ArrowRight", "ArrowLeft", "ArrowDown"]) {
        await area.press(key);
        await page.waitForTimeout(clock / 4);
      }
      const sample = await page.evaluate(() => {
        const m = window.samples;
        delete m.p;
        delete window.samples;
        return m;
      });
      report.observations.push(sample);
      if (sample.submissions < 8 || sample.changed < 1 || sample.errors) report.errors.push(sample);
      console.log(size, id, sample.submissions, sample.changed, sample.maxGap, sample.errors);
      save("presentation", report);
    }
    await page.close();
  }
  assert.deepEqual(report.errors, []);
} finally {
  save("presentation", report);
  await browser?.close();
  await server.close();
}
