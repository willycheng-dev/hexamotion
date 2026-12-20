// Load the actual bilingual distribution under failed, pending and normal
// entry conditions. No mock capture: decode all real preview tracks.
const assert = require("node:assert/strict");
const { run, snap, save, live } = require("./kit.cjs");
const samples = [
  [280, 600],
  [320, 480],
  [360, 640],
  [390, 844],
  [430, 932],
  [568, 320],
  [844, 390],
  [667, 375],
  [480, 320],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
];
const points = [
  [406, 678],
  [534, 610],
  [369, 621],
  [456, 466],
  [281, 420],
  [615, 330],
  [641, 479],
  [832, 481],
  [514, 472],
  [427, 453],
  [879, 744],
  [534, 408],
  [655, 336],
  [800, 1032],
  [860, 580],
  [926, 570],
  [983, 712],
  [457, 458],
  [679, 680],
];
const sizes = process.env.ONLY
  ? process.env.ONLY.split(",").map((s) => s.split("x").map(Number))
  : process.env.FULL
    ? [...samples, ...points.flatMap(([w, h]) => [-1, 0, 1].map((d) => [w + d, h + d]))]
    : samples;
const modes = (
  process.env.STATES || "loading,module-error,waiting,webgl-unavailable,scene-error,ready"
).split(",");
const languages = (process.env.LOCALE || "zh-Hant,en").split(",");
const data = { rows: [], errors: [], issues: [], films: [], opened: [] };
function inspect() {
  const view = document.getElementById("launch-preview");
  const problems = [],
    boxes = [];
  const el = (name) => view.querySelector(name);
  const id = (e) => e.className || e.dataset.turn || e.nodeName + " " + e.innerText.slice(0, 20);
  const w = innerWidth,
    h = innerHeight;
  const rect = (e) => e.getBoundingClientRect();
  const dim = (b) => [b.x, b.y, b.width, b.height].map(Math.round);
  const collides = (a, b) =>
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
  if (!document.getElementById("root").inert) problems.push(["app not inert"]);
  if (document.documentElement.scrollWidth > w + 0.9 || view.scrollWidth > view.clientWidth + 1)
    problems.push(["wide", view.scrollWidth, w]);
  const state = view.dataset.state;
  const scroll = view.scrollHeight - view.clientHeight;
  const main = el(".launch-copy"),
    screen = el(".launch-screen"),
    a = rect(main),
    b = rect(screen);
  const select = el(".launch-picker select:lang(" + document.documentElement.lang + ")"),
    name = el(".launch-name");
  if (name.offsetWidth) {
    const r = rect(select),
      n = rect(name);
    if (
      n.x < r.x ||
      n.right > r.right ||
      n.top < r.top ||
      n.bottom > r.bottom ||
      name.scrollWidth > name.clientWidth + 1 ||
      n.height > 22
    )
      problems.push(["label outside select", ...dim(n)]);
    if (!select.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
      problems.push(["selector blocked", ...dim(r)]);
  }
  if (collides(a, b)) problems.push(["overlap", ...dim(a), ...dim(b)]);
  if (state === "loading" && scroll > 1) problems.push(["splash overflow", scroll]);
  if (scroll > 2 && h >= 580 && w >= 360 && state !== "waiting")
    problems.push(["excess scroll", scroll]);
  if (!el(".launch-message").innerText.trim()) problems.push(["missing status"]);
  if (state === "loading") {
    const title = el("h1"),
      photo = el("img.launch-portrait");
    if (!photo.naturalWidth || !photo.offsetWidth) problems.push(["missing still"]);
    if (view.dataset.drag) {
      const name = el(".launch-nameplate"),
        tip = el(".launch-gesture"),
        idx = el(".launch-index");
      if (!name.offsetWidth || !tip.offsetWidth || !idx.offsetWidth)
        problems.push(["missing scene cue"]);
      if (collides(rect(name), rect(idx))) problems.push(["overlap title and number"]);
      if (rect(tip).height > 48 || rect(title).height > 62)
        problems.push(["wrapped gesture or title"]);
    }
  }
  for (const item of view.querySelectorAll(
    ".launch-copy a,button,select,.launch-id,.launch-message,.launch-name,.launch-topline,.launch-film,h1,figcaption,summary",
  )) {
    if (!item.offsetWidth || item.matches(".launch-watch,.launch-name")) continue;
    const box = rect(item),
      key = id(item);
    if (box.x < -0.9 || box.right > w + 0.9) problems.push(["outside", key, ...dim(box)]);
    if (item.scrollWidth > item.clientWidth + 1 && !item.matches("select"))
      problems.push(["clip", key, item.scrollWidth - item.clientWidth]);
    if (item.matches("a,button,select,summary") && box.height < 37.9)
      problems.push(["short", key, ...dim(box)]);
    for (const [other, r] of boxes)
      if (collides(r, box)) problems.push(["overlap", key, other, ...dim(box)]);
    boxes.push([key, box]);
  }
  return {
    state,
    scroll,
    problems,
    copy: dim(a),
    shot: dim(b),
    lang: document.documentElement.lang,
    status: el(".launch-message").innerText.slice(0, 144),
  };
}
run(async (browser, origin) => {
  for (const mode of modes)
    for (const lang of languages) {
      const key = (lang === "en" ? "en" : "tw") + "-" + mode;
      if (mode === "waiting" && lang !== "en") continue;
      const p = await browser.newPage({
        javaScriptEnabled: mode !== "waiting",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
      });
      const missing = new Set();
      p.on("pageerror", (e) => data.errors.push([key, e.stack?.slice(0, 410)]));
      if (mode === "waiting") {
        p.on("request", (r) => {
          if (/\.m?js$/i.test(new URL(r.url()).pathname))
            data.errors.push([key, "scripts disabled but JS fetched", r.url()]);
        });
      }
      p.on("response", (r) => {
        if (r.status() >= 400) data.errors.push([key, r.status(), r.url()]);
      });
      p.on("requestfailed", (r) => {
        const url = r.url();
        if (!missing.has(url) && r.failure()?.errorText !== "net::ERR_ABORTED")
          data.errors.push([key, "failed", r.failure()?.errorText, url]);
      });
      p.setDefaultTimeout(12800);
      let release;
      try {
        const block = mode === "module-error" || mode === "loading";
        if (block) {
          const held = new Promise((r) => {
            release = r;
          });
          await p.route(/\/assets(-zh)?\/[^/]+\.js$/, async (route) => {
            missing.add(route.request().url());
            if (mode === "loading") await held;
            await route.abort("failed").catch(() => {});
          });
        }
        if (mode === "webgl-unavailable")
          await p.addInitScript(() => {
            const get = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function (name, args) {
              return name.startsWith("webgl") ? null : get.call(this, name, args);
            };
          });
        if (mode === "scene-error")
          await p.route(/\/worlds\/marine\//, async (r) => {
            missing.add(r.request().url());
            await r.abort("failed");
          });
        const first = mode === "ready" ? "manual" : "marine";
        const href = (x) => origin + "?lang=" + lang + "&" + x;
        await p.goto(href("scene=" + first), { waitUntil: "domcontentloaded" });
        const initial = p.locator("#launch-preview");
        if (mode === "ready") {
          await initial.waitFor({ state: "hidden" });
          assert(await p.locator("#root:not([inert]) .viewer canvas").count());
          assert.equal(
            await p.locator("img[data-emblem]").evaluate((e) => e.complete && e.naturalWidth > 64),
            true,
          );
          if (!process.env.DRY) await snap(p, key + "-initial");
          for (const target of [
            "scene=marine",
            "panel=free",
            "panel=engineering",
            "reference=manual",
          ]) {
            await p.goto(href(target));
            await initial.waitFor({ state: "hidden" });
            if (target.startsWith("scene")) await live(p);
            if (target.startsWith("panel"))
              await p.locator(".hx-stage-host canvas").first().waitFor();
            if (target.startsWith("reference")) await p.locator("dialog[open]").first().waitFor();
            assert.equal(await p.locator("#root").getAttribute("inert"), null);
            data.opened.push([lang, mode, target]);
          }
          continue;
        }
        const path = '#launch-preview[data-state="' + mode + '"]';
        await p.locator(path).waitFor({ state: "visible" });
        if (mode === "waiting") await p.waitForLoadState("load");
        else await p.evaluate(() => document.fonts.ready);
        if (!["waiting", "loading"].includes(mode)) {
          await p.locator(path + " video").waitFor({ state: "visible" });
          assert.equal(await p.locator(path + " select:visible").inputValue(), "marine");
          await p.evaluate(
            () =>
              new Promise((ok) => {
                const im = new Image();
                im.onload = im.onerror = ok;
                im.src = document.querySelector("video").poster;
              }),
          );
        }
        if (block || mode === "scene-error") assert(missing.size, "interception failed");
        if (mode === "loading") await p.locator("img.launch-portrait").evaluate((e) => e.decode());
        const cases = ["loading", "module-error", "waiting"].includes(mode)
          ? sizes
          : sizes.slice(0, 5);
        for (const [width, height] of cases) {
          const id = key + "-" + width + "x" + height;
          await p.setViewportSize({ width, height });
          if (mode === "waiting") await p.waitForTimeout(75);
          else
            await p.evaluate(
              () =>
                new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))),
            );
          const metrics = await p.evaluate(inspect);
          data.rows.push({ id, ...metrics });
          if (metrics.problems.length) data.issues.push([id, ...metrics.problems]);
          if (!process.env.DRY) await snap(p, id);
        }
        if (mode === "loading" && process.env.POSTERS) {
          const ids = await p
            .locator("select:lang(" + lang + ") option")
            .evaluateAll((items) => items.map((e) => e.value));
          assert.equal(ids.length, 13);
          const sceneIds =
            process.env.POSTERS === "all"
              ? [...ids, "manual", "unknown"]
              : process.env.POSTERS.split(",");
          for (const scene of sceneIds.filter((s) => s !== first)) {
            await p.goto(href("scene=" + scene), { waitUntil: "domcontentloaded" });
            await p.locator(path).waitFor();
            await p.evaluate(async () => {
              await document.fonts.ready;
              await document.querySelector("img.launch-portrait").decode();
            });
            const image = await p.locator("img.launch-portrait").getAttribute("src");
            assert(
              image.endsWith(ids.includes(scene) ? scene + ".poster.webp" : "stage/motion.webp"),
              image,
            );
            assert.equal(await p.locator(".launch-tip").isVisible(), ids.includes(scene));
            for (const [width, height] of sizes) {
              const id = key + "-" + scene + "-" + width + "x" + height;
              await p.setViewportSize({ width, height });
              const metrics = await p.evaluate(inspect);
              data.rows.push({ id, ...metrics });
              if (metrics.problems.length) data.issues.push([id, ...metrics.problems]);
              if (!process.env.DRY || metrics.problems.length) await snap(p, id);
            }
          }
        }
        if (mode === "module-error" && !process.env.NOPLAY) {
          await p.setViewportSize({ width: 390, height: 844 });
          const list = p.locator(".launch-controls select:visible");
          await p.locator(".launch-watch").tap();
          await p.locator(".launch-watch[aria-pressed=true]").waitFor();
          await p.waitForFunction(
            () => document.querySelector(".launch-film video").currentTime > 0.1,
          );
          await p.locator(".launch-watch").tap();
          await p.locator(".launch-watch[aria-pressed=false]").waitFor();
          const ids = await list
            .locator("option")
            .evaluateAll((items) => items.map((e) => e.value));
          assert.equal(ids.length, 13);
          assert.equal(new Set(ids).size, 13);
          for (let i = 0; i < ids.length; i++) {
            const id = ids[i];
            await list.selectOption(id);
            const sample = await p.locator(".launch-player video").evaluate(async (v, id) => {
              if (!v.poster.includes(id + ".poster.webp") || !v.src.endsWith(id + ".mp4"))
                throw new Error("wrong film " + id);
              await v.play();
              await new Promise((ok) => v.requestVideoFrameCallback(ok));
              v.pause();
              return {
                id,
                label: v.getAttribute("aria-label"),
                width: v.videoWidth,
                height: v.videoHeight,
                seconds: v.duration,
                codec: v.error?.code,
              };
            }, id);
            data.films.push({ lang, ...sample });
            assert(
              sample.width >= 420 &&
                sample.seconds >= 4 &&
                sample.label.includes((i + 1 + "").padStart(2, "0")),
            );
          }
          await p.locator('.launch-controls [data-turn="1"]').tap();
          assert.equal(await list.inputValue(), ids[0]);
          await p.locator('.launch-controls [data-turn="-1"]').tap();
          assert.equal(await list.inputValue(), ids.at(-1));
          for (const target of ["docs/", "verification"]) {
            await p.locator('.launch-links a[href*="' + target + '"]:visible').tap();
            await p.waitForURL((url) => url.searchParams.has("static"));
            await p.locator("h1").first().waitFor();
            await p.waitForTimeout(350);
            assert(p.url().includes(target));
            data.opened.push([lang, mode, target]);
            await p.goBack();
            await p.locator(path).waitFor();
          }
        }
        if (mode === "webgl-unavailable") {
          await p.goto(href("reference=manual"));
          await initial.waitFor({ state: "hidden" });
          await p.locator("dialog[open]").first().waitFor();
          await p.keyboard.press("Escape");
          await p.locator(path).waitFor({ state: "visible" });
          await p.goto(href("panel=engineering"));
          await p.locator(path).waitFor({ state: "visible" });
          data.opened.push([lang, mode, "manual back & engineering"]);
        }
      } catch (e) {
        data.errors.push([key, e.stack?.slice(0, 620)]);
        console.log("ERROR", key, e.message.slice(0, 340));
        await snap(p, key + "-last").catch(() => {});
      } finally {
        console.log(
          key,
          data.rows.length,
          "states",
          data.issues.length,
          "issues",
          data.errors.length,
          "errors",
        );
        await p.close();
        release?.();
        save("launch", data);
      }
    }
  assert.equal(data.errors.length + data.issues.length, 0);
});
