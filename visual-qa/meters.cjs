const { run, save, snap, live } = require("./kit.cjs");
const assert = require("node:assert/strict");
run(async (b, url) => {
  const errors = [],
    records = [];
  for (const [device, width, height, lang, query] of [
    ["desk", 1440, 900, "zh-Hant", "scene=marine"],
    ["pocket", 320, 480, "en", "scene=driving"],
    ["portrait", 390, 844, "zh-Hant", "panel=engineering"],
    ["wide", 844, 390, "en", "scene=marine"],
    ["tiny", 568, 320, "zh-Hant", "panel=free"],
    ["tablet", 768, 1024, "en", "scene=flight"],
    ["lab", 1270, 768, "zh-Hant", "panel=engineering"],
    ["small", 780, 655, "en", "scene=driving"],
  ]) {
    if (process.env.ONLY && !process.env.ONLY.split(",").includes(device)) continue;
    const p = await b.newPage({
      viewport: { width, height },
      isMobile: width <= 880,
      hasTouch: true,
    });
    p.on("pageerror", (e) => errors.push([device, e.message]));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push([device, m.text().slice(0, 180)]);
    });
    p.setDefaultTimeout(4900);
    const tap = (sel) => p.locator(sel).first().tap();
    const delay = (t) => p.waitForTimeout(t);
    const shot = (s) => snap(p, device + "-" + s);
    try {
      await p.goto(url + "?lang=" + lang + "&" + query, { timeout: 60000 });
      if (query.startsWith("scene")) await live(p, query.slice(6));
      else {
        await p
          .locator(".hx-screen .hx-stage-host .hx-holder canvas")
          .first()
          .waitFor({ timeout: 60000 });
        await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 60000 });
      }
      await delay(500);
      await shot("before");
      const open = async () => {
        if (!(await p.locator(".rig-meter").count())) {
          await tap(".open-meter:visible");
          await delay(240);
        }
      };
      const close = async () => {
        if (await p.locator(".rig-meter").count()) {
          await p.keyboard.press("Escape");
          await delay(90);
        }
      };
      await open();
      await shot("pick");
      for (const k of device === "desk" || device === "lab"
        ? ["force", "stress", "reach", "trace", "target", "level", "solve", "joint"]
        : ["solve", "joint"]) {
        await open();
        await tap("[data-layer=" + k + "]");
        await delay(250);
        if (k === "solve") {
          await open();
          await delay(100);
          await shot("length");
          await tap('[data-probe="4"]');
          await delay(100);
        }
        await close();
        await delay(k === "trace" ? 1350 : 130);
        const reading = await p.locator(".rig-inline .tool-readout:visible").innerText();
        assert(reading && !/NaN|Infinity/.test(reading));
        if (k === "solve") assert(reading.includes("A05"));
        await shot(k);
        const issue = await p.evaluate(() => {
          const invalid = [];
          for (const el of document.querySelectorAll(
            ".rig-tools button,.rig-inline .tool-readout span,.rig-inline",
          )) {
            if (!el.offsetWidth) continue;
            const r = el.getBoundingClientRect(),
              v = el.closest(".viewport,.stage,.hx-screen").getBoundingClientRect();
            if (
              r.left < v.left - 1 ||
              r.right > v.right + 1 ||
              r.top < v.top - 1 ||
              r.bottom > v.bottom + 1 ||
              el.scrollWidth > el.clientWidth + 2
            )
              invalid.push([el.className, r.x, r.width, v.x, v.width]);
          }
          return invalid;
        });
        if (issue.length) errors.push([device, k, issue]);
        records.push({ device, k, reading });
      }
      await open();
      await tap("[data-focus-leg]");
      await delay(810);
      await shot("detail");
      await tap(".rig-inline button");
      await delay(750);
      assert.equal(await p.locator(".rig-inline:visible").count(), 0);
      await shot("return");
    } catch (e) {
      await shot("error").catch(() => {});
      errors.push([device, String(e).slice(0, 450)]);
      console.log(String(e).slice(0, 260));
    } finally {
      await p.close();
      save("meters", { records, errors });
    }
  }
  console.log(JSON.stringify(errors).slice(0, 780));
  assert.deepEqual(errors, []);
});
