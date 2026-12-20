/** End-to-end take tests. Decode the actual exported PNG and video via
 * Chromium. Only tap the existing recorder's output, never system sound. */
const { controls } = require("./journey.cjs");
const { run, snap, save } = require("./kit.cjs");
const { inspectFilm, setPage } = require("./director.cjs");
const assert = require("node:assert/strict");
const targets = (process.env.START || "driving").split(",");
const sizes = (process.env.ONLY || "1440x900,390x844")
  .split(",")
  .map((q) => q.split("x").map(Number));
const cases = (process.env.FLOWS || "edit,shoot,replay").split(",");
const length = Number(process.env.TAKE_SECONDS || 5);
assert([5, 10, 15, 30, 60].includes(length), "Choose a listed take length");
const all = cases.includes("all");
const want = (k) => all || cases.includes(k);
const data = {
  steps: [],
  issues: [],
  errors: [],
  files: [],
  videos: [],
  photos: [],
  action: "entry",
};
data.dump = () => save("camera", data);
function inspectBuffer(source) {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 72;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  c.drawImage(source, 0, 0, 96, 72);
  const src = c.getImageData(0, 0, 96, 72).data;
  let total = 0,
    sq = 0,
    signal = [];
  for (let i = 0; i < src.length; i += 4) {
    const y = (src[i] * 2 + src[i + 1] * 5 + src[i + 2]) / 8;
    total += y;
    sq += y * y;
    signal.push(y);
  }
  const n = src.length / 4;
  return { mean: total / n, sigma: Math.sqrt(sq / n - (total / n) ** 2), signal };
}
async function decode(p, withAudio, expectedSeconds, { name, bytes }) {
  // Load the browser Blob as a separate media element. This checks timing,
  // independent audio decoding and changing pixels with no network services.
  const js = String(inspectBuffer);
  const result = await p.evaluate(
    async ({ js, expectedSeconds }) => {
      const inspect = Function("return " + js)();
      const v = document.querySelector(".film-aperture video");
      const url = v.currentSrc || v.src;
      const bytes = await (await fetch(url)).arrayBuffer();
      const a = new AudioContext();
      let audio;
      try {
        const f = await a.decodeAudioData(bytes);
        let peak = 0,
          sq = 0;
        for (let k = 0; k < f.numberOfChannels; k++)
          for (const x of f.getChannelData(k)) {
            peak = Math.max(peak, Math.abs(x));
            sq += x * x;
          }
        audio = {
          duration: f.duration,
          rate: f.sampleRate,
          peak,
          rms: Math.sqrt(sq / (f.numberOfChannels * f.length)),
        };
      } catch (e) {
        audio = { failure: e.name };
      }
      await a.close();
      const clip = document.createElement("video");
      clip.src = url;
      clip.muted = true;
      clip.playsInline = true;
      clip.preload = "auto";
      try {
        return await Promise.race([
          new Promise((resolve, reject) => {
            const samples = [];
            let first,
              last,
              delta = 0,
              n = 0,
              minimum = 1e4,
              peak = 0,
              frames = 0;
            const next = (t, m) => {
              frames++;
              const { mean, sigma, signal } = inspect(clip);
              if (!first) first = signal;
              minimum = Math.min(minimum, sigma);
              const avg = signal.reduce((b, x, i) => b + Math.abs(x - first[i]), 0) / first.length;
              peak = Math.max(peak, avg);
              delta += avg;
              n++;
              if (samples.length < 5) samples.push({ time: m.mediaTime, mean, sigma });
              last = { time: m.mediaTime, mean, sigma };
              if (!clip.ended) clip.requestVideoFrameCallback(next);
            };
            clip.requestVideoFrameCallback(next);
            clip.onerror = () => reject(new Error(clip.error?.message || "decoder failure"));
            clip.onended = () =>
              resolve({
                audio,
                w: clip.videoWidth,
                h: clip.videoHeight,
                duration: clip.duration,
                time: clip.currentTime,
                frames,
                total: clip.getVideoPlaybackQuality().totalVideoFrames,
                first: samples[0],
                last,
                minimum,
                peak,
                delta: delta / n,
              });
            clip.play().catch(reject);
          }),
          new Promise((_, bad) =>
            setTimeout(
              () => bad(new Error("playback timed out")),
              Math.max(20000, expectedSeconds * 1300 + 6000),
            ),
          ),
        ]);
      } finally {
        clip.pause();
        clip.removeAttribute("src");
        clip.load();
      }
    },
    { js, expectedSeconds },
  );
  const tracks =
    bytes.toString("ascii", 16, 32) === "isomiso2avc1mp41"
      ? require("./media-samples.cjs").streamTable(bytes)
      : null;
  data.videos.push({ name, ...result, tracks });
  data.dump();
  console.log(
    "decoded",
    name,
    "in file",
    tracks?.vide.count,
    "decoded",
    result.total,
    "display callbacks",
    result.frames,
    result.duration,
    result.audio,
    result.peak,
  );
  if (tracks) {
    assert.equal(!!tracks.soun, withAudio);
    assert(Math.abs(tracks.vide.duration - result.duration) < 0.12);
    assert(result.total >= tracks.vide.count - 2, "incomplete decoding");
  }
  assert(
    Math.abs(result.duration - expectedSeconds) < Math.max(0.55, expectedSeconds * 0.14),
    "duration " + JSON.stringify(result),
  );
  assert(
    result.w >= 720 && result.h >= 720 && result.frames >= 5 && result.minimum >= 8,
    "missing video frames",
  );
  assert(result.peak > 1.6, "frozen clip");
  const rate = tracks?.vide.rate ?? result.total / result.duration;
  if (process.env.FPS) assert(rate >= Number(process.env.FPS), "export fps " + rate);
  if (withAudio) {
    assert(
      result.audio.peak > 0.001 && result.audio.rms > 0.0001,
      "silent recording " + JSON.stringify(result.audio),
    );
    assert(Math.abs(result.audio.duration - result.duration) < 0.35, "drifting audio");
  } else assert(result.audio.failure || result.audio.peak < 0.00001, "unexpected audio");
  return result;
}
async function production(c, start) {
  const { tap, wait, p, visible, id, loc, drag, download, close, event, xy, move, up, touch } = c;
  const shot = (k) => tap('[data-shutter="' + k + '"]');
  const snapAt = (key, sleep = 140) => c.capture(key, { sleep, check: inspectFilm });
  const tab = (k) => tap('[data-film-tab="' + k + '"]');
  const cue = (k) => tap('[data-cue="' + k + '"]');
  const select = (k) => tap('[data-option="' + k + '"]');
  const pressed = (k) =>
    loc(k)
      .getAttribute("aria-pressed")
      .then((q) => q === "true");
  const attr = (k, d) => loc(k).getAttribute("data-" + d);
  const num = async (k, d) => Number(await attr(k, d));
  const clock = () => num(".film-cut", "clock");
  const pos = () => num(".film-cut", "position");
  const count = () => num(".film-cut", "count");
  const slider = (k) => 'input[data-film-slider="' + k + '"]';
  const value = (k) => loc(slider(k)).inputValue().then(Number);
  const begin = async () => {
    if (!(await visible(".director-portal[open]"))) await tap(".station-film");
    await loc(".director-portal canvas").waitFor({ timeout: 28000 });
    await wait(450);
  };
  const photo = async (name, w, h) => {
    const file = await download('[data-shutter="photo"]', name);
    assert.equal(file.bytes.readUInt32BE(16), w);
    assert.equal(file.bytes.readUInt32BE(20), h);
    const pixel = await p.evaluate(
      async ([src, js]) => {
        const bitmap = await createImageBitmap(
          await (await fetch("data:image/png;base64," + src)).blob(),
        );
        const { mean, sigma } = Function("return " + js)()(bitmap);
        bitmap.close();
        return { mean, sigma };
      },
      [file.bytes.toString("base64"), String(inspectBuffer)],
    );
    data.photos.push({ name: file.name, w, h, ...pixel });
    data.dump();
    assert(pixel.sigma > 9, "blank " + file.name);
    return file;
  };
  const changeAudio = async (on) => {
    if ((await pressed("[data-shutter=audio]")) !== on) await shot("audio");
  };
  const waitPrint = async (seconds = 0) => {
    await loc(".film-aperture video").waitFor({ timeout: 12500 + seconds * 1000 });
    await p
      .waitForFunction(
        () => {
          const v = document.querySelector(".film-aperture video");
          return v && (v.readyState >= 2 || v.error);
        },
        null,
        { timeout: 4200 },
      )
      .catch(() => {});
    const media = await loc(".film-aperture video").evaluate((v) => ({
      err: v.error?.message,
      status: v.readyState,
      w: v.videoWidth,
      h: v.videoHeight,
      duration: v.duration,
    }));
    console.log("print", media);
  };
  const captureClip = async (label, sound, expected, change) => {
    await changeAudio(sound);
    await p.evaluate((seconds) => {
      const t = (window.timeline = {
        start: performance.now(),
        total: 0,
        peak: 0,
        visible: 0,
        buffer: [],
        phases: [],
      });
      let prev = t.start;
      const loop = (now) => {
        t.total++;
        const f = document.querySelector(".director-portal");
        const phase = f?.dataset.writing === "true" ? "record" : f?.dataset.setup;
        if (t.phases.at(-1)?.phase !== phase)
          t.phases.push({ phase, ms: Math.round(now - t.start) });
        if (document.querySelector('[data-writing="true"]')) {
          t.visible++;
          t.peak = Math.max(t.peak, now - prev);
          t.buffer.push(now - prev);
        }
        prev = now;
        if (now - t.start < Math.max(31000, seconds * 1000 + 27000)) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }, expected);
    await shot("record");
    try {
      await loc(".director-portal[data-writing=true]").waitFor({ timeout: 28500 });
    } catch (e) {
      data.steps.at(-1).refresh = await p.evaluate(() => window.timeline);
      throw e;
    }
    if (change) await change();
    try {
      await waitPrint(expected);
    } finally {
      data.steps.at(-1).refresh = await p.evaluate(() => window.timeline);
      data.dump();
    }
    await snapAt(label + "-library");
    const vid = loc(".film-aperture video");
    const time = () => vid.evaluate((v) => v.currentTime);
    if (sound) {
      await tap("[data-player=mute]");
      assert(await vid.evaluate((v) => v.muted));
    }
    await tap("[data-player=play]");
    await wait(310);
    assert((await time()) > 0.08, "recorded playback");
    await tap("[data-player=play]");
    assert(await vid.evaluate((v) => v.paused));
    await loc("[data-player=seek]").fill("0.67");
    await wait(230);
    const at = await time();
    assert(Math.abs(at - expected * 0.67) < 0.35, "seek to 67% " + at);
    await loc("[data-player=seek]").press("ArrowLeft");
    await wait(120);
    assert(Math.abs(at - (await time()) - 1 / 30) < 0.004, "step back one frame");
    if (sound) {
      await tap("[data-player=mute]");
      assert(!(await vid.evaluate((v) => v.muted)));
    }
    await snapAt(label + "-seek");
    const file = await download("[data-save=latest]", label);
    assert(file.bytes.length > 27500, "empty output");
    const media = await decode(p, sound, expected, file);
    assert(
      await loc(".film-aperture video").evaluate((v) => v.readyState >= 2 && !v.error),
      "program video decode",
    );
    await tap(".film-expand");
    await snapAt(label + "-theater");
    await tap(".film-expand");
    await tap(".film-back button");
    assert(await visible(".film-cut"));
    return media;
  };
  if (want("still")) {
    const btn = "[data-snapshot=pair]:visible";
    if (!(await visible(btn))) await tap(".mobile-dock button:nth-child(4)");
    const f = await download(btn, "snapshot");
    const tall = c.h > c.w;
    assert.equal(f.bytes.readUInt32BE(16), tall ? 1080 : 1920);
    assert.equal(f.bytes.readUInt32BE(20), tall ? 1920 : 1080);
    await wait(310);
    assert(await visible(".world-webgl canvas"));
    if (cases.length === 1) return;
  }
  const follow = cases.includes("follow") && ["free", "engineering"].includes(start);
  if (follow) {
    if (start === "engineering") {
      if (!(await visible(".ee-record-menu"))) {
        await tap(".ee-switcher");
        await tap('.ee-layout-settings [data-layout="stage"]');
      }
      const record = async () => {
        await tap(".ee-record-menu");
        await tap('[data-record="toggle"]');
      };
      await record();
      await c.until("recording", true);
      await tap("[data-op=drop]");
      await tap("[data-op=auto]");
      await wait(3180);
      await record();
      await c.until("recording", false);
    } else {
      await tap("[data-piece=rubber]");
      await tap("[data-launch=drop]");
      await tap("[data-motion=circle]");
      await loc('.hx-play[data-task=circle][data-bodies="1"]').waitFor();
      await wait(3180);
    }
  }
  await begin();
  await snapAt("start");
  if (follow) {
    await tab("frame");
    await select("wide");
    await select("hd");
    await select("instrument");
    await tab("source");
    const source = start === "engineering" ? "record" : "recent";
    await tap("[data-source=" + source + "]");
    assert(await pressed("[data-source=" + source + "]"));
    const end = await value("out");
    assert(end >= 2.5, "recorded " + end);
    await loc(slider("in")).fill((end - 2.2).toFixed(3));
    const duration = (await value("out")) - (await value("in"));
    await tab("motion");
    await tap("[data-move=follow]");
    assert(await pressed("[data-move=follow]"));
    await loc(".film-ruler input").press("End");
    await wait(280);
    await snapAt("tracking");
    await photo("tracking", 1280, 720);
    await captureClip("tracking", true, duration);
  }
  const scene = await visible(".film-world");
  if (want("edit")) {
    if (scene) {
      await shot("hold");
      assert.equal(await attr(".film-world", "disabled"), "true");
      await shot("hold");
      assert.equal(await attr(".film-world", "disabled"), "false");
      await drag(".film-world", [0.36, 0.63], [0.66, 0.41], 8, 18, true);
      await snapAt("pilot");
      assert.equal(await attr(".film-world", "dragging"), "1");
      assert(
        await loc(".film-world .touch-probe").evaluate(
          (e) =>
            e.getAttribute("visibility") === "visible" &&
            Number(getComputedStyle(e.parentElement).opacity) > 0.8,
        ),
      );
      await up();
    }
    await tap(".film-expand");
    await snapAt("solo");
    await tap("[data-go=play]");
    await wait(380);
    assert((await clock()) > 0.09);
    await tap("[data-go=play]");
    await tap(".film-expand");
    await tab("motion");
    await tap("[data-move=orbit]");
    if (process.env.EVENTS)
      await p.evaluate(() => {
        window.editLog = [];
        for (const type of [
          "pointerdown",
          "pointerup",
          "pointercancel",
          "click",
          "touchcancel",
          "pointermove",
          "blur",
          "focus",
        ])
          document.addEventListener(
            type,
            (e) => {
              const tgt = e.target?.closest?.("button,[data-ready],input");
              window.editLog.push([
                Math.round(performance.now()),
                type,
                e.pointerId,
                !!e.isPrimary,
                !!e.isTrusted,
                e.target.tagName,
                tgt?.className,
                tgt?.dataset?.cue,
                Math.round(e.clientX),
                Math.round(e.clientY),
                !!tgt?.disabled,
              ]);
            },
            true,
          );
      });
    const startYaw = await value("yaw");
    await drag(".film-aim", [0.66, 0.54], [0.39, 0.38], 8);
    assert(Math.abs((await value("yaw")) - startYaw) > 15, "camera drag");
    const changed = await value("yaw");
    await cue("undo");
    await wait(110);
    const restored = await value("yaw");
    if (process.env.EVENTS) save(id + "-events", await p.evaluate(() => window.editLog));
    assert(
      Math.abs(restored - startYaw) < 0.1,
      JSON.stringify({
        changed,
        startYaw,
        restored,
        redo: await loc('[data-cue="redo"]').isEnabled(),
      }),
    );
    await cue("redo");
    await wait(90);
    assert(Math.abs((await value("yaw")) - changed) < 0.1);
    await tap("[data-go=add]");
    assert.equal(await count(), 3);
    assert.equal(await pos(), 1);
    const t = await clock();
    await drag('[data-node="1"]', [0.5, 0.5], [1.9, 0.5], 8);
    assert((await clock()) > t + 0.1, "drag time " + t + " to " + (await clock()));
    await snapAt("moved");
    await cue("remove");
    assert.equal(await count(), 2);
    await cue("undo");
    assert.equal(await count(), 3);
    await cue("back");
    assert.equal(await pos(), 0);
    await tap('[data-move="bearing"]');
    await tap('[data-subject="3"]');
    assert(await pressed('[data-subject="3"]'));
    await tab("lens");
    const dist = await value("range");
    if (touch) {
      const a = await xy(".film-aim", 0.31, 0.5),
        b = await xy(".film-aim", 0.69, 0.5);
      await event("touchStart", a, b);
      await wait(55);
      for (let i = 1; i <= 5; i++)
        await event("touchMove", [a[0] - i * 2, a[1]], [b[0] + i * 2, b[1]]);
      await event("touchEnd");
    } else {
      await p.mouse.move(...(await xy(".film-aim")));
      await p.mouse.wheel(0, -132);
    }
    await wait(220);
    assert((await value("range")) < dist, "camera zoom");
    await select("distance");
    await loc(slider("focus")).press("ArrowRight");
    assert((await value("focus")) > 0.12);
    await snapAt("optics");
    await tab("frame");
    if (scene) {
      await tap('[data-eye="1"]');
      await select("1");
      await select("inset");
    }
    await select("tall");
    await select("full");
    await snapAt("full");
    await photo("still", 1080, 1920);
    await select("hd");
    await select("wide");
    if (scene) await select("pair");
    await tab("motion");
    await tap('[data-move="reveal"]');
    await loc(".film-ruler input").press("End");
    await wait(130);
    assert((await pos()) === 3);
    if (await visible("[data-go=prev]")) await tap("[data-go=prev]");
    else await cue("back");
    assert((await pos()) === 2);
    await p.keyboard.press("e");
    await wait(150);
    assert(await pressed(".film-bar .estop"));
    assert(await loc("[data-shutter=record]").isDisabled());
    await snapAt("estop");
    await tap(".film-bar .estop");
    assert(!(await pressed(".film-bar .estop")));
    if (start !== "film") {
      await close();
      assert(!(await visible(".director-portal")));
      await begin();
      assert.equal(await count(), 4);
      await snapAt("restore");
    }
  }
  if (want("shoot")) {
    await tab("frame");
    await select("tall");
    await select("full");
    if (scene) {
      await select("pair");
      await tap('[data-eye="0"]');
      await select("1");
    }
    await tab("motion");
    await tap('[data-move="orbit"]');
    await tab("source");
    await select(String(length));
    const clip = await captureClip("live", scene, length, async () => {
      await snapAt("recording");
      if (scene) {
        await drag(".film-world", [0.43, 0.46], [0.64, 0.36], 7, 24, true);
        await wait(450);
        await move(...(await xy(".film-world", 0.37, 0.48)));
        await up();
        await snapAt("steer");
      }
    });
    assert.equal(clip.w, 1080);
    assert.equal(clip.h, 1920);
  }
  if (want("replay")) {
    await tab("frame");
    await select("square");
    await select("hd");
    await select("signature");
    if (scene) await select("inset");
    await tab("motion");
    await tap('[data-move="crane"]');
    await tab("source");
    await wait(500);
    await tap("[data-source=recent]");
    assert(await pressed("[data-source=recent]"));
    await select("0.5");
    await loc(slider("in")).press("Home");
    await loc(slider("out")).press("End");
    await loc(slider("out")).fill("1.4");
    await wait(140);
    const expected = 2 * ((await value("out")) - (await value("in")));
    assert(expected >= 1 && expected < 3.8, "trim " + expected);
    await snapAt("trim");
    await tap("[data-go=play]");
    await wait(280);
    assert((await clock()) > 0.05 && (await clock()) < expected);
    await tap("[data-go=play]");
    await snapAt("playback");
    const media = await captureClip("replay", false, expected);
    assert.equal(media.w, 960);
    assert.equal(media.h, 960);
    await tab("takes");
    await tap('[data-file="0"] [data-clip=view]');
    await waitPrint();
    await snapAt("takes");
    await tap("[data-film-close]");
    assert(await visible(".film-cut"));
  }
  if (cases.includes("cold")) {
    await tab("frame");
    await select("wide");
    await select("hd");
    await tab("source");
    await tap("[data-source=live]");
    await select("5");
    await changeAudio(false);
    const prep = "[data-shutter=record][aria-busy=true]";
    const stopped = "[data-shutter=record][aria-busy=false][aria-pressed=false]";
    for (const action of ["brake", "escape", "button"]) {
      await shot("record");
      await loc(prep).waitFor();
      await snapAt("prepare-" + action, 20);
      if (action === "brake") {
        await tap(".film-bar .estop");
        await tap(".film-bar .estop");
      } else if (action === "escape") await p.keyboard.press("Escape");
      else await shot("record");
      await loc(stopped).waitFor({ timeout: 1800 });
      await wait(140);
      assert.equal(await attr(".director-portal", "writing"), "false");
      assert(!(await visible(".film-aperture video")));
    }
    if (process.env.NO_CODECS) {
      const media = await captureClip("compatibility", true, 5);
      assert.equal(media.w, 1280);
      assert.equal(media.h, 720);
    }
  }
  if (want("brake")) {
    await tab("frame");
    await select("wide");
    await select("hd");
    await tab("source");
    await tap("[data-source=live]");
    await select("10");
    await shot("record");
    await wait(1300);
    await tap(".film-bar .estop");
    await waitPrint();
    assert(await pressed(".film-bar .estop"));
    await snapAt("interrupted");
    await tap(".film-back button");
    assert(await loc("[data-shutter=record]").isDisabled());
    await tap(".film-bar .estop");
    assert(!(await pressed(".film-bar .estop")));
  }
  if (cases.includes("arrange")) {
    await tab("frame");
    await select("tall");
    await select("full");
    await select("inset");
    await select("ne");
    await loc(slider("inset")).fill("34");
    await snapAt("inset-ne");
    const btn = ".film-place";
    await c.down(...(await xy(btn)));
    const point = await xy(".film-aperture", 0.22, 0.76);
    await move(...point);
    await wait(70);
    await snapAt("holding-inset");
    await up();
    await wait(120);
    assert.equal(await attr(btn, "corner"), "sw");
    await snapAt("inset-sw");
    await photo("sw", 1080, 1920);
    await loc(btn).press("ArrowRight");
    assert.equal(await attr(btn, "corner"), "se");
    await loc(btn).press("ArrowUp");
    assert.equal(await attr(btn, "corner"), "ne");
    await loc(slider("inset")).fill("48");
    await tap(btn);
    await wait(120);
    assert.equal(await attr(btn, "corner"), "se");
    await select("square");
    await select("nw");
    await snapAt("inset-nw");
    await select("wide");
    await select("hd");
    await loc(slider("inset")).fill("24");
    await snapAt("inset-wide");
    await photo("nw", 1280, 720);
    await tab("motion");
    assert(await visible(".film-aim"));
    assert(!(await visible(btn)));
  }
  if (cases.includes("stills")) {
    await tab("frame");
    await select("hd");
    if (process.env.PHOTO_ONLY) {
      assert(await visible(".ct-limit"));
      assert(!(await visible("[data-shutter=audio]")));
      assert(!(await visible("[data-shutter=record]")));
      assert(!(await visible(".film-toast")));
    }
    await tap(".film-expand");
    await snapAt("solo");
    await tap(".film-expand");
    await tab("takes");
    await snapAt("starting-prints");
    const n = async (kind) => p.locator("[data-still=" + kind + "]").count();
    const films = await n(false);
    let latest;
    for (const [i, shape] of ["wide", "square", "wide", "tall"].entries()) {
      const [w, h] = shape === "tall" ? [720, 1280] : shape === "wide" ? [1280, 720] : [960, 960];
      await tab("frame");
      await select(shape);
      latest = await photo("print-" + i, w, h);
    }
    await tab("takes");
    await wait(180);
    assert.equal(await n(false), films);
    assert.equal(await n(true), 3);
    await snapAt("recent-prints");
    await tap('[data-file="0"] [data-clip=view]');
    await loc(".film-still").evaluate((img) => img.decode());
    assert.deepEqual(
      await loc(".film-still").evaluate((img) => [img.naturalWidth, img.naturalHeight]),
      [720, 1280],
    );
    await snapAt("print-preview");
    await tap(".film-expand");
    await snapAt("print-solo");
    await tap(".film-expand");
    if (process.env.SHARE) {
      await tap("[data-action=share]");
      assert.deepEqual(await p.evaluate(() => window.mockShare), [
        "image/png",
        latest.bytes.length,
      ]);
    }
    const saved = await download("[data-save=latest]", "print-copy");
    assert(saved.bytes.equals(latest.bytes));
    await tap(".film-back button");
    await tab("takes");
    await tap('[data-file="2"] [data-clip=view]');
    await loc(".film-still").evaluate((img) => img.decode());
    assert.equal(await loc(".film-still").evaluate((img) => img.naturalHeight), 960);
    await tap("[data-film-close]");
    assert(await visible(".film-cut"));
  }
  if (want("frames")) {
    const qualities = ["hd", "full", "hd"];
    for (const [i, [ratio, w, h]] of [
      ["wide", 1280, 720],
      ["tall", 1080, 1920],
      ["square", 960, 960],
    ].entries()) {
      await tab("frame");
      await select(ratio);
      await select(qualities[i]);
      if (scene) {
        await select(["pair", "inset", "pair"][i]);
        await tap('[data-eye="' + i + '"]');
        await select(String(i % 2));
      }
      await tab("motion");
      await tap('[data-move="' + ["orbit", "reveal", "crane"][i] + '"]');
      await photo(ratio, w, h);
    }
  }
  await tap("[data-film-close]");
  await wait(320);
  assert(!(await visible(".director-portal")));
  if (scene) assert(await visible(".world-webgl canvas"));
  if (!process.env.DRY) await snap(p, id + "-returned");
}
run(async (browser, url) => {
  for (const start of targets)
    for (const lang of (process.env.LOCALE || "zh-Hant").split(","))
      for (const [width, height] of sizes) {
        const id = (lang === "en" ? "en" : "tw") + "-" + start + "-" + width + "x" + height;
        const touch = process.env.DESKTOP ? false : !!process.env.TOUCH || width < 1100;
        const p = await browser.newPage({
          viewport: { width, height },
          isMobile: touch,
          hasTouch: touch,
          acceptDownloads: true,
          deviceScaleFactor: 1,
        });
        p.on("pageerror", (e) => data.errors.push(id + " " + e.stack?.slice(0, 520)));
        p.on("console", (e) => {
          if (e.type() === "error") data.errors.push(id + " " + e.text().slice(0, 420));
        });
        p.setDefaultTimeout(8800);
        try {
          const tc = await p.context().newCDPSession(p);
          data.action = "entry";
          if (process.env.PHOTO_ONLY)
            await p.addInitScript(() => {
              for (const key of ["MediaRecorder", "VideoEncoder"])
                Object.defineProperty(window, key, { value: undefined });
            });
          if (process.env.NO_CODECS)
            await p.addInitScript(() => {
              Object.defineProperty(window, "VideoEncoder", { value: undefined });
            });
          if (process.env.VP8)
            await p.addInitScript(() => {
              const supports = MediaRecorder.isTypeSupported.bind(MediaRecorder);
              Object.defineProperty(MediaRecorder, "isTypeSupported", {
                value: (s) => !s.includes("vp9") && supports(s),
              });
            });
          if (process.env.SHARE)
            await p.addInitScript(() => {
              Object.defineProperty(navigator, "share", {
                value: async ({ files: [blob] }) => {
                  window.mockShare = [blob.type, blob.size];
                },
              });
              Object.defineProperty(navigator, "canShare", { value: () => true });
            });
          // Report which readiness query consumed the wait on a cold device.
          if (process.env.TRACE)
            await p.addInitScript(() => {
              const log = (window.initialization = []);
              function wrap(obj, method, label) {
                if (!obj?.[method]) return;
                const fn = obj[method];
                obj[method] = function (...args) {
                  const stamp = { label, at: Math.round(performance.now()) };
                  if (label === "avc") stamp.preference = args[0].hardwareAcceleration || "default";
                  log.push(stamp);
                  const v = fn.apply(this, args);
                  v.then(
                    () => (stamp.ms = Math.round(performance.now() - stamp.at)),
                    (e) => (stamp.error = e.name),
                  );
                  return v;
                };
              }
              if (window.VideoEncoder) {
                const proto = VideoEncoder.prototype;
                const samples = new WeakMap();
                const cfg = proto.configure,
                  add = proto.encode;
                proto.configure = function (c) {
                  const unit = {
                    label: "encoder",
                    config: c,
                    at: Math.round(performance.now()),
                    frames: [],
                    load: [],
                    keyframes: [],
                  };
                  samples.set(this, unit);
                  log.push(unit);
                  return cfg.call(this, c);
                };
                proto.encode = function (frame, ...args) {
                  const unit = samples.get(this);
                  if (unit) {
                    unit.frames.push(frame.timestamp);
                    unit.load.push(this.encodeQueueSize);
                    if (args[0]?.keyFrame) unit.keyframes.push(frame.timestamp);
                  }
                  return add.call(this, frame, ...args);
                };
              }
              wrap(window.VideoEncoder, "isConfigSupported", "avc");
              wrap(window.AudioEncoder, "isConfigSupported", "aac");
              wrap(window.AudioContext?.prototype, "resume", "audio");
              wrap(window.AudioWorklet?.prototype, "addModule", "worklet");
            });
          await setPage(p, url, lang, start);
          await production(controls(p, width, height, touch, tc, id, data), start);
          console.log("OK", id, data.steps.length, data.issues.length);
        } catch (e) {
          const message = id + " " + data.action + " " + e.stack?.slice(0, 970);
          console.log("FAIL", message);
          data.errors.push(message);
          await snap(p, id + "-error").catch(() => {});
        } finally {
          if (process.env.TRACE)
            save(
              id + "-readiness",
              await p.evaluate(() => window.initialization || []).catch(() => []),
            );
          await p.close();
          data.dump();
        }
      }
  console.log({
    steps: data.steps.length,
    errors: data.errors.length,
    issues: data.issues.length,
    files: data.files.length,
  });
  assert(!data.errors.length && !data.issues.length);
});
