// Exercise live layout changes with the same two real WebGL views. Narrow
// toolbars must preserve all four actions even as the axes menu appears.
const { run, save, snap, live } = require("./kit.cjs");
const { mode, validate, sizes: main } = require("./focus.cjs");
const { pause } = require("./workspace.cjs");
const assert = require("node:assert/strict");
const edge = [310, 352, 353, 411, 421, 560, 775, 812, 965, 994, 1085].flatMap((w) =>
  [-1, 0, 1].map((n) => [w + n, w > 500 ? Math.round(w * 0.63) : 515]),
);
const shorts = [309, 310, 323, 351, 352, 390, 427].flatMap((w) => [677, 678].map((h) => [w, h]));
const landscape = [280, 320, 365, 383, 384, 385, 664, 665, 666, 692, 693, 694].flatMap((h) =>
  [h > 450 ? 968 : 568, h > 450 ? 993 : 652].map((w) => [w, h]),
);
const samples = [
  [280, 600],
  [309, 480],
  [310, 480],
  [320, 480],
  [351, 640],
  [352, 640],
  [390, 844],
  [653, 280],
  [844, 390],
  [768, 1024],
  [1440, 900],
];
const cases = process.env.ONLY
  ? process.env.ONLY.split(",").map((s) => s.split("x").map(Number))
  : process.env.FULL
    ? [...samples, ...main, ...edge, ...shorts, ...landscape]
    : samples;
const data = { checks: [], issues: [], errors: [] };
const write = () => save("focus-fit", data);
function controls() {
  const bar = document.querySelector(".focus-bar");
  const find = (s) => bar.querySelector(s);
  const fold = Number(bar.dataset.fold);
  const issues = [];
  const buttons = [...bar.querySelectorAll("button")].filter((e) => e.offsetWidth);
  if (!find(".focus-catalog") !== (fold === 2) || !find(".focus-center") !== !!fold)
    issues.push(["missing control", fold]);
  for (const e of buttons) {
    const r = e.getBoundingClientRect(),
      key = e.className;
    if (r.width < 39 || r.height < 39) issues.push(["size", key, r.width, r.height]);
    if (!e.querySelector("svg")?.getBoundingClientRect().width) issues.push(["empty", key]);
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!e.contains(hit)) issues.push(["blocked", key, hit?.className]);
  }
  return { fold, issues };
}
run(async (browser, url) => {
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: "reduce",
    });
    let id = lang;
    p.on("pageerror", (e) => data.errors.push([id, e.message]));
    p.setDefaultTimeout(8000);
    const tc = await p.context().newCDPSession(p);
    const finger = (type, x, y) =>
      tc.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x == null ? [] : [{ x, y, id: 1 }],
      });
    const commands = () =>
      p.locator(".command-reading").evaluateAll((all) => all.map((b) => Number(b.dataset.value)));
    const tap = async (k) => {
      await p.locator(k).first().tap();
      await pause(p);
    };
    try {
      await p.goto(url + "?scene=marine&lang=" + lang, { timeout: 65000 });
      await live(p);
      for (const layout of ["immerse", "study"]) {
        await p.setViewportSize({ width: 390, height: 844 });
        await pause(p);
        await mode(p, layout);
        const seen = new Set();
        for (const [w, h] of cases) {
          id = (lang === "en" ? "en" : "tw") + "-" + layout + "-" + w + "x" + h;
          if (seen.has(id)) continue;
          seen.add(id);
          await p.setViewportSize({ width: w, height: h });
          await pause(p);
          const { fold, issues } = await p.evaluate(controls);
          const { bad, stats } = await validate(p);
          issues.push(...bad);
          const item = { id, fold, stats, issues };
          const act = [280, 320, 390, 844].includes(w);
          if (issues.length || (!process.env.DRY && act)) await snap(p, id);
          if (act) {
            const rect = await p.locator(".world-window").boundingBox();
            const x = rect.x + rect.width * 0.22,
              y = rect.y + rect.height * 0.64;
            if (process.env.AUDIT_DRAG)
              await p.evaluate(() => {
                if (!window.traceInstalled) {
                  window.traceInstalled = true;
                  for (const ev of [
                    "pointerdown",
                    "pointermove",
                    "pointerup",
                    "pointercancel",
                    "resize",
                    "blur",
                    "click",
                    "gotpointercapture",
                    "lostpointercapture",
                  ]) {
                    window.addEventListener(
                      ev,
                      (e) =>
                        window.trace?.push([
                          e.type,
                          e.pointerType,
                          Math.round(e.timeStamp),
                          e.clientX,
                          e.clientY,
                          e.target?.nodeName,
                          e.target?.className?.baseVal ?? e.target?.className,
                          document.querySelector(".world-window")?.dataset.dragging,
                          document.querySelector(".world-window")?.dataset.inputDisabled,
                        ]),
                      true,
                    );
                  }
                }
                window.trace = [];
              });
            if (process.env.MOUSE) {
              await p.mouse.move(x, y);
              await p.mouse.down();
              await p.mouse.move(x + rect.width * 0.21, y - rect.height * 0.2, { steps: 6 });
              await p.mouse.up();
            } else {
              await finger("touchStart", x, y);
              for (let i = 1; i <= 6; i++)
                await finger(
                  "touchMove",
                  x + (rect.width * 0.21 * i) / 6,
                  y - (rect.height * 0.2 * i) / 6,
                );
              await finger("touchEnd");
            }
            await p.waitForTimeout(192);
            item.command = await commands();
            if (item.command.length !== 2 || item.command.every((x) => Math.abs(x) < 1))
              issues.push(["no input", item.command]);
            if (fold) {
              await tap(".focus-bar .layout-select");
              if (!process.env.DRY) await snap(p, id + "-menu");
              const menu = await p.locator(".layout-menu").boundingBox();
              if (
                menu.x < 0 ||
                menu.y < 0 ||
                menu.x + menu.width > w + 0.5 ||
                menu.y + menu.height > h + 0.5
              )
                issues.push(["menu offscreen", menu]);
              if (fold === 2) await p.locator(".layout-menu [data-action=library]").waitFor();
              await tap(".layout-menu [data-action=center]");
            } else await tap(".focus-center");
            await p.waitForTimeout(145);
            item.centered = await commands();
            const notice = await p.locator(".scene-notice").boundingBox();
            const overlay = await p.locator(".viewer").boundingBox();
            if (!notice) issues.push(["missing confirmation"]);
            else if (
              notice.x < overlay.x + overlay.width &&
              overlay.x < notice.x + notice.width &&
              notice.y < overlay.y + overlay.height &&
              overlay.y < notice.y + notice.height
            )
              issues.push(["obscured notice", notice, overlay]);
            if (process.env.AUDIT_DRAG) item.trace = await p.evaluate(() => window.trace);
            if (item.centered.length !== 2 || item.centered.some((x) => x !== 0))
              issues.push(["not centred", item.centered]);
          }
          data.checks.push(item);
          if (issues.length) {
            data.issues.push(item);
            console.log("ISSUE", id, JSON.stringify(issues).slice(0, 260));
          }
        }
        write();
        console.log(lang, layout, data.checks.length, data.issues.length);
      }
    } catch (e) {
      data.errors.push([id, e.stack.slice(0, 860)]);
      await snap(p, id + "-problem").catch(() => {});
    } finally {
      write();
      await p.close();
    }
  }
  assert(data.checks.length);
  assert.equal(data.errors.length + data.issues.length, 0);
});
