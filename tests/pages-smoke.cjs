const assert = require("node:assert/strict");
const { createReadStream } = require("node:fs");
const { stat } = require("node:fs/promises");
const { createServer } = require("node:http");
const { once } = require("node:events");
const path = require("node:path");
const { chromium } = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");

const base = (process.env.PAGES_BASE_PATH ?? "/hexamotion").replace(/\/*$/, "/");
assert.match(base, /^\/(?:[\w.-]+\/)*$/, "Invalid GitHub Pages base path");
const root = path.resolve(__dirname, "../dist");
const runTimeout = process.env.GITHUB_ACTIONS === "true" ? 120_000 : 60_000;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".pdf": "application/pdf",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".vtt": "text/vtt",
  ".md": "text/markdown; charset=utf-8",
};
const live = '[data-world="marine"] .world-broadcast';
const world = '[data-world="marine"] .world-window';
const waveCommand = '.command-reading[data-axis="y"]';
const preview = "#launch-preview";
const source = /Source on GitHub/i;
const repo = "https://github.com/willycheng-dev/hexamotion";

async function serveDist() {
  // Mount the exact deployable artifact under the configured Pages base, not /.
  // An accidental root-relative asset URL must surface as a failed request.
  const app = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      if (!url.pathname.startsWith(base)) return res.writeHead(404).end();
      const rel = decodeURIComponent(url.pathname.slice(base.length));
      let file = path.resolve(root, rel);
      if (file !== root && !file.startsWith(root + path.sep)) return res.writeHead(403).end();
      let info = await stat(file);
      if (info.isDirectory()) {
        file = path.join(file, "index.html");
        info = await stat(file);
      }
      if (!info.isFile()) return res.writeHead(404).end();
      res.writeHead(200, {
        "Content-Type": types[path.extname(file)] || "application/octet-stream",
        "Content-Length": info.size,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      if (req.method === "HEAD") return res.end();
      createReadStream(file)
        .on("error", () => res.destroy())
        .pipe(res);
    } catch {
      res.writeHead(404).end();
    }
  });
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  return [app, "http://127.0.0.1:" + app.address().port];
}

function watchPage(page, origin, expectedBlock = () => false) {
  const issues = [];
  page.on("pageerror", (error) => issues.push(error.message));
  page.on("requestfailed", (request) => {
    const url = request.url();
    const failure = request.failure()?.errorText;
    if (new URL(url).origin === origin && !expectedBlock(url) && failure !== "net::ERR_ABORTED")
      issues.push(`${failure} ${url}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && new URL(response.url()).origin === origin)
      issues.push(`HTTP ${response.status()} ${response.url()}`);
  });
  return () => assert.deepEqual(issues, [], "Browser and same-origin resource errors");
}

async function openMarine(page, origin, suffix = "") {
  const response = await page.goto(origin + base + "?scene=marine&intro=en" + suffix, {
    waitUntil: "domcontentloaded",
    timeout: runTimeout,
  });
  assert.equal(response.status(), 200, "Marine route HTTP response");
}

async function waitLive(page) {
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.textContent?.trim() === "LIVE",
    live,
    { timeout: runTimeout },
  );
  await page.locator(world + " canvas").waitFor({ state: "visible", timeout: runTimeout });
  await page.locator(preview).waitFor({ state: "hidden", timeout: runTimeout });
}

async function dragWave(page, touch = false) {
  const input = page.locator(waveCommand).first();
  const before = Number(await input.getAttribute("data-value"));
  assert.equal(before, 0, "Fresh marine input must be centered");
  const region = page.locator(world);
  await region.scrollIntoViewIfNeeded();
  const box = await region.boundingBox();
  assert.ok(
    box && box.width > 100 && box.height > 40,
    "The world viewport must have a usable size",
  );
  const startX = Math.round(box.x + box.width * 0.65);
  const startY = Math.round(box.y + box.height * 0.62);
  const move = Math.max(25, Math.min(84, Math.round(box.height * 0.36)));
  if (touch) {
    const beforeScroll = await page.evaluate(() => window.scrollY);
    const cdp = await page.context().newCDPSession(page);
    try {
      const send = (type, touchPoints) =>
        cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
      const point = (y) => [{ x: startX, y, id: 0 }];
      await send("touchStart", point(startY));
      for (let i = 1; i <= 4; i++)
        await send("touchMove", point(startY - Math.round((i * move) / 4)));
      await send("touchEnd", []);
      assert.equal(
        await page.evaluate(() => window.scrollY),
        beforeScroll,
        "Touch drag scrolled the page",
      );
    } finally {
      await cdp.detach();
    }
  } else {
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX, startY - move, { steps: 5 });
    await page.mouse.up();
  }
  await page.waitForFunction(
    (selector) => Number(document.querySelector(selector)?.getAttribute("data-value")) > 0,
    waveCommand,
    { timeout: 5_000 },
  );
}

async function launch(withGpu) {
  const args = withGpu
    ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    : ["--disable-webgl", "--disable-webgl2"];
  return chromium.launch({
    executablePath: process.env.HEXAMOTION_CHROMIUM || undefined,
    args,
    headless: true,
  });
}

async function normalSmoke(browser, origin, label, options, touch = false) {
  const page = await browser.newPage({ locale: "zh-TW", ...options });
  const check = watchPage(page, origin);
  try {
    await openMarine(page, origin);
    await waitLive(page);
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    assert.equal(await page.getByRole("link", { name: source }).first().getAttribute("href"), repo);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2),
      label + " has horizontal overflow",
    );
    await dragWave(page, touch);
    check();
    console.log("PASS " + label + " English marine drag");
    if (label !== "desktop" || process.env.HEXAMOTION_SMOKE_SKIP_ZH === "1") return;
    // SwiftShader can keep the old page busy during navigation. Check the
    // document commit here and the new scene's actual readiness in waitLive.
    await Promise.all([
      page.waitForURL((url) => url.searchParams.get("lang") === "zh-Hant", {
        waitUntil: "commit",
        timeout: runTimeout,
      }),
      page.locator("[data-language-switch]").click({ noWaitAfter: true, timeout: runTimeout }),
    ]);
    await waitLive(page);
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-Hant");
    assert.equal(new URL(page.url()).searchParams.get("scene"), "marine");
    assert.ok(await page.getByRole("link", { name: "English", exact: true }).first().isVisible());
    check();
    console.log("PASS language switch preserves marine scene");
  } finally {
    await page.context().close();
  }
}

async function checkFallback(page, state) {
  const view = page.locator(`${preview}[data-state="${state}"]`);
  await view.waitFor({ state: "visible", timeout: runTimeout });
  const link = view.getByRole("link", { name: source });
  assert.equal(
    await link.getAttribute("href"),
    repo,
    "Fallback must expose the public source link",
  );
  assert.ok(await link.isVisible(), "Fallback source link must remain visible");
  await view.getByRole("heading", { name: /Six-axis motion lab/i }).waitFor({ state: "visible" });
  await view.getByRole("status").waitFor({ state: "visible" });
  assert.ok(await view.getByRole("link", { name: "Test results" }).isVisible());
  await page.waitForLoadState("load", { timeout: runTimeout });
  // Script-free entry uses the mechanical still inside noscript. When the
  // launch bootstrap runs but the app fails, the deep link has its own film.
  const still =
    state === "waiting" ? "noscript img.launch-portrait" : ".launch-still img.launch-portrait";
  const shot = await view.locator(still).evaluate((img) => ({
    src: new URL(img.currentSrc || img.src).pathname,
    width: img.naturalWidth,
    complete: img.complete,
    display: getComputedStyle(img).display,
    position: getComputedStyle(img.closest("#launch-preview")).position,
  }));
  assert.equal(
    shot.src,
    base + (state === "waiting" ? "stage/motion.webp" : "worlds/previews/marine.poster.webp"),
    "The selected capture must respect the Pages base path",
  );
  assert.ok(shot.complete && shot.width > 0, "Missing static launch capture");
  if (state === "waiting") {
    assert.equal(shot.display, "block", "Static launch image CSS did not apply");
    assert.equal(await view.locator('noscript a[href$=".mp4"]').count(), 13);
  } else {
    // Codec support varies with the Chromium build. A browser with no AVC
    // must still offer the selected file when inline playback is rejected.
    const action = view.locator(".launch-watch[aria-pressed]:visible, .launch-file:visible");
    await action.first().waitFor({ state: "visible" });
    const download = view.locator(".launch-file");
    assert.equal(
      await download.evaluate((a) => new URL(a.href).pathname),
      base + "worlds/previews/marine.mp4",
    );
    if (await download.isVisible()) {
      assert.equal(await view.getAttribute("data-media"), "missing");
      assert.equal(
        await view
          .locator("video")
          .evaluate((v) => v.canPlayType('video/mp4; codecs="avc1.42E01E"')),
        "",
        "An AVC-capable browser unexpectedly lost its video action",
      );
    }
    const movie = view.locator(".launch-player video");
    await movie.waitFor({ state: "visible" });
    assert.equal(await movie.getAttribute("poster"), base + "worlds/previews/marine.poster.webp");
    assert.equal(await movie.getAttribute("src"), base + "worlds/previews/marine.mp4");
    assert.equal(await view.locator("select:visible").inputValue(), "marine");
    assert.equal(await view.locator("select:visible option").count(), 13);
  }
  assert.equal(shot.position, "fixed", "Static launch layout CSS did not apply");
  assert.notEqual(
    await page
      .locator(live)
      .first()
      .textContent({ timeout: 1000 })
      .catch(() => null),
    "LIVE",
  );
}

async function moduleFailure(browser, origin) {
  const page = await browser.newPage();
  const isModule = (url) => {
    const p = new URL(url).pathname;
    return p.startsWith(base + "assets/") && p.endsWith(".js");
  };
  let blocked = 0;
  const check = watchPage(page, origin, isModule);
  try {
    await page.route(
      (url) => isModule(url),
      (route) => {
        blocked++;
        return route.abort("failed");
      },
    );
    await openMarine(page, origin);
    await checkFallback(page, "module-error");
    assert.ok(
      blocked > 0,
      "Intentional locale-module block did not intercept any JavaScript request",
    );
    check();
    console.log("PASS blocked locale module → launch preview");
  } finally {
    await page.context().close();
  }
}

async function noJavaScript(browser, origin) {
  const page = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const check = watchPage(page, origin);
  try {
    await openMarine(page, origin);
    await page.waitForLoadState("load", { timeout: runTimeout });
    await checkFallback(page, "waiting");
    const region = page.getByRole("region", { name: /Six-axis motion lab/i });
    assert.ok(
      await region.isVisible(),
      "Static launch must have a named region without JavaScript",
    );
    assert.match(await region.getByRole("status").innerText(), /requires JavaScript and WebGL 2/);
    check();
    console.log("PASS JavaScript disabled → accessible static launch preview");
  } finally {
    await page.context().close();
  }
}

async function webglFailure(browser, origin) {
  const page = await browser.newPage();
  const check = watchPage(page, origin);
  try {
    await openMarine(page, origin);
    await checkFallback(page, "webgl-unavailable");
    check();
    console.log("PASS WebGL disabled → launch preview");
  } finally {
    await page.context().close();
  }
}

(async () => {
  const [server, origin] = await serveDist();
  try {
    const regular = await launch(true);
    try {
      await normalSmoke(regular, origin, "desktop", { viewport: { width: 1440, height: 900 } });
      await normalSmoke(
        regular,
        origin,
        "portrait phone",
        {
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        },
        true,
      );
      await normalSmoke(
        regular,
        origin,
        "landscape phone",
        {
          viewport: { width: 844, height: 390 },
          isMobile: true,
          hasTouch: true,
        },
        true,
      );
      await moduleFailure(regular, origin);
      await noJavaScript(regular, origin);
    } finally {
      await regular.close();
    }
    const webglOff = await launch(false);
    try {
      await webglFailure(webglOff, origin);
    } finally {
      await webglOff.close();
    }
  } finally {
    await new Promise((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
