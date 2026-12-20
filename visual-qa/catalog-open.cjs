// Local pacing investigation. Browser timings only, do not extrapolate to physical phones.
const { run, live, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const round = (x) => +x.toFixed(2);
const options = process.env;
const sizes = (options.ONLY || "390x844@1,390x844@2,844x390@2,1440x900@1").split(",");
const modes = (options.COMPARE || "native").split(",");
const rows = [],
  errors = [];
const pace = (times) => {
  const v = times.slice().sort((a, b) => a - b);
  const p = (q) => v[Math.max(0, Math.ceil(v.length * q) - 1)];
  return {
    n: v.length,
    p50: p(0.5),
    p95: p(0.95),
    max: p(1),
    excess50: v.filter((x) => x >= 50).length,
  };
};
function measure() {
  let trace,
    raf = 0;
  const active = new WeakMap();
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...args) {
    const player = animate.apply(this, args);
    if (player.id === "hx-sheet-in" && this.localName === "dialog") {
      active.set(this, player);
      say("animation");
    }
    return player;
  };
  const fixed = (x) => +x.toFixed(2);
  const say = (label) => {
    if (trace && trace[label] === undefined) trace[label] = fixed(performance.now() - trace.at);
  };
  addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isTrusted || !trace || trace.stamp !== undefined) return;
      trace.stamp = e.timeStamp;
      say("down");
    },
    true,
  );
  addEventListener(
    "click",
    (e) => {
      if (!e.isTrusted || !trace || trace.click !== undefined) return;
      trace.click = fixed(performance.now() - trace.at);
      trace.origin = e.timeStamp;
      trace.device = e.pointerType;
      trace.waitInput = fixed(performance.now() - e.timeStamp);
      trace.trigger = e.target.closest("button")?.className;
      queueMicrotask(() => say("returned"));
    },
    true,
  );
  const observer = new MutationObserver(() => {
    const d = document.querySelector("dialog.studio-dialog[open]");
    if (!trace || !!d !== trace.open || trace.shown !== undefined) return;
    say("shown");
    if (!trace.open) return;
    const v = d.querySelector(".reel video");
    if (!v) return;
    v.addEventListener("playing", () => say("playing"), { once: true });
    v.requestVideoFrameCallback?.(() => say("videoFrame"));
    const i = d.querySelector("img.current-shot");
    if (i?.naturalWidth) say("poster");
    else i?.addEventListener("load", () => say("poster"), { once: true });
  });
  observer.observe(document.body, {
    subtree: true,
    attributes: true,
    childList: true,
    attributeFilter: ["open"],
  });
  const obs = (type, options, act) => {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) return;
    new PerformanceObserver((list) => {
      for (const f of list.getEntries()) if (trace && f.startTime + f.duration >= trace.at) act(f);
    }).observe({ type, ...options });
  };
  obs("long-animation-frame", {}, (f) =>
    trace.slow.push({
      start: fixed(f.startTime - trace.at),
      duration: fixed(f.duration),
      block: fixed(f.blockingDuration),
      beforeRender: f.renderStart ? fixed(f.renderStart - f.startTime) : 0,
      layoutAndPaint: f.styleAndLayoutStart
        ? fixed(f.startTime + f.duration - f.styleAndLayoutStart)
        : 0,
      scripts: f.scripts
        .slice(0, 3)
        .map((s) => [
          s.invoker,
          s.sourceFunctionName,
          fixed(s.duration),
          fixed(s.forcedStyleAndLayoutDuration || 0),
        ]),
    }),
  );
  obs("event", { durationThreshold: 16 }, (e) => {
    if (e.interactionId && /^(click|pointerdown|pointerup)$/.test(e.name))
      trace.events.push({
        kind: e.name,
        start: fixed(e.startTime - trace.at),
        duration: fixed(e.duration),
        task: fixed(e.processingEnd - e.processingStart),
        queue: fixed(e.processingStart - e.startTime),
      });
  });
  window.startPaneProbe = (open) => {
    const t = (trace = {
      open,
      at: performance.now(),
      slow: [],
      events: [],
      frames: [],
      drawn: [],
    });
    const frame = () => {
      if (trace !== t) return;
      const now = performance.now() - trace.at;
      if (trace.click !== undefined) {
        trace.frames.push(fixed(now));
        if (trace.shown !== undefined && !trace.frameAfterDOM) {
          trace.frameAfterDOM = fixed(now);
          requestAnimationFrame(() => say("second"));
        }
        // While the CSS spring is settling inspect only inline state. Do not force layout.
        const e = document.querySelector("dialog.studio-dialog[open]");
        if (e && trace.open) {
          const player = active.get(e);
          const transform =
            player && ["pending", "running"].includes(player.playState)
              ? "time " + (player.currentTime || 0)
              : e.style.transform;
          if (!transform) say("settled");
          if (now - trace.click < 410) trace.drawn.push([fixed(now), transform]);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  };
  window.endPaneProbe = () => {
    cancelAnimationFrame(raf);
    const t = trace;
    trace = undefined;
    t.requests = performance
      .getEntriesByType("resource")
      .filter((e) => e.startTime >= t.at)
      .map((e) => [
        new URL(e.name).pathname.split("/").at(-1),
        fixed(e.startTime - t.at),
        fixed(e.duration),
        e.transferSize,
      ]);
    delete t.at;
    delete t.stamp;
    delete t.origin;
    return t;
  };
}
run(async (b, url) => {
  const version = b.version();
  const repeat = Number(options.REPEAT || 3);
  for (const size of sizes)
    for (const mode of modes) {
      const [w, h, d = 1] = size.split(/[x@]/).map(Number),
        touch = w < 1100 && (w < 760 || h <= 620);
      const ctx = await b.newContext({
        viewport: { width: w, height: h },
        isMobile: touch,
        hasTouch: touch,
        deviceScaleFactor: d,
        reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
      });
      const p = await ctx.newPage();
      p.setDefaultTimeout(14000);
      p.on("pageerror", (e) => errors.push([size, mode, e.message.slice(0, 200)]));
      try {
        await p.goto(url + "?scene=marine&lang=zh-Hant", { timeout: 65000 });
        await live(p);
        const start = p.locator(".mobile-dock button").nth(1);
        const openBtn = (await start.isVisible()) ? start : p.locator(".mast-nav button").first();
        const closeBtn = p.locator("dialog.studio-dialog[open] .sheet-heading .icon-btn").last();
        await p.waitForTimeout(1300);
        await p.evaluate(measure);
        const surface = await p.locator(".world-window").boundingBox(),
          x = surface.x + 0.5 * surface.width,
          y = surface.y + 0.6 * surface.height;
        const cd = await ctx.newCDPSession(p);
        await cd.send("Performance.enable");
        const metrics = async () =>
          Object.fromEntries(
            (await cd.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]),
          );
        const touchSend = (type, points) =>
          cd.send("Input.dispatchTouchEvent", { type: "touch" + type, touchPoints: points });
        if (touch) await touchSend("Start", [{ x, y }]);
        else {
          await p.mouse.move(x, y);
          await p.mouse.down();
        }
        for (let i = 0; i < 36; i++) {
          const xx = x + Math.sin((i / 18) * Math.PI) * 0.2 * surface.width,
            yy = y + Math.cos((i / 18) * Math.PI) * 0.08 * surface.height;
          if (touch) await touchSend("Move", [{ x: xx, y: yy }]);
          else await p.mouse.move(xx, yy);
          await p.waitForTimeout(9);
        }
        if (touch) await touchSend("End", []);
        else await p.mouse.up();
        await p.waitForTimeout(330);
        for (let index = 0; index < repeat; index++)
          for (const open of [true, false]) {
            const button = open ? openBtn : closeBtn;
            await button.waitFor({ state: "visible" });
            const rb = await button.boundingBox();
            const [x, y] = [rb.x + rb.width / 2, rb.y + rb.height / 2];
            if (!touch) await p.mouse.move(x, y);
            const a = await metrics();
            await p.evaluate((open) => window.startPaneProbe(open), open);
            if (touch) await p.touchscreen.tap(x, y);
            else await p.mouse.click(x, y);
            await p.waitForTimeout(open ? 1210 : 820);
            const raw = await p.evaluate(() => window.endPaneProbe());
            const z = await metrics(),
              cost = Object.fromEntries(
                [
                  "LayoutDuration",
                  "RecalcStyleDuration",
                  "ScriptDuration",
                  "TaskDuration",
                  "LayoutCount",
                  "RecalcStyleCount",
                  "Nodes",
                ].map((k) => [k, round((z[k] - a[k]) * (k.endsWith("Duration") ? 1000 : 1))]),
              );
            const durations = raw.frames.map((x, i) => round(x - (raw.frames[i - 1] ?? raw.click)));
            const times = Object.fromEntries(
              [
                "down",
                "returned",
                "shown",
                "frameAfterDOM",
                "second",
                "animation",
                "settled",
                "poster",
                "playing",
                "videoFrame",
              ].map((k) => [k, raw[k] === undefined ? null : round(raw[k] - raw.click)]),
            );
            const summary = {
              size,
              mode,
              touch,
              index,
              open,
              cost,
              times,
              rate: pace(durations),
              events: raw.events,
              slow: raw.slow.length,
              requestCount: raw.requests.length,
            };
            rows.push({ summary, raw });
            console.log(
              size,
              mode,
              index,
              open ? "open" : "close",
              times.shown,
              times.second,
              times.settled,
              times.poster,
              times.videoFrame,
              summary.rate.max,
              summary.slow,
              summary.events.find((e) => e.kind === "click")?.duration,
            );
            assert(
              raw.frames.length > 3 &&
                Number.isFinite(raw.click) &&
                Number.isFinite(raw.shown) &&
                Number.isFinite(raw.second),
            );
            if (open) {
              assert(Number.isFinite(raw.poster));
              if (mode === "reduce") {
                assert.equal(raw.videoFrame, undefined);
                assert.equal(raw.animation, undefined);
              } else {
                assert(Number.isFinite(raw.videoFrame));
                assert(Number.isFinite(raw.animation));
                assert(times.settled > 150 && times.settled < 840, "Sheet failed to settle");
              }
            }
            assert.equal(await p.locator("dialog.studio-dialog[open]").count(), open ? 1 : 0);
          }
      } catch (err) {
        errors.push([size, mode, err.message.slice(0, 260)]);
        console.log("FAIL", size, mode, err.message.slice(0, 160));
      } finally {
        save("first-open", { version, rows, errors });
        await ctx.close();
      }
    }
  assert.deepEqual(errors, []);
}).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
