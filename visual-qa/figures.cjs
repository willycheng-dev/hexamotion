// Generate real reference illustrations. Each image is a normal screenshot
// of a running distribution after pointer/keyboard input. No hidden overlays,
// modified simulation state or postproduction. Review before copying to docs.
const path = require("node:path");
const assert = require("node:assert/strict");
const { run, live, save, out } = require("./kit.cjs");
const { setPage } = require("./director.cjs");
const { mode } = require("./focus.cjs");
const phone = process.env.PHONE === "1";
const only = process.env.SHOTS?.trim() ? process.env.SHOTS.trim().split(",") : undefined;
const report = { checks: [], errors: [] };

async function illustrate(p, url, lang, id) {
  const first = (s) => p.locator(s).first();
  const wait = (t) => p.waitForTimeout(t);
  const seen = (s) => first(s).isVisible();
  const tap = async (s, t = 125) => {
    if (phone) await first(s).tap();
    else await first(s).click();
    await wait(t);
  };
  const esc = async () => {
    await p.keyboard.press("Escape");
    await wait(200);
  };
  const ready = (s) => first(s).waitFor({ state: "visible", timeout: 20000 });
  const move = async (s, x = 0.5, y = 0.5, steps = 1) => {
    const r = await first(s).boundingBox();
    await p.mouse.move(r.x + x * r.width, r.y + y * r.height, { steps });
  };
  const drag = async (s, x, y, u, v) => {
    if (phone) {
      const tc = await p.context().newCDPSession(p);
      const r = await first(s).boundingBox();
      for (let i = 0; i <= 16; i++) {
        const a = i / 16;
        const points = [
          { id: 0, x: r.x + r.width * (x + a * (u - x)), y: r.y + r.height * (y + a * (v - y)) },
        ];
        await tc.send("Input.dispatchTouchEvent", {
          type: i ? "touchMove" : "touchStart",
          touchPoints: points,
        });
        await wait(23);
      }
      await tc.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await tc.detach();
      return;
    }
    await move(s, x, y);
    await p.mouse.down();
    await move(s, u, v, 16);
    await wait(80);
    await p.mouse.up();
  };
  const langCode = lang === "en" ? "en" : "zh";
  async function photo(label, ms = 440) {
    const file = (phone ? "phone-" : "") + label + "-" + langCode + ".jpg";
    await p.mouse.move(1, 1);
    await wait(ms);
    await p.evaluate(() => document.fonts.ready);
    const visible = await p.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const on = (e) => !!e && e.getClientRects().length > 0;
      return {
        lang: document.documentElement.lang,
        route: location.search,
        overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
        launch: on(q("#launch-preview")),
        loading: on(q(".world-loading")),
        state: q(".world-broadcast")?.textContent,
        engine: q(".ee-engine")?.dataset?.action,
        active: q(".hx-play")?.dataset?.run,
        lenses: [...document.querySelectorAll("canvas")].filter(on).map((e) => [e.width, e.height]),
      };
    });
    assert.equal(visible.lang, lang);
    assert.equal(visible.overflow, 0);
    assert.ok(!visible.launch && !visible.loading);
    if (["play", "path", "maze"].includes(label)) {
      await first(".hx-tip").waitFor({ state: "hidden" });
      await wait(76);
    }
    const image = await p.screenshot({ path: path.join(out, file), quality: 94 });
    assert.ok(image.length >= 25000, file + " appears blank");
    report.checks.push({ file, bytes: image.length, ...visible });
    console.log(file, image.length, visible.lenses.length);
    save("figures", report);
  }
  await setPage(p, url, lang, id);
  await first("#launch-preview").waitFor({ state: "hidden" });
  if (id === "free") {
    await tap('[data-piece="glass"]');
    await tap(".hx-batch", 345);
    await tap('[data-motion="circle"]', 510);
    await photo("play");
    await tap(".clear-balls");
    if (await seen(".hx-mode-menu")) await tap(".hx-mode-menu");
    await tap("[data-game=path]:visible", 655);
    await tap("[data-launch=follow]", 1210);
    await photo("path");
    if (await seen(".hx-mode-menu")) await tap(".hx-mode-menu");
    await tap("[data-game=maze]:visible", 575);
    await tap("[data-course=tide]");
    await tap("[data-launch=play]");
    await ready(".hx-play[data-run=running]");
    await photo("maze", 890);
    return;
  }
  if (id === "engineering") {
    await ready(".ee-grid[data-ready=true]");
    const open = async (k) => {
      const direct = '.ee-nav [data-dialog="' + k + '"]';
      if (await seen(direct)) await tap(direct);
      else {
        await tap(".ee-switcher");
        await tap('.ee-layout-settings [data-dialog="' + k + '"]');
      }
      await ready(".ee-dialog");
    };
    const slot = async (k, target) => {
      if (await seen(target)) return;
      const direct = '.ee-nav [data-switch-panel="' + k + '"]';
      if (await seen(direct)) await tap(direct);
      else {
        await tap(".ee-switcher");
        await tap('.ee-layout-settings [data-switch-panel="' + k + '"]');
      }
      await ready(target);
    };
    await slot("inputs", "[data-page=tasks]");
    await tap("[data-page=tasks]");
    await tap("[data-command=tracking]");
    await slot("signal", ".scope-channel");
    await tap(".scope-channel");
    await tap("[data-channel=length]");
    await ready('.scope[data-signals="3"]');
    await p.waitForFunction(
      () => Number(document.querySelector(".scope")?.dataset.samples) > 148,
      null,
      { timeout: 24000 },
    );
    await photo("scope");
    await tap(".scope-freeze");
    await ready(".scope[data-held=true] .scope-mapping");
    await tap(".scope-size");
    await ready(".scope[data-held=true] [data-mark=delta]");
    await photo("cursors", 710);
    await tap(".scope-size");
    await tap(".scope-freeze");
    await open("controller");
    await tap("[data-tab=compare]");
    await tap("[data-study=start]");
    await first("[data-job=ready]").waitFor({ timeout: 90000 });
    await photo("controller");
    await esc();
    await tap(".bench-aux");
    await tap("[data-window-link=geometry]");
    await ready(".geo-table");
    await photo("datum");
    return;
  }
  await live(p, id);
  const world = ".world-window";
  const angle = async (v) => {
    await tap(".shot-select", 244);
    await tap('[data-shot="' + v + '"]', 480);
  };
  if (id === "marine") {
    await drag(world, 0.35, 0.75, 0.564, 0.239);
    await photo("marine", 4330);
    if (!phone) {
      await tap(".mast-nav button");
      await ready(".studio-dialog .catalog-search input");
      await first(".studio-dialog .reel video[data-ready=true]").waitFor({ state: "attached" });
      await p.waitForFunction(
        () => document.querySelector(".studio-dialog video")?.currentTime > 0.42,
      );
      await photo("library", 255);
      await esc();
    }
    await mode(p, "study");
    await tap(".open-meter:visible", 264);
    await tap("[data-layer=level]", 900); // the panel leaves before its button is looked up
    if (await seen(".rig-meter")) await tap(".rig-meter .meter-actions button:last-child");
    await ready(".rig-inline .tool-readout:visible");
    await photo("level", 846);
    await tap(".viewer .select-cam:visible");
    await tap(".rig-gallery [data-angle=payload]");
    await photo("payload", 895);
    return;
  }
  if (id === "flight") {
    await drag(world, 0.448, 0.55, 0.722, 0.656);
    await photo("flight", 350);
    await angle(1);
    await photo("cockpit");
    return;
  }
  if (id === "driving") {
    await drag(world, 0.46, 0.408, 0.616, 0.229);
    if (!phone) await photo("racing", 390);
    await tap(".station-film");
    await ready(".director-portal canvas");
    await wait(720);
    await tap("[data-film-tab=motion]");
    await tap("[data-move=reveal]");
    await tap("[data-go=play]");
    await wait(1520);
    await tap("[data-go=play]");
    await photo("director");
    return;
  }
  if (id === "cinema") {
    await photo("cinema", 920);
    await angle(2);
    await photo("front-seat", 418);
    return;
  }
  await photo(id, 1150);
}

run(async (browser, url) => {
  const list = phone
    ? ["marine", "free", "engineering", "driving"]
    : ["marine", "flight", "driving", "free", "engineering", "cinema"];
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    for (const id of only || list) {
      const p = await browser.newPage({
        viewport: phone ? { width: 400, height: 798 } : { width: 1440, height: 900 },
        hasTouch: phone,
        isMobile: phone,
        deviceScaleFactor: Number(process.env.DPR || (phone ? 2 : 1)),
      });
      p.on("pageerror", (e) => report.errors.push([lang, id, e.message]));
      p.on("response", (r) => {
        if (r.status() >= 400) report.errors.push([lang, id, r.url(), r.status()]);
      });
      p.setDefaultTimeout(12000);
      try {
        await illustrate(p, url, lang, id);
      } catch (e) {
        await p
          .screenshot({ path: path.join(out, id + "-" + lang + "-error.jpg") })
          .catch(() => {});
        console.error(lang, id, String(e));
        report.errors.push([lang, id, String(e.stack || e).slice(0, 940)]);
      } finally {
        await p.close();
        save("figures", report);
      }
    }
  }
  assert.deepEqual(report.errors, []);
});
