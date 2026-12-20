const { run, snap, save } = require("./kit.cjs");
const { samples, sizes } = require("./playroom.cjs");
const assert = require("node:assert/strict");
const extra = [
  [320, 568],
  [280, 490],
  [480, 320],
  [667, 375],
  [812, 375],
  [740, 360],
  [1280, 600],
  [834, 1194],
  [1680, 1050],
  [3840, 2160],
  [393, 852],
  [1440, 1080],
  [1024, 1366],
  [915, 689],
  [1820, 836],
  [1320, 780],
  [1920, 1200],
  [1280, 1024],
];
const before = [
  [460, 374],
  [464, 374],
  [480, 379],
  [400, 400],
  [470, 335],
  [484, 541],
  [550, 348],
  [554, 328],
  [560, 566],
  [473, 616],
  [474, 320],
  [530, 350],
  [495, 520],
  [720, 540],
  [1200, 776],
  [1400, 854],
  [1400, 1011],
  [1580, 1226],
  [1120, 708],
  [1280, 904],
  [1215, 917],
  [1294, 842],
  [1111, 661],
  [1129, 634],
  [1130, 657],
  [1131, 660],
  [570, 620],
  [512, 499],
  [515, 646],
  [504, 638],
  [380, 799],
  [432, 749],
  [288, 633],
  [800, 920],
  [810, 882],
  [460, 615],
  [1095, 600],
  [1650, 815],
  [1280, 651],
  [1280, 700],
  [1280, 701],
  [940, 661],
  [912, 804],
  [420, 800],
  [1450, 769],
];
const dimensions = [
  ...sizes,
  ...extra,
  ...before.flatMap(([w, h]) => [-1, 0, 1].map((j) => [w + j, h + j])),
].filter((v, i, a) => a.findIndex((q) => q.join() === v.join()) === i);
function inspect() {
  const issues = [],
    scroll = [],
    all = [],
    W = innerWidth,
    H = innerHeight;
  const rect = (o) => [o.x, o.y, o.width, o.height].map(Math.round);
  const tag = (e) =>
    e.dataset?.pane ??
    e.dataset?.page ??
    e.dataset?.knob ??
    e.dataset?.switchPanel ??
    e.dataset?.pick ??
    e.dataset?.op ??
    e.getAttribute("aria-label") ??
    e.getAttribute("class") ??
    e.textContent.trim().slice(0, 16);
  const hit = (a, b) =>
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.4 &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.4;
  const pg = document.documentElement;
  if (pg.scrollWidth > W + 1 || pg.scrollHeight > H + 1)
    issues.push(["page", pg.scrollWidth, pg.scrollHeight]);
  const cells = {};
  for (const sel of [
    ".ee-grid",
    ".ee-drives",
    ".ee-monitors",
    ".ee-stage",
    ".hx-render",
    ".hx-holder canvas",
    ".ee-signals",
    ".scope-plot",
  ]) {
    const el = document.querySelector(sel);
    if (el && el.clientWidth > 0) cells[sel] = rect(el.getBoundingClientRect());
  }
  const node = document.querySelector(".ee-engine");
  if (!node) return { W, H, cells, scroll, issues: [["missing", "engineering"]] };
  const type = [node.dataset.setup, node.dataset.dock, node.dataset.command, node.dataset.display];
  if (
    node.dataset.focus !== "signal" &&
    (!cells[".hx-holder canvas"] ||
      cells[".hx-holder canvas"][3] < 106 ||
      cells[".hx-holder canvas"][2] < 217)
  )
    issues.push(["render", cells[".hx-holder canvas"]]);
  const rack = document.querySelector(".ee-drives .ee-rack");
  if (rack?.offsetWidth && ["pose", "actuators"].includes(rack.dataset.pane)) {
    const target = rack.clientWidth >= 566 || rack.clientHeight >= 496 ? 6 : 3;
    const axes = [...rack.querySelectorAll(".ee-dial")].filter((item) => item.offsetWidth).length;
    if (axes !== target) issues.push(["axes", axes, target]);
  }
  const sheet = document.querySelector(".ee-terminal,.console-fly,.ee-dialog");
  const queries =
    ".station-topbar button,.station-tabs a,.station-language,.station-brand,.ee-engine :is(button,input,.ee-setting label,.leg-drawing>svg,.leg-drawing>div,.ee-entry em,.ee-actual,.ee-boundary b,.ee-xyz>div,.ee-caption,.ee-advice,.ee-watch,.hx-led,.ee-region-tip,.ee-readouts>div,.scope-plot,.scope-live,.ee-probes,.ee-motor-head span,.ee-legend,.ee-tally,.ee-horizon,.ee-flight-side span,.ee-flight-side b,.ee-flight-map svg[role],.hx-map,.hx-tag small,.hx-tag b,.scrub-value small,.bench-scrub label,.ee-data-list dt,.ee-data-list dd,.ee-scroll,.ee-replay,.ee-tabs,.ee-slot)";
  for (const item of document.querySelectorAll(queries)) {
    const r = item.getBoundingClientRect();
    if (!r.width || getComputedStyle(item).visibility === "hidden") continue;
    const name = tag(item),
      id = [name, ...rect(r)];
    const par = item.closest(
      ".ee-rack,.hx-screen,.station-topbar,.hx-mast,.ee-signals,.ee-terminal",
    );
    const pr = par?.getBoundingClientRect();
    const sc = item.closest(".ee-scroll"),
      sr = sc?.getBoundingClientRect();
    const partial = sr && (r.top < sr.top - 1 || r.bottom > sr.bottom + 1);
    if (sc === item) {
      const diff = item.scrollHeight - item.clientHeight;
      if (diff > 1) {
        const cls = tag(item.parentElement);
        scroll.push([cls, diff]);
        if (["pose", "actuators", "overview"].includes(item.parentElement.dataset.pane))
          issues.push(["body-scroll", cls, diff]);
      }
    }
    if (r.x < -0.8 || r.right > W + 0.8 || (!sc && (r.y < -0.8 || r.bottom > H + 0.8)))
      issues.push(["outside", ...id]);
    if (
      !item.matches("input,svg") &&
      (item.scrollWidth > item.clientWidth + 2 ||
        (!item.matches(".ee-scroll,.ee-slot") && item.scrollHeight > item.clientHeight + 2))
    )
      issues.push(["clip", ...id, item.scrollWidth, item.scrollHeight]);
    if (
      pr &&
      (r.left < pr.left - 1.2 ||
        r.right > pr.right + 1.2 ||
        (!sc && (r.top < pr.top - 1.2 || r.bottom > pr.bottom + 1.2)))
    )
      issues.push(["beyond", ...id, tag(par)]);
    if (partial) continue;
    if (item.matches("input,button,a") && !sheet) {
      const target = document.elementFromPoint(r.x + r.width * 0.5, r.y + r.height * 0.5);
      if (target && !item.contains(target) && !item.disabled)
        issues.push(["hit", name, tag(target)]);
      if (!item.matches("input") && Math.min(r.width, r.height) < 26.7)
        issues.push(["tiny", ...id]);
    }
    if (item.matches(".ee-scroll,.ee-slot,.ee-tabs")) continue;
    for (const [prev, z] of all) {
      if (hit(r, z) && !prev.contains(item) && !item.contains(prev))
        issues.push(["overlap", name, tag(prev)]);
    }
    all.push([item, r]);
  }
  return { W, H, type, cells, scroll, issues };
}
const pause = (p) =>
  p.evaluate(
    () =>
      new Promise((ok) =>
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok))),
      ),
  );
