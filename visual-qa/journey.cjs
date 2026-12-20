const { run, snap, save, out } = require("./kit.cjs");
const fs = require("node:fs"),
  path = require("node:path");
const assert = require("node:assert/strict");
const { inspect, pause } = require("./workspace.cjs");
const { createHash } = require("node:crypto");
const retained = new Set();
const choices = [
  [1440, 900],
  [390, 844],
  [844, 390],
  [320, 480],
  [768, 1024],
  [568, 320],
  [1366, 768],
  [280, 600],
  [1024, 768],
  [820, 1180],
];
const list = process.env.ONLY
  ? process.env.ONLY.split(",").map((k) => k.split("x").map(Number))
  : choices;
function controls(p, w, h, touch, tc, id, log) {
  const wait = (n) => p.waitForTimeout(n);
  const loc = (k) => p.locator(k).first();
  const visible = (k) => loc(k).isVisible();
  const status = () =>
    p.evaluate(() => {
      const deck = document.querySelector(".ee-engine"),
        screen = document.querySelector(".ee-stage .hx-render");
      if (!deck) return {};
      const result = { ...deck.dataset, ...screen?.dataset };
      for (let key of ["target", "pose"]) result[key] = result[key].split(",").map(Number);
      return result;
    });
  const until = (k, v, n = 5300) =>
    p.waitForFunction(
      ([key, value]) =>
        [document.querySelector(".ee-engine"), document.querySelector(".ee-stage .hx-render")].some(
          (e) => e?.dataset[key] === value,
        ),
      [k, String(v)],
      { timeout: n },
    );
  const box = (k) => loc(k).boundingBox();
  const xy = async (k, a = 0.5, b = 0.5) => {
    const pos = await box(k);
    assert(pos && pos.height > 0 && pos.width > 0, "Not visible: " + k);
    return [pos.x + a * pos.width, pos.y + b * pos.height];
  };
  const event = (type, ...points) =>
    tc.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], i) => ({ x, y, id: i })),
    });
  const down = async (x, y) =>
    touch ? event("touchStart", [x, y]) : (await p.mouse.move(x, y), p.mouse.down());
  const up = () => (touch ? event("touchEnd") : p.mouse.up());
  const move = (x, y) => (touch ? event("touchMove", [x, y]) : p.mouse.move(x, y));
  const drag = async (k, from, to, n = 6, ms = 20, hold = false) => {
    const a = await xy(k, ...from),
      b = await xy(k, ...to);
    await down(...a);
    for (let i = 1; i <= n; i++) {
      await move(...a.map((v, j) => v + ((b[j] - v) * i) / n));
      if (ms) await wait(ms);
    }
    if (!hold) await up();
  };
  const tap = async (k, settle = 72) => {
    log.action = k;
    if (process.env.VERBOSE) console.log(id, k);
    if (touch) await loc(k).tap();
    else await loc(k).click();
    if (settle) await wait(settle);
  };
  const enter = async (k, v) => {
    log.action = k;
    await loc(k).fill(String(v));
    await loc(k).press("Enter");
    await wait(100);
  };
  const close = async () => {
    await p.keyboard.press("Escape");
    await wait(95);
  };
  const action = async (key) => {
    const direct = '.ee-nav [data-dialog="' + key + '"]';
    if (await visible(direct)) return tap(direct);
    await tap(".ee-switcher");
    await tap('.ee-layout-settings [data-dialog="' + key + '"]');
  };
  const slot = async (name, again = false) => {
    const selector = { inputs: ".ee-drives", readings: ".ee-monitors", signal: ".ee-signals" }[
      name
    ];
    if (!again && (await visible(selector))) return;
    const item = '[data-switch-panel="' + name + '"]';
    if (await visible(".ee-nav " + item)) await tap(".ee-nav " + item);
    else {
      await tap(".ee-switcher");
      await tap(".ee-layout-settings " + item);
    }
    await loc(selector).waitFor();
    await pause(p);
  };
  const tab = async (key) => {
    await slot(["physics", "inspector", "ball", "overview"].includes(key) ? "readings" : "inputs");
    await tap('[data-page="' + key + '"]', 105);
    await loc('[data-pane="' + key + '"]').waitFor();
  };
  const section = async (parent, key) => {
    const button = '[data-pane="' + parent + '"] [data-pick="' + key + '"]:visible';
    if (await visible(button)) await tap(button);
    assert(
      await visible('[data-pane="' + parent + '"] [data-zone="' + key + '"]'),
      [parent, key].join(":"),
    );
  };
  const capture = async (
    key,
    { sleep = 195, photo = false, measure = true, check = inspect } = {},
  ) => {
    await wait(sleep);
    const snapId = id + "-" + key,
      now = await status();
    const test = measure ? await p.evaluate(check) : { issues: [] };
    const { issues = [], cells = {} } = test;
    if (issues.length) log.issues.push({ name: snapId, issues });
    log.steps.push({ name: snapId, ...now, cells });
    if (photo || !process.env.DRY) await snap(p, snapId);
    log.dump();
    return now;
  };
  const download = async (k, label) => {
    const [file] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), tap(k)]);
    const name = id + "-" + label + "-" + file.suggestedFilename();
    const ext = path.extname(name).toLowerCase(),
      key = [label, ext, w < h ? "tall" : "wide"].join("|");
    // The optional sampler keeps the first binary download per flow, file
    // format and orientation. Later bytes are still read and verified before
    // the normal Playwright context close frees its own temporary files.
    const policy = process.env.QA_EVIDENCE;
    const keep =
      policy === "digest"
        ? ext === ".json" // Each experiment is re-imported as a real named file.
        : policy !== "sample" ||
          ![".png", ".mp4", ".webm", ".pdf"].includes(ext) ||
          !retained.has(key);
    const dest = keep ? path.join(out, name) : await file.path();
    if (keep) await file.saveAs(dest);
    const bytes = fs.readFileSync(dest);
    if (keep) retained.add(key);
    log.files.push({
      name,
      bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      retained: keep,
    });
    return { bytes, name, dest };
  };
  return {
    p,
    id,
    w,
    h,
    tc,
    touch,
    log,
    loc,
    wait,
    visible,
    box,
    xy,
    event,
    down,
    up,
    move,
    drag,
    tap,
    enter,
    close,
    slot,
    tab,
    section,
    capture,
    download,
    status,
    until,
    action,
  };
}
function journey(
  name,
  check,
  {
    panel = "engineering",
    ready = ".ee-grid[data-ready=true] .hx-holder canvas",
    locales = "zh-Hant",
  } = {},
) {
  const log = { steps: [], issues: [], errors: [], files: [], action: "entry" };
  log.dump = () => save(name, log);
  return run(async (browser, url) => {
    for (const lang of (process.env.LOCALE || locales).split(",")) {
      for (const [width, height] of list) {
        const touch = process.env.DESKTOP
          ? false
          : process.env.TOUCH || !(width >= 1100 && width > height);
        const id = (lang === "en" ? "en" : "tw") + "-" + width + "x" + height;
        const p = await browser.newPage({
          viewport: { width, height },
          deviceScaleFactor: 1,
          isMobile: !!touch,
          hasTouch: !!touch,
          acceptDownloads: true,
        });
        p.on("pageerror", (e) => log.errors.push(id + " " + e.stack?.slice(0, 350)));
        p.on("console", (m) => {
          if (m.type() === "error") log.errors.push(id + " " + m.text().slice(0, 380));
        });
        p.setDefaultTimeout(6700);
        const tc = await p.context().newCDPSession(p);
        try {
          await p.goto(url + "?lang=" + lang + "&panel=" + panel, { timeout: 60000 });
          await p.locator(ready).first().waitFor({ timeout: 45000 });
          await p.waitForTimeout(810);
          log.action = "entry";
          await check(controls(p, width, height, touch, tc, id, log), lang, url);
          console.log("OK", id, log.steps.length, log.issues.length);
        } catch (e) {
          const error = id + " " + log.action + " " + e.stack?.slice(0, 900);
          log.errors.push(error);
          console.log("FAILED", error);
          await snap(p, id + "-error").catch(() => {});
        } finally {
          await p.close();
          log.dump();
        }
      }
    }
    console.log({
      steps: log.steps.length,
      issues: log.issues.length,
      errors: log.errors.length,
      files: log.files.length,
    });
    if (log.issues.length) console.log(log.issues[0].name, log.issues[0].issues.slice(0, 4));
    assert(!log.errors.length && !log.issues.length);
  });
}
module.exports = { journey, controls };
