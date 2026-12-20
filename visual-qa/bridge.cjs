// Exercise the built site's optional browser tool interface without connecting
// to an external service. Only the host's registration hook is simulated.
const assert = require("node:assert/strict");
const { run, snap, save } = require("./kit.cjs");
const { inspect } = require("./playroom.cjs");
run(async (browser, url) => {
  const errors = [],
    checks = [];
  for (const locale of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    for (const size of (process.env.ONLY || "320x480,390x844,844x390,768x1024,1440x900").split(
      ",",
    )) {
      const [width, height] = size.split("x").map(Number);
      const id = (locale === "en" ? "en-" : "tw-") + size;
      const p = await browser.newPage({
        viewport: { width, height },
        hasTouch: width < 1000,
        isMobile: width < 1000,
      });
      p.setDefaultTimeout(10000);
      p.on("pageerror", (e) => errors.push([id, e.message]));
      const invoke = (name, args = {}) =>
        p.evaluate(([key, data]) => window.exposed.get(key).execute(data), [name, args]);
      const state = () => invoke("read_stewart_state");
      const picture = async (label) => {
        const name = id + "-" + label;
        await p.waitForTimeout(325);
        const check = await p.evaluate(inspect);
        checks.push({ id: name, ...check });
        if (check.issues.length) errors.push([name, check.issues]);
        if (!process.env.DRY || check.issues.length) await snap(p, name);
      };
      try {
        await p.addInitScript(() => {
          const exposed = (window.exposed = new Map());
          Object.defineProperty(document, "modelContext", {
            value: {
              registerTool(tool, { signal }) {
                if (exposed.has(tool.name)) window.registeredTwice = true;
                exposed.set(tool.name, tool);
                signal.addEventListener("abort", () => {
                  if (exposed.get(tool.name) === tool) exposed.delete(tool.name);
                });
              },
            },
          });
        });
        await p.goto(url + "?panel=free&lang=" + locale, { timeout: 60000 });
        await p.waitForFunction(() => window.exposed.size === 7, null, { timeout: 60000 });
        await p.locator("#launch-preview").waitFor({ state: "hidden" });
        assert.equal((await state()).panel, "free");
        assert.equal((await state()).objectCount, 0);
        await invoke("set_stewart_pose", { pose: [0, 0, 0.48, 0, 0.04, 0] });
        await p.waitForFunction(() => Number(document.querySelector(".hx-play")?.dataset.x) > 0.02);
        await picture("drive");
        await invoke("start_ball_centering");
        await p.locator(".hx-play[data-task=center]").waitFor();
        assert.equal((await state()).objectCount, 0);
        await invoke("set_ball_circle", { enabled: true, direction: -1 });
        await p.locator(".hx-play[data-task=circle]").waitFor();
        await invoke("set_stewart_drawn_path", { preset: "heart", enabled: true });
        await p.locator(".hx-play[data-task=path]").waitFor();
        await picture("path");
        await p.locator(".station-tabs a").nth(2).click();
        await p.locator(".ee-grid[data-ready=true] .hx-holder canvas").first().waitFor();
        assert.equal((await state()).panel, "engineering");
        for (const [kind, key, angle] of [
          ["challenge", "energy", "track"],
          ["maze", "tide", "board"],
        ]) {
          const cmd = { kind, id: key };
          await invoke("start_stewart_game", cmd);
          const visible = p.locator(
            ".hx-play[data-play=" + kind + "][data-active=true][data-course-id=" + key + "]",
          );
          await visible.waitFor();
          await visible
            .locator("[data-angle-current=" + angle + "]")
            .waitFor({ state: "attached" });
          const param = new URL(p.url()).searchParams;
          assert.equal(param.get("panel"), kind);
          assert.equal(param.get(kind), key);
          assert.equal((await state()).game.key, key);
          await visible.locator(".hx-screen .hx-holder canvas").first().waitFor();
          assert.equal(
            (await state()).paused,
            false,
            "A fresh game inherited an engineering pause",
          );
          await p.waitForFunction(
            () => document.querySelector(".hx-play")?.dataset.run === "running",
          );
          if (kind === "challenge") {
            // Deliberately leaving a live run must still hold the exact score,
            // even on a Space keypress. Then come back and resume it.
            const tab = (i) => p.locator(".station-tabs a").nth(i).click();
            await tab(2);
            await p.locator(".ee-grid[data-ready=true]").waitFor();
            await p
              .locator(".ee-engine .hx-pause[data-paused=true]")
              .first()
              .waitFor({ state: "attached" });
            const held = await state();
            assert.equal(held.paused, true);
            await p.evaluate(() => document.activeElement.blur());
            await p.keyboard.press("Space");
            await p.waitForTimeout(310);
            assert.equal((await state()).paused, true);
            assert.equal((await state()).game.elapsed, held.game.elapsed);
            await tab(1);
            await visible.waitFor();
            assert.equal((await state()).paused, true);
            await visible.locator(".hx-pause").first().click();
            assert.equal((await state()).paused, false);
          }
          await invoke("set_stewart_joystick", { x: 0.45, y: -0.35 });
          await p.waitForFunction(
            () => Number(document.querySelector(".hx-play")?.dataset.x) > 0.01,
          );
          await invoke("set_stewart_joystick", { x: 0, y: 0 });
          await picture(key);
        }
        await p.locator(".hx-brake:visible").first().click();
        assert.equal((await state()).estop, true);
        await assert.rejects(
          () => invoke("start_stewart_game", { kind: "challenge", id: "center" }),
          /emergency stop/,
        );
        assert.equal((await state()).maze, "tide");
        await p.locator(".hx-brake:visible").first().click();
        await p.evaluate(() => {
          window.lastReader = window.exposed.get("read_stewart_state");
        });
        await p.locator(".station-tabs a").first().click();
        await p.waitForFunction(() => window.exposed.size === 0);
        await assert.rejects(
          () => p.evaluate(() => window.lastReader.execute({})),
          /no longer active/,
        );
        await p.locator(".station-tabs a").nth(1).click();
        await p.waitForFunction(() => window.exposed.size === 7);
        assert.equal(await p.evaluate(() => !!window.registeredTwice), false);
        assert.equal((await state()).panel, "maze");
        console.log("pass", id);
      } catch (e) {
        await snap(p, id + "-error").catch(() => {});
        const detail = String(e.stack || e).slice(0, 600);
        console.error(id, detail);
        errors.push([id, detail]);
      } finally {
        await p.close();
        save("bridge", { checks, errors });
      }
    }
  }
  assert.deepEqual(errors, []);
});
