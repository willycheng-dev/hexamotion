// Exercise the two-finger navigator through the touchscreen. No synthetic
// handlers or leaked simulation state. Export the exact visible slice.
const { journey } = require("./journey.cjs");
const { live } = require("./kit.cjs");
const assert = require("node:assert/strict");

function layout() {
  const panel = document.querySelector(".scope-config");
  const target = panel || document.querySelector(".cs-telemetry .scope");
  const issues = [],
    cells = {};
  const box = (e) => e.getBoundingClientRect();
  const dim = (r) => [r.x, r.y, r.width, r.height].map(Math.round);
  const windowRect = box(target);
  cells.rect = dim(windowRect);
  if (
    target.scrollWidth > target.clientWidth + 2 ||
    document.documentElement.scrollWidth > innerWidth
  )
    issues.push("scrollWidth");
  const list = [];
  const sel = panel
    ? "button,.console-caption,.scope-explain p,.scope-quick"
    : "button,.scope-channel,.scope-live,.scope-plot canvas,[data-mark]";
  for (const el of target.querySelectorAll(sel)) {
    const r = box(el);
    if (!r.width || !r.height) continue;
    const name =
      el.dataset.save ||
      el.dataset.mark ||
      el.getAttribute("aria-label") ||
      el.innerText?.slice(0, 18);
    if (
      r.left < windowRect.left - 1 ||
      r.right > windowRect.right + 1 ||
      el.scrollWidth > el.clientWidth + 2
    )
      issues.push(["width", name, dim(r)]);
    if (el.matches("button,canvas")) {
      const x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      if (
        r.bottom > windowRect.bottom + 1 ||
        r.y < windowRect.y - 1 ||
        r.bottom > innerHeight + 1 ||
        r.top < 0
      )
        issues.push(["offscreen", name, dim(r)]);
      if (!el.contains(document.elementFromPoint(x, y))) issues.push(["blocked", name, dim(r)]);
    }
    for (const [q, k, title] of list) {
      if (k.contains(el) || el.contains(k)) continue;
      if (
        Math.min(q.right, r.right) - Math.max(q.left, r.left) > 1.5 &&
        Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 1.5
      )
        issues.push(["overlap", title, name]);
    }
    list.push([r, el, name]);
  }
  if (panel) {
    cells.height = [target.scrollHeight, target.clientHeight];
    if (
      target.scrollHeight > target.clientHeight + 1 &&
      target.querySelector('.scope-settings[data-count="6"]')
    )
      issues.push(["vertical-scroll", cells.height]);
  }
  return { issues, cells };
}
async function inspectExport(p, pic, count) {
  assert.equal(pic.bytes.readUInt32BE(16), 1800);
  assert.equal(pic.bytes.readUInt32BE(20), 920);
  const stats = await p.evaluate(
    async ({ data, n }) => {
      const bytes = Uint8Array.from(atob(data), (x) => x.charCodeAt(0));
      const bits = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const c = document.createElement("canvas");
      c.width = bits.width;
      c.height = bits.height;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(bits, 0, 0);
      bits.close();
      const lit = (x, y, w, h) => {
        const a = ctx.getImageData(
          Math.round(x * 1.8),
          Math.round(y * 1.8),
          Math.round(w * 1.8),
          Math.round(h * 1.8),
        ).data;
        let hits = 0;
        for (let i = 0; i < a.length; i += 4) if (Math.max(a[i], a[i + 1], a[i + 2]) > 150) hits++;
        return hits;
      };
      return {
        logo: lit(20, 12, 157, 47),
        gutter: lit(178, 11, 27, 51),
        name: lit(206, 12, 340, 47),
        times: lit(550, 12, 429, 47),
        readout: Array.from({ length: n }, (_, i) =>
          [451, 470, 489].map((y) => lit(25 + (950 * i) / n, y - 8, 950 / n - 19, 16)),
        ),
      };
    },
    { data: pic.bytes.toString("base64"), n: count },
  );
  assert.equal(stats.gutter, 0, "No gap between wordmark and channel");
  assert(stats.logo >= 100 && stats.name >= 45 && stats.times >= 120);
  assert(
    stats.readout.flat().every((n) => n >= 25),
    "Missing measurement on the PNG",
  );
  return stats;
}
module.exports = { layout };
if (require.main === module)
  journey(
    "scope-hands",
    async ({
      p,
      tap,
      tc,
      visible,
      loc,
      box,
      wait,
      capture,
      close,
      event,
      log,
      download,
      touch,
    }) => {
      await live(p, "marine");
      const mobile = (await loc(".studio").getAttribute("data-compact")) === "true";
      if (mobile) await tap(".studio>.mobile-dock button:nth-child(3)");
      else if (await visible(".mast-right .engine-status")) await tap(".mast-right .engine-status");
      else {
        await tap(".mast-nav button:nth-child(2)");
        await tap("[data-machine=telemetry]");
      }
      const sc = ".cs-telemetry .scope",
        chart = sc + " canvas";
      await loc(chart).waitFor();
      await tap(".scope-size", 260);
      const shot = async (name, delay = 250) => {
        log.action = name;
        await capture(name, { check: layout, sleep: delay });
      };
      const waitSamples = (n) =>
        p.waitForFunction(
          ([s, n]) => Number(document.querySelector(s)?.dataset.samples) > n,
          [sc, n],
          { timeout: 15000 },
        );
      const state = () =>
        p.evaluate((s) => {
          const el = document.querySelector(s);
          const data = el.dataset;
          const a = el.querySelector("[data-mark=a] span")?.textContent;
          const b = el.querySelector("[data-mark=b] span")?.textContent;
          return {
            samples: Number(data.samples),
            first: Number(data.first),
            full: Number(data.archive),
            steps: Number(data.intervals),
            a,
            b,
            marked: el.querySelector("[data-mark][aria-pressed=true]")?.dataset.mark,
            out: el.querySelector("[data-out]")?.dataset.mark,
            frozen: data.held === "true",
          };
        }, sc);
      await waitSamples(132);
      await tap(".scope-freeze", 220);
      const before = await state();
      assert(before.frozen && before.a && before.b && before.steps === 150);
      await shot("initial");
      const frame = await box(chart);
      const point = (f) => [frame.x + frame.width * f, frame.y + frame.height * 0.55];
      const focus = () => loc(chart).focus();
      const pinch = async (from, to, abort = false, proof = false) => {
        const pair = (q) => q.map(point);
        const start = pair(from);
        await event("touchStart", start[0]);
        await wait(43);
        await event("touchStart", ...start);
        await wait(89);
        for (let i = 1; i <= 7; i++) {
          await event("touchMove", ...pair(from.map((v, j) => v + ((to[j] - v) * i) / 7)));
          await wait(38);
        }
        if (proof) {
          assert(await visible(".scope-loupe"), "Missing zoom cue");
          await shot("pinching", 85);
        }
        await event(abort ? "touchCancel" : "touchEnd");
        await wait(163);
        assert(!(await visible(".scope-loupe")), "Retained pinch cue");
        const after = await state();
        assert(
          after.frozen && after.a === before.a && after.b === before.b,
          "Cursor moved during two-finger gesture",
        );
        return after;
      };
      let cropped;
      if (touch) {
        cropped = await pinch([0.47, 0.67], [0.2, 0.94], false, true);
        assert(cropped.steps < 64 && cropped.steps > 26);
        const panned = await pinch([0.39, 0.66], [0.5, 0.77], true);
        assert(cropped.first > panned.first && Math.abs(cropped.steps - panned.steps) <= 1);
        cropped = panned;
      } else {
        await focus();
        await p.keyboard.press("Equal");
        await p.keyboard.press("Equal");
        await wait(173);
        cropped = await state();
        assert(cropped.steps === 38);
      }
      assert(cropped.out, "Expected one offscreen marker");
      await shot("cropped");
      await tap("[data-mark=" + cropped.out + "]");
      const recall = await state();
      assert.equal(recall.marked, cropped.out);
      assert.notEqual(recall.out, cropped.out);
      assert.equal(recall.a, before.a);
      assert.equal(recall.b, before.b);
      await shot("recalled");
      await tap(".scope-config-key");
      await shot("window");
      const csv = await download("[data-save=values]", "slice");
      const dataRows = csv.bytes.toString("utf8").trim().split(/\r?\n/).slice(1);
      const times = dataRows.map((s) => Number(s.split(",")[0]));
      assert.equal(dataRows.length, recall.samples);
      const target = parseFloat(recall[recall.marked]);
      assert(
        times.some((t) => Math.abs(t - target) < 0.0006),
        "Active marker missing in export",
      );
      assert(
        Math.abs(times.at(-1) - times[0] - (recall.samples - 1) / 30) < 0.0002,
        "Time base mismatch",
      );
      await tap(".scope-config-key");
      await tap('[data-seconds="30"]', 162);
      const all = await state();
      assert(
        all.frozen &&
          all.full === all.samples &&
          all.steps === 900 &&
          all.a === before.a &&
          all.b === before.b,
      );
      assert(!all.out);
      await tap('[data-seconds="2"]');
      const two = await state();
      assert(two.samples === 61 && two.a === before.a && two.b === before.b && two.frozen);
      await shot("period");
      await close();
      await focus();
      await p.keyboard.press("Minus");
      await wait(110);
      assert.equal((await state()).steps, 120);
      await p.keyboard.press("Home");
      await wait(144);
      assert.equal(await loc(chart).getAttribute("aria-valuenow"), "0");
      await p.keyboard.press("End");
      await wait(120);
      assert.equal(await loc(chart).getAttribute("aria-valuenow"), String(before.full - 1));
      await tap(".scope-config-key");
      if (process.env.FILES) {
        const pic = await download("[data-save=scope]", "charts");
        log.steps.at(-1).png = await inspectExport(p, pic, 3);
      } else await close();
      await tap(".scope-freeze");
      assert.equal((await state()).frozen, false);
      for (const key of ["load", "trackX", "speed"]) {
        await tap(".scope-channel", 198);
        await tap("[data-channel=" + key + "]");
        await tap(".scope-config-key");
        await shot("lines-" + key);
        const first = ".scope-config-lines button:first-child";
        if (key !== "speed") {
          await tap(first);
          assert.equal(await loc(first).getAttribute("aria-pressed"), "false");
          await tap(first);
          assert.equal(await loc(first).getAttribute("aria-pressed"), "true");
        }
        await close();
        if (key === "load") {
          await tap(".scope-freeze", 118);
          await focus();
          await p.keyboard.press("Equal");
          await wait(100);
          assert.equal((await state()).steps, 30);
          if (process.env.FILES) {
            await tap(".scope-config-key");
            const six = await download("[data-save=scope]", "forces");
            log.steps.at(-1).png = await inspectExport(p, six, 6);
          }
          await tap(".scope-freeze");
        }
      }
      await shot("complete");
      log.steps.at(-1).proof = {
        before,
        cropped,
        recall,
        all,
        rows: dataRows.length,
        span: times.at(-1) - times[0],
      };
    },
    { panel: "&scene=marine", ready: ".studio .webgl canvas", locales: "zh-Hant,en" },
  );
