// Free motion has two instrument labels anchored on moving geometry. Sample
// them while the camera moves, and on alternating large/small viewports.
const { run, save, snap } = require("./kit.cjs");
const assert = require("node:assert/strict");

function observe() {
  window.pinFrames = [];
  const root = document.querySelector(".studio .viewer");
  const rect = (el) => el.getBoundingClientRect();
  const xy = (el) => {
    const r = rect(el);
    return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10);
  };
  const intersects = (a, b) =>
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1 &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1;
  let before;
  function frame(t) {
    if (!window.pinFrames || window.pinFrames.length > 1800) return;
    requestAnimationFrame(frame);
    const { width: w, height: h, x, y } = rect(root.querySelector(".stage"));
    const id = [w, h, x, y].join("/");
    // ResizeObserver fires just after the first animation callback that
    // notices a new size. Read only frames that have been through layout.
    const stable = before === id;
    before = id;
    if (!stable || !w || !h) return;
    const checks = {};
    const issues = [];
    const pins = root.querySelectorAll(".machine-tag");
    const other = [
      ...root.querySelectorAll(".view-toolbar,.feed-selector,.model-id,.rig-tools,.axis"),
    ].filter((e) => e.offsetWidth);
    for (const pin of pins) {
      const btn = pin.querySelector("button");
      if (!btn.offsetWidth) continue;
      const key = pin.classList[1],
        link = xy(pin),
        b = rect(btn);
      checks[key] = { dot: link.slice(0, 2), rect: xy(btn) };
      if (link[0] < x || link[0] > x + w || link[1] < y || link[1] > y + h)
        issues.push([key, "lost anchor"]);
      if (b.top < y - 1 || b.left < x - 1 || b.right > x + w + 1 || b.bottom > y + h + 1)
        issues.push([key, "outside viewport"]);
      const blocked = other.find((q) => intersects(b, rect(q)));
      if (blocked) issues.push([key, "overlap", blocked.className]);
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      if (b.y + b.height / 2 < innerHeight && !btn.contains(hit))
        issues.push([key, "obscured", hit?.className]);
      if (btn.scrollWidth > btn.clientWidth + 2) issues.push([key, "clipped"]);
    }
    window.pinFrames.push({ t: Math.round(t), w: innerWidth, h: innerHeight, ...checks, issues });
  }
  requestAnimationFrame(frame);
}
run(async (browser, url) => {
  const data = { checks: [], errors: [], travel: [] };
  const sizes = [
    [1440, 900],
    [1307, 684],
    [1920, 1080],
    [1308, 685],
    [1280, 720],
    [1400, 650],
    [1216, 828],
    [1090, 728],
    [1280, 800],
    [1280, 799],
    [1280, 801],
    [1366, 590],
    [1309, 686],
    [1536, 864],
    [1024, 768],
    [1440, 900],
  ];
  for (const lang of ["zh-Hant", "en"]) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    p.on("pageerror", (e) => data.errors.push([lang, e.message]));
    try {
      await p.goto(url + "?lang=" + lang + "&scene=manual", { timeout: 45000 });
      await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 40000 });
      await p.locator(".studio .gesture-disc").waitFor({ timeout: 20000 });
      if (await p.locator(".boot-step").first().isVisible())
        await p.locator(".boot-step").first().click();
      await p.waitForTimeout(1250);
      await p.locator(".machine-tag.plate button").waitFor({ timeout: 3400 });
      await p.locator(".machine-tag.actuator button").waitFor({ timeout: 3400 });
      await p.evaluate(observe);
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(115);
        if (!process.env.DRY && [1307, 1440, 1920, 1280, 1216].includes(width))
          await snap(p, lang + "-" + width + "x" + height);
      }
      const { x, y, width: w, height: h } = await p.locator(".studio .viewer .webgl").boundingBox();
      const move = (u, v, steps = 1) => p.mouse.move(x + w * u, y + h * v, { steps });
      const anchor = await p.evaluate(() => performance.now());
      await move(0.56, 0.56);
      await p.mouse.down();
      await move(0.37, 0.59, 36);
      await move(0.68, 0.37, 62);
      await move(0.47, 0.5, 38);
      await p.mouse.up();
      await p.waitForTimeout(530);
      const frames = await p.evaluate(() => {
        const frames = window.pinFrames;
        delete window.pinFrames;
        return frames;
      });
      const samples = frames.filter((f) => f.t >= anchor);
      const travel = samples.filter((f) => f.plate || f.actuator);
      const points = new Set(travel.map((f) => JSON.stringify([f.plate?.dot, f.actuator?.dot])))
        .size;
      data.travel.push({ lang, points, frames: samples.length, marked: travel.length });
      data.checks.push(...frames.map((f) => ({ ...f, lang })));
      if (samples.length < 12 || points < 8) data.errors.push([lang, "no motion", points]);
      if (frames.some((f) => f.issues.length)) await snap(p, lang + "-overlap");
    } catch (e) {
      data.errors.push([lang, String(e)]);
      await snap(p, lang + "-failure").catch(() => {});
    } finally {
      await p.close();
      save("callouts", data);
    }
  }
  const failed = data.checks.filter((f) => f.issues.length);
  console.log(
    { checks: data.checks.length, errors: data.errors, travel: data.travel, failed: failed.length },
    JSON.stringify(failed.slice(0, 2)),
  );
  assert.equal(data.errors.length + failed.length, 0);
});
