// Exercise the expanded rig itself, including the responsive camera controls
// that cannot be reached by looking only at the desktop side-by-side view.
const { run, live, snap, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const report = { checks: [], errors: [], issues: [] };
const thresholds = [260, 274, 325, 345, 360, 455, 524, 700];
const samples = [
  [280, 600],
  [320, 480],
  [390, 844],
  [568, 320],
  [844, 390],
  [768, 1024],
  [1280, 720],
];
const sizes = process.env.ONLY
  ? process.env.ONLY.split(",").map((x) => x.split("x").map(Number))
  : process.env.FULL
    ? [
        ...thresholds.flatMap((x) => [-1, 0, 1].map((d) => [x + d, x > 500 ? 390 : 680])),
        ...samples,
      ]
    : samples;

function inspect() {
  const rig = document.querySelector(".viewer.expanded");
  const rect = (e) => e.getBoundingClientRect();
  const seen = (e) => !!e && e.getClientRects().length && rect(e).width > 0 && rect(e).height > 0;
  const pick = (q) => rig.querySelector(q);
  const label = ".view-actions .select-cam span";
  const quick = ".rig-closeup";
  const field = (e) => [rect(e).x, rect(e).y, rect(e).width, rect(e).height].map(Math.round);
  const issues = [],
    cells = {};
  const c = getComputedStyle(rig);
  const width = rig.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
  const active = pick(label);
  if (width >= 274 && !seen(active)) issues.push(["camera name", width]);
  if (width >= 260 && width <= 700 && !seen(pick(quick)) && !seen(pick(".rig-mode-label")))
    issues.push(["missing mode", width]);
  const checked = [];
  for (const el of rig.querySelectorAll(
    ".view-head button,.view-toolbar button,.view-foot button,.simtime,.rig-mode-label",
  )) {
    if (!seen(el)) continue;
    const key = el.title || el.getAttribute("aria-label") || el.className || el.textContent;
    const b = rect(el);
    cells[key] = field(el);
    if (b.x < -0.5 || b.y < -0.5 || b.bottom > innerHeight + 0.5 || b.right > innerWidth + 0.5)
      issues.push(["outside", key]);
    if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
      issues.push(["clipped", key, el.scrollWidth, el.clientWidth]);
    if (el.tagName === "BUTTON" && !el.disabled) {
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      if (!el.contains(hit)) issues.push(["missed", key, hit?.className]);
      if (el.closest(".view-actions,.view-foot") && (b.height < 40 || b.width < 38))
        issues.push(["undersized", key]);
    }
    for (const [r, other] of checked) {
      if (
        Math.max(r.x, b.x) < Math.min(r.right, b.right) - 0.8 &&
        Math.max(r.y, b.y) < Math.min(r.bottom, b.bottom) - 0.8
      )
        issues.push(["overlap", key, other]);
    }
    checked.push([b, key]);
  }
  return {
    width,
    angle: active?.dataset.angleCurrent,
    label: seen(active) ? active.innerText : "",
    cells,
    issues,
  };
}
run(async (browser, url) => {
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.on("pageerror", (e) => report.errors.push([lang, e.message]));
    p.setDefaultTimeout(8000);
    const tap = async (key) => {
      await p.locator(key).first().tap();
      await p.waitForTimeout(130);
    };
    const check = async (label, capture = false) => {
      const row = { label, ...(await p.evaluate(inspect)) };
      report.checks.push(row);
      if (row.issues.length) {
        report.issues.push([label, row.issues]);
        console.log(label, JSON.stringify(row.issues));
      }
      if (capture || (row.issues.length && report.issues.length <= 8)) await snap(p, label);
      return row;
    };
    try {
      await p.goto(url + "?scene=marine&lang=" + lang, { timeout: 60000 });
      await live(p, "marine");
      await tap(".studio>.mobile-dock button:nth-child(4)");
      await tap("[data-machine=size]");
      await p.locator(".viewer.expanded").waitFor();
      await tap("[data-rig-switch=payload]");
      await p.waitForTimeout(785);
      for (const [width, height] of sizes) {
        const id = lang + "-" + width + "x" + height;
        await p.setViewportSize({ width, height });
        await p.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))),
            ),
        );
        await p.waitForTimeout(124);
        const row = await check(
          id,
          !process.env.DRY && [280, 320, 390, 568, 844, 768, 1280].includes(width),
        );
        assert.equal(row.angle, "payload");
        if ([280, 320, 390, 568].includes(width)) {
          await tap("[data-rig-switch=orbit]");
          await p.waitForTimeout(703);
          assert.equal((await check(id + "-orbit")).angle, "orbit");
          if (width === 320) {
            for (const n of [2, 3, 5]) {
              await tap(".view-toolbar button:nth-of-type(" + n + ")");
              assert.equal(await p.locator(".rig-mode-label").isVisible(), true);
              await check(id + "-tool-" + n, !process.env.DRY);
              await tap(".view-toolbar button:nth-of-type(" + n + ")");
            }
          }
          await tap("[data-rig-switch=payload]");
          await p.waitForTimeout(736);
        }
      }
      await tap(".viewer.expanded [data-zoom-rig]");
      assert.equal(await p.locator(".viewer.expanded").count(), 0);
      console.log(lang, report.checks.length, report.issues.length);
    } catch (e) {
      report.errors.push([lang, String(e.stack || e).slice(0, 640)]);
      await snap(p, lang + "-error").catch(() => {});
      console.log(report.errors.at(-1));
    } finally {
      await p.close();
      save("expanded", report);
    }
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.issues, []);
});
