// Deterministic art review on the real render path. Single-world pages release
// their context even for the texture-heavy cases. Normal commands use the built site.
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import {
  measureWorld,
  measureCutting,
  measureBench,
  measureOffice,
  measureCoach,
  measureBridge,
  measureFlight,
} from "./measure-worlds.mjs";
import { flightPath, flightPanels } from "./measure-flight-path.mjs";
import { sampleDisplays } from "./display-sampling.mjs";
import { checkStreet } from "./street-motion.mjs";
import { timelineFrames } from "./timeline-frames.mjs";
import { lightPlane } from "./light-plane.mjs";
import { checkAxles, rearImage } from "./axle-test.mjs";
import { createServer } from "vite";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.HEXAMOTION_PLAYWRIGHT || "playwright",
);
const env = process.env,
  out = env.QA_OUT || "work/frames";
const server = await createServer({
  configFile: false,
  resolve: { alias: { "@": process.cwd() } },
  optimizeDeps: {
    entries: [
      "visual-qa/reel-stage.mjs",
      "lib/worlds/*.ts",
      "lib/simulation.ts",
      ...(env.VIEWS === "all" ? ["app/world-shot.tsx"] : []),
    ],
  },
  server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, watch: null },
  logLevel: "error",
});
await fs.mkdir(out, { recursive: true });
const specific = (env.VIEWS || "0.0").split(",").map((s) => s.split(".").map(Number));
const sizes = (env.SIZES || "1120x625").split(",").map((s) => s.split("x").map(Number));
const times = (env.TIMES || "3.25").split(",").map(Number);
const report = { errors: [], frames: [] };
let browser;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch({ executablePath: env.HEXAMOTION_CHROMIUM || undefined });
  const open = async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await p.route(url + "check.html", (r) =>
      r.fulfill({ contentType: "text/html", body: "<!doctype html><style>body{margin:0}</style>" }),
    );
    await p.goto(url + "check.html");
    return p;
  };
  const seed = await open(),
    all = await seed.evaluate(async () => (await import("/lib/worlds/types.ts")).worldIds);
  const sweep =
    env.VIEWS === "all"
      ? await seed.evaluate(async () => {
          const { opticsMenu } = await import("/app/world-shot.tsx");
          return Object.fromEntries(
            Object.entries(opticsMenu).map(([id, { views, options }]) => [
              id,
              options.flatMap((_, variant) => views.map((__, camera) => [camera, variant])),
            ]),
          );
        })
      : null;
  await seed.close();
  const ids = env.SHOTS ? env.SHOTS.split(",") : all;
  const pipeline = await fs.access("lib/worlds/world-lens.ts").then(
    () => true,
    () => false,
  );
  for (const id of ids) {
    const views = sweep ? sweep[id] : specific;
    const seen = new Map();
    const page = await open();
    const problem = (t) => {
      console.log(id, t.slice(0, 780));
      report.errors.push([id, t.slice(0, 3000)]);
    };
    page.on("pageerror", (e) => problem(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" || /GL_INVALID_|GL_OUT_OF_MEMORY/.test(m.text())) problem(m.text());
    });
    page.setDefaultTimeout(65000);
    try {
      await page.evaluate(
        async ({ id, pipeline, inputs }) => {
          const { Simulation, DT } = await import("/lib/simulation.ts");
          const { ApplicationSession } = await import("/lib/applications.ts");
          const mod = await import("/lib/worlds/" + id + ".ts");
          const make =
            mod[
              {
                flight: "createFlightWorld",
                driving: "createDrivingWorld",
                marine: "createMarineWorld",
                seismic: "createSeismicWorld",
              }[id] || "createWorld"
            ];
          const { T, RoomEnvironment } = await import("/visual-qa/reel-stage.mjs");
          const s = await Simulation.create(),
            app = new ApplicationSession(s);
          if (!app.select(id)) throw Error(id);
          const gl = new T.WebGLRenderer({
            antialias: true,
            alpha: false,
            powerPreference: "high-performance",
            preserveDrawingBuffer: true,
          });
          document.body.append(gl.domElement);
          gl.outputColorSpace = T.SRGBColorSpace;
          gl.toneMapping = T.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.03;
          gl.shadowMap.enabled = true;
          gl.shadowMap.type = T.PCFShadowMap;
          const pm = new T.PMREMGenerator(gl),
            room = new RoomEnvironment(),
            map = pm.fromScene(room, 0.035);
          pm.dispose();
          room.dispose();
          const mgr = new T.LoadingManager();
          const loaded = new Promise((ok, fail) => {
            mgr.onLoad = ok;
            mgr.onError = (src) => fail(Error(src));
          });
          mgr.itemStart("check");
          const world = make(mgr);
          mgr.itemEnd("check");
          if (!world.scene.environment) world.scene.environment = map.texture;
          await loaded;
          const lens = pipeline
            ? new (await import("/lib/worlds/world-lens.ts")).WorldLens(gl)
            : null;
          window.frame = { T, s, app, gl, world, map, lens, DT, id, inputs };
        },
        { id, pipeline, inputs: env.INPUT?.split(",").map(Number) },
      );
      for (const [ti, t] of times.entries())
        for (const [w, h] of sizes)
          for (const [camera, variant = 0] of views) {
            const tag = sizes.filter(([width]) => width === w).length > 1 ? w + "x" + h : w;
            const name =
              id + "-" + camera + variant + "-" + tag + (times.length > 1 ? "-t" + ti : "");
            const result = await page.evaluate(
              ({ camera, variant, t, w, h, tier, thumbs, check }) => {
                const { s, app, gl, world, lens, DT, id, inputs } = window.frame;
                gl.setSize(w, h);
                let count = 0;
                const prefs = { camera, variant, tier, height: h, instant: true };
                function pose() {
                  world.update(app.world, w / h, prefs);
                  world.camera.updateMatrixWorld();
                }
                while (s.time < t - DT / 2) {
                  if (++count > 9000 || s.paused || s.estop)
                    throw Error("Clock stopped at " + s.time);
                  const a = s.time;
                  app.setInput(
                    inputs ? inputs[0] : Math.sin(0.8 * a) * 0.54,
                    inputs ? inputs[1] : 0.42 * Math.sin(a * 0.54),
                  );
                  app.tick();
                  s.tick();
                  if (count % 12 === 0) pose();
                }
                pose();
                for (let i = 0; i < 3; i++) {
                  if (lens) lens.render(world, app.world, id, prefs);
                  else gl.render(world.scene, world.camera);
                }
                const stats = lens?.stats || gl.info.render;
                let contrast;
                if (check) {
                  const code = gl.getContext().getError();
                  if (code) throw Error("WebGL " + code);
                  const sample = document.createElement("canvas");
                  sample.width = 108;
                  sample.height = 60;
                  const pen = sample.getContext("2d");
                  pen.drawImage(gl.domElement, 0, 0, sample.width, sample.height);
                  const b = pen.getImageData(0, 0, sample.width, sample.height).data;
                  let sum = 0,
                    sq = 0;
                  for (let i = 0; i < b.length; i += 4) {
                    const lum = (b[i] + 2 * b[i + 1] + b[i + 2]) / 4;
                    sum += lum;
                    sq += lum * lum;
                  }
                  contrast = Math.sqrt((sq * 4) / b.length - ((sum * 4) / b.length) ** 2);
                  if (!(contrast > 2 && stats.calls > 1))
                    throw Error("Empty frame " + JSON.stringify({ id, camera, variant, contrast }));
                }
                const source =
                  thumbs && lens ? lens.photo(world, app.world, id, prefs) : gl.domElement;
                const data = source.toDataURL(
                  thumbs ? "image/webp" : "image/jpeg",
                  thumbs ? 0.91 : 0.96,
                );
                return {
                  stats: {
                    id,
                    camera,
                    variant,
                    w,
                    h,
                    contrast,
                    t: s.time,
                    draws: stats.calls,
                    triangles: stats.triangles,
                    gpu: gl.info.memory,
                    eye: world.camera.position.toArray(),
                    fov: world.camera.fov,
                  },
                  data: data.split(",")[1],
                };
              },
              {
                camera,
                variant,
                t,
                w,
                h,
                tier: +(env.TIER ?? 2),
                thumbs: !!env.THUMBS,
                check: !!env.AUDIT_PIXELS,
              },
            );
            await fs.writeFile(
              path.resolve(out, name + (env.THUMBS ? ".webp" : ".jpg")),
              Buffer.from(result.data, "base64"),
            );
            if (env.PRINT_AA) {
              result.stats.print = await page.evaluate(
                async (opts) => (await import("/visual-qa/print-sampling.mjs")).samplePrint(opts),
                { shot: { camera, variant } },
              );
            }
            if (env.DISPLAYS && w === sizes[0][0] && ti === 0) {
              result.stats.screens = await page.evaluate(sampleDisplays, { camera, variant });
              for (const raster of result.stats.screens) {
                if (
                  !raster.mip ||
                  raster.width % 8 ||
                  raster.height % 8 ||
                  !(raster.configured < 1.5 && raster.configured < raster.bilinear * 0.85 + 0.5)
                )
                  problem(name + " minification " + JSON.stringify(raster));
              }
            }
            if (env.AUDIT_PIXELS) {
              result.stats.audio = await page.evaluate(
                async (shot) => (await import("/visual-qa/audio-room.mjs")).listenToFrame(shot),
                { camera, variant },
              );
            }
            if (env.THUMBS) {
              await fs.mkdir("public/worlds/views", { recursive: true });
              await fs.writeFile(
                "public/worlds/views/" +
                  id +
                  "-" +
                  camera +
                  (variant ? "-v" + variant : "") +
                  ".webp",
                Buffer.from(result.data, "base64"),
              );
            }
            if (id === "driving" && env.REAR && camera === 1) {
              const rear = await page.evaluate(rearImage);
              await fs.writeFile(
                path.resolve(out, name + "-rear.jpg"),
                Buffer.from(rear, "base64"),
              );
            }
            if (sweep) {
              const digest = createHash("sha256").update(result.data, "base64").digest("hex");
              const key = t + "-" + w + "-" + h + "-" + digest;
              if (seen.has(key)) problem(name + " identical to " + seen.get(key));
              seen.set(key, name);
              result.stats.sha256 = digest;
            }
            report.frames.push(result.stats);
            console.log(name, result.stats.draws, result.stats.triangles);
          }
      if ((id === "camera" || id === "balance") && env.CONTACT) {
        const stats = await page.evaluate(measureWorld);
        console.log("Alignment", JSON.stringify(stats));
        await fs.writeFile(path.resolve(out, id + ".json"), JSON.stringify(stats, null, 2));
        assert.ok(stats.samples > 300 && stats.maxDisplacement > 1);
        assert.ok(stats.maxDiff < 0.08);
        if (id === "camera")
          assert.ok(
            stats.radius < 0.96 && stats.clearance > 1.04,
            "The sensor paths left the frame or passed behind the bust.",
          );
        if (id === "balance") {
          assert.ok(stats.angleError < 0.005 && stats.minSole > -0.002 && stats.maxSole < 0.002);
          assert.ok(
            stats.minFree > 0.025 &&
              stats.maxLength - stats.minLength > 0.006 &&
              stats.gesture > 0.01,
          );
        }
      }
      if ((id === "vibration" || id === "photonics") && env.CONTACT) {
        const stats = await page.evaluate(measureBench);
        console.log("Alignment", JSON.stringify(stats));
        await fs.writeFile(path.resolve(out, id + ".json"), JSON.stringify(stats, null, 2));
      }
      if (id === "machining" && env.CONTACT) {
        const runs = await page.evaluate(measureCutting);
        console.log("Milling", JSON.stringify(runs));
        await fs.writeFile(path.resolve(out, id + ".json"), JSON.stringify(runs, null, 2));
        for (const r of runs) {
          assert.ok(Math.abs(r.removed - runs[0].removed) < 1e-5 && r.removed > 100);
          assert.ok(r.maxError < 1e-5);
        }
      }
      if ((id === "rail" || id === "marine") && env.CONTACT) {
        const stats = await page.evaluate(id === "rail" ? measureCoach : measureBridge);
        console.log("Cabin", JSON.stringify(stats));
        await fs.writeFile(path.resolve(out, id + "-cabin.json"), JSON.stringify(stats, null, 2));
      }
      if (id === "flight" && env.CONTACT) {
        const stats = await page.evaluate(measureFlight);
        console.log("Flight", JSON.stringify(stats));
        await fs.writeFile(path.resolve(out, "flight.json"), JSON.stringify(stats, null, 2));
      }
      if (id === "seismic" && env.CONTACT) {
        const mounts = await page.evaluate(checkStreet);
        console.log("Street", JSON.stringify(mounts));
        await fs.writeFile(path.resolve(out, "streets.json"), JSON.stringify(mounts, null, 2));
        const stats = await page.evaluate(measureOffice);
        console.log("Office", JSON.stringify(stats));
        await fs.writeFile(path.resolve(out, "office.json"), JSON.stringify(stats, null, 2));
      }
      if (id === "driving" && env.CONTACT) {
        const stats = await page.evaluate(checkAxles);
        console.log("Axles", JSON.stringify(stats));
        await fs.writeFile(path.resolve(out, "axles.json"), JSON.stringify(stats, null, 2));
      }
      if (env.TRANSPORT) {
        const stats = await page.evaluate(
          timelineFrames,
          id === "machining" && env.TRANSPORT === "long",
        );
        await fs.writeFile(
          path.resolve(out, id + "-transport.json"),
          JSON.stringify(stats, null, 2),
        );
        console.log("Seek", id, stats.seek.changed, stats.jump.changed, stats.back.changed);
        for (const point of [stats.seek, stats.jump, stats.back]) {
          assert.ok(
            point.mean < 0.012 && point.changed <= 24,
            id + " timeline " + JSON.stringify(point),
          );
          if (point.volume) {
            assert.ok(point.volume[0] > 0 && point.volume[0] === point.volume[1]);
            assert.equal(point.chips[0], point.chips[1]);
          }
        }
        assert.ok(stats.variation.changed > 60, id + " frozen timeline");
      }
      if (env.TRANSPORT === "long" && ["camera", "vibration", "seismic", "driving"].includes(id)) {
        if (id === "seismic") {
          const street = await page.evaluate(timelineFrames, { camera: 3, variant: 0 });
          await fs.writeFile(
            path.resolve(out, "street-transport.json"),
            JSON.stringify(street, null, 2),
          );
          for (const p of [street.seek, street.jump, street.back])
            assert.ok(p.mean < 0.012 && p.changed <= 24, id + " street " + JSON.stringify(p));
          assert.ok(street.variation.changed > 60, "Frozen street");
        }
        const aux = { camera: [3, 1], vibration: [3, 0], seismic: [2, 2], driving: [1, 3] }[id];
        const stats = await page.evaluate(timelineFrames, { camera: aux[0], variant: aux[1] });
        await fs.writeFile(
          path.resolve(out, id + "-detail-transport.json"),
          JSON.stringify(stats, null, 2),
        );
        console.log("Detail", id, stats.seek.changed, stats.jump.changed, stats.back.changed);
        for (const p of [stats.seek, stats.jump, stats.back])
          assert.ok(p.mean < 0.012 && p.changed <= 24, id + " detail " + JSON.stringify(p));
        assert.ok(stats.variation.changed > 60, id + " frozen detail");
      }
      if (id === "flight" && env.CONTACT) {
        const stats = await page.evaluate(flightPath);
        await fs.writeFile(path.resolve(out, "flight-path.json"), JSON.stringify(stats, null, 2));
        for (const { replacement, crossing } of stats.transitions) {
          assert.ok(replacement.range > 20 && crossing.range > 20, "Unexposed terrain");
          assert.ok(
            replacement.mean < 0.07 && replacement.changed < 120,
            JSON.stringify(replacement),
          );
          assert.ok(crossing.mean < 0.1 && crossing.changed < 300, JSON.stringify(crossing));
        }
      }
      if (id === "flight" && env.MATERIALS) {
        const details = await page.evaluate(flightPanels);
        for (const [part, encoded] of Object.entries(details)) {
          await fs.writeFile(
            path.resolve(out, "flight-" + part + ".jpg"),
            Buffer.from(encoded, "base64"),
          );
        }
      }
      if (env.PLANE && ids[0] === id) {
        const values = await page.evaluate(lightPlane);
        await fs.writeFile(path.resolve(out, "fields.json"), JSON.stringify(values, null, 2));
        for (const value of values) {
          const { corner, stripe, lo, hi } = value;
          assert.ok(
            corner ? stripe > 3 && lo > 30 : stripe < 1 && hi - lo < 5,
            JSON.stringify(value),
          );
        }
      }
      await page.evaluate(() => {
        const { s, gl, lens, world, map } = window.frame;
        lens?.dispose();
        world.dispose?.();
        s.dispose();
        map.dispose();
        gl.dispose();
        gl.forceContextLoss();
      });
    } catch (e) {
      problem(String(e));
    } finally {
      await page.close();
      await fs.writeFile(path.resolve(out, "report.json"), JSON.stringify(report, null, 2));
    }
  }
  if (env.DISPLAYS && sweep) {
    const live = report.frames.flatMap((f) => f.screens || []);
    const sources = new Set(live.filter((r) => r.rms > 1).map((r) => r.id));
    for (const id of ids)
      if (id !== "docking" && id !== "cinema" && !sources.has(id))
        report.errors.push([id, "Missing a live LCD capture"]);
    await fs.writeFile(path.resolve(out, "report.json"), JSON.stringify(report, null, 2));
    console.log("Displays", live.length, "sources", sources.size);
  }
  assert.deepEqual(report.errors, []);
  if (sweep) {
    const count = ids.reduce((n, id) => n + sweep[id].length, 0) * sizes.length * times.length;
    assert.equal(report.frames.length, count, "Every menu option must render");
  }
  if (env.SHEETS) {
    const files = (await fs.readdir(out)).filter((n) => n.endsWith(".jpg"));
    for (const [w, h] of sizes) {
      const tag = sizes.filter(([width]) => width === w).length > 1 ? w + "x" + h : w;
      const names = files.filter(
        (f) =>
          ids.some((id) => f.startsWith(id + "-")) &&
          new RegExp("-" + tag + "(-t[0-9]+)?\\.jpg$").test(f),
      );
      if (!names.length) continue;
      const tall = h > w,
        cols = Math.min(tall ? 6 : 2, names.length),
        width = tall ? 212 : 546,
        height = Math.round((width * h) / w);
      const p = await browser.newPage({
        viewport: { width: cols * width, height: Math.ceil(names.length / cols) * (height + 21) },
      });
      const frames = await Promise.all(
        names.map(
          async (n) =>
            '<figure><img src="data:image/jpeg;base64,' +
            (await fs.readFile(path.join(out, n))).toString("base64") +
            '"><figcaption>' +
            n.split(".")[0] +
            "</figcaption></figure>",
        ),
      );
      await p.setContent(
        "<style>*{margin:0}body{background:#0a1116;color:#a9b6bf;display:grid;grid-template-columns:repeat(" +
          cols +
          ",1fr);font:12px monospace}figure{overflow:hidden}img{display:block;object-fit:contain;width:" +
          width +
          "px;height:" +
          height +
          "px}figcaption{line-height:21px;padding-left:6px}</style>" +
          frames.join(""),
      );
      await p.screenshot({ path: path.join(out, "sheet" + tag + ".jpg"), quality: 95 });
      await p.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
