// The HTML manual is also the standalone fallback. Verify real file links and
// the small-screen reflow independently of the interactive in-app reader.
const { run, snap, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const sizes = [
  [280, 600],
  [320, 480],
  [390, 844],
  [519, 728],
  [520, 728],
  [521, 728],
  [568, 320],
  [844, 390],
  [768, 1024],
  [899, 920],
  [900, 920],
  [901, 920],
  [1440, 900],
];
const result = { errors: [], issues: [], checks: [], resources: [] };
const docs = ["docs/index.html", "docs/english.html", "verification.html", "verification.en.html"];

function inspect() {
  const issues = [],
    q = (s) => [...document.querySelectorAll(s)];
  const rect = (e) => e.getBoundingClientRect();
  const screen = document.documentElement;
  const summary = document.querySelector("summary");
  if (screen.scrollWidth > innerWidth + 1)
    issues.push(["root overflow", screen.scrollWidth, innerWidth]);
  const controls = q("header a,header b,summary");
  for (const e of [...controls, ...q("main h1,main h2,main h3,main p,figure,.cases article,pre")]) {
    const { left, right } = rect(e);
    if (left < -0.5 || right > innerWidth + 0.5 || e.scrollWidth > e.clientWidth + 2)
      issues.push(["content", e.outerHTML.slice(0, 84)]);
  }
  const hit = (a, b) =>
    Math.min(a.right, b.right) - Math.max(a.x, b.x) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 1;
  for (let i = 0; i < controls.length; i++)
    for (let j = 0; j < i; j++)
      if (hit(rect(controls[i]), rect(controls[j]))) issues.push(["header", i, j]);
  for (const row of q("aside a"))
    if (!document.getElementById(decodeURIComponent(row.hash.slice(1))))
      issues.push(["jump", row.href]);
  const figures = q("figure img");
  const scenes = q(".cases article");
  for (const figure of q("img")) {
    if (!figure.naturalWidth || !figure.naturalHeight)
      issues.push(["image", figure.getAttribute("src")]);
  }
  for (const wrap of q(".table-wrap")) {
    const local = wrap.scrollWidth > wrap.clientWidth + 1;
    if (local && getComputedStyle(wrap).overflowX !== "auto")
      issues.push(["table overflow", wrap.clientWidth]);
    if (local && wrap.tabIndex < 0) issues.push(["table keyboard", wrap.clientWidth]);
  }
  return {
    issues,
    summary: summary?.textContent,
    chapters: q("aside a").length,
    figures: figures.length,
    scenes: scenes.length,
    language: screen.lang,
    title: document.title,
    localTables: q(".table-wrap").filter((q) => q.clientWidth < q.scrollWidth).length,
  };
}

run(async (browser, url) => {
  for (const source of docs) {
    const id =
      source.replace(/\..*$/, "").replace("/", "-") + (source.includes(".en.") ? "-en" : "");
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 1,
    });
    const lang = source.includes("english") || source.includes(".en.") ? "en" : "zh-Hant";
    const standalone = source.startsWith("docs/");
    const issues = result.issues;
    p.on("pageerror", (e) => result.errors.push([id, e.message]));
    p.on("request", (r) => {
      if (!r.url().startsWith(url)) result.errors.push([id, "unexpected", r.url()]);
    });
    p.on("response", (r) => {
      if (!r.ok()) result.errors.push([id, r.status(), r.url()]);
    });
    p.setDefaultTimeout(6000);
    try {
      await p.goto(url + source + "?static=1");
      await p.locator("main h1").waitFor();
      const resources = await p.evaluate(async () => {
        const list = [...document.images];
        for (const img of list) img.loading = "eager";
        await Promise.all(list.map((img) => img.decode()));
        return [...document.querySelectorAll("a[href]")]
          .filter((x) => x.origin === location.origin && x.pathname !== location.pathname)
          .map((x) => x.href);
      });
      for (const resource of new Set(resources)) {
        assert(resource.startsWith(url), resource);
        const r = await p.request.head(resource);
        assert(r.ok(), resource + " " + r.status());
        result.resources.push({
          source,
          resource: new URL(resource).pathname,
          mime: r.headers()["content-type"],
        });
      }
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height });
        await p.emulateMedia({
          colorScheme: height % 2 === 0 && width % 2 === 0 ? "dark" : "light",
        });
        await p.evaluate(() => scrollTo(0, 0));
        await p.evaluate(
          () =>
            new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
        );
        const row = await p.evaluate(inspect);
        if (
          row.language !== lang ||
          !row.summary ||
          !row.title.startsWith("HEXAMOTION") ||
          (standalone ? row.chapters !== 28 || !row.figures : row.scenes !== 13)
        )
          row.issues.push(["sections", row.language, row.chapters, row.scenes]);
        result.checks.push({ id, width, height, ...row });
        if (row.issues.length) issues.push([id, width, row.issues.slice(0, 4)]);
        if (!process.env.DRY && [280, 390, 568, 768, 901, 1440].includes(width))
          await snap(p, id + "-" + width);
      }
      const index = p.locator("aside summary");
      await index.click();
      assert(!(await p.locator("aside details").evaluate((d) => d.open)));
      await index.focus();
      await p.keyboard.press("Enter");
      const link = p.locator("aside a").last();
      const hash = await link.getAttribute("href");
      await link.click();
      assert.equal(new URL(p.url()).hash, hash);
      await p.locator(hash).waitFor();
      const reached = await p.locator(hash).evaluate((e) => {
        const r = e.getBoundingClientRect();
        return r.bottom > 0 && r.top < innerHeight;
      });
      assert(reached);
      await p.emulateMedia({ media: "print" });
      const print = await p.evaluate(() => ({
        bar: getComputedStyle(document.querySelector("header")).display,
        overflowing: [...document.querySelectorAll("table")].filter(
          (t) => t.scrollWidth > t.parentElement.clientWidth + 3,
        ).length,
      }));
      assert.equal(print.bar, "none");
      assert.equal(print.overflowing, 0);
      console.log(
        source,
        resources.length,
        "links",
        result.checks.length,
        "states",
        result.issues.length,
        "issues",
      );
    } catch (e) {
      result.errors.push([id, e.stack?.slice(0, 520)]);
      await snap(p, id + "-error").catch(() => {});
    } finally {
      await p.close();
      save("print-reader", result);
    }
  }
  console.log(result.errors, result.issues.slice(0, 3));
  assert(!result.errors.length && !result.issues.length);
});
