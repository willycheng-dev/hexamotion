// Measure dispatch → accepted command → controller → physics → paired Three.js
// submission. This is a local Vite diagnostic, never shipped to the site.
// We wrap, but never invoke, an application step, set an input or edit a pose.
// No GPU fencing is used. These times do not include display latency.
import assert from "node:assert/strict";
import { createServer } from "vite";
import kit from "./kit.cjs";
import serverKit from "./server.cjs";

const { live, save } = kit;
const { chromium } = serverKit;
const wanted = (process.env.WORLDS || "all").split(",");
const qualities = (process.env.QA_QUALITIES || "economy,high").split(",");
const sizes = (process.env.ONLY || "1440x900,390x844,844x390").split(",");
const moves = Number(process.env.QA_MOVES || 32);
const pause = Number(process.env.QA_GAP || 32);
assert(Number.isInteger(moves) && moves >= 10 && moves <= 200);
assert(Number.isFinite(pause) && pause >= 0 && pause <= 1000);
const report = { observations: [], errors: [], warnings: [], moves, pause };

async function observe() {
  const [{ ApplicationSession }, { Simulation, DT }, { LabScene }, { WorldLens }, { worldIds }] =
    await Promise.all([
      import("/lib/applications.ts"),
      import("/lib/simulation.ts"),
      import("/lib/scene.ts"),
      import("/lib/worlds/world-lens.ts"),
      import("/lib/worlds/types.ts"),
    ]);
  const now = () => performance.now();
  // Independent rotation by Rx, Ry and Rz and measured fixture offsets. Do not
  // call the application's quaternion(), anchors(), endpoints() or ik().
  const pivot = (p, radius, angle, z) => {
    const a = (angle * Math.PI) / 180,
      x = radius * Math.cos(a),
      y = radius * Math.sin(a);
    const v = y * Math.cos(p[3]) - z * Math.sin(p[3]);
    const w = y * Math.sin(p[3]) + z * Math.cos(p[3]);
    const u = x * Math.cos(p[4]) + w * Math.sin(p[4]);
    return [
      p[0] + u * Math.cos(p[5]) - v * Math.sin(p[5]),
      p[1] + u * Math.sin(p[5]) + v * Math.cos(p[5]),
      p[2] - x * Math.sin(p[4]) + w * Math.cos(p[4]),
    ];
  };
  const base = [12, 108, 132, 228, 252, 348],
    deck = [48, 72, 168, 192, 288, 312];
  let log, moved, active, controlled, solved, drawn, session;
  window.beginProbe = (id) => {
    moved = active = controlled = solved = drawn = session = undefined;
    log = {
      id,
      events: 0,
      commands: 0,
      accepted: 0,
      superseded: 0,
      frames: 0,
      fixed: 0,
      lengths: 0,
      maxStepError: 0,
      maxIKError: 0,
      maxXYZ: 0,
      maxEuler: 0,
      maxAxis: 0,
      maxGoal: 0,
      maxRigAge: 0,
      worldTiers: [],
      rigTiers: [],
      samples: [],
      internal: [],
    };
  };
  window.endProbe = () => {
    const record = log;
    log = undefined;
    return record;
  };
  addEventListener(
    "pointermove",
    (e) => {
      if (!log || !e.isTrusted || !e.buttons || !e.target.closest(".world-window")) return;
      const t = now();
      moved = {
        event: ++log.events,
        stamp: e.timeStamp,
        t,
        epoch: log.frames,
        kind: e.pointerType,
      };
    },
    true,
  );
  const app = ApplicationSession.prototype,
    rig = LabScene.prototype,
    world = WorldLens.prototype,
    physics = Simulation.prototype;
  const set = app.setInput,
    step = app.tick,
    draw = rig.renderStill,
    show = world.render,
    tick = physics.tick;
  app.setInput = function (...args) {
    const result = set.apply(this, args);
    if (log && moved && this.current.id === log.id) {
      if (active) log.superseded++;
      active = {
        ...moved,
        input: now(),
        held: log.frames - moved.epoch,
        x: this.inputX,
        y: this.inputY,
      };
      log.commands++;
      moved = undefined;
      session = this;
    }
    return result;
  };
  app.tick = function (...args) {
    const start = this.lastStep;
    const result = step.apply(this, args);
    if (log && active && session === this && this.lastStep !== start) {
      if (this.inputX !== active.x || this.inputY !== active.y) log.internal.push("changed input");
      controlled = { ...active, controller: now() };
      active = undefined;
      log.accepted++;
    }
    return result;
  };
  physics.tick = function (...args) {
    const start = this.time;
    const result = tick.apply(this, args);
    if (log && this === session?.sim) {
      log.maxStepError = Math.max(log.maxStepError, Math.abs(this.time - start - DT));
      log.fixed++;
      if (controlled) {
        solved = { ...controlled, physics: now(), time: this.time };
        controlled = undefined;
      }
      for (let i = 0; i < 6; i++) {
        const a = pivot(this.basePose, this.geometry.baseRadius, base[i], 0.075);
        const b = pivot(this.planned, this.geometry.topRadius, deck[i], 0);
        const length = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        log.maxIKError = Math.max(log.maxIKError, Math.abs(length - this.actuators[i].target));
        log.lengths++;
      }
    }
    return result;
  };
  rig.renderStill = function (...args) {
    const result = draw.apply(this, args);
    if (log && solved && this.lastState?.fixtureId === log.id) {
      const tm = now();
      const s = session.sim;
      if (!log.rigTiers.includes(this.budget.tier)) log.rigTiers.push(this.budget.tier);
      drawn = {
        ...solved,
        rig: tm,
        frame: document.timeline.currentTime,
        pose: [...s.pose],
        goal: [...s.target],
        // A car has inertia. Its rendered X is its current lane offset
        // normalized by the 2.35 m steering range, not the wheel input.
        applied: [log.id === "driving" ? session.lane / 2.35 : session.x, session.y],
        top: this.top.position.toArray(),
        rigTime: this.lastState.time,
      };
      solved = undefined;
    }
    return result;
  };
  world.render = function (w, f, id, prefs, ...rest) {
    const result = show.call(this, w, f, id, prefs, ...rest);
    if (!log || id !== log.id) return result;
    const end = now();
    if (!log.worldTiers.includes(prefs.tier)) log.worldTiers.push(prefs.tier);
    if (drawn) {
      const r = drawn;
      drawn = undefined;
      const since = (t) => Math.round((t - r.t) * 1000) / 1000;
      const p = r.pose;
      log.maxXYZ = Math.max(
        log.maxXYZ,
        Math.hypot(p[0] - f.deckX, p[1] - f.deckY, p[2] - 0.48 - f.deckZ),
        Math.hypot(r.top[0] - p[0], r.top[1] - p[1], r.top[2] - p[2]),
      );
      log.maxEuler = Math.max(
        log.maxEuler,
        Math.hypot(p[3] - f.deckRoll, p[4] - f.deckPitch, p[5] - f.deckYaw),
      );
      log.maxAxis = Math.max(log.maxAxis, Math.hypot(f.x - r.applied[0], f.y - r.applied[1]));
      log.maxGoal = Math.max(
        log.maxGoal,
        Math.hypot(
          f.targetX - r.goal[0],
          f.targetY - r.goal[1],
          f.targetZ + 0.48 - r.goal[2],
          f.roll - r.goal[3],
          f.pitch - r.goal[4],
          f.yaw - r.goal[5],
        ),
      );
      log.maxRigAge = Math.max(log.maxRigAge, Math.abs(document.timeline.currentTime - r.frame));
      if (r.rigTime < r.time - 1e-9) log.internal.push("rig older than the first affected step");
      log.samples.push({
        event: r.event,
        kind: r.kind,
        queue: -since(r.stamp),
        input: since(r.input),
        held: r.held,
        controller: since(r.controller),
        physics: since(r.physics),
        rig: since(r.rig),
        pair: since(end),
        intervening: log.frames - r.epoch,
      });
    }
    log.frames++;
    return result;
  };
  return {
    ids: worldIds,
    dt: DT,
    gpu: (() => {
      const gl = document.querySelector(".world-webgl canvas").getContext("webgl2"),
        info = gl.getExtension("WEBGL_debug_renderer_info");
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "masked";
    })(),
  };
}

