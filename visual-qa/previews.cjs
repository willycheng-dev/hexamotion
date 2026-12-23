// Preview navigation and time-indexed source data. No simulated media stubs.
const { run, live, save, snap } = require("./kit.cjs");
const assert = require("node:assert/strict");
run(async (b, url) => {
  const shots = {},
    problems = [],
    interruptions = [];
  const persist = () => save("previews", { shots, problems, interruptions });
  const local = process.env.QA_LIVE || url;
  for (const [width, height, touch] of [
    [390, 844, true],
    [1440, 900, false],
    [844, 390, true],
  ]) {
    const name = "preview-" + width;
    const p = await b.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch });
    const v = (shots[width] = {});
    p.setDefaultTimeout(13000);
    p.on("pageerror", (e) => problems.push(String(e)));
    const wait = (t) => p.waitForTimeout(t);
    const photo = (k) => snap(p, name + "-" + k);
    const s = (selector) => p.locator(".studio-dialog " + selector).first();
    const act = async (selector) => (touch ? s(selector).tap() : s(selector).click());
    const media = s(".reel video");
    const range = s(".reel-scrub input");
    const loaded = async (id) => {
      const reel = s('.reel[data-id="' + id + '"] video[data-ready=true]');
      try {
        await reel.waitFor({ state: "attached", timeout: 18000 });
        await s(".reel-scrub path[d]").waitFor({ state: "attached" });
      } catch (err) {
        console.log(
          id,
          await media.evaluate((m) => [
            m.readyState,
            m.networkState,
            m.error?.message,
            m.currentSrc,
          ]),
        );
        throw err;
      }
    };
    const clip = () =>
      media.evaluate((m) => ({
        id: m.closest(".reel").dataset.id,
        duration: m.duration,
        size: [m.videoWidth, m.videoHeight],
        time: m.currentTime,
        ready: m.readyState,
        paused: m.paused,
        done: m.ended,
        seekable: m.seekable.length ? m.seekable.end(0) : null,
        position: m.closest(".reel").querySelector("input").valueAsNumber,
        value: m.closest(".reel").querySelector(".reel-channel span").textContent,
        active: [...document.querySelectorAll("video")].filter((el) => !el.paused).length,
      }));
    const open = async () => {
      if (touch) await p.locator(".mobile-dock button").nth(1).tap();
      else await p.locator(".mast-nav button").first().click();
      await s(".catalog-search input").waitFor();
      await wait(490);
    };
    const cdp = await p.context().newCDPSession(p);
    const send = (name, ...points) =>
      cdp.send("Input.dispatchTouchEvent", { type: "touch" + name, touchPoints: points });
    const loadedMedia = [];
    p.on("response", (r) => {
      if (r.url().includes(".mp4"))
        loadedMedia.push({
          file: r.url().split("/").pop(),
          code: r.status(),
          mime: r.headers()["content-type"],
        });
    });
    await p.goto(local + "?scene=marine&lang=zh-Hant", { timeout: 75000 });
    await live(p);
    await wait(390);
    if (touch) assert.equal(loadedMedia.length, 0);
    await open();
    await loaded("marine");
    await p.waitForFunction(
      () => document.querySelector(".studio-dialog video").currentTime > 0.15,
    );
    v.began = await clip();
    assert(
      v.began.time > 0 && v.began.active === 1 && v.began.duration === 4.8,
      JSON.stringify(v.began),
    );
    await photo("library");
    const ids = await p
      .locator(".studio-dialog .scene-entry")
      .evaluateAll((list) => list.map((e) => e.dataset.row));
    assert.equal(new Set(ids).size, 13);
    await act(".reel-play");
    await wait(170);
    assert((await clip()).paused);
    const scroll = await range.boundingBox();
    const sample = (a) => ({
      x: scroll.x + scroll.width * a,
      y: scroll.y + scroll.height * 0.5,
      id: 1,
    });
    if (touch) {
      await send("Start", sample(0.14));
      for (let i = 0; i < 10; i++) await send("Move", sample(0.14 + 0.06 * i));
      await send("End");
    } else {
      const a = sample(0.14),
        z = sample(0.68);
      await p.mouse.move(a.x, a.y);
      await p.mouse.down();
      await p.mouse.move(z.x, z.y, { steps: 12 });
      await p.mouse.up();
    }
    await wait(380);
    v.seek = await clip();
    await photo("scrub");
    persist();
    assert(
      v.seek.time > 2.9 &&
        v.seek.time < 3.65 &&
        v.seek.paused &&
        Math.abs(v.seek.position - v.seek.time) < 0.04,
      JSON.stringify(v.seek),
    );
    await range.press("Home");
    await wait(170);
    assert.equal((await clip()).time, 0);
    await range.press("ArrowRight");
    await wait(165);
    assert(Math.abs((await clip()).time - 1 / 30) < 0.003);
    if (touch) {
      const scr = await s(".reel-surface").boundingBox();
      const xy = (x) => ({ x: scr.x + scr.width * x, y: scr.y + scr.height * 0.47, id: 1 });
      for (const [end, cancel] of [
        [0.14, true],
        [0.65, false],
        [0.18, false],
      ]) {
        await send("Start", xy(0.71));
        for (let i = 1; i <= 6; i++) await send("Move", xy(0.71 + ((end - 0.71) * i) / 6));
        await wait(135);
        const tx = await s(".reel-track").evaluate(
          (n) => new DOMMatrix(getComputedStyle(n).transform).m41,
        );
        assert(Math.abs(tx - scr.width * (end - 0.71)) < 2, "Preview should follow touch exactly");
        if (cancel) {
          await s(".reel-target.next").waitFor();
          assert.equal(await s(".reel-enter").isVisible(), false);
          await photo("swipe");
        }
        await send(cancel ? "Cancel" : "End");
        await wait(435);
        const id = end === 0.18 ? "seismic" : "marine";
        assert.equal((await clip()).id, id);
        interruptions.push({ width, delta: tx, cancel, id });
      }
    } else {
      await s(".reel-surface").press("ArrowRight");
    }
    await loaded("seismic");
    await wait(220);
    v.next = await clip();
    persist();
    assert.equal(await p.locator(".world-view").getAttribute("data-world"), "marine");
    await act(".reel-steps button:first-child");
    await loaded("marine");
    await act('[data-row="driving"] .scene-preview');
    await loaded("driving");
    await wait(160);
    if (width === 390) {
      v.library = {};
      for (const id of ids) {
        await act('[data-row="' + id + '"] .scene-preview');
        await loaded(id);
        await range.press("Home");
        await wait(110);
        const r = await range.boundingBox();
        await p.touchscreen.tap(r.x + r.width * 0.5, r.y + r.height * 0.5);
        await wait(350);
        const c = await clip();
        const { samples, fps } = await p.evaluate(
          async (id) =>
            await (await fetch(new URL("worlds/previews/" + id + ".json", location.href))).json(),
          id,
        );
        const ix = Math.min(samples.length - 1, Math.floor(c.time * fps + 0.0001));
        const value = parseFloat(c.value);
        const precision = (c.value.match(/^-?[0-9]+\.([0-9]+)/)?.[1] || "").length;
        v.library[id] = { ...c, count: samples.length, expected: samples[ix], fps, ix };
        assert.equal(c.id, id);
        assert.equal(c.duration, 4.8);
        assert.deepEqual(c.size, [1056, 528]);
        assert.equal(samples.length, 144);
        assert(c.paused && c.time > 2.2 && c.time < 2.6);
        assert(
          Math.abs(samples[ix] - value) <= 0.50001 * 10 ** -precision,
          JSON.stringify(v.library[id]),
        );
        await photo("clip-" + id);
        persist();
      }
      await act(".reel-play");
      await p.waitForFunction(() => document.querySelector(".studio-dialog video").ended);
      v.ended = await clip();
      await act(".reel-surface");
      await wait(330);
      v.restart = await clip();
      assert(v.ended.done && v.restart.time > 0 && v.restart.time < 1.5 && !v.restart.paused);
    }
    await act(".scene-groups button:last-of-type");
    await wait(410);
    assert.equal(await p.locator(".studio-dialog .scene-launch").count(), 2);
    await photo("optics");
    const search = s(".catalog-search input");
    await search.fill("ZZZ QQQ HELLO");
    await wait(170);
    await photo("empty");
    await act(".no-scenes button");
    assert.equal(await p.locator(".studio-dialog .scene-launch").count(), 13);
    await search.fill("車輛");
    await loaded("driving");
    await wait(210);
    await photo("match");
    await act(".reel-enter");
    await live(p, "driving");
    await wait(500);
    await photo("drive");
    await p.emulateMedia({ reducedMotion: "reduce" });
    await open();
    await wait(540);
    v.reduced = await clip();
    assert.equal(v.reduced.active, 0);
    assert.equal(v.reduced.time, 0);
    await act(".reel-steps button:last-child");
    await wait(200);
    assert.equal((await clip()).id, "marine");
    assert.equal((await clip()).time, 0);
    await act(".reel-play");
    await loaded("marine");
    await p.waitForFunction(() => document.querySelector(".studio-dialog video").currentTime > 0.1);
    assert.equal((await clip()).active, 1);
    await p.keyboard.press("Escape");
    await p.locator(".studio-dialog").waitFor({ state: "detached" });
    assert.equal(await p.locator(".world-view").getAttribute("data-world"), "driving");
    v.requests = loadedMedia;
    persist();
    await p.close();
  }
  assert.deepEqual(problems, []);
});
