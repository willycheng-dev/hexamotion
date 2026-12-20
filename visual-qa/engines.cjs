// Optional cross-engine run with Playwright's WebKit and Firefox binaries.
// Keep this separate from the Chromium/CDP suite so CI never downloads a browser.
const assert = require("node:assert/strict");
const { serveDist, base } = require("./server.cjs");
const { snap, save, live } = require("./kit.cjs");
const pw = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");

async function additional(page, engine, entry) {
  const verify = {
    studio: require("./studio-fit.cjs").inspectStudio,
    play: require("./playroom.cjs").inspect,
    bench: require("./workspace.cjs").inspect,
    reader: require("./reference.cjs").inspectReader,
    camera: require("./director.cjs").inspectFilm,
  };
  entry.layouts = [];
  entry.issues = [];
  const steps = (process.env.ONLY || "390x844,320x480,568x320,844x390,768x1024,1440x900")
    .split(",")
    .map((s) => s.split("x").map(Number));
  const press = (selector) => page.locator(selector).first().click();
  const turn = async (w, h) => {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(510);
  };
  const test = async (which, label = which) => {
    for (const [w, h] of steps) {
      const id = engine + "-" + label + "-" + w + "x" + h;
      entry.step = id;
      await turn(w, h);
      const layout = await page.evaluate(verify[which]);
      entry.layouts.push({ id, ...layout });
      if (layout.issues.length) {
        entry.issues.push([id, layout.issues]);
        console.log("ISSUE", id, JSON.stringify(layout.issues.slice(0, 3)).slice(0, 280));
      }
      if (layout.issues.length || !process.env.DRY) await snap(page, id);
    }
  };
  await press(".coach-release");
  await page.locator(".gesture-lesson").waitFor({ state: "hidden" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => document.fonts.ready);
  await test("studio");
  await press(".precision-toggle");
  await test("studio", "instrument");
  await press(".precision-toggle");
  await turn(390, 844);
  await press(".station-film");
  await page.locator("dialog.director-portal[open] canvas").first().waitFor();
  await page.waitForTimeout(580);
  await press("[data-film-tab=frame]");
  await press("[data-option=tall]");
  await page.locator("[data-format=tall]").first().waitFor();
  await test("camera");
  entry.step = engine + "-export";
  assert.equal(
    await page.locator(".film-toast").count(),
    0,
    "A permanent alert obscures the preview",
  );
  entry.canRecord = await page.locator("[data-shutter=record]").isVisible();
  assert.equal(await page.locator(".ct-limit").isVisible(), !entry.canRecord);
  const pending = page.waitForEvent("download", { timeout: 16000 });
  await press("[data-shutter=photo]");
  const download = await pending;
  assert.equal(await download.failure(), null);
  assert.match(download.suggestedFilename(), /\.png$/i);
  const file = require("node:fs").readFileSync(await download.path());
  entry.still = [file.readUInt32BE(16), file.readUInt32BE(20)];
  assert.deepEqual(entry.still, [720, 1280]);
  await download.delete();
  await press("[data-film-tab=takes]");
  await press('[data-file="0"][data-still=true] [data-clip=view]');
  await page.locator(".film-still").evaluate((img) => img.decode());
  await page.waitForTimeout(1700);
  await test("camera", "prints");
  await press(".film-back button");
  await page.locator(".film-cut").waitFor();
  await press("[data-film-close]");
  await page.locator("dialog.director-portal").waitFor({ state: "hidden" });
  await turn(390, 844);
  await press(".station-tabs a:nth-child(2)");
  await page.locator("[data-launch=drop]").waitFor();
  await press("[data-launch=drop]");
  await page.locator('.hx-play[data-bodies="1"]').waitFor();
  await press("[data-motion=center]");
  await page.locator('.hx-play[data-task="center"]').waitFor();
  await test("play");
  await press("[data-motion=center]");
  await page.locator(".hx-play[data-task=idle]").waitFor();
  await turn(1440, 900);
  await press(".station-tabs a:nth-child(3)");
  const control = page.locator("[data-knob=surge] input[type=number]:visible").first();
  await control.waitFor();
  await control.click();
  await control.press("ControlOrMeta+a");
  await control.pressSequentially("20", { delay: 80 });
  await control.press("Enter");
  assert.equal(Number(await control.inputValue()), 20);
  await test("bench");
  await press(".station-doc");
  await page.locator(".ref-prose").first().waitFor();
  await page.waitForTimeout(690);
  await test("reader");
  await press(".ref-close");
  await page.locator(".ref-prose").waitFor({ state: "hidden" });
  await press(".station-tabs a:first-child");
  await live(page, "seismic");
  entry.step = "return";
  assert.equal(entry.issues.length, 0);
}

async function check(browser, engine, url, entry) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    ...(engine === "webkit" ? { isMobile: true } : {}),
  });
  page.setDefaultTimeout(45000);
  if (process.env.OBSERVE)
    await page.addInitScript(() => {
      const recent = [];
      const label = (el) =>
        (el.id
          ? "#" + el.id
          : el.nodeName + "." + (el.getAttribute("class") || "").trim().replace(/\s+/g, ".")
        ).slice(0, 70);
      const push = (...row) => {
        recent.push([Math.round(performance.now()), ...row]);
        if (recent.length > 16) recent.shift();
      };
      let serial = 0;
      window.ResizeObserver = class extends window.ResizeObserver {
        constructor(callback) {
          const id = ++serial;
          super((entries, observer) => {
            push(
              id,
              ...entries.map((e) => [label(e.target), e.contentRect.width, e.contentRect.height]),
            );
            callback(entries, observer);
          });
        }
      };
      document.addEventListener("click", (e) => push("click", label(e.target)), true);
      window.addEventListener("resize", () => push("size", innerWidth, innerHeight));
      window.addEventListener("error", (e) => {
        if (/ResizeObserver/.test(e.message))
          console.info(
            "__observer__" + JSON.stringify({ size: [innerWidth, innerHeight], recent }),
          );
      });
    });
  // The Windows WebKit media backend changes videoWidth to the size of the
  // output plane after playback starts. Record the source before that switch.
  await page.addInitScript(() => {
    window.reelMetadata = {};
    document.addEventListener(
      "loadedmetadata",
      (event) => {
        const video = event.target;
        if (!(video instanceof HTMLVideoElement)) return;
        const id = video.closest("dialog .reel")?.dataset.id;
        if (id) window.reelMetadata[id] = [video.videoWidth, video.videoHeight];
      },
      true,
    );
  });
  page.on("pageerror", (error) => {
    (entry.stages ??= []).push(entry.step || "first scene");
    entry.errors.push(error.message.slice(0, 160));
  });
  page.on("console", (message) => {
    if (message.type() === "info" && message.text().startsWith("__observer__"))
      (entry.resize ??= []).push({ step: entry.step, ...JSON.parse(message.text().slice(12)) });
    if (message.type() !== "error") return;
    const text = message.text().slice(0, 180);
    // Chrome's resizes-content directive is ignored by Windows WebKit.
    if (/Viewport argument key "interactive-widget" not recognized/.test(text))
      entry.notices.push(text);
    else entry.errors.push(text);
  });
  await page.goto(url + "?scene=marine&sheet=catalog&lang=zh-Hant", { timeout: 65000 });
  await page.waitForSelector("dialog .reel");
  assert.equal(await page.locator("dialog .reel").getAttribute("data-id"), "marine");
  await live(page);
  await page.waitForFunction(() => document.querySelector("dialog video")?.currentTime > 0.1);
  entry.start = await page.evaluate(() => {
    const v = document.querySelector("dialog video");
    return {
      time: v.currentTime,
      url: v.currentSrc.split(":")[0],
      duration: v.duration,
      encoded: window.reelMetadata.marine,
      playbackSize: [v.videoWidth, v.videoHeight],
      viewport: [v.clientWidth, v.clientHeight],
      rows: document.querySelectorAll("dialog .catalog-item").length,
      scroll: document.documentElement.scrollWidth,
      audio: typeof AudioContext !== "undefined",
      mutedButtonsDisabled: Array.from(document.querySelectorAll("[data-sound-toggle]")).every(
        (b) => b.disabled,
      ),
    };
  });
  assert.equal(entry.start.scroll, 390);
  assert.equal(entry.start.rows, 13);
  assert.deepEqual(entry.start.encoded, [1056, 528]);
  const [width, height] = entry.start.playbackSize;
  assert(width >= Math.min(entry.start.viewport[0], 1056) - 1);
  assert(height >= Math.min(entry.start.viewport[1], 528) - 1);
  assert(Math.abs(width - 2 * height) <= 1);
  assert.equal(entry.start.duration, 4.8);
  assert.equal(entry.start.mutedButtonsDisabled, !entry.start.audio);
  await snap(page, engine + "-catalog");
  await page.locator("dialog .reel-steps button:last-child").click();
  await page.locator("dialog .reel[data-id=seismic] video[data-ready]").waitFor();
  const slider = page.locator("dialog .reel-scrub input:enabled");
  await slider.press("End");
  await slider.press("ArrowLeft");
  await page.waitForFunction(() => {
    const v = document.querySelector("dialog video");
    return v?.paused && !v.seeking && v.currentTime > 4.6;
  });
  entry.seek = await page.locator("dialog video").evaluate((v) => v.currentTime);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(460);
  await snap(page, engine + "-side");
  await page.evaluate(() => {
    window.states = [];
    const read = () => {
      const text = document
        .querySelector("[data-world=seismic] .world-broadcast")
        ?.textContent.trim();
      if (text && text !== window.states.at(-1)) window.states.push(text);
    };
    new MutationObserver(read).observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  await page.locator("dialog .reel-enter").click();
  await live(page, "seismic");
  await page.waitForTimeout(340);
  entry.load = await page.evaluate(() => window.states);
  assert.deepEqual(entry.load, ["LOAD", "LIVE"]);
  const box = await page.locator(".world-window").boundingBox();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.62);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.31, { steps: 12 });
  await page.waitForTimeout(220);
  await snap(page, engine + "-direct");
  await page.mouse.up();
  await page.waitForTimeout(320);
  entry.commands = await page
    .locator(".command-reading")
    .evaluateAll((elements) => elements.map((e) => Number(e.dataset.value)));
  assert(entry.commands.some((x) => Math.abs(x) > 10));
  await page.locator(".feedback-icon").click();
  await page.locator(".gesture-lesson [data-lesson=pair]").click();
  await page.waitForTimeout(1150);
  await snap(page, engine + "-lesson");
  if (process.env.EXTENDED) await additional(page, engine, entry);
  assert.deepEqual(entry.errors, []);
  await page.close();
}

(async () => {
  const [server, origin] = await serveDist();
  const report = {};
  try {
    for (const engine of (process.env.ENGINES || "webkit,firefox").split(",")) {
      assert(["webkit", "firefox"].includes(engine));
      const entry = (report[engine] = { errors: [], notices: [] });
      let browser;
      try {
        browser = await pw[engine].launch();
        entry.version = browser.version();
        await check(browser, engine, origin + base, entry);
        entry.pass = true;
      } catch (error) {
        entry.pass = false;
        const page = browser?.contexts()[0]?.pages()[0];
        if (page) await snap(page, engine + "-problem").catch(() => {});
        entry.failure = String(error.message).slice(0, 390);
        process.exitCode = 1;
      } finally {
        await browser?.close();
        save("engines", report);
        console.log(
          engine,
          JSON.stringify({
            ...entry,
            layouts: entry.layouts?.length,
            issues: entry.issues?.length,
          }).slice(0, 900),
        );
      }
    }
  } finally {
    server.close();
  }
})();
