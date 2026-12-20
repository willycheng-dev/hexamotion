// Live replay layout, using the same in-memory recording across rotations,
// narrow displays, split thresholds and panel changes.
const { run, save, snap } = require("./kit.cjs");
const { inspectPair } = require("./paired-replay.cjs");
const langs = (process.env.LOCALE || "zh-Hant,en").split(",");
const cases = new Map();
function add(w, h) {
  cases.set(w + "x" + h, { width: w, height: h });
}
function series(edges, variants) {
  for (const i of edges) for (const d of [-1, 0, 1]) variants(i + d);
}
for (const s of "280x600 320x480 320x568 360x640 375x667 375x812 390x844 393x852 412x915 430x932 448x460 504x424 568x320 600x320 640x360 653x280 740x360 812x375 844x390 896x414 915x412 932x430 600x850 768x1024 800x1280 820x1180 1024x768 1180x820 1280x800 1366x768 1440x900 1536x864 1920x1080".split(
  " ",
))
  add(...s.split("x").map(Number));
series(
  [
    270, 282, 300, 302, 308, 312, 316, 321, 347, 351, 355, 363, 378, 385, 450, 476, 490, 615, 768,
    961, 1100, 1128, 1366,
  ],
  (w) => add(w, 810),
);
series([320, 354, 384, 387, 405, 446, 464, 480, 544, 572, 650, 667, 730, 777, 820], (h) =>
  add(320, h),
);
series([239, 240, 266, 280, 308, 319, 320, 321, 322, 342, 350, 375, 386, 415, 440, 446, 498], (h) =>
  add(568, h),
);
series([447, 448, 466, 467, 480, 500, 555, 615, 720, 844], (w) => add(w, 320));
series([350, 415, 520, 640, 704], (edge) =>
  add(edge > 520 ? 1024 : 886, edge + (edge > 520 ? 141 : 98)),
);
series([580, 720, 800, 810, 830, 862, 864, 886, 900, 960], (h) => add(1440, h));
if (process.env.ONLY) {
  cases.clear();
  for (const size of process.env.ONLY.split(",")) add(...size.split("x").map(Number));
}
const report = { checks: [], errors: [], issues: [], count: cases.size };
function stage() {
  const el = (s) => document.querySelector(s);
  const rect = (n) => n.getBoundingClientRect();
  const id = (n) => n.getAttribute("aria-label") || n.className;
  const r = el(".ee-stage"),
    bay = el(".ee-engine"),
    root = el(".ab-desk");
  const visible = (n) => n?.offsetWidth && n?.offsetHeight;
  const controls = Array.from(
    document.querySelectorAll(
      ".ee-stage button,.ee-stage .hx-rail-input,.ee-engine .hx-mast button",
    ),
  ).filter(visible);
  const q = (n) => [n.left, n.top, n.width, n.height].map((v) => Math.round(v * 10) / 10);
  const limit = { left: 0, top: 0, bottom: innerHeight, right: innerWidth };
  const inside = (a, b) =>
    a.left >= b.left - 1 &&
    a.right <= b.right + 1 &&
    a.top >= b.top - 1 &&
    a.bottom <= b.bottom + 1;
  const overlap = (a, b) =>
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.2 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.2;
  const issues = [];
  for (const [i, n] of controls.entries()) {
    const a = rect(n);
    if (!inside(a, limit)) issues.push(["edge", id(n), q(a)]);
    if (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1)
      issues.push(["text", id(n), n.scrollWidth - n.clientWidth, n.scrollHeight - n.clientHeight]);
    if (!n.disabled)
      for (const f of [0.2, 0.5, 0.8]) {
        const hit = document.elementFromPoint(a.left + a.width / 2, a.top + a.height * f);
        if (!n.contains(hit)) issues.push(["blocked", id(n), q(a), hit?.className, f]);
      }
    for (const m of controls.slice(i + 1))
      if (overlap(a, rect(m))) issues.push(["overlap", id(n), id(m)]);
  }
  const c = el(".ee-stage .hx-render");
  const frame = rect(c),
    view = rect(c.querySelector("canvas"));
  if (
    !(
      view.height >= 45 &&
      view.width >= 120 &&
      Math.abs(view.height - frame.height) < 1 &&
      Math.abs(view.width - frame.width) < 1
    )
  )
    issues.push(["canvas", q(frame), q(view)]);
  const offset = el(".ab-offset");
  if (visible(offset) && overlap(rect(offset), rect(el(".ee-stage .hx-viewset"))))
    issues.push(["delta"]);
  return {
    dock: bay.dataset.setup,
    controls: controls.length,
    frame: q(frame),
    area: q(rect(r)),
    size: [root.clientWidth, root.clientHeight],
    issues: issues.slice(0, 8),
  };
}
run(async (b, url) => {
  report.version = b.version();
  for (const lang of langs) {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    p.setDefaultTimeout(7000);
    const wait = (n) => p.waitForTimeout(n),
      tap = async (s) => {
        await p.locator(s).first().tap();
        await wait(182);
      };
    p.on("pageerror", (e) => report.errors.push([lang, e.message.slice(0, 199)]));
    let shot = 0;
    const sample = async (label, field) => {
      const [a, b] = await Promise.all([p.evaluate(inspectPair), p.evaluate(stage)]);
      const issues = [...a.issues, ...b.issues];
      if (
        a.scroll > 1 ||
        a.visible !== 12 ||
        a.field !== field ||
        !a.ghost ||
        a.A !== 0 ||
        Math.abs(a.end - a.B) > 0.01 ||
        a.grab
      )
        issues.push(["state", a.visible, a.scroll, a.field, a.ghost, a.A, a.end, a.B]);
      const row = { lang, label, field, rail: a.rail, tray: a.r, short: a.minControl, ...b };
      report.checks.push(row);
      if (issues.length) {
        report.issues.push([lang, label, field, issues]);
        if (shot < 8) await snap(p, lang + "-" + label + "-" + field + "-issue-" + shot++);
      }
    };
    try {
      await p.goto(url + "?panel=engineering&lang=" + lang, { timeout: 60000 });
      await p.locator(".ee-grid[data-ready=true] .hx-holder canvas").waitFor({ timeout: 44000 });
      await wait(1040);
      if (await p.locator(".boot-step").first().isVisible()) await tap(".boot-step");
      await tap('[data-page="tasks"]');
      await tap('.ee-tasks [data-command="tracking"]');
      await wait(1630);
      await tap(".hx-speed");
      await tap('[data-review="buffer"]');
      const range = p.locator(".ee-view .hx-rail-input");
      await range.press("Home");
      await wait(88);
      await tap("[data-pair=pin]");
      await range.press("End");
      await wait(97);
      let i = 0;
      const tabs = ["length", "pose", "force"];
      for (const [label, size] of cases) {
        await p.setViewportSize(size);
        await wait(200);
        await p.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
            ),
        );
        const field = tabs[i % tabs.length];
        await tap("[data-compare=" + field + "]");
        await sample(label, field);
        if (++i % 12 === 0) {
          console.log(lang, i, cases.size, report.issues.length);
          save("grid-pair", report);
        }
      }
    } catch (e) {
      report.errors.push([lang, String(e).slice(0, 325)]);
      await snap(p, lang + "-error").catch(() => {});
    } finally {
      await p.close();
      save("grid-pair", report);
    }
  }
  console.log(
    report.checks.length,
    "checked",
    report.issues.length,
    "issues",
    JSON.stringify(report.issues.slice(0, 2)).slice(0, 344),
    JSON.stringify(report.errors).slice(0, 280),
  );
  if (report.errors.length || report.issues.length) process.exitCode = 1;
}).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
