// Local offline asset build. Read the exact RGB half floats used by Three
// (including its roughness mips) and delta-compress without quantization.
// Re-run after changing the studio cards or updating Three.
import { createServer } from "vite";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.HEXAMOTION_PLAYWRIGHT || "playwright",
);
const server = await createServer({
  configFile: false,
  optimizeDeps: {
    entries: ["lib/photostage.ts"],
    include: ["three", "three/addons/environments/RoomEnvironment.js"],
  },
  server: { host: "127.0.0.1", port: 0, watch: null, hmr: false },
  logLevel: "error",
});
const dir = process.env.MAPS_OUT || "public/stage";
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.HEXAMOTION_CHROMIUM || undefined });
  const p = await browser.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 250));
  });
  await p.route("**/lighting.html", (r) =>
    r.fulfill({ contentType: "text/html", body: "<title>Studio lighting</title>" }),
  );
  await p.goto(server.resolvedUrls.local[0] + "lighting.html");
  await mkdir(dir, { recursive: true });
  for (const name of ["softboxes", "room"]) {
    const result = await p.evaluate(async (key) => {
      const [{ T, RoomEnvironment }, { softboxes }] = await Promise.all([
        import("/visual-qa/reel-stage.mjs"),
        import("/lib/photostage.ts"),
      ]);
      const gl = new T.WebGLRenderer({ powerPreference: "high-performance" });
      const room = new RoomEnvironment(),
        pm = new T.PMREMGenerator(gl);
      const target = key === "softboxes" ? softboxes(gl) : pm.fromScene(room, 0.035);
      const { width: w, height: h } = target;
      const data = new Uint16Array(w * h * 4);
      gl.readRenderTargetPixels(target, 0, 0, w, h, data);
      let high = 0,
        dark = 0,
        negative = 0;
      const size = w * h;
      // Keep the channels and high/low bytes in separate planes for gzip.
      const packed = new Uint8Array(size * 6);
      for (let channel = 0; channel < 3; channel++) {
        let previous = 0;
        for (let i = 0; i < size; i++) {
          const raw = data[i * 4 + channel],
            value = T.DataUtils.fromHalfFloat(raw);
          if (!Number.isFinite(value)) throw Error("Invalid radiance");
          if (value === 0) dark++;
          if (value < 0) negative++;
          high = Math.max(value, high);
          const delta = (raw - previous) & 65535;
          previous = raw;
          packed[size * (channel * 2) + i] = delta & 255;
          packed[size * (channel * 2 + 1) + i] = delta >> 8;
        }
      }
      let body = "";
      for (let i = 0; i < packed.length; i += 24576)
        body += String.fromCharCode(...packed.subarray(i, i + 24576));
      const failure = gl.getContext().getError();
      room.dispose();
      target.dispose();
      pm.dispose();
      gl.dispose();
      gl.forceContextLoss();
      return { w, h, high, dark, negative, failure, encoded: btoa(body) };
    }, name);
    const { encoded, ...stats } = result;
    assert(stats.high > 1 && stats.failure === 0, JSON.stringify(stats));
    const raw = Buffer.from(encoded, "base64");
    const file = gzipSync(raw, { level: 9 });
    console.log(name, JSON.stringify(stats), raw.length, "=>", file.length);
    await writeFile(dir + "/" + name + "-186.bin", file);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
