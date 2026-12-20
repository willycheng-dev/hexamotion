const { run, snap, save, live } = require("./kit.cjs");
const { pause } = require("./workspace.cjs");
const { inspectWindow } = require("./lab-windows.cjs");
const assert = require("node:assert/strict");
const sample = [
  [1440, 900],
  [390, 844],
  [844, 390],
  [320, 480],
  [280, 600],
  [768, 1024],
  [568, 320],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1920, 1080],
  [360, 640],
  [820, 1180],
  [667, 375],
  [480, 320],
  [812, 375],
  [653, 280],
  [320, 568],
  [375, 667],
  [430, 932],
  [344, 882],
  [960, 540],
  [800, 600],
];
const points = [
  [360, 603],
  [420, 785],
  [760, 510],
  [760, 698],
  [980, 650],
  [1400, 649],
  [1550, 780],
  [750, 750],
  [600, 601],
  [1080, 672],
  [1024, 1080],
  [600, 435],
  [720, 385],
  [830, 702],
  [832, 617],
  [684, 499],
  [638, 522],
  [636, 590],
  [555, 782],
  [585, 533],
  [593, 481],
  [590, 422],
  [532, 389],
  [511, 536],
  [624, 654],
  [319, 478],
  [512, 336],
  [307, 550],
  [376, 610],
  [480, 461],
  [666, 390],
  [545, 352],
  [327, 638],
  [386, 742],
  [810, 940],
  [821, 1180],
  [961, 650],
  [683, 345],
  [720, 670],
];
const sizes = process.env.ONLY
  ? process.env.ONLY.split(",").map((q) => q.split("x").map(Number))
  : process.env.FULL
    ? [...sample, ...points.flatMap(([w, h]) => [-1, 0, 1].map((d) => [w + d, h + d]))]
    : sample;
const langs = (process.env.LOCALE || "zh-Hant,en").split(",");
let scene = process.env.START || "manual";
const checks = [],
  errors = [];
