const { run, live, save, snap } = require("./kit.cjs");
const assert = require("node:assert/strict");
const { pause } = require("./workspace.cjs");
const original = [
  [1440, 900],
  [390, 844],
  [844, 390],
  [320, 480],
  [280, 600],
  [768, 1024],
  [568, 320],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1920, 1080],
  [360, 640],
  [820, 1180],
  [667, 375],
  [480, 320],
  [460, 380],
  [540, 720],
  [430, 932],
  [2560, 1080],
];
const points = [
  [1050, 742],
  [852, 742],
  [644, 478],
  [459, 560],
  [459, 478],
  [460, 477],
  [460, 379],
  [459, 350],
  [320, 528],
  [340, 611],
  [750, 424],
  [750, 599],
  [459, 446],
  [459, 936],
  [770, 885],
  [520, 620],
  [474, 613],
  [330, 600],
  [419, 580],
  [412, 675],
  [611, 610],
  [725, 728],
  [808, 805],
  [918, 618],
  [565, 376],
  [650, 449],
  [533, 380],
  [479, 380],
  [632, 477],
  [994, 700],
  [827, 440],
  [937, 550],
  [816, 510],
];
const sizes = process.env.ONLY
  ? process.env.ONLY.split(",").map((q) => q.split("x").map(Number))
  : process.env.FULL
    ? [...original, ...points.flatMap(([w, h]) => [-1, 0, 1].map((d) => [w + d, h + d]))]
    : original;
