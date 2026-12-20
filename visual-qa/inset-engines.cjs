// Playwright WebKit and Firefox. No CDP touch-drag emulation in these engines.
const assert = require("node:assert/strict"),
  { base, serveDist } = require("./server.cjs");
const pw = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");
const { live, snap, save } = require("./kit.cjs");
const { mode } = require("./focus.cjs");
const sizes = (process.env.ONLY || "390x844,844x390,1440x900").split(",");
const langs = (process.env.LOCALE || "zh-Hant,en").split(",");
async function check(engine, browser, url, log) {
  for (const viewport of sizes)
    for (const lang of langs) {
      const [width, height] = viewport.split("x").map(Number),
        touch = width <= 1080;
      const key = [engine, viewport, lang].join("-");
      const ctx = await browser.newContext({
        viewport: { width, height },
        hasTouch: touch,
        ...(engine === "webkit" ? { isMobile: touch } : {}),
      });
      const p = await ctx.newPage();
      const row = { key, steps: [], sequence: [] };
      const issue = (v, msg) => {
        if (!v) log.issues.push([key, msg]);
      };
      const wait = (ms) => p.waitForTimeout(ms);
      const grip = p.locator(".pip-grip"),
        handle = p.locator(".pip-size");
      const sample = async (name) => {
        const s = await p.evaluate(() => {
          const e = document.querySelector(".viewer");
          const q = e.getBoundingClientRect();
          const stop = document.querySelector(".focus-stop"),
            b = stop.getBoundingClientRect();
          const brake = stop.contains(
            document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2),
          );
          const inside =
            q.left >= -1 && q.top >= -1 && q.right <= innerWidth + 1 && q.bottom <= innerHeight + 1;
          const a = document.querySelector(".pip-grip").getBoundingClientRect();
          const centre = [a.left + a.width * 0.5, a.top + a.height * 0.5];
          return {
            brake,
            inside,
            box: [q.left, q.top, q.width, q.height].map(Math.round),
            centre,
            active: e.dataset.moving === "true" || e.dataset.docking === "true",
          };
        });
        issue(s.inside && s.brake && !s.active, name + " geometry or idle");
        row.steps.push({ name, ...s });
        return s.box;
      };
      const eq = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 3);
      const reset = async () => {
        await grip.press("Home");
        await wait(130);
      };
      try {
        log.checks.push(row);
        p.setDefaultTimeout(9200);
        p.on("pageerror", (e) => log.errors.push([key, e.message.slice(0, 180)]));
        await p.goto(url + "?scene=marine&lang=" + lang, { timeout: 69000 });
        await live(p);
        await mode(p, "immerse");
        await p.evaluate(() => {
          const log = (window.insetEvents = []);
          for (let type of ["pointerdown", "pointerup", "click", "contextmenu"])
            addEventListener(
              type,
              (e) => {
                if (e.target.closest?.(".floating-rig"))
                  log.push([type, e.pointerType || "", e.detail, e.isTrusted]);
              },
              true,
            );
        });
        const first = await sample("initial");
        if (touch) await grip.tap();
        else await grip.click();
        await wait(416);
        issue(eq(first, await sample("single")), "A single tap moved the inset");
        const gripBox = await grip.boundingBox();
        const x = gripBox.x + gripBox.width / 2,
          y = gripBox.y + gripBox.height / 2;
        await p.mouse.move(x, y);
        await p.mouse.down();
        await p.mouse.move(x - 56, y - 51, { steps: 6 });
        await wait(183);
        await p.mouse.up();
        await wait(315);
        const held = await sample("held");
        issue(
          Math.abs(held[0] - first[0] + 56) < 3 && Math.abs(held[1] - first[1] + 51) < 3,
          "Mouse drag",
        );
        if (touch) {
          const g = await grip.boundingBox();
          await p.touchscreen.tap(g.x + g.width / 2, g.y + g.height / 2);
          await wait(48);
          await p.touchscreen.tap(g.x + g.width / 2, g.y + g.height / 2);
        } else await grip.dblclick();
        await wait(405);
        issue(eq(first, await sample("double")), "Double tap failed to reset");
        await reset();
        const corners = [];
        for (const key of ["Enter", "Space", "Enter", "Space"]) {
          await grip.press(key);
          await wait(413);
          const q = await sample(key);
          corners.push(q.join(" "));
          if (corners.length === 2) await snap(p, row.key + "-dock");
        }
        issue(new Set(corners).size === 4 && corners.at(-1) === first.join(" "), "Corner sequence");
        await handle.press("Enter");
        await wait(185);
        issue((await sample("size"))[2] > first[2] + 6, "Resize from keyboard");
        await reset();
        issue(eq(first, await sample("home")), "Home");
        await grip.press("ArrowLeft");
        await wait(121);
        issue(Math.abs((await sample("arrow"))[0] - first[0] + 20) < 3, "Arrow");
        await p.setViewportSize({ width: height, height: width });
        await wait(920);
        await sample("rotate");
        row.sequence = await p.evaluate(() => window.insetEvents);
        issue(!row.sequence.some((r) => r[0] === "contextmenu"), "Context menu");
        console.log(key, row.steps.length, JSON.stringify(log.issues.filter((x) => x[0] === key)));
      } catch (e) {
        log.errors.push([key, e.message.slice(0, 330)]);
        console.log("ERROR", key, e.message.slice(0, 165));
        await snap(p, key + "-error").catch(() => {});
      } finally {
        await ctx.close();
        save("engine-inset", log);
      }
    }
}
(async () => {
  const [server, origin] = await serveDist();
  const log = { versions: {}, checks: [], issues: [], errors: [] };
  try {
    for (const engine of (process.env.ENGINES || "webkit,firefox").split(",")) {
      assert(["webkit", "firefox"].includes(engine));
      const browser = await pw[engine].launch();
      try {
        log.versions[engine] = browser.version();
        await check(engine, browser, origin + base, log);
      } finally {
        await browser.close();
      }
    }
    assert.deepEqual(log.errors, []);
    assert.deepEqual(log.issues, []);
  } finally {
    server.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 400));
  process.exitCode = 1;
});
