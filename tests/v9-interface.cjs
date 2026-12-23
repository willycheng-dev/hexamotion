/* Browser checks for the V9 interface layer: shared indicators, the contextual
 * toolbar, sheets, reduced motion and gesture surfaces. Serves the built dist.
 *
 *   node tests/v9-interface.cjs            all groups
 *   node tests/v9-interface.cjs toolbar    one group (desk, toolbar, library, lab, phone, calm)
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");

const dist = path.resolve(process.env.HEX_DIST || path.join(__dirname, "../dist"));
const only = process.argv.slice(2);
const desk = { viewport: { width: 1440, height: 900 } };
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const slow = 90_000;
let passed = 0;
const ok = (name) => (passed++, console.log("PASS " + name));

// Counting real contexts is the only way to notice a silently rebuilt engine.
function countContexts() {
  window.__gl = new Set();
  window.__shift = 0;
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const context = get.call(this, kind, ...rest);
    if (/webgl/.test(kind) && context) window.__gl.add(context);
    return context;
  };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) if (!e.hadRecentInput) window.__shift += e.value;
  }).observe({ type: "layout-shift", buffered: true });
}

async function open(browser, origin, query, options = desk) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(countContexts);
  await page.goto(origin + query, { waitUntil: "domcontentloaded", timeout: slow });
  const scene = new URLSearchParams(query).get("scene");
  if (scene)
    await page.waitForFunction(
      (id) =>
        document.querySelector(`[data-world="${id}"] .world-broadcast`)?.textContent.trim() ===
        "LIVE",
      scene,
      { timeout: slow },
    );
  await page.locator("#launch-preview").waitFor({ state: "hidden", timeout: slow });
  await page.waitForTimeout(600);
  return {
    page,
    async close() {
      assert.deepEqual(errors, [], "page errors");
      await context.close();
    },
  };
}
const box = (page, selector) =>
  page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }, selector);
const close = (a, b, slack, what) =>
  assert.ok(Math.abs(a - b) <= slack, `${what}: ${a} is not within ${slack} of ${b}`);
/** The indicator sits exactly behind whatever ARIA says is selected. */
async function aligned(page, group, item = '[aria-pressed="true"]') {
  await page.waitForFunction(
    ([g, i]) => {
      const root = document.querySelector(g);
      const mark = root?.querySelector(":scope > .glide, .glide");
      const on = root?.querySelector(i);
      if (!mark || !on) return false;
      const a = mark.getBoundingClientRect(),
        b = on.getBoundingClientRect();
      return Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2 && Math.abs(a.width - b.width) < 2;
    },
    [group, item],
    { timeout: 8_000 },
  );
}

