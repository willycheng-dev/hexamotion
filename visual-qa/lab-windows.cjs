const { run, save, snap } = require("./kit.cjs");
const { pause } = require("./workspace.cjs");
const assert = require("node:assert/strict");
const reference = [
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
];
const edges = [
  [505, 425],
  [475, 436],
  [380, 640],
  [360, 610],
  [850, 852],
  [940, 631],
  [830, 590],
  [507, 682],
  [366, 510],
  [762, 930],
  [882, 675],
  [771, 900],
  [972, 698],
  [1200, 815],
  [674, 540],
  [689, 479],
  [715, 580],
  [721, 638],
  [935, 605],
  [512, 573],
  [305, 510],
  [493, 368],
  [564, 421],
];
const sizes = process.env.ONLY
  ? process.env.ONLY.split(",").map((q) => q.split("x").map(Number))
  : process.env.FULL
    ? [...reference, ...edges.flatMap(([w, h]) => [-1, 0, 1].map((d) => [w + d, h + d]))]
    : reference;
function inspectWindow() {
  const D = document.querySelector("dialog.ee-dialog[open],dialog.console-sheet[open]"),
    issues = [],
    cells = {},
    others = [],
    scroll = [];
  if (!D) return { issues: [["missing", "dialog"]] };
  const dim = (b) => [b.left, b.top, b.width, b.height].map(Math.round);
  const rect = (e) => e.getBoundingClientRect();
  const W = innerWidth,
    H = innerHeight;
  const dr = rect(D);
  const overlaps = (a, b) =>
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.3 &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.3;
  const name = (e) =>
    e.dataset?.tab ||
    e.dataset?.pick ||
    e.dataset?.link ||
    e.dataset?.control ||
    e.dataset?.trial ||
    e.dataset?.dismiss ||
    e.dataset?.study ||
    e.dataset?.window ||
    e.getAttribute("aria-label") ||
    e.getAttribute("class") ||
    e.textContent.trim().slice(0, 14);
  const active = document.querySelector("dialog[open] .console-fly");
  if (dr.x < -0.85 || dr.y < -0.85 || dr.right > W + 0.85 || dr.bottom > H + 0.85)
    issues.push(["outside", "dialog", ...dim(dr)]);
  if (document.documentElement.scrollWidth > W + 1)
    issues.push(["document", "width", document.documentElement.scrollWidth]);
  if (!D.matches(":modal")) issues.push(["nonmodal", "dialog"]);
  for (const sel of [
    ".sheet-heading",
    ".sheet-body",
    ".cs-face",
    ".cs-leg-bank",
    ".cs-rod",
    ".cs-rod-info",
    ".cs-rod-stack",
    ".cs-rod-values",
    ".leg-drawing",
    ".cs-ruler",
    ".cs-toolkit",
    ".cs-keypad",
    ".cs-destinations",
    ".rig-cameras",
    ".cs-guide",
    ".lesson-surface",
    ".lesson-output",
    ".coach-goal",
    ".coach-instruction",
    ".coach-column",
    ".coach-actions",
    ".instrument-face",
    ".scope-plot",
    ".lab-monitor",
    ".lab-camera",
    ".lab-crown",
    ".lab-nav",
    ".lab-surface",
    ".lab-aside",
    ".lab-tune",
    ".lab-live",
    ".study-plot",
    ".scope",
    ".study-data",
    ".lab-scroll",
    ".lab-lower",
    ".console-fly",
  ]) {
    const e = D.querySelector(sel);
    if (e?.clientWidth > 0) cells[sel] = dim(rect(e));
  }
  const studio = D.matches(".console-sheet");
  const textItems =
    (studio
      ? "a,.lesson-output span,.lesson-surface,.lesson-text,.coach-goal h4,.coach-heading h3,.coach-track>div:first-child,.coach-scale,.gesture-lesson .instrument-face,.coach-instruction h4,.coach-instruction small,.coach-reminder,.sheet-heading h2,.eyebrow,.cs-readout-bar time,.cs-readout-bar>span,.cs-subhead,.cs-sampling>span,.cs-rod-values dt,.cs-rod-values dd,.ee-horizon,.cs-band>span,.cs-tuning>div,.cs-scene-lock p,.leg-drawing header>span,.leg-drawing>svg,.leg-drawing>div span,.cs-ruler .ee-actual,.cs-ruler .ee-entry em,"
      : "") +
    "button,input:not([type=hidden]),textarea,select,label,details>summary,.lab-crown h2,.lab-crown>span,.lab-title h3,.lab-title>small,.lab-title>svg,.lab-warning,.lab-note,.ctl-radar svg[role],.ctl-radar>div,.ctl-text,.ee-readouts>div,.ee-data-list :is(dt,dd),.scrub-value small,.ctl-rate strong,.scope-live,.scope-tag,.scope-plot,.scope-mapping>[data-mark=delta],.study-stamp>span,.study-status,.study-line>span,.study-line>b,.study-summary>span,.study-summary>b,.study-describe>p,.study-blank>p,.study-diagram,.cut-read span,.trial-about h3,.trial-id,.trial-topline,.program-result b,.tape-head,.archive-files p,.cut-clock p,.cut-empty p,.cut-empty h3,.guide-info p,.guide-sources a,.lab-link span,[data-qa-text]";
  for (const el of (active || D).querySelectorAll("*")) {
    if (el instanceof SVGElement && el.ownerSVGElement) {
      // SVG text has no CSS scrolling box. Check the transformed glyphs
      // against the containing viewport instead of rounding scrollWidth.
      // The moving artificial horizon is intentionally masked by its circular dial.
      if (
        el.localName === "text" &&
        el.getClientRects().length &&
        !el.closest(".ee-horizon g[clip-path]")
      ) {
        const b = rect(el),
          r = rect(el.ownerSVGElement);
        if (
          b.width &&
          (b.left < r.left - 1.4 ||
            b.top < r.top - 1.4 ||
            b.right > r.right + 1.4 ||
            b.bottom > r.bottom + 1.4)
        )
          issues.push(["svg-clip", name(el), ...dim(b)]);
      }
      continue;
    }
    if (!el.clientWidth || getComputedStyle(el).visibility === "hidden" || el.matches("canvas"))
      continue;
    const b = rect(el);
    if (!b.width) continue;
    const k = name(el),
      css = getComputedStyle(el);
    // An explicit one-pixel, clipped live region is only for screen readers.
    if (
      el.matches("output.instrument-command") &&
      css.clipPath === "inset(50%)" &&
      b.width === 1 &&
      b.height === 1
    )
      continue;
    const vertical = css.overflowY === "auto" || css.overflowY === "scroll";
    const horizontal = css.overflowX === "auto" || css.overflowX === "scroll";
    if (vertical && el.scrollHeight - el.clientHeight > 2)
      scroll.push([k, el.scrollHeight - el.clientHeight]);
    // The two pseudo-element rings extend past the ends of the drag line.
    // They belong to the viewport, not to the 2px-high line's scroll area.
    if (el.matches(".drag-vector") && css.overflow === "visible" && el.closest(".lesson-surface")) {
      const frame = rect(el.closest(".lesson-surface"));
      if (
        b.left - 15 < frame.left ||
        b.right + 15 > frame.right ||
        b.top - 15 < frame.top ||
        b.bottom + 15 > frame.bottom
      )
        issues.push(["outside", "drag tip", ...dim(b)]);
      continue;
    }
    if (!el.matches("input,textarea,svg,select")) {
      if (!horizontal && el.scrollWidth > el.clientWidth + 2)
        issues.push(["clip-x", k, el.scrollWidth - el.clientWidth, ...dim(b)]);
      if (
        !vertical &&
        !el.matches(".scope-plot") &&
        el.scrollHeight > el.clientHeight + 3 &&
        css.overflowY === "hidden"
      )
        issues.push(["clip-y", k, el.scrollHeight - el.clientHeight, ...dim(b)]);
    }
    if (!el.matches(textItems)) continue;
    let partial = false,
      p = el.parentElement;
    while (p && p !== D && p !== active) {
      const c = getComputedStyle(p),
        r = rect(p);
      // A fractional edge outside a real scrollport is also a partial
      // view. Do not round a 0.9px clipped child up to a fully visible one.
      if (
        ["auto", "scroll"].includes(c.overflowY) &&
        p.scrollHeight > p.clientHeight &&
        (b.top < r.top - 0.6 || b.bottom > r.bottom + 0.6)
      )
        partial = true;
      if (
        ["auto", "scroll"].includes(c.overflowX) &&
        (b.left < r.left - 1 || b.right > r.right + 1)
      )
        partial = true;
      p = p.parentElement;
    }
    if (partial) continue;
    if (b.left < -0.7 || b.right > W + 0.7 || b.top < -0.7 || b.bottom > H + 0.7)
      issues.push(["offscreen", k, ...dim(b)]);
    if (
      el.matches("button,input:not([type=hidden]),textarea,select") ||
      (studio && el.matches("a"))
    ) {
      const hit = document.elementFromPoint(b.left + b.width * 0.5, b.top + b.height * 0.5);
      if (hit && !el.contains(hit) && !el.disabled && !el.matches("input[type=file]"))
        issues.push(["hit", k, name(hit)]);
      if (el.matches("button") && Math.min(b.width, b.height) < 26.8)
        issues.push(["small", k, ...dim(b)]);
    }
    for (const [s, v] of others)
      if (overlaps(b, v) && !el.contains(s) && !s.contains(el))
        issues.push(["overlap", k, name(s)]);
    others.push([el, b]);
  }
  const handle = D.querySelector(studio ? ".sheet-stop" : ".lab-controls .hx-brake");
  if (!active && !handle?.clientWidth) issues.push(["brake", "hidden"]);
  return { issues, cells, scroll };
}
async function openDialog(p, which) {
  const click = (sel) => p.locator(sel).first().click();
  if (which === "experiments" || which === "controller") {
    const trigger = '.ee-nav [data-dialog="' + which + '"]';
    if (await p.locator(trigger).isVisible()) await click(trigger);
    else {
      await click(".ee-switcher");
      await click('.ee-layout-settings [data-dialog="' + which + '"]');
    }
  } else {
    await click(".bench-aux");
    await click('.hx-tools [data-window-link="' + which + '"]');
  }
  await p.locator('dialog[data-window="' + which + '"][open]').waitFor({ timeout: 12000 });
  await p.waitForTimeout(300);
}
async function windowQA(browser, url, name, test) {
  const checks = [],
    errors = [];
  const record = () => save("windows", { checks, errors });
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
    });
    const prefix = lang === "en" ? "en" : "tw";
    p.on("pageerror", (e) => errors.push(e.stack?.slice(0, 540)));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 420));
    });
    p.setDefaultTimeout(7500);
    try {
      await p.goto(url + "?lang=" + lang + "&panel=engineering", { timeout: 50000 });
      await p.locator(".ee-grid[data-ready=true] canvas").first().waitFor({ timeout: 45000 });
      await p.waitForTimeout(750);
      await openDialog(p, name);
      const tap = async (k) => {
        await p
          .locator("dialog[open] " + k)
          .first()
          .click();
        await p.waitForTimeout(92);
      };
      const standard = async () => {
        await p.setViewportSize({ width: 1440, height: 900 });
        await pause(p);
      };
      const tour = async (key, include = true) => {
        if (!include || (process.env.VIEWS && !process.env.VIEWS.split(",").includes(key))) return;
        for (const [width, height] of sizes) {
          const id = prefix + "-" + key + "-" + width + "x" + height;
          await p.setViewportSize({ width, height });
          await pause(p);
          const result = await p.evaluate(inspectWindow);
          if (name === "help" && !key.startsWith("demo")) {
            const errors = await p.evaluate(() => {
              const box = document.querySelector("dialog[open] .guide-info"),
                issues = [];
              for (const el of box.querySelectorAll("button,a")) {
                const outer = box.getBoundingClientRect(),
                  rect = el.getBoundingClientRect();
                box.scrollTop += rect.top - outer.top - box.clientHeight * 0.5 + rect.height * 0.5;
                const b = el.getBoundingClientRect(),
                  hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
                if (!el.contains(hit) || b.top < outer.top - 0.5 || b.bottom > outer.bottom + 0.5)
                  issues.push(["scroll-hit", el.dataset.link || el.href]);
              }
              box.scrollTop = 0;
              return issues;
            });
            result.issues.push(...errors);
          }
          if (
            ((name === "experiments" && !key.startsWith("sweep")) ||
              (name === "help" && key.startsWith("demo"))) &&
            !(result.cells[".lab-monitor"]?.[3] >= 105)
          )
            result.issues.push(["monitor", "height", result.cells[".lab-monitor"]?.[3]]);
          if (key === "live" && (!result.cells[".lab-live"] || result.cells[".lab-tune"]))
            result.issues.push(["mode", "response"]);
          if (key === "compare" && !result.cells[".scope"]) result.issues.push(["mode", "trace"]);
          if (result.issues.length && process.env.PRINT)
            console.log("FAIL", id, JSON.stringify(result.issues.slice(0, 3)).slice(0, 240));
          checks.push({ id, ...result });
          if (
            !process.env.DRY &&
            (!process.env.FULL || reference.some((q) => q[0] === width && q[1] === height))
          ) {
            await p.waitForTimeout(100);
            await snap(p, id);
          }
          if (checks.length % 20 === 0) record();
        }
        record();
        console.log(
          "group",
          prefix,
          key,
          checks.length,
          checks.filter((q) => q.issues.length).length,
        );
        await standard();
      };
      await test({ p, tap, tour, standard, lang });
    } catch (e) {
      errors.push(String(e.stack).slice(0, 790));
      await snap(p, "error-" + prefix).catch(() => {});
      console.log(errors.at(-1));
    }
    await p.close();
    record();
  }
  const fails = checks.filter((q) => q.issues.length);
  console.log({ states: checks.length, failed: fails.length, errors: errors.length });
  if (fails.length) console.log(fails[0]);
  assert(!errors.length && !fails.length && checks.length);
}
module.exports = { inspectWindow, openDialog, windowQA, sizes };
if (require.main === module)
  run((browser, url) =>
    windowQA(browser, url, "controller", async ({ p, tap, tour, standard }) => {
      await tour("pid");
      await tap('[data-pick="Cascaded PID"]');
      await tour("cascade");
      await tap("[data-control=reference]");
      await tap("[data-pick=LQR]");
      await tour("lqr");
      await tap("[data-pick=MPC]");
      await tour("mpc");
      await tap("[data-pick=PID]");
      await tap("[data-tab=response]");
      await tap("[data-control=center]");
      await tour("live");
      await tap("[data-tab=compare]");
      await tour("launch");
      await tap("[data-study=start]");
      await p.locator('[data-job=ready] [data-trial="4"]').waitFor({ timeout: 80000 });
      await tour("compare");
      for (const t of ["values", "map"]) {
        await p.setViewportSize({ width: 390, height: 844 });
        await pause(p);
        await tap('.study-cuts [data-pick="' + t + '"]');
        await tour(t);
      }
      // A/B waits for the visible value table. A partial VIEWS run can finish
      // the preceding tab on mobile where that table has its own tab.
      await standard();
      await tap("[data-pick=pair]");
      await tour("pair");
      await tap("[data-study=start]");
      await p.locator('[data-job=ready] [data-trial="1"]').waitFor({ timeout: 80000 });
      await tour("ab");
    }),
  );
