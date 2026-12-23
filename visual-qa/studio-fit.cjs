// Check the original instrument wall, not just the newer dialogs. The
// library is deliberately scrollable below the desktop console. All live
// controls and both WebGL stages must be reachable without scrolling.
const assert = require("node:assert/strict");
const { run, snap, save, live } = require("./kit.cjs");
const { pause } = require("./workspace.cjs");
const sample = [
  [1440, 900],
  [1280, 720],
  [1024, 768],
  [768, 1024],
  [761, 651],
  [844, 390],
  [390, 844],
  [320, 480],
  [568, 320],
  [280, 600],
  [480, 320],
  [653, 280],
  [768, 680],
  [1366, 768],
  [1920, 1080],
  [1680, 1050],
  [1536, 864],
  [1280, 800],
  [390, 700],
  [375, 667],
  [820, 1180],
  [932, 430],
  [412, 915],
  [360, 800],
  [600, 540],
  [900, 450],
  [992, 670],
  [1100, 690],
  [1024, 650],
  [1180, 820],
  [2560, 1080],
  [1366, 600],
];
const thresholds = [
  [1400, 650],
  [1300, 600],
  [1024, 651],
  [760, 679],
  [947, 678],
  [1000, 705],
  [1280, 766],
  [1155, 780],
  [769, 769],
  [900, 641],
  [1180, 661],
  [1210, 700],
  [1050, 700],
  [900, 670],
  [820, 745],
  [880, 801],
  [1170, 906],
  [1495, 762],
  [1628, 990],
  [1308, 685],
  [1021, 915],
  [733, 584],
  [847, 400],
  [651, 380],
  [600, 360],
  [512, 342],
  [699, 940],
  [700, 390],
  [530, 320],
  [385, 652],
  [390, 700],
  [348, 614],
  [336, 580],
  [293, 570],
  [1410, 700],
  [630, 730],
  [1200, 733],
  [375, 500],
  [321, 480],
  [540, 620],
  [395, 744],
  [420, 795],
  [450, 855],
  [480, 937],
  [660, 460],
  [835, 544],
  [1181, 611],
  [1280, 742],
  [820, 822],
  [782, 701],
];
const parse = (s) => s.split(",").map((k) => k.split("x").map(Number));
const sizes = process.env.ONLY
  ? parse(process.env.ONLY)
  : process.env.FULL
    ? [...sample, ...thresholds.flatMap(([w, h]) => [-1, 0, 1].map((d) => [w + d, h + d]))]
    : sample;