const saveData = () => save("windows", { checks, errors });
const selected = (key) => !process.env.VIEWS || process.env.VIEWS.split(",").includes(key);
async function route(p, key) {
  await p.evaluate((k) => {
    const url = new URL(location.href);
    url.searchParams.set("sheet", k);
    history.replaceState({}, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, key);
  await p.locator('dialog.console-sheet[open][data-sheet="' + key + '"]').waitFor();
  await pause(p);
}
async function testSheet(p, code, key) {
  const d = "dialog.console-sheet[open] ";
  const cases = async (id, change) => {
    if (!selected(id)) return;
    for (const [w, h] of sizes) {
      const name = code + "-" + id + "-" + w + "x" + h;
      await p.setViewportSize({ width: w, height: h });
      await pause(p);
      if (change && (await change())) await pause(p);
      await p.waitForFunction(() => !document.querySelector(".console-sheet")?.style.transform);
      const result = await p.evaluate(inspectWindow);
      const cells = result.cells || {};
      if (id === "telemetry" || id === "rods") {
        if (!cells[".scope-plot"] || cells[".scope-plot"][3] < 45)
          result.issues.push(["missing chart", cells[".scope-plot"]]);
        if (!cells[id === "telemetry" ? ".cs-face" : ".cs-leg-bank"])
          result.issues.push(["empty bank"]);
      }
      if (["tools", "modes", "lenses"].includes(id)) {
        const expected = await p.evaluate((view) => {
          const panel = document.querySelector(".cs-toolkit");
          const shown = (s) =>
            [...panel.querySelectorAll(s)].filter((e) => e.offsetWidth && e.offsetHeight);
          const count = shown(
            view === "tools"
              ? ".cs-keypad button"
              : view === "modes"
                ? "[data-destination]"
                : "[data-angle]",
          ).length;
          const images = [...shown("img")];
          return {
            count,
            links: shown(".cs-shortcuts a,.cs-shortcuts button").length,
            failed: images.filter((e) => e.complete && !e.naturalWidth).map((e) => e.src),
          };
        }, id);
        if (
          expected.count !== (id === "tools" ? 9 : id === "lenses" && scene !== "manual" ? 7 : 6) ||
          expected.failed.length ||
          expected.links !== 4
        )
          result.issues.push(["shelf", expected]);
      }
      if (key === "help") {
        const r = cells[".lesson-surface"];
        if (!r || r[3] < 82 || r[2] < 214) result.issues.push(["practice viewport", r]);
        const data = await p.evaluate(() => {
          const canvas = document.querySelector(".lesson-surface canvas");
          const frame = canvas.getBoundingClientRect();
          const rect = [canvas.width, canvas.height, frame.width, frame.height];
          return [
            canvas.dataset.ready,
            ...rect,
            ...Array.from(document.querySelectorAll(".lesson-probe circle:first-child"))
              .filter((e) => getComputedStyle(e.parentElement.parentElement).opacity === "1")
              .map((e) => {
                const p = e.getBoundingClientRect();
                return Math.min(
                  p.left - frame.left,
                  frame.right - p.right,
                  p.top - frame.top,
                  frame.bottom - p.bottom,
                );
              }),
          ];
        });
        if (!data[0] || data[1] <= 0 || data[2] <= 0 || data.slice(5).some((d) => d < 0.5))
          result.issues.push(["preview", data]);
        if (id === "instrument" && !cells[".instrument-face"]) result.issues.push(["no input"]);
      }
      if (id === "leg" && (!cells[".leg-drawing"] || !cells[".cs-rod-values"]))
        result.issues.push(["no drawing or readings"]);
      checks.push({ id: name, ...result });
      if (result.issues.length && process.env.PRINT)
        console.log("ISSUE", name, JSON.stringify(result.issues.slice(0, 4)));
      if (!process.env.DRY || (result.issues.length && process.env.LOG_SNAPS)) await snap(p, name);
    }
    saveData();
    console.log("OK", id, checks.length, checks.filter((c) => c.issues.length).length);
  };
  const find = (k) => p.locator(d + k).first();
  const tap = async (k) => {
    await find(k).click();
    await pause(p);
  };
  const set = async (sel) => {
    if (!(await find(sel).isVisible())) return false;
    if ((await find(sel).getAttribute("aria-pressed")) === "true") return false;
    await tap(sel);
    return true;
  };
  if (key === "telemetry") {
    await cases("telemetry");
    await cases("rods", () => set("[data-bank=legs]"));
    if (selected("held")) {
      await tap(".scope-freeze");
      await cases("held");
      await tap(".scope-freeze");
    }
    if (selected("signals")) {
      await tap(".scope-channel");
      await tap("[data-channel=travel]");
      await cases("signals");
    }
    if (selected("full")) {
      await tap(".scope-size");
      await cases("full");
    }
  } else if (key === "leg") {
    await cases("leg");
    if (selected("limits") && scene === "manual") {
      await find(".ee-entry input").fill("735");
      await find(".ee-entry input").press("Enter");
      await find(".cs-tuning [data-limit=true]").waitFor();
      await cases("limits");
    }
  } else if (key === "tools") {
    await cases("tools", () => set("[data-shelf-pick=platform]"));
    await cases("modes", () => set("[data-shelf-pick=modes]"));
    await cases("lenses", async () => {
      const button = "[data-shelf-pick=lenses]";
      return set((await find(button).isVisible()) ? button : "[data-shelf-pick=platform]");
    });
  } else if (key === "help") {
    if (scene === "manual") {
      for (const id of ["tilt", "translate", "twist", "launch", "push"]) {
        if (!selected(id)) continue;
        await tap('[data-lesson="' + id + '"]');
        await find(".lesson-surface canvas[data-ready=true]").waitFor();
        await cases(id);
      }
    } else {
      await find(".lesson-surface canvas[data-ready=true]").waitFor();
      await cases("single");
      if (selected("pair")) {
        await tap("[data-lesson=pair]");
        await cases("pair");
      }
      if (selected("instrument")) {
        await tap(".coach-next");
        await cases("instrument");
      }
    }
  } else await cases(key);
}
async function sheets(browser, url) {
  for (const lang of langs) {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      hasTouch: !process.env.DESKTOP,
      isMobile: !process.env.DESKTOP,
      deviceScaleFactor: 1,
      reducedMotion: process.env.MOTION ? "no-preference" : "reduce",
    });
    const code = lang === "en" ? "en" : "tw";
    p.on("pageerror", (e) => errors.push([code, e.stack?.slice(0, 590)]));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push([code, m.text().slice(0, 230)]);
    });
    p.setDefaultTimeout(8800);
    try {
      await p.goto(url + "?lang=" + lang + "&scene=" + scene, { timeout: 48000 });
      await p.locator(".studio .webgl canvas").first().waitFor({ timeout: 50000 });
      await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 25000 });
      if (scene !== "manual") await live(p, scene);
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(1150);
      for (const app of (process.env.WORLDS || scene).split(",")) {
        if (app !== scene) {
          await p.setViewportSize({ width: 1440, height: 900 });
          await pause(p);
          await p.evaluate((id) => {
            const u = new URL(location.href);
            u.searchParams.delete("sheet");
            u.searchParams.set("scene", id);
            history.replaceState({}, "", u);
            window.dispatchEvent(new PopStateEvent("popstate"));
          }, app);
          scene = app;
          await live(p, scene);
        }
        for (const key of (process.env.SHEETS || "telemetry,leg").split(",")) {
          await p.setViewportSize({ width: 1440, height: 900 });
          await pause(p);
          await route(p, key);
          await testSheet(p, process.env.WORLDS ? code + "-" + scene : code, key);
        }
      }
    } catch (e) {
      errors.push([code, e.stack?.slice(0, 1050)]);
      await snap(p, code + "-abort").catch(() => {});
    } finally {
      await p.close();
      saveData();
    }
  }
  console.log({
    states: checks.length,
    issues: checks.filter((c) => c.issues.length).length,
    errors: errors.slice(0, 3),
  });
  assert(!errors.length && !checks.some((c) => c.issues.length) && checks.length);
}
if (require.main === module) run(sheets);
module.exports = { route, inspectWindow };
