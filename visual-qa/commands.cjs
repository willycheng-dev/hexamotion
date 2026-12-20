const { run, snap, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const sizes = [
  [1440, 900],
  [1300, 601],
  [1240, 670],
  [1140, 730],
  [992, 677],
  [980, 665],
  [965, 713],
  [950, 660],
  [885, 656],
  [761, 651],
  [760, 650],
  [568, 320],
  [600, 338],
  [640, 360],
  [667, 375],
  [740, 360],
  [844, 390],
  [932, 430],
  [1040, 600],
  [1400, 650],
  [1401, 650],
  [1024, 768],
  [768, 1024],
  [820, 1180],
  [980, 1640],
  [835, 960],
  [690, 845],
  [600, 850],
  [390, 844],
  [443, 920],
  [430, 932],
  [400, 900],
  [412, 915],
  [384, 800],
  [375, 667],
  [360, 780],
  [360, 640],
  [350, 588],
  [337, 564],
  [320, 568],
  [320, 480],
  [293, 485],
  [280, 600],
];
function inspect() {
  const failures = [],
    W = innerWidth,
    H = innerHeight,
    all = [];
  const overlap = (a, b) =>
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1 &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1;
  if (document.documentElement.scrollWidth > W + 1)
    failures.push(["page", W, document.documentElement.scrollWidth]);
  const compact = document.querySelector(".studio").dataset.compact === "true";
  for (const item of document.querySelectorAll(
    ".drive-tabs button,.gesture-disc,.axis-digits,.disc-caption span,.disc-caption button,.right-panel .mobile-guide,.act-rows button,.feed-selector button,.rig-tools button,.view-toolbar button,.mast-inner button,.mast h1,.mobile-head button,.mobile-head h1,.station-topbar button,.station-tabs a,.direct-hint,.mobile-dock button,.view-actions select,.axis-map,.model-id strong,.machine-tag button",
  )) {
    const r = item.getBoundingClientRect();
    if (!r.width || getComputedStyle(item).visibility === "hidden") continue;
    const name =
      item.getAttribute("class") ||
      item.textContent.trim().slice(0, 19) ||
      item.getAttribute("aria-label");
    const ids = [name, r.x, r.y, r.width, r.height].map((a) =>
      typeof a === "number" ? Math.round(a) : a,
    );
    if (r.left < -1 || r.right > W + 1 || r.top < -0.2 || (compact && r.bottom > H + 1))
      failures.push(["outside", ...ids]);
    if (
      !item.matches("svg,select") &&
      (item.scrollWidth > item.clientWidth + 2 || item.scrollHeight > item.clientHeight + 2)
    )
      failures.push(["clip", ...ids, item.scrollWidth, item.scrollHeight]);
    if (item.closest(".right-panel,.stage")) {
      const parent = item.closest(".right-panel,.stage");
      const a = parent.getBoundingClientRect();
      if (
        r.left < a.left - 1 ||
        r.right > a.right + 1 ||
        r.top < a.top - 1 ||
        r.bottom > a.bottom + 1
      )
        failures.push(["out", ...ids]);
    }
    if (
      item.matches(".gesture-disc") &&
      (r.width < 84 || r.height < 84 || Math.abs(r.height - r.width) > 1)
    )
      failures.push(["pad", ...ids]);
    for (const [key, z] of all) if (overlap(r, z)) failures.push(["overlap", name, key]);
    all.push([name, r]);
  }
  return failures;
}
module.exports = { inspect, sizes };
if (require.main === module)
  run(async (b, url) => {
    const checks = [],
      gestures = [],
      errors = [];
    for (const lang of ["zh-Hant", "en"]) {
      const p = await b.newPage({
        viewport: { width: 1440, height: 900 },
        hasTouch: true,
        isMobile: true,
      });
      p.setDefaultTimeout(4500);
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text().slice(0, 155));
      });
      const tap = (s) => p.locator(s).first().tap(),
        wait = (t) => p.waitForTimeout(t);
      await p.goto(url + "?lang=" + lang, { timeout: 50000 });
      await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 60000 });
      await p.locator(".gesture-disc").waitFor();
      if (await p.locator(".boot-step").count()) {
        await snap(p, "boot-" + lang);
        await tap(".boot-step");
      }
      await wait(960);
      const tc = await p.context().newCDPSession(p);
      const fire = (type, points = []) =>
        tc.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: points.map(([x, y], id) => ({ x, y, id })),
        });
      for (const [width, height] of sizes) {
        if (process.env.ONLY && !process.env.ONLY.split(",").includes(String(width))) continue;
        const key = lang + "-" + width + "x" + height;
        await p.setViewportSize({ width, height });
        await wait(168);
        const fails = await p.evaluate(inspect);
        checks.push({ key, fails });
        const use = [1440, 390, 844, 768, 568, 320].includes(width) && height !== 568;
        if (use || fails.length) await snap(p, key);
        if (use && !process.env.LAYOUT_ONLY) {
          try {
            const read = () =>
              p
                .locator(".axis-digits b")
                .allTextContents()
                .then((a) => a.map(Number));
            await tap(".feed-selector button:nth-child(2)");
            await wait(210);
            const more = await p.evaluate(inspect);
            if (more.length) fails.push(...more.map((f) => ["direct", ...f]));
            const el = p.locator(".direct-pad");
            const r = await el.boundingBox();
            const x = Math.round(r.x + r.width * 0.5),
              y = Math.round(r.y + r.height * 0.54);
            const pull = Math.max(27, Math.min(84, r.height * 0.23));
            await fire("touchStart", [[x, y]]);
            for (let j = 1; j <= 9; j++)
              await fire("touchMove", [[x + (pull * j) / 9, y - (pull * j) / 17]]);
            await wait(300);
            await snap(p, key + "-drag");
            await fire("touchEnd");
            await wait(620);
            const tilt = await read();
            assert(tilt[0] > 1 && tilt[1] > 0.5, "no tilt " + tilt);
            await tap(".disc-caption button");
            await wait(900);
            await tap(".drive-tabs button:nth-child(3)");
            await fire("touchStart", [
              [x - 23, y],
              [x + 23, y],
            ]);
            for (let j = 1; j <= 7; j++)
              await fire("touchMove", [
                [x - 23 - j * 2, y - j],
                [x + 23 + j * 2, y + j],
              ]);
            await fire("touchEnd");
            await wait(700);
            const twist = await read();
            assert(Math.abs(twist[0]) > 1 && Math.abs(twist[1]) > 3, "pinch failed " + twist);
            await tap(".disc-caption button");
            await wait(1180);
            await tap(".drive-tabs button:nth-child(2)");
            const scrub = await p.locator(".axis-digits").first().boundingBox();
            let q = scrub.x + scrub.width / 2,
              z = scrub.y + scrub.height / 2;
            await fire("touchStart", [[q, z]]);
            await fire("touchMove", [[q, z - 42]]);
            await fire("touchEnd");
            await wait(680);
            const slide = await read();
            assert(slide[0] > 2 && Math.abs(slide[1]) < 1, "trim failed " + slide);
            await tap(".m-stop:visible,.estop:visible");
            await p.locator(".direct-pad[aria-disabled=true]").waitFor();
            await wait(115);
            assert(
              await p.locator(":is(.m-stop,.estop).engaged:visible").count(),
              "brake released by duplicate event",
            );
            await tap(".m-stop:visible,.estop:visible");
            await p.locator(".direct-pad[aria-disabled=false]").waitFor();
            await tap(".feed-selector button:first-child");
            await tap(".drive-tabs button:first-child");
            await tap(".disc-caption button");
            await wait(565);
            gestures.push({ key, tilt, twist, slide });
          } catch (e) {
            errors.push([key, String(e).slice(0, 350)]);
            await snap(p, key + "-error");
            await fire("touchCancel").catch(() => {});
            if (await p.locator(".engaged:visible").count()) await tap(".engaged:visible");
            if (await p.locator(".direct-pad").count())
              await tap(".feed-selector button:first-child");
            await tap(".drive-tabs button:first-child");
            await tap(".disc-caption button");
          }
        }
        save("commands", { checks, gestures, errors });
      }
      await tc.detach();
      await p.close();
    }
    const failed = checks.filter((o) => o.fails.length);
    console.log(checks.length, failed.length, errors.length, gestures.length);
    assert.deepEqual(errors, []);
    assert.deepEqual(failed, []);
  });
