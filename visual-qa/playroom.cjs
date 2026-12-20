const { run, snap, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const samples = [
  [1440, 900],
  [390, 844],
  [844, 390],
  [320, 480],
  [568, 320],
  [768, 1024],
  [1024, 768],
  [640, 360],
  [360, 640],
  [375, 667],
  [1280, 720],
  [1366, 768],
  [280, 600],
  [915, 412],
  [820, 1180],
];
const sizes = [
  ...samples,
  ...require("./commands.cjs").sizes,
  ...[
    ...[344, 368, 382, 430, 540].flatMap((w) => [-1, 0, 1].map((n) => [w + 16 + n, 752 + n])),
    [1600, 960],
    [1920, 1080],
    [2560, 1440],
    [980, 670],
    [992, 669],
    [768, 680],
    [576, 720],
    [640, 480],
    [428, 926],
    [320, 568],
    [412, 870],
    [825, 1180],
    [959, 750],
    [960, 749],
    [961, 751],
    [601, 601],
    [635, 645],
    [639, 641],
    [1099, 695],
    [1100, 694],
    [1101, 696],
    [811, 651],
    [568, 321],
    [574, 479],
    [575, 480],
    [576, 481],
    [577, 479],
    [431, 615],
    [766, 605],
    [767, 604],
    [955, 759],
    [973, 737],
    [1023, 768],
    [545, 838],
    [600, 900],
    [595, 746],
    [490, 775],
    [437, 778],
    [510, 812],
    [920, 920],
    [1280, 800],
    [1368, 912],
    [1441, 822],
    [1280, 660],
    [370, 649],
    [369, 650],
    [371, 651],
    [733, 391],
    [744, 1133],
    [865, 704],
    [913, 652],
    [560, 847],
    [571, 849],
    [572, 848],
    [572, 650],
    [333, 567],
    [351, 552],
    [367, 627],
    [399, 739],
    [388, 668],
    [570, 470],
  ],
].filter((v, i, a) => a.findIndex((q) => q.join() === v.join()) === i);
function inspect() {
  const issues = [],
    W = innerWidth,
    H = innerHeight;
  const names = (el) =>
    el.dataset.piece ??
    el.dataset.game ??
    el.getAttribute("aria-label") ??
    el.getAttribute("class") ??
    el.textContent.trim().slice(0, 14);
  const rect = (r) => [r.x, r.y, r.width, r.height].map(Math.round);
  const intersects = (a, b) =>
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1 &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1;
  const page = document.documentElement;
  if (page.scrollWidth > W + 1 || page.scrollHeight > H + 1)
    issues.push(["scroll", page.scrollWidth, page.scrollHeight]);
  const tray = document.querySelector(".hx-tray-page");
  const all = [],
    buttons = [];
  if (tray?.clientHeight && tray.scrollHeight > tray.clientHeight + 1)
    issues.push(["scroll-tray", tray.scrollHeight - tray.clientHeight]);
  for (const item of document.querySelectorAll(
    ".station-topbar button,.station-tabs a,.station-brand,.station-language,.hx-bench :is(button,input,.hx-led,.hx-ident,.hx-hint span,.hx-review span,.hx-plate-label>span,.hx-read-ball,.hx-levels,.hx-tag,.hx-rule-card>div,.hx-mat-title>span,.hx-briefing p,.hx-checkpoints,.hx-prize,.hx-time,.hx-route-note,.hx-grab-note,.hx-status>div,.hx-little-title,.hx-legend,.hx-score-tick,.hx-map,.hx-tip)",
  )) {
    const r = item.getBoundingClientRect();
    if (!r.width || getComputedStyle(item).visibility === "hidden") continue;
    const name = names(item),
      id = [name, ...rect(r)];
    if (r.left < -0.6 || r.right > W + 0.6 || r.top < -0.6 || r.bottom > H + 0.6)
      issues.push(["outside", ...id]);
    if (
      !item.matches("svg,input,.hx-tray-page") &&
      (item.scrollWidth > item.clientWidth + 2 || item.scrollHeight > item.clientHeight + 2)
    )
      issues.push(["clip", ...id, item.scrollWidth, item.scrollHeight]);
    const par = item.closest(".hx-tray,.hx-screen,.station-topbar,.hx-mast");
    const pr = par?.getBoundingClientRect();
    if (
      pr &&
      (r.left < pr.left - 1.2 ||
        r.right > pr.right + 1.2 ||
        r.top < pr.top - 1.2 ||
        r.bottom > pr.bottom + 1.2)
    )
      issues.push(["beyond", ...id, names(par)]);
    if (item.matches("button,input,a")) {
      buttons.push([name, ...rect(r)]);
      if (item.matches("button,a") && Math.min(r.width, r.height) < 32.8)
        issues.push(["tiny", ...id]);
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!item.disabled && hit && !item.contains(hit)) issues.push(["hidden", ...id, names(hit)]);
    }
    for (const [older, z] of all)
      if (intersects(r, z) && !older.contains(item) && !item.contains(older))
        issues.push(["overlap", name, names(older)]);
    all.push([item, r]);
  }
  const cells = Object.fromEntries(
    [
      ".hx-screen",
      ".hx-render",
      ".hx-holder canvas",
      ".hx-tray",
      ".hx-tray-body",
      ".hx-surface",
      ".hx-review",
      ".hx-hint",
    ]
      .map((k) => [k, document.querySelector(k)])
      .filter(([, el]) => el)
      .map(([k, el]) => [k, rect(el.getBoundingClientRect())]),
  );
  const cv = cells[".hx-holder canvas"];
  if (!cv || cv[3] < 116 || cv[2] < 196) issues.push(["canvas", cv]);
  return { W, H, issues, cells, buttons };
}
module.exports = { sizes, samples, inspect };
if (require.main === module)
  run(async (browser, url) => {
    const checks = [],
      errors = [];
    let targets = process.env.FULL ? sizes : samples;
    if (process.env.ONLY)
      targets = process.env.ONLY.split(",").map((pair) => pair.split("x").map(Number));
    const fields = (process.env.PANEL || "free,path,maze,challenge").split(",");
    const langs = (process.env.LOCALE || "zh-Hant,en").split(",");
    try {
      for (const lang of langs) {
        const p = await browser.newPage({
          viewport: { width: 1440, height: 900 },
          isMobile: true,
          hasTouch: true,
          deviceScaleFactor: 1,
        });
        p.setDefaultTimeout(6500);
        p.on("pageerror", (e) => errors.push(String(e.stack || e.message).slice(0, 600)));
        p.on("console", (m) => {
          if (m.type() === "error") errors.push(m.text().slice(0, 445));
        });
        const tap = (sel) => p.locator(sel).first().tap();
        await p.goto(url + "?lang=" + lang + "&panel=" + fields[0], { timeout: 50000 });
        await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 60000 });
        await p.locator(".hx-holder canvas").waitFor({ timeout: 20000 });
        await p.waitForTimeout(810);
        for (const panel of fields) {
          if (panel !== fields[0]) {
            if (await p.locator(".hx-mode-menu").isVisible()) await tap(".hx-mode-menu");
            await tap('[data-game="' + panel + '"]:visible');
          }
          await p.locator('.hx-tray[data-task="' + panel + '"]').waitFor();
          await p.waitForTimeout(760);
          for (const [width, height] of targets) {
            await p.setViewportSize({ width, height });
            await p.evaluate(
              () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))),
            );
            const f = await p.evaluate(inspect);
            const id = [lang === "en" ? "en" : "tw", panel, width + "x" + height].join("-");
            checks.push({ id, ...f });
            if (f.issues.length && process.env.PRINT)
              console.log("FAILED", id, JSON.stringify(f.issues).slice(0, 170));
            if (
              !process.env.DRY &&
              (!process.env.FULL || samples.some((v) => v[0] === width && v[1] === height))
            ) {
              await p.waitForTimeout(130);
              await snap(p, id);
            }
          }
          console.log(panel, lang, checks.length, checks.filter((q) => q.issues.length).length);
          save("playroom", { checks, errors });
        }
        await p.close();
      }
    } finally {
      save("playroom", { checks, errors });
      console.log(errors.slice(0, 3));
    }
    const fails = checks.filter((q) => q.issues.length);
    console.log({ states: checks.length, failed: fails.length });
    if (fails.length) console.log(fails[0].id, fails[0].issues.slice(0, 6));
    assert(!fails.length && !errors.length);
  });
