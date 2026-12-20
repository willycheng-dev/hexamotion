// Measure real wait, animation stalls, network resources and instrumented
// WebGL setup. Open a fresh Chrome page, then switch worlds via the gallery.
const { run, live, save } = require("./kit.cjs");
const assert = require("node:assert/strict");

function trace(trackGL) {
  const events = [],
    gaps = [],
    long = [],
    compilers = [],
    programs = [],
    warnings = [],
    frames = [];
  const counts = {};
  const now = () => performance.now();
  const round = (t) => Math.round(t * 10) / 10;
  const clock = () => round(now());
  const mark = (event, detail) => events.push([clock(), event, detail]);
  window.__light = { events, gaps, long, compilers, programs, warnings, counts, frames };
  let last = now();
  requestAnimationFrame(function check(t) {
    if (t - last >= 45) gaps.push([round(last), round(t - last)]);
    frames.push(round(t));
    last = t;
    requestAnimationFrame(check);
  });
  for (const kind of ["longtask", "first-input", "paint", "largest-contentful-paint"]) {
    if (!PerformanceObserver.supportedEntryTypes.includes(kind)) continue;
    new PerformanceObserver((entries) => {
      for (const e of entries.getEntries()) {
        if (kind === "longtask") long.push([round(e.startTime), round(e.duration)]);
        else
          events.push([
            round(e.startTime),
            e.name || kind,
            Math.max(e.size || 0, round(e.duration)),
          ]);
      }
    }).observe({ type: kind, buffered: true });
  }
  document.addEventListener("DOMContentLoaded", () => {
    const el = document.querySelector("#launch-preview");
    mark("dom");
    if (el)
      new MutationObserver(() => {
        mark(el.hidden ? "closed" : el.dataset.phase, el.dataset.state);
      }).observe(el, { attributes: true, attributeFilter: ["hidden", "data-phase", "data-state"] });
  });
  document.addEventListener(
    "click",
    (e) => {
      const row = e.target.closest?.("[data-row]");
      if (row) mark("switch", row.dataset.row);
    },
    true,
  );
  if (!trackGL || !window.WebGL2RenderingContext) return;
  // Dimension setters on an attached GL canvas can synchronously drain
  // a queued shader compilation. Observe only in the diagnostic run.
  const targets = new WeakMap();
  let sensors = 0;
  for (const axis of ["width", "height"]) {
    const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, axis);
    if (!d?.set || !d.configurable) continue;
    Object.defineProperty(HTMLCanvasElement.prototype, axis, {
      ...d,
      set(size) {
        if (!targets.has(this)) return d.set.call(this, size);
        const start = now(),
          old = this[axis];
        d.set.call(this, size);
        mark("allocation", [targets.get(this), axis, old, this[axis], round(now() - start)]);
      },
    });
  }
  const obtain = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, options) {
    const start = now();
    const context = obtain.call(this, kind, options);
    if (kind.startsWith("webgl") && !stamp.has(context)) {
      if (!targets.has(this)) targets.set(this, ++sensors);
      mark("getContext", [
        kind,
        round(now() - start),
        !!context?.getExtension("KHR_parallel_shader_compile"),
      ]);
    }
    return context;
  };
  const gl = WebGL2RenderingContext.prototype,
    gpu = new WeakMap(),
    labels = new WeakMap();
  let n = 0,
    stamp = new WeakSet();
  for (const name of [
    "shaderSource",
    "attachShader",
    "compileShader",
    "linkProgram",
    "getProgramParameter",
    "getShaderParameter",
    "getUniformLocation",
    "getProgramInfoLog",
    "getShaderInfoLog",
    "createShader",
    "useProgram",
    "texImage2D",
    "texSubImage2D",
    "texStorage2D",
    "texSubImage3D",
    "bindBuffer",
    "generateMipmap",
    "getExtension",
    "drawArrays",
    "drawElements",
    "drawArraysInstanced",
    "drawElementsInstanced",
    "checkFramebufferStatus",
    "framebufferTexture2D",
    "blitFramebuffer",
    "texParameteri",
    "getParameter",
    "bufferData",
    "readPixels",
    "fenceSync",
    "clientWaitSync",
    "flush",
  ]) {
    const fn = gl[name];
    gl[name] = function (...args) {
      if (!gpu.has(this)) {
        gpu.set(this, ++n);
        mark("context", n);
      }
      const ctx = gpu.get(this);
      if (name === "shaderSource") {
        const code = args[1],
          kind = code.match(/#define SHADER_NAME\s*(\w+)/)?.[1];
        labels.set(args[0], (kind || "GLSL") + "/" + code.length);
      } else if (name === "attachShader") {
        labels.set(args[0], (labels.get(args[0]) || "") + " " + labels.get(args[1]));
      }
      const start = now();
      const result = fn.apply(this, args);
      const dt = now() - start;
      const key = ctx + "-" + name;
      const bucket = (counts[key] ??= [0, 0, 0]);
      bucket[0]++;
      bucket[1] += dt;
      bucket[2] = Math.max(dt, bucket[2]);
      if (name === "linkProgram")
        compilers.push([round(start), ctx, labels.get(args[0]), round(dt)]);
      if (name === "getProgramInfoLog" && result)
        warnings.push([clock(), ctx, labels.get(args[0]), result.slice(0, 330)]);
      if (dt > 4) {
        let description = labels.get(args[0]);
        if (/^tex(Sub)?Image2D$/.test(name)) {
          const value = args.at(-1);
          if (value) {
            const dimensions = value.width
              ? [value.width, value.height]
              : name === "texSubImage2D"
                ? args.slice(4, 6)
                : args.slice(3, 5);
            const src = value.currentSrc?.split("/").pop()?.split("?")[0];
            description = [value.constructor.name, dimensions.join("×"), src?.slice(-55)]
              .filter(Boolean)
              .join(" ");
          }
        }
        programs.push([round(start), ctx, name, round(dt), description]);
      }
      if (name.startsWith("draw") && !stamp.has(this)) {
        stamp.add(this);
        mark("draw", ctx);
      }
      return result;
    };
  }
}
function report() {
  const l = window.__light;
  const round = (n) => Math.round(n);
  const resources = performance
    .getEntriesByType("resource")
    .map((r) => [
      round(r.startTime),
      r.name.split("/").pop().slice(0, 68),
      round(r.responseStart),
      round(r.responseEnd),
      round(r.transferSize / 1024),
      r.initiatorType,
    ]);
  const nav = performance.getEntriesByType("navigation")[0];
  const end = round(performance.now());
  l.events.sort((a, b) => a[0] - b[0]);
  const visible = l.events.find((e) => e[1] === "closed")?.[0] ?? 0;
  const entries = l.events.filter((e) => e[1] === "switch" || e[1] === "live");
  let begin = 0;
  const ranges = [];
  for (const e of entries) {
    if (e[1] === "switch") {
      begin = e[0];
      continue;
    }
    const durations = l.long.filter((t) => t[0] >= begin && t[0] < e[0]).map((t) => t[1]);
    const frames = l.frames.filter((t) => t > begin && t < e[0]).length;
    const gl = l.programs.filter((t) => t[0] >= begin && t[0] < e[0]);
    const sum = (ns) => Math.round(ns.reduce((a, b) => a + b, 0));
    ranges.push({
      id: e[2],
      ms: round(e[0] - begin),
      frames,
      busy: sum(durations),
      longest: Math.max(0, ...durations),
      gl: sum(gl.map((v) => v[3])),
      wait: sum(gl.filter((v) => v[2] === "getProgramParameter").map((v) => v[3])),
      programs: l.compilers.filter((t) => t[0] >= begin && t[0] < e[0]).length,
    });
  }
  const { frames, ...data } = l;
  return { end, visible, nav: round(nav.domContentLoadedEventEnd), ranges, ...data, resources };
}
// Optional CDP sampling is deliberately separate from release timings.
// Keep only the cost of the heaviest frames, never CDP URLs or a full trace.
function costs(profile) {
  const totals = new Map(),
    tree = new Map(),
    up = new Map();
  for (const node of profile.nodes) {
    tree.set(node.id, node.callFrame);
    for (const id of node.children || []) up.set(id, node.id);
  }
  const label = (id) => {
    const f = tree.get(id);
    if (!f) return "";
    const file = f.url.split("?")[0].split("/").at(-1).slice(-44);
    return (
      (f.functionName.slice(0, 56) || "λ") +
      (file ? "@" + file + ":" + (f.lineNumber + 1) + ":" + (f.columnNumber + 1) : "")
    );
  };
  for (const [i, id] of profile.samples.entries()) {
    const cost = profile.timeDeltas[i] / 1e3;
    if (!cost || !Number.isFinite(cost) || cost < 0) continue;
    const key = [label(id), label(up.get(id)), label(up.get(up.get(id)))]
      .filter(Boolean)
      .join(" ← ");
    if (key.startsWith("(idle)")) continue;
    totals.set(key, (totals.get(key) || 0) + cost);
  }
  return Array.from(totals, ([name, ms]) => ({ name, ms: Math.round(ms) }))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 28);
}
const entry = (process.env.WORLDS || "flight,driving,seismic").split(",");
const repeat = Number(process.env.LAPS || 1),
  hook = !process.env.NORMAL;
