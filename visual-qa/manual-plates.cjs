// Read real figures from the generated publication. Exercise one-finger
// paging only when fitted, pinch, mouse/keyboard, deep links and restoration.
const { run, snap, save } = require("./kit.cjs");
const { controls } = require("./journey.cjs");
const { openDocument, inspectReader } = require("./reference.cjs");
const assert = require("node:assert/strict");
const breakpoints =
  "280x600,280x320,320x480,320x568,360x640,390x844,412x915,393x852,427x428,432x499,431x500,431x501,480x320,512x370,513x370,514x370,512x820,513x820,514x820,568x320,600x800,653x280,667x375,678x384,679x384,680x384,700x390,744x1133,768x1024,820x1180,844x390,852x393,863x602,864x603,865x604,865x605,895x420,896x420,897x420,912x1368,932x430,944x700,945x700,946x700,947x700,960x500,960x501,1000x665,1024x768,1160x840,1280x720,1440x900,1920x1080";
const widths = (process.env.ONLY || "1440x900,390x844,844x390,320x480,768x1024,568x320").split(",");
const list = (s) => s.split("x").map(Number);
const report = { steps: [], errors: [], issues: [], action: "opening" };
const store = () => save("manual-plates", report);
async function verify(p, id, index, spot, picture, delay = 215, override) {
  await p.waitForTimeout(delay);
  const metrics = await p.evaluate(inspectReader);
  const current = await p.evaluate(async () => {
    const photo = document.querySelector(".ref-darkroom");
    const image = photo.querySelector("img");
    await image.decode();
    const bar = document.querySelector(".ref-contact-list");
    const item = bar.querySelector("[aria-current]");
    const b = item.getBoundingClientRect(),
      r = bar.getBoundingClientRect(),
      el = photo.getBoundingClientRect();
    const caption = document.querySelector(".ref-photo-note");
    const note = caption.getBoundingClientRect(),
      tools = document.querySelector(".ref-zoom-tools").getBoundingClientRect();
    const dst = photo.querySelector(".ref-light-track").getBoundingClientRect();
    const hit = document.elementFromPoint(b.left + b.width * 0.5, b.top + b.height * 0.5);
    const round = (o) => [o.left, o.top, o.width, o.height].map((x) => Math.round(x));
    const hidden = !bar.clientHeight;
    const active =
      hidden ||
      (item.contains(hit) &&
        b.left >= r.left - 1 &&
        b.right <= r.right + 1 &&
        b.top >= r.top - 1 &&
        b.bottom <= r.bottom + 1);
    const overlap = (a, b) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5;
    return {
      src: image.src,
      device: photo.closest(".ref-image-view").dataset.plate,
      portrait: matchMedia("(orientation:portrait) and (max-width:640px)").matches,
      w: image.naturalWidth,
      h: image.naturalHeight,
      index: Number(photo.dataset.photoIndex),
      zoom: Number(photo.dataset.zoomLevel),
      thumb: Number(item.dataset.refThumb),
      active,
      note: round(note),
      el: round(el),
      strip: round(r),
      target: round(b),
      size: round(dst),
      tools: round(tools),
      captionMatches: caption.firstElementChild.innerText === image.alt,
      covered: overlap(el, tools) || overlap(el, note) || overlap(el, r),
    };
  });
  const issues = metrics.issues;
  const phone = override ?? current.portrait;
  const src = phone ? picture.phone : picture.wide;
  if (current.device !== (phone ? "phone" : "wide") || phone !== current.h > current.w)
    issues.push(["device", phone, current]);
  if (
    current.index !== index ||
    current.thumb !== index ||
    current.src !== src ||
    current.w < 800 ||
    current.h < 400 ||
    !current.captionMatches
  )
    issues.push(["wrong image", current]);
  if (!current.active) issues.push(["selected thumb clipped", current.target, current.strip]);
  if (current.covered || current.el[2] < 235 || current.el[3] < 122)
    issues.push(["covered image", current]);
  const name = id + "-" + spot;
  if (issues.length) {
    report.issues.push({ name, issues });
    console.log("ISSUE", name, JSON.stringify(issues.slice(0, 2)));
  }
  report.steps.push({ name, ...current });
  if (issues.length || (!process.env.DRY && !spot.startsWith("fit-"))) await snap(p, name);
}
async function tour(page, lang, size, url, layout) {
  const [w, h] = list(size),
    touch = w < 1100,
    id = (lang === "en" ? "en" : "tw") + "-" + size;
  const p = await page.newPage({
    viewport: { width: w, height: h },
    hasTouch: touch,
    isMobile: touch,
  });
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => report.errors.push(id + " " + e.message));
  p.on("console", (m) => {
    if (m.type() === "error") report.errors.push(id + " " + m.text().slice(0, 160));
  });
  const tc = await p.context().newCDPSession(p);
  const { tap, loc, drag, xy, event, up, wait, close } = controls(p, w, h, touch, tc, id, report);
  try {
    await openDocument(p, url, lang);
    const links = p.locator(".ref-prose figure [data-ref-image]");
    const sources = await links.evaluateAll((els) =>
      els.map((e) => ({ wide: e.href, phone: e.dataset.refPhone })),
    );
    const total = sources.length;
    assert(
      total >= 11 && new Set(sources.map((x) => x.wide)).size === total,
      "manual figure count " + total,
    );
    assert(
      sources.every((s) => s.phone && s.wide !== s.phone) &&
        new Set(sources.map((x) => x.phone)).size === total,
      "missing mobile illustration",
    );
    const selected = 2;
    const source = links.nth(selected);
    const getPos = () => p.locator(".ref-body").evaluate((e) => e.scrollTop);
    const getFocus = () => links.evaluateAll((els) => els.indexOf(document.activeElement));
    const dark = ".ref-darkroom";
    const index = async () => Number(await loc(dark).getAttribute("data-photo-index"));
    const zoom = async () => Number(await loc(dark).getAttribute("data-zoom-level"));
    const inspect = (n, spot, delay, override) =>
      verify(p, id, n, spot, sources[n], delay, override);
    const aim = async () => {
      await source.scrollIntoViewIfNeeded();
      await source.locator("img").evaluate((i) => i.decode());
      await source.evaluate((a) => a.scrollIntoView({ block: "center" }));
      await wait(130);
      const start = await getPos();
      if (touch) await source.tap();
      else await source.click();
      await loc(dark).waitFor();
      return start;
    };
    const before = await aim();
    await inspect(selected, "open");
    const wasPhone = await p.evaluate(
      () => matchMedia("(orientation:portrait) and (max-width:640px)").matches,
    );
    await tap("[data-ref-device]");
    await inspect(selected, "device", 250, !wasPhone);
    await p.keyboard.press("d");
    await inspect(selected, "restore");
    await drag(dark, [0.78, 0.58], [0.23, 0.52], 8);
    await inspect(3, "swipe");
    if (touch) {
      const a = await xy(dark, 0.36, 0.56),
        b = await xy(dark, 0.64, 0.56);
      await event("touchStart", a, b);
      for (let i = 1; i <= 6; i++) {
        await event("touchMove", [a[0] - w * 0.024 * i, a[1]], [b[0] + w * 0.024 * i, b[1]]);
        await wait(22);
      }
      await event("touchEnd", [a[0] - w * 0.144, a[1]]);
      await event("touchMove", [a[0] - 0.31 * w, a[1] + 2]);
      await up();
    } else {
      await p.mouse.move(...(await xy(dark)));
      await p.mouse.wheel(0, -380);
    }
    await wait(160);
    assert((await zoom()) > 1.48, "no zoom " + (await zoom()));
    await drag(dark, [0.81, 0.55], [0.24, 0.48], 6);
    await inspect(3, "pan");
    await tap('[data-zoom="fit"]');
    await tap('[data-ref-step="prev"]');
    await inspect(2, "prev");
    await tap('[data-ref-step="next"]');
    await inspect(3, "next");
    await loc(dark).focus();
    await p.keyboard.press("Home");
    await wait(400);
    await inspect(0, "first");
    await p.keyboard.press("ArrowLeft");
    assert.equal(await index(), 0);
    for (let i = 0; i < total; i++) {
      if (i) await p.keyboard.press("ArrowRight");
      await inspect(i, "f" + (i + 1), 390);
    }
    await p.keyboard.press("PageDown");
    assert.equal(await index(), total - 1);
    await tap("[data-ref-device]");
    await inspect(total - 1, "other-last", 250, !wasPhone);
    await tap("[data-ref-device]", 250);
    await close();
    await source.waitFor();
    assert.equal(await getFocus(), selected, "back focus");
    assert(
      Math.abs(before - (await getPos())) < 3,
      "back to original scroll " + before + " vs " + (await getPos()),
    );
    await aim();
    await tap("[data-ref-return]");
    assert.equal(await getFocus(), selected);
    await aim();
    await loc(dark).focus();
    await p.keyboard.press("End");
    await wait(460);
    if (layout) {
      for (const k of breakpoints.split(",")) {
        const [width, height] = list(k);
        await p.setViewportSize({ width, height });
        await inspect(total - 1, "fit-" + k, 235);
      }
      await p.setViewportSize({ width: w, height: h });
      await wait(440);
    }
    if (await loc(".ref-contact-list").isVisible()) {
      await tap('[data-ref-thumb="7"]', 370);
      await inspect(7, "thumb");
    }
    await loc(dark).focus();
    await p.keyboard.press("End");
    await wait(385);
    await tap("[data-ref-source]", 230);
    assert.equal(await getFocus(), total - 1, "last image in the text");
    const last = links.last();
    const expected = await last.evaluate((a) => {
      const frame = a.closest(".ref-body").getBoundingClientRect(),
        r = a.getBoundingClientRect();
      if (r.bottom <= frame.top || r.top >= frame.bottom) throw Error("off-screen after return");
      return Array.from(a.closest("article").querySelectorAll("[data-chapter]"))
        .reverse()
        .find((e) => e.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING)?.dataset
        .chapter;
    });
    assert.equal(new URL(p.url()).hash, "#" + expected);
    console.log("OK", id, total, report.steps.length, report.issues.length);
  } catch (e) {
    const msg = id + " " + report.action + " " + e.stack?.slice(0, 700);
    report.errors.push(msg);
    console.log("FAIL", msg);
    await snap(p, id + "-error").catch(() => {});
  } finally {
    await p.close();
    store();
  }
}
run(async (browser, url) => {
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(",")) {
    for (const [i, size] of widths.entries())
      await tour(browser, lang, size, url, i === 0 && !!process.env.FULL);
  }
  console.log({
    steps: report.steps.length,
    errors: report.errors.length,
    issues: report.issues.length,
  });
  assert(!report.errors.length && !report.issues.length);
});
