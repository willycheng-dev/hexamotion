// Real UI round trips between the world, its telemetry, and the manual rig.
// Do not inject a Simulation or synthesize React handlers. Pointer events go
// through Chrome so hit testing, capture and the OS gesture guards are tested.
const assert = require("node:assert/strict");
const { journey } = require("./journey.cjs");
const { live } = require("./kit.cjs");
const { inspectStudio } = require("./studio-fit.cjs");
const { inspectWindow } = require("./lab-windows.cjs");
const want = (id) => !process.env.FLOWS || process.env.FLOWS.split(",").includes(id);

function inspectFlyout() {
  const win = document.querySelector(".console-fly"),
    issues = [],
    cells = {};
  if (!win) return { issues: [["missing", "flyout"]] };
  const rect = (e) => e.getBoundingClientRect(),
    d = (r) => [r.x, r.y, r.width, r.height].map(Math.round);
  const wall = rect(win);
  cells.flyout = d(wall);
  if (
    wall.x < -1 ||
    wall.y < -1 ||
    wall.right > innerWidth + 0.5 ||
    wall.bottom > innerHeight + 0.5
  )
    issues.push(["window", "outside", d(wall)]);
  const body = win.querySelector(".fly-body"),
    q = rect(body);
  cells.body = d(q);
  if (q.height < 46 || body.scrollWidth > body.clientWidth + 1)
    issues.push(["body", "size", body.scrollWidth, d(q)]);
  const tracked = [];
  for (const e of win.querySelectorAll(
    "button,a,header>strong,p,.ai-optic,.ai-reading strong,.ai-reading>span,.sb-detail",
  )) {
    const r = rect(e);
    if (!r.width || !r.height) continue;
    const n = e.className || e.textContent.slice(0, 12);
    if (e.scrollWidth > e.clientWidth + 2 || r.left < wall.left - 1 || r.right > wall.right + 1)
      issues.push(["overflow", n, d(r)]);
    for (const [j, k] of tracked) {
      if (k.contains(e) || e.contains(k) || k.closest("header") !== e.closest("header")) continue;
      if (
        Math.min(r.right, j.right) - Math.max(r.left, j.left) > 1.2 &&
        Math.min(r.bottom, j.bottom) - Math.max(r.top, j.top) > 1.2
      )
        issues.push(["overlap", n, k.className]);
    }
    tracked.push([r, e]);
  }
  const stop = [...document.querySelectorAll(".fly-stop,.m-stop,.rig-stop,.mast .estop")].find(
    (e) => {
      const r = rect(e);
      return (
        r.width &&
        r.height &&
        !e.closest("[inert]") &&
        e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      );
    },
  );
  if (!stop) issues.push(["missing", "emergency stop"]);
  return { issues, cells };
}
const guide = ".console-sheet[open]",
  zoom = "[data-zoom-rig]",
  canvas = ".studio .webgl canvas";
const source = ".cs-telemetry",
  ruler = ".cs-ruler",
  field = ruler + " input[type=number]";
const plus = ruler + ' [data-step="1"]',
  range = ruler + " input[type=range]";
