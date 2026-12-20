// This journey drives the public UI only; it does not mutate the simulation.
const { journey } = require("./journey.cjs");
const assert = require("node:assert/strict");
const { pause } = require("./workspace.cjs");
const has = (k) => !process.env.FLOWS || process.env.FLOWS.split(",").includes(k);
journey(
  "engineering",
  async ({
    p,
    id,
    w,
    h,
    loc,
    visible,
    wait,
    tap,
    down,
    up,
    xy,
    box,
    drag,
    enter,
    status,
    until,
    tab,
    section,
    slot,
    action,
    capture,
    close,
    download,
  }) => {
    const brake = ".bench-actions .hx-brake",
      plus = '[data-knob=surge] .ee-nudge[data-step="1"]';
    const d = "[data-knob=surge] .ee-slide";
    const val = async (k) => Number(await loc(k).inputValue());
    const near = (v, n, f) => assert(Math.abs(n - v) < f, "expected " + n + "±" + f + ", saw " + v);
    const pack = async (name) => {
      await tap(".ee-switcher");
      await tap('.ee-layout-settings [data-layout="' + name + '"]');
    };
    const knob = (k) => '[data-knob="' + k + '"] .ee-entry input';
    const press = async (k) => assert.equal(await loc(k).getAttribute("aria-pressed"), "true", k);
    const bank = async (n = "two") => {
      if (await visible(".ee-axis-mini")) await tap('.ee-axis-mini [data-pick="' + n + '"]');
    };
    const en = id.startsWith("en");
    await capture("idle");
    if (has("split")) {
      const base = await status();
      const vertical = base.setup !== "below",
        triptych = base.setup === "triptych";
      const sel = '[data-split="' + (triptych ? "controls" : vertical ? "width" : "depth") + '"]';
      const slotKey = ".ee-drives";
      const prop = vertical ? "width" : "height";
      const initial = (await box(slotKey))[prop];
      const grip = await box(sel);
      const small = Number(await loc(sel).getAttribute("aria-valuemin")),
        large = Number(await loc(sel).getAttribute("aria-valuemax"));
      if (large > small + 8) {
        const sign = triptych ? 1 : -1;
        const shift = (initial - small > large - initial ? -1 : 1) * sign * 55;
        // Alternate centred and deliberately offset fingertip grabs. At
        // 12 CSS pixels off centre the visible bar alone cannot catch it.
        const offset = en ? 12 : 0;
        const point = (d) =>
          vertical ? [0.5 + d / grip.width, 0.5] : [0.5, 0.5 + d / grip.height];
        await drag(sel, point(offset), point(offset + shift), 7, 13, true);
        await wait(90);
        await until("sizing", true);
        const stretched = (await box(slotKey))[prop];
        assert(
          Math.abs(stretched - initial) > 3,
          "Grip failed to move " + [initial, stretched, small, large],
        );
        await capture("resize", { measure: false, sleep: 20 });
        await up();
        await wait(160);
        await until("sizing", false);
        await capture("size");
        const stored = await p.evaluate(() =>
          JSON.parse(localStorage.getItem("hexamotion.rig.layout.v1")),
        );
        assert(Object.values(stored).includes(stretched), "Expected stored split: " + stretched);
        await loc(sel).focus();
        await p.keyboard.press("Home");
        await wait(150);
        near((await box(slotKey))[prop], initial, 1);
        await p.keyboard.press(vertical ? "ArrowRight" : "ArrowUp");
        await p.keyboard.press("Home");
      }
      if (vertical) {
        const sx = (await box(".ee-stage")).x;
        await pack("swap");
        await wait(250);
        const nx = (await box(".ee-stage")).x;
        if (!triptych) assert(Math.abs(sx - nx) > 10);
        await close();
        if (triptych) assert((await box(".ee-drives")).x > (await box(".ee-stage")).x);
        await capture("mirrored");
      }
      if (triptych) {
        await pack("hideInputs");
        await close();
        assert(!(await visible(".ee-drives")));
        await capture("collapsed");
        await slot("inputs");
      }
      await pack("stage");
      await until("focus", "stage");
      await capture("stage");
      await tap(".ee-focus-stage");
      await until("focus", "all");
      await pack("reset");
      await wait(220);
      await slot("inputs");
    }
    if (has("hand")) {
      await tap(plus);
      near(await val(knob("surge")), 0.1, 0.001);
      await down(...(await xy(plus)));
      await wait(640);
      await up();
      await wait(80);
      const held = await val(knob("surge"));
      assert(held >= 0.4 && held <= 1.6, "Long press " + held);
      await wait(160);
      near(await val(knob("surge")), held, 0.001);
      await enter(knob("surge"), 0);
      await drag(d, [0.5, 0.5], [0.85, 0.5], 14, 37, true);
      const inMotion = await capture("drag", { sleep: 100 });
      assert(
        inMotion.target[0] > 0.01 && inMotion.pose[0] > 0.001,
        "No follow during drag " + JSON.stringify(inMotion),
      );
      await up();
      const fingerTarget = await val(knob("surge"));
      await tap(plus);
      near(await val(knob("surge")), fingerTarget + 0.1, 0.01);
      await enter(knob("surge"), -10.4);
      await bank();
      await enter(knob("pitch"), 3.2);
      await wait(960);
      const moved = await capture("tilted");
      near(moved.target[0], -0.0104, 0.00002);
      near((moved.pose[4] * 180) / Math.PI, 3.2, 0.15);
      await tap(".ee-profile:visible");
      await tap('[data-profile="Minimum Jerk"]');
      await capture("jerk");
      await tap(".ee-profile:visible");
      await tap('[data-profile="S-Curve"]');
      await tap(brake);
      await until("brake", true);
      assert(await loc(knob("pitch")).isDisabled());
      await capture("brake");
      await tap(brake);
      await until("brake", false);
      await tap(
        ".ee-axis-board .ee-axis-mini:visible .ee-icon, .ee-axis-board .ee-axis-bottom:visible .hx-key",
      );
      await wait(800);
      await tab("actuators");
      await bank("one");
      const current = await val(knob("a1"));
      await enter(knob("a1"), (current + 4).toFixed(1));
      await wait(750);
      near(await val(knob("a1")), current + 4, 0.12);
      await capture("fk");
      await bank();
      await tap('[data-knob=a6] .ee-nudge[data-step="-1"]');
      await until("selected", 5);
      await capture("six");
      await action("reset");
      await wait(250);
    }
    if (has("drive")) {
      await tab("tasks");
      await tap('[data-command="tracking"]');
      await until("action", "tracking");
      await capture("track");
      await tap('[data-command="tracking"]');
      await until("action", "manual");
      await section("tasks", "jog");
      await tap('[data-jog="1:1"]');
      await capture("jog");
      await tap("[data-zone=jog] .ee-switch");
      assert.equal(await loc("[data-zone=jog] .ee-switch").getAttribute("aria-checked"), "true");
      await tap("[data-zone=jog] .ee-switch");
      await section("tasks", "circle");
      await tap('[data-zone=circle] [data-pick="cw"]');
      await press('[data-zone=circle] [data-pick="cw"]');
      await capture("orbit");
      await section("tasks", "auto");
      await tap('[data-command="circle"]');
      await until("action", "circle");
      await action("reset");
      await tab("launch");
      await until("flight", true);
      await tap(".ee-launcher .ee-body-menu");
      await tap('[data-object="wood"]');
      await until("kind", "wood");
      const surface = ".ee-flight-map>svg";
      await drag(surface, [0.5, 0.5], [0.4, 0.55]);
      await wait(105);
      await tap('[data-pick="vector"]');
      await drag(surface, [0.4, 0.55], [0.51, 0.49], 5, 15, true);
      await capture("velocity", { sleep: 75 });
      await up();
      await wait(110);
      await section("launch", "xyz");
      const x = await val("[data-zone=xyz] .scrub-value input");
      assert(x < 0, "Expected a negative X coordinate, got " + x);
      await section("launch", "velocity");
      const s = await val("[data-zone=velocity] .bench-scrub:nth-child(3) input[type=number]");
      assert(s > 0.05, "Expected speed, got " + s);
      await capture("aim");
      await tap("[data-cast=execute]");
      await until("count", 1);
      await tab("pose");
      await until("flight", false);
      await capture("wood");
      await tab("ball");
      await section("ball", "detail");
      await capture("ballistic");
      await section("ball", "tracking");
      await capture("tracking");
      await tab("physics");
      await section("physics", "env");
      await tap("[data-zone=env] .ee-parameter-grid .ee-choose");
      await tap('[data-option="0.08"]');
      await capture("surface");
      await enter("[data-zone=env] .bench-scrub:nth-child(3) input[type=number]", 3.72);
      await section("physics", "body");
      const mass = "[data-zone=body] input[type=number]";
      await enter(mass, 23);
      near(await val(mass), 23, 0.01);
      await capture("payload");
      await section("physics", "system");
      await capture("system");
      await section("physics", "env");
      await tap("[data-zone=env]>.ee-choose");
      await tap("[data-option=kinematic]");
      await until("dynamic", false);
      await until("count", 0);
      await tap("[data-zone=env]>.ee-choose");
      await tap("[data-option=dynamic]");
      await until("dynamic", true);
    }
    if (has("sensors")) {
      await tab("overview");
      await section("overview", "motors");
      await capture("motors");
      await tap('[data-actuator="3"]');
      await until("display", "inspector");
      await until("selected", 3);
      await tap('.ee-inspect [data-leg="1"]');
      await until("selected", 1);
      await tap(".ee-inspect .leg-drawing header button");
      await capture("joint", { sleep: 1040 });
      await section("inspector", "values");
      await capture("measure");
      if (await visible(".ee-read-group")) {
        await tap('.ee-read-group [data-pick="load"]');
        await capture("power");
      }
      await section("inspector", "fault");
      await enter(
        ".ee-inspect .ee-parameter-grid .bench-scrub:nth-child(3) input[type=number]",
        55,
      );
      await tap("[data-zone=fault] .ee-switch");
      await capture("malfunction");
      assert.equal(await loc('[data-leg="1"]').getAttribute("data-fault"), "true");
      await tap("[data-zone=fault] .ee-switch");
      await wait(80);
      assert.equal(await loc('[data-leg="1"]').getAttribute("data-fault"), "false");
      await action("reset");
    }
    if (has("commands")) {
      await action("console");
      await loc(".ee-terminal").waitFor();
      await tap(".ee-history button");
      await tap(".ee-terminal button[type=submit]");
      await loc(".ee-echo[data-ok=true]").waitFor();
      await capture("terminal", { measure: false });
      await enter(".ee-terminal input", "test-invalid-code");
      await loc(".ee-echo[data-ok=false]").waitFor();
      await capture("reject", { measure: false });
      await p.keyboard.press("ArrowUp");
      assert.equal(await loc(".ee-terminal input").inputValue(), "pose pitch 5deg");
      await close();
      assert(!(await visible(".ee-terminal")));
      await tap(".hx-pause");
      await capture("pause");
      await tap(".ee-resume");
      await until("focus", "all");
    }
    if (has("record")) {
      await tab("pose");
      if (!(await visible(".ee-record-menu"))) await pack("stage");
      const rec = async (k) => {
        await tap(".ee-record-menu");
        await tap('[data-record="' + k + '"]');
      };
      await rec("toggle");
      await until("recording", true);
      await tap("[data-op=drop]");
      await tap("[data-op=auto]");
      await capture("rec", { sleep: 1150 });
      await rec("toggle");
      await until("recording", false);
      await tap(".ee-record-menu");
      const json = await download("[data-record=json]", "experiment");
      const experiment = JSON.parse(json.bytes);
      assert(experiment.recording?.length > 5, Object.keys(experiment).join());
      const f = experiment.recording[1];
      assert(f.actuators.length === 6 && f.pose.length === 6 && f.target.length === 6);
      const csv = await download("[data-record=csv]", "history");
      assert(csv.bytes.toString().split("\n").length > 10);
      await tap("[data-record=play]");
      await until("review", true);
      await drag(".hx-review input", [0.55, 0.5], [0.25, 0.5]);
      await capture("replay");
      await tap(".hx-review button:nth-child(3)");
      await tap(".hx-return");
      await until("review", false);
      if ((await status()).focus === "stage") await tap(".ee-focus-stage");
      await capture("live");
      await action("reset");
    }
    if (has("rotate")) {
      await tab("pose");
      const key = (await visible(".ee-axis-mini"))
        ? '[data-knob=surge] .ee-nudge[data-step="1"]'
        : plus;
      await down(...(await xy(key)));
      await wait(200);
      await p.setViewportSize({ width: Math.max(320, h), height: Math.max(320, w) });
      await pause(p);
      await up();
      await wait(300);
      await capture("rotate");
      const q = (await status()).target[0];
      await wait(390);
      near((await status()).target[0], q, 0.0001);
      await p.setViewportSize({ width: w, height: h });
      await wait(240);
      await capture("restored");
    }
  },
);
