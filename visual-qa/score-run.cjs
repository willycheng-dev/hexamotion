// Drive the production UI with a single captured fingertip. No direct
// writes to the simulation, score, clock or ball positions are allowed.
const { run, save, snap, out } = require("./kit.cjs");
const path = require("node:path");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");
const { inspect } = require("./playroom.cjs");
const log = [];
run(async (browser, area) => {
  const cases = process.env.CASES || "center,precision,energy,sea,switchback,slalom,islands,tide";
  const sizes = (process.env.SIZES || "390x844,844x390,768x1024,1440x900").split(",");
  const langs = (process.env.LOCALE || "zh-Hant,en").split(",");
  const results = [],
    errors = [],
    issues = [];
  const store = () => save("score-run", { results, errors, issues, log });
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
    acceptDownloads: true,
  });
  p.setDefaultTimeout(6800);
  p.on("pageerror", (e) => errors.push(e.stack?.slice(0, 512)));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 460));
  });
  const c = await p.context().newCDPSession(p);
  const finger = (type, x, y) =>
    c.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 0 }],
    });
  const one = (key) => p.locator(key).first();
  const step = async (t = 80) => p.waitForTimeout(t);
  for (const [j, k] of cases.split(",").entries()) {
    const isMaze = ["switchback", "slalom", "islands", "tide"].includes(k);
    const lang = langs[j % langs.length];
    const [width, height] = sizes[j % sizes.length].split("x").map(Number);
    const key = k + "-" + lang + "-" + width + "x" + height;
    console.log("Playing", key);
    await p.setViewportSize({ width, height });
    try {
      await p.goto(area + "?lang=" + lang + "&" + (isMaze ? "maze" : "challenge") + "=" + k, {
        timeout: 60000,
      });
      await one('.hx-play[data-course-id="' + k + '"] .hx-render canvas').waitFor({
        timeout: 30000,
      });
      await step(800);
      const check = async (suffix) => {
        const report = await p.evaluate(inspect);
        if (report.issues.length) issues.push({ key, suffix, errors: report.issues });
        await snap(p, key + "-" + suffix);
        store();
      };
      await check("before");
      await one('[data-launch="play"]').tap();
      await one(".hx-game-run").waitFor();
      await step(395);
      const g = await one(".hx-surface").boundingBox();
      const cx = g.x + g.width * 0.5,
        cy = g.y + g.height * 0.5,
        R = Math.min(92, Math.max(45, Math.min(g.width, g.height) * 0.22));
      await finger("touchStart", cx, cy);
      const started = performance.now();
      let first = true,
        frame = -1,
        peak = 0,
        seq = 0,
        pts = 0;
      for (let i = 0; i < 1350; i++) {
        const d = await p.evaluate(() => {
          const r = document.querySelector(".hx-game-run");
          return r ? { ...r.dataset } : null;
        });
        if (!d) break;
        if (Number(d.time) === frame || d.velocity === "") {
          await step(15);
          continue;
        }
        frame = Number(d.time);
        const [x, y] = d.position.split(",").map(Number),
          [vx, vy] = d.velocity.split(",").map(Number),
          [tx, ty] = d.target.split(",").map(Number);
        const dx = tx - x,
          dy = ty - y,
          dist = Math.max(1e-6, Math.hypot(dx, dy));
        const v = Math.min(0.11, 1.15 * dist);
        const gain = 0.555 / ((4.5 * Math.PI) / 180);
        const ax = gain * ((v * dx) / dist - vx),
          ay = gain * ((v * dy) / dist - vy);
        const n = Math.max(1, Math.hypot(ax, ay));
        const px = cx + (ax * R) / n,
          py = cy - (ay * R) / n;
        await finger("touchMove", px, py);
        pts++;
        log.push({ key, t: frame, x, y, vx, vy, tx, ty, px, py, checkpoint: d.checkpoint });
        peak = Math.max(peak, Math.hypot(vx, vy));
        if (first && frame > 0.98) {
          first = false;
          await check("during");
        }
        if (Number(d.checkpoint) > seq) {
          seq = Number(d.checkpoint);
          console.log("Gate", seq, frame);
        }
        if (performance.now() - started > 94000 || frame > (k === "sea" ? 32 : 42)) break;
        await step(18);
      }
      await finger("touchEnd");
      await step(420);
      const state = await one(".hx-play").getAttribute("data-run");
      results.push({
        key,
        state,
        peak,
        seq,
        pts,
        seconds: frame,
        summary: await one(".hx-tray").innerText(),
      });
      await check("result");
      if (state === "won" || state === "lost") {
        const dl = p.waitForEvent("download", { timeout: 9000 });
        await one(".hx-reward button:nth-child(2)").tap();
        const image = await dl;
        const png = fs.readFileSync(await image.path());
        assert.equal(png.readUInt32BE(0), 0x89504e47);
        assert.equal(png.readUInt32BE(16), 1600);
        assert.equal(png.readUInt32BE(20), 1000);
        const keep = process.env.QA_EVIDENCE !== "digest";
        if (keep) await image.saveAs(path.join(out, key + "-card.png"));
        results.at(-1).card = {
          bytes: png.length,
          width: 1600,
          height: 1000,
          sha256: createHash("sha256").update(png).digest("hex"),
          retained: keep,
        };
        await one(".hx-reward button:first-child").tap();
        await one(".hx-review").waitFor();
        await step(350);
        await check("replay");
        const tracking = one(".hx-recap .hx-map");
        await tracking.waitFor({ state: "attached" });
        const trace = await tracking.getAttribute("data-track");
        assert.equal(trace, isMaze ? k : "free");
        assert.equal(await p.locator(".hx-recap [data-part=target]").count(), 1);
        if (k === "tide") assert.equal(await p.locator(".hx-recap [data-part=gate]").count(), 2);
        if (k === "islands") assert.equal(await p.locator(".hx-recap [data-part=pit]").count(), 2);
        if (k === "sea") assert.equal(await p.locator(".hx-recap [data-part=safe]").count(), 1);
        await one(".hx-return").tap();
        await step(185);
        assert.equal(await one(".hx-play").getAttribute("data-run"), state);
      }
      if (state !== "won") errors.push(key + " state: " + state);
      console.log(key, state, pts, frame);
      store();
    } catch (e) {
      errors.push([key, e.stack?.slice(0, 530)]);
      await snap(p, key + "-error");
      store();
      await finger("touchEnd").catch(() => {});
    }
  }
  await p.close();
  store();
  console.log({ runs: results.length, errors: errors.length, issues: issues.length });
  assert(!errors.length && !issues.length);
});
