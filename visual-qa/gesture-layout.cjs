const assert = require("node:assert/strict");
const { run, live, save, snap } = require("./kit.cjs");

function measure() {
  const issues = [];
  const box = (e) => {
    const { x, y, width, height } = e.getBoundingClientRect();
    return [x, y, width, height].map(Math.round);
  };
  const one = (s) => document.querySelector(s);
  const visible = (e) =>
    e && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().width > 0;
  const dialog = one("dialog[open]");
  const frame = dialog || one(".workspace");
  const keyOf = (e) => e.getAttribute("class") || e.textContent.slice(0, 30);
  const controls = [
    ".lesson-surface",
    ".lesson-output",
    ".lesson-text",
    ".gesture-lesson header",
    ".gesture-lesson button",
    ".gesture-lesson",
    ".feedback-head",
    ".precision-toggle",
    ".feedback-icon",
    ".feedback-reset",
    ".instrument-face",
    ".instrument-zone",
    ".scene-feedback",
    ".gesture-values",
    ".gesture-values span",
    ".feedback-head h3",
  ];
  const measurements = {};
  if (one(".lesson-surface")) {
    const viewport = one(".lesson-surface").getBoundingClientRect();
    for (const circle of frame.querySelectorAll('.lesson-probe circle[r="14"]')) {
      if (+getComputedStyle(circle.closest("g").parentNode).opacity === 0) continue;
      const r = circle.getBoundingClientRect();
      if (
        Math.min(
          r.top - viewport.top,
          viewport.bottom - r.bottom,
          r.left - viewport.left,
          viewport.right - r.right,
        ) < 0.5
      )
        issues.push(["clipped lesson contact", box(circle), box(one(".lesson-surface"))]);
    }
  }
  for (let e of frame.querySelectorAll(controls.join(","))) {
    if (!visible(e)) continue;
    const key = keyOf(e);
    const r = e.getBoundingClientRect();
    measurements[key] = box(e);
    if (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 2)
      issues.push([key, "overflow", box(e), e.scrollWidth, e.scrollHeight]);
    if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5)
      issues.push([key, "outside viewport", box(e)]);
    if (e.matches("button, .instrument-zone") && !e.disabled) {
      const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      if (!hit || !e.contains(hit)) issues.push([key, "blocked", box(e), hit?.nodeName]);
    }
  }
  for (let [a, b] of dialog
    ? [
        [".lesson-text", ".lesson-surface"],
        [".lesson-text", ".lesson-output"],
        [".lesson-text", "dialog .mobile-dock"],
        [".gesture-lesson header", ".lesson-surface"],
        [
          ".gesture-lesson header button:nth-child(2)",
          ".gesture-lesson header button:nth-child(3)",
        ],
      ]
    : [
        [".gesture-values", ".world-broadcast"],
        [".gesture-values", ".mobile-readback"],
        [".gesture-values", ".seismic-trace"],
        [".feedback-head h3", ".precision-toggle"],
        [".precision-toggle", ".feedback-icon"],
        [".instrument-face", ".precision-toggle"],
        [".instrument-face", ".feedback-icon"],
        [".world-data", ".scene-feedback"],
        [".viewer", ".scene-feedback"],
      ]) {
    const first = one(a),
      second = one(b);
    if (
      !visible(first) ||
      !visible(second) ||
      +getComputedStyle(first).opacity === 0 ||
      +getComputedStyle(second).opacity === 0
    )
      continue;
    const r = first.getBoundingClientRect(),
      s = second.getBoundingClientRect();
    if (
      Math.min(r.right, s.right) - Math.max(r.left, s.left) > 2 &&
      Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 2
    )
      issues.push([a, b, "overlap", box(first), box(second)]);
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) issues.push(["document width"]);
  return { dimensions: [innerWidth, innerHeight], issues, measurements };
}
run(async (b, base) => {
  const errors = [],
    issues = [],
    cases = {};
  const persist = () => save("gesture-layout", { errors, issues, cases });
  for (const [lang, id] of [
    ["zh-Hant", "seismic"],
    ["en", "driving"],
  ]) {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    });
    const cdp = await p.context().newCDPSession(p);
    const send = (name, ...points) =>
      cdp.send("Input.dispatchTouchEvent", { type: "touch" + name, touchPoints: points });
    p.setDefaultTimeout(10500);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto((process.env.QA_LIVE || base) + "?scene=" + id + "&lang=" + lang, {
      timeout: 65000,
    });
    await live(p, id);
    await p.waitForTimeout(450);
    const sizes = [
      [320, 568],
      [360, 740],
      [375, 667],
      [390, 844],
      [412, 915],
      [699, 980],
      [700, 980],
      [768, 1024],
      [1024, 1366],
      [480, 320],
      [568, 320],
      [667, 375],
      [680, 380],
      [700, 390],
      [760, 385],
      [844, 390],
      [896, 414],
      [932, 430],
      [1024, 650],
      [1024, 651],
      [1180, 820],
    ];
    const resize = async (w, h) => {
      await p.setViewportSize({ width: w, height: h });
      await p.waitForTimeout(240);
    };
    const audit = async (name, photo = false) => {
      const key = "gestures-" + lang + "-" + name;
      const result = (cases[key] = await p.evaluate(measure));
      if (result.issues.length) {
        issues.push(key);
        console.log(key, JSON.stringify(result.issues.slice(0, 4)));
      }
      if (photo || result.issues.length) await snap(p, key);
      persist();
    };
    await p.locator(".feedback-icon").tap();
    await p.locator(".gesture-lesson header button:nth-child(2)").tap();
    for (let [w, h] of sizes) {
      await resize(w, h);
      await audit(w + "x" + h + "-demo", [320, 390, 568, 844, 768].includes(w));
    }
    await p.locator(".sheet-heading .icon-btn").click();
    await p.locator(".studio-dialog").waitFor({ state: "detached" });

    for (let [w, h] of sizes) {
      await resize(w, h);
      const key = w + "x" + h;
      const r = await p.locator(".world-window").boundingBox();
      const point = (x, y) => ({ x: r.x + r.width * x, y: r.y + r.height * y, id: 1 });
      await send("Start", point(0.58, 0.16));
      await send("Move", point(0.27, 0.42));
      await p.waitForTimeout(130);
      await audit(key + "-input", [320, 390, 568, 844, 768].includes(w));
      await send("Cancel");
      await p.locator(".feedback-reset").tap();
      const toggle = p.locator(".precision-toggle");
      await toggle.tap();
      await p.waitForTimeout(300);
      await audit(key + "-instrument", [320, 390, 568, 844, 768].includes(w));
      await toggle.tap();
      await p.waitForTimeout(100);
    }
    await p.close();
  }
  console.log(
    Object.keys(cases).length,
    "cases",
    issues.length,
    "outliers",
    errors.length,
    "errors",
  );
  assert.deepEqual(issues, []);
  assert.deepEqual(errors, []);
});
