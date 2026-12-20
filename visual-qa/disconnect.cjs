/** Interrupt one lazy request at a time. A failed optional tool may not
 * discard the currently running stage, the ball or the current workspace. */
const { run, snap, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const files = { lab: "station-lab", director: "director-room", reference: "workspace-reference" };
const list = (process.env.ONLY || "1280x720,390x844,844x390,768x1024,280x600,568x320")
  .split(",")
  .map((q) => q.split("x").map(Number));
const report = { steps: [], errors: [], issues: [] };
run(async (browser, origin) => {
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    for (const tool of (process.env.VIEWS || "lab,director,reference,document").split(",")) {
      const id = (lang === "en" ? "en" : "tw") + "-" + tool;
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      p.setDefaultTimeout(12500);
      const tag = lang === "en" ? "en" : "tw",
        base = origin + "?lang=" + lang;
      let release,
        failed = 0;
      const gate = new Promise((ok) => {
        release = ok;
      });
      const file =
        tool === "document"
          ? new RegExp("docs/(?:index|english)\\.html$")
          : new RegExp(files[tool] + "-[^/]+\\.js$");
      try {
        await p.route(file, async (route) => {
          failed++;
          if (failed === 1) {
            await gate;
            await route.abort("failed").catch(() => {});
          } else await route.continue();
        });
        p.on("pageerror", (e) => report.errors.push([id, e.message.slice(0, 300)]));
        const launch =
          tool === "lab" ? "" : tool === "director" ? "&panel=free" : "&panel=engineering";
        await p.goto(base + launch);
        await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 32000 });
        const ready = tool === "lab" ? ".viewer canvas" : ".hx-stage-host canvas";
        const canvas = p.locator(ready).first();
        await canvas.waitFor();
        await p.waitForTimeout(430);
        await canvas.evaluate((c) => (window.sourceCanvas = c));
        if (tool === "director") {
          await p.locator("[data-launch=drop]").tap();
          await p.locator('.hx-play[data-bodies="1"]').waitFor();
        }
        await p
          .locator(
            tool === "lab"
              ? ".station-tabs a:nth-child(2)"
              : tool === "director"
                ? ".station-film"
                : ".station-doc",
          )
          .tap();
        if (tool === "document") {
          await p.locator(".ref-state[role=status]").waitFor();
          release();
          await p.locator(".ref-state[role=alert] button").tap();
          await p.locator(".ref-article").waitFor();
          await p.locator(".ref-close").tap();
        } else {
          for (const state of ["false", "true"]) {
            const selector = ".wait-bay[data-screen=" + tool + "][data-error=" + state + "]";
            await p.locator(selector).waitFor();
            await p.waitForTimeout(390);
            for (const [width, height] of list) {
              await p.setViewportSize({ width, height });
              await p.evaluate(
                () =>
                  new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
              );
              const name = id + "-" + state + "-" + width + "x" + height;
              const issues = await p.locator(selector).evaluate((el) => {
                const misses = [];
                const bounds = el.parentElement.getBoundingClientRect();
                const buttons = Array.from(el.querySelectorAll("button"));
                for (const node of [el, ...buttons]) {
                  const r = node.getBoundingClientRect();
                  if (
                    r.width < 40 ||
                    r.height < 38 ||
                    r.x < 0 ||
                    r.right > innerWidth + 0.6 ||
                    r.top < 0 ||
                    r.bottom > innerHeight + 0.5 ||
                    node.scrollWidth > node.clientWidth + 1
                  )
                    misses.push([
                      "position",
                      node.className || node.dataset.wait,
                      r.x,
                      r.y,
                      r.width,
                      r.height,
                      bounds.height,
                    ]);
                  if (
                    node.tagName === "BUTTON" &&
                    !node.contains(
                      document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2),
                    )
                  )
                    misses.push(["hit", node.dataset.wait]);
                }
                return misses;
              });
              report.steps.push(name);
              if (issues.length) report.issues.push([name, issues]);
              if (!process.env.DRY) await snap(p, name);
            }
            release();
          }
          await p.locator("button[data-wait=back]").tap();
        }
        assert(failed);
        await p.waitForFunction(
          () =>
            !document.querySelector(
              'dialog[open],.wait-bay:not([hidden]) [data-wait="back"]:focus',
            ) && window.sourceCanvas.offsetWidth > 0,
        );
        assert(await canvas.evaluate((c) => c === window.sourceCanvas));
        if (tool === "director")
          assert.equal(await p.locator(".hx-play").getAttribute("data-bodies"), "1");
        if (!process.env.DRY) await snap(p, id + "-restored");
        console.log(
          "OK",
          tag,
          tool,
          report.steps.length,
          report.errors.length,
          report.issues.length,
        );
      } catch (e) {
        const msg = e.stack?.slice(0, 620);
        report.errors.push([id, msg]);
        console.log("FAIL", id, msg);
        await snap(p, id + "-error").catch(() => {});
      } finally {
        release();
        await p.close();
        save("disconnect", report);
      }
    }
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.issues, []);
});
