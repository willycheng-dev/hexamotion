const { run, save, snap, live } = require("./kit.cjs");
const assert = require("node:assert/strict");
const sizes = [
  [1440, 900],
  [390, 844],
  [844, 390],
  [320, 480],
  [568, 320],
  [768, 1024],
  [980, 688],
  [1270, 712],
  [280, 601],
  [1280, 800],
  [1920, 1080],
  [667, 375],
];
async function validate(p) {
  return await p.evaluate(() => {
    const bad = [],
      stats = {};
    const within = (e, parent) =>
      e.left >= parent.left - 1 &&
      e.right <= parent.right + 1 &&
      e.top >= parent.top - 1 &&
      e.bottom <= parent.bottom + 1;
    const intersects = (a, b) =>
      a.left + 1 < b.right && a.right - 1 > b.left && a.top + 1 < b.bottom && a.bottom - 1 > b.top;
    const view = { left: 0, right: innerWidth, top: 0, bottom: innerHeight };
    const layout = document.querySelector(".studio").dataset.layout;
    const selectors =
      layout === "split"
        ? ".mast-inner button,.mobile-head button,.mobile-head h1,.deck-heading h1"
        : ".focus-bar button,.focus-bar strong,.pip-size,.pip-expand,.pip-grip,.axis-strokes button,.axis-values span,.world-data .measure,.world-data b,.world-data .measure>span,.open-meter,.viewer .select-cam,.rig-inline button,.viewer .view-toolbar button";
    const rects = [];
    for (const node of document.querySelectorAll(selectors)) {
      if (!node.offsetWidth) continue;
      const r = node.getBoundingClientRect(),
        name = (node.className || node.innerText || node.title).slice(0, 25);
      if (!within(r, view)) bad.push(["outside", name, r.x, r.y, r.width, r.height]);
      if (node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 2)
        bad.push([
          "clip",
          name,
          node.clientWidth,
          node.scrollWidth,
          node.clientHeight,
          node.scrollHeight,
        ]);
      if (
        node.closest(".axis-strokes,.world-data") &&
        !within(r, node.closest(".live-axes,.world-data").getBoundingClientRect())
      )
        bad.push(["cropped", name]);
      if (node.matches("button,h1")) {
        for (const [label, b, other] of rects) {
          if (!node.contains(other) && !other.contains(node) && intersects(r, b))
            bad.push(["collision", name, label]);
        }
        if (node.matches("button.sb-phone")) {
          const title = node.querySelector(".sb-name>span");
          if (!title || !node.closest("h1")) bad.push(["title outside control", name]);
          else {
            const area = title.getBoundingClientRect();
            if (
              !within(area, r) ||
              title.scrollWidth > title.clientWidth + 1 ||
              !node.contains(
                document.elementFromPoint(area.x + area.width / 2, area.y + area.height / 2),
              )
            )
              bad.push(["title-hit", name]);
          }
        }
        rects.push([name, r, node]);
      }
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push(["hscroll"]);
    for (const selector of [".viewer", ".world-window", ".live-axes", ".world-data"]) {
      const el = document.querySelector(selector);
      if (!el?.offsetWidth) continue;
      const r = el.getBoundingClientRect();
      if (layout !== "split" && !within(r, view))
        bad.push(["canvas bounds", selector, r.y, r.bottom]);
      stats[selector] = [r.x, r.y, r.width, r.height].map(Math.round);
    }
    if (layout !== "split")
      for (const k of [".viewer", ".world-window"]) {
        const [, , w, h] = stats[k] || [];
        if (!w || w < 102 || h < 78) bad.push(["canvas size", k, w, h]);
      }
    return { layout, bad, stats };
  });
}
async function mode(p, next) {
  let btn = p.locator("[data-pick-layout=" + next + "]:visible");
  if (!(await btn.count())) {
    await p.locator(".layout-select:visible").first().click();
    await p.waitForTimeout(190);
  }
  await btn.first().click();
  await p.waitForTimeout(565);
  assert.equal(await p.locator(".studio").getAttribute("data-layout"), next);
}
module.exports = { mode, validate, sizes };
if (require.main === module)
  run(async (b, url) => {
    const errors = [],
      cases = [],
      selected = process.env.ONLY?.split(",");
    const devices = selected ? sizes.filter(([w]) => selected.includes(String(w))) : sizes;
    for (const [width, height] of devices) {
      const locale = [320, 844, 980, 1270, 280, 1280, 667].includes(width) ? "en" : "zh-Hant";
      const id = width < 800 ? "driving" : "marine";
      const key = "w" + width;
      const p = await b.newPage({
        viewport: { width, height },
        isMobile: width < 980,
        hasTouch: width < 980,
      });
      p.setDefaultTimeout(5000);
      p.on("pageerror", (e) => errors.push([key, e.message]));
      p.on("console", (m) => {
        if (m.type() === "error") errors.push([key, m.text().slice(0, 200)]);
      });
      const loc = (s) => p.locator(s).first();
      const check = async (name) => {
        const stats = await validate(p);
        cases.push({ key, name, ...stats });
        if (stats.bad.length) errors.push([key, name, stats.bad]);
        await snap(p, key + "-" + name);
      };
      const drag = async (s, dx, dy) => {
        const r = await loc(s).boundingBox();
        let x = r.x + r.width * 0.5,
          y = r.y + r.height * 0.5;
        await p.mouse.move(x, y);
        await p.mouse.down();
        await p.mouse.move(x + dx, y + dy, { steps: 12 });
        await p.mouse.up();
        await p.waitForTimeout(180);
      };
      try {
        await p.goto(url + "?scene=" + id + "&lang=" + locale, { timeout: 60000 });
        await live(p, id);
        await p.waitForTimeout(540);
        const refs = await Promise.all(
          [".world-window canvas", ".viewer canvas"].map((s) => loc(s).elementHandle()),
        );
        await check("split");
        if (await loc(".sb-phone").isVisible()) {
          const hit = await loc(".sb-phone .sb-name>span").boundingBox();
          const x = hit.x + hit.width / 2,
            y = hit.y + hit.height / 2;
          if (width < 980) await p.touchscreen.tap(x, y);
          else await p.mouse.click(x, y);
          await loc(".sb-description").waitFor();
          assert.equal(await loc(".sb-phone").getAttribute("aria-expanded"), "true");
          await p.waitForTimeout(220);
          await snap(p, key + "-details");
          await p.keyboard.press("Escape");
          await loc(".sb-description").waitFor({ state: "hidden" });
          assert.equal(await loc(".sb-phone").getAttribute("aria-expanded"), "false");
          assert.equal(
            await loc(".sb-phone").evaluate((el) => document.activeElement === el),
            true,
          );
        }
        await mode(p, "immerse");
        await check("immerse");
        if ([390, 844, 1440, 320].includes(width)) {
          await drag(".world-window", -width * 0.15, height * 0.06);
          const command = await loc(".command-reading").getAttribute("data-value");
          assert(Math.abs(Number(command)) > 0, "world drag should update input");
          const from = await loc(".viewer").boundingBox();
          await drag(".pip-grip", -width * 0.43, -height * 0.4);
          const to = await loc(".viewer").boundingBox();
          assert(to.x < from.x - 10 && to.y < from.y - 10, "pip did not move");
          await drag(".pip-size", -width * 0.09, height * 0.11);
          const after = await loc(".viewer").boundingBox();
          assert(after.width > from.width + 5, "pip did not resize");
          await check("dragged");
          await loc(".focus-pause").click();
          await loc(".world-broadcast.held").waitFor({ state: "attached" });
          await loc(".focus-pause").click();
          await loc(".focus-stop").click();
          await loc(".focus-stop.engaged").waitFor();
          await loc(".focus-stop").click();
          if (width === 1440) {
            await p.waitForTimeout(3820);
            assert.equal(await loc(".workspace").getAttribute("data-idle"), "true");
            await check("idle");
            await p.mouse.move(105, 135);
            await p.waitForTimeout(360);
            assert.equal(await loc(".workspace").getAttribute("data-idle"), null);
          }
          await loc(".pip-expand").click();
          await p.waitForTimeout(580);
        } else await mode(p, "study");
        await check("study");
        assert.equal(await loc(".studio").getAttribute("data-layout"), "study");
        await loc(".focus-return").click();
        await p.waitForTimeout(530);
        for (const r of refs)
          assert(
            await r.evaluate((el) => el.isConnected && el.width > 2),
            "Original 3D surface lost",
          );
        assert.equal(await loc(".studio").getAttribute("data-layout"), "split");
        await live(p, id);
      } catch (e) {
        await snap(p, key + "-error").catch(() => {});
        errors.push([key, String(e).slice(0, 500)]);
        console.log(key, String(e).slice(0, 225));
      } finally {
        await p.close();
        save("focus", { cases, errors });
      }
    }
    console.log(JSON.stringify(errors).slice(0, 950));
    assert.deepEqual(errors, []);
  });