const groups = {
  async desk(browser, origin) {
    const { page, close: done } = await open(browser, origin, "?scene=marine&lang=en");
    const watch = [".world-data", ".view-toolbar", ".mast-inner", ".scene-feedback"];
    const before = await Promise.all(watch.map((s) => box(page, s)));
    await page.evaluate(() => (window.__shift = 0));
    const reading = () => page.locator(".world-data .measure b").first().textContent();
    const seen = new Set();
    for (let i = 0; i < 5; i++) {
      seen.add(await reading());
      await page.waitForTimeout(500);
    }
    assert.ok(seen.size > 1, "telemetry keeps updating");
    const after = await Promise.all(watch.map((s) => box(page, s)));
    assert.deepEqual(after, before, "live values must not move the layout");
    assert.ok((await page.evaluate(() => window.__shift)) < 0.002, "no layout shift");
    ok("live telemetry leaves the layout still");

    // Switching layouts keeps the engine: same canvases, same contexts.
    await page.evaluate(() => {
      window.__canvas = [...document.querySelectorAll(".stage canvas, .world-window canvas")];
    });
    const contexts = await page.evaluate(() => window.__gl.size);
    await page.evaluate(() => document.querySelector("[data-pick-layout=study]").click());
    await page.locator('.studio[data-layout="study"]').waitFor();
    await aligned(page, ".focus-bar .layout-tabs");
    // Reversed before the travel can have finished.
    await page.evaluate(() => document.querySelector("[data-pick-layout=immerse]").click());
    await page.waitForTimeout(60);
    await page.evaluate(() => document.querySelector("[data-pick-layout=study]").click());
    await page.locator('.studio[data-layout="study"]').waitFor();
    await aligned(page, ".focus-bar .layout-tabs");
    await page.keyboard.press("Escape");
    await page.locator('.studio[data-focused="false"]').waitFor();
    assert.ok(
      await page.evaluate(() => window.__canvas.every((c) => c.isConnected)),
      "canvases survive a layout change",
    );
    assert.equal(await page.evaluate(() => window.__gl.size), contexts, "no new WebGL context");
    const later = await reading();
    await page.waitForFunction(
      (old) => document.querySelector(".world-data .measure b").textContent !== old,
      later,
      { timeout: 8_000 },
    );
    ok("Split, Inspect and Immersive share one running engine");

    // A hint must not outlive the meaning of its button.
    const pause = page.locator('button[aria-label="Pause simulation"]:visible').first();
    await pause.hover();
    await page.locator(".hover-tip").waitFor({ timeout: 8_000 });
    await pause.evaluate((el) => el.click());
    await page.locator('button[aria-label="Resume simulation"]:visible').first().waitFor();
    await page.waitForFunction(() => !document.querySelector(".hover-tip"), null, {
      timeout: 3_000,
    });
    ok("a hint closes when its control changes name");
    await done();
  },

  async toolbar(browser, origin) {
    const { page, close: done } = await open(browser, origin, "?scene=marine&lang=en");
    const bar = page.locator(".view-toolbar");
    const context = (name) =>
      page.locator(`.view-toolbar[data-context="${name}"]`).waitFor({ timeout: 6_000 });
    const settle = () =>
      page.waitForFunction(() => {
        const el = document.querySelector(".view-toolbar");
        return el.querySelectorAll(".morph-content").length === 1 && !el.style.width;
      });
    const centre = async () => {
      const b = await box(page, ".view-toolbar");
      return { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w };
    };
    const idle = await centre();
    for (const [key, name] of [
      ["m", "measure"],
      ["v", "camera"],
      ["c", "capture"],
    ]) {
      await page.keyboard.press(key);
      await context(name);
      await settle();
      const now = await centre();
      close(now.x, idle.x, 1.5, name + " keeps the toolbar centre");
      close(now.y, idle.y, 1.5, name + " keeps the toolbar height");
      const edge = await box(page, ".viewer");
      assert.ok(now.w <= edge.w, name + " fits its viewport");
      await page.keyboard.press(key);
      await context("tools");
      await settle();
    }
    ok("shortcuts expand the toolbar in place and return it");

    await page.keyboard.press("m");
    await context("measure");
    await page.locator('[data-bar-layer="force"]').click();
    await page.locator(".bar-value b").waitFor();
    assert.match(await page.locator(".bar-value b").textContent(), /\d/);
    await page.locator('[data-bar-layer="force"]').click();
    await page.locator(".bar-back").click();
    await context("tools");
    ok("measurement is reachable without leaving the toolbar");

    // Eleven presses, 40 ms apart: far inside every transition.
    for (let i = 0; i < 11; i++) {
      await page.keyboard.press(i % 2 ? "v" : "m");
      await page.waitForTimeout(40);
    }
    await settle();
    const state = await bar.getAttribute("data-context");
    assert.ok(["tools", "measure", "camera"].includes(state));
    const visible = await page.locator(".view-toolbar .morph-content button").count();
    assert.ok(visible > 2, "content matches one live context");
    const end = await centre();
    close(end.x, idle.x, 1.5, "centre after interruption");
    ok("rapid context changes settle in one clean state");
    await done();
  },

  async library(browser, origin) {
    const { page, close: done } = await open(browser, origin, "?scene=marine&lang=zh-Hant");
    const contexts = await page.evaluate(() => window.__gl.size);
    const opener = page.locator(".mast-nav button").first();
    await opener.click();
    const dialog = page.locator("dialog[open]");
    await dialog.waitFor();
    await aligned(page, "dialog[open] .scene-groups");
    const groupsRow = dialog.locator(".scene-groups button");
    await groupsRow.nth(1).click();
    await aligned(page, "dialog[open] .scene-groups");
    // Sweep the categories faster than the indicator can travel.
    for (let i = 0; i < 4; i++) await groupsRow.nth(i % 4).click();
    await groupsRow.nth(0).click();
    await aligned(page, "dialog[open] .scene-groups");
    ok("category indicator follows quick changes");

    // Hidden in mid-travel, as when a workspace changes under the indicator.
    const caught = await page.evaluate(async () => {
      const row = document.querySelector("dialog[open] .scene-groups");
      const mark = row.querySelector(".glide");
      row.querySelectorAll("button")[3].click();
      for (let i = 0; i < 200 && !mark.getAnimations().length; i++)
        await new Promise((r) => setTimeout(r, 5));
      const running = mark.getAnimations().length > 0;
      row.style.display = "none";
      row.querySelector("button").setAttribute("aria-current", "false"); // wakes the observer
      await new Promise((r) => setTimeout(r, 400));
      row.querySelector("button").removeAttribute("aria-current");
      row.style.display = "";
      return running;
    });
    assert.ok(caught, "the indicator was travelling when hidden");
    await aligned(page, "dialog[open] .scene-groups");
    await groupsRow.nth(0).click();
    await aligned(page, "dialog[open] .scene-groups");
    ok("an indicator hidden in mid-travel recovers");

    await dialog.locator(".catalog-search input").first().fill("地震");
    await page.waitForFunction(
      () => document.querySelectorAll("dialog[open] .scene-queue [data-row]").length === 1,
      null,
      { timeout: 6_000 },
    );
    await dialog.locator(".catalog-search input").first().fill("");
    await page.waitForFunction(
      () => document.querySelectorAll("dialog[open] .scene-queue [data-row]").length === 13,
    );
    ok("search narrows 13 scenes and restores them");
    assert.equal(
      await page.evaluate(() => window.__gl.size),
      contexts,
      "previews add no WebGL context",
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.ok(
      await opener.evaluate((el) => el === document.activeElement),
      "focus returns to the opener",
    );
    // Panels opened and closed inside their own transitions.
    for (let i = 0; i < 5; i++) {
      await opener.click();
      await page.keyboard.press("Escape");
    }
    await page.waitForTimeout(500);
    assert.equal(await page.locator("dialog[open]").count(), 0);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).pointerEvents), "auto");
    ok("sheets open, close and hand focus back");
    await done();
  },

  async lab(browser, origin) {
    const { page, close: done } = await open(browser, origin, "?panel=engineering&lang=en");
    await aligned(page, ".ee-drives .ee-tabs");
    await page.locator(".ee-drives .ee-tabs button").nth(1).click();
    await aligned(page, ".ee-drives .ee-tabs");
    await page.locator(".ee-drives .ee-tabs button").first().click();
    await aligned(page, ".ee-drives .ee-tabs");
    ok("rack tabs share one indicator");
    const dial = page.locator(".ee-slide").first();
    await dial.focus();
    const bubble = page.locator(".ee-scale .ee-bubble").first();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(
      () => Number(getComputedStyle(document.querySelector(".ee-bubble")).opacity) > 0.9,
    );
    assert.match(await bubble.textContent(), /\d/);
    const value = () => dial.evaluate((el) => Number(el.value));
    await page.keyboard.press("Home");
    const thumb = await dial.boundingBox();
    const y = thumb.y + thumb.height / 2;
    const drag = async (fine) => {
      await page.locator(".ee-entry input").first().fill("0");
      await page.keyboard.press("Enter");
      await page.mouse.move(thumb.x + thumb.width / 2, y);
      if (fine) await page.keyboard.down("Shift");
      await page.mouse.down();
      const start = await value();
      await page.mouse.move(thumb.x + thumb.width / 2 + 60, y, { steps: 6 });
      const end = await value();
      await page.mouse.up();
      if (fine) await page.keyboard.up("Shift");
      return Math.abs(end - start);
    };
    const coarse = await drag(false);
    const fine = await drag(true);
    assert.ok(coarse > 0, "a drag moves the target");
    assert.ok(fine > 0 && fine < coarse * 0.35, `Shift gears down (${fine} against ${coarse})`);
    ok("dial shows its value and gears down with Shift");
    await done();

    // The title row floats over the picture, so readouts must start below it.
    const maze = await open(browser, origin, "?maze=tide&lang=en");
    await maze.page.locator(".hx-game .hx-primary").first().click();
    await maze.page.locator(".hx-score-tick").waitFor();
    await maze.page.locator(".hx-brake").first().click();
    await maze.page.locator(".hx-banner").waitFor();
    const covered = await maze.page.evaluate(() => {
      const rows = [...document.querySelectorAll(".hx-visor > *")].map((e) =>
        e.getBoundingClientRect(),
      );
      return [...document.querySelectorAll(".hx-score-tick, .hx-banner")]
        .filter((e) => {
          const a = e.getBoundingClientRect();
          return rows.some(
            (b) => a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom,
          );
        })
        .map((e) => e.className);
    });
    assert.deepEqual(covered, [], "readouts covered by the title row");
    ok("maze clock and brake notice stay clear of the title row");
    await maze.close();
  },

  async phone(browser, origin) {
    const { page, close: done } = await open(browser, origin, "?scene=marine&lang=en", phone);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    // Sample the sea: nothing the interface adds may sit over the gesture.
    const covered = await page.evaluate(() => {
      const w = document.querySelector(".world-window");
      const r = w.getBoundingClientRect();
      const bad = [];
      for (let i = 1; i < 8; i++)
        for (let j = 3; j < 9; j++) {
          const el = document.elementFromPoint(
            r.x + (r.width * i) / 8,
            r.y + (r.height * j) / 9 - 2,
          );
          if (!w.contains(el) || el.closest("button")) bad.push(el?.className || el?.tagName);
        }
      return bad;
    });
    assert.deepEqual(covered, [], "the sea receives its own touches");
    const small = await page.evaluate(() =>
      [...document.querySelectorAll(".mobile-dock button, .mobile-actions > button")]
        .map((b) => b.getBoundingClientRect())
        .filter((r) => r.width && (r.width < 40 || r.height < 40)),
    );
    assert.deepEqual(small, [], "thumb targets");
    const dock = page.locator(".mobile-dock button");
    for (const i of [1, 2, 3]) {
      await dock.nth(i).tap();
      await page.locator("dialog[open]").waitFor();
      const sheet = await box(page, "dialog[open]");
      assert.ok(sheet.w <= 391 && sheet.y >= -1, "sheet stays on screen");
      await page.keyboard.press("Escape");
      await page.locator("dialog[open]").waitFor({ state: "hidden" });
    }
    ok("phone keeps the sea free and its sheets in reach");
    await done();
  },

  async calm(browser, origin) {
    const { page, close: done } = await open(browser, origin, "?scene=marine&lang=en", {
      ...desk,
      reducedMotion: "reduce",
    });
    await page.keyboard.press("m");
    await page.locator('.view-toolbar[data-context="measure"]').waitFor();
    assert.equal(
      await page.evaluate(() => document.querySelector(".view-toolbar").style.width),
      "",
      "no width animation",
    );
    await page.evaluate(() => document.querySelector("[data-pick-layout=study]").click());
    await page.locator('.studio[data-layout="study"]').waitFor();
    await aligned(page, ".focus-bar .layout-tabs");
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running")
        .filter((a) => {
          const t = a.effect.getComputedTiming();
          if (t.duration < 20) return false;
          const keys = a.effect.getKeyframes().flatMap((k) => Object.keys(k));
          return keys.some((k) => ["transform", "translate", "scale", "width", "left"].includes(k));
        })
        .map((a) => a.animationName || a.transitionProperty || "script"),
    );
    assert.deepEqual(moving, [], "nothing travels under reduced motion");
    ok("reduced motion keeps every state and drops the travel");
    await done();
  },
};

(async () => {
  assert.ok(fs.existsSync(path.join(dist, "index.html")), "Build the bilingual dist first");
  const { createPreviewServer } = await import("../scripts/serve-local.mjs");
  const { server } = createPreviewServer(dist);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
  const base = html.match(/data-films="(\/(?:[\w.-]+\/)*)worlds\/previews\/"/)?.[1] || "/";
  const origin = "http://127.0.0.1:" + server.address().port + base;
  const browser = await chromium.launch({
    executablePath: process.env.HEXAMOTION_CHROMIUM || undefined,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  let failed = 0;
  try {
    for (const [name, run] of Object.entries(groups)) {
      if (only.length && !only.includes(name)) continue;
      try {
        await run(browser, origin);
      } catch (error) {
        failed++;
        console.error("FAIL " + name + "\n" + error.stack);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(passed + " checks passed, " + failed + " groups failed");
  process.exitCode = failed ? 1 : 0;
})();
