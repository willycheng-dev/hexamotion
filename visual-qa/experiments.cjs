// Manipulate the actual editor, routes and see the real GPU viewport return.
// Export, parse, re-import and replay a take including physical body state.
const assert = require("node:assert/strict");
const { journey } = require("./journey.cjs");
const { inspectWindow } = require("./lab-windows.cjs");
const has = (k) => !process.env.FLOWS || process.env.FLOWS.split(",").includes(k);
journey(
  "experiments",
  async ({
    p,
    loc,
    visible,
    wait,
    tap,
    drag,
    enter,
    status,
    until,
    action,
    capture,
    close,
    download,
    tab,
  }) => {
    const section = (key) => tap('.ee-dialog [data-tab="' + key + '"]', 120);
    const pick = (key) => tap('.ee-dialog [data-pick="' + key + '"]', 115);
    const snap = (key, sleep = 170) => capture(key, { sleep, check: inspectWindow });
    const after = async (key) => {
      await loc(".ee-dialog").waitFor({ state: "detached" });
      await loc(".ee-stage .hx-holder canvas").waitFor();
      return capture(key, { sleep: 250 });
    };
    const experiments = async (k) => {
      await action("experiments");
      await loc(".ee-dialog").waitFor();
      if (!(await visible('[data-tab="' + k + '"][aria-pressed=true]'))) await section(k);
      if (k !== "frequency") await loc(".lab-camera canvas").waitFor();
    };
    const home = async () => {
      if (await visible("[data-op=home]")) return tap("[data-op=home]");
      await tab("pose");
      await tap(".ee-axis-mini .ee-icon:visible,.ee-axis-bottom .hx-key:visible");
    };
    const drop = async () => {
      if (await visible("[data-op=drop]")) return tap("[data-op=drop]");
      await tab("launch");
      await tap("[data-cast=execute]");
      await tab("pose");
    };
    const brake = async (v) => {
      await tap(".ee-dialog .hx-brake");
      await until("brake", v);
    };
    if (has("trial")) {
      await tab("launch");
      await until("flight", true);
      await experiments("scenarios");
      await until("flight", false);
      const key = ".trial-time time",
        clock = async () => parseFloat(await loc(key).innerText());
      await tap("[data-case-action=restart]", 300);
      const first = await clock();
      await drag(".lab-camera canvas", [0.54, 0.48], [0.8, 0.54]);
      await tap("[data-case-action=pause]", 220);
      const paused = await clock();
      assert(paused > first);
      const locked = (await snap("trial-hold", 405)).pose;
      assert.equal(await clock(), paused, "pause held");
      for (const [family, names] of [
        ["travel", ["basic", "dance", "tracking", "singularity"]],
        ["interlock", ["failure", "estop"]],
        ["response", ["recovery", "disturbance", "drop", "sea"]],
      ]) {
        await pick(family);
        for (const name of names) {
          await tap('[data-trial-name="' + name + '"]');
          await tap("[data-case-action=restart]");
          const preview = await snap("trial-" + name, 280);
          assert.deepEqual(preview.pose, locked);
          assert.equal(await loc(".trial-room").getAttribute("data-case"), name);
        }
      }
      await brake(true);
      assert(await loc("[data-case-action=apply]").isDisabled());
      await brake(false);
      await tap("[data-case-action=apply]");
      await until("action", "sea");
      const applied = await after("sea-apply");
      assert.equal(applied.flight, "true");
      await home();
      await tab("pose");
    }
    if (has("edit")) {
      await experiments("trajectory");
      const use = (k) => tap('[data-cut-action="' + k + '"]', 125);
      const op = async (k) => {
        await tap(".cut-add", 180);
        await tap('[data-cut-op="' + k + '"]', 130);
      };
      const data = async () => loc(".motion-cuts").evaluate((el) => ({ ...el.dataset }));
      await use("save");
      assert.equal((await data()).frames, "1");
      await op("example");
      assert.equal((await data()).frames, "4");
      await op("duplicate");
      assert.equal((await data()).frames, "5");
      await op("delete");
      assert.equal((await data()).frames, "4");
      await op("undo");
      assert.equal((await data()).frames, "5");
      await use("next");
      const edit = async (axis, val) => {
        const field = '[data-frame-axis="' + axis + '"] input[type=number]';
        await enter(field, val);
        assert.equal(+(await loc(field).inputValue()), val);
      };
      await edit("heave", 28);
      await edit("surge", 15);
      await snap("translate");
      await pick("rotate");
      await edit("yaw", 3);
      await edit("roll", 4);
      await snap("key-angle");
      await pick("time");
      await pick("mirror");
      await enter(".cut-clock input[type=number]", 1.2);
      await snap("edited-clock");
      await use("preview");
      const before = +(await data()).time;
      await snap("cut-live", 470);
      assert(+(await data()).time > before);
      await drag(".cut-rail input", [0.2, 0.5], [0.75, 0.48]);
      await snap("seek-key");
      assert.equal((await data()).playing, "false");
      assert(+(await data()).time > 8);
      await pick("once");
      await use("run");
      await until("action", "trajectory");
      const a = await after("trajectory");
      assert(Math.abs(a.target[0]) > 1e-6);
      await home();
    }
    if (has("script")) {
      await experiments("script");
      const text = loc(".program-pad textarea"),
        run = (k) => tap('[data-program-action="' + k + '"]', 85);
      const blocked = () => loc("[data-program-action=run]").isDisabled();
      await text.fill("# trial\nhome\npose y 90deg");
      await snap("bad-script");
      assert(await blocked());
      assert.equal(await loc(".program-room").getAttribute("data-line"), "3");
      const comment = "# <b>&</b> " + "frame ".repeat(30),
        code =
          "pose x 12mm\n" +
          "wait 60\n".repeat(25) +
          comment +
          "\npose pitch 4deg\nwait 600\nball.spawn\ncenter on";
      await text.fill(code);
      await text.press("Control+End");
      await text.press("ArrowUp");
      await text.press("ArrowUp");
      await text.press("ArrowUp");
      await text.press("ArrowUp");
      await text.press("End");
      await snap("caret", 180);
      const m = await text.evaluate((t) => {
        const el = (s) => t.parentNode.querySelector(s),
          ink = el(".program-ink"),
          nums = el(".program-gutter");
        return [
          t.scrollTop,
          ink.scrollTop,
          nums.scrollTop,
          t.scrollLeft,
          ink.scrollLeft,
          ink.querySelector("b") !== null,
          ink.querySelector("[data-token=note]").textContent,
        ];
      });
      assert(m[0] > 0 && m[3] > 0);
      assert.equal(m[1], m[0]);
      assert.equal(m[2], m[0]);
      assert.equal(m[3], m[4]);
      assert.equal(m[5], false);
      assert.equal(m[6], comment);
      assert.equal(
        (await download("[data-program-action=save]", "program")).bytes.toString(),
        code,
      );
      await run("run");
      await snap("run-script", 360);
      assert(await text.evaluate((el) => el.readOnly));
      await loc("[data-program=done]").waitFor({ timeout: 12000 });
      const result = await snap("complete");
      assert.equal(result.action, "center");
      assert(+result.count >= 1);
      await text.fill("wait 3800\nestop");
      await text.press("Control+Enter");
      await run("stop");
      await loc("[data-program=stopped]").waitFor();
      await tap(".program-presets");
      await tap('[data-program-example="1"]');
      await tap(".program-insert");
      await tap("[data-insert=reset]");
      assert((await text.inputValue()).split("\n").includes("reset"));
      await text.fill("home\nwait 6000\nestop");
      await run("run");
      await brake(true);
      await snap("script-brake");
      assert.equal(await loc(".program-room").getAttribute("data-program"), "stopped");
      await brake(false);
      await text.fill("wait 1000\nestop");
      await run("run");
      await section("records");
      await wait(1300);
      assert.equal((await status()).brake, "false", "leaving the editor aborts queued commands");
      await close();
      await after("restored");
    }
    if (has("archive")) {
      await home();
      await drop();
      await experiments("records");
      const tape = (k) => '[data-tape="' + k + '"]';
      await tap(tape("toggle"));
      await until("recording", true);
      await snap("take", 930);
      await tap(tape("toggle"));
      await until("recording", false);
      await tap(tape("play"));
      await until("review", true);
      await snap("play");
      const f = ".archive-film .hx-track input";
      await drag(f, [0.25, 0.5], [0.55, 0.5]);
      await loc(f).press("Home");
      await wait(90);
      assert.equal(+(await loc(f).inputValue()), 0);
      await tap(".archive-film .hx-review button:nth-child(3)");
      assert.equal(+(await loc(f).inputValue()), 1);
      await snap("step-record");
      await tap(".archive-film .hx-return");
      await tap(tape("recent"));
      await until("review", true);
      await snap("recent");
      await tap(".archive-film .hx-return");
      await until("review", false);
      await pick("files");
      await tap(tape("save"));
      await loc("[data-file-ok=true]").waitFor();
      const file = await download(tape("json"), "rig"),
        json = JSON.parse(file.bytes);
      assert.equal(json.format, "StewartLab");
      assert(json.recording.length >= 8);
      assert(json.recording.some((f) => f.objects.length > 0));
      assert((await download(tape("csv"), "data")).bytes.toString().trim().split("\n").length >= 3);
      const input = loc(".archive-files input[type=file]");
      await input.setInputFiles({
        name: "bad.json",
        mimeType: "application/json",
        buffer: Buffer.from("}"),
      });
      await loc("[data-file-ok=false]").waitFor();
      await snap("bad-json");
      await input.setInputFiles(file.dest);
      await loc("[data-file-ok=true]").waitFor();
      await snap("imported");
      await tap(tape("restore"));
      await snap("preset");
      const saved = JSON.parse((await download(tape("json"), "restored")).bytes);
      assert.equal(json.recording.length, saved.recording.length);
      assert.deepEqual(json.recording.at(-1).pose, saved.recording.at(-1).pose);
      await pick("events");
      await snap("events");
      assert((await download(tape("log"), "events")).bytes.length > 10);
      await close();
      await after("archived");
    }
    if (has("sweep")) {
      await experiments("frequency");
      await tap("[data-study=start]");
      await loc(".lab-sweep[data-job=ready]").waitFor({ timeout: 120000 });
      assert.equal(await loc(".lab-sweep").getAttribute("data-via"), "worker");
      await pick("phase");
      await snap("phase");
      const saved = JSON.parse((await download("[data-dump=study]", "tones")).bytes);
      assert.equal(saved.tones.length, 7);
      assert(
        saved.tones.every(
          (t, i) =>
            t.valid &&
            Number.isFinite(t.gain) &&
            Number.isFinite(t.phase) &&
            (!i || t.frequency > saved.tones[i - 1].frequency),
        ),
      );
      await close();
      await after("tested");
    }
    if (has("guide")) {
      const guide = async () => {
        await tap(".bench-aux");
        await tap("[data-window-link=help]");
        await loc(".lab-camera canvas").waitFor();
      };
      await guide();
      await tap("[data-demo=next]");
      await tap("[data-demo-pause]");
      await snap("lesson-two");
      await tap("[data-demo=apply]");
      await until("command", "actuators");
      await after("from-lesson");
      assert(await visible("[data-pane=actuators]"));
      await guide();
      await tap("[data-lesson=controller]");
      await tap("[data-demo=apply]");
      await loc("[data-window=controller]").waitFor();
      await snap("from-help");
      await close();
      await after("end");
    }
  },
);
