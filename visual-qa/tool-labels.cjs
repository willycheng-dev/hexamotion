// Real touch contacts on labelled icon rows. A held sweep is read-only.
const { run, live, save, snap } = require("./kit.cjs");
const assert = require("node:assert/strict");
const sizes = (process.env.ONLY || "390x844,844x390,320x480,768x1024").split(",");
const langs = (process.env.LOCALE || "zh-Hant,en").split(",");
const log = { contacts: [], steps: [], issues: [], errors: [] };
const down = "touchStart",
  up = "touchEnd",
  slide = "touchMove";
run(async (browser, url) => {
  for (const lang of langs) {
    const context = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 1,
      reducedMotion: lang === "en" ? "reduce" : "no-preference",
    });
    const p = await context.newPage();
    p.setDefaultTimeout(4800);
    p.on("pageerror", (e) => log.errors.push(e.message));
    const cdp = await context.newCDPSession(p);
    const touch = (type, ...contacts) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: contacts.map(([x, y], i) => ({ x, y, id: i + 1 })),
      });
    let id = lang,
      step = "";
    const wait = (n) => p.waitForTimeout(n);
    const sel = (x) => p.locator(x).first();
    const check = async (name, command, saveShot = false) => {
      step = name;
      const reading = await p.evaluate((command) => {
        const key = document.querySelector("[data-hx-read]"),
          tip = document.querySelector(".hx-tool-label");
        if (!tip || !key) return { reason: "missing " + (tip ? "button" : "label") };
        const r = tip.getBoundingClientRect(),
          b = key.getBoundingClientRect();
        const intersects = (box) =>
          box.width > 0 &&
          r.x < box.right &&
          r.right > box.x &&
          r.y < box.bottom &&
          r.bottom > box.y;
        const overlap = [
          ...document.querySelectorAll(
            ".m-stop,.estop,.focus-stop,.capture-stop,.sheet-stop,.fly-stop",
          ),
        ].some((e) => intersects(e.getBoundingClientRect()));
        return {
          label: tip.textContent,
          wanted: command[2],
          same: document.elementFromPoint(command[0], command[1])?.closest("button") === key,
          rect: [r.x, r.y, r.width, r.height].map(Math.round),
          visible:
            r.x >= 0 &&
            r.right <= innerWidth + 1 &&
            r.y >= 0 &&
            r.bottom <= innerHeight + 1 &&
            r.height > 30,
          overflow:
            tip.scrollWidth > tip.clientWidth + 2 ||
            document.documentElement.scrollWidth > innerWidth,
          blocked: intersects(b) || overlap,
          animation: getComputedStyle(tip).animationName,
        };
      }, command);
      log.steps.push({ id, name, ...reading });
      if (
        !reading.same ||
        !reading.visible ||
        reading.overflow ||
        reading.blocked ||
        reading.wanted !== reading.label ||
        (lang === "en" && reading.animation !== "none")
      )
        log.issues.push(log.steps.at(-1));
      if (saveShot && !process.env.DRY) await snap(p, id + "-" + name);
    };
    const locate = async (selector) =>
      p.evaluate((selector) => {
        const out = [];
        for (const b of document.querySelectorAll(selector)) {
          const label = b.getAttribute("aria-label") || b.title;
          if (
            !label ||
            b.disabled ||
            !b.querySelector("svg") ||
            getComputedStyle(b).getPropertyValue("--hx-discover").trim() !== "1"
          )
            continue;
          const r = b.getBoundingClientRect(),
            x = r.x + r.width / 2,
            y = r.y + r.height / 2;
          if (r.width < 15 || !b.contains(document.elementFromPoint(x, y))) continue;
          out.push([x, y, label]);
        }
        return out;
      }, selector);
    const watch = async () => {
      await p.evaluate(() => {
        window.hits = [];
        document.addEventListener(
          "click",
          (e) => {
            const b = e.target?.closest("button");
            if (b) window.hits.push(b.getAttribute("aria-label") || b.title || b.className);
          },
          true,
        );
      });
    };
    const sweep = async (selector, label, wide = false) => {
      step = "locate " + label;
      const keys = await locate(selector);
      assert(keys.length, "empty toolbar " + selector);
      const a = keys[0];
      await touch(down, a);
      await wait(708);
      await check(label, a, true);
      for (let k = 1; k < keys.length; k++) {
        await touch(slide, keys[k]);
        await wait(155);
        await check(label + "-" + k, keys[k], wide && k === keys.length - 1);
      }
      await touch(up);
      await wait(210);
      const released = await p.evaluate(() => ({
        hits: window.hits.splice(0),
        label: !!document.querySelector(".hx-tool-label,[data-hx-read]"),
      }));
      assert.deepEqual(released, { hits: [], label: false }, JSON.stringify(released));
    };
    const clear = () =>
      p.evaluate(() => {
        window.hits.length = 0;
      });
    const view = async (size) => {
      id = (lang === "en" ? "en" : "tw") + "-" + size;
      const [width, height] = size.split("x").map(Number);
      await p.setViewportSize({ width, height });
      await wait(244);
    };
    try {
      await view(sizes[0]);
      await p.goto(url + "?scene=marine&lang=" + lang, { timeout: 55000 });
      await live(p);
      await watch();
      await wait(475);
      for (const size of sizes)
        try {
          await view(size);
          await sweep(".station-topbar button", "top", true);
          const actions =
            ".mobile-actions button:not(.m-stop),.view-actions button:not(.estop):not(.focus-stop)";
          if ((await locate(actions)).length) await sweep(actions, "actions");
          step = "pointer cancel";
          const key = (await locate(".station-preferences"))[0];
          assert(key, "missing display preferences");
          await touch(down, key);
          await wait(90);
          assert.equal(
            await sel(".station-preferences[data-hx-contact]").count(),
            1,
            "no immediate press",
          );
          await wait(512);
          await touch("touchCancel");
          await wait(85);
          assert.equal(await sel("[data-hx-contact]").count(), 0, "press retained");
          assert((await sel(".hx-tool-label").count()) === 0, "cancel retains label");
          step = "slide out";
          await touch(down, key);
          await wait(586);
          await touch(slide, [9, p.viewportSize().height * 0.56]);
          await wait(125);
          assert.equal(await sel(".hx-tool-label").count(), 0, "no control in this spot");
          await touch(up);
          await wait(80);
          assert.deepEqual(
            await p.evaluate(() => window.hits.splice(0)),
            [],
            "cancel and slide must be read-only",
          );
          step = "brake during hold";
          const brake = sel(
            ".station-workspace:not([hidden]) .m-stop:visible,.station-workspace:not([hidden]) .estop:visible",
          );
          const m = await brake.boundingBox();
          const xy = [m.x + m.width / 2, m.y + m.height / 2];
          await touch(down, key);
          await wait(602);
          await check("before-stop", key);
          await touch(down, key, xy);
          await wait(129);
          assert.equal(await brake.getAttribute("aria-pressed"), "true", "engage on contact");
          assert.equal(await sel(".hx-tool-label").count(), 0, "STOP dismisses readout");
          await wait(size === sizes[0] ? 861 : 85);
          await touch(up);
          await wait(138);
          assert.equal(await brake.getAttribute("aria-pressed"), "true", "no unlock on release");
          assert.equal(
            (await p.evaluate(() => window.hits.splice(0))).length,
            1,
            "only one brake action allowed",
          );
          await brake.tap();
          await p.waitForFunction(
            () =>
              document.querySelector(
                ".station-workspace:not([hidden]) :is(.m-stop,.estop)[aria-pressed=true]",
              ) === null,
          );
          await clear();
          step = "tap same tool after reading";
          await touch(down, key);
          await wait(656);
          await touch(up);
          await wait(73);
          assert.equal(
            await sel(".console-fly.lookbook").count(),
            0,
            "release must not open display settings",
          );
          assert.deepEqual(
            await p.evaluate(() => window.hits.splice(0)),
            [],
            "held touch must suppress click",
          );
          step = "normal tap";
          await sel(".station-preferences").tap();
          await sel(".console-fly.lookbook").waitFor();
          const hint = sel(".console-fly.lookbook .hold-instruction");
          await hint.waitFor();
          assert(
            await hint.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
            "instruction cropped",
          );
          if (!process.env.DRY) {
            await wait(348);
            await snap(p, id + "-display");
          }
          log.contacts.push({
            id,
            cancelled: true,
            offSurface: true,
            braked: true,
            resumed: true,
            tapped: true,
          });
          await p.keyboard.press("Escape");
          await sel(".console-fly.lookbook").waitFor({ state: "hidden" });
          await clear();
        } catch (e) {
          log.errors.push([id, step, e.message.slice(0, 210)]);
          await touch("touchCancel").catch(() => {});
          await clear();
        }
      if (!process.env.LAYOUT_ONLY) {
        await view(sizes[0]);
        step = "director";
        await sel(".station-film").tap();
        await sel(".director-portal canvas").waitFor({ timeout: 30000 });
        await wait(405);
        await clear();
        await sweep(
          ".film-bar-tools button:not(.capture-stop):not(.estop):not(.sheet-stop)",
          "film",
        );
        await sel(".film-close").tap();
        await sel(".director-portal").waitFor({ state: "hidden" });
        for (const [i, ready, name] of [
          [2, ".hx-play-layout", "play"],
          [3, ".ee-grid[data-ready=true]", "bench"],
        ]) {
          step = "enter " + name;
          await sel(".station-tabs a:nth-child(" + i + ")").tap();
          await sel(ready).waitFor({ timeout: 35000 });
          await wait(684);
          await clear();
          await sweep(".hx-visor button:not(.estop)", name, true);
          await sweep(".bench-actions button:not(.estop)", name + "-tools");
        }
      }
    } catch (e) {
      log.errors.push([id, step, e.stack?.slice(0, 480)]);
    } finally {
      await context.close();
      save("tool-labels", log);
    }
  }
  console.log("labels", log.steps.length, log.issues.length, log.errors.length, log.errors[0]);
  assert(!log.issues.length && !log.errors.length);
}).catch((e) => {
  save("tool-labels", log);
  console.error(e);
  process.exitCode = 1;
});
