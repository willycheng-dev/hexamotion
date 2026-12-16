// Real Chrome touch sequences, including touchCancel, interruption and two fingers.
const assert = require("node:assert/strict");
const { run, live, snap, save } = require("./kit.cjs");
const rect = async (locator) => {
  const r = await locator.boundingBox();
  assert(r && r.width > 0 && r.height > 0, locator.toString());
  return (x, y, id = 1) => ({ x: r.x + r.width * x, y: r.y + r.height * y, id });
};
const safe = (v) => Math.round(v * 1000) / 1000;

run(async (browser, origin) => {
  const results = {},
    errors = [];
  for (const [width, height, touch] of [
    [390, 844, true],
    [844, 390, true],
    [1440, 900, false],
  ]) {
    const key = "input-" + width;
    const p = await browser.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
    });
    const cdp = await p.context().newCDPSession(p);
    const send = (name, ...points) =>
      cdp.send("Input.dispatchTouchEvent", { type: "touch" + name, touchPoints: points });
    const loc = (selector) => p.locator(selector).first();
    const click = async (selector) => (touch ? loc(selector).tap() : loc(selector).click());
    const wait = (n) => p.waitForTimeout(n);
    const photo = (name) => snap(p, key + "-" + name);
    const cmd = () =>
      p.locator(".command-reading").evaluateAll((list) => list.map((e) => Number(e.dataset.value)));
    const release = () => p.locator(".studio-dialog").waitFor({ state: "detached" });
    const state = async () =>
      p.locator(".world-window").evaluate((e) => ({
        contacts: Number(e.dataset.dragging || 0),
        learned: !!e.dataset.learned,
        hint: +getComputedStyle(e.querySelector(".world-cue")).opacity,
        draw: +getComputedStyle(e.querySelector(".world-gesture-trace")).opacity,
        values: e.querySelector(".gesture-values").innerText,
        paths: [...e.querySelectorAll(".world-gesture-path")].map(
          (n) => n.getAttribute("d")?.length || 0,
        ),
        chord: e.querySelector("line").getAttribute("visibility"),
        rings: [...e.querySelectorAll(".touch-probe[visibility=visible]")].map((n) =>
          n.getAttribute("transform"),
        ),
      }));
    const data = (results[key] = {});
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(10000);
    await p.goto((process.env.QA_LIVE || origin) + "?scene=marine&lang=zh-Hant", {
      timeout: 75000,
    });
    await live(p);
    await wait(530);
    const world = loc(".world-window");
    let pos = await rect(world);
    data.start = await cmd();
    assert.equal(data.start.length, 2);
    await photo("initial");
    if (touch) {
      await send("Start", pos(0.29, 0.63));
      for (let i = 1; i <= 12; i++)
        await send("Move", pos(0.29 + (0.37 * i) / 12, 0.63 - 0.22 * Math.sin((i * Math.PI) / 24)));
    } else {
      const a = pos(0.29, 0.63),
        b = pos(0.66, 0.41);
      await p.mouse.move(a.x, a.y);
      await p.mouse.down();
      await p.mouse.move(b.x, b.y, { steps: 12 });
    }
    await wait(200);
    data.one = await state();
    data.single = await cmd();
    await photo("drag");
    assert(
      data.one.contacts === 1 &&
        data.one.draw === 1 &&
        data.one.learned &&
        data.one.paths[0] > 10 &&
        data.one.hint === 0,
    );
    assert.notDeepEqual(data.start, data.single);
    if (touch) await send("End");
    else await p.mouse.up();
    await wait(390);
    data.rest = await state();
    await photo("released");
    assert.equal(data.rest.contacts, 0);
    assert.equal(data.rest.draw, 0);
    assert.deepEqual(await cmd(), data.single);
    if (touch) {
      await send("Start", pos(0.33, 0.5), pos(0.67, 0.5, 2));
      for (let i = 1; i <= 9; i++)
        await send(
          "Move",
          pos(0.33 + (0.055 * i) / 9, 0.5 + (0.19 * i) / 9),
          pos(0.67 - (0.055 * i) / 9, 0.5 - (0.19 * i) / 9, 2),
        );
      await wait(190);
      data.two = await state();
      data.dual = await cmd();
      await photo("pair");
      assert(
        data.two.contacts === 2 && data.two.rings.length === 2 && data.two.chord === "visible",
      );
      assert.notDeepEqual(data.dual, data.single);
      await send("Cancel");
      await wait(340);
      data.cancelled = await state();
      assert(
        data.cancelled.contacts === 0 &&
          data.cancelled.rings.length === 0 &&
          data.cancelled.draw === 0,
      );
      const a = pos(0.46, 0.62);
      await p.touchscreen.tap(a.x, a.y);
      await wait(62);
      await p.touchscreen.tap(a.x, a.y);
    } else {
      await world.press("ArrowLeft");
      await wait(150);
      assert.notDeepEqual(data.single, await cmd());
      await world.press("Home");
    }
    await wait(320);
    data.home = await cmd();
    assert(
      data.home.every((n) => n === 0),
      JSON.stringify(data),
    );
    await click(".feedback-icon");
    await loc(".gesture-lesson").waitFor();
    await wait(850);
    await photo("guide");
    const parts = p.locator(".gesture-lesson header button");
    const guide = () => loc(".lesson-output").innerText();
    await parts.nth(1).click();
    await wait(1150);
    data.demonstration = await guide();
    await photo("tutorial");
    await parts.nth(2).click();
    await wait(100);
    data.paused = await guide();
    await wait(310);
    assert.equal(data.paused, await guide());
    await parts.nth(2).click();
    await wait(900);
    data.resumed = await guide();
    assert.notEqual(data.paused, data.resumed);
    assert.deepEqual(await cmd(), data.home);
    await click(".sheet-heading .icon-btn");
    await release();
    await click(".precision-toggle");
    await loc(".instrument-zone").waitFor();
    await wait(380);
    const zone = loc(".instrument-zone");
    const z = await rect(zone),
      start = z(0.46, 0.48),
      end = z(0.66, 0.29);
    if (touch) {
      await send("Start", start);
      await send("Move", end);
    } else {
      await p.mouse.move(start.x, start.y);
      await p.mouse.down();
      await p.mouse.move(end.x, end.y, { steps: 6 });
    }
    await wait(175);
    await photo("precision");
    data.precision = await loc(".instrument-command").textContent();
    assert.equal(await p.locator(".instrument-zone[data-holding]").count(), 1);
    if (touch) await send("Cancel");
    else await p.mouse.up();
    await wait(200);
    assert.equal(await p.locator(".instrument-zone[data-holding]").count(), 0);
    await click(".precision-toggle");
    await wait(350);
    if (touch) {
      await p.locator(".mobile-dock button").nth(1).tap();
      await loc(".catalog-search").waitFor();
      await wait(500);
      const h = await rect(loc(".sheet-heading"));
      const pos = h(0.2, 0.5);
      const delta = (n) => ({
        ...pos,
        [width > height ? "x" : "y"]: pos[width > height ? "x" : "y"] + n,
      });
      const offset = () =>
        loc(".studio-dialog").evaluate((n) => {
          const m = new DOMMatrix(
            getComputedStyle(n).transform === "none" ? undefined : getComputedStyle(n).transform,
          );
          return Math.max(m.m41, m.m42);
        });
      await send("Start", pos);
      await send("Move", delta(30));
      await wait(150);
      data.pulled = safe(await offset());
      assert(Math.abs(data.pulled - 30) < 1);
      await send("End");
      await wait(390);
      assert.equal(await offset(), 0);
      await send("Start", pos);
      await send("Move", delta(104));
      await wait(50);
      await photo("pull");
      await send("Cancel");
      await wait(390);
      assert.equal(await offset(), 0);
      await send("Start", pos);
      await send("Move", delta(66));
      await wait(140);
      await send("End");
      await release();
      assert.equal(await loc(".mobile-dock").isVisible(), true);
    }
    await p.close();
    save("interactions", { results, errors });
  }
  assert.deepEqual(errors, []);
});