function inspectStudio() {
  const issues = [],
    cells = {},
    labels = [],
    controls = [];
  const W = innerWidth,
    H = innerHeight;
  const studio = document.querySelector(".studio"),
    compact = studio.dataset.compact === "true";
  const expanded = studio.dataset.large === "true";
  const manual = studio.dataset.manual === "true";
  const precision = !!studio.querySelector(".scene-feedback[data-precision=true]");
  const box = (e) => e.getBoundingClientRect(),
    sel = (s) => document.querySelector(s);
  const show = (e) =>
    e &&
    e.getClientRects().length &&
    getComputedStyle(e).visibility !== "hidden" &&
    getComputedStyle(e).opacity !== "0";
  const dims = (r) => [r.x, r.y, r.width, r.height].map((x) => +x.toFixed(1));
  const name = (e) =>
    e.getAttribute("class") || e.getAttribute("aria-label") || e.textContent.trim().slice(0, 18);
  const overlap = (a, b, space = 1.1) =>
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > space &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > space;
  const inside = (r, container, d = 0.8) =>
    r.left >= container.left - d &&
    r.top >= container.top - d &&
    r.right <= container.right + d &&
    r.bottom <= container.bottom + d;
  const screen = { left: 0, top: 0, bottom: H, right: W };
  const allow = (e, hit) => e.contains(hit) || hit === e;
  if (document.documentElement.scrollWidth > W + 0.5)
    issues.push(["wide-page", "document", document.documentElement.scrollWidth]);
  if (scrollY > 1 || scrollX > 1) issues.push(["scroll", "document", scrollX, scrollY]);
  if (compact && document.documentElement.scrollHeight > H + 0.5)
    issues.push(["tall-page", "document", document.documentElement.scrollHeight]);
  const panel = sel(".workspace>.right-panel");
  const structure = [
    ".station-topbar",
    ".mast",
    ".mobile-head",
    ".workspace",
    ".viewer",
    ".viewer .stage",
    ".world-window",
    ".world-data",
    ".right-panel",
    ".act-section",
    ".scene-brief",
    ".scene-feedback",
    ".instrument-face",
    ".gesture-disc",
    ".view-toolbar",
    ".sb-phone",
    ".mobile-dock",
  ];
  for (const s of structure) {
    const e = sel(s);
    if (!show(e) || e.closest("[inert]") || !box(e).width) continue;
    const r = box(e);
    cells[s] = dims(r);
    if (!inside(r, screen) && !expanded) issues.push(["outside", s, ...dims(r)]);
  }
  if (!cells[".viewer .stage"] || cells[".viewer .stage"][3] < 78)
    issues.push(["small", "rig", cells[".viewer .stage"]]);
  if (!expanded && !manual) {
    if (!cells[".world-window"] || cells[".world-window"][3] < 78)
      issues.push(["small", "world", cells[".world-window"]]);
    if (!compact && !cells[".scene-brief"]) issues.push(["missing", "brief"]);
    if (precision && (!cells[".instrument-face"] || cells[".instrument-face"][3] < 49))
      issues.push(["missing", "instrument", cells[".instrument-face"]]);
    if (!precision && !show(sel(".feedback-readings"))) issues.push(["missing", "command reading"]);
  }
  if (!expanded && manual && !cells[".gesture-disc"]) issues.push(["missing", "dial"]);
  if (!show(sel(expanded ? ".rig-stop" : compact ? ".m-stop" : ".mast .estop")))
    issues.push(["missing", "brake"]);
  if (!expanded) {
    const layers = [
      ".viewer",
      ".world-window",
      ".world-data",
      ".right-panel",
      ".mobile-dock",
      ".station-topbar",
      ".mast",
      ".mobile-head",
    ]
      .map((k) => [k, sel(k)])
      .filter(([k, e]) => show(e) && box(e).width > 0);
    for (let i = 0; i < layers.length; i++)
      for (let j = 0; j < i; j++) {
        const [a, u] = layers[i],
          [b, v] = layers[j];
        if (overlap(box(u), box(v))) issues.push(["major-overlap", a, b]);
      }
  }
  const group = expanded
    ? ".viewer"
    : ":is(.station-topbar,.mobile-head,.mast,.workspace,.studio>.mobile-dock)";
  const selectors =
    "button,a,.view-head h2,.deck-heading h1,.mobile-identity h1,.mobile-identity small,.sb-name>span,.model-id,.axis-digits,.gesture-disc,.feedback-head h2,.world-cue,.world-broadcast,.measure>b,.measure>span,.ai-reading>strong,.ai-reading>span,.ai-aux,.ai-optic,.sb-row h3,.command-reading b,.command-reading span,.instrument-face,.precision-hint,.precision-quick,.panel-title h2,.act-head h2,.view-foot>span,.simtime,.stroke-key,.disc-caption>span,.rig-interaction,.mobile-readback,.seismic-trace,.seismic-trace>div,.label-en,.application-instrument";
  for (const e of document.querySelectorAll(group + " :is(" + selectors + ")")) {
    if (!show(e) || e.closest("[inert]") || (e.closest(".mobile-dock") && e.closest("dialog")))
      continue;
    const b = box(e),
      k = name(e);
    if (!b.width || !b.height) continue;
    const css = getComputedStyle(e),
      target = e.matches("button,a,.gesture-disc,.axis-digits");
    if (css.clipPath.startsWith("inset(") || e.matches(".boot-step,.world-loading *")) continue;
    if (!inside(b, screen, 1)) issues.push(["offscreen", k, ...dims(b)]);
    if (
      e.clientWidth &&
      e.scrollWidth > e.clientWidth + 2 &&
      !e.matches("svg,.axis-digits,.model-id,.gesture-disc")
    )
      issues.push(["clip-x", k, e.scrollWidth - e.clientWidth, ...dims(b)]);
    if (
      e.clientHeight &&
      e.scrollHeight > e.clientHeight + 3 &&
      !e.matches("svg,.gesture-disc,.model-id,.axis-digits")
    )
      issues.push(["clip-y", k, e.scrollHeight - e.clientHeight, ...dims(b)]);
    if (e.closest(".right-panel") && !inside(b, box(panel))) issues.push(["spill", k, ...dims(b)]);
    if (target) {
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      if (
        !e.disabled &&
        !allow(e, hit) &&
        !e.matches(".gesture-disc") &&
        !hit?.closest(".boot-step")
      )
        issues.push(["hit", k, hit && name(hit)]);
      if (!e.closest(".machine-tag") && Math.min(b.width, b.height) < 22.7)
        issues.push(["small-key", k, ...dims(b)]);
      controls.push([k, ...dims(b)]);
    }
    for (const [p, v] of labels) {
      if (p.contains(e) || e.contains(p) || !overlap(b, v)) continue;
      issues.push(["overlap", k, name(p)]);
    }
    labels.push([e, b]);
  }
  for (const e of document.querySelectorAll(".instrument-face text")) {
    if (!show(e)) continue;
    const r = box(e),
      owner = box(e.ownerSVGElement);
    if (!inside(r, owner, 1.5)) issues.push(["instrument-type", e.textContent, ...dims(r)]);
  }
  for (const e of document.querySelectorAll(".instrument-face .instrument-zone")) {
    if (!show(e)) continue;
    const b = box(e),
      hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    if (hit !== e) issues.push(["zone-hit", name(e), hit && name(hit)]);
  }
  return { cells, issues, compact, manual, expanded, precision, controls: controls.length };
}

