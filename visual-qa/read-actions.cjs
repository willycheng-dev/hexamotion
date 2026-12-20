/** Use keyboard, pointer, wheel and CDP touch, preserving the actual history stack. */
const { run, save, snap, live } = require("./kit.cjs");
const { controls } = require("./journey.cjs");
const { inspectReader, openDocument } = require("./reference.cjs");
const assert = require("node:assert/strict");
const list = (process.env.ONLY || "1440x900,390x844,844x390,768x1024,280x600,568x320")
  .split(",")
  .map((q) => q.split("x").map(Number));
const log = { steps: [], issues: [], files: [], errors: [], action: "entry" };
log.dump = () => save("reading", log);
async function readRoute(ct, lang, url) {
  const { p, w, h, tap, visible, loc, close, capture, download, drag, xy, up, wait, touch, event } =
    ct;
  const check = (k, ms = 200) => capture(k, { check: inspectReader, sleep: ms });
  const key = "dialog.station-reference",
    query = ".ref-search input";
  const aside = async () => {
    if ((await visible(".ref-menu")) && !(await visible(".ref-tools"))) await tap(".ref-menu", 300);
    assert(await visible(".ref-tools"), "contents not visible");
  };
  const page = async () => {
    if (await visible("[data-hide-index]")) await tap("[data-hide-index]");
  };
  const nextDoc = async (d) => {
    await page();
    await tap("[data-document=" + d + "]");
    await loc(".ref-prose").waitFor();
    await wait(245);
  };
  const pressed = (elt) =>
    loc(elt)
      .getAttribute("aria-pressed")
      .then((x) => x === "true");
  const y = () => loc(".ref-body").evaluate((e) => e.scrollTop);
  const cue = (k) => loc(key).getAttribute("data-" + k);
  const source = p.url();
  const narrow = w < 864;
  if (!process.env.ZOOM_ONLY) {
    await check("manual");
    const pdf = ".ref-downloads [download][href$=pdf]",
      md = ".ref-downloads [download][href$=md]";
    await aside();
    if (process.env.FILES) {
      const a = await download(pdf, "guide"),
        b = await download(md, "source");
      assert.equal(a.bytes.toString("ascii", 0, 5), "%PDF-");
      assert(b.bytes.toString().includes("HEXAMOTION"));
    }
    const chapters = await p
      .locator("[data-chapter]")
      .evaluateAll((els) => els.map((h) => h.dataset.chapter));
    const a = chapters[2],
      b = chapters[3];
    assert(a && b);
    await tap('[data-jump="' + a + '"]');
    assert.equal(new URL(p.url()).hash, "#" + a);
    await check("chapter", 320);
    assert((await y()) > 100);
    await tap(".ref-pin");
    assert(await pressed(".ref-pin"), "bookmark");
    await tap("[data-ref-go=next]", 640);
    assert.equal(new URL(p.url()).hash, "#" + b);
    await tap("[data-ref-go=previous]", 600);
    assert.equal(new URL(p.url()).hash, "#" + a);
    await tap(".ref-type");
    await tap(".ref-type");
    assert.equal(await cue("scale"), "2");
    await check("font");
    await p.reload({ waitUntil: "domcontentloaded" });
    await loc(".ref-prose").waitFor();
    await wait(580);
    assert.equal(await cue("scale"), "2");
    assert(await pressed(".ref-pin"), "restored pin");
    await aside();
    await tap("[data-ref-pins]");
    assert.equal(await p.locator("[data-jump]").count(), 1);
    await check("marked");
    await tap('[data-jump="' + a + '"]');
    await tap(".ref-pin");
    assert.equal(await pressed(".ref-pin"), false);
    await tap(".ref-type");
    if (narrow) await tap(".ref-search-key");
    else await p.keyboard.press("/");
    await wait(260);
    assert(await loc(query).evaluate((e) => e === document.activeElement));
    await loc(query).fill("no (test) + [not found]");
    await loc(".ref-empty").waitFor();
    await check("empty");
    await loc(query).fill(lang === "en" ? "motion" : "控制");
    await loc('[data-result="2"]').waitFor();
    await loc(query).press("Enter");
    await wait(220);
    await check("first");
    const markInfo = () =>
      p.evaluate(() => {
        const set = CSS.highlights.get("hx-focus");
        if (!set) return {};
        const range = Array.from(set)[0],
          box = document.querySelector(".ref-body").getBoundingClientRect(),
          r = range.getBoundingClientRect();
        const name = range.startContainer.parentElement.closest("td,th")?.tagName;
        return {
          s: range.toString(),
          inside:
            r.bottom > box.top && r.top < box.bottom && r.right > box.left && r.left < box.right,
          name,
        };
      });
    assert((await markInfo()).inside, "highlight outside " + JSON.stringify(await markInfo()));
    await tap(".ref-jog [data-found=next]:visible,.ref-index-title [data-found=next]:visible");
    await check("second");
    assert((await markInfo()).inside);
    if (narrow) {
      await tap(".ref-done");
      await tap(".ref-search-key", 280);
    } else await tap("[data-ref-clear]");
    const term = await p.evaluate(() => {
      const all = document.querySelector(".ref-prose").textContent.toLowerCase();
      const values = [];
      for (const e of document.querySelectorAll(".ref-table-wrap :is(td,th)")) {
        const wrap = e.closest(".ref-table-wrap");
        for (const x of e.childNodes) {
          if (x.nodeType !== Node.TEXT_NODE) continue;
          const q = x.data.trim().slice(0, Math.min(16, x.data.trim().length));
          if (q.length < 4 || all.split(q.toLowerCase()).length !== 2) continue;
          const left = e.offsetLeft - wrap.offsetLeft - wrap.clientWidth;
          values.push({ q, left });
        }
      }
      values.sort((a, b) => b.left - a.left);
      return values[0]?.q;
    });
    assert(term, "unique table sample");
    await loc(query).fill(term);
    await loc('[data-result="0"]').waitFor();
    await tap('[data-result="0"]', 260);
    await check("table");
    const match = await markInfo();
    assert(match.inside && match.name, "table search " + JSON.stringify({ match, term }));
    if (narrow) await tap(".ref-done");
    else await tap("[data-ref-clear]");
    await drag(".ref-tape", [0.22, 0.48], [0.71, 0.48], 7);
    await wait(310);
    const pos = Number(await loc(".ref-tape").inputValue());
    assert(Math.abs(pos - 710) < 55, "expected 71% " + pos);
    await check("progress");
  }
  await nextDoc("verification");
  await loc("section #ref-release-audit").waitFor();
  await check("verification");
  await tap("[data-ref-image]");
  await loc(".ref-darkroom").waitFor();
  const get = () => loc(".ref-darkroom").getAttribute("data-zoom-level").then(Number);
  if (touch) {
    const a = await xy(".ref-darkroom", 0.36, 0.55),
      b = await xy(".ref-darkroom", 0.64, 0.55);
    await event("touchStart", a, b);
    for (let i = 1; i <= 6; i++) {
      await event("touchMove", [a[0] - w * 0.02 * i, a[1] + i], [b[0] + w * 0.02 * i, b[1] + i]);
      await wait(30);
    }
    await up();
  } else {
    await p.mouse.move(...(await xy(".ref-darkroom")));
    await p.mouse.wheel(0, -420);
  }
  await wait(210);
  assert((await get()) > 1.24, "zoom image " + (await get()));
  await drag(".ref-darkroom", [0.56, 0.57], [0.31, 0.6], 7);
  await check("zoom");
  const old = await get();
  await tap("[data-zoom=in]", 115);
  if (process.env.TRACE)
    console.log(ct.id, JSON.stringify(await p.evaluate(() => window.tapLog?.slice(-9))));
  assert((await get()) > old);
  await tap("[data-zoom=out]");
  assert(Math.abs((await get()) - old) < 0.04);
  await tap("[data-zoom=fit]");
  assert.equal(await get(), 1);
  await tap(".ref-darkroom", 65);
  await tap(".ref-darkroom", 55);
  assert((await get()) > 1.8, "double tap");
  await close();
  assert(!(await visible(".ref-darkroom")));
  assert(await visible(".ref-prose"));
  assert(
    await loc("[data-ref-image]").evaluate((e) => e === document.activeElement),
    "restore source",
  );
  if (process.env.ZOOM_ONLY) return;
  await nextDoc("credits");
  await loc(".ref-credit").waitFor();
  await check("credits");
  await aside();
  const ids = await p
    .locator("[data-source-doc]")
    .evaluateAll((ns) => ns.map((e) => e.dataset.sourceDoc));
  assert.equal(ids.length, 14);
  for (const id of process.env.EVERY ? ids : ["driving", "stage", "docking"]) {
    await aside();
    await tap("[data-source-doc=" + id + "]");
    await loc('[data-kind="credits:' + id + '"] .ref-credit').waitFor();
    assert.equal(new URL(p.url()).searchParams.get("reference"), "credits:" + id);
    const source = id === "stage" ? "stage/credits.txt" : "worlds/" + id + "/credits.txt";
    const same = await p.evaluate(async (href) => {
      const norm = (s) => s.replace(/\s+/g, "");
      return (
        norm(await (await fetch(href)).text()) ===
        norm(document.querySelector(".ref-prose").textContent)
      );
    }, url + source);
    assert(same, "credit text " + id);
  }
  await check("docking");
  await nextDoc("verification");
  await tap('a.ref-scene-link[href*="scene=driving"]');
  await live(p, "driving");
  assert(!(await visible(key)));
  assert.equal(new URL(p.url()).searchParams.get("scene"), "driving");
  await tap(".station-doc");
  await loc(".ref-article").waitFor();
  await check("reopen");
  await close();
  await loc(key).waitFor({ state: "hidden" });
  assert.equal(new URL(p.url()).searchParams.get("scene"), "driving");
  assert.equal(new URL(p.url()).searchParams.get("reference"), null);
  if (!process.env.DRY) await snap(p, ct.id + "-resume");
}
run(async (b, url) => {
  for (const lang of (process.env.LOCALE || "zh-Hant").split(","))
    for (const [w, h] of list) {
      const id = (lang === "en" ? "en" : "tw") + "-" + w + "x" + h,
        touch = w < 1060;
      const p = await b.newPage({
        viewport: { width: w, height: h },
        hasTouch: touch,
        isMobile: touch,
        acceptDownloads: true,
      });
      p.on("pageerror", (e) => log.errors.push(id + " " + e.message));
      p.on("console", (m) => {
        if (m.type() === "error") log.errors.push(id + " " + m.text().slice(0, 230));
      });
      p.setDefaultTimeout(6200);
      try {
        log.action = "open";
        if (process.env.TRACE)
          await p.addInitScript(() => {
            window.tapLog = [];
            for (const type of ["pointerdown", "pointerup", "pointercancel", "click", "touchend"]) {
              document.addEventListener(
                type,
                (e) => {
                  window.tapLog.push([
                    Math.round(performance.now()),
                    type,
                    e.target.closest?.("button")?.dataset?.zoom ?? e.target.className,
                    e.isTrusted,
                    e.defaultPrevented,
                  ]);
                },
                { capture: true, passive: true },
              );
            }
          });
        await openDocument(p, url, lang);
        const tc = await p.context().newCDPSession(p);
        await readRoute(controls(p, w, h, touch, tc, id, log), lang, url);
        console.log("OK", id, log.steps.length, log.errors.length, log.issues.length);
      } catch (e) {
        const msg = [id, log.action, e.stack?.slice(0, 600)].join(" ");
        log.errors.push(msg);
        console.log("FAIL", msg);
        await snap(p, id + "-error").catch(() => {});
      } finally {
        await p.close();
        log.dump();
      }
    }
  console.log(log.steps.length, log.errors.length, log.issues.length);
  assert(!log.errors.length && !log.issues.length);
});
