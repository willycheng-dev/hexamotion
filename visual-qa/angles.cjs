const { run, live, save, snap } = require("./kit.cjs");
const assert = require("node:assert/strict");
const { mode } = require("./focus.cjs");
const scenes = [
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
// Observe stereo after the limiter. The instrument is a silent tap inside the
// isolated QA browser. No recording of applications or microphones.
function audioMeter() {
  const old = BaseAudioContext.prototype.createDynamicsCompressor;
  BaseAudioContext.prototype.createDynamicsCompressor = function () {
    const compressor = old.call(this);
    const splitter = this.createChannelSplitter(2);
    compressor.connect(splitter);
    const analysers = [0, 1].map((i) => {
      const a = this.createAnalyser();
      a.fftSize = 4096;
      splitter.connect(a, i);
      return a;
    });
    const block = new Float32Array(analysers[0].fftSize);
    window.signal = () => {
      const stereo = analysers.map((m) => {
        m.getFloatTimeDomainData(block);
        let peak = 0,
          mean = 0;
        for (const v of block) {
          peak = Math.max(peak, Math.abs(v));
          mean += v * v;
        }
        return { peak, rms: Math.sqrt(mean / block.length) };
      });
      return { state: this.state, rate: this.sampleRate, stereo };
    };
    return compressor;
  };
}
async function measure(p) {
  return p.evaluate(() => window.signal?.());
}
function geometry() {
  const problems = [];
  const visible = (node) =>
    node &&
    node.offsetWidth &&
    +getComputedStyle(node).opacity > 0.1 &&
    getComputedStyle(node).visibility !== "hidden";
  const check = (node) => {
    const r = node.getBoundingClientRect();
    const label = node.className || node.innerText;
    if (r.x < -0.1 || r.y < -0.1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
      problems.push([label, "viewport", r.toJSON()]);
    if (node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 2)
      problems.push([
        label,
        "overflow",
        node.clientWidth,
        node.scrollWidth,
        node.clientHeight,
        node.scrollHeight,
      ]);
    if (
      node.matches("button") &&
      !node.contains(document.elementFromPoint(r.x + r.width * 0.5, r.y + r.height * 0.5))
    )
      problems.push([label, "occluded"]);
  };
  const world = document.querySelector(".world-window"),
    panel = document.querySelector(".take-menu");
  const intersections = (a, b) => {
    if (!visible(a) || !visible(b)) return false;
    const r = a.getBoundingClientRect(),
      s = b.getBoundingClientRect();
    return (
      Math.min(r.right, s.right) > Math.max(r.left, s.left) + 0.5 &&
      Math.min(r.bottom, s.bottom) > Math.max(r.top, s.top) + 0.5
    );
  };
  if (!panel) {
    for (const e of world.querySelectorAll(
      ".world-channel,.shot-select,.world-cue,.world-broadcast,.gesture-values,.seismic-trace,.trace-braces",
    ))
      if (visible(e)) check(e);
    for (const key of [".world-cue", ".gesture-values", ".scene-notice", ".seismic-trace"]) {
      if (intersections(world.querySelector(key), world.querySelector(".world-channel")))
        problems.push([key, "intersects selector"]);
    }
  } else {
    for (const e of panel.querySelectorAll("button,.fly-body,.take-contact,.console-note"))
      if (visible(e)) check(e);
    for (const img of panel.querySelectorAll("img"))
      if (!img.naturalWidth) problems.push(["missing lens", img.src]);
    if (panel.scrollHeight > panel.clientHeight + 1 && innerWidth > 306 && innerHeight > 317)
      problems.push(["panel scroll", panel.clientHeight, panel.scrollHeight]);
  }
  const element = document.querySelector(".world-channel");
  return {
    problems,
    view: +element.dataset.camera,
    variant: +element.dataset.variant,
    tier: +document.querySelector(".world-webgl").dataset.tier,
  };
}
module.exports = { measure, geometry, audioMeter };
if (require.main === module)
  run(async (b, url) => {
    const sizes = [
      [1440, 900],
      [390, 844],
      [844, 390],
      [320, 480],
      [667, 375],
      [768, 1024],
      [1280, 800],
      [980, 688],
      [568, 320],
      [280, 601],
    ];
    const only = process.env.ONLY?.split(","),
      out = { checks: [], sounds: [], errors: [] };
    const runAll = process.env.ANGLES === "full";
    for (const [width, height] of sizes) {
      if (only && !only.includes(String(width))) continue;
      const desktop = width >= 980,
        key = "w" + width;
      const page = await b.newPage({
        viewport: { width, height },
        isMobile: !desktop,
        hasTouch: !desktop,
        deviceScaleFactor: process.env.DPR ? +process.env.DPR : 1,
      });
      await page.addInitScript(audioMeter);
      const p = page,
        loc = (s) => page.locator(s).first();
      let id =
        width === 390
          ? "driving"
          : [320, 280, 844, 980, 1440].includes(width)
            ? "vibration"
            : "seismic";
      const warn = (note) => out.errors.push([key, id, note]);
      p.on("pageerror", (e) => warn(e.message));
      p.on("console", (m) => {
        if (m.type() === "error") warn(m.text().slice(0, 200));
      });
      p.setDefaultTimeout(8000);
      const check = async (node, take = false) => {
        const result = await p.evaluate(geometry);
        const name = key + "-" + id + "-" + node;
        if (result.problems.length) warn([node, ...result.problems]);
        out.checks.push({ name, ...result });
        if (take || result.problems.length) await snap(p, name);
        return result;
      };
      async function sound(label, live) {
        const readings = [];
        for (let i = 0; i < 5; i++) {
          readings.push(await measure(p));
          await p.waitForTimeout(52);
        }
        if (!readings.some(Boolean)) throw Error("No audio context");
        const samples = readings.filter(Boolean);
        const rms = [0, 1].map((j) => Math.max(...samples.map((a) => a.stereo[j].rms)));
        const peak = Math.max(...samples.flatMap((a) => a.stereo.map((v) => v.peak)));
        out.sounds.push({
          key,
          id,
          label,
          rms,
          peak,
          state: samples[0].state,
          rate: samples[0].rate,
        });
        if (live && (rms.some((r) => !(r > 0.0001 && r < 0.65)) || !(peak > 0 && peak < 0.995)))
          warn(["audio", label, rms, peak]);
        if (!live && peak > 0.0002) warn(["audible", label, peak]);
      }
      const open = async (label, capture = false) => {
        await loc(".shot-select").click();
        await loc(".take-menu").waitFor();
        await p.evaluate(async () => {
          await Promise.all(
            [...document.querySelectorAll(".take-menu img")].map((e) => e.decode()),
          );
        });
        await p.waitForTimeout(276);
        await check("menu-" + label, capture);
      };
      const shot = async (i, v, label, save) => {
        await loc(v ? '[data-variant-choice="' + i + '"]' : '[data-shot="' + i + '"]').click();
        await loc(".take-menu").waitFor({ state: "hidden" });
        await p.waitForTimeout(331);
        const result = await check(label, save);
        assert.equal(v ? result.variant : result.view, i);
      };
      try {
        const lang = [844, 320, 1440, 280, 768, 568].includes(width) ? "en" : "zh-Hant";
        const all = width === 1440 && runAll;
        if (all) id = scenes[0];
        await p.goto(url + "?scene=" + id + "&lang=" + lang, { timeout: 65000 });
        await live(p, id);
        await p.waitForTimeout(460);
        const basis = await loc(".world-window canvas").elementHandle();
        for (const [j, name] of (all ? scenes : [id]).entries()) {
          id = name;
          if (j) {
            await loc(".photo-" + id).click();
            await live(p, id);
            await p.waitForFunction(() => scrollY < 2, null, { timeout: 6000 });
          }
          await p.waitForTimeout(342);
          const initial = await check("initial", all);
          assert.equal(initial.view + initial.variant, 0);
          await open("0", !all || id === "flight");
          await shot(1, false, "interior", all);
          await sound("interior", true);
          await open("1");
          await shot(1, true, "second", true);
          await sound("second", true);
          if (all) {
            await open("2");
            await shot(2, false, "detail", true);
            await open("3");
            await shot(3, false, "other", true);
            await open("4");
            await shot(0, false, "alternate", true);
          } else {
            await mode(p, "study");
            await check("study", true);
            await open("study");
            await shot(2, false, "inspect", true);
            await mode(p, "immerse");
            await open("immerse");
            await shot(3, false, "large", true);
            await loc(".focus-pause").click();
            await loc(".world-broadcast.held").waitFor({ state: "attached" });
            await open("paused");
            await shot(0, false, "paused", false);
            await sound("paused", false);
            await loc(".focus-pause").click();
            await loc(".focus-return").click();
            await p.waitForTimeout(555);
            await live(p, id);
          }
          const area = await loc(".world-window").boundingBox();
          const x = area.x + 0.4 * area.width,
            y = area.y + 0.53 * area.height;
          await p.mouse.move(x, y);
          await p.mouse.down();
          await p.mouse.move(x + area.width * 0.22, y - area.height * 0.24, { steps: 12 });
          await p.waitForTimeout(195);
          await p.mouse.up();
          await p.waitForTimeout(523);
          assert.equal(await loc(".world-channel").getAttribute("data-variant"), "1");
          const commands = await p
            .locator(".command-reading")
            .evaluateAll((nodes) => nodes.map((n) => +n.dataset.value));
          assert(
            commands.some((v) => Math.abs(v) > 0.1),
            "drag command lost",
          );
          assert(await basis.evaluate((el) => el.isConnected), "canvas recreated");
          if (!all || id === "marine" || id === "photonics") {
            const mute = loc("[data-sound-toggle]:visible");
            await mute.click();
            await p.waitForTimeout(684);
            await sound("mute", false);
            await mute.click();
            await p.waitForTimeout(417);
            await sound("unmute", true);
            const stop = loc(".m-stop:visible,.estop:visible");
            await stop.click();
            await p.waitForTimeout(639);
            await sound("brake", false);
            await stop.click();
            await p.waitForTimeout(441);
            await sound("resumed", true);
            assert.equal(await loc(".world-channel").getAttribute("data-variant"), "1");
          }
          save("angles", out);
        }
      } catch (e) {
        warn(String(e).slice(0, 600));
        await snap(p, key + "-error").catch(() => {});
      } finally {
        await p.close();
        save("angles", out);
      }
    }
    console.log(
      out.checks.length +
        " states / " +
        out.sounds.length +
        " audio / " +
        out.errors.length +
        " errors",
    );
    console.log(JSON.stringify(out.errors.slice(0, 4)).slice(0, 1700));
    assert.equal(out.errors.length, 0);
  });