module.exports = { inspect, dimensions, pause };
if (require.main === module)
  run(async (browser, url) => {
    const checks = [],
      errors = [];
    const targets = process.env.ONLY
      ? process.env.ONLY.split(",").map((k) => k.split("x").map(Number))
      : process.env.FULL
        ? dimensions
        : samples;
    for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
      const p = await browser.newPage({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        isMobile: !process.env.DESKTOP,
        hasTouch: !process.env.DESKTOP,
      });
      p.on("pageerror", (e) => errors.push(e.stack?.slice(0, 430)));
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text().slice(0, 440));
      });
      p.setDefaultTimeout(6500);
      try {
        await p.goto(url + "?lang=" + lang + "&panel=engineering", { timeout: 60000 });
        await p.locator(".ee-grid[data-ready=true] .hx-holder canvas").waitFor({ timeout: 30000 });
        await p.waitForTimeout(970);
        for (const variant of (process.env.PANES || "pose").split(",")) {
          const [panel, pick] = variant.split(".");
          await p.setViewportSize({ width: 1440, height: 900 });
          if (["ball", "overview", "physics", "inspector"].includes(panel))
            await p.locator('[data-page="pose"]').click();
          await p.locator('[data-page="' + panel + '"]').click();
          await p.waitForTimeout(175);
          if (["ball", "overview", "physics", "inspector"].includes(panel)) {
            await p.setViewportSize({ width: 844, height: 390 });
            await p.locator('.ee-nav [data-switch-panel="readings"]').click();
          } else if (panel !== "pose") {
            await p.setViewportSize({ width: 844, height: 390 });
            await p.locator('.ee-nav [data-switch-panel="inputs"]').click();
          }
          if (pick) {
            const sel = '[data-pane="' + panel + '"] .ee-subgroup [data-pick="' + pick + '"]';
            await p.locator(sel).click();
            await pause(p);
          }
          for (const [width, height] of targets) {
            await p.setViewportSize({ width, height });
            await pause(p);
            const v = await p.evaluate(inspect);
            const id = (lang === "en" ? "en" : "tw") + "-" + variant + "-" + width + "x" + height;
            checks.push({ id, ...v });
            if (v.issues.length && process.env.PRINT)
              console.log("FAILED", id, JSON.stringify(v.issues).slice(0, 150));
            if (
              !process.env.DRY &&
              (!process.env.FULL || samples.some((q) => q[0] === width && q[1] === height))
            ) {
              await p.waitForTimeout(130);
              await snap(p, id);
            }
            if (checks.length % 20 === 0) save("workspace", { checks, errors });
          }
          save("workspace", { checks, errors });
          console.log(variant, lang, checks.length, checks.filter((c) => c.issues.length).length);
        }
      } catch (e) {
        errors.push(e.stack?.slice(0, 420));
        await snap(p, "error-" + lang);
      }
      await p.close();
      save("workspace", { checks, errors });
      if (errors.length) console.log(errors.slice(0, 3));
    }
    const fails = checks.filter((q) => q.issues.length);
    console.log({ states: checks.length, failed: fails.length });
    if (fails.length) console.log(fails[0].id, fails[0].issues.slice(0, 7));
    assert(!fails.length && !errors.length);
  });
