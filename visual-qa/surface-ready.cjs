// Verify the actual hand-off, including a slow platform shader in a fast
// scene. No shader output, physics state, input or DOM property is faked.
// A delayed KHR poll only keeps completed programs waiting a little longer.
const { run, save, out } = require("./kit.cjs");
const assert = require("node:assert/strict");
const path = require("node:path");

function record(wait) {
  const state = (window.surfaces = { draws: {}, ready: null, allocations: [], delayed: 0 });
  let deadline = 0;
  const clock = () => Math.round(performance.now());
  const kind = (canvas) =>
    canvas.closest(".world-webgl")
      ? "world"
      : canvas.closest(".webgl,.hx-holder")
        ? "rig"
        : undefined;
  const api = WebGL2RenderingContext.prototype,
    drawBuffer = new WeakMap();
  const bind = api.bindFramebuffer,
    query = api.getProgramParameter;
  api.bindFramebuffer = function (target, id) {
    if (target === this.FRAMEBUFFER || target === this.DRAW_FRAMEBUFFER) drawBuffer.set(this, id);
    return bind.apply(this, arguments);
  };
  if (wait) {
    api.getProgramParameter = function (program, pname) {
      const ready = query.apply(this, arguments);
      if (pname === 0x91b1 && kind(this.canvas) === "rig") {
        if (!deadline) deadline = clock() + wait;
        if (clock() < deadline) {
          state.delayed++;
          return false;
        }
      }
      return ready;
    };
  }
  for (const prop of [
    "drawElements",
    "drawArrays",
    "drawElementsInstanced",
    "drawArraysInstanced",
  ]) {
    const perform = api[prop];
    api[prop] = function () {
      const r = perform.apply(this, arguments);
      if (state.ready || drawBuffer.get(this)) return r;
      const canvas = this.canvas;
      if (!canvas.isConnected) return r;
      const key = kind(canvas);
      if (key && !state.draws[key] && this.drawingBufferWidth > 1 && this.drawingBufferHeight > 1)
        state.draws[key] = {
          at: clock(),
          size: [this.drawingBufferWidth, this.drawingBufferHeight],
        };
      return r;
    };
  }
  for (const axis of ["width", "height"]) {
    const desc = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, axis);
    if (!desc?.set || !desc.configurable) continue;
    Object.defineProperty(HTMLCanvasElement.prototype, axis, {
      ...desc,
      set(x) {
        const key = this.isConnected && !state.ready && kind(this);
        if (key) state.allocations.push({ at: clock(), key, axis, next: x });
        desc.set.call(this, x);
      },
    });
  }
  document.addEventListener("DOMContentLoaded", () => {
    const plate = document.querySelector("#launch-preview");
    if (!plate) return;
    function observe() {
      if (!plate.hidden || state.ready) return;
      state.ready = {
        ...state.draws,
        at: clock(),
        simulated: Number(document.querySelector(".simtime")?.dataset.time ?? 0),
        library: !!document.querySelector(
          ".scene-browser .scene-entry,.scene-grid img,.reel-scrub",
        ),
        interactive: !document.getElementById("root").inert,
        phase: plate.dataset.state,
      };
    }
    observe();
    new MutationObserver(observe).observe(plate, {
      attributes: true,
      attributeFilter: ["hidden", "data-state"],
    });
  });
}
run(async (browser, url) => {
  const log = { checks: [], issues: [], errors: [] };
  const selected = (process.env.START || "manual,flight,hold,free,engineering").split(",");
  for (const size of (process.env.ONLY || "1440x900,390x844,844x390").split(",")) {
    const [width, height] = size.split("x").map(Number);
    const touch = width < 1025 || height > width;
    for (const id of selected) {
      const panel = ["free", "maze", "path", "challenge", "film", "engineering"].includes(id);
      const hold = id === "hold",
        world = hold ? "marine" : id,
        dual = !panel && id !== "manual";
      const p = await browser.newPage({
        viewport: { width, height },
        isMobile: touch,
        hasTouch: touch,
        deviceScaleFactor: touch ? 2 : 1,
      });
      const tag = id + "-" + size;
      p.setDefaultTimeout(45000);
      p.on("pageerror", (e) => log.errors.push([tag, String(e)]));
      try {
        await p.addInitScript(record, hold ? 3700 : 0);
        const params = new URLSearchParams({ lang: "zh-Hant" });
        if (panel) params.set("panel", id);
        else if (dual) params.set("scene", world);
        await p.goto(url + "?" + params);
        await p.waitForFunction(() => window.surfaces?.ready);
        const state = await p.evaluate((id) => {
          const out = window.surfaces;
          const linked = performance
            .getEntriesByType("resource")
            .filter((x) => x.startTime < out.ready.at - 1 && x.name.includes("/worlds/previews/"));
          out.earlyReels = linked
            .map((x) => new URL(x.name).pathname.split("/").pop())
            .filter((f) => f !== id + ".webp" && f !== id + ".poster.webp");
          return out;
        }, world);
        const { ready } = state;
        const faults = [];
        if (ready.phase !== "ready" || !ready.interactive) faults.push("Not interactive");
        if (!ready.rig) faults.push("Platform absent");
        if (dual && !ready.world) faults.push("Scene absent");
        if (!dual && ready.world) faults.push("Unexpected second renderer");
        if (dual && state.earlyReels.length) faults.push("Library fetches before ready");
        if (dual && ready.simulated > 0.1) faults.push("Scene clock running behind launch cover");
        if (hold && !state.delayed) faults.push("Delay did not exercise a platform program");
        if (faults.length || (!process.env.DRY && hold))
          await p.screenshot({ path: path.join(out, tag + ".jpg"), quality: 92 });
        if (faults.length) log.issues.push([tag, ...faults]);
        log.checks.push({ tag, ...state });
        console.log(
          tag,
          ready.rig?.at,
          ready.world?.at,
          ready.at,
          state.delayed,
          state.allocations.length,
          faults.join(","),
        );
      } catch (e) {
        log.errors.push([
          tag,
          String(e),
          await p.evaluate(() => window.surfaces).catch(() => null),
        ]);
      } finally {
        await p.close();
        save("surface-ready", log);
      }
    }
  }
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.issues, []);
});