async function trace(page, touch, id) {
  const area = page.locator(".world-window").first();
  const r = await area.boundingBox();
  const x = r.x + r.width * 0.47,
    y = r.y + r.height * 0.53;
  const cdp = touch ? await page.context().newCDPSession(page) : undefined;
  const point = (type, a = x, b = y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd" ? [] : [{ x: a, y: b, id: 1, radiusX: 4, radiusY: 4, force: 0.75 }],
    });
  if (touch) await point("touchStart");
  else {
    await page.mouse.move(x, y);
    await page.mouse.down();
  }
  let data;
  try {
    await page.waitForTimeout(120);
    assert(await area.getAttribute("data-dragging"), "pointer capture");
    await page.evaluate((k) => window.beginProbe(k), id);
    for (let n = 0; n < moves; n++) {
      const angle = ((n + 1) * Math.PI) / 11;
      const a = x + Math.sin(angle) * r.width * 0.135,
        b = y + Math.sin(angle * 1.6) * r.height * 0.171;
      if (touch) await point("touchMove", a, b);
      else await page.mouse.move(a, b);
      if (pause) await page.waitForTimeout(pause);
    }
    await page.waitForTimeout(200);
    data = await page.evaluate(() => window.endProbe());
  } finally {
    if (touch) {
      await point("touchEnd");
      await cdp.detach();
    } else await page.mouse.up();
  }
  return data;
}

