// Check each instrument with actual pointer input and decode the exported run.
const assert = require("node:assert/strict");
const { journey } = require("./journey.cjs");
const { inspectWindow } = require("./lab-windows.cjs");
const has = (k) => !process.env.FLOWS || process.env.FLOWS.split(",").includes(k);
journey(
  "calibrate",
  async ({
    p,
    loc,
    visible,
    wait,
    tap,
    down,
    up,
    move,
    enter,
    status,
    until,
    action,
    capture,
    close,
    download,
  }) => {
    const page = (key) => tap('.ee-dialog [data-tab="' + key + '"]', 150);
    const pick = (key) => tap('.ee-dialog [data-pick="' + key + '"]', 120);
    const snap = (key, sleep = 165) => capture(key, { sleep, check: inspectWindow });
    const show = async () => {
      await tap(".bench-aux");
      await tap("[data-window-link=geometry]", 280);
      await loc(".geo-table").waitFor();
    };
    const n = (k) => '[data-param="' + k + '"] input[type=number]';
    const value = async (k) => Number(await loc(n(k)).inputValue());
    const set = (k, v) => enter(n(k), v);
    const near = (a, b, e = 0.1) => assert(Math.abs(a - b) <= e, "Expected " + b + ", got " + a);
    const grip = async (k, sx, sy, dx, dy, mark) => {
      const [x, y, a, b] = await loc(".geo-board").evaluate(
        (el, [x, y]) => {
          const m = el.getScreenCTM(),
            pt = new DOMPoint(x, y).matrixTransform(m);
          return [pt.x, pt.y, m.a, m.d];
        },
        [sx, sy],
      );
      const hit = await p.evaluate(
        ([x, y]) => document.elementFromPoint(x, y)?.closest("[data-drag]")?.dataset.drag,
        [x, y],
      );
      assert.equal(hit, k, "Grip " + k + " missed at " + x + "," + y + " found " + hit);
      await down(x, y);
      for (let i = 1; i <= 9; i++) {
        await move(x + (dx * a * i) / 9, y + (dy * b * i) / 9);
        await wait(12);
      }
      if (mark) await snap(mark, 50);
      await up();
      await wait(100);
    };
    const record = async (label) => {
      const focus = !(await visible(".ee-record-menu"));
      if (focus) {
        await tap(".ee-switcher");
        await tap(".ee-layout-settings [data-layout=stage]");
        await until("focus", "stage");
      }
      await tap(".ee-record-menu");
      const file = await download("[data-record=json]", label);
      await close();
      if (focus) {
        await tap(".ee-focus-stage");
        await until("focus", "all");
      }
      return JSON.parse(file.bytes);
    };
    if (has("datum")) {
      await show();
      await set("topRadius", 350);
      await close();
      await show();
      assert.equal(await value("topRadius"), 290, "Cancel must leave geometry unchanged");
      const c = Math.cos((12 * Math.PI) / 180),
        s = Math.sin((12 * Math.PI) / 180);
      await grip("baseRadius", 176.4 * c, -176.4 * s, 25.2 * c, -25.2 * s, "base-held");
      near(await value("baseRadius"), 480, 4);
      const d = Math.cos((48 * Math.PI) / 180),
        e = Math.sin((48 * Math.PI) / 180);
      await grip("topRadius", 121.8 * d, -121.8 * e, -22 * d, 22 * e);
      near(await value("topRadius"), 238, 4);
      await snap("rings");
      await page("stroke");
      await grip("minLength", -34, 160, -78, 0);
      assert((await value("minLength")) < 320);
      await snap("no-clearance");
      const apply = "[data-geo-action=apply]";
      assert(await loc(apply).isDisabled());
      await set("minLength", 500);
      await set("maxLength", 500);
      await snap("same-stop");
      assert(await loc(apply).isDisabled());
      await grip("minLength", 6, 160, -56, 0);
      near(await value("minLength"), 420, 4);
      await set("minLength", 500);
      await grip("maxLength", 94, 160, 91, 0);
      near(await value("maxLength"), 630, 4);
      await set("maxLength", 680);
      await set("minLength", 420);
      await grip("maxLength", 176, 160, 35, 0);
      near(await value("maxLength"), 730, 4);
      await snap("valid-stop");
      assert(await loc(apply).isEnabled());
      await page("mass");
      await set("mass", 35);
      await set("payload", 85);
      await grip("offset", 0, -150, 103, 0, "load-held");
      near(await value("offset"), 103, 4);
      const at = await value("offset");
      await page("drive");
      await set("maxVelocity", 232);
      await set("maxAcceleration", 2.1);
      await set("maxJerk", 15);
      await set("maxForce", 2400);
      await pick("velocity");
      await snap("speed");
      assert.equal(await loc(".geo-response .scope").getAttribute("data-samples"), "721");
      await tap(".ee-dialog .scope-freeze");
      await snap("speed-held");
      await tap(".ee-dialog .hx-brake");
      await until("brake", true);
      assert(await loc(apply).isDisabled());
      await snap("blocked");
      await tap(".ee-dialog .hx-brake");
      await until("brake", false);
      await tap(apply);
      await loc("dialog[open]").waitFor({ state: "hidden" });
      const after = await capture("applied", { sleep: 350 });
      assert.equal(after.brake, "false");
      const { geometry: g, physics, initialState } = await record("datum");
      near(g.baseRadius, 0.48, 0.004);
      near(g.topRadius, 0.238, 0.004);
      near(g.minLength, 0.42, 0.0001);
      near(g.maxLength, 0.73, 0.004);
      assert.equal(g.mass, 35);
      assert.equal(g.payload, 85);
      assert.equal(g.maxForce, 2400);
      assert.equal(g.maxVelocity, 0.232);
      assert.equal(g.maxAcceleration, 2.1);
      assert.equal(g.maxJerk, 15);
      near(physics.payloadOffset, at / 1000, 0.00001);
      const L = Math.sqrt(
        0.405 ** 2 +
          g.baseRadius ** 2 +
          g.topRadius ** 2 -
          2 * g.baseRadius * g.topRadius * Math.cos(Math.PI / 5),
      );
      for (const leg of initialState.actuators) near(leg.length, L, 0.025);
      await show();
      near(await value("baseRadius"), 480, 4);
      await tap("[data-geo-action=reset]");
      assert.equal(await value("baseRadius"), 420);
      await tap(apply, 240);
      await capture("restored");
    }
    if (has("tune")) {
      await action("controller");
      await wait(300);
      const k = ".ctl-knobs input[type=number]";
      await pick("PID");
      await enter(k, 0.7);
      await pick("60");
      await tap("[data-control=reference]");
      await pick("MPC");
      await enter(k, 38);
      await pick("240");
      await snap("MPC");
      await tap("[data-control=apply-a]");
      assert.equal(await loc(".ctl-rate [aria-pressed=true]").getAttribute("data-pick"), "60");
      near(+(await loc(k).inputValue()), 0.7, 0.0001);
      await tap("[data-control=defaults]");
      await page("response");
      await tap("[data-control=center]");
      await until("count", 1);
      await loc(".ctl-radar[data-detected=true][data-tracking=true]").waitFor();
      await pick("ball");
      await snap("centering", 600);
      await pick("speed");
      await snap("speed-live");
      await tap("[data-control=center]");
      await page("compare");
      await tap("[data-study=start]", 40);
      await loc("[data-job=running]").waitFor();
      await tap("[data-study=cancel]");
      await loc("[data-job=interrupted]").waitFor();
      await snap("cancelled");
      await pick("pair");
      await tap("[data-study=start]");
      await loc("[data-job=ready]").waitFor({ timeout: 48000 });
      await snap("pair");
      if (await visible(".study-cuts [data-pick=map]")) await pick("map");
      await tap('[data-route-index="1"]:visible');
      await snap("path");
      const f = JSON.parse((await download("[data-dump=study]", "comparison")).bytes);
      assert.equal(f.trials.length, 2);
      near(f.trials[0].settings.kp, 0.7, 0.001);
      assert.equal(f.trials[0].settings.rate, 60);
      assert.equal(f.trials[1].settings.rate, 120);
      for (const r of f.trials) assert(r.series.length > 10 && Number.isFinite(r.rms));
      await tap("[data-test=edit]");
      await pick("MPC");
      await page("compare");
      assert(await visible(".lab-aside .lab-warning"));
      await snap("stale");
      await tap("[data-study=start]", 60);
      await p.keyboard.press("e");
      await until("brake", true);
      await loc("[data-job=interrupted]").waitFor();
      await snap("interlock");
      await tap(".ee-dialog .hx-brake");
      await until("brake", false);
      await close();
      assert.equal((await status()).brake, "false");
    }
  },
);
