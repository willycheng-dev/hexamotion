const { run, snap, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const sample = [
  [1440, 900],
  [390, 844],
  [844, 390],
  [320, 480],
  [280, 600],
  [568, 320],
  [768, 1024],
  [1024, 768],
  [390, 550],
  [1920, 1080],
  [480, 320],
  [360, 640],
  [820, 1180],
  [2560, 1440],
  [800, 1200],
  [375, 667],
];
const points = [
  [280, 465],
  [317, 552],
  [365, 667],
  [366, 531],
  [535, 675],
  [554, 684],
  [554, 389],
  [669, 674],
  [669, 390],
  [863, 652],
  [863, 389],
  [863, 1182],
  [864, 604],
  [1050, 664],
  [1050, 604],
  [928, 500],
  [716, 500],
  [432, 500],
  [280, 372],
  [844, 291],
  [1024, 1150],
  [1280, 1150],
  [1230, 781],
  [936, 420],
  [1366, 603],
  [925, 712],
  [405, 843],
  [329, 469],
];
const sizes = process.env.ONLY
  ? process.env.ONLY.split(",").map((q) => q.split("x").map(Number))
  : process.env.FULL
    ? [...sample, ...points.flatMap(([w, h]) => [-1, 0, 1].map((d) => [w + d, h + d]))]
    : sample;
const langs = (process.env.LOCALE || "zh-Hant,en").split(",");
const modes = (process.env.VIEWS || "article,index,query,found,wide,report,media,assets").split(
  ",",
);
const info = { steps: [], issues: [], errors: [], docs: [] };
function inspectReader() {
  const dialog = document.querySelector(".station-reference[open]"),
    issues = [],
    cells = {},
    buttons = [];
  if (!dialog) return { issues: [["no dialog"]] };
  const rect = (e) => e.getBoundingClientRect();
  const dim = (r) => [r.x, r.y, r.width, r.height].map(Math.round);
  const name = (e) =>
    (
      e.dataset.jump ||
      e.getAttribute("aria-label") ||
      e.className ||
      e.nodeName + " " + e.innerText?.slice(0, 20)
    ).slice(0, 64);
  const q = (s) => dialog.querySelector(s);
  const w = innerWidth,
    h = innerHeight;
  const inside = (r, s) =>
    r.left >= s.left - 0.9 &&
    r.right <= s.right + 0.9 &&
    r.top >= s.top - 0.9 &&
    r.bottom <= s.bottom + 0.9;
  const overlap = (a, b) =>
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5;
  const screen = { left: 0, top: 0, right: w, bottom: h };
  if (!inside(rect(dialog), screen) || !dialog.matches(":modal"))
    issues.push(["bounds", ...dim(rect(dialog)), w, h]);
  if (document.documentElement.scrollWidth > w + 1)
    issues.push(["document", document.documentElement.scrollWidth, w]);
  const list = q(".ref-list");
  for (const sel of [
    ".ref-header",
    ".ref-tools",
    ".ref-list",
    ".ref-body",
    ".ref-jog",
    ".ref-cover",
    ".ref-darkroom",
    ".ref-zoom-tools",
  ]) {
    const el = q(sel);
    if (!el?.offsetWidth) continue;
    const b = rect(el);
    cells[sel] = dim(b);
    if (!sel.endsWith("cover") && !inside(b, screen)) issues.push(["offscreen", sel, ...dim(b)]);
    if (sel === ".ref-list" && b.height < 74) issues.push(["directory too short", ...dim(b)]);
    if (sel === ".ref-body" && b.height < 116) issues.push(["page too short", ...dim(b)]);
  }
  if (
    dialog.querySelector(".ref-body:not([hidden])")?.clientWidth === 0 &&
    dialog.dataset.photo === "false"
  )
    issues.push(["empty"]);
  for (const el of dialog.querySelectorAll(
    ".ref-header *,.ref-tools *,.ref-jog *,.ref-zoom-tools *,.ref-photo-note>*,.ref-body,.ref-article,.ref-prose,.ref-prose>*,.ref-end button,.ref-cover *",
  )) {
    if (!el.clientWidth || el.matches("svg,svg *,#ref-title") || el.closest("[inert]")) continue;
    const b = rect(el),
      key = name(el);
    if (
      el.scrollWidth > el.clientWidth + 2 &&
      !el.matches(
        ".ref-table-wrap,pre,.ref-page-label>span,.ref-search input,img,.ref-cover,.ref-photo-note>span",
      )
    )
      issues.push(["wide", key, el.scrollWidth - el.clientWidth, ...dim(b)]);
    if (el.matches("button,[download],input[type=search]") && el.clientHeight < 31)
      issues.push(["short", key, ...dim(b)]);
    if (
      !el.matches(
        "button,a,input,.ref-page-label,.ref-find-nav output,.ref-search kbd,.ref-index-title>b,.ref-zoom-tools output",
      )
    )
      continue;
    if (el.matches(".ref-tape")) continue;
    if (
      el.matches("button,a,input") &&
      !el.accessibleName &&
      !el.innerText.trim() &&
      !el.getAttribute("aria-label") &&
      !el.getAttribute("title")
    )
      issues.push(["label", key]);
    const panel = el.closest(".ref-body,.ref-list");
    if (panel && !inside(b, rect(panel))) continue;
    if (!inside(b, screen)) issues.push(["outside", key, ...dim(b)]);
    if (el.matches("button:not(:disabled),a,input")) {
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      if (!el.contains(hit)) issues.push(["hit", key, hit && name(hit), ...dim(b)]);
    }
    for (const [e, r] of buttons)
      if (!el.contains(e) && !e.contains(el) && overlap(r, b))
        issues.push(["overlap", key, name(e), ...dim(b)]);
    buttons.push([el, b]);
  }
  return {
    issues,
    cells,
    count: buttons.length,
    list: list?.scrollHeight - list?.clientHeight,
    scroll: q(".ref-body").scrollHeight,
  };
}
async function parity(p, path) {
  return p.evaluate(async (rel) => {
    const raw = await (await fetch(rel)).text();
    const src = new DOMParser().parseFromString(raw, "text/html").querySelector("main");
    const dst = document.querySelector(".ref-prose");
    const normalize = (s) => s.replace(/\s+/g, " ").trim();
    const selectors = [
      "h2",
      "h3",
      "p",
      "table",
      "article",
      "section",
      "time",
      "li",
      "dt",
      "dd",
      "img",
      "a[download]",
    ];
    const metrics = {};
    for (const sel of selectors) {
      const values = (e) => Array.from(e.querySelectorAll(sel), (n) => normalize(n.textContent));
      const a = values(src),
        b = values(dst);
      if (a.length !== b.length || a.some((s, i) => s !== b[i]))
        throw new Error(rel + " " + sel + " differs from source " + a.length + " vs " + b.length);
      metrics[sel] = a.length;
    }
    if (
      document.querySelectorAll(".ref-article style,.ref-article script,.ref-article iframe").length
    )
      throw new Error("unsafe content");
    return { path: rel, metrics };
  }, path);
}
async function openDocument(p, url, lang, kind = "manual", suffix = "") {
  await p.goto(url + "?lang=" + lang + "&reference=" + kind + suffix, { timeout: 35000 });
  await p.locator(".station-reference[open] .ref-article").waitFor({ timeout: 25000 });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(330);
}
module.exports = { inspectReader, openDocument, parity };
if (require.main === module)
  run(async (browser, url) => {
    for (const lang of langs) {
      const p = await browser.newPage({
        viewport: { width: 1440, height: 900 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 1,
      });
      const code = lang === "en" ? "en" : "tw";
      p.on("pageerror", (e) => info.errors.push([lang, e.message]));
      p.on("console", (e) => {
        if (e.type() === "error") info.errors.push([lang, e.text().slice(0, 250)]);
      });
      p.setDefaultTimeout(7500);
      const menu = async (want) => {
        const open =
          (await p.locator("dialog.station-reference").getAttribute("data-open")) === "true";
        if (want && !open && (await p.locator(".ref-menu").isVisible()))
          await p.locator(".ref-menu").tap();
        else if (!want && open) await p.locator("[data-hide-index]").tap();
      };
      const step = async (key) => {
        if (!modes.includes(key)) return;
        const rail = key === "index" || key === "query" || key === "assets";
        for (const [width, height] of sizes) {
          const name = code + "-" + width + "x" + height + "-" + key;
          await p.setViewportSize({ width, height });
          await p.waitForFunction(
            () =>
              matchMedia("(max-width:863px)").matches ===
              (document.querySelector(".station-reference").dataset.compact === "true"),
          );
          if (!["media"].includes(key)) await menu(rail);
          await p.evaluate(
            () =>
              new Promise((done) =>
                requestAnimationFrame(() => requestAnimationFrame(() => done())),
              ),
          );
          if (!process.env.FULL) await p.waitForTimeout(255);
          const checks = await p.evaluate(inspectReader);
          info.steps.push({ name, ...checks });
          if (checks.issues.length) info.issues.push({ name, issues: checks.issues });
          if (!process.env.DRY) await snap(p, name);
        }
        console.log(
          code,
          key,
          info.steps.length,
          "states",
          info.issues.length,
          "issues",
          info.errors.length,
          "errors",
        );
        save("reader", info);
      };
      try {
        if (process.env.FULL) await p.emulateMedia({ reducedMotion: "reduce" });
        await openDocument(p, url, lang);
        info.docs.push(
          await parity(p, url + (lang === "en" ? "docs/english.html" : "docs/index.html")),
        );
        await step("article");
        await step("index");
        if (modes.some((k) => ["query", "found", "wide"].includes(k))) {
          await menu(true);
          const term = lang === "en" ? "platform" : "致動器";
          await p.locator(".ref-search input").fill(term);
          await p.locator('[data-result="0"]').waitFor();
          await step("query");
          await menu(true);
          await p.locator('[data-result="1"]').tap();
          await p.waitForTimeout(170);
          await step("found");
          await menu(true);
          await p.locator("[data-ref-clear]").tap();
          await menu(false);
          await p.locator(".ref-type").tap();
          await p.locator(".ref-type").tap();
          await step("wide");
          await p.locator(".ref-type").tap();
        }
        if (modes.some((k) => ["report", "media"].includes(k))) {
          await menu(false);
          await p.locator("[data-document=verification]").tap();
          await p.locator(".ref-prose #ref-release-audit").waitFor();
          await p.waitForTimeout(340);
          info.docs.push(
            await parity(p, url + (lang === "en" ? "verification.en.html" : "verification.html")),
          );
          await step("report");
          if (modes.includes("media")) {
            await p.locator("[data-ref-image]").first().tap();
            await p.locator(".ref-darkroom").waitFor();
            await p.locator('[data-zoom="in"]').tap();
            await step("media");
            await p.locator("[data-ref-return]").tap();
          }
        }
        if (modes.includes("assets")) {
          await menu(false);
          await p.locator("[data-document=credits]").tap();
          await p.locator(".ref-credit").first().waitFor();
          await p.waitForTimeout(300);
          await step("assets");
        }
      } catch (e) {
        console.log("FAILED", code, e.message.slice(0, 420));
        info.errors.push([code, e.stack?.slice(0, 740)]);
        await snap(p, code + "-error").catch(() => {});
      } finally {
        await p.close();
        save("reader", info);
      }
    }
    console.log("total", info.steps.length, info.issues.length, info.errors.length);
    assert(!info.issues.length && !info.errors.length);
  });
