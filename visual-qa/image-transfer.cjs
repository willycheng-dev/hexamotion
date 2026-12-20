// Distinguish deferred decoding from actual upload cost. Compare the GPU
// textures byte-for-byte before switching any production loading path.
const { serveDist, base } = require("./server.cjs");
const { save } = require("./kit.cjs");
const pw = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");

async function compare(url) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: false });
  if (!gl) return { unsupported: true };
  const modes = ["element", "decoded", "bitmap", "blob"];
  if (!window.createImageBitmap) modes.splice(2);
  const round = (v) => Math.round(v * 10) / 10;
  const phases = [];
  let baseline;
  for (const mode of modes) {
    const start = performance.now();
    const image = new Image();
    image.crossOrigin = "anonymous";
    let map = null,
      payload;
    if (mode === "blob") {
      payload = await (await fetch(url)).blob();
    } else {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error(url));
        image.src = url;
      });
    }
    const linked = performance.now();
    if (mode === "decoded") await image.decode();
    let cost = 0;
    if (mode === "bitmap" || mode === "blob") {
      const job = createImageBitmap(payload ?? image, {
        imageOrientation: "flipY",
        premultiplyAlpha: "none",
        colorSpaceConversion: "none",
      });
      cost = performance.now() - linked;
      map = await job;
    }
    const source = map ?? image;
    const w = source.width,
      h = source.height;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !map);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, w, h);
    const ready = performance.now();
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, source);
    const loaded = performance.now();
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const readback = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, readback);
    const end = performance.now();
    const error = gl.getError();
    if (error) throw new Error("GL " + error);
    gl.deleteFramebuffer(framebuffer);
    gl.deleteTexture(texture);
    if (!baseline) baseline = readback;
    if (baseline.length !== readback.length) throw new Error("Image bounds changed");
    let count = 0,
      peak = 0,
      total = 0,
      active = 0;
    for (let j = 0; j < readback.length; j++) {
      const diff = Math.abs(readback[j] - baseline[j]);
      if (readback[j]) active++;
      if (!diff) continue;
      count++;
      peak = Math.max(peak, diff);
      total += diff * diff;
    }
    if (active < w * h * 1.05) throw new Error("Unlit probe");
    phases.push({
      mode,
      w,
      h,
      sync: round(cost),
      fetch: round(linked - start),
      decode: round(ready - linked),
      upload: round(loaded - ready),
      read: round(end - loaded),
      count,
      peak,
      rmse: Math.sqrt(total / readback.length),
    });
    map?.close();
    await new Promise((r) => requestAnimationFrame(r));
  }
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return { phases };
}

(async () => {
  const [server, origin] = await serveDist();
  const rows = [],
    errors = [];
  try {
    for (const engine of (process.env.ENGINES || "chromium").split(",")) {
      const browser = await pw[engine].launch(
        engine === "chromium" ? { executablePath: process.env.HEXAMOTION_CHROMIUM } : undefined,
      );
      try {
        const page = await browser.newPage();
        await page.route("**/upload-test.html", (r) =>
          r.fulfill({
            status: 200,
            contentType: "text/html",
            body: "<title>Image transfer</title>",
          }),
        );
        const root = origin + base;
        await page.goto(root + "upload-test.html");
        for (const file of (
          process.env.FILES || "flight/oberland.webp,driving/horizon.jpg,flight/alpine-sky.webp"
        ).split(",")) {
          try {
            const result = await page.evaluate(compare, root + "worlds/" + file);
            rows.push({ engine, file, ...result });
            console.log(
              engine,
              file,
              result.phases?.map((p) => [p.mode, p.decode, p.upload, p.count, p.peak]) ||
                "unsupported",
            );
          } catch (e) {
            errors.push([engine, file, e.message.slice(0, 300)]);
          }
          save("image-transfer", { rows, errors });
        }
      } finally {
        await browser.close();
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    server.close();
  }
})();
