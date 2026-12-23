/**
 * Drive the floating platform to the corners and keep overlays live. In
 * inspection, combine a measurement layer, the camera and the rig tools.
 * Reads actual DOM boxes, computed visibility and pointer hit targets.
 */
const assert = require("node:assert/strict");
const { run, live, snap, save } = require("./kit.cjs");
const { mode } = require("./focus.cjs");
const { pause } = require("./workspace.cjs");
const out = { checks: [], issues: [], errors: [] };
const sample = (
  process.env.ONLY || "1440x900,320x480,390x844,844x390,568x320,280x600,768x1024,653x280"
)
  .split(",")
  .map((s) => s.split("x").map(Number));

function scan() {
  const area = document.querySelector(".workspace.has-world");
  const layout = area.closest(".studio").dataset.layout;
  const isStudy = layout === "study";
  const selectors = [
    ".focus-bar button",
    ".world-channel",
    ".world-cue",
    ".gesture-values",
    ".scene-notice",
    ".mobile-readback",
    ".seismic-trace",
  ];
  if (isStudy)
    selectors.push(
      ".viewer .view-toolbar button",
      ".viewer .select-cam",
      ".viewer .open-meter",
      ".viewer .rig-inline",
    );
  else selectors.push(".viewer");
  const seen = [],
    visible = {},
    issues = [];
  const coords = (r) => [r.x, r.y, r.width, r.height].map(Math.round);
  function drawn(e) {
    if (!e?.clientWidth) return false;
    for (let el = e; el && el !== area; el = el.parentElement) {
      const c = getComputedStyle(el);
      if (c.visibility !== "visible" || parseFloat(c.opacity) < 0.05) return false;
    }
    return true;
  }
  for (const sel of selectors)
    for (const item of area.querySelectorAll(sel)) {
      if (!drawn(item)) continue;
      const key =
        sel +
        (item.matches("button")
          ? ":" + (item.title || item.getAttribute("aria-label") || item.textContent)
          : "");
      const r = item.getBoundingClientRect();
      visible[key] = coords(r);
      if (r.x < -0.5 || r.y < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)
        issues.push(["outside", key, coords(r)]);
      if (
        item !== area.querySelector(".viewer") &&
        (item.scrollWidth > item.clientWidth + 2 || item.scrollHeight > item.clientHeight + 2)
      )
        issues.push([
          "overflow",
          key,
          item.scrollWidth,
          item.clientWidth,
          item.scrollHeight,
          item.clientHeight,
        ]);
      if (item.matches("button:not(:disabled),.world-channel")) {
        const target = item.querySelector(".shot-select") || item;
        const b = target.getBoundingClientRect();
        if (!target.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)))
          issues.push(["hit", key]);
        if (
          !target.innerText.trim() &&
          ![...target.querySelectorAll("svg")].some((svg) => svg.getBoundingClientRect().width)
        )
          issues.push(["empty", key]);
      }
      for (const [name, b] of seen)
        if (
          r.left + 1 < b.right &&
          r.right - 1 > b.left &&
          r.top + 1 < b.bottom &&
          r.bottom - 1 > b.top
        )
          issues.push(["overlap", key, name]);
      seen.push([key, r]);
    }
  if (isStudy) {
    const tools = area.querySelectorAll(".viewer .view-toolbar button");
    if ([...tools].filter(drawn).length !== 5 || !drawn(area.querySelector(".viewer .select-cam")))
      issues.push(["missing tools"]);
  }
  if (!isStudy) {
    const gauge = area.querySelector(".mobile-readback,.seismic-trace");
    if (gauge && !drawn(gauge)) issues.push(["hidden gauge", gauge.className]);
  }
  return { layout, visible, issues };
}