const server = await createServer({
  mode: "zh",
  server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
  logLevel: "error",
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    executablePath: process.env.HEXAMOTION_CHROMIUM || undefined,
    args: process.env.QA_NATIVE
      ? []
      : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  report.version = browser.version();
  const origin = server.resolvedUrls.local[0];
  for (const [j, size] of sizes.entries()) {
    const [width, height] = size.split("x").map(Number);
    const touch = width < 1025 || height > width;
    // Alternate render order by viewport. Neither quality is always warm.
    for (const quality of j % 2 ? [...qualities].reverse() : qualities) {
      const tier = { economy: 0, standard: 1, high: 2 }[quality];
      assert(Number.isInteger(tier), "Select economy, standard or high");
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
        deviceScaleFactor: touch ? 2 : 1,
      });
      const button = (selector) =>
        touch ? page.locator(selector).first().tap() : page.locator(selector).first().click();
      page.on("pageerror", (e) => report.errors.push([size, quality, e.message]));
      await page.addInitScript(
        (q) => localStorage.setItem("hexamotion.display.v1", JSON.stringify({ quality: q })),
        quality,
      );
      const initial = wanted[0] === "all" ? "flight" : wanted[0];
      await page.goto(origin + "?lang=zh-Hant&scene=" + initial, { timeout: 75000 });
      await live(page, initial);
      const source = await page.evaluate(observe);
      assert.equal(source.dt, 1 / 240);
      const ids = wanted[0] === "all" ? source.ids : wanted;
      assert(ids.every((id) => source.ids.includes(id)));
      const menu =
        (await page.locator(".studio").getAttribute("data-compact")) === "true"
          ? ".studio>.mobile-dock button:nth-child(2)"
          : ".mast-nav button:first-child";
      for (const [k, id] of ids.entries()) {
        if (k) {
          await button(menu);
          await button('dialog[open] [data-row="' + id + '"] .catalog-item');
          await live(page, id);
        }
        await page.waitForTimeout(1250);
        const m = await trace(page, touch, id);
        const count = m.samples.length;
        const pairs = m.samples.map((s) => s.pair).sort((a, b) => a - b);
        const p95 = pairs[Math.ceil(pairs.length * 0.95) - 1];
        const key = size + "/" + quality + "/" + id;
        const problems = [];
        if (
          m.events < moves * 0.5 ||
          count < Math.max(5, moves * 0.36) ||
          m.accepted !== count ||
          m.commands !== m.accepted + m.superseded
        )
          problems.push("gesture coverage");
        if (
          m.samples.some(
            (s) =>
              s.kind !== (touch ? "touch" : "mouse") ||
              !(
                0 <= s.input &&
                s.input <= s.controller &&
                s.controller <= s.physics &&
                s.physics <= s.rig &&
                s.rig <= s.pair
              ),
          )
        )
          problems.push("command order");
        // A controller can legitimately wait if simulation time has not
        // reached its 120 Hz boundary. An unsampled pointer cannot.
        if (m.samples.some((s) => s.held !== 0)) problems.push("rendered before gesture sampling");
        if (
          m.internal.length ||
          m.fixed < 1 ||
          m.lengths !== m.fixed * 6 ||
          !(m.maxStepError < 1e-9 && m.maxIKError < 1e-10)
        )
          problems.push("fixed step and independent length check");
        if (
          !(
            m.maxXYZ < 1e-9 &&
            m.maxEuler < 1e-9 &&
            m.maxGoal < 1e-9 &&
            m.maxAxis < 1e-9 &&
            m.maxRigAge === 0
          )
        )
          problems.push("synchrony");
        if (![m.worldTiers, m.rigTiers].every((a) => a.length === 1 && a[0] === tier))
          problems.push("quality");
        if (p95 > (touch ? 67 : 34)) report.warnings.push([key, "response", p95]);
        if (problems.length) report.errors.push([key, problems]);
        report.observations.push({ ...m, size, quality, gpu: source.gpu, p95 });
        console.log(key, count, m.events, p95, problems.join(","));
        save("control-path", report);
      }
      await page.close();
    }
  }
  assert.deepEqual(report.errors, []);
} finally {
  save("control-path", report);
  await browser?.close();
  await server.close();
}
