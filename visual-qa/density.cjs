// Check production drawing buffers, not setting labels. Hold the exact
// simulation sample and camera while comparing the 1x quality profiles.
const assert = require("node:assert/strict");
const path = require("node:path");
const { run, snap, save, live, out } = require("./kit.cjs");
const cases = [],
  errors = [];
const metrics = () => {
  const sample = (selector) => {
    const el = document.querySelector(selector),
      rect = el.getBoundingClientRect();
    const { width, height, clientWidth: w, clientHeight: h } = el;
    return { width, height, w, h, x: rect.x, y: rect.y, dpr: width / Math.max(1, w) };
  };
  return {
    dpr: devicePixelRatio,
    rig: sample(".viewer canvas"),
    scene: sample(".world-webgl canvas"),
    tier: Number(document.querySelector(".world-webgl").dataset.tier),
    values: [...document.querySelectorAll(".world-metric b,.world-metric strong")].map(
      (el) => el.textContent,
    ),
  };
};
const saveResults = () => save("density", { cases, errors });
run(async (browser, url) => {
  const devices = [
    [
      1,
      false,
      [
        [1440, 900],
        [1920, 1080],
        [3840, 2160],
      ],
    ],
    [1.25, false, [[1280, 720]]],
    [2, true, [[768, 1024]]],
    [
      3,
      true,
      [
        [390, 844],
        [844, 390],
      ],
    ],
  ];
  for (const [density, mobile, sizes] of devices) {
    if (process.env.DPR && !process.env.DPR.split(",").includes(String(density))) continue;
    const p = await browser.newPage({
      viewport: { width: sizes[0][0], height: sizes[0][1] },
      hasTouch: mobile,
      isMobile: mobile,
      deviceScaleFactor: density,
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => errors.push(e.message.slice(0, 280)));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 270));
    });
    p.setDefaultTimeout(12000);
    try {
      await p.goto(url + "?lang=zh-Hant&scene=marine", { timeout: 45000 });
      await live(p, "marine");
      await p.waitForTimeout(1060);
      await p.keyboard.press("Space");
      await p.locator(".world-broadcast.held").waitFor({ state: "attached" });
      const press = async (key) => {
        const e = p.locator(key).first();
        if (mobile) await e.tap();
        else await e.click();
      };
      const handles = await p.locator(".viewer canvas,.world-webgl canvas").elementHandles();
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(540);
        const marks = [];
        for (const [i, profile] of ["economy", "standard", "high", "auto"].entries()) {
          const key = width + "x" + height + "-d" + density + "-" + profile;
          await press(".station-preferences");
          await press("[data-quality=" + profile + "]");
          await p.keyboard.press("Escape");
          if (i < 3)
            await p.waitForFunction(
              (t) => document.querySelector(".world-webgl").dataset.tier === t,
              String(i),
            );
          await p.waitForTimeout(370);
          const state = await p.evaluate(metrics);
          const issues = [];
          if (state.dpr !== density) issues.push(["emulation", state.dpr, density]);
          for (const part of ["rig", "scene"]) {
            const s = state[part];
            const max = (part === "rig" ? [1152000, 2073600, 3686400] : [730000, 1220000, 2460000])[
              state.tier
            ];
            if (s.width * s.height > max + 2 || Math.max(s.width, s.height) > 4096)
              issues.push(["budget", part, s, max]);
            if (Math.abs(s.width / s.w - s.height / s.h) > 0.018 || Math.min(s.w, s.h) < 70)
              issues.push(["aspect", part, s]);
            if (i < 3 && i > 0 && marks[i - 1][part].width > s.width)
              issues.push(["low resolution", part, s]);
            if (i === 2 && density === 1 && width === 1440 && s.dpr < 1.48)
              issues.push(["detail", part, s]);
            if (i < 2 && s.dpr > density + 0.01) issues.push(["unexpected scaling", part, s]);
            if (i > 0 && ["w", "h", "x", "y"].some((k) => Math.abs(marks[0][part][k] - s[k]) > 1))
              issues.push(["layout shift", part, s]);
          }
          if (i > 0 && marks[0].values.join("/") !== state.values.join("/"))
            issues.push(["moved while paused", state.values]);
          for (const h of handles)
            if (!(await h.evaluate((e) => e.isConnected))) issues.push(["canvas recreated"]);
          if (width === 1440) {
            await p.screenshot({ path: path.join(out, key + ".png"), scale: "css" });
          } else if ((i === 2 && width <= 1440) || issues.length) await snap(p, key);
          console.log(key, state.rig.width, state.scene.width, issues.length);
          cases.push({ key, ...state, issues });
          marks.push(state);
          saveResults();
        }
      }
    } catch (e) {
      errors.push([density, e.stack?.slice(0, 480)]);
      await snap(p, "failure-" + density).catch(() => {});
    } finally {
      await p.close();
      saveResults();
    }
  }
  console.log(
    cases.length,
    "checks",
    cases.filter((c) => c.issues.length).length,
    "with issues",
    errors,
  );
  assert(cases.length && !errors.length && cases.every((c) => !c.issues.length));
});
