const { run, save, snap } = require("./kit.cjs");
const { setPage } = require("./director.cjs");

// The on-image timecode and the editor ruler should agree to the frame.
// Only observe text actually drawn to the compositor, never its model state.
function clock() {
  const fn = CanvasRenderingContext2D.prototype.fillText;
  window.clockSamples = [];
  CanvasRenderingContext2D.prototype.fillText = function (t, ...args) {
    if (/^\d\d:\d\d:\d\d$/.test(t) && this.canvas.width >= 540) {
      window.clockSamples.push({ stamp: t, w: this.canvas.width, h: this.canvas.height });
      if (window.clockSamples.length > 10) window.clockSamples.shift();
    }
    return fn.call(this, t, ...args);
  };
}
function labels() {
  return [...document.querySelectorAll(".study-plot .scope-legend button")].map((el) => {
    const node = el.querySelector("span");
    const style = getComputedStyle(node);
    const text = document.createRange();
    text.selectNodeContents(node);
    const a = el.getBoundingClientRect(),
      b = text.getBoundingClientRect();
    return {
      name: node.textContent,
      button: [a.width, a.height].map(Math.round),
      text: Math.round(b.width),
      width: node.clientWidth,
      limit: style.maxWidth,
      overflow: style.textOverflow,
      clipped:
        node.offsetWidth > 0 &&
        (node.scrollWidth - node.clientWidth > 1 ||
          b.right > a.right + 1 ||
          b.left < a.left - 1 ||
          b.bottom > a.bottom + 1),
    };
  });
}
run(async (browser, url) => {
  const results = { checks: [], issues: [], errors: [] };
  const sizes = (
    process.env.ONLY || "1440x900,400x800,390x844,844x390,280x600,320x480,568x320,768x1024"
  ).split(",");
  for (const [index, size] of sizes.entries()) {
    const [width, height] = size.split("x").map(Number),
      touch = Math.min(width, height) < 700;
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
    });
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => results.errors.push({ size, error: e.message }));
    const hit = async (selector) => {
      const btn = p.locator(selector).first();
      if (touch) await btn.tap();
      else await btn.click();
      await p.waitForTimeout(150);
    };
    const lang = index % 2 ? "zh-Hant" : "en";
    const issue = (message, info) => results.issues.push({ size, message, info });
    try {
      await p.addInitScript(clock);
      const check = { size, lang, clocks: [] };
      results.checks.push(check);
      await setPage(p, url, lang, "engineering");
      const direct = '.ee-nav [data-dialog="controller"]:visible';
      if (await p.locator(direct).count()) await hit(direct);
      else {
        await hit(".ee-switcher");
        await hit('.ee-layout-settings [data-dialog="controller"]');
      }
      await hit("[data-tab=compare]");
      await hit("[data-study=start]");
      await p.locator("[data-job=ready]").first().waitFor({ timeout: 70000 });
      await p.waitForTimeout(325);
      const names = (check.names = await p.evaluate(labels));
      if (names.filter((row) => row.clipped).length)
        issue(
          "clipped legend",
          names.filter((row) => row.clipped).map((row) => row.name),
        );
      if (names.length !== 5) issue("missing comparison labels", names.length);
      if (!process.env.DRY) await snap(p, size + "-control");
      await setPage(p, url, lang, "driving");
      await hit(".station-film");
      await p.locator(".director-portal canvas").first().waitFor();
      await p.waitForTimeout(660);
      await hit("[data-film-tab=motion]");
      await hit("[data-move=reveal]");
      const sample = async () => {
        await p.waitForTimeout(275);
        const value = await p.evaluate(() => ({
          screen: window.clockSamples.at(-1),
          ruler: document.querySelector(".film-cut-row time b").textContent,
        }));
        if (!value.screen || value.screen.stamp !== value.ruler) issue("timecode mismatch", value);
        check.clocks.push(value);
      };
      await sample();
      await hit("[data-go=play]");
      await p.waitForTimeout(684);
      await hit("[data-go=play]");
      await sample();
      await hit("[data-go=next]");
      await sample();
      if (new Set(check.clocks.map((v) => v.ruler)).size < 3) issue("unchanged ruler");
      if (!process.env.DRY) await snap(p, size + "-clock");
      console.log(
        size,
        names.map((v) => (v.clipped ? "X" : ".")).join(""),
        check.clocks.map((c) => c.ruler + "/" + c.screen?.stamp).join(" "),
      );
    } catch (e) {
      results.errors.push({ size, error: String(e) });
      console.log(size, String(e));
    } finally {
      await p.close();
      save("readouts", results);
    }
  }
  if (results.errors.length || results.issues.length) process.exitCode = 1;
});
