const assert = require("node:assert/strict");
const { run, live, snap, save } = require("./kit.cjs");
run(async (b, origin) => {
  const data = {},
    issues = [],
    errors = [];
  for (const lang of ["zh-Hant", "en"]) {
    const p = await b.newPage({
      viewport: { width: 768, height: 1280 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(origin + "?scene=marine&lang=" + lang, { timeout: 75000 });
    await live(p);
    await p.waitForTimeout(510);
    for (const [w, h] of [
      [700, 1120],
      [699, 1120],
      [768, 1151],
      [768, 1152],
      [768, 1280],
      [820, 1350],
      [912, 1440],
      [1024, 1680],
      [1080, 1920],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      await p.waitForTimeout(290);
      const key = "tablet-" + lang + "-" + w + "x" + h;
      let d = (data[key] = await p.evaluate(() => {
        let enabled = matchMedia(
          "(orientation:portrait) and (min-width:700px) and (min-height:1120px) and (max-aspect-ratio:2/3)",
        ).matches;
        const list = document.querySelector(".tablet-strip"),
          dock = document.querySelector(".mobile-dock");
        const r = list.getBoundingClientRect(),
          els = [...list.children];
        const rows = [...new Set(els.map((e) => Math.floor(e.getBoundingClientRect().y)))];
        const checked = els.find((n) => n.getAttribute("aria-pressed") === "true");
        const c = checked.getBoundingClientRect();
        const issues = [];
        if (enabled !== !!r.width) issues.push("visibility");
        if (enabled) {
          if (
            c.x < r.x - 1 ||
            c.right > r.right + 1 ||
            !checked.contains(document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2))
          )
            issues.push("active card unreachable");
          if (r.bottom > dock.getBoundingClientRect().y + 1) issues.push("touching dock");
          if (Math.max(...els.map((e) => e.getBoundingClientRect().bottom)) < r.bottom - 20)
            issues.push("unused height");
          for (let el of els) {
            const q = el.querySelector("strong").getBoundingClientRect();
            const n = el.querySelector("span").getBoundingClientRect();
            if (
              q.y < n.bottom - 1 ||
              el.scrollWidth > el.clientWidth + 2 ||
              el.scrollHeight > el.clientHeight + 2 ||
              el.clientHeight < 48
            )
              issues.push("title " + el.innerText);
          }
        }
        return { enabled, rows, card: [c.x, c.y, c.width, c.height], height: r.height, issues };
      }));
      if (d.issues.length) {
        issues.push(key);
        console.log(key, d.issues);
      }
      if ([700, 768, 1080].includes(w) || d.issues.length) await snap(p, key);
      save("tablet", { data, issues, errors });
    }
    const target = p.locator(".tablet-strip .photo-photonics");
    await target.scrollIntoViewIfNeeded();
    await target.tap();
    await live(p, "photonics");
    await p.waitForTimeout(280);
    assert.equal(await target.getAttribute("aria-pressed"), "true");
    await snap(p, "tablet-" + lang + "-selected");
    await p.close();
  }
  console.log(Object.keys(data).length, "sizes + 2 scene changes");
  assert.deepEqual(issues, []);
  assert.deepEqual(errors, []);
});
