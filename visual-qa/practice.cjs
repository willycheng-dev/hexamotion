// Operate only the public UI. Read the composited rehearsal pixels before and
// after a gesture and keep the live command, time and background rig separate.
const assert = require("node:assert/strict");
const { journey } = require("./journey.cjs");
const { live } = require("./kit.cjs");
const { inspectWindow } = require("./lab-windows.cjs");
const apps = (process.env.START || "flight,manual").split(",");
const primary = apps[0];
const tab = ".gesture-lesson ",
  surface = tab + ".lesson-surface";
const measure = () => {
  const c = document.querySelector(".lesson-surface canvas");
  const w = c.width,
    h = c.height;
  const b = document.createElement("canvas");
  b.width = 32;
  b.height = 22;
  const q = b.getContext("2d", { willReadFrequently: true });
  q.drawImage(c, 0, 0, 32, 22);
  const rgb = [...q.getImageData(0, 0, 32, 22).data].filter((x, i) => i % 4 !== 3);
  const clock = document.querySelector(".simtime");
  return {
    size: [w, h],
    range: Math.max(...rgb) - Math.min(...rgb),
    checksum: rgb.reduce((n, x, i) => n + x * ((i % 7) + 1), 0),
    ready: c.dataset.ready,
    clock: clock.getAttribute("datetime") || clock.textContent,
    value: [...document.querySelectorAll(".lesson-output span")].map((e) => +e.dataset.value),
    actual: [...document.querySelectorAll(".command-reading,.axis-digits b")].map(
      (e) => e.dataset.value ?? e.textContent,
    ),
    done: document.querySelector(".coach-goal")?.dataset.aligned === "true",
    state: document.querySelector(".lesson-state").textContent,
  };
};
async function rehearse(ctx, lang, url) {
  const { p, tap, log, down, move, up, wait, capture, visible, loc, drag, xy, touch, event } = ctx;
  let name = "";
  const read = () => p.evaluate(measure);
  const shot = async (key, sleep = 125) => {
    await capture(name + "-" + key, { sleep, check: inspectWindow });
    const m = await read();
    assert(
      m.ready === "true" && m.size[0] >= 135 && m.size[1] > 65 && m.range > 38,
      JSON.stringify(m),
    );
    Object.assign(log.steps.at(-1), m);
    return m;
  };
  const ready = async () => {
    await loc(surface + " canvas[data-ready=true]").waitFor({ timeout: 20000 });
    await wait(250);
  };
  const guide = async (k) => {
    if (k !== "manual") await tap(".feedback-icon");
    else if (await visible(".mast-right .icon-btn[title]:not([data-sound-toggle])"))
      await tap(".mast-right .icon-btn[title]:not([data-sound-toggle])");
    else if (await visible(".mobile-guide")) await tap(".mobile-guide");
    else {
      await tap(".studio>.mobile-dock button:last-of-type");
      await tap("[data-machine=guide]");
    }
    await ready();
  };
  const open = async (k, index) => {
    name = k;
    log.action = k;
    if (index) {
      if (k === "manual") {
        await tap(
          ".studio>.mobile-dock button:last-of-type:visible,.mast-nav button:last-child:visible",
        );
        await tap("[data-machine=manual]");
      } else {
        await tap(
          ".studio>.mobile-dock button:nth-child(2):visible,.mast-nav button:first-child:visible",
        );
        await tap('dialog [data-row="' + k + '"] .catalog-item');
      }
    }
    await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 48000 });
    if (k !== "manual") {
      await live(p, k);
      await wait(390);
      await drag(".world-window", [0.42, 0.61], [0.57, 0.49], 8, 27);
      await wait(180);
    } else {
      await loc(".gesture-disc").waitFor();
      if (await visible(".boot-step")) await tap(".boot-step");
      await wait(390);
    }
    await guide(k);
  };
  for (const [i, k] of apps.entries()) {
    await open(k, i);
    const before = await shot("demo");
    await tap(".lesson-tools button:last-child", 120);
    const held = await shot("held");
    assert.deepEqual((await shot("still", 370)).value, held.value);
    await tap(".lesson-tools button:last-child", 170);
    const pad = k === "manual" ? ".lesson-surface .direct-pad" : ".practice-touch";
    const box = await ctx.box(pad);
    if (k === "flight" || k === "manual") {
      const a = await xy(pad, 0.32, 0.54);
      const r = Math.max(78, Math.min(248, 0.405 * Math.min(box.width, box.height)));
      const dx = k === "manual" ? r * 0.59 : Math.max(86, Math.min(244, 0.31 * box.width)) * 0.73;
      const dy = k === "manual" ? -r * 0.46 : Math.max(63, Math.min(175, 0.4 * box.height)) * 0.46;
      await down(...a);
      for (let n = 1; n <= 9; n++) {
        await move(a[0] + (n * dx) / 9, a[1] + (n * dy) / 9);
        await wait(25);
      }
    } else await drag(pad, [0.39, 0.57], [0.6, 0.39], 7, 24, true);
    const heldTouch = await shot("user-down", 220);
    await up();
    const user = await shot("user", 250);
    assert(
      user.value.some((x) => Math.abs(x) > 4),
      JSON.stringify(user),
    );
    if (k === "flight" || k === "manual")
      assert(user.done, "unreachable goal " + JSON.stringify(user));
    assert.notEqual(before.checksum, user.checksum);
    assert.deepEqual(heldTouch.value, user.value);
    if (touch) {
      await event("touchStart", await xy(pad, 0.5, 0.5));
      await event("touchEnd");
      await wait(70);
      await event("touchStart", await xy(pad, 0.5, 0.5));
      await event("touchEnd");
    } else await loc(pad).dblclick();
    const clear = await shot("center", 240);
    assert.deepEqual(clear.value, [0, 0]);
    await tap("[data-lesson=" + (k === "manual" ? "twist" : "pair") + "]");
    if (touch) {
      const q = await xy(pad, 0.5, 0.5);
      await event("touchStart", [q[0] - 25, q[1]], [q[0] + 25, q[1]]);
      for (let j = 1; j <= 7; j++) {
        await event(
          "touchMove",
          [q[0] - 25 - j * 0.65, q[1] - 2 * j],
          [q[0] + 25 + j * 4, q[1] + j * 0.6],
        );
        await wait(22);
      }
      const paired = await shot("two-down", 120);
      assert(
        paired.value.some((v) => Math.abs(v) > 1),
        "no pinch output",
      );
      await event("touchEnd");
      await shot("two", 155);
    } else {
      await loc(pad).press("ArrowRight");
      const moved = await shot("key");
      assert(moved.value[0] > 0, "movement by keyboard");
    }
    if (k === "manual") {
      for (const [name, test] of [
        ["launch", "m/s"],
        ["push", "N·s"],
      ]) {
        await tap("[data-lesson=" + name + "]", 390);
        await drag(".practice-impact", [0.46, 0.49], [0.61, 0.61], 6, 30, true);
        await shot(name + "-aim", 100);
        await up();
        await shot(name + "-go", 240);
        const summary = await p.locator(".lesson-output span").allTextContents();
        assert(
          summary[1].trim().endsWith("1") &&
            summary[0].includes(test) &&
            !summary[0].includes("0.00"),
          summary.join(" / "),
        );
        await loc(".practice-impact").press("Enter");
        await shot(name + "-key", 270);
        assert((await p.locator(".lesson-output span").nth(1).textContent()).trim().endsWith("2"));
      }
    } else {
      await tap(".coach-next", 240);
      const face = ".coach-column .instrument-zone";
      await loc(face).first().press("ArrowRight");
      let read = await shot("precision", 140);
      if (!read.value.some((v) => v !== 0)) {
        await loc(face).press("ArrowUp");
        read = await shot("precision-vertical");
      }
      assert(
        read.value.some((v) => v !== 0),
        "precision instrument ignored input",
      );
    }
    await tap(".coach-notes");
    await loc(".coach-keys").waitFor();
    await shot("notes", 225);
    await p.keyboard.press("Escape");
    await loc(".coach-keys").waitFor({ state: "hidden" });
    const after = await shot("isolated");
    assert.deepEqual(after.actual, before.actual, "live simulation changed");
    assert.equal(after.clock, before.clock, "live clock moved during practice");
    await tap(".coach-release", 180);
    await loc("dialog[open]").waitFor({ state: "hidden" });
    if (k !== "manual") {
      const actual = await p.evaluate(() =>
        [...document.querySelectorAll(".command-reading")].map((e) => e.dataset.value),
      );
      assert.deepEqual(actual, before.actual);
    }
    if (i === apps.length - 1) {
      await wait(1310);
      const resumed = await loc(".simtime").textContent();
      assert.notEqual(resumed, before.clock, "no return to live time");
      await guide(k);
      await tap(".sheet-stop");
      await loc(".lesson-lock").waitFor();
      const locked = await shot("stopped", 180);
      await p.keyboard.press("e");
      const locked2 = await shot("held-stop", 210);
      assert.equal(locked.checksum, locked2.checksum);
      await tap(".sheet-stop");
      await loc(".lesson-lock").waitFor({ state: "hidden" });
      await shot("resumed");
      await tap(".sheet-heading .icon-btn");
      await loc("dialog[open]").waitFor({ state: "hidden" });
    }
  }
}
journey("practice", rehearse, { panel: "&scene=" + primary, ready: ".studio .webgl canvas" });
