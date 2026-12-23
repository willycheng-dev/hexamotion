const assert = require("node:assert/strict");
const { run, save, snap } = require("./kit.cjs");
const { inspect } = require("./playroom.cjs");
const sizes = [
  [390, 844],
  [844, 390],
  [1440, 900],
  [320, 480],
  [768, 1024],
  [568, 320],
  [360, 640],
  [1024, 768],
  [280, 600],
  [820, 1180],
];
const steps = [],
  issues = [],
  errors = [];
const dump = () => save("play-input", { steps, issues, errors });
async function check(browser, url, width, height, language) {
  const en = language === "en",
    id = (en ? "en" : "tw") + "-" + width + "x" + height;
  const p = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
  });
  const tc = await p.context().newCDPSession(p);
  const event = (type, ...xy) =>
    tc.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: xy.map(([x, y], id) => ({ x, y, id })),
    });
  const finger = (x, y) => event("touchStart", [x, y]),
    up = () => event("touchEnd"),
    move = (x, y) => event("touchMove", [x, y]);
  const wait = (t) => p.waitForTimeout(t);
  const loc = (k) => p.locator(k).first();
  const box = (k) => loc(k).boundingBox();
  const center = async (k, a = 0.5, b = 0.5) => {
    const { x, y, width: w, height: h } = await box(k);
    return [x + w * a, y + h * b];
  };
  const tap = async (k) => {
    await loc(k).tap();
    await wait(65);
  };
  const status = () => p.locator(".hx-play").evaluate((el) => ({ ...el.dataset }));
  const until = (k, v) =>
    p.waitForFunction(([k, v]) => document.querySelector(".hx-play")?.dataset[k] === v, [k, v], {
      timeout: 3600,
    });
  const capture = async (key, opts = {}) => {
    await wait(opts.wait ?? 240);
    const s = await status();
    const name = id + "-" + key;
    const geo = await p.evaluate(inspect);
    if (!opts.popup && geo.issues.length) issues.push({ name, errors: geo.issues });
    if (!process.env.DRY || opts.photo) await snap(p, name);
    steps.push({ name, ...s, canvas: geo.cells[".hx-render"] });
    dump();
    return s;
  };
  const pick = async (panel) => {
    if (await loc(".hx-mode-menu").isVisible()) await tap(".hx-mode-menu");
    await tap('[data-game="' + panel + '"]:visible');
    await until("play", panel);
    await wait(650);
  };
  const stage = ".hx-render";
  const hand = (n) => tap('[data-hand="' + n + '"]');
  const close = async () => {
    await p.keyboard.press("Escape");
    await wait(100);
  };
  const at = () => center(stage);
  p.on("pageerror", (e) => errors.push(id + " " + e.stack?.slice(0, 500)));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(id + " " + m.text().slice(0, 240));
  });
  p.setDefaultTimeout(4200);
  const approx = (x, y, f) => x + (y - x) * f;
  try {
    await p.goto(url + "?panel=free&lang=" + language, { timeout: 50000 });
    await loc(".hx-play .hx-holder canvas").waitFor({ timeout: 40000 });
    await wait(910);
    if (process.env.INPUT_LOG)
      await p.evaluate(() => {
        window.__playEvents = [];
        for (const type of [
          "pointerdown",
          "pointerup",
          "pointercancel",
          "click",
          "touchstart",
          "touchend",
          "touchcancel",
          "contextmenu",
        ]) {
          document.addEventListener(
            type,
            (e) => {
              window.__playEvents.push([
                Math.round(performance.now()),
                e.type,
                e.clientX,
                e.clientY,
                e.target.closest("button")?.getAttribute("data-launch") ??
                  e.target.getAttribute("class") ??
                  e.target.nodeName,
                e.defaultPrevented,
                e.isPrimary,
                e.detail,
              ]);
            },
            true,
          );
        }
      });
    const sw = await p
      .locator(".hx-materials button span")
      .evaluateAll((items) =>
        items.map((e) => ({ w: e.clientWidth, url: getComputedStyle(e).backgroundImage })),
      );
    assert(
      sw.length === 5 && sw.every((t) => t.w > 21 && t.url.includes(".webp")),
      JSON.stringify(sw),
    );
    await capture("entry", { wait: 20 });
    await tap(".hx-camera");
    await tap('[data-angle="board"]');
    await wait(765);
    const [x, y] = await at(),
      [x0, y0] = await center('[data-piece="rubber"]');
    await finger(x0, y0);
    for (let j = 1; j <= 7; j++) await move(approx(x0, x, j / 7), approx(y0, y, j / 7));
    await loc(".hx-carry[data-ok=true]").waitFor();
    await capture("carry", { wait: 55 });
    await up();
    await until("bodies", "1");
    await until("sphere", "rubber");
    await tap('[data-piece="wood"]');
    await until("sphere", "wood");
    await finger(x - 12, y + 4);
    await move(x + 18, y - 3);
    await move(x + 28, y - 12);
    await capture("throw", { wait: 80 });
    await up();
    await until("bodies", "2");
    await tap(".hx-batch");
    await until("bodies", "7");
    await tap('[data-motion="center"]');
    await until("task", "center");
    await capture("fleet", { wait: 440 });
    await tap(".hx-focus");
    const available = loc("[data-ball-id]:enabled");
    if (await available.count()) {
      await available.tap();
      await until("follow", "selected");
    }
    await close();
    await tap('[data-motion="circle"]');
    await until("task", "circle");
    await tap(".hx-mat .hx-config");
    await capture("tune", { popup: true });
    await close();
    await tap(".hx-speed");
    await tap('[data-review="buffer"]');
    await until("review", "true");
    await until("speed", "0.5");
    const [sx, sy] = await center(".hx-track input", 0.36);
    await finger(sx, sy);
    await move(sx + 14, sy);
    await up();
    await capture("review");
    await tap(".hx-return");
    await until("review", "false");
    await until("bodies", "7");
    await until("speed", "1");
    await tap(".clear-balls");
    await until("bodies", "0");
    await hand("tilt");
    await finger(x, y);
    await move(x + 46, y + 13);
    const tilted = await capture("tilt", { wait: 510 });
    assert(+tilted.x > 0.006, "Tilt did not move the physical plate " + JSON.stringify(tilted));
    const brake = await center(".hx-brake");
    await event("touchStart", [x + 46, y + 13], brake);
    await wait(110);
    await event("touchEnd", [x + 46, y + 13]);
    await up();
    await loc(".hx-brake.engaged").waitFor();
    await capture("braked");
    await tap(".hx-brake");
    await loc(".hx-brake:not(.engaged)").waitFor();
    await pick("path");
    const base = await status(),
      [cx, cy] = await at(),
      rc = await box(stage),
      rad = Math.min(rc.width, rc.height) * 0.163;
    await finger(cx + rad, cy);
    for (let i = 1; i <= 32; i++) {
      const t = (i * Math.PI) / 16;
      await move(cx + rad * Math.cos(t), cy + rad * 0.65 * Math.sin(t));
      if (i === 20) await capture("stroke", { wait: 85 });
    }
    await up();
    await p.waitForFunction(
      (old) => document.querySelector(".hx-play").dataset.lap !== old,
      base.lap,
    );
    await tap('[data-launch="follow"]');
    await until("bodies", "1");
    await until("task", "path");
    await capture("track", { wait: 720 });
    await loc(".hx-path .hx-map[data-track=path] [data-part=target]").waitFor({
      state: "attached",
    });
    if (await loc(".hx-visor .hx-metrics").isVisible()) {
      await tap(".hx-visor .hx-metrics");
      await loc(".hx-tracking .hx-map[data-track=path] [data-part=route]").waitFor({
        state: "visible",
      });
      const svg = await loc(".hx-tracking .hx-map").boundingBox();
      assert(svg.width > 72 && svg.height > 72);
      const body = await loc(".hx-tracking .hx-read-ball").innerText();
      assert(!/undefined|NaN|Infinity/.test(body));
      await capture("path-map", { popup: true });
      await close();
    }
    await tap('[data-launch="follow"]');
    await until("task", "idle");
    await tap(".hx-hand-modes button:last-of-type");
    await until("lap", base.lap);
    await pick("maze");
    await tap('[data-course="tide"]');
    await until("courseId", "tide");
    await capture("tide");
    const [gx, gy] = await at();
    await finger(gx, gy);
    await move(gx + 44, gy - 16);
    await until("run", "running");
    const drive = await capture("steer", { wait: 280 });
    const gates = ".hx-game .hx-map[data-track=tide] [data-part=gate]";
    assert.equal(await p.locator(gates).count(), 2);
    const initialGate = await loc(gates).getAttribute("x");
    await p.waitForFunction(
      ([g, x]) => document.querySelector(g)?.getAttribute("x") !== x,
      [gates, initialGate],
    );
    assert.equal(await p.locator(gates).count(), 2);
    assert(+drive.steer.split(",")[0] > 0.2, "No game input");
    await up();
    await until("steer", "0.00,0.00");
    await tap(".hx-run-actions .hx-key");
    await until("run", "menu");
    await pick("challenge");
    for (const key of ["center", "precision", "energy", "sea"]) {
      await tap('[data-course="' + key + '"]');
      await until("courseId", key);
      await capture("goal-" + key, { wait: 70 });
    }
    await tap('[data-launch="play"]');
    await until("run", "running");
    const [gx1, gy1] = await at();
    await finger(gx1, gy1);
    await move(gx1 + 62, gy1 + 12);
    await until("run", "lost");
    await up();
    await capture("lost");
    await tap(".hx-run-actions .hx-primary");
    await until("run", "running");
    await tap(".hx-pause");
    await capture("challenge");
    assert.equal(await loc(".hx-game .hx-map [data-part=safe]").getAttribute("r"), "180");
    const delta = await loc(".hx-offset").evaluate((el) =>
      [...el.querySelectorAll("b")].map((b) => parseFloat(b.textContent)),
    );
    assert(delta.length === 3 && delta.every(Number.isFinite));
    await tap(".hx-run-actions .hx-key");
    await pick("free");
    await until("bodies", "0");
    await tap(".hx-overlays");
    await tap('[data-model="xray"]');
    await close();
    await capture("xray");
    await tap(".hx-overlays");
    await tap('[data-model="xray"]');
    await close();
    await tap(".open-meter");
    await tap('[data-layer="joint"]');
    await close();
    await capture("joint");
    await tap(".rig-inline button");
    await tap(".station-tabs a:nth-child(3)");
    await wait(280);
    assert(await loc(".hx-holder canvas").isVisible());
    await tap(".station-tabs a:nth-child(2)");
    await wait(350);
    assert(await loc(".hx-holder canvas").isVisible());
    console.log(id, "PASS", steps.length, issues.length);
  } catch (e) {
    const debug = await p.evaluate(() => ({
      events: window.__playEvents?.slice(-35),
      current: { ...document.querySelector(".hx-play")?.dataset },
      banner: document.querySelector(".hx-status")?.innerText,
    }));
    save("error-" + id, debug);
    errors.push(id + " " + String(e.stack || e).slice(0, 740));
    console.log("ERROR", errors.at(-1));
    await snap(p, id + "-error");
  } finally {
    dump();
    await p.close();
  }
}
if (require.main === module)
  run(async (browser, url) => {
    for (const language of (process.env.LOCALE || "zh-Hant,en").split(",")) {
      for (const [w, h] of sizes) {
        if (process.env.ONLY && !process.env.ONLY.split(",").includes(String(w))) continue;
        await check(browser, url, w, h, language);
        if (errors.length && process.env.STOP) break;
      }
    }
    console.log({ states: steps.length, issues: issues.length, errors: errors.length });
    assert(!issues.length && !errors.length);
  });
module.exports = { check };
