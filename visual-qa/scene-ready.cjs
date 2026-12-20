// Hold a single real texture, never the simulation. Verify that the time,
// inputs, shot status and emergency brake agree throughout the transition.
const { mode } = require("./focus.cjs");
const { run, save, snap, live } = require("./kit.cjs");
const assert = require("node:assert/strict");
const sizes = (process.env.ONLY || "1440x900,390x844,844x390,768x1024,320x480,568x320")
  .split(",")
  .map((k) => k.split("x").map(Number));
const langs = (process.env.LOCALE || "zh-Hant,en").split(",");
const paths = (process.env.PATHS || "cold,hold,brake,exit,fail").split(",");
const fixtures = { flight: "oberland.webp", rail: "ballast.jpg", marine: "wind-surface.jpg" };
const result = { rows: [], errors: [], issues: [] };
function inspect() {
  const doc = document;
  const get = (k) => doc.querySelector(k);
  const time = Number(get(".simtime")?.dataset.time);
  const e = get(".world-window");
  const issues = [];
  const flags = {
    targets: [...doc.querySelectorAll("[data-rod] .track em")].map((n) => n.style.left),
    time,
    scene: get("[data-world]")?.dataset.world || "manual",
    input: e?.dataset.inputDisabled,
    world: get(".world-channel")?.dataset.status,
    live: get(".viewer .live")?.textContent.trim(),
    clock: get(".engine-status span:nth-of-type(2)")?.textContent,
    busy: e?.getAttribute("aria-busy"),
    boot: get("#launch-preview")?.dataset.state,
    retry: !!get(".world-loading button"),
  };
  const wait = get(".world-loading");
  if (wait && get("#launch-preview")?.hidden) {
    const outer = e.getBoundingClientRect();
    if (get('.studio[data-layout="immerse"]')) {
      const panel = wait.querySelector(".take-wait,.scene-retry");
      const stage = get(".viewer").getBoundingClientRect();
      const bar = get(".focus-bar").getBoundingClientRect();
      const area = panel.getBoundingClientRect();
      const overlap = (r) =>
        Math.max(0, Math.min(r.right, area.right) - Math.max(r.left, area.left)) *
        Math.max(0, Math.min(r.bottom, area.bottom) - Math.max(r.top, area.top));
      flags.insetCheck = {
        panel: [area.x, area.y, area.width, area.height].map(Math.round),
        window: [stage.x, stage.y, stage.width, stage.height].map(Math.round),
        insetPx2: Math.round(overlap(stage)),
        transportPx2: Math.round(overlap(bar)),
      };
      if (overlap(stage) > 1 || overlap(bar) > 1)
        issues.push(["progress under controls", flags.insetCheck]);
      const stop = get(".focus-stop");
      const b = stop.getBoundingClientRect();
      if (!stop.contains(doc.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)))
        issues.push(["stop blocked"]);
    }
    for (const element of wait.querySelectorAll("button,span,progress,.take-wait")) {
      if (!element.offsetWidth) continue;
      const b = element.getBoundingClientRect();
      if (
        b.x < outer.x - 1 ||
        b.right > outer.right + 1 ||
        b.top < outer.top - 1 ||
        b.bottom > outer.bottom + 1 ||
        element.scrollWidth - element.clientWidth > 1
      )
        issues.push(["clipped", element.outerHTML.slice(0, 69)]);
      if (
        element.tagName === "BUTTON" &&
        !element.contains(doc.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
      )
        issues.push(["retry blocked"]);
    }
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) issues.push(["horizontal scroll"]);
  return { ...flags, issues };
}
run(async (browser, url) => {
  for (const lang of langs)
    for (const [width, height] of sizes) {
      const touch = width <= 1024 || height > width;
      const p = await browser.newPage({
        viewport: { width, height },
        isMobile: touch,
        hasTouch: touch,
        deviceScaleFactor: touch ? 2 : 1,
      });
      const id = (lang === "en" ? "en" : "tw") + "-" + width + "x" + height;
      let stage = "boot",
        unblock = () => {};
      p.on("pageerror", (e) => result.errors.push([id, stage, e.message]));
      p.on("response", (r) => {
        if (r.status() >= 400) result.errors.push([id, stage, r.url(), r.status()]);
      });
      p.setDefaultTimeout(18000);
      if (process.env.NO_PARALLEL)
        await p.addInitScript(() => {
          const gl = WebGL2RenderingContext.prototype,
            ext = gl.getExtension;
          gl.getExtension = function (s) {
            return s === "KHR_parallel_shader_compile" ? null : ext.call(this, s);
          };
        });
      const tap = (k) => (touch ? p.locator(k).first().tap() : p.locator(k).first().click());
      const compact = async () =>
        (await p.locator(".studio").getAttribute("data-compact")) === "true";
      const shot = async (k, saveImage = true) => {
        const o = await p.evaluate(inspect);
        result.rows.push({ key: id + "-" + k, ...o });
        for (const issue of o.issues) result.issues.push([id, k, issue]);
        if (saveImage && !process.env.DRY) await snap(p, id + "-" + k);
        return o;
      };
      const choose = async (scene) => {
        const focus = (await p.locator(".studio").getAttribute("data-layout")) !== "split";
        if (focus && !(await p.locator(".focus-catalog").isVisible())) {
          await tap(".focus-bar .layout-select");
          await tap(".layout-menu [data-action=library]");
        } else
          await tap(
            focus
              ? ".focus-catalog"
              : (await compact())
                ? ".studio>.mobile-dock button:nth-child(2)"
                : ".mast-nav button:first-child",
          );
        await tap('dialog[open] [data-row="' + scene + '"] .catalog-item');
      };
      const held = async (scene) => {
        const dest = "**/worlds/" + scene + "/" + fixtures[scene];
        const gate = Promise.withResolvers(),
          caught = Promise.withResolvers();
        let reject = false;
        unblock = () => gate.resolve();
        await p.route(
          dest,
          async (route) => {
            caught.resolve();
            await gate.promise;
            await (reject ? route.abort("failed") : route.continue()).catch(() => {});
          },
          { times: 1 },
        );
        return {
          wait: async () => {
            let timer;
            try {
              await Promise.race([
                caught.promise,
                new Promise((_, err) => {
                  timer = setTimeout(() => err(new Error("Did not request " + dest)), 20000);
                }),
              ]);
            } finally {
              clearTimeout(timer);
            }
            await p.locator(".world-loading").waitFor();
            await p.waitForTimeout(460);
          },
          release: (fail = false) => {
            reject = fail;
            unblock();
          },
        };
      };
      try {
        if (paths.includes("cold")) {
          stage = "cold";
          const cold = await held("marine");
          await p.goto(url + "?lang=" + lang + "&scene=marine", { waitUntil: "domcontentloaded" });
          await cold.wait();
          const a = await shot("cold");
          assert.equal(a.time, 0);
          assert.equal(a.boot, "loading");
          assert.equal(a.world, "LOAD");
          assert.equal(await p.locator("#root").evaluate((e) => e.inert), true);
          await p.waitForTimeout(790);
          assert.equal((await p.evaluate(inspect)).time, 0);
          cold.release();
          await live(p, "marine");
          await p.waitForFunction(
            () => Number(document.querySelector(".simtime").dataset.time) > 0.15,
          );
          await shot("live", false);
        } else {
          await p.goto(url + "?lang=" + lang + "&scene=manual");
          await p.locator("#launch-preview").waitFor({ state: "hidden" });
        }
        for (const step of paths.filter((x) => x !== "cold")) {
          if (step === "study" || step === "immerse") {
            stage = step;
            if ((await p.locator(".studio").getAttribute("data-manual")) === "true") {
              await choose("marine");
              await live(p, "marine");
            }
            await mode(p, step);
            const scene = step === "study" ? "rail" : "marine";
            const load = await held(scene);
            await choose(scene);
            await load.wait();
            const a = await shot(step + "-loading");
            const corners = async (name) => {
              if (step !== "immerse" || !process.env.INSET_SAFETY) return;
              const grip = p.locator(".pip-grip"),
                handle = p.locator(".pip-size");
              await grip.press("Home");
              await handle.press("Enter");
              const seen = new Set();
              for (let i = 0; i < 4; i++) {
                await grip.press("Enter");
                await p.waitForTimeout(395);
                const o = await shot(step + "-" + name + "-" + i, i === 1);
                const r = o.insetCheck.window;
                assert(r[2] > a.insetCheck.window[2] + 3, "The inset was not enlarged");
                seen.add(r.slice(0, 2).join("/"));
              }
              assert.equal(seen.size, 4, "Check all corners");
              if (name === "load") await grip.press("Home");
              else {
                await grip.press("Enter");
                await p.waitForTimeout(400);
                await grip.press("Enter");
                await p.waitForTimeout(400);
              }
            };
            await corners("load");
            assert.equal(a.world, "LOAD");
            load.release(true);
            await p.locator(".world-loading button").waitFor();
            await p.waitForTimeout(370);
            const b = await shot(step + "-offline");
            await corners("retry");
            assert.equal(b.world, "OFFLINE");
            assert.equal(b.time, a.time);
            await tap(".world-loading button");
            await live(p, scene);
            await p.waitForTimeout(240);
            assert.equal(await p.locator(".studio").getAttribute("data-layout"), step);
            await shot(step + "-resumed");
            continue;
          }
          stage = step;
          const scene = ["brake", "fail"].includes(step)
            ? "marine"
            : step === "exit"
              ? "flight"
              : "rail";
          const loading = await held(scene);
          await choose(scene);
          await loading.wait();
          const h = await shot(step);
          assert.equal(h.world, "LOAD");
          assert.equal(h.input, "true");
          assert.equal(h.live, "LOAD");
          assert.equal(h.busy, "true");
          const pause = (await compact())
            ? ".mobile-actions>button:nth-last-child(2)"
            : ".stage-foot .tiny-btn:visible,.viewer .tiny-btn:visible";
          const brake = (await compact()) ? ".m-stop" : ".mast .estop";
          if (step === "hold") await tap(pause);
          if (step === "brake") await tap(brake);
          await p.waitForTimeout(510);
          const b = await shot(step + "-locked", step === "brake");
          assert.equal(b.time, h.time);
          if (step === "exit") {
            if (await compact()) {
              await tap(".sb-phone");
              await tap(".sb-exit");
            } else await tap(".sb-leave");
            await p.locator('.studio[data-manual="true"]').waitFor();
            loading.release();
            await p.waitForTimeout(460);
            const next = await shot("escaped", false);
            assert.equal(next.scene, "manual");
            assert(next.time > h.time);
            continue;
          }
          loading.release(step === "fail");
          if (step === "fail") {
            await p.locator(".world-loading button").waitFor();
            await p.waitForTimeout(390);
            const offline = await shot("offline");
            assert.equal(offline.world, "OFFLINE");
            assert.equal(offline.time, h.time);
            await tap(".world-loading button");
          }
          if (step === "hold" || step === "brake") {
            await p.locator('.world-channel[data-status="HOLD"]').waitFor({ state: "attached" });
            await p.waitForTimeout(300);
            const hold = await shot(step + "-ready");
            if (step === "brake") {
              // The brake holds six target strokes. Inertia and the free
              // objects in the physics world may continue to advance.
              assert.equal(b.targets.length, 6);
              assert.deepEqual(hold.targets, b.targets);
              assert.equal(hold.input, "true");
              assert(hold.time > h.time);
            } else assert.equal(hold.time, h.time);
            assert.equal(hold.live, step === "brake" ? "BRAKE" : "PAUSED");
            await tap(step === "brake" ? brake : pause);
          }
          await live(p, scene);
          await p.waitForFunction(
            (t) => Number(document.querySelector(".simtime").dataset.time) > t + 0.15,
            h.time,
          );
          const final = await shot(step + "-running", false);
          assert.equal(final.input, "false");
        }
        console.log(id, "pass", result.rows.length);
      } catch (e) {
        result.errors.push([id, stage, e.stack.slice(0, 990)]);
        console.error(id, stage, e.message.slice(0, 460));
        await snap(p, id + "-problem").catch(() => {});
      } finally {
        unblock();
        save("scene-ready", result);
        await p.close();
      }
    }
  console.log(
    result.rows.length,
    "states",
    result.errors.length,
    "errors",
    result.issues.length,
    "issues",
  );
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.issues, []);
});
