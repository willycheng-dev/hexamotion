// Observe the interval from the PointerEvent to the matching SVG coordinates.
// This is DOM response time and rAF pacing, not touch-to-photon hardware latency.
const { run, live, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
function stats(arr) {
  const a = arr.slice().sort((a, b) => a - b),
    n = a.length;
  return {
    n,
    median: a[Math.floor(n * 0.5)],
    p95: a[Math.floor(n * 0.95)],
    max: a.at(-1),
    over50: a.filter((v) => v > 50).length,
  };
}
run(async (b, url) => {
  const data = {},
    errors = [];
  for (const [w, h, coarse] of [
    [390, 844, true],
    [844, 390, true],
    [1440, 900, false],
  ]) {
    const p = await b.newPage({
      viewport: { width: w, height: h },
      isMobile: coarse,
      hasTouch: coarse,
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(20000);
    await p.goto((process.env.QA_LIVE || url) + "?scene=marine&lang=zh-Hant", { timeout: 75000 });
    await live(p);
    await p.waitForTimeout(1300);
    await p.evaluate(() => {
      const surface = document.querySelector(".world-window");
      const current = surface.querySelector(".touch-probe");
      const all = [".world-window", ".world-data", ".viewer", ".scene-feedback"];
      let old = 0,
        phase = "drag",
        match = null;
      window.trace = {
        drag: [],
        preview: [],
        latencies: [],
        positions: new Set(),
        clips: new Set(),
        events: 0,
      };
      window.trace.started = performance.now();
      window.trace.slow = [];
      if (PerformanceObserver.supportedEntryTypes.includes("long-animation-frame")) {
        const observer = new PerformanceObserver((list) => {
          for (const f of list.getEntries()) {
            window.trace.slow.push({
              phase,
              at: +(f.startTime - window.trace.started).toFixed(1),
              duration: +f.duration.toFixed(1),
              scripts: f.scripts.map((s) => [
                s.invoker,
                s.sourceFunctionName,
                +s.duration.toFixed(1),
              ]),
            });
          }
        });
        observer.observe({ type: "long-animation-frame" });
      }
      surface.addEventListener(
        "pointerdown",
        (e) => {
          window.trace.touchStart = performance.now() - window.trace.started;
          requestAnimationFrame(() => {
            window.trace.firstFrame =
              performance.now() - window.trace.started - window.trace.touchStart;
          });
        },
        true,
      );
      window.phase = (x) => {
        phase = x;
        old = 0;
      };
      surface.addEventListener(
        "pointermove",
        (e) => {
          if (e.buttons === 0) return;
          const r = surface.getBoundingClientRect();
          match = { x: e.clientX - r.x, y: e.clientY - r.y, at: performance.now() };
          window.trace.events++;
        },
        true,
      );
      new MutationObserver(() => {
        if (!match || phase !== "drag") return;
        const tx = current.transform.baseVal.getItem(0).matrix;
        if (Math.hypot(tx.e - match.x, tx.f - match.y) < 0.2) {
          window.trace.latencies.push(+(performance.now() - match.at).toFixed(2));
          match = null;
        }
      }).observe(current, { attributes: true, attributeFilter: ["transform"] });
      function frame(t) {
        if (phase) {
          if (old) window.trace[phase].push(+(t - old).toFixed(2));
          old = t;
          const list =
            phase === "drag"
              ? all
              : [
                  ".studio-dialog .reel",
                  ".studio-dialog .reel-scrub",
                  ".studio-dialog .reel-channel",
                  ".studio-dialog .scene-index",
                ];
          const boxes = list.map((s) => {
            const n = document.querySelector(s);
            if (!n) return [];
            const { x, y, width, height } = n.getBoundingClientRect();
            return [x, y, width, height];
          });
          window.trace[phase === "drag" ? "positions" : "clips"].add(boxes.flat().join(","));
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    const c = await p.context().newCDPSession(p);
    const send = (type, points = []) =>
      c.send("Input.dispatchTouchEvent", { type: "touch" + type, touchPoints: points });
    const r = await p.locator(".world-window").boundingBox();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 2,
        x = r.x + r.width * (0.5 - 0.24 * Math.cos(a)),
        y = r.y + r.height * (0.57 - 0.18 * Math.sin(a * 2));
      if (coarse) await send(i ? "Move" : "Start", [{ x, y, id: 1 }]);
      else {
        await p.mouse.move(x, y);
        if (!i) await p.mouse.down();
      }
    }
    if (coarse) await send("End");
    else await p.mouse.up();
    await p.waitForTimeout(330);
    await p.evaluate(() => window.phase(""));
    if (coarse) await p.locator(".mobile-dock button").nth(1).tap();
    else await p.locator(".mast-nav button").first().click();
    await p.waitForFunction(() => document.querySelector("dialog .reel video")?.currentTime > 0.15);
    await p.evaluate(() => window.phase("preview"));
    await p.waitForFunction(() => document.querySelector("dialog .reel video").ended, undefined, {
      timeout: 16000,
    });
    const d = await p.evaluate(() => {
      window.phase("");
      const m = document.querySelector("dialog .reel video");
      const q = m.getVideoPlaybackQuality();
      return {
        ...window.trace,
        positions: [...window.trace.positions],
        clips: [...window.trace.clips],
        duration: m.duration,
        dropped: q.droppedVideoFrames,
        total: q.totalVideoFrames,
      };
    });
    d.response = stats(d.latencies);
    d.frames = stats(d.drag);
    d.playback = stats(d.preview);
    console.log(
      w,
      d.response,
      d.frames,
      d.playback,
      "dropped",
      d.dropped,
      d.total,
      "bounds",
      d.positions.length,
      d.clips.length,
    );
    data[w] = d;
    save("micro-motion", { data, errors });
    await p.close();
  }
  assert.deepEqual(errors, []);
  for (let [width, d] of Object.entries(data)) {
    assert(
      d.response.n >= Math.min(16, d.events * 0.45) && d.events >= 8,
      "Gesture did not produce samples at " + width,
    );
    assert(
      d.positions.length === 1 && d.clips.length === 1,
      "Unexpected movement of a panel at " + width,
    );
    assert(
      d.total >= 140 && d.duration === 4.8 && d.playback.n > 3,
      "Clip did not finish at " + width,
    );
  }
});
