const { run, snap, live, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
// A touch can interrupt a drawer or a thumbnail strip. Use the browser's own pointer
// routing for these transitions. No product state is injected.
run(async (b, url) => {
  const data = { failures: [], events: [], requests: [] };
  const saveNow = () => save("interruptions", data);
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  p.setDefaultTimeout(13000);
  p.on("pageerror", (e) => data.failures.push(e.message));
  p.on("response", (r) => {
    if (r.url().includes(".mp4")) data.requests.push([r.url().split("/").pop(), r.status()]);
  });
  const c = await p.context().newCDPSession(p);
  const send = (name, ...points) =>
    c.send("Input.dispatchTouchEvent", { type: "touch" + name, touchPoints: points });
  const wait = (ms) => p.waitForTimeout(ms);
  const at = async (selector) => {
    const r = await p.locator(selector).first().boundingBox();
    assert(r, selector);
    return (x, y, id = 1) => ({ x: r.x + r.width * x, y: r.y + r.height * y, id });
  };
  const active = (selector) => p.locator(selector).first();
  const tap = (selector) => active(selector).tap();
  const close = () => p.locator("dialog[open]").waitFor({ state: "detached" });
  const open = async () => {
    await p.locator(".mobile-dock button").nth(1).tap();
    await active(".catalog-search").waitFor();
    await wait(400);
  };
  const gallery = async (id) => p.locator('dialog .reel[data-id="' + id + '"]').waitFor();
  const local = process.env.QA_LIVE || url;
  await p.goto(local + "?lang=zh-Hant", { timeout: 75000 });
  await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 70000 });
  await active(".gesture-disc").waitFor();
  await wait(570);
  await p.locator(".drive-tabs button").nth(2).tap();
  const axis = () => p.locator(".axis-digits").allInnerTexts();
  const disc = await at(".gesture-disc");
  data.initial = await axis();
  await send("Start", disc(0.33, 0.5), disc(0.67, 0.5, 2));
  for (let i = 1; i <= 6; i++)
    await send(
      "Move",
      disc(0.33 - i * 0.02, 0.5 - i * 0.019),
      disc(0.67 + i * 0.02, 0.5 + i * 0.019, 2),
    );
  await p
    .waitForFunction(
      (before) =>
        [...document.querySelectorAll(".axis-digits")].every((n, i) => n.innerText !== before[i]),
      data.initial,
      { timeout: 3500 },
    )
    .catch(() => {});
  await wait(430);
  await snap(p, "free-twist");
  data.dual = {
    values: await axis(),
    angle: await active(".disc-pinch").getAttribute("transform"),
    radius: Number(await active(".disc-pinch circle").getAttribute("r")),
  };
  saveNow();
  assert.notDeepEqual(data.dual.values, data.initial);
  assert(data.dual.radius > 46 && data.dual.angle.includes("rotate"));
  assert.equal(await active(".gesture-disc").getAttribute("data-fingers"), "2");
  await send("Cancel");
  await wait(270);
  assert.equal(await active(".gesture-disc").getAttribute("data-fingers"), null);
  await tap(".disc-caption button");
  await wait(330);
  await open();
  await gallery("flight");
  await active("dialog video[data-ready]").waitFor({ state: "attached" });
  await wait(300);
  await snap(p, "launch-hires");
  await p.evaluate(() => {
    window.drawerEvents = [];
    for (let k of ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"]) {
      window.addEventListener(
        k,
        (e) =>
          window.drawerEvents.push([
            k,
            e.target.closest(".sheet-heading") ? "heading" : e.target.tagName,
            document.querySelector("dialog")?.dataset.pull,
          ]),
        true,
      );
    }
  });
  const h = await at(".sheet-heading");
  const shift = (n) => {
    const pt = h(0.23, 0.5);
    pt.y += n;
    return pt;
  };
  await send("Start", shift(0));
  await send("Move", shift(73));
  await wait(150);
  const end = send("End"),
    again = send("Start", shift(78));
  await Promise.all([end, again]);
  await wait(105);
  data.events = await p.evaluate(() => window.drawerEvents);
  data.catch = await active("dialog")
    .getAttribute("data-pull", { timeout: 1500 })
    .catch(() => null);
  saveNow();
  assert.equal(data.catch, "holding", JSON.stringify(data.events));
  await send("Move", shift(2));
  await send("End");
  await wait(400);
  assert.equal(await active("dialog").getAttribute("data-pull"), null);
  assert.equal(await active("dialog").evaluate((n) => getComputedStyle(n).transform), "none");
  await tap(".sheet-stop");
  assert(await active("dialog .scene-launch").isDisabled());
  assert(await active("dialog .reel-enter").isDisabled());
  await snap(p, "brake-guard");
  await tap(".sheet-stop");
  await wait(300);
  assert(await active("dialog .scene-launch").isEnabled());
  const surface = await at("dialog .reel-surface");
  await send("Start", surface(0.81, 0.53));
  await send("Move", surface(0.42, 0.53));
  await wait(50);
  await p.setViewportSize({ width: 844, height: 390 });
  await wait(250);
  await send("End");
  await wait(300);
  await gallery("flight");
  data.track = await active("dialog .reel-track").evaluate(
    (el) => new DOMMatrix(getComputedStyle(el).transform).m41,
  );
  assert.equal(data.track, 0);
  await snap(p, "rotated-gallery");
  await p.setViewportSize({ width: 390, height: 844 });
  await wait(340);
  await tap('.studio-dialog .scene-entry[data-row="marine"] .scene-launch');
  await live(p);
  await wait(700);
  let screen = await at(".world-window");
  await send("Start", screen(0.25, 0.68));
  await send("Move", screen(0.41, 0.52));
  await wait(165);
  await p.setViewportSize({ width: 844, height: 390 });
  await wait(320);
  assert.equal(await active(".world-window").getAttribute("data-dragging"), null);
  await send("End");
  await wait(230);
  await p.setViewportSize({ width: 390, height: 844 });
  await wait(310);
  await tap(".feedback-reset");
  await wait(155);
  screen = await at(".world-window");
  await send("Start", screen(0.42, 0.52), screen(0.58, 0.52, 2));
  for (let i = 1; i <= 14; i++)
    await send(
      "Move",
      screen(0.42 - 0.008 * i, 0.52 - 0.007 * i),
      screen(0.58 + 0.008 * i, 0.52 + 0.007 * i, 2),
    );
  await wait(260);
  await snap(p, "marine-fingers-hires");
  await send("End");
  await wait(370);
  assert.equal(await active(".world-window").getAttribute("data-dragging"), null);
  await open();
  await gallery("marine");
  await active(".studio-dialog .catalog-search input").fill("光纖");
  await gallery("photonics");
  await p.keyboard.press("Escape");
  await wait(420);
  data.clear = await active(".catalog-search input")
    .inputValue({ timeout: 1200 })
    .catch(() => null);
  assert.equal(data.clear, "", "Escape should clear search before closing");
  await p.keyboard.press("Escape");
  await close();
  await wait(190);
  await open();
  const title = await at(".sheet-heading");
  await p.evaluate(() => {
    window.flickEvents = [];
    for (const k of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
      document
        .querySelector(".sheet-heading")
        .addEventListener(k, (e) => window.flickEvents.push([e.type, e.timeStamp, e.clientY]));
    }
  });
  // CDP acknowledgements are not part of the intended 36 ms movement. Supply
  // monotonically increasing event timestamps and also check what the browser saw.
  const flick = title(0.22, 0.47),
    t = Date.now() / 1000 - 0.05;
  for (const [type, dt, dy] of [
    ["touchStart", 0, 0],
    ["touchMove", 0.021, 21],
    ["touchMove", 0.031, 36],
    ["touchEnd", 0.036, null],
  ]) {
    await c.send("Input.dispatchTouchEvent", {
      type,
      timestamp: t + dt,
      touchPoints: dy === null ? [] : [{ ...flick, y: flick.y + dy }],
    });
  }
  await wait(480);
  data.flickClosed = (await p.locator("dialog").count()) === 0;
  data.flickEvents = await p.evaluate(() => window.flickEvents);
  const first = data.flickEvents.at(0),
    last = data.flickEvents.at(-1);
  data.flickSpeed = ((last[2] - first[2]) * 1000) / (last[1] - first[1]);
  saveNow();
  assert(data.flickSpeed > 520, JSON.stringify(data.flickEvents));
  assert(data.flickClosed);
  saveNow();
  await p.close();

  // A single damaged clip must leave its still, input guide and launch action usable.
  if (!process.env.QA_LIVE) {
    const q = await b.newPage({ viewport: { width: 1280, height: 720 } });
    q.on("pageerror", (e) => data.failures.push(e.message));
    await q.route("**/worlds/previews/flight.mp4", (route) => route.abort());
    await q.goto(url + "?lang=zh-Hant&sheet=catalog", { timeout: 65000 });
    await q.locator("dialog .reel-play[disabled]").waitFor({ timeout: 28000 });
    await waitForPhoto(q);
    assert(
      await q.locator("dialog .current-shot").evaluate((n) => n.complete && n.naturalWidth > 0),
    );
    assert(await q.locator("dialog .reel-enter").isEnabled());
    await snap(q, "clip-fallback");
    await q.locator("dialog .reel-steps button:last-child").click();
    await q
      .locator("dialog .reel[data-id=driving] video[data-ready]")
      .waitFor({ state: "attached" });
    await q.locator("dialog .reel-enter").click();
    await live(q, "driving");
    data.fallback = true;
    await q.close();
  }
  async function waitForPhoto(q) {
    await q.locator("#launch-preview").waitFor({ state: "hidden", timeout: 50000 });
    await q.waitForTimeout(250);
  }
  saveNow();
  assert.deepEqual(data.failures, []);
});