run(async (browser, url) => {
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    for (const scene of (process.env.WORLDS || "driving,seismic").split(",")) {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: "reduce",
      });
      const tc = await p.context().newCDPSession(p);
      const finger = (type, x, y) =>
        tc.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: x == null ? [] : [{ x, y, id: 1 }],
        });
      let name = lang + "-" + scene;
      p.on("pageerror", (e) => out.errors.push([name, e.stack?.slice(0, 450)]));
      p.setDefaultTimeout(8000);
      const loc = (s) => p.locator(s).first();
      const tap = async (s) => {
        await loc(s).tap();
        await pause(p);
      };
      async function drag(sel, x, y) {
        const b = await loc(sel).boundingBox(),
          u = b.x + b.width / 2,
          v = b.y + b.height / 2;
        await finger("touchStart", u, v);
        for (let i = 1; i <= 6; i++)
          await finger("touchMove", u + ((x - u) * i) / 6, v + ((y - v) * i) / 6);
        await finger("touchEnd");
        await pause(p);
      }
      async function check(k, photo = false) {
        await p.waitForTimeout(181);
        const id = name + "-" + k,
          r = await p.evaluate(scan);
        out.checks.push({ id, ...r });
        if (r.issues.length) {
          out.issues.push([id, r.issues]);
          console.log("ISSUE", id, JSON.stringify(r.issues).slice(0, 312));
        }
        if ((photo && !process.env.DRY) || r.issues.length) await snap(p, id);
      }
      try {
        await p.goto(url + "?scene=" + scene + "&lang=" + lang, { timeout: 60000 });
        await live(p, scene);
        await mode(p, "immerse");
        for (const [width, height] of sample) {
          name = [lang, scene, width + "x" + height].join("-");
          await p.setViewportSize({ width, height });
          await pause(p);
          await loc(".pip-grip").press("Home");
          await check("rest", true);
          await drag(".pip-grip", 35, height - 10);
          await check("left", true);
          await drag(".pip-grip", width - 8, 44);
          await check("high");
          await drag(".pip-size", 12, height - 4);
          await check("large", true);
          await tap(".focus-stop");
          await check("stopped");
          await tap(".focus-stop");
          await check("released", true);
          await loc(".pip-grip").press("Home");
          await pause(p);
          await finger("touchStart", width * 0.33, height * 0.49);
          await finger("touchMove", width * 0.25, height * 0.41);
          await finger("touchMove", width * 0.26, height * 0.37);
          await check("thumb", true);
          assert(out.checks.at(-1).visible[".gesture-values"], "Missing drag readout");
          await finger("touchEnd");
          await pause(p);
        }
        if (scene === "driving") {
          await tap(".pip-expand");
          await loc(".viewer .open-meter").waitFor();
          await tap(".viewer .open-meter");
          await tap("[data-layer=level]");
          if (await loc(".rig-meter").isVisible()) await p.keyboard.press("Escape");
          await loc(".viewer .rig-inline").waitFor();
          await tap(".viewer .select-cam");
          await tap(".rig-gallery [data-angle=payload]");
          await loc(".viewer [data-angle-current=payload]").waitFor({ state: "attached" });
          await p.waitForTimeout(670);
          for (const [width, height] of sample) {
            name = [lang, scene, width + "x" + height].join("-");
            await p.setViewportSize({ width, height });
            await pause(p);
            await check("inspect", true);
            const tool = (i) => ".viewer .view-toolbar button:nth-of-type(" + i + ")";
            await tap(tool(4));
            assert.equal(await loc(tool(4)).getAttribute("aria-pressed"), "true");
            await tap(tool(4));
            await tap(tool(1));
            await check("reset");
            await tap(tool(3));
            await check("push");
            await tap(tool(1));
          }
          await tap(".viewer .view-toolbar button:nth-of-type(5)");
          await check("exploded", true);
          await mode(p, "immerse");
          assert.equal(
            await loc(".viewer .view-toolbar button:nth-of-type(5)").getAttribute("aria-pressed"),
            "false",
          );
          assert(await loc(".focus-pause").isEnabled(), "exploded state stuck");
        }
      } catch (e) {
        out.errors.push([name, e.stack?.slice(0, 720)]);
        await snap(p, name + "-error").catch(() => {});
      } finally {
        await p.close();
        save("hud", out);
      }
      console.log(name, out.checks.length, out.errors.length);
    }
  }
  console.log(out.errors);
  assert(out.checks.length);
  assert.equal(out.errors.length + out.issues.length, 0);
});
