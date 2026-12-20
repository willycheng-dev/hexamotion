// A pointer can inspect all views without mutating the session. The effect
// and camera are committed together on release, never on a canceled gesture.
const { journey } = require("./journey.cjs");
const { live } = require("./kit.cjs");
const { geometry } = require("./angles.cjs");
const { inspectFilm } = require("./director.cjs");
const assert = require("node:assert/strict");
const id = process.env.START || "driving";
const last = id === "driving" ? 3 : id === "seismic" ? 2 : 1;

function fit() {
  const panel = document.querySelector(".take-menu");
  if (!panel) return { issues: [["closed"]] };
  const box = (e) => e.getBoundingClientRect();
  const dim = (e) => {
    const r = box(e);
    return [r.left, r.top, r.width, r.height].map(Math.round);
  };
  const b = panel.querySelector(".take-board");
  const issues = [];
  if (panel.scrollHeight > panel.clientHeight + 1)
    issues.push(["tall", panel.scrollHeight, panel.clientHeight]);
  if (panel.scrollWidth > panel.clientWidth + 1)
    issues.push(["wide", panel.scrollWidth, panel.clientWidth]);
  if (document.documentElement.scrollWidth > innerWidth + 1) issues.push(["horizontal"]);
  const slots = panel.querySelectorAll("button,.take-sweep,.console-note,.shot-tile span");
  const keys = [];
  for (const x of slots) {
    if (!x.offsetHeight) continue;
    const r = box(x);
    const name = x.getAttribute("aria-label") ?? x.textContent;
    if (x.scrollWidth > x.clientWidth + 2 || x.scrollHeight > x.clientHeight + 2)
      issues.push(["overflow", name, dim(x), x.scrollWidth, x.scrollHeight]);
    if (r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
      issues.push(["outside", name, dim(x)]);
    if (
      x.matches("button") &&
      !x.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    )
      issues.push(["hit", name]);
    for (const [k, q, title] of keys) {
      if (
        !x.contains(k) &&
        !k.contains(x) &&
        Math.min(r.bottom, q.bottom) > Math.max(r.top, q.top) + 1.5 &&
        Math.min(r.right, q.right) > Math.max(r.left, q.left) + 1.5
      )
        issues.push(["collision", name, title]);
    }
    keys.push([x, r, name]);
  }
  const photos = [...panel.querySelectorAll(".shot-tile img[data-lit=true]")];
  if (photos.length !== 4 || photos.some((p) => p.naturalWidth !== 384 || p.naturalHeight !== 230))
    issues.push(["missing stills"]);
  return {
    issues,
    cells: {
      pos: dim(panel),
      look: b.dataset.look,
      angle: b.dataset.view,
      drag: b.dataset.dragging,
      buttons: slots.length,
    },
  };
}
module.exports = { fit };
if (require.main === module)
  journey(
    "take-picker",
    async ({
      p,
      wait,
      tap,
      visible,
      log,
      touch,
      event,
      loc,
      capture,
      xy,
      down,
      up,
      move,
      close,
      download,
    }) => {
      await live(p, id);
      const room = ".world-channel",
        menu = ".take-menu";
      const button = (i) => '[data-variant-choice="' + i + '"]',
        tile = (i) => '[data-shot="' + i + '"]';
      const current = () =>
        p.evaluate(() => {
          const s = document.querySelector(".world-channel").dataset;
          return [+s.camera, +s.variant];
        });
      let box;
      const shot = async (key) => {
        const n = log.steps.length;
        await capture(key, { check: fit, sleep: 212 });
        const state = log.steps[n].cells;
        const pos = state.pos;
        if (box) assert.deepEqual(pos, box, "Popup moved while sliding");
        return state;
      };
      const open = async () => {
        box = null;
        await tap(".shot-select", 282);
        await p.evaluate(() =>
          Promise.all([...document.querySelectorAll(".take-menu img")].map((i) => i.decode())),
        );
        assert.equal(await p.locator(".take-menu [data-variant-choice]").count(), last + 1);
      };
      const apply = async (camera, variant, label) => {
        await loc(menu).waitFor({ state: "hidden" });
        await wait(273);
        assert.deepEqual(await current(), [camera, variant], label);
        await capture(label, { measure: false });
        const g = await p.evaluate(geometry);
        if (g.problems.length) log.issues.push({ name: label, issues: g.problems });
      };
      await open();
      const orig = await shot("initial");
      box = orig.pos;
      await down(...(await xy(button(0))));
      await wait(58);
      const to = await xy(button(last));
      await move(...to);
      await wait(46);
      const dusk = await shot("effects");
      assert.equal(dusk.look, String(last));
      assert.deepEqual(await current(), [0, 0]);
      const target = await xy(tile(1));
      await move(...target);
      const cabin = await shot("camera");
      assert.equal(cabin.angle, "1");
      assert.equal(cabin.drag, "true");
      assert.equal(cabin.look, String(last));
      await up();
      await apply(1, last, "committed");
      await open();
      await down(...(await xy(button(last))));
      await wait(45);
      await move(...(await xy(button(0))));
      await wait(55);
      if (touch) await event("touchCancel");
      else {
        const top = await loc(".take-board").boundingBox();
        await move(top.x + 30, Math.max(1, top.y - 14));
        await up();
      }
      assert(await visible(menu), "Release outside must keep the menu open");
      assert.deepEqual(await current(), [1, last]);
      await shot("canceled");
      await loc(button(last)).focus();
      await p.keyboard.press("ArrowLeft");
      await p.keyboard.press("ArrowUp");
      await p.keyboard.press("ArrowRight");
      await p.keyboard.press("Enter");
      await apply(2, last - 1, "keyboard");
      await open();
      await tap(button(last));
      await apply(2, last, "single");
      if (process.env.FILES) {
        await tap(".station-film");
        await loc(".director-portal canvas").waitFor({ timeout: 30000 });
        await wait(440);
        await tap("[data-film-tab=frame]", 240);
        const option = (i) => '.film-cluster [data-option="' + i + '"]';
        assert.equal(
          await loc(option(last)).getAttribute("aria-pressed"),
          "true",
          "Director lost variant",
        );
        await tap("[data-option=world]");
        await tap('[data-eye="0"]');
        await tap(option(0));
        await tap(option(last));
        await capture("film", { check: inspectFilm });
        const one = await download("[data-shutter=photo]", "sample");
        assert(one.bytes.readUInt32BE(16) >= 720 && one.bytes.readUInt32BE(20) >= 720);
        await tap("[data-film-close]");
        assert.deepEqual(await current(), [2, last]);
      }
      await open();
      await tap(tile(0));
      await apply(0, last, "tap");
      if (touch) {
        await open();
        await close();
      }
    },
    { panel: "&scene=" + id, ready: ".studio .webgl canvas", locales: "zh-Hant,en" },
  );
