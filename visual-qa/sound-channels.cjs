// Continuous, local Web Audio measurements through a silent parallel graph.
// Only the production compressor's own output is sampled. This code never
// records the system mixer, microphone, or another tab.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const { run, out, save, live } = require("./kit.cjs");
const all =
  "flight,driving,marine,seismic,optics,docking,rail,cinema,camera,balance,machining,vibration,photonics".split(
    ",",
  );
const selected = process.env.START ? process.env.START.split(",") : all;
const screens = (process.env.ONLY || "1440x900,390x844").split(",");
const collect = process.env.QA_WAV === "1";
function probe() {
  class Capture extends AudioWorkletProcessor {
    constructor() {
      super();
      this.l = new Float32Array(4096);
      this.r = new Float32Array(4096);
      this.k = 0;
      this.due = 0;
      this.changes = [];
    }
    process(inputs) {
      // Outputs remain silent. Transfer in large blocks to limit overhead.
      const data = inputs[0];
      const stamp = currentFrame;
      if (this.due && stamp !== this.due) this.changes.push([this.due, stamp, data.length]);
      this.due = stamp + (data[0]?.length || 128);
      if (data.length < 1) {
        this.changes.push([stamp, this.due, 0]);
        return true;
      }
      const left = data[0],
        right = data[1] || data[0];
      if (this.k === 0) this.start = stamp;
      this.l.set(left, this.k);
      this.r.set(right, this.k);
      this.k += left.length;
      if (this.k === this.l.length) {
        this.port.postMessage(
          [this.start, this.l, this.r, data.length, this.changes],
          [this.l.buffer, this.r.buffer],
        );
        this.l = new Float32Array(4096);
        this.r = new Float32Array(4096);
        this.k = 0;
        this.changes = [];
      }
      return true;
    }
  }
  registerProcessor("hx-qa-stereo", Capture);
}
function arm(source) {
  const native = BaseAudioContext.prototype.createDynamicsCompressor;
  const observe = (window.qaSound = { armed: false, rate: 0, blocks: [], marks: [], count: 0 });
  BaseAudioContext.prototype.createDynamicsCompressor = function () {
    const compressor = native.call(this);
    if (!(this instanceof AudioContext)) return compressor;
    observe.count++;
    if (observe.tapping) return compressor;
    observe.tapping = true;
    observe.clock = () => [this.state, this.currentTime];
    // Installing a worklet changes the rendering thread of the entire
    // AudioContext. Attach only after the real output graph has settled.
    observe.attach = async () => {
      const link = URL.createObjectURL(
        new Blob(["(" + source + ")()"], { type: "text/javascript" }),
      );
      await this.audioWorklet
        .addModule(link)
        .then(() => {
          const node = new AudioWorkletNode(this, "hx-qa-stereo", {
            numberOfInputs: 1,
            numberOfOutputs: 0,
          });
          node.port.onmessage = (event) => observe.blocks.push(event.data);
          compressor.connect(node);
          observe.monitor = node;
          observe.armed = true;
          observe.rate = this.sampleRate;
          observe.mark = (name) =>
            observe.marks.push([name, Math.round(this.currentTime * this.sampleRate), this.state]);
        })
        .catch((e) => (observe.error = e.message))
        .finally(() => URL.revokeObjectURL(link));
    };
    return compressor;
  };
}
function processSound(collect) {
  const { marks, blocks, rate, count } = window.qaSound;
  // Exclude partial initialization packets before the idle marker. Chromium
  // may reset the graph clock when the audio device is first attached.
  const at = blocks.findLastIndex((b) => b[0] <= marks[0][1]);
  if (at < 0) throw Error("Audio capture began after the first marker");
  const active = blocks.slice(at);
  const size = active.reduce((n, b) => n + b[1].length, 0);
  const left = new Float32Array(size),
    right = new Float32Array(size);
  let cursor = 0,
    base = active[0][0],
    breaks = 0,
    mono = 0;
  const changes = blocks.flatMap((b) => b[4] || []);
  const align = [];
  for (const [start, l, r, n] of active) {
    const expected = base + cursor + (align.at(-1)?.[2] ?? 0);
    if (start !== expected) align.push([expected, start, start - base - cursor]);
    if (n !== 2) mono++;
    left.set(l, cursor);
    right.set(r, cursor);
    cursor += l.length;
  }
  function measure(begin, end) {
    const start = Math.max(0, begin - base),
      stop = Math.min(size, end - base);
    const n = stop - start;
    if (n < rate * 0.25) throw Error("Too few PCM samples for a state: " + n);
    let l2 = 0,
      r2 = 0,
      mix = 0,
      delta = 0,
      peak = 0,
      bias = 0,
      step = 0,
      d2 = 0;
    for (let i = start; i < stop; i++) {
      let l = left[i],
        r = right[i];
      if (!Number.isFinite(l) || !Number.isFinite(r)) throw Error("Non-finite audio");
      l2 += l * l;
      r2 += r * r;
      mix += (l + r) * (l + r);
      delta += (l - r) * (l - r);
      peak = Math.max(peak, Math.abs(l), Math.abs(r));
      bias += l + r;
      if (i > 0) {
        step = Math.max(step, Math.abs(l - left[i - 1]), Math.abs(r - right[i - 1]));
        d2 += (l - left[i - 1]) ** 2 + (r - right[i - 1]) ** 2;
      }
    }
    const rms = Math.sqrt((l2 + r2) / (2 * n));
    return {
      samples: n,
      rms,
      dbFS: rms > 0 ? 20 * Math.log10(rms) : null,
      rmsL: Math.sqrt(l2 / n),
      rmsR: Math.sqrt(r2 / n),
      mono: Math.sqrt(mix / (4 * n)),
      side: Math.sqrt(delta / (4 * n)),
      max: peak,
      dc: bias / (2 * n),
      step,
      delta: Math.sqrt(d2 / (2 * n)),
    };
  }
  const measured = changes.filter(
    ([a, b]) => Math.min(a, b) <= marks.at(-1)[1] && Math.max(a, b) >= marks[0][1],
  );
  // Check timestamps and signal separately. Report every off-by-one
  // audio quantum, even if the following tick corrects it and the PCM
  // itself has no duplicate. Any net gap or wrong sample count fails.
  const clocks = [],
    dupes = [];
  const inRange = (x) => x >= marks[0][1] && x < marks.at(-1)[1];
  for (let i = 0; i < measured.length; i++) {
    const [expected, observed, ch] = measured[i],
      next = measured[i + 1];
    const corrected =
      ch === 2 &&
      observed === expected - 128 &&
      next?.[0] === expected &&
      next[1] === expected + 128 &&
      next[2] === 2;
    const off = expected - base;
    if (!corrected || off < 128 || off + 256 >= size) {
      breaks++;
      continue;
    }
    let jump = 0,
      max = 0,
      diff = 0,
      squared = 0;
    for (const x of [left, right]) {
      jump = Math.max(jump, Math.abs(x[off] - x[off - 1]), Math.abs(x[off + 128] - x[off + 127]));
      for (let k = off - 128; k < off + 256; k++) {
        max = Math.max(max, Math.abs(x[k]));
        if (k >= off && k < off + 128) diff = Math.max(diff, Math.abs(x[k] - x[k - 128]));
        squared += (x[k] - x[k - 1]) ** 2;
      }
    }
    const delta = Math.sqrt(squared / 768);
    clocks.push({ expected, observed, max, jump, delta, diff });
    if (jump > Math.max(0.004, delta * 9) || (max > 0.0002 && !diff)) breaks++;
    i++;
  }
  for (const [expected, observed] of align) {
    if (
      inRange(expected) &&
      expected !== observed &&
      !clocks.some((x) => x.expected === expected && x.observed === observed)
    )
      breaks++;
  }
  for (let i = 128; i + 128 <= size; i += 128) {
    if (!inRange(base + i) || left[i] !== left[i - 128] || right[i] !== right[i - 128]) continue;
    let same = true,
      active = false;
    for (let j = i; j < i + 128; j++) {
      if (left[j] !== left[j - 128] || right[j] !== right[j - 128]) {
        same = false;
        break;
      }
      if (Math.abs(left[j]) + Math.abs(right[j]) > 0.0002) active = true;
    }
    if (same && active) dupes.push(base + i);
  }
  if (dupes.length) breaks++;
  if (marks.at(-1)[1] > base + size) throw Error("Incomplete stereo capture");
  if (marks.map((m) => m[0]).join(",") !== "idle,forward,reverse,alternate,pause,resume,end")
    throw Error("Missing a trusted audio state boundary");
  const sections = {};
  for (let i = 0; i < marks.length - 1; i++) {
    const [key, start] = marks[i],
      end = marks[i + 1][1];
    sections[key] = measure(start + Math.floor((key === "pause" ? 0.32 : 0.13) * rate), end);
  }
  const start = marks[0][1],
    end = marks.at(-1)[1];
  const total = measure(start, end);
  const result = {
    rate,
    marks: marks.map(([key, s, state]) => [key, s - start, state]),
    sections,
    total,
    clocks,
    dupes,
    breaks,
    mono,
    count,
    base,
    changes: changes.slice(0, 32),
    align: align.slice(0, 24),
    measured: measured.slice(0, 28),
  };
  if (collect) {
    const from = Math.max(0, start - base),
      final = Math.min(size, end - base),
      n = final - from;
    const bytes = new Uint8Array(n * 4 + 44),
      view = new DataView(bytes.buffer);
    function write(i, s) {
      for (let j = 0; j < s.length; j++) bytes[i + j] = s.charCodeAt(j);
    }
    write(0, "RIFF");
    view.setUint32(4, n * 4 + 36, true);
    write(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 2, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    write(36, "data");
    view.setUint32(40, n * 4, true);
    const pcm = (x) => Math.max(-32768, Math.min(32767, Math.round(x * 32767)));
    for (let i = 0; i < n; i++) {
      view.setInt16(44 + 4 * i, pcm(left[from + i]), true);
      view.setInt16(46 + 4 * i, pcm(right[from + i]), true);
    }
    let raw = "";
    for (let j = 0; j < bytes.length; j += 8192)
      raw += String.fromCharCode(...bytes.subarray(j, j + 8192));
    result.wav = btoa(raw);
  }
  return result;
}
run(async (b, url) => {
  const log = { version: b.version(), rows: [], errors: [], warnings: [] };
  for (const size of screens)
    for (const id of selected) {
      assert(all.includes(id));
      const [width, height] = size.split("x").map(Number),
        touch = width < 900;
      const ctx = await b.newContext({
        viewport: { width, height },
        isMobile: touch,
        hasTouch: touch,
        permissions: [],
      });
      const p = await ctx.newPage(),
        key = id + "-" + size;
      const fail = (message) => log.errors.push([key, message]);
      const warn = (message) => log.warnings.push([key, message]);
      p.on("pageerror", (e) => fail(e.message.slice(0, 160)));
      p.setDefaultTimeout(9000);
      let phase = "start";
      p.on("crash", () => console.error("CRASH", key, phase));
      try {
        await p.addInitScript(arm, probe.toString());
        await p.goto(url + "?scene=" + id + "&lang=zh-Hant", { timeout: 65000 });
        phase = "before sound";
        await live(p, id);
        const loc = (s) => p.locator(s).first();
        const tap = (sel) => (touch ? loc(sel).tap() : loc(sel).click());
        const mark = (name) => p.evaluate((name) => window.qaSound.mark(name), name);
        const wait = (ms) => p.waitForTimeout(ms);
        const button = "[data-sound-toggle]:visible";
        phase = "activating audio";
        if ((await loc(button).getAttribute("aria-pressed")) !== "true") await tap(button);
        await p.waitForFunction(
          () => window.qaSound?.clock?.()[0] === "running" && window.qaSound.clock()[1] > 0.38,
        );
        phase = "attaching monitor";
        await p.evaluate(() => window.qaSound.attach());
        phase = "measuring initial packets";
        await p.waitForFunction(() => window.qaSound?.error || window.qaSound?.blocks?.length >= 4);
        const error = await p.evaluate(() => window.qaSound.error);
        if (error) throw Error(error);
        const rect = await loc(".world-window").boundingBox(),
          x = rect.x + 0.44 * rect.width,
          y = rect.y + 0.53 * rect.height;
        const cd = touch ? await ctx.newCDPSession(p) : undefined;
        const send = (type, points) =>
          cd.send("Input.dispatchTouchEvent", { type: "touch" + type, touchPoints: points });
        const walk = async (a, b) => {
          for (let j = 1; j <= 23; j++) {
            const f = a + ((b - a) * j) / 23,
              xx = x + rect.width * 0.225 * f,
              yy = y - rect.height * 0.24 * f;
            if (touch) await send("Move", [{ x: xx, y: yy }]);
            else await p.mouse.move(xx, yy);
            await wait(10);
          }
        };
        phase = "playing";
        await mark("idle");
        await wait(900);
        if (touch) await send("Start", [{ x, y }]);
        else {
          await p.mouse.move(x, y);
          await p.mouse.down();
        }
        await mark("forward");
        await walk(0, 1);
        await wait(680);
        await mark("reverse");
        await walk(1, -1);
        await wait(620);
        if (touch) await send("End", []);
        else await p.mouse.up();
        await tap(".shot-select:visible");
        await loc(".take-menu").waitFor();
        await tap('[data-shot="1"]:visible');
        await loc(".take-menu").waitFor({ state: "hidden" });
        await mark("alternate");
        await wait(1110);
        // Bind to the trusted click in the capture phase. Waiting for a tap to
        // return would include the first resumed audio block in the silence test.
        const timedPress = async (selector, name) => {
          await loc(selector).evaluate((el, label) => {
            el.addEventListener(
              "click",
              (e) => {
                if (e.isTrusted) window.qaSound.mark(label);
              },
              { once: true, capture: true },
            );
          }, name);
          await tap(selector);
        };
        phase = "pause and resume";
        await timedPress('button[aria-label="暫停模擬"]:visible', "pause");
        await wait(980);
        await timedPress('button[aria-label="繼續模擬"]:visible', "resume");
        await wait(920);
        await mark("end");
        await wait(250);
        phase = "analysis";
        const r = await p.evaluate(processSound, collect);
        const { wav, ...summary } = r;
        log.rows.push({ id, size, ...summary });
        if (r.clocks.length) warn(r.clocks.length + " corrected Web Audio timestamp(s)");
        if (r.breaks || r.mono || r.count !== 1)
          fail("PCM stream discontinuous, mono or extra compressor");
        if (r.total.max > 0.995) fail("Insufficient audio headroom");
        if (r.total.step > 0.4) warn("Review sample discontinuity");
        for (const [section, a] of Object.entries(r.sections)) {
          if (section === "pause") {
            if (a.max > 0.0002) fail("Pause exceeds -74 dBFS peak");
            continue;
          }
          if (!(a.rmsL > 0.0001 && a.rmsR > 0.0001)) fail(section + " missing active channels");
          if (a.rms > 0.0001 && a.mono / a.rms < 0.35) warn(section + " weak mono playback");
        }
        if (wav) {
          const data = Buffer.from(wav, "base64");
          const file = key + ".wav";
          fs.writeFileSync(path.join(out, file), data, { flag: "wx" });
          log.rows.at(-1).file = file;
          log.rows.at(-1).sha256 = crypto.createHash("sha256").update(data).digest("hex");
        }
        console.log(
          key,
          r.rate,
          r.total.samples,
          (r.total.dbFS || 0).toFixed(1),
          r.total.max.toFixed(3),
          Object.values(r.sections)
            .map((x) => x.dbFS?.toFixed(0) || "-")
            .join("/"),
          log.errors.length,
          log.warnings.length,
        );
      } catch (e) {
        fail(phase + " " + e.message.slice(0, 240));
        console.log("FAILED", key, e.message.slice(0, 200));
      } finally {
        await ctx.close();
        save("audio-sweep", log);
      }
    }
  assert.equal(log.rows.length, selected.length * screens.length);
  assert.deepEqual(log.errors, []);
}).catch((e) => {
  console.error(String(e).slice(0, 350));
  process.exitCode = 1;
});
