// The same texture must survive a context restore, but a cancelled factory
// must not keep a large staging bitmap alive. Exercise real browser paths.
const { serveDist, base } = require("./server.cjs");
const { save, live } = require("./kit.cjs");
const assert = require("node:assert/strict");
const pw = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");

function observe() {
  const decode = window.createImageBitmap;
  const log = (window.bufferCheck = {
    held: 0,
    opened: 0,
    closed: 0,
    rejected: 0,
    double: 0,
    uploads: [],
    mode: "active",
  });
  if (!decode) return;
  const pictures = new WeakSet(),
    closed = new WeakSet();
  const release = ImageBitmap.prototype.close;
  ImageBitmap.prototype.close = function () {
    if (pictures.has(this)) {
      if (closed.has(this)) log.double++;
      closed.add(this);
      log.closed++;
    }
    return release.call(this);
  };
  window.createImageBitmap = async function (...args) {
    const options = args[1];
    if (
      !(args[0] instanceof Blob) ||
      options?.imageOrientation !== "flipY" ||
      options?.premultiplyAlpha !== "none"
    )
      return decode.apply(this, args);
    if (log.mode === "deny") {
      log.rejected++;
      throw new Error("Injected unsupported bitmap");
    }
    const image = await decode.apply(this, args);
    log.opened++;
    pictures.add(image);
    if (log.mode === "pending") {
      log.held++;
      await new Promise((resolve) => {
        window.resumePicture = resolve;
      });
    }
    return image;
  };
  const gl = WebGL2RenderingContext.prototype;
  const upload = gl.texSubImage2D;
  gl.texSubImage2D = function (...args) {
    const source = args.at(-1);
    if (source?.width >= 3000)
      log.uploads.push([
        source.width,
        source.height,
        pictures.has(source) ? "bitmap" : source.constructor.name,
      ]);
    return upload.apply(this, args);
  };
}

async function check(browser, root, engine, rows, errors) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 820 },
    reducedMotion: "reduce",
  });
  const here = () => page.evaluate(() => JSON.parse(JSON.stringify(window.bufferCheck)));
  const step = async (name) => {
    const report = await here();
    rows.push({ engine, name, ...report });
    save("bitmap-life", { rows, errors });
    console.log(engine, name, report.opened, report.closed, report.rejected);
    assert.equal(report.double, 0);
    return report;
  };
  page.on("pageerror", (e) => errors.push([engine, e.message.slice(0, 180)]));
  page.on("response", (res) => {
    if (res.status() >= 400) errors.push([engine, res.status(), new URL(res.url()).pathname]);
  });
  await page.addInitScript(observe);
  const choose = async (id) => {
    await page.locator(".mast-nav button:first-child").click();
    await page.locator('dialog[open] [data-row="' + id + '"] .catalog-item').click();
  };
  const mode = (which) => page.evaluate((which) => (window.bufferCheck.mode = which), which);
  await page.goto(root + "?scene=flight&lang=zh-Hant", { timeout: 75000 });
  await live(page, "flight");
  const initial = await step("flight");
  assert(initial.uploads.some((v) => v[0] === 3072));
  const supports = await page.evaluate(() => !!window.createImageBitmap);
  if (!supports) return;
  assert.equal(initial.opened, 1);
  assert.equal(initial.closed, 0);
  assert(initial.uploads.some((v) => v[0] === 3072 && v[2] === "bitmap"));
  await choose("driving");
  await live(page, "driving");
  const second = await step("driving");
  assert.equal(second.opened, 2);
  assert.equal(second.closed, 1);
  assert(second.uploads.some((v) => v[0] === 4096 && v[2] === "bitmap"));
  await mode("deny");
  await choose("camera");
  await live(page, "camera");
  const fallback = await step("blocked");
  assert.equal(fallback.rejected, 1);
  assert.equal(fallback.closed, 2);
  assert(fallback.uploads.some((v) => v[0] === 3072 && v[2] === "HTMLImageElement"));
  await mode("pending");
  await choose("flight");
  await page.waitForFunction(() => window.bufferCheck.held === 1);
  await page.locator(".world-loading").waitFor();
  await step("decode");
  await page.locator(".sb-leave").click();
  await page.locator('.studio[data-manual="true"]').waitFor();
  await page.evaluate(() => window.resumePicture());
  await page.waitForFunction(() => window.bufferCheck.closed === window.bufferCheck.opened);
  const escaped = await step("cancel");
  assert.equal(escaped.closed, 3);
  await mode("active");
  await choose("flight");
  await live(page, "flight");
  const resumed = await step("return");
  assert.equal(resumed.opened, 4);
  assert.equal(resumed.closed, 3);
  await choose("marine");
  await live(page, "marine");
  const last = await step("release");
  assert.equal(last.closed, 4);
  await page.close();
}

(async () => {
  const [server, origin] = await serveDist(),
    rows = [],
    errors = [];
  try {
    for (const engine of (process.env.ENGINES || "chromium").split(",")) {
      const browser = await pw[engine].launch(
        engine === "chromium" ? { executablePath: process.env.HEXAMOTION_CHROMIUM } : undefined,
      );
      try {
        await check(browser, origin + base, engine, rows, errors);
      } catch (error) {
        console.log(engine, error.message.slice(0, 290));
        errors.push([engine, error.stack.slice(0, 640)]);
      } finally {
        await browser.close();
        save("bitmap-life", { rows, errors });
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    server.close();
  }
})();
