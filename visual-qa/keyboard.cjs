// Focus the real search field, then reproduce a smaller visual viewport at
// the CSS variable boundary. This exercises layout, not an OS keyboard.
const assert = require("node:assert/strict");
const { run, live, save, snap } = require("./kit.cjs");
run(async (b, url) => {
  const report = { cases: [], errors: [], failures: [] };
  for (let lang of ["zh-Hant", "en"]) {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => report.errors.push(e.message));
    await p.goto(url + "?scene=marine&sheet=catalog&lang=" + lang, { timeout: 70000 });
    await live(p);
    await p.locator("dialog .scene-entry").first().waitFor();
    await p.waitForTimeout(480);
    const input = p.locator(".catalog-search input");
    for (const [width, height, visible] of [
      [320, 568, 305],
      [360, 740, 376],
      [390, 844, 509],
      [412, 915, 550],
      [480, 320, 145],
      [568, 320, 151],
      [667, 375, 177],
      [844, 390, 184],
      [896, 414, 210],
      [768, 1024, 662],
      [1024, 1366, 932],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(245);
      await input.tap();
      await input.fill(lang === "en" ? "driv" : "車輛");
      await p.locator("dialog .scene-entry[data-row=driving]").waitFor({ state: "attached" });
      await p.locator(".studio-dialog").evaluate((n, visible) => {
        n.style.setProperty("--visible-height", visible + "px");
        n.style.setProperty("--keyboard-inset", innerHeight - visible + "px");
      }, visible);
      await p.waitForTimeout(200);
      const key = "keyboard-" + lang + "-" + width;
      const c = await p.evaluate((visible) => {
        const get = (s) => document.querySelector("dialog " + s);
        const issues = [],
          boxes = {};
        for (const name of [
          ".catalog-search input",
          ".catalog-search button",
          ".scene-launch",
          ".sheet-heading .icon-btn",
          ".sheet-stop",
          ".scene-preview",
          ".reel-enter",
        ]) {
          const e = get(name);
          if (!e) {
            issues.push(name + " absent");
            continue;
          }
          const r = e.getBoundingClientRect();
          boxes[name] = [r.x, r.y, r.width, r.height].map(Math.round);
          if (!r.width && [".scene-preview", ".reel-enter"].includes(name)) continue;
          if (name === ".scene-launch" && r.height < 44) issues.push(name + " small target");
          const cx = r.x + r.width / 2,
            cy = r.y + r.height / 2,
            hit = document.elementFromPoint(cx, cy);
          if (
            !r.width ||
            !r.height ||
            !hit ||
            !e.contains(hit) ||
            cy > visible ||
            e.clientWidth + 2 < e.scrollWidth ||
            r.x < 0 ||
            r.right > innerWidth + 1
          )
            issues.push(name + " blocked or clipped");
        }
        const list = get(".scene-queue");
        if (list.clientHeight < 42) issues.push("rows too short");
        return { boxes, issues };
      }, visible);
      report.cases.push({ key, width, height, visible, ...c });
      if (c.issues.length) {
        console.log(key, JSON.stringify(c));
        report.failures.push(key);
      }
      if (c.issues.length || [320, 390, 568, 844].includes(width)) await snap(p, key);
      save("keyboard", report);
      await input.fill("");
      await input.blur();
      await p.locator(".studio-dialog").evaluate((n) => {
        n.style.removeProperty("--visible-height");
        n.style.removeProperty("--keyboard-inset");
      });
    }
    await p.close();
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.failures, []);
});
