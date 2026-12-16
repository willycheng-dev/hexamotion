// Validate native dialog and inline geometry on both sides of the studio breakpoints.
const { run, live, snap, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const sizes = {
  touch: [
    [320, 480],
    [320, 568],
    [340, 600],
    [360, 740],
    [375, 667],
    [376, 667],
    [390, 844],
    [412, 915],
    [430, 932],
    [540, 720],
    [699, 920],
    [700, 920],
    [768, 1024],
    [820, 1180],
    [1024, 1366],
    [480, 320],
    [511, 330],
    [568, 320],
    [600, 360],
    [640, 360],
    [667, 375],
    [680, 375],
    [681, 375],
    [740, 360],
    [844, 390],
    [896, 414],
    [932, 430],
    [932, 650],
    [932, 651],
    [1024, 650],
    [1024, 651],
    [1180, 820],
    [1366, 1024],
  ],
  desktop: [
    [760, 620],
    [761, 620],
    [895, 720],
    [896, 720],
    [1024, 768],
    [1050, 740],
    [1051, 740],
    [1280, 600],
    [1280, 601],
    [1280, 720],
    [1300, 560],
    [1301, 560],
    [1440, 900],
    [1920, 1080],
  ],
};
function geometry(root) {
  const el = (s) => root.querySelector(s);
  const rect = (e) => e.getBoundingClientRect();
  const issues = [];
  const compact = document.querySelector(".studio").dataset.compact === "true";
  const doc = document.documentElement;
  const q = el(".scene-queue"),
    screen = el(".reel-scene"),
    preview = el(".reel");
  const qr = rect(q),
    dr = rect(root),
    count = el(".scene-entry") ? root.querySelectorAll(".scene-entry").length : 0;
  const box = (e) =>
    e ? [rect(e).x, rect(e).y, rect(e).width, rect(e).height].map(Math.round) : undefined;
  function intersects(a, b) {
    const x = rect(el(a)),
      y = rect(el(b));
    if (
      x.width &&
      x.height &&
      y.width &&
      y.height &&
      x.right > y.left + 1 &&
      y.right > x.left + 1 &&
      x.bottom > y.top + 1 &&
      y.bottom > x.top + 1
    )
      issues.push([a, b, "overlap"]);
  }
  const shown = (e) => e && e.offsetHeight > 0 && e.offsetWidth > 0;
  const check = (ok, ...why) => {
    if (!ok) issues.push(why);
  };
  check(doc.scrollWidth <= innerWidth + 1, "page width", doc.scrollWidth, innerWidth);
  check(
    dr.left >= -1 && dr.right <= innerWidth + 1 && dr.top >= -1 && dr.bottom <= innerHeight + 1,
    "outer",
    box(root),
  );
  check(qr.height >= 44, "results height", qr.height);
  const current = el("[data-preview=true]");
  if (current && count > 1 && qr.height >= 42) {
    const row = rect(current);
    check(
      Math.min(row.bottom, qr.bottom) - Math.max(row.top, qr.top) >= Math.min(40, row.height),
      "preview item hidden on resize",
      box(current),
    );
  }
  check(qr.bottom <= dr.bottom + 1, "results overflow bottom");
  if (count > 0 && innerHeight >= 320) {
    check(shown(preview), "missing preview");
    if (shown(preview)) {
      intersects(".reel-corner", ".reel-steps");
      intersects(".reel-caption", ".reel-steps");
      intersects(".reel-caption", ".reel-corner");
      intersects(".reel-caption strong", ".reel-enter");
      intersects(".reel", ".scene-index");
      intersects(".reel-scrub", ".reel-channel");
      check(rect(screen).height >= 90, "screen height", rect(screen).height);
      check(rect(el(".reel-enter")).width > 52, "launch size");
      check(rect(el(".reel-scrub")).width >= 58, "scrub width", rect(el(".reel-scrub")).width);
    }
  }
  if (el(".sheet-heading")) {
    intersects(".sheet-heading>div", ".sheet-heading button");
    intersects(".sheet-heading", ".scene-browser");
    if (el(".mobile-dock")) intersects(".mobile-dock", ".scene-browser");
  }
  for (const e of root.querySelectorAll(
    ".sheet-heading,.sheet-heading h2,.scene-browser,.scene-entry,.scene-launch,.scene-copy,.scene-copy strong,.scene-copy small,.scene-groups,.scene-groups button,.scene-queue,.scene-index,.no-scenes,.reel-transport,.reel-caption,.reel-caption strong,.reel-channel,.index-note,.reel-corner,.catalog-search,.mobile-dock button,.sheet-heading button",
  )) {
    if (!shown(e)) continue;
    const key = e.className || e.innerText.slice(0, 32),
      r = rect(e);
    check(e.scrollWidth <= e.clientWidth + 2, key, "text width", e.scrollWidth, e.clientWidth);
    if (!e.matches(".scene-queue"))
      check(
        e.scrollHeight <= e.clientHeight + 2,
        key,
        "text height",
        e.scrollHeight,
        e.clientHeight,
      );
    if (!e.closest(".scene-queue")) {
      check(
        r.left >= dr.left - 2 &&
          r.right <= dr.right + 2 &&
          r.top >= dr.top - 2 &&
          r.bottom <= dr.bottom + 2,
        key,
        "clipped",
        box(e),
      );
    }
  }
  const buttons = [...root.querySelectorAll("button,input")];
  let hits = 0;
  for (const e of buttons) {
    if (!shown(e) || e.disabled) continue;
    const r = rect(e);
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    if (e.closest(".scene-queue") && (y < qr.top + 2 || y > qr.bottom - 2)) continue;
    if (e.matches(".reel-surface")) continue;
    const hit = document.elementFromPoint(x, y);
    hits++;
    check(
      hit && e.contains(hit),
      e.className || e.innerText,
      "tap",
      box(e),
      hit?.getAttribute("class"),
    );
  }
  return {
    size: [innerWidth, innerHeight],
    compact,
    dialog: box(root),
    screen: box(screen),
    results: box(q),
    count,
    hits,
    issues,
  };
}
run(async (b, base) => {
  const data = {},
    bad = [],
    errors = [];
  for (const lang of ["zh-Hant", "en"]) {
    for (const [group, points] of Object.entries(sizes)) {
      const touch = group === "touch";
      const p = await b.newPage({
        viewport: { width: touch ? 390 : 1440, height: touch ? 844 : 900 },
        isMobile: touch,
        hasTouch: touch,
        reducedMotion: "reduce",
      });
      p.setDefaultTimeout(15000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto((process.env.QA_LIVE || base) + "?scene=optics&sheet=catalog&lang=" + lang, {
        timeout: 75000,
      });
      await live(p, "optics");
      await p.locator(".studio-dialog .scene-entry").first().waitFor();
      await p.evaluate(() => document.fonts.ready);
      const audit = async (key, take, root = ".studio-dialog") => {
        const result = (data[key] = await p.locator(root).evaluate(geometry));
        if (result.issues.length) {
          bad.push(key);
          console.log(key, JSON.stringify(result.issues.slice(0, 3)));
        }
        if (take || result.issues.length) await snap(p, key);
        save("gallery-layout", { data, bad, errors });
      };
      for (const [width, height] of points) {
        const key = "shelf-" + lang + "-" + width + "x" + height;
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(230);
        await audit(key, [320, 390, 568, 768, 844, 1024, 1280, 1440].includes(width));
        if ([320, 390, 568, 844, 1280].includes(width)) {
          const query = p.locator(".catalog-search input");
          await query.fill("xxzzqq000");
          await p.waitForTimeout(110);
          await audit(key + "-empty", false);
          await query.fill("");
          await p.waitForTimeout(120);
        }
      }
      if (!touch) {
        await p.locator(".sheet-heading .icon-btn").click();
        await p.locator(".studio-dialog").waitFor({ state: "detached" });
        for (const [width, height] of points.filter(([w, h]) => w >= 761 && h > 600)) {
          await p.setViewportSize({ width, height });
          await p.waitForTimeout(160);
          await p
            .locator(".scene-browser.embedded")
            .evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
          await p.waitForTimeout(180);
          await audit(
            "inline-" + lang + "-" + width + "x" + height,
            [761, 1440].includes(width),
            ".scene-browser.embedded",
          );
        }
      }
      await p.close();
    }
  }
  console.log(
    Object.keys(data).length,
    "layouts,",
    bad.length,
    "outliers,",
    errors.length,
    "errors",
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(bad, []);
});
