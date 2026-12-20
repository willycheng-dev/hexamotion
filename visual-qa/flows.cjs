const { run, live, snap, state, save } = require("./kit.cjs");
async function drag(p, loc, dx, dy, touch, during, ax = 0.6, ay = 0.6) {
  const r = await loc.boundingBox(),
    x = Math.round(r.x + r.width * ax),
    y = Math.round(r.y + r.height * ay);
  const c = touch ? await p.context().newCDPSession(p) : null;
  const send = (type, i) =>
    c.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: i == null ? [] : [{ id: 0, x: x + (dx * i) / 5, y: y + (dy * i) / 5 }],
    });
  if (c) await send("touchStart", 0);
  else {
    await p.mouse.move(x, y);
    await p.mouse.down();
  }
  for (let i = 1; i <= 5; i++)
    if (c) await send("touchMove", i);
    else await p.mouse.move(x + (dx * i) / 5, y + (dy * i) / 5);
  try {
    await during();
  } finally {
    if (c) {
      await send("touchEnd");
      await c.detach();
    } else await p.mouse.up();
  }
}
async function measure(p) {
  return p.evaluate(
    () =>
      new Promise((resolve) => {
        let a = [],
          values = [],
          start = performance.now(),
          geom = new Set(),
          prev;
        function frame(t) {
          let el = document.querySelector(".world-window"),
            r = el.getBoundingClientRect();
          geom.add([r.x, r.y, r.width, r.height].join(","));
          values.push(document.querySelector(".world-data")?.innerText);
          if (prev) a.push(Math.round((t - prev) * 10) / 10);
          prev = t;
          if (t - start < 3400 || a.length < 8) requestAnimationFrame(frame);
          else {
            let v = [...a].sort((a, b) => a - b);
            resolve({
              duration: t - start,
              n: a.length,
              p50: v[Math.floor(v.length * 0.5)],
              p95: v[Math.floor(v.length * 0.95)],
              max: v.at(-1),
              geometry: [...geom],
              values: new Set(values).size,
              intervals: a,
            });
          }
        }
        requestAnimationFrame(frame);
      }),
  );
}
async function test(b, url, name, width, height, touch) {
  const p = await b.newPage({
    viewport: { width, height },
    isMobile: touch,
    hasTouch: touch,
    locale: "zh-TW",
  });
  p.setDefaultTimeout(8000);
  const d = { version: b.version(), errors: [], actions: [] },
    store = () => save(name, d),
    l = (s) => p.locator(s).first();
  const photo = async (s) => {
    await p.waitForTimeout(260);
    await snap(p, name + "-" + s);
    d[s] = await state(p);
    store();
  };
  const click = async (s) => {
    if (touch) await l(s).tap();
    else await l(s).click();
    d.actions.push(s);
  };
  const step = async (title, fn) => {
    try {
      await fn();
      d.actions.push("done " + title);
    } catch (e) {
      console.log(name, title, e.message.slice(0, 210));
      d.errors.push([title, e.message.slice(0, 350)]);
      await photo("error-" + title);
    }
    store();
  };
  p.on("pageerror", (e) => d.errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) d.errors.push(r.status() + " " + new URL(r.url()).pathname);
  });
  await p.goto(url + "?scene=marine&lang=zh-Hant", { timeout: 60000 });
  await live(p);
  await photo("start");
  d.gpu = await p.evaluate(() => {
    const g = document.querySelector(".world-window canvas").getContext("webgl2");
    return g?.getParameter(g.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL);
  });
  await step("direct", async () => {
    await drag(p, l(".world-window"), 30, -45, touch, () => photo("drag"));
    await photo("release");
    d.motion = await measure(p);
    await photo("later");
    await click(".feedback-reset");
    await photo("zero");
    d.soundBefore = await l("[data-sound-toggle]:visible").getAttribute("aria-pressed");
    await click("[data-sound-toggle]:visible");
    await p.waitForTimeout(230);
    d.sound = await l("[data-sound-toggle]:visible").getAttribute("aria-pressed");
    await click("[data-sound-toggle]:visible");
    await click('button[aria-label="暫停模擬"]:visible');
    await photo("pause");
    await click('button[aria-label="繼續模擬"]:visible');
    await click(touch ? ".m-stop" : ".mast .estop");
    await photo("stop");
    await click(touch ? ".m-stop" : ".mast .estop");
    await live(p);
  });
  if (touch)
    await step("sheet", async () => {
      await click(".mobile-dock button:nth-child(3)");
      await photo("readings");
      const hdr = l(".sheet-heading");
      const top = () => l(".studio-dialog").evaluate((e) => e.getBoundingClientRect().top);
      d.before = await top();
      await drag(
        p,
        hdr,
        0,
        66,
        true,
        async () => {
          d.during = await top();
          await photo("pull");
        },
        0.23,
        0.5,
      );
      await p.waitForTimeout(320);
      d.closed = !(await l(".studio-dialog").isVisible());
      if (!d.closed) await p.keyboard.press("Escape");
      await p.emulateMedia({ reducedMotion: "reduce" });
      await click(".mobile-dock button:nth-child(4)");
      d.reduced = await l(".studio-dialog").evaluate((e) => getComputedStyle(e).animationName);
      await photo("tools");
      await click(".sheet-heading .icon-btn");
      await p.emulateMedia({ reducedMotion: "no-preference" });
    });
  await step("catalog", async () => {
    await click(touch ? ".mobile-dock button:nth-child(2)" : ".library .more");
    await l(".catalog-search input").fill("車輛");
    await photo("search");
    await click('.catalog-item:has-text("車輛")');
    await live(p, "driving");
    await photo("car");
    const notices = await p.locator(".toast, .scene-notice").allTextContents();
    if (notices.some((text) => text.includes("制動已解除")))
      throw Error("Previous brake status survived the scene change");
    await drag(p, l(".world-window"), 46, -18, touch, () => photo("steer"));
    await photo("coast");
    await click(".feedback-reset");
    await click(".precision-toggle");
    await photo("fine");
    const z = l(".instrument-zone");
    await z.press("ArrowRight");
    await p.waitForTimeout(360);
    d.key = await z.getAttribute("aria-valuenow");
    await z.press("Home");
    await p.waitForTimeout(360);
    d.home = await z.getAttribute("aria-valuenow");
    await click(".precision-toggle");
  });
  await step("play", async () => {
    await click(".station-tabs a:nth-child(2)");
    const launch = '[data-launch="drop"]',
      center = '[data-motion="center"]';
    await l(launch).waitFor({ timeout: 30000 });
    await photo("play");
    await click(launch);
    await l('.hx-play[data-bodies="1"]').waitFor();
    await click(center);
    await l('.hx-play[data-task="center"]').waitFor();
    await photo("center");
    d.auto = await l(center).getAttribute("aria-pressed");
    if (touch) {
      await click(".hx-metrics:visible");
      await l(".hx-tracking .hx-read-ball").waitFor();
      await photo("track");
      await p.keyboard.press("Escape");
      await l(".hx-tracking").waitFor({ state: "hidden" });
    }
    await click(center);
    await l(".hx-play[data-task=idle]").waitFor();
    await click(".clear-balls:visible");
    await l('.hx-play[data-bodies="0"]').waitFor();
    await photo("clear");
  });
  await step("engine", async () => {
    await click(".station-tabs a:nth-child(3)");
    const input = l("[data-knob=surge] input[type=number]:visible");
    await input.waitFor({ timeout: 25000 });
    d.orig = await input.inputValue();
    await input.click();
    await input.press("ControlOrMeta+a");
    await input.pressSequentially("20", { delay: 85 });
    d.typed = await input.inputValue();
    await input.press("Enter");
    await photo("axis");
    d.changed = await input.inputValue();
    if (touch) {
      const slot = async (k, sel) => {
        if (await l(sel).isVisible()) return;
        const key = "[data-switch-panel=" + k + "]";
        if (!(await l(".ee-nav " + key + ":visible").isVisible())) await click(".ee-switcher");
        await click(key + ":visible");
        await l(sel).waitFor();
      };
      await slot("signal", ".ee-signals .scope-plot canvas");
      await photo("scope");
      await slot("inputs", "[data-knob=surge] input[type=number]");
    }
    await input.click();
    await input.press("ControlOrMeta+a");
    await input.pressSequentially(d.orig, { delay: 75 });
    await input.press("Enter");
    await photo("back");
    d.restored = await input.inputValue();
  });
  await step("manual", async () => {
    await click(".station-doc");
    await l(".station-reference .ref-article").waitFor();
    await photo("manual");
    await p.keyboard.press("Escape");
    await l(".station-reference").waitFor({ state: "hidden" });
    await click(".station-tabs a:first-child");
    await photo("return");
    await click(".station-language");
    await p.waitForFunction(() => document.documentElement.lang === "en", null, { timeout: 30000 });
    await live(p, "driving");
    await photo("english");
  });
  await p.close();
  store();
  if (d.errors.length) process.exitCode = 1;
}
run(async (b, url) => {
  for (let cfg of [
    ["phone", 390, 844, true],
    ["wide", 844, 390, true],
    ["desk", 1440, 900, false],
  ])
    if (!process.env.ONLY || process.env.ONLY === cfg[0]) await test(b, url, ...cfg);
});
