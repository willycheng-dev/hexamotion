/** Block only the readiness promises, never acquire a microphone. A final
 * real MediaRecorder clip must decode after a stalled WebCodecs probe. */
const assert = require("node:assert/strict");
const { run, save, snap } = require("./kit.cjs");
const { setPage } = require("./director.cjs");
const sizes = (process.env.ONLY || "1440x900,320x480,568x320")
  .split(",")
  .map((v) => v.split("x").map(Number));
const report = { checks: [], issues: [], errors: [] };
const dialog = ".director-portal";
const record = "[data-shutter=record]";

function stalled() {
  const trace = (window.traceRecorder = []);
  const panel = document.querySelector(".director-portal");
  const steps = (window.recordPhases = []);
  const observer = new MutationObserver(() =>
    steps.push([panel.dataset.setup, Math.round(performance.now())]),
  );
  observer.observe(panel, { attributes: true, attributeFilter: ["data-setup"] });
  const start = MediaRecorder.prototype.start;
  MediaRecorder.prototype.start = function (...args) {
    const t = performance.now();
    const log = { mime: this.mimeType, when: Math.round(t), packets: 0, bytes: 0 };
    trace.push(log);
    this.addEventListener("dataavailable", (e) => {
      if (e.data.size && !log.leading) log.leading = Math.round(performance.now() - t);
      log.bytes += e.data.size;
      log.packets++;
    });
    this.addEventListener("error", (e) => (log.error = e.error?.message || true));
    this.addEventListener("stop", () => {
      log.stopped = Math.round(performance.now() - t);
    });
    return start.apply(this, args);
  };
  const original = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "state");
  const work = (window.waitList = []);
  window.blockAudio = true;
  Object.defineProperty(BaseAudioContext.prototype, "state", {
    ...original,
    get() {
      return window.blockAudio ? "suspended" : original.get.call(this);
    },
  });
  const resume = AudioContext.prototype.resume;
  AudioContext.prototype.resume = function () {
    return window.blockAudio ? new Promise((ok) => work.push(ok)) : resume.call(this);
  };
  window.blockVideo = true;
  const probe = VideoEncoder.isConfigSupported;
  VideoEncoder.isConfigSupported = function (config) {
    return window.blockVideo
      ? new Promise((ok) => work.push(() => ok({ supported: true, config })))
      : probe.call(this, config);
  };
}

