// Watch the first run as a visitor sees it. No simulation hooks or fake clocks.
const assert = require("node:assert/strict");
const { run, snap, save } = require("./kit.cjs");
const widths = [280, 293, 302, 336, 348, 364, 391, 395, 434, 478, 540, 635, 680, 747, 847, 1170];
const sizes = (
  process.env.ONLY || "280x600,320x480,390x844,568x320,844x390,768x1024,1024x768,1440x900"
)
  .split(",")
  .map((x) => x.split("x").map(Number));
const result = { checks: [], errors: [], issues: [] };

function inspect() {
  const get = (q) => document.querySelector(q);
  const bar = get(".station-topbar");
  const inner = get(".station-topbar-inner");
  const boot = get(".boot-step");
  const check = [];
  const box = (e) => e.getBoundingClientRect();
  const stage = box(get(".viewer .stage"));
  const size = (e) => {
    const { x, y, width, height } = box(e);
    return [x, y, width, height].map(Math.round);
  };
  const shown = (e) => !!e && e.getClientRects().length && box(e).width > 0 && box(e).height > 0;
  const controls = [...bar.querySelectorAll("a,button"), boot].filter(shown);
  const issues = [];
  const before = (a, b) => a.right <= b.x + 1 || a.bottom <= b.y + 1;
  for (const e of controls) {
    const r = box(e),
      n = e.getAttribute("aria-label") || e.className;
    if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5)
      issues.push(["screen", n, ...size(e)]);
    if (e !== boot && (r.top < box(bar).y - 1.1 || r.bottom > box(bar).bottom + 1.1))
      issues.push(["bar", n, ...size(e)]);
    if (e === boot && !before(r, stage) && !before(stage, r))
      issues.push(["covers machine", ...size(e)]);
    if (
      (e.clientWidth && e.scrollWidth > e.clientWidth + 1) ||
      (e.clientHeight && e.scrollHeight > e.clientHeight + 1)
    )
      issues.push(["clipping", n, e.scrollWidth, e.clientWidth, e.scrollHeight, e.clientHeight]);
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!e.contains(hit)) issues.push(["missed", n, hit?.className]);
    if (r.width < 32 || r.height < 35) issues.push(["too small", n, r.width, r.height]);
    for (const other of check) {
      if (!before(r, box(other)) && !before(box(other), r))
        issues.push(["cover", other.className, n]);
    }
    check.push(e);
  }
  const tabs = [...bar.querySelectorAll(".station-tabs a")];
  const labels = tabs.map((t) =>
    [...t.querySelectorAll("span,small")]
      .filter(shown)
      .map((s) => s.innerText)
      .join(""),
  );
  if (labels.length !== 3 || labels.some((s) => !s))
    issues.push(["missing workspace label", labels]);
  if (document.documentElement.scrollWidth > innerWidth + 1) issues.push(["outside"]);
  const skip = boot && shown(boot) ? size(boot) : null;
  return {
    issues,
    labels,
    skip,
    top: size(bar),
    stage: size(get(".viewer .stage")),
    screen: [innerWidth, innerHeight],
    container: Math.round(box(inner).width),
  };
}

run(async (browser, url) => {
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    for (const [width, height] of sizes) {
      const touch = width < 1024,
        id = lang + "-" + width + "x" + height;
      const p = await browser.newPage({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
        deviceScaleFactor: 1,
      });
      p.on("pageerror", (e) => result.errors.push([id, e.message]));
      p.setDefaultTimeout(7000);
      async function shot(label) {
        const row = { id, label, ...(await p.evaluate(inspect)) };
        result.checks.push(row);
        if (row.issues.length) {
          result.issues.push({ id, label, issues: row.issues });
          if (result.issues.length <= 8) await snap(p, id + "-issues-" + row.screen[0]);
        }
        return row;
      }
      try {
        await p.goto(url + "?lang=" + lang, { timeout: 60000 });
        await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 65000 });
        const skip = p.locator(".boot-step");
        await skip.waitFor({ timeout: 2600 });
        const first = await shot("ready");
        assert(first.skip, "The first opening should offer a skip action");
        if (!process.env.DRY) await snap(p, id + "-check");
        if (width === 768) {
          await skip.waitFor({ state: "hidden", timeout: 9000 });
        } else if (touch) await skip.tap();
        else await skip.click();
        await skip.waitFor({ state: "hidden", timeout: 2500 });
        await p.waitForTimeout(300);
        const next = await shot("free");
        assert(!next.skip);
        assert.deepEqual(next.stage, first.stage, "The stage moved during startup");
        assert.deepEqual(next.top, first.top);
        if (!process.env.DRY) await snap(p, id + "-available");
        if (width === 390 && process.env.FULL) {
          // Account for the real outer inset when crossing nav container queries.
          for (const n of widths) {
            let adjust = n + 10;
            const h = n < 680 ? 748 : 1360;
            await p.setViewportSize({ width: adjust, height: h });
            adjust +=
              n -
              (await p
                .locator(".station-topbar-inner")
                .evaluate((e) => Math.round(e.getBoundingClientRect().width)));
            for (const delta of [-1, 0, 1]) {
              await p.setViewportSize({ width: adjust + delta, height: h });
              await p.evaluate(
                () =>
                  new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
              );
              await shot("nav-" + n + "-" + delta);
            }
          }
        }
        console.log(id, first.labels, first.skip, result.issues.length);
      } catch (e) {
        result.errors.push([id, e.stack?.slice(0, 520)]);
        await snap(p, id + "-error").catch(() => {});
        console.log(id, e.message);
      } finally {
        await p.close();
        save("startup", result);
      }
    }
  }
  console.log(
    result.checks.length,
    "states",
    result.issues.slice(0, 5),
    result.errors.length,
    "errors",
  );
  assert.equal(result.errors.length + result.issues.length, 0);
});
