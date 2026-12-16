// Optional cross-engine run with Playwright's WebKit and Firefox binaries.
// Keep this separate from the Chromium/CDP suite so CI never downloads a browser.
const assert = require("node:assert/strict");
const { serveDist, base } = require("./server.cjs");
const { snap, save, live } = require("./kit.cjs");
const pw = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");

async function check(browser, engine, url, entry) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    ...(engine === "webkit" ? { isMobile: true } : {}),
  });
  page.setDefaultTimeout(45000);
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
  page.on("pageerror", (error) => entry.errors.push(error.message.slice(0, 160)));
  page.on("console", (message) => {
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
  await page.locator(".gesture-lesson button").nth(1).click();
  await page.waitForTimeout(1150);
  await snap(page, engine + "-lesson");
  assert.deepEqual(entry.errors, []);
  await page.close();
}

(async () => {
  const [server, origin] = await serveDist();
  const report = {};
  try {
    for (const engine of ["webkit", "firefox"]) {
      const entry = (report[engine] = { errors: [], notices: [] });
      let browser;
      try {
        browser = await pw[engine].launch();
        entry.version = browser.version();
        await check(browser, engine, origin + base, entry);
        entry.pass = true;
      } catch (error) {
        entry.pass = false;
        entry.failure = String(error.message).slice(0, 390);
        process.exitCode = 1;
      } finally {
        await browser?.close();
        save("engines", report);
        console.log(engine, JSON.stringify(entry));
      }
    }
  } finally {
    server.close();
  }
})();