const sizes = (process.env.ONLY || "1440x900").split(",").map((x) => x.split("x").map(Number));
run(async (b, url) => {
  const mbps = Number(process.env.MBPS || 0),
    latency = Number(process.env.RTT || 40);
  const log = {
    browser: b.version(),
    hook,
    cases: [],
    errors: [],
    ...(mbps ? { mbps, latency } : {}),
  };
  const saveLog = () => save("first-light", log);
  for (const [width, height] of sizes) {
    const touch = width < 1025 || height > width;
    const p = await b.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
      deviceScaleFactor: touch ? 2 : 1,
    });
    await p.addInitScript(trace, hook);
    if (process.env.UNCACHED)
      await p.addInitScript(() =>
        Object.defineProperty(window, "DecompressionStream", { value: undefined }),
      );
    if (process.env.BADLIGHT)
      await p.route("**/stage/*-186.bin", (r) =>
        r.fulfill({ status: 200, body: Buffer.from("unavailable") }),
      );
    p.on("pageerror", (e) => log.errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") log.errors.push(m.text().slice(0, 450));
    });
    const tap = (k) => (touch ? p.locator(k).first().tap() : p.locator(k).first().click());
    const tag = width + "x" + height;
    if (mbps) {
      const wire = await p.context().newCDPSession(p);
      await wire.send("Network.enable");
      await wire.send("Network.emulateNetworkConditions", {
        offline: false,
        latency,
        downloadThroughput: mbps * 125000,
        uploadThroughput: mbps * 62500,
      });
    }
    const profiler = process.env.CPU ? await p.context().newCDPSession(p) : null;
    if (profiler) await profiler.send("Profiler.enable");
    for (let lap = 0; lap < repeat; lap++) {
      const hotspots = [];
      for (const [index, id] of entry.entries()) {
        if (profiler) await profiler.send("Profiler.start");
        if (!index) await p.goto(url + "?scene=" + id, { timeout: 85000 });
        else {
          const menu =
            (await p.locator(".studio").getAttribute("data-compact")) === "true"
              ? ".studio>.mobile-dock button:nth-child(2)"
              : ".mast-nav button:first-child";
          await tap(menu);
          await tap('dialog[open] [data-row="' + id + '"] .catalog-item');
        }
        if (id === "manual") {
          await p.locator(".studio .webgl canvas").waitFor({ timeout: 60000 });
          await p.locator("#launch-preview").waitFor({ state: "hidden" });
        } else await live(p, id);
        await p.evaluate(
          (id) => window.__light.events.push([Math.round(performance.now()), "live", id]),
          id,
        );
        if (profiler)
          hotspots.push({ id, costs: costs((await profiler.send("Profiler.stop")).profile) });
        await p.waitForTimeout(540);
        const r = await p.evaluate(report);
        log.cases[sizes.findIndex((s) => s[0] === width && s[1] === height) * repeat + lap] = {
          tag,
          lap: lap + 1,
          ...r,
          ...(profiler ? { hotspots } : {}),
        };
        console.log(tag, lap + 1, id, JSON.stringify(r.ranges.at(-1)));
        saveLog();
      }
    }
    if (profiler) await profiler.detach();
    await p.close();
  }
  saveLog();
  assert.deepEqual(log.errors, []);
});
