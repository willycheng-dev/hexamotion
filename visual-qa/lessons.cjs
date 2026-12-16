// Exercise both real-time tutorials in each scene. No scripted frames or
// application state injection. Contact bounds are sampled on every repaint.
const assert = require("node:assert/strict");
const { run, live, snap, save } = require("./kit.cjs");
run(async (browser, base) => {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "no-preference",
  });
  const errors = [],
    issues = [],
    cases = {};
  const collect = () => save("lessons", { errors, issues, cases });
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(25000);
  await p.goto((process.env.QA_LIVE || base) + "?scene=flight&lang=zh-Hant", { timeout: 75000 });
  await live(p, "flight");
  const open = async () => {
    await p.locator(".mobile-dock button").nth(1).tap();
    await p.locator("dialog .catalog-search").waitFor();
  };
  const input = () =>
    p.locator(".command-reading").evaluateAll((list) => list.map((el) => Number(el.dataset.value)));
  await open();
  const ids = await p
    .locator("dialog [data-row]")
    .evaluateAll((list) => list.map((x) => x.dataset.row));
  assert.equal(new Set(ids).size, 13);
  for (const [index, id] of ids.entries()) {
    if (index) await open();
    await p.locator("dialog [data-row=" + id + "] .catalog-item").tap();
    await live(p, id);
    await p.waitForTimeout(310);
    const baseline = await input();
    assert.equal(baseline.length, 2);
    await p.locator(".feedback-icon").tap();
    const buttons = p.locator(".gesture-lesson header button");
    for (const [choice, mode] of ["single", "dual"].entries()) {
      const key = id + "-" + mode;
      await buttons.nth(choice).tap();
      await p.locator('.gesture-lesson [aria-label="暫停示範"]').waitFor();
      const state = await p.evaluate(async () => {
        const root = document.querySelector(".gesture-lesson");
        const markers = [...root.querySelectorAll(".lesson-probe circle:first-child")].filter(
          (e) => +getComputedStyle(e.parentNode.parentNode).opacity > 0,
        );
        const done = root.querySelector("header button:last-child");
        const labels = [...root.querySelectorAll(".lesson-output span")];
        const samples = new Set();
        const start = performance.now();
        let bounds = Infinity,
          frames = 0,
          changed = false,
          first = "",
          distance = 0,
          previous = null;
        do {
          const surface = root.querySelector(".lesson-surface").getBoundingClientRect();
          const s = root.querySelector('svg[viewBox="0 0 292 110"]').getBoundingClientRect();
          const top = Math.max(surface.top, s.top),
            left = Math.max(surface.left, s.left),
            right = Math.min(surface.right, s.right),
            bottom = Math.min(surface.bottom, s.bottom);
          for (let i = 0; i < markers.length; i++) {
            const r = markers[i].getBoundingClientRect();
            if (i === 0) {
              if (previous) distance += Math.hypot(previous.x - r.x, previous.y - r.y);
              previous = { x: r.x, y: r.y };
            }
            bounds = Math.min(
              bounds,
              r.top - top,
              bottom - r.bottom,
              r.left - left,
              right - r.right,
            );
          }
          const text = labels.map((e) => e.textContent).join(" ");
          if (!frames) first = text;
          changed ||= text !== first;
          samples.add(text);
          frames++;
          if (done.getAttribute("aria-label") === "重播示範") break;
          await new Promise((r) => requestAnimationFrame(r));
        } while (performance.now() - start < 8200);
        return {
          fingers: markers.length,
          frames,
          changed,
          values: samples.size,
          clearance: +bounds.toFixed(2),
          distance: +distance.toFixed(2),
          duration: Math.round(performance.now() - start),
          text: labels.map((e) => e.textContent),
          done: done.getAttribute("aria-label") === "重播示範",
        };
      });
      cases[key] = { ...state, before: baseline, after: await input() };
      if (
        state.fingers !== choice + 1 ||
        !state.done ||
        state.clearance < 1 ||
        state.distance < 20 ||
        state.values < 5 ||
        !state.changed ||
        state.text.some((t) => !/[1-9]/.test(t)) ||
        baseline.join() !== cases[key].after.join()
      )
        issues.push(key);
      await snap(p, "lesson-" + key);
      collect();
    }
    await p.locator(".sheet-heading .icon-btn").click();
    await p.locator("dialog").waitFor({ state: "detached" });
  }
  await p.close();
  console.log(Object.keys(cases).length, "guides, issues:", issues, "errors:", errors);
  assert.deepEqual(errors, []);
  assert.deepEqual(issues, []);
});
