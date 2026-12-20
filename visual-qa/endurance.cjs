// Long-run browser sampling for two live WebGL viewports. No simulation
// globals, throttling, screenshots or replacement clocks in the timing loop.
// FPS here counts WebGL frame submissions and is not display scanout FPS.
const { run, live, snap, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const ids = [
  "flight",
  "driving",
  "marine",
  "seismic",
  "optics",
  "docking",
  "rail",
  "cinema",
  "camera",
  "balance",
  "machining",
  "vibration",
  "photonics",
];
const screens = (process.env.ONLY || "1440x900,390x844,844x390")
  .split(",")
  .map((k) => k.split("x").map(Number));
const playlist = (process.env.WORLDS || "marine,flight,driving").split(",");
const seconds = Number(process.env.SECONDS || 15),
  warm = Number(process.env.WARM || 3);
const count = Math.max(1, Number(process.env.LAPS || 1));
const choices = playlist[0] === "all" ? ids : playlist;
const sampleMs = 1000 * seconds;
const locale = process.env.LOCALE || "zh-Hant";
const quality = process.env.QUALITY || "auto";
const mark = Number(process.env.ACTIVE || 0);
const sweep = !!Number(process.env.SWEEP);
const profile = !!process.env.PROFILE;
const timeline = !!process.env.TIMELINE;
const trace = !!process.env.CPU;
const trim = (n) => Math.round(n * 100) / 100;

function rank(profile) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n])),
    time = [];
  for (const n of nodes.values()) {
    for (const child of n.children ?? []) nodes.get(child).parent = n;
    n.total = n.own = 0;
  }
  for (let i = 0; i < profile.samples.length; i++) {
    let node = nodes.get(profile.samples[i]);
    const dt = 0.001 * profile.timeDeltas[i];
    node.own += dt;
    while (node) {
      node.total += dt;
      node = node.parent;
    }
  }
  const short = (n) => n.callFrame.functionName || "(anon)";
  for (const n of nodes.values()) {
    if (n.own <= 1 && n.total <= 30) continue;
    const { url, lineNumber, columnNumber } = n.callFrame;
    let f = n.parent,
      chain = "";
    while (f && f.parent) {
      chain = short(f) + (chain ? "/" : "") + chain;
      f = f.parent;
    }
    time.push({
      own: trim(n.own),
      total: trim(n.total),
      fn: short(n),
      at: url.split("/").pop() + ":" + (lineNumber + 1) + ":" + columnNumber,
      chain: chain.slice(-75),
    });
  }
  return time.sort((a, b) => b.own - a.own);
}
function instrument(extra) {
  // Count actual drawing calls in both contexts. Use cheap linear counters
  // and only inspect the DOM on entry and about four times a second.
  const counts = { draws: new WeakMap(), lost: [], long: [], times: new WeakMap() };
  Object.defineProperty(window, "__qaStats", { value: counts });
  document.addEventListener(
    "webglcontextlost",
    (e) => {
      if (e.target?.isConnected)
        counts.lost.push([performance.now(), e.target.parentElement.className]);
    },
    true,
  );
  if (typeof WebGL2RenderingContext === "function") {
    const prototype = WebGL2RenderingContext.prototype;
    for (const name of [
      "drawArrays",
      "drawElements",
      "drawArraysInstanced",
      "drawElementsInstanced",
    ]) {
      const render = prototype[name];
      prototype[name] = function (...args) {
        const c = this.canvas;
        counts.draws.set(c, 1 + (counts.draws.get(c) || 0));
        return render.apply(this, args);
      };
    }
  }
  if (
    typeof PerformanceObserver !== "undefined" &&
    PerformanceObserver.supportedEntryTypes.includes("longtask")
  ) {
    new PerformanceObserver((list) => {
      for (const q of list.getEntries()) counts.long.push([q.startTime, q.duration]);
    }).observe({ type: "longtask", buffered: true });
  }
  if (extra) {
    const frame = window.requestAnimationFrame.bind(window);
    // Only enabled by PROFILE. Ordinary timing runs use native rAF.
    counts.callbacks = {};
    window.requestAnimationFrame = (fn) =>
      frame((t) => {
        const start = performance.now();
        try {
          return fn(t);
        } finally {
          const tag = fn.name || fn.toString().slice(0, 47);
          const duration = performance.now() - start;
          const bucket = (counts.callbacks[tag] ??= { n: 0, s: 0, max: 0, ms: [] });
          bucket.n++;
          bucket.s += duration;
          bucket.max = Math.max(bucket.max, duration);
          if (bucket.ms.length < 10000) bucket.ms.push(duration);
        }
      });
  }
  window.addEventListener("error", (e) => {
    if (e.message) counts.error = e.message;
  });
}
function stats({ ms, perf }) {
  const world = document.querySelector(".world-webgl"),
    rig = document.querySelector(".studio .webgl");
  const a = world.querySelector("canvas"),
    b = rig.querySelector("canvas");
  const screen = Array.from(
    document.querySelectorAll(
      ".studio .world-window,.studio .viewer,.studio .scene-feedback,.station-topbar",
    ),
  );
  const ui = document.querySelector(".studio .world-data"),
    timer = document.querySelector(".studio .simtime");
  const stop = Array.from(document.querySelectorAll(".studio :is(.m-stop,.estop)")).find(
    (e) => e.offsetWidth > 0,
  );
  const meta = window.__qaStats;
  const round = (n) => Math.round(100 * n) / 100;
  const quant = (sorted, q) =>
    round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0);
  const cut = (n, start, end) => round((1000 * n) / (end - start));
  const geometry = () =>
    screen
      .map((e) => {
        const r = e.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map((n) => Math.round(2 * n) / 2).join(",");
      })
      .join("/");
  const getTimer = () =>
    timer?.dataset.time
      ? Number(timer.dataset.time)
      : timer?.textContent?.split(":").reduce((n, x) => n * 60 + Number(x), 0);
  const activity = () =>
    Number(document.querySelector(".command-reading[data-axis=y]")?.dataset.value) || 0;
  let prev,
    previous,
    anchor,
    wall,
    calls = [0, 0],
    startCalls;
  const times = [],
    windows = [],
    marks = new Set(),
    layouts = new Set(),
    ticker = new Set(),
    levels = [];
  const timestamps = [],
    batches = [],
    counters = () => [meta.draws.get(a) || 0, meta.draws.get(b) || 0];
  let latest = -Infinity,
    t0,
    t1,
    engaged = false;
  if (perf) meta.callbacks = {};
  function observe(t) {
    if (
      !levels.length ||
      levels.at(-1).tier !== world.dataset.tier ||
      levels.at(-1).res[0] !== a.width ||
      levels.at(-1).res[2] !== b.width
    ) {
      levels.push({
        at: round(t - anchor),
        tier: world.dataset.tier,
        res: [a.width, a.height, b.width, b.height],
      });
    }
    if (t - latest < 235 && t - anchor < ms) return;
    layouts.add(geometry());
    marks.add(ui.innerText);
    ticker.add(activity());
    if (!stop || stop.classList.contains("engaged")) engaged = true;
    latest = t;
    t1 = getTimer();
  }
  function block(t) {
    const d = t - wall;
    windows.push({
      end: round(t - anchor),
      elapsed: round(d),
      fps: cut(batches.length, wall, t),
      world: cut(calls[0], wall, t),
      rig: cut(calls[1], wall, t),
      p95: quant(
        batches.sort((x, y) => x - y),
        0.95,
      ),
      max: round(Math.max(...batches)),
      tier: world.dataset.tier,
    });
    wall = t;
    batches.length = 0;
    calls = [0, 0];
  }
  return new Promise((resolve) => {
    const frame = (t) => {
      const current = counters();
      if (anchor == null) {
        anchor = t;
        wall = t;
        startCalls = current;
        t0 = getTimer();
      } else {
        const dt = t - prev;
        times.push(round(dt));
        batches.push(dt);
        for (let j = 0; j < 2; j++) {
          if (current[j] > previous[j]) {
            calls[j]++;
            timestamps[j] = (timestamps[j] || 0) + 1;
          }
        }
      }
      observe(t);
      if (t - wall > 2400 && t - anchor + 720 < ms) block(t);
      prev = t;
      previous = current;
      if (t - anchor < ms) return requestAnimationFrame(frame);
      block(t);
      const sorted = times.slice().sort((a, b) => a - b);
      const timings = {};
      if (perf)
        for (const [k, v] of Object.entries(meta.callbacks)) {
          const sorted = v.ms.sort((x, y) => x - y);
          timings[k] = [v.n, round(v.s / v.n), quant(sorted, 0.95), round(v.max)];
        }
      resolve({
        elapsed: round(t - anchor),
        simSeconds: round(t1 - t0),
        precision: timer.dataset.time ? 1 / 10 : 1,
        frames: times.length,
        fps: cut(times.length, anchor, t),
        world: cut(timestamps[0] || 0, anchor, t),
        rig: cut(timestamps[1] || 0, anchor, t),
        calls: current.map((v, i) => round((v - startCalls[i]) / Math.max(1, timestamps[i]))),
        p50: quant(sorted, 0.5),
        p95: quant(sorted, 0.95),
        p99: quant(sorted, 0.99),
        max: round(sorted.at(-1)),
        over50: times.filter((n) => n > 50.1).length,
        over100: times.filter((n) => n > 100.1).length,
        first: times.slice(0, 6),
        levels,
        windows,
        readings: marks.size,
        commands: ticker.size,
        layouts: [...layouts],
        heap: performance.memory?.usedJSHeapSize,
        lost: meta.lost,
        engaged,
        timings,
        tasks: meta.long
          .filter((x) => x[0] >= anchor && x[0] < t)
          .map(([a, b]) => [round(a - anchor), round(b)]),
        intervals: times,
      });
    };
    requestAnimationFrame(frame);
  });
}

