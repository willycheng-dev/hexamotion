// Offline only. Each clip is captured from the actual Three scene and fixed-step simulation.
// From the project root, set HEXAMOTION_CHROMIUM and run node visual-qa/render-reel.mjs [worldId ...].
import fs from "node:fs/promises";
import path from "node:path";
import { createServer } from "vite";
import { createRequire } from "node:module";
import { silentClip } from "./avc-file.mjs";
const { chromium } = createRequire(import.meta.url)(
  process.env.HEXAMOTION_PLAYWRIGHT || "playwright",
);
const server = await createServer({
  configFile: false,
  resolve: { alias: { "@": process.cwd() } },
  optimizeDeps: { entries: ["visual-qa/reel-stage.mjs", "lib/worlds/*.ts", "lib/simulation.ts"] },
  server: { host: "127.0.0.1", port: 4521, strictPort: false, hmr: false },
  logLevel: "error",
});
const folder = path.resolve("public/worlds/previews");
await fs.mkdir("work/reel", { recursive: true });
let browser;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch({ executablePath: process.env.HEXAMOTION_CHROMIUM || undefined });
  const seed = await browser.newPage();
  // Only the offline capture module is loaded. The application entry never runs.
  const open = async (p) => {
    await p.route(url + "record.html", (r) =>
      r.fulfill({ contentType: "text/html", body: "<!DOCTYPE html><style>body{margin:0}</style>" }),
    );
    await p.goto(url + "record.html");
  };
  await open(seed);
  const ids = await seed.evaluate(async () => (await import("/lib/worlds/types.ts")).worldIds);
  await seed.close();
  const chosen = process.argv.slice(2);
  for (const id of ids.filter((s) => !chosen.length || chosen.includes(s))) {
    const page = await browser.newPage({ viewport: { width: 1056, height: 528 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 650));
    });
    await open(page);
    const data = await page.evaluate(async (id) => {
      const { Simulation, DT } = await import("/lib/simulation.ts");
      const { ApplicationSession } = await import("/lib/applications.ts");
      const { worldDisplay } = await import("/lib/worlds/display.ts");
      const module = await import("/lib/worlds/" + id + ".ts");
      const create =
        module[
          {
            flight: "createFlightWorld",
            driving: "createDrivingWorld",
            marine: "createMarineWorld",
            seismic: "createSeismicWorld",
          }[id] || "createWorld"
        ];
      const { T, RoomEnvironment } = await import("/visual-qa/reel-stage.mjs");
      const sim = await Simulation.create(),
        app = new ApplicationSession(sim);
      if (!app.select(id)) throw Error(id);
      const w = 1056,
        h = 528,
        fps = 30,
        steps = Math.round(1 / DT / fps);
      const gl = new T.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true,
      });
      gl.setSize(w, h);
      document.body.append(gl.domElement);
      gl.outputColorSpace = T.SRGBColorSpace;
      gl.toneMapping = T.ACESFilmicToneMapping;
      gl.toneMappingExposure = 1.03;
      gl.shadowMap.enabled = true;
      gl.shadowMap.type = T.PCFShadowMap;
      const pm = new T.PMREMGenerator(gl),
        room = new RoomEnvironment();
      const env = pm.fromScene(room, 0.035);
      room.dispose();
      pm.dispose();
      const mgr = new T.LoadingManager();
      const loaded = new Promise((ok, bad) => {
        mgr.onLoad = ok;
        mgr.onError = (src) => bad(Error(src));
      });
      mgr.itemStart("capture");
      const view = create(mgr);
      mgr.itemEnd("capture");
      if (!view.scene.environment) view.scene.environment = env.texture;
      await loaded;
      const { WorldLens } = await import("/lib/worlds/world-lens.ts");
      const lens = new WorldLens(gl);
      const shot = { camera: 0, variant: 0, tier: 2, instant: true };
      const tile = document.createElement("canvas");
      tile.width = 594;
      tile.height = 342;
      const paint = tile.getContext("2d");
      let thumbnail;
      const b64 = (raw) => {
        const a = new Uint8Array(raw);
        let s = "";
        for (let i = 0; i < a.length; i += 16384)
          s += String.fromCharCode(...a.subarray(i, i + 16384));
        return btoa(s);
      };
      const frames = [],
        trace = [],
        shots = [];
      let config = null,
        error,
        poster;
      const encoder = new VideoEncoder({
        output: (c, m) => {
          if (m.decoderConfig?.description) config = b64(m.decoderConfig.description);
          const a = new Uint8Array(c.byteLength);
          c.copyTo(a);
          frames.push({ ts: c.timestamp, bytes: b64(a), key: c.type === "key" });
        },
        error: (e) => {
          error = e;
        },
      });
      encoder.configure({
        codec: "avc1.4d401f",
        width: w,
        height: h,
        framerate: fps,
        bitrate: 2360000,
        latencyMode: "realtime",
        hardwareAcceleration: "prefer-software",
        avc: { format: "avc" },
      });
      const ease = (x) => {
        x = Math.min(1, Math.max(0, x));
        return x * x * (3 - 2 * x);
      };
      const warmup =
        { driving: 94, seismic: 102, rail: 60, marine: 37, cinema: 40, balance: 4, docking: 10 }[
          id
        ] ?? 24;
      const channel = worldDisplay[id].right;
      for (let i = -warmup; i < 144; i++) {
        const t = i / fps,
          a = Math.sin(t * 1.33 - 0.55),
          b = Math.sin(t * 0.97);
        const [x, y] = {
          flight: [a * 0.95, b * 0.54],
          driving: [0.62 * Math.sin(t * 1.46), 0.7],
          marine: [0.22 * b, 0.88],
          seismic: [a * 0.28, 0.8],
          optics: [0.82 * Math.cos(t * 1.45), 0.71 * a],
          docking: [-0.53 + 1.03 * ease(t / 2.4), 0.48 - 0.88 * ease(t / 2.2)],
          rail: [0.68 * a, 0.7],
          cinema: [0.93, 0.9],
          camera: [a * 0.84, 0.68],
          balance: [0.67, 0.88],
          machining: [0.9, 0.7],
          vibration: [0.1 * b, -0.47],
          photonics: [0.43 + 0.55 * a, -0.28 + 0.16 * b],
        }[id];
        app.setInput(x, y);
        for (let k = 0; k < steps; k++) {
          app.tick();
          sim.tick();
        }
        const f = app.world;
        // Keep the seam at the same angle. The middle cut is a real
        // second camera on the same timeline, including instruments and optics.
        const alt = {
          flight: 1,
          driving: 1,
          marine: 2,
          seismic: 1,
          optics: 1,
          docking: 1,
          rail: 1,
          cinema: 2,
          camera: 2,
          balance: 2,
          machining: 1,
          vibration: 1,
          photonics: 1,
        }[id];
        shot.height = h;
        shot.camera = i >= 61 && i < 114 ? alt : 0;
        shot.variant = shot.camera && ["seismic", "machining", "photonics"].includes(id) ? 1 : 0;
        view.update(f, 2, shot);
        if (i < 0) continue;
        lens.render(view, f, id, shot);
        if (i === 11) {
          paint.drawImage(
            gl.domElement,
            (w - (h * tile.width) / tile.height) * 0.5,
            0,
            (h * tile.width) / tile.height,
            h,
            0,
            0,
            tile.width,
            tile.height,
          );
          thumbnail = tile.toDataURL("image/webp", 0.87).split(",")[1];
        }
        if (i === 0) poster = gl.domElement.toDataURL("image/webp", 0.86).split(",")[1];
        trace.push(+channel[2](f).toFixed(4));
        if ([0, 72, 143].includes(i))
          shots.push(gl.domElement.toDataURL("image/jpeg", 0.88).split(",")[1]);
        const frame = new VideoFrame(gl.domElement, { timestamp: Math.round((i * 1e6) / fps) });
        encoder.encode(frame, { keyFrame: i % 15 === 0 || i === 61 || i === 114 });
        frame.close();
        if (encoder.encodeQueueSize > 4) await encoder.flush();
        if (error) throw error;
      }
      await encoder.flush();
      encoder.close();
      lens.dispose();
      view.dispose?.();
      sim.dispose();
      env.dispose();
      gl.dispose();
      gl.forceContextLoss();
      if (frames.length !== 144) throw Error("Missing frames " + frames.length);
      return { width: w, height: h, fps, frames, config, trace, shots, poster, thumbnail };
    }, id);
    if (errors.length) throw Error(id + ": " + errors.join(", "));
    await fs.writeFile(path.join(folder, id + ".webp"), Buffer.from(data.thumbnail, "base64"));
    const file = silentClip(data);
    await fs.writeFile(path.join(folder, id + ".mp4"), file);
    await fs.writeFile(path.join(folder, id + ".poster.webp"), Buffer.from(data.poster, "base64"));
    await fs.writeFile(
      path.join(folder, id + ".json"),
      JSON.stringify({ fps: data.fps, samples: data.trace }),
    );
    for (const [i, bytes] of data.shots.entries())
      await fs.writeFile("work/reel/" + id + "-" + i + ".jpg", Buffer.from(bytes, "base64"));
    console.log(id, file.length, Math.min(...data.trace), Math.max(...data.trace));
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