const basic = [
  "flight",
  "driving",
  "marine",
  "seismic",
  "optics",
  "docking",
  "rail",
  "cinema",
  "camera",
  "balance",
  "machining",
  "vibration",
  "photonics",
];
async function studioQA(browser, url) {
  const checks = [],
    errors = [],
    saveData = () => save("windows", { checks, errors });
  const want = (x) => !process.env.VIEWS || process.env.VIEWS.split(",").includes(x);
  const scenes = (process.env.WORLDS || process.env.START || "marine,manual").split(",");
  const visit = scenes[0] === "all" ? [...basic, "manual"] : scenes;
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      isMobile: !process.env.DESKTOP,
      hasTouch: !process.env.DESKTOP,
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
    });
    let code = lang === "en" ? "en" : "tw",
      key = "";
    p.on("pageerror", (e) => errors.push([key, e.stack?.slice(0, 640)]));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push([key, m.text().slice(0, 320)]);
    });
    p.setDefaultTimeout(12100);
    try {
      await p.goto(
        url + "?lang=" + lang + "&scene=" + visit[0] + (process.env.INTRO ? "&intro=en" : ""),
        { timeout: 68000 },
      );
      await p.locator(".studio .webgl canvas").first().waitFor({ timeout: 58000 });
      await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 42000 });
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(620);
      for (const [i, id] of visit.entries()) {
        const b = ".studio .viewer [data-zoom-rig]";
        const base = async () => {
          await p.setViewportSize({ width: 1440, height: 900 });
          await pause(p);
        };
        const click = async (s) => {
          await p.locator(s).first().click();
          await pause(p);
        };
        if (i) {
          await base();
          await p.evaluate((id) => {
            const u = new URL(location.href);
            u.searchParams.delete("sheet");
            u.searchParams.set("scene", id);
            history.replaceState({}, "", u);
            window.dispatchEvent(new PopStateEvent("popstate"));
          }, id);
        }
        if (id !== "manual") await live(p, id);
        else {
          await p.locator(".studio .gesture-disc").waitFor();
          if (await p.locator(".boot-step").first().isVisible()) await click(".boot-step");
        }
        await p.waitForTimeout(285);
        const cases = async (view) => {
          for (const [w, h] of sizes) {
            key = code + "-" + id + "-" + view + "-" + w + "x" + h;
            await p.setViewportSize({ width: w, height: h });
            await pause(p);
            if (process.env.WAIT) await p.waitForTimeout(+process.env.WAIT);
            const result = await p.evaluate(inspectStudio);
            const { issues } = result;
            if (view === "wide" && !result.expanded) issues.push(["state", "not expanded"]);
            if (view === "precision" && !result.precision) issues.push(["state", "not precision"]);
            if (id === "manual" && !result.manual) issues.push(["state", "not manual"]);
            if (id !== "manual" && result.manual) issues.push(["state", "not in scene"]);
            if (issues.length && process.env.PRINT)
              console.log(key, JSON.stringify(issues.slice(0, 4)));
            checks.push({ id: key, ...result });
            if (!process.env.DRY || (issues.length && process.env.LOG_SNAPS)) await snap(p, key);
          }
          saveData();
          console.log(
            key,
            "states",
            checks.length,
            "issues",
            checks.filter((c) => c.issues.length).length,
          );
        };
        if (id === "manual") {
          if (want("free")) await cases("free");
          if (want("twist")) {
            await base();
            await click(".drive-tabs button:last-of-type");
            await cases("twist");
          }
        } else {
          if (want("split")) await cases("split");
          if (want("precision")) {
            await base();
            await click(".precision-toggle");
            await cases("precision");
            await base();
            await click(".precision-toggle");
          }
        }
        if (want("wide")) {
          await base();
          await click(b);
          await cases("wide");
          await base();
          await click(b);
        }
      }
    } catch (e) {
      errors.push([key, e.stack?.slice(0, 1200)]);
      await snap(p, key + "-abort").catch(() => {});
    } finally {
      await p.close();
      saveData();
    }
  }
  console.log({
    states: checks.length,
    issues: checks.filter((c) => c.issues.length).length,
    errors: errors.slice(0, 4),
  });
  assert(checks.length && !errors.length && checks.every((k) => !k.issues.length));
}
if (require.main === module) run(studioQA);
module.exports = { inspectStudio, studioQA };