async function measure(p, ms, phase) {
  const area = p.locator(".world-window");
  const result = p.evaluate(stats, { ms, perf: profile });
  let drags = 0,
    moves = 0,
    missed = 0;
  if (sweep && phase === "live") {
    // Use actual pointer capture in the canvas. Rebase each stroke before
    // reaching the right or bottom edge, and alternate its handedness.
    const r = await area.boundingBox();
    const center = [r.x + r.width * 0.5, r.y + r.height * 0.5];
    const start = Date.now(),
      period = 14200;
    while (Date.now() - start < ms - 560) {
      const end = Math.min(Date.now() + period, start + ms - 250);
      const sign = drags % 2 ? -1 : 1;
      await p.mouse.move(...center);
      await p.mouse.down();
      drags++;
      if (!(await area.getAttribute("data-dragging"))) missed++;
      try {
        while (Date.now() < end) {
          const t = 0.001 * (Date.now() - start);
          const u = 0.243 * Math.sin(1.052 * t) * sign;
          const v = 0.262 * Math.sin(0.739 * t + 0.5);
          await p.mouse.move(center[0] + u * r.width, center[1] + v * r.height);
          moves++;
          await p.waitForTimeout(mark || 44);
        }
        if (!(await area.getAttribute("data-dragging"))) missed++;
      } finally {
        await p.mouse.up();
      }
      if (Date.now() - start < ms - 760) {
        await area.press("Home");
        await p.waitForTimeout(211);
      }
    }
  } else if (mark) {
    // Real keyboard events exercise the same two inputs as gestures. Touch
    // path and high-rate pointer pressure have separate dedicated journeys.
    const begin = Date.now();
    let i = 0;
    while (Date.now() - begin < ms - 700) {
      await p.waitForTimeout(Math.min(mark, ms * 0.22));
      await area.press(["ArrowDown", "ArrowUp", "ArrowRight", "ArrowUp", "ArrowLeft"][i++ % 5]);
    }
  }
  return { ...(await result), phase, ...(sweep ? { drags, moves, missed } : {}) };
}
run(async (browser, url) => {
  const log = {
    version: browser.version(),
    defaultGPU: !!process.env.QA_NATIVE,
    profile,
    settings: { playlist: choices, warm, seconds, count, quality, mark, sweep },
    screens: [],
    errors: [],
    warnings: [],
  };
  const persist = () => save("endurance", log);
  for (const [width, height] of screens) {
    const touch = process.env.DESKTOP
      ? false
      : !!process.env.TOUCH || width < 1025 || height > width;
    const scale = Number(process.env.DPR || (touch ? 2 : 1));
    const p = await browser.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
      deviceScaleFactor: scale,
    });
    p.setDefaultTimeout(19000);
    const code = width + "x" + height + "@" + scale;
    const record = { code, touch, id: choices[0], gpu: "", runs: [] };
    let key = code;
    const issue = (message) => log.errors.push([key, message]);
    const button = async (k) => (touch ? p.locator(k).first().tap() : p.locator(k).first().click());
    await p.addInitScript(instrument, profile);
    p.on("pageerror", (e) => issue(e.message));
    p.on("crash", () => issue("page crashed"));
    p.on("console", (m) => {
      if (m.type() === "error") issue(m.text().slice(0, 230));
    });
    p.on("response", (r) => {
      if (r.status() >= 400) issue([r.status(), new URL(r.url()).pathname]);
    });
    const cdp = await p.context().newCDPSession(p);
    await cdp.send("Performance.enable");
    log.screens.push(record);
    try {
      await p.goto(url + "?lang=" + locale + "&scene=" + choices[0], { timeout: 75000 });
      await live(p, choices[0]);
      const compact = (await p.locator(".studio").getAttribute("data-compact")) === "true";
      Object.assign(
        record,
        await p.evaluate(() => {
          const gl = document.querySelector(".world-webgl canvas").getContext("webgl2");
          const ext = gl.getExtension("WEBGL_debug_renderer_info");
          const nav = performance.getEntriesByType("navigation")[0];
          return {
            gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
            loaded: Math.round(performance.now()),
            dcl: Math.round(nav.domContentLoadedEventEnd),
            cores: navigator.hardwareConcurrency,
          };
        }),
      );
      if (quality !== "auto") {
        await button(".station-preferences");
        await button(".lookbook [data-quality=" + quality + "]");
        await p.keyboard.press("Escape");
      }
      if (process.env.STAGE) {
        await button(".station-preferences");
        await button(".lookbook [data-look=" + process.env.STAGE + "]");
        await p.keyboard.press("Escape");
      }
      await p.evaluate(() => document.fonts.ready);
      // Prefer the visible station stop, not a hidden desktop clone.
      const menu = compact
        ? ".studio>.mobile-dock button:nth-child(2)"
        : ".mast-nav button:first-child";
      const trip = Array.from({ length: count }, () => choices).flat();
      for (let i = 0; i < trip.length; i++) {
        const id = trip[i],
          lap = Math.floor(i / choices.length) + 1;
        key = code + "-" + id + "-r" + lap;
        let openMs = record.loaded;
        if (i && id !== trip[i - 1]) {
          await button(menu);
          const target = p.locator('dialog[open] [data-row="' + id + '"] .catalog-item');
          await target.waitFor();
          const time = Date.now();
          if (touch) await target.tap();
          else await target.click();
          await live(p, id);
          openMs = Date.now() - time;
        }
        await p.locator(".world-window").press("ArrowUp");
        await p.waitForTimeout(50);
        await p.locator(".world-window").press("ArrowRight");
        const transition = warm > 0 ? await measure(p, warm * 1000, "warm") : null;
        if (transition) delete transition.intervals;
        const totals = {},
          invalidation = [];
        if (timeline) {
          cdp.on("Tracing.dataCollected", ({ value }) => {
            for (const t of value) {
              if (t.ph === "X" && t.dur && t.name) {
                const bucket = (totals[t.name] ??= { n: 0, time: 0, longest: 0, extra: null });
                const d = t.dur / 1000;
                bucket.n++;
                bucket.time += d;
                if (bucket.longest < d) {
                  bucket.longest = d;
                  if (["UpdateLayoutTree", "Layout", "Paint", "RasterTask"].includes(t.name))
                    bucket.extra = JSON.stringify(t.args).slice(0, 375);
                }
              }
              if (t.name === "StyleRecalcInvalidationTracking" && invalidation.length < 50)
                invalidation.push(t.args.data);
            }
          });
          await cdp.send("Tracing.start", {
            categories:
              "devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline.stack",
            transferMode: "ReportEvents",
          });
        }
        if (trace) {
          await cdp.send("Profiler.enable");
          await cdp.send("Profiler.setSamplingInterval", { interval: 700 });
          await cdp.send("Profiler.start");
        }
        const run = { id, lap, openMs, transition, ...(await measure(p, sampleMs, "live")) };
        if (timeline) {
          const wait = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
          await cdp.send("Tracing.end");
          await wait;
          save(key + "-timeline", {
            durations: Object.entries(totals)
              .map(([name, { n, time, longest, extra }]) => [
                name,
                n,
                trim(time),
                trim(longest),
                extra,
              ])
              .sort((a, b) => b[2] - a[2]),
            invalidation,
          });
        }
        if (trace) {
          const { profile } = await cdp.send("Profiler.stop");
          await cdp.send("Profiler.disable");
          save(key + "-profile", rank(profile));
        }
        const stat = await cdp.send("Performance.getMetrics");
        run.metrics = Object.fromEntries(
          stat.metrics
            .filter((t) =>
              [
                "Nodes",
                "Documents",
                "JSEventListeners",
                "JSHeapUsedSize",
                "JSHeapTotalSize",
                "TaskDuration",
                "LayoutDuration",
                "RecalcStyleDuration",
                "ScriptDuration",
              ].includes(t.name),
            )
            .map((v) => [v.name, v.value]),
        );
        run.resources = await p.evaluate(() => {
          const list = performance.getEntriesByType("resource");
          return {
            n: list.length,
            transferred: list.reduce((sum, r) => sum + r.transferSize, 0),
            eager: document.querySelectorAll("img:not([loading=lazy])").length,
          };
        });
        record.runs.push(run);
        const average = trim(Math.min(run.world, run.rig));
        if (
          run.layouts.length !== 1 ||
          run.lost.length ||
          run.engaged ||
          run.frames < 3 ||
          average < 1
        )
          issue("stage interruption or layout shift");
        if (
          Math.abs(run.elapsed - run.simSeconds * 1000) >
          Math.max(360, run.precision * 1180) + 0.03 * run.elapsed
        )
          issue("clock drift");
        if ((mark || sweep) && seconds > 5 && run.commands < 2) issue("no control changes");
        if (
          sweep &&
          (run.missed || run.moves < seconds * 2 || run.drags < Math.floor(seconds / 16))
        )
          issue(["interrupted gesture", run.missed, run.moves, run.drags]);
        const target = touch ? 30 : 60;
        if (average < target || run.p95 > 1000 / target + 2 || run.over100)
          log.warnings.push([key, average, run.p95, run.max, run.levels.length]);
        console.log(
          key,
          "ms",
          openMs,
          "fps",
          average,
          "p95",
          run.p95,
          "max",
          run.max,
          "50ms+",
          run.over50,
          "sim",
          run.simSeconds,
          "levels",
          run.levels.map((a) => a.tier).join(":"),
          "draws",
          run.calls.join(":"),
          "heap",
          Math.round(run.metrics.JSHeapUsedSize / 1048576),
        );
        persist();
        if (!process.env.DRY) await snap(p, key);
        await p.locator(".world-window").press("Home");
      }
    } catch (e) {
      issue(e.stack?.slice(0, 840));
      await snap(p, key + "-fail").catch(() => {});
    } finally {
      persist();
      await p.close();
    }
  }
  console.log("errors", JSON.stringify(log.errors.slice(0, 3)), "warnings", log.warnings.length);
  assert.deepEqual(log.errors, []);
});