async function check(p, id, lang, touch, data) {
  const find = (q) => p.locator(q).first();
  const click = (q) => (touch ? find(q).tap() : find(q).click());
  const pending = (stage) => find(dialog + "[data-setup=" + stage + "] .film-arm").waitFor();
  const reset = () =>
    find(dialog + "[data-setup=idle][data-writing=false] " + record + "[aria-busy=false]").waitFor({
      timeout: 1300,
    });
  const capture = async (stage) => {
    const issue = await p.evaluate(() => {
      const errors = [],
        card = document.querySelector(".film-arm,.film-toast");
      for (const c of [
        card,
        ...card.querySelectorAll("button,span"),
        document.querySelector("[data-shutter=record]"),
      ]) {
        const { x, y, right, bottom, width, height } = c.getBoundingClientRect();
        if (
          x < -0.5 ||
          y < -0.5 ||
          right > innerWidth + 0.5 ||
          bottom > innerHeight + 0.5 ||
          c.scrollWidth > c.clientWidth + 1 ||
          c.scrollHeight > c.clientHeight + 1
        )
          errors.push([c.className, "clipped", x, y, width, height, c.scrollWidth, c.scrollHeight]);
        if (
          c.tagName === "BUTTON" &&
          !c.contains(document.elementFromPoint(x + width * 0.5, y + height * 0.5))
        )
          errors.push([c.className, "not reachable"]);
      }
      return errors;
    });
    if (issue.length) data.issues.push({ id, stage, issue });
    if (!process.env.DRY || issue.length) await snap(p, id + "-" + stage);
    data.checks.push({ id, stage });
  };
  await click(".station-film");
  await find(dialog + " .film-aperture canvas").waitFor();
  if ((await find("[data-shutter=audio]").getAttribute("aria-pressed")) !== "true")
    await click("[data-shutter=audio]");
  await p.evaluate(stalled);
  await click(record);
  await pending("audio");
  await p.waitForTimeout(210);
  await capture("audio");
  await click(".film-arm button");
  await reset();
  await click(record);
  await pending("audio");
  await find(".film-toast[data-error=true]").waitFor({ timeout: 4000 });
  await capture("warning");
  await reset();
  await click(".film-toast button");
  await p.evaluate(() => {
    window.blockAudio = false;
    window.waitList.splice(0).forEach((f) => f());
  });
  await p.waitForTimeout(160);
  await reset();
  assert(!(await find(".film-aperture video").count()));
  await click("[data-shutter=audio]");
  await click(record);
  await pending("video");
  await p.waitForTimeout(200);
  await capture("encoder");
  await p.keyboard.press("Escape");
  await reset();
  await click(record);
  await pending("video");
  await click(".film-bar .estop");
  await reset();
  assert(await find(record).isDisabled());
  await click(".film-bar .estop");
  await click(record);
  await pending("video");
  const start = Date.now();
  // Transition to 'stream' is shorter than Playwright's polling interval
  // with a warm encoder. Confirm the actual DOM state sequence instead.
  await find(dialog + "[data-writing=true]").waitFor({ timeout: 28500 });
  const phases = await p.evaluate(() => window.recordPhases);
  assert(
    phases.some(([name]) => name === "stream"),
    JSON.stringify(phases),
  );
  const delay = Date.now() - start;
  await p.evaluate(() => {
    window.blockVideo = false;
    window.waitList.splice(0).forEach((f) => f());
  });
  await p.waitForTimeout(1150);
  await click(record);
  await find(".film-aperture video").waitFor({ timeout: 16000 });
  await p.waitForFunction(() => document.querySelector(".film-aperture video")?.readyState >= 2);
  const result = await find(".film-aperture video").evaluate(async (source) => {
    const media = document.createElement("video");
    media.playsInline = media.muted = true;
    media.preload = "auto";
    media.src = source.currentSrc || source.src;
    const events = [],
      images = [];
    return await Promise.race([
      new Promise((ok, bad) => {
        const c = document.createElement("canvas");
        c.width = 80;
        c.height = 45;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        let delta = 0,
          initial = null;
        function view(t, m) {
          if (media.ended) return;
          ctx.drawImage(media, 0, 0, 80, 45);
          const pixels = ctx.getImageData(0, 0, 80, 45).data;
          if (initial == null) initial = pixels;
          delta = Math.max(
            delta,
            pixels.reduce((n, v, i) => n + Math.abs(v - initial[i]), 0) / pixels.length,
          );
          images.push(m.mediaTime);
          if (!media.ended) media.requestVideoFrameCallback(view);
        }
        for (const k of ["durationchange", "loadeddata", "playing", "ended"])
          media.addEventListener(k, () => events.push([k, media.duration]));
        media.onended = () =>
          ok({
            width: media.videoWidth,
            height: media.videoHeight,
            duration: media.duration,
            last: images.at(-1),
            frames: media.getVideoPlaybackQuality().totalVideoFrames,
            displayed: images.length,
            delta,
            events,
          });
        media.onerror = () => bad(Error(media.error.message));
        media.requestVideoFrameCallback(view);
        media.play().catch(bad);
      }),
      new Promise((_, bad) => setTimeout(() => bad(Error("No end of clip")), 9500)),
    ]).finally(() => {
      media.removeAttribute("src");
      media.load();
    });
  });
  const trace = await p.evaluate(() => window.traceRecorder);
  data.checks.push({ id, stage: "stream", delay, result, trace, phases });
  console.log(
    "clip",
    id,
    result.width,
    result.height,
    result.duration,
    result.frames,
    result.delta,
    trace.at(-1)?.leading,
  );
  assert(
    result.width > 0 &&
      result.height > 0 &&
      Number.isFinite(result.duration) &&
      result.duration > 0.66 &&
      result.duration < 3.4,
  );
  assert(
    result.frames >= 8 && result.displayed >= 3 && result.delta > 0.15,
    "No motion " + JSON.stringify(result),
  );
  if (!process.env.DRY) await snap(p, id + "-recovered");
  await click("[data-film-close]");
  await reset();
  await click("[data-film-close]");
  await find(dialog).waitFor({ state: "hidden" });
  console.log(id, lang, delay, result);
}

run(async (browser, url) => {
  for (const lang of (process.env.LOCALE || "zh-Hant").split(","))
    for (const [width, height] of sizes) {
      const id = lang + "-" + width + "x" + height,
        touch = width < 1024;
      const p = await browser.newPage({
        viewport: { width, height },
        isMobile: touch,
        hasTouch: touch,
        deviceScaleFactor: 1,
      });
      p.on("pageerror", (e) => report.errors.push([id, String(e)]));
      p.setDefaultTimeout(7000);
      try {
        await setPage(p, url, lang, "marine");
        await check(p, id, lang, touch, report);
      } catch (e) {
        await snap(p, id + "-error").catch(() => {});
        const log = await p
          .evaluate(() => ({
            recorders: window.traceRecorder,
            phases: window.recordPhases,
            note: document.querySelector(".film-toast")?.innerText,
          }))
          .catch(() => null);
        report.errors.push([id, e.stack?.slice(0, 720), log]);
        console.log(id, String(e));
      } finally {
        await p.close();
        save("recorder-setup", report);
      }
    }
  console.log(report.checks.length, report.issues, report.errors);
  assert.equal(report.issues.length + report.errors.length, 0);
});