function readStatus() {
  const q = (k) => document.querySelector(k),
    arr = (k) => [...document.querySelectorAll(k)];
  return {
    stage: q(".studio").dataset,
    arms: arr(".act-rows [data-rod] b").map((e) => parseFloat(e.textContent)),
    drive: arr(".axis-digits").map((e) => +e.getAttribute("aria-valuenow")),
    bank: arr(".cs-leg-bank button b").map((e) => parseFloat(e.textContent)),
    actual: arr(".cs-rod-values dd").map((e) => parseFloat(e.textContent)),
    active: q(".cs-rod [aria-pressed=true][data-actuator]")?.dataset.actuator,
    target: q(".cs-ruler input[type=number]")?.valueAsNumber,
    channel: q(".scope-channel")?.textContent,
    samples: Number(q(".cs-scope .scope")?.dataset.samples || 0),
    stick: arr(".command-reading").map((e) => +e.dataset.value),
    holding: q(".cs-transport")?.dataset.hold,
    stamp: q(".simtime")?.dataset.time,
    clock: q(".simtime").textContent,
  };
}
journey(
  "studio-flow",
  async (ctx) => {
    const {
      p,
      log,
      wait,
      loc,
      box,
      tap,
      xy,
      drag,
      enter,
      move,
      down,
      up,
      capture,
      download,
      visible,
      touch,
    } = ctx;
    await live(p, "marine");
    await wait(520);
    const rig = await loc(canvas).elementHandle(),
      world = await loc(".world-webgl canvas").elementHandle();
    const sameRig = () =>
      p.evaluate((c) => document.querySelector(".studio .webgl canvas") === c, rig);
    const compact = (await loc(".studio").getAttribute("data-compact")) === "true";
    const docState = () => p.evaluate(readStatus);
    const shot = async (k, check = inspectStudio, sleep = 166) => {
      await capture(k, { check, sleep });
      const details = await docState();
      Object.assign(log.steps.at(-1), details);
      log.dump();
      return details;
    };
    const sheet = (id, t) => shot(id, inspectWindow, t);
    const ready = (k) => loc(k).waitFor({ state: "visible", timeout: 12000 });
    const closed = async (k = "dialog[open]") => {
      await loc(k).waitFor({ state: "hidden" });
      await wait(95);
    };
    const exit = async () => {
      await tap(".sheet-heading .icon-btn");
      await closed();
    };
    const esc = async () => {
      await p.keyboard.press("Escape");
      await wait(120);
    };
    const press = async (k, b) =>
      assert.equal(await loc(k).getAttribute("aria-pressed"), String(b), k);
    const dock = (k) => ".studio>.mobile-dock button:nth-child(" + k + ")";
    const tools = async () => {
      await tap(compact ? dock(4) : ".mast-nav button:nth-child(2)", 186);
      await ready(guide + " .cs-toolkit");
    };
    const run = async (key) => {
      await tools();
      await tap('[data-machine="' + key + '"]');
      if (key === "telemetry") await ready(guide + " .cs-telemetry");
      else await closed();
    };
    const telemetry = async () => {
      if (compact) await tap(dock(3));
      else if (await visible(".mast-right .engine-status")) await tap(".mast-right .engine-status");
      else await run("telemetry");
      await ready(source);
      await wait(215);
    };
    const inspect = async (j) => {
      if (!(await visible(".cs-leg-bank button"))) await tap("[data-bank=legs]");
      const stop = await loc(".sheet-stop").elementHandle();
      const [x, y] = await xy(".sheet-stop");
      await tap('.cs-leg-bank [data-rod="' + j + '"]', 156);
      await ready(".cs-rod");
      assert(
        await p.evaluate((el) => el === document.querySelector(".sheet-stop"), stop),
        "dialog rebuilt during drilldown",
      );
      const [sx, sy] = await xy(".sheet-stop");
      assert(
        Math.abs(sx - x) < 1 && Math.abs(sy - y) < 1,
        "E-stop moved between overview and drilldown: " + [sx - x, sy - y],
      );
    };
    const choose = async (key) => {
      await tools();
      if (!(await visible(".cs-lenses .rig-cameras"))) await tap("[data-shelf-pick=lenses]");
      await tap(".cs-lenses [data-angle=" + key + "]");
      await closed();
      await loc("[data-angle-current=" + key + "]").waitFor({ state: "attached" });
    };
    const photo = async (k, id) => {
      const saved = await download(k, id);
      assert.match(saved.name, /\.png$/i);
      assert(saved.bytes.length > 3000 && saved.bytes.toString("latin1", 1, 4) === "PNG");
      const file = log.files.at(-1);
      file.width = saved.bytes.readUInt32BE(16);
      file.height = saved.bytes.readUInt32BE(20);
      assert(file.width > 100 && file.height > 75);
      if (id.startsWith("manual")) {
        assert(Math.max(file.width, file.height) >= 1260, "small sensor print");
        const r = await box(canvas);
        assert(
          Math.abs(r.width / r.height - file.width / file.height) < 0.025,
          "print aspect differs from screen",
        );
      }
    };
    const openAbout = async () => {
      await tap(compact ? ".sb-phone" : ".sb-info");
      await ready(".sb-description");
    };
    if (want("brief")) {
      await shot("live");
      await openAbout();
      await shot("principles", inspectFlyout);
      await tap(".sb-credits");
      await ready('.station-reference[data-kind="credits:marine"] .ref-credit');
      await tap(".ref-close");
      await closed(".station-reference");
      await closed(".sb-description");
      await live(p);
      assert(await p.evaluate((c) => document.querySelector(".world-webgl canvas") === c, world));
      await shot("reading-return");
      await drag(".world-window", [0.45, 0.55], [0.64, 0.34], 8, 21);
      const manual = await shot("command");
      assert(manual.stick.some((v) => Math.abs(v) > 8));
      await tap(".precision-toggle");
      const wave = ".instrument-zone[data-control-part=crest]";
      await drag(wave, [0.38, 0.48], [0.39, 0.21], 6, 24, true);
      await shot("fine-contact", inspectStudio, 105);
      // A two-contact fine adjustment followed by a deliberate tap on Reset.
      if (touch) {
        const a = await xy(wave, 0.39, 0.21),
          zero = await xy(".precision-zero");
        await ctx.event("touchStart", a, zero);
        await wait(90);
        await ctx.event("touchEnd", a);
        await wait(80);
        await up();
        // Chrome intentionally omits the click on a secondary contact.
      } else await up();
      await tap(".precision-zero");
      await tap(".precision-toggle");
      const zero = await shot("precision-reset");
      assert.deepEqual(zero.stick, [0, 0]);
      await tools();
      await sheet("tools-live");
      await photo("[data-machine=capture]", "pair");
      await closed();
    }
    if (want("wide")) {
      await run("size");
      await ready(".viewer.expanded .rig-stop");
      await shot("expanded", inspectStudio, 410);
      assert(await loc(".station-topbar").evaluate((e) => e.inert));
      for (let k = 0; k < 9; k++) {
        await p.keyboard.press("Tab");
        assert(
          await p.evaluate(
            () =>
              document.activeElement === document.body ||
              !!document.activeElement?.closest(".viewer.expanded"),
          ),
          "focus escaped",
        );
      }
      await tap(".viewer .select-cam");
      await shot("gallery", inspectFlyout);
      await esc();
      await closed(".rig-gallery");
      assert(await visible(".viewer.expanded"));
      await tap(".viewer .select-cam");
      await tap(".rig-gallery [data-angle=top]");
      await shot("top", inspectStudio, 900);
      await tap(".rig-stop");
      await press(".rig-stop", true);
      await p.keyboard.press("e");
      await press(".rig-stop", true);
      await shot("wide-brake");
      await tap(".rig-stop");
      await press(".rig-stop", false);
      await tap(".viewer .select-cam");
      await tap(".rig-gallery [data-angle=orbit]");
      await esc();
      await closed(".viewer.expanded");
      assert(await loc(".station-topbar").evaluate((e) => !e.inert));
      await shot("wide-return");
    }
    if (want("scope")) {
      await telemetry();
      const liveBand = await sheet("telemetry");
      await tap("[data-time-toggle]");
      const paused = await sheet("telemetry-paused");
      assert.equal(paused.holding, "true");
      assert.equal(paused.stamp, (await sheet("telemetry-verify", 410)).stamp);
      assert(paused.samples > 5 && paused.samples >= liveBand.samples);
      for (let index = 0; index < 6; index++)
        assert(
          Math.abs(paused.arms[index] - paused.bank[index]) < 0.101,
          "actuator display mismatch",
        );
      for (const axis of ["surge", "sway", "heave", "roll", "pitch", "yaw"]) {
        const key = source + " [data-axis=" + axis + "]";
        await tap(key);
        await press(key, true);
      }
      await tap(".scope-size");
      await ready(source + "[data-full=true]");
      await tap(".scope-freeze");
      await sheet("scope-hold");
      const chart = ".scope-plot canvas";
      await tap("[data-mark=a]");
      await loc(chart).press("Home");
      assert.equal(await loc(chart).getAttribute("aria-valuenow"), "0");
      await tap("[data-mark=b]");
      await loc(chart).press("End");
      assert.equal(
        await loc(chart).getAttribute("aria-valuenow"),
        await loc(chart).getAttribute("aria-valuemax"),
      );
      await sheet("scope-range");
      await tap(".scope-channel");
      await tap('[data-probe="3"]');
      await sheet("probe");
      await tap(".scope-config-key");
      await sheet("probe-options", 225);
      const csv = await download("[data-save=values]", "probe");
      assert(csv.bytes.toString("utf8").trim().split(/\r?\n/).length >= 5);
      await tap(".scope-config-key");
      await photo("[data-save=scope]", "scope");
      await tap(".scope-size");
      await tap("[data-time-toggle]");
      assert.equal((await sheet("telemetry-resume", 350)).holding, "false");
      await inspect(3);
      await sheet("protected");
      assert(await visible(".cs-rod[data-readonly=true]"));
      assert(!(await visible(field)));
      if (await visible(".cs-rod-signal")) {
        await tap(".cs-rod-signal");
        await ready(source);
        assert.match((await sheet("signal-hop")).channel, /A04/);
      } else if (await visible("[data-overview]")) {
        await tap("[data-overview]");
        await ready(source);
      } else {
        await exit();
        await telemetry();
      }
      await exit();
    }
    if (want("drawer")) {
      await tools();
      const hdr = ".sheet-heading>div";
      if (compact && touch) {
        const [sx, sy] = await xy(hdr, 0.26, 0.51);
        await down(sx, sy);
        await move(sx, sy + 13);
        await wait(151);
        await up();
        await wait(420);
        await sheet("short-pull");
        assert(await visible(guide));
        const side = ctx.w > ctx.h;
        await down(sx, sy);
        for (let n = 0; n < 8; n++) {
          await move(sx + (side ? n * 14 : 0), sy + (side ? 0 : n * 14));
          await wait(15);
        }
        await up();
        await closed();
      } else {
        await esc();
        await closed();
      }
      assert(await sameRig());
      await shot("drawer-return");
    }
    if (compact) {
      await openAbout();
      await tap(".sb-exit");
      await closed(".sb-description");
    } else await tap(".sb-leave");
    await ready(".studio[data-manual=true] .gesture-disc");
    await shot("manual", inspectStudio, 760);
    assert(await sameRig());
    if (want("legs")) {
      await telemetry();
      await inspect(0);
      await ready(field);
      const before = await sheet("caliper");
      assert.equal(before.active, "0");
      assert(before.target > 300 && before.target < 600);
      for (const j of [1, 2, 3, 4, 5, 0]) {
        const key = '[data-actuator="' + j + '"]';
        await tap(key);
        await press(key, true);
        assert.equal((await docState()).active, String(j));
      }
      await enter(field, 900);
      assert(await visible(".cs-ruler [data-limit=true]"));
      const refused = await sheet("rejected");
      assert.equal(refused.target, before.target);
      await enter(field, String(before.target + 6));
      const commanded = await sheet("settled", 1140);
      assert(
        Math.abs(commanded.actual[0] - before.target - 6) < 0.25,
        JSON.stringify(commanded.actual),
      );
      const initial = commanded.target;
      await down(...(await xy(plus)));
      await wait(745);
      await up();
      await wait(100);
      const raised = await sheet("held-key");
      assert(raised.target >= initial + 1.5, "long hold did not repeat");
      await wait(220);
      assert.equal((await docState()).target, raised.target);
      await tap("[data-rod-home]");
      await wait(1140);
      const zero = (await docState()).target;
      assert(Math.abs(zero - before.target) < 0.03);
      await drag(range, [0.49, 0.51], [0.62, 0.51], 7, 17, true);
      const slide = await sheet("slide-held", 55);
      assert(Math.abs(slide.target - zero) > 0.6, JSON.stringify([zero, slide.target]));
      // Engage the stop while the slider is held. Release cannot send another input.
      if (touch) {
        const a = await xy(range, 0.62, 0.51),
          stop = await xy(".sheet-stop");
        await ctx.event("touchStart", a, stop);
        await wait(80);
        await ctx.event("touchEnd", a);
      } else await p.keyboard.press("e");
      await up();
      await wait(115);
      await press(".sheet-stop", true);
      assert(await loc(field).isDisabled());
      const stopped = await sheet("stopped");
      await p.keyboard.press("e");
      await press(".sheet-stop", true);
      await tap(".sheet-stop");
      await press(".sheet-stop", false);
      const released = await sheet("released");
      assert.equal(stopped.target, released.target);
      assert.deepEqual(stopped.drive, released.drive);
      assert(!(await loc(field).isDisabled()));
      await enter(field, zero);
      await tap(".leg-drawing header button");
      await closed();
      await ready(".rig-tools[data-mode=joint]");
      await shot("inspect-joint", inspectStudio, 845);
      await tap(".rig-inline button");
      await ready(".rig-tools[data-mode=off]");
      await shot("exit-joint", inspectStudio, 745);
      await tap(".disc-caption button");
      await wait(1040);
    }
    if (want("controls")) {
      await choose("top");
      await shot("manual-top", inspectStudio, 960);
      await run("throw");
      await ready(".stage.throw");
      await wait(220);
      await drag(canvas, [0.5, 0.5], [0.54, 0.51], 6, 30, true);
      await shot("launch-target");
      await up();
      await closed(".stage.throw");
      await tools();
      await sheet("with-ball");
      assert.equal(await loc("[data-machine=clear] em").textContent(), "1");
      await tap("[data-machine=auto]");
      await closed();
      await wait(490);
      await tools();
      await press("[data-machine=auto]", true);
      await tap("[data-machine=auto]");
      await closed();
      await run("clear");
      await tools();
      assert(await loc("[data-machine=clear]").isDisabled());
      await tap("[data-machine=push]");
      await closed();
      await drag(canvas, [0.48, 0.47], [0.55, 0.63], 6, 22, true);
      await shot("impulse");
      await up();
      await run("orbit");
      await run("xray");
      await shot("xray", inspectStudio, 795);
      await tools();
      await press("[data-machine=xray]", true);
      await tap("[data-machine=xray]");
      await closed();
      await run("explode");
      const exploded = await shot("explode", inspectStudio, 875);
      await tools();
      await press("[data-machine=explode]", true);
      assert(await loc("[data-machine=auto]").isDisabled());
      assert.equal((await sheet("exploded-lock")).clock, exploded.clock);
      await tap("[data-machine=explode]");
      await closed();
      await run("size");
      await ready(".viewer.expanded");
      await wait(762);
      await photo(".viewer [data-capture-rig]", "manual-expanded");
      await tap(zoom);
      await closed(".viewer.expanded");
      await shot("manual-restore");
      await tools();
      await photo("[data-machine=capture]", "manual");
      await closed();
    }
    assert(await sameRig());
    await shot("complete", inspectStudio, 240);
  },
  { panel: "&scene=marine", ready: ".studio .webgl canvas" },
);
