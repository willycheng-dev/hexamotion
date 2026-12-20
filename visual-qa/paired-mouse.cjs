// Use real mouse buttons in the live view and independent rehearsal. Do not
// alter scene internals or replace the hardware event channel with test hooks.
const assert = require("node:assert/strict");
const { journey } = require("./journey.cjs");
const { live } = require("./kit.cjs");
const { inspectWindow } = require("./lab-windows.cjs");
const apps = (process.env.WORLDS || "flight,marine,docking,cinema").split(",");
const scene = ".world-window",
  trial = ".practice-touch";
const bound = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
async function pairs({ p, loc, wait, tap, xy, box, capture, log }) {
  const read = async (k) =>
    p
      .locator(k + " .gesture-values b")
      .evaluateAll((list) => list.map((e) => parseInt(e.textContent, 10)));
  const sample = async (
    k,
    button,
    id,
    x,
    y,
    { shift = false, blur = false, photo = false } = {},
  ) => {
    const b = await box(k);
    const [px, py] = await xy(k, 0.34, id === "flight" ? 0.34 : 0.67);
    const pinch = [
      "camera",
      "seismic",
      "marine",
      "balance",
      "vibration",
      "cinema",
      "machining",
    ].includes(id);
    const hx = bound(0.31 * b.width, 86, 244),
      hy = bound(0.4 * b.height, 63, 175);
    const dx = hx * x,
      dy = (id === "flight" ? 1 : -1) * (pinch ? Math.min(hx, hy) : hy) * y;
    if (shift) await p.keyboard.down("Shift");
    await p.mouse.move(px, py);
    await p.mouse.down({ button });
    await p.mouse.move(px + dx, py + dy, { steps: 7 });
    await wait(74);
    const count = await loc(k).getAttribute("data-dragging");
    assert.equal(count, "2", "paired drag " + id);
    assert.equal(await loc(k + " .world-gesture-chord").getAttribute("visibility"), "visible");
    const held = await read(k);
    const label = id + (k === trial ? "-practice" : shift ? "-shift" : blur ? "-blur" : "-live");
    await capture(label, { sleep: 30, measure: k === trial, check: inspectWindow, photo });
    Object.assign(log.steps.at(-1), { held, count, button, dx, dy });
    if (blur) {
      await p.evaluate(() => window.dispatchEvent(new Event("blur")));
      await p.mouse.move(px, py, { steps: 3 });
    }
    await p.mouse.up({ button });
    if (shift) await p.keyboard.up("Shift");
    await wait(72);
    assert.equal(await loc(k).getAttribute("data-dragging"), null);
    assert.deepEqual(await read(k), held);
    return held;
  };
  const near = (v, e) => assert(Math.abs(v - e) < 2, JSON.stringify({ v, e }));
  const reset = async () => {
    await loc(scene).press("Home");
    await wait(65);
    assert.deepEqual(await read(scene), [0, 0]);
  };
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.evaluate(() =>
    document.addEventListener("contextmenu", (event) => {
      if (event.target.closest(".world-window"))
        document.documentElement.dataset.qaMenu = String(event.defaultPrevented);
    }),
  );
  for (const [index, id] of apps.entries()) {
    if (index) {
      await tap(
        ".studio>.mobile-dock button:nth-child(2):visible,.mast-nav button:first-child:visible",
      );
      await tap('dialog [data-row="' + id + '"] .catalog-item');
    }
    await live(p, id);
    await wait(360);
    await reset();
    const precision = ["optics", "docking", "photonics"].includes(id);
    const gain = precision ? 0.25 : 1;
    const held = await sample(scene, "right", id, 0.55, 0.65, { photo: !index });
    near(held[0], 55 * gain);
    near(held[1], 65 * gain);
    await p.mouse.dblclick(...(await xy(scene)), { button: "right" });
    await wait(80);
    assert.deepEqual(await read(scene), held, "secondary button must not reset");
    const browserMenu = await p.locator("html").getAttribute("data-qa-menu");
    assert.equal(browserMenu, "true");
    const fine = await sample(scene, "right", id, -0.4, -0.6, { shift: true });
    near(fine[0], 45 * gain);
    near(fine[1], 50 * gain);
    if (!index) await sample(scene, "right", id, -0.2, -0.2, { blur: true });
    await reset();
    await tap(".feedback-icon");
    await loc(".lesson-surface canvas[data-ready=true]").waitFor({ timeout: 20000 });
    await tap("[data-lesson=pair]");
    await loc(".gesture-lesson[data-stage=ready]").waitFor();
    assert(!(await loc(".coach-scale strong").isVisible()));
    assert.equal(await loc(".coach-goal").getAttribute("data-aligned"), "false");
    await capture(id + "-ready", { check: inspectWindow, photo: !index });
    const target = await p
      .locator(".lesson-output span")
      .evaluateAll((s) => s.map((e) => Number(e.dataset.value)));
    assert(
      target.every((n) => n > 0),
      "demo must end away from neutral",
    );
    const actual = await sample(
      trial,
      "left",
      id,
      target[0] / (100 * gain),
      target[1] / (100 * gain),
      { photo: !index },
    );
    assert.equal(
      await loc(".coach-goal").getAttribute("data-aligned"),
      "true",
      JSON.stringify({ id, actual, target }),
    );
    assert.equal(await p.locator(".lesson-output>[data-good=true]").count(), 2);
    await loc(trial).dblclick();
    await wait(120);
    assert.deepEqual(await read(trial), [0, 0]);
    await tap(".coach-release");
    await loc("dialog[open]").waitFor({ state: "hidden" });
    assert.deepEqual(await read(scene), [0, 0]);
  }
}
journey("paired-mouse", pairs, { panel: "&scene=" + apps[0], ready: ".studio .webgl canvas" });