function inspectFilm() {
  const d = document.querySelector("dialog.director-portal[open]"),
    cells = {},
    issues = [],
    scroll = [],
    taps = [],
    boxes = [];
  const rect = (e) => e.getBoundingClientRect();
  const dim = (r) => [r.x, r.y, r.width, r.height].map(Math.round);
  const key = (e) =>
    Object.values(e.dataset).filter((s) => s.length)[0] ||
    e.getAttribute("aria-label") ||
    e.className ||
    e.textContent.slice(0, 15);
  if (!d) return { cells, issues: [["missing", "film"]], scroll };
  const width = innerWidth,
    height = innerHeight;
  const inFrame = (b) =>
    b.x >= -0.6 && b.y >= -0.6 && b.right <= width + 0.6 && b.bottom <= height + 0.6;
  const overlaps = (a, b) =>
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.1 &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.1;
  if (!d.matches(":modal") || !inFrame(rect(d)))
    issues.push(["dialog", "outside", ...dim(rect(d))]);
  if (document.documentElement.scrollWidth > width + 1) issues.push(["document", "overflow"]);
  for (const sel of [
    ".film-aperture",
    ".film-aim",
    ".film-world",
    ".film-cut",
    ".film-capture",
    ".film-settings",
    ".film-scroll",
    ".film-bar",
    ".film-monitor",
    ".film-tabs",
    ".film-left",
  ]) {
    const el = d.querySelector(sel);
    if (el?.clientWidth) cells[sel] = dim(rect(el));
  }
  const out = d.querySelector("video,img.film-still,canvas:not([hidden])");
  if (!out?.clientWidth || !out.clientHeight) issues.push(["monitor", "zero"]);
  else if (out.nodeName === "CANVAS") {
    const b = rect(out);
    if (Math.abs(b.width - (b.height * out.width) / out.height) > 2)
      issues.push(["aspect", "canvas", ...dim(b), out.width, out.height]);
    if (Math.min(b.width, b.height) < Math.min(width, height) * 0.25)
      issues.push(["monitor", "too small", ...dim(b)]);
  }
  const main = [...d.querySelectorAll(".film-left,.film-settings,.film-capture,.film-bar")]
    .filter((e) => e.clientWidth)
    .map((e) => [key(e), rect(e)]);
  for (const [k, r] of main) {
    if (!inFrame(r)) issues.push(["offscreen", k, ...dim(r)]);
    if (r.height < 40) issues.push(["tiny", k, ...dim(r)]);
    for (const [n, b] of main)
      if (k !== n && overlaps(r, b)) issues.push(["containers overlap", k, n]);
  }
  const sc = d.querySelector(".film-scroll");
  if (sc.scrollHeight > sc.clientHeight + 1)
    scroll.push(["settings", sc.scrollHeight - sc.clientHeight]);
  if (sc.clientWidth && sc.clientHeight < 73) issues.push(["short", "settings", sc.clientHeight]);
  for (const el of d.querySelectorAll("*")) {
    if (
      !el.clientWidth ||
      el.matches("svg,svg *,.lens-sample,.lens-sample *,.film-ruler i,.film-ruler b,.film-world *")
    )
      continue;
    // The readiness alert is deliberately deferred to avoid a flash on
    // fast encoders. Its visible state and cancel button have their own
    // pointer and keyboard flow in recorder-setup.cjs.
    if (el.closest(".film-arm") && getComputedStyle(el).visibility === "hidden") continue;
    const css = getComputedStyle(el),
      id = key(el),
      b = rect(el);
    if (
      el.scrollWidth > el.clientWidth + 2 &&
      !el.matches(
        ".film-ruler,.film-ruler button,.film-step,canvas,input,video,.film-world,.film-aim,.film-aperture,.film-lens",
      )
    )
      issues.push(["clip-x", id, el.scrollWidth - el.clientWidth, ...dim(b)]);
    if (
      css.overflowY === "hidden" &&
      el.scrollHeight > el.clientHeight + 2 &&
      !el.matches(".film-lens,.film-world,.film-ruler,video,.film-shots button,.film-moves button")
    )
      issues.push(["clip-y", id, el.scrollHeight - el.clientHeight, ...dim(b)]);
    const button = el.matches("button,input");
    if (
      !button &&
      !el.matches(
        ".film-bar h1,.film-identity b,.film-slider span,.film-slider output,.film-cut time,.film-monitor-foot>*,.film-title>*",
      )
    )
      continue;
    const node = el.matches("[data-node]"),
      track = el.matches("[data-seek]");
    const panel = sc.contains(el),
      s = rect(sc);
    const partial = panel && (b.bottom > s.bottom + 0.5 || b.top < s.top - 0.5);
    if (!partial && !inFrame(b)) issues.push(["outside", id, ...dim(b)]);
    if (button) {
      if (el.matches("button") && (b.width < 26.8 || b.height < 26.8) && !node)
        issues.push(["tiny control", id, ...dim(b)]);
      taps.push(el);
      if (!partial && !node && !track && !el.disabled) {
        const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        if (!el.contains(hit) && !hit?.closest(".film-toast"))
          issues.push(["hit", id, hit ? key(hit) : "-"]);
      }
    }
    if (node || track || partial) continue;
    for (const [other, o] of boxes)
      if (overlaps(o, b) && !other.contains(el) && !el.contains(other))
        issues.push(["overlap", id, key(other), ...dim(b)]);
    boxes.push([el, b]);
  }
  const start = sc.scrollTop;
  for (const el of taps)
    if (!el.disabled && sc.contains(el)) {
      const s = rect(sc);
      let b = rect(el);
      if (b.top < s.top || b.bottom > s.bottom)
        sc.scrollTop += b.top - s.top - (s.height - b.height) / 2;
      b = rect(el);
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      if (!el.contains(hit) && !hit?.closest(".film-toast"))
        issues.push(["cannot reach", key(el), hit ? key(hit) : "-"]);
    }
  sc.scrollTop = start;
  return { issues, cells, scroll };
}
function inspectBar() {
  const top = document.querySelector(".station-topbar-inner");
  const w = top.clientWidth,
    issues = [],
    cells = {},
    scroll = [];
  if (top.scrollWidth > w + 1) issues.push(["header", "overflow", w, top.scrollWidth]);
  let prev = null;
  for (const e of top.querySelectorAll("a,button")) {
    if (!e.clientWidth) continue;
    const b = e.getBoundingClientRect(),
      name = e.getAttribute("aria-label") || e.className;
    if (prev && b.x < prev.right - 0.5) issues.push(["header-overlap", name]);
    if (
      e.clientWidth + 2 < e.scrollWidth ||
      e.clientHeight + 2 < e.scrollHeight ||
      b.right > innerWidth + 0.5 ||
      b.left < -0.5
    )
      issues.push(["header-clip", name]);
    if (!e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)))
      issues.push(["header-hit", name]);
    prev = b;
  }
  return { issues, cells, scroll };
}
async function setPage(p, url, lang, v) {
  const lab = ["free", "engineering", "film", "path", "maze", "challenge"].includes(v);
  await p.goto(url + "?lang=" + lang + "&" + (lab ? "panel=" : "scene=") + v, { timeout: 90000 });
  if (lab) await p.locator(".hx-holder canvas").first().waitFor({ timeout: 65000 });
  else if (v !== "manual") await live(p, v);
  else await p.locator(".viewer .webgl canvas").first().waitFor({ timeout: 45000 });
  await p.waitForTimeout(420);
}
if (require.main === module)
  run(async (browser, url) => {
    const checks = [],
      errors = [];
    const test = (key) => !process.env.VIEWS || process.env.VIEWS.split(",").includes(key);
    const start = process.env.START || "driving";
    const dump = () => save("windows", { checks, errors });
    for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
      const p = await browser.newPage({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
      });
      const tag = lang === "en" ? "en" : "tw";
      p.on("pageerror", (e) => errors.push(e.stack?.slice(0, 550)));
      p.on("console", (e) => {
        if (e.type() === "error") errors.push(e.text().slice(0, 305));
      });
      p.setDefaultTimeout(8200);
      const tap = async (s) => {
        await p.locator(s).first().tap();
        await p.waitForTimeout(100);
      };
      const view = async (key, bar = false) => {
        if (!test(key)) return;
        await p.waitForTimeout(180);
        for (const [width, height] of sizes) {
          const id = tag + "-" + key + "-" + width + "x" + height;
          await p.setViewportSize({ width, height });
          await pause(p);
          const data = await p.evaluate(bar ? inspectBar : inspectFilm);
          if (data.issues.length && process.env.PRINT)
            console.log("FAIL", id, JSON.stringify(data.issues.slice(0, 3)).slice(0, 280));
          checks.push({ id, ...data });
          if (
            !process.env.DRY &&
            (!process.env.FULL || original.some((q) => q[0] === width && q[1] === height))
          )
            await snap(p, id);
          if (checks.length % 20 === 0) dump();
        }
        dump();
        console.log("group", tag, key, checks.length, checks.filter((c) => c.issues.length).length);
        await p.setViewportSize({ width: 1440, height: 900 });
        await pause(p);
      };
      const opt = (k) => tap('[data-option="' + k + '"]');
      const tab = (k) => tap('[data-film-tab="' + k + '"]');
      try {
        await setPage(p, url, lang, start);
        if (start !== "film") {
          await view("header", true);
          await tap(".station-film");
        }
        await p.locator("dialog[open] .film-aperture canvas").waitFor({ timeout: 30000 });
        await p.waitForTimeout(370);
        await view("frame");
        await opt("tall");
        await view("tall");
        await tap(".film-expand");
        await view("monitor");
        await tap(".film-expand");
        await opt("square");
        await view("square");
        await opt("wide");
        if (await p.locator("[data-option=inset]").isVisible()) {
          await opt("inset");
          await view("inset");
          await opt("pair");
        }
        await tab("motion");
        await tap("[data-move=bearing]");
        await view("moves");
        await tab("lens");
        await opt("distance");
        await view("lens");
        await tab("source");
        await view("live");
        await tap("[data-source=recent]");
        await view("recent");
        await tab("takes");
        await view("empty");
      } catch (e) {
        errors.push(e.stack?.slice(0, 980));
        await snap(p, tag + "-error").catch(() => {});
      }
      await p.close();
      dump();
    }
    console.log({
      states: checks.length,
      failed: checks.filter((c) => c.issues.length).length,
      errors: errors.slice(0, 2),
    });
    assert(checks.length && !errors.length && !checks.some((c) => c.issues.length));
  });
module.exports = { inspectFilm, inspectBar, setPage };
