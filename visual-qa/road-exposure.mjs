// Compare the same sequence from the real simulation and camera without
// rewriting files under review. All assets come from the local Vite server.
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { createServer } from "vite";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(
  process.env.HEXAMOTION_PLAYWRIGHT || "playwright",
);
const out = process.env.QA_OUT;
const base = process.env.ROAD_COMPARE;
const sha = (data) => crypto.createHash("sha256").update(data).digest("hex");
const report = { errors: [], sweep: [], frames: [], source: {} };
assert(
  out && (!fs.existsSync(out) || !fs.readdirSync(out).length),
  "Use a fresh empty QA_OUT folder for exposure checks",
);
fs.mkdirSync(out, { recursive: true });
const save = () =>
  fs.writeFileSync(path.join(out, "exposure.json"), JSON.stringify(report, null, 2));
const server = await createServer({
  configFile: false,
  resolve: { alias: { "@": process.cwd() } },
  optimizeDeps: { entries: ["visual-qa/reel-stage.mjs", "lib/worlds/*.ts", "lib/simulation.ts"] },
  plugins: [
    {
      name: "fingerprint-road",
      enforce: "pre",
      transform(code, id) {
        const key = path.relative(process.cwd(), id.split("?")[0]).split(path.sep).join("/");
        if (key !== "lib/worlds/driving.ts" && key !== "lib/worlds/track-finish.ts") return;
        report.source[key] = sha(code.replace(/\r\n/g, "\n"));
      },
    },
  ],
  server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, watch: null },
  logLevel: "error",
});
let browser;
async function init() {
  const { Simulation, DT } = await import("/lib/simulation.ts");
  const { ApplicationSession } = await import("/lib/applications.ts");
  const { createDrivingWorld } = await import("/lib/worlds/driving.ts");
  const { T, RoomEnvironment } = await import("/visual-qa/reel-stage.mjs");
  const { WorldLens } = await import("/lib/worlds/world-lens.ts");
  const s = await Simulation.create();
  const app = new ApplicationSession(s);
  if (!app.select("driving")) throw Error("Unavailable course");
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
  const loaded = new Promise((resolve, reject) => {
    mgr.onLoad = resolve;
    mgr.onError = (url) => reject(new Error(url));
  });
  mgr.itemStart("car");
  const world = createDrivingWorld(mgr);
  mgr.itemEnd("car");
  if (!world.scene.environment) world.scene.environment = map.texture;
  await loaded;
  const lens = new WorldLens(gl);
  const carrier = ["fl", "fr", "rl", "rr"].map((q) => world.scene.getObjectByName("carrier_" + q));
  if (carrier.some((o) => !o)) throw Error("No real wheel carriers");
  const chassis = carrier[0].parent;
  const sample = document.createElement("canvas"),
    ctx = sample.getContext("2d", { willReadFrequently: true });
  window.rollFrame = ({ t, w, h, camera = 0, variant = 1, quick = false, angle = 0, tier = 2 }) => {
    if (gl.domElement.width !== w || gl.domElement.height !== h) {
      gl.setSize(w, h);
      sample.width = w;
      sample.height = h;
    }
    const pref = { camera, variant, tier, instant: true, height: h };
    while (s.time < t - DT * 0.5) {
      if (s.paused || s.estop) throw Error("simulation halted");
      app.setInput(Math.sin(0.8 * s.time) * 0.54, 0.42 * Math.sin(0.54 * s.time));
      app.tick();
      s.tick();
    }
    world.update(app.world, w / h, pref);
    const ground = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(chassis.matrixWorld);
    if (angle) {
      world.camera.position.copy(angle === 1 ? ground(2.85, 0.52, 2.91) : ground(2.4, 0.37, -0.26));
      world.camera.lookAt(angle === 1 ? ground(0.57, 0.37, 1.17) : ground(0.81, 0.15, -1.14));
      world.camera.fov = 39;
      world.camera.updateProjectionMatrix();
    }
    world.camera.updateMatrixWorld();
    for (let i = 0; i < (quick ? 1 : 3); i++) lens.render(world, app.world, "driving", pref);
    const err = gl.getContext().getError();
    if (err) throw Error("GL error " + err);
    ctx.drawImage(gl.domElement, 0, 0);
    const buf = ctx.getImageData(0, 0, w, h).data;
    let hot = 0,
      white = 0,
      avg = 0,
      peak = 0,
      sq = 0,
      count = 0;
    const y0 = Math.floor(h * 0.35);
    for (let i = y0 * w * 4; i < buf.length; i += 4) {
      const r = buf[i],
        g = buf[i + 1],
        b = buf[i + 2],
        l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (Math.min(r, g, b) >= 253) hot++;
      if (Math.min(r, g, b) >= 244) white++;
      peak = Math.max(l, peak);
      avg += l;
      sq += l * l;
      count++;
    }
    const snap = (v) => +v.toFixed(6);
    const results = {
      t,
      seconds: snap(s.time),
      station: snap(app.world.course),
      speed: snap(app.world.speed),
      pose: s.pose.map(snap),
      w,
      h,
      camera,
      variant,
      tier,
      angle,
      hot: snap((hot / count) * 100),
      white: snap((white / count) * 100),
      avg: snap(avg / count),
      sigma: snap(Math.sqrt(sq / count - (avg / count) ** 2)),
      peak: snap(peak),
    };
    if (quick) return results;
    const patches = carrier.map((o) => {
      const local = new T.Vector3(0, -0.357, 0).applyMatrix4(o.matrixWorld);
      const pt = local.clone().project(world.camera);
      const x = Math.round((pt.x + 1) * w * 0.5),
        y = Math.round((1 - pt.y) * h * 0.5);
      const dist = local.distanceTo(world.camera.position);
      const perM = h / (2 * dist * Math.tan((Math.PI * world.camera.fov) / 360));
      const r = Math.round(Math.max(3, 0.128 * perM));
      let sum = 0,
        total = 0;
      for (let j = Math.max(0, y); j <= Math.min(y + Math.ceil(r * 0.33), h - 1); j++)
        for (let k = Math.max(0, x - r); k <= Math.min(x + r, w - 1); k++) {
          const i = 4 * (j * w + k);
          sum += buf[i] * 0.2126 + buf[i + 1] * 0.7152 + buf[i + 2] * 0.0722;
          total++;
        }
      return {
        name: o.name,
        x,
        y,
        r,
        d: snap(dist),
        brightness: total ? snap(sum / total) : null,
        position: local.toArray().map(snap),
        yaw: snap(o.rotation.y),
      };
    });
    const jpg = sample.toDataURL("image/jpeg", 0.94).split(",")[1];
    return { ...results, patches, jpg };
  };
}
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch({ executablePath: process.env.HEXAMOTION_CHROMIUM || undefined });
  report.engine = browser.version();
  const pg = async () => {
    const p = await browser.newPage({ viewport: { width: 1200, height: 864 } });
    p.on("pageerror", (e) => report.errors.push(e.message.slice(0, 240)));
    p.on("console", (m) => {
      if (m.type() === "error" || /GL_INVALID|OUT_OF_MEMORY/.test(m.text()))
        report.errors.push(m.text().slice(0, 540));
    });
    await p.route(url + "review.html", (r) =>
      r.fulfill({ body: "<!doctype html><style>body{margin:0}</style>", contentType: "text/html" }),
    );
    await p.goto(url + "review.html");
    await p.evaluate(init);
    return p;
  };
  const main = await pg();
  for (let i = 1; i <= 72; i++) {
    const sample = await main.evaluate((arg) => window.rollFrame(arg), {
      w: 448,
      h: 398,
      t: i * 0.5,
      quick: true,
    });
    report.sweep.push(sample);
  }
  save();
  const hottest = report.sweep.toSorted((a, b) => b.hot - a.hot)[0];
  console.log("Hottest chase", hottest.t, hottest.hot, hottest.white);
  await main.close();
  const prev = base ? JSON.parse(fs.readFileSync(base + "/exposure.json", "utf8")) : null;
  const apex = prev ? prev.apex : hottest.t;
  report.apex = apex;
  const shots = [
    ...new Set([0.5, 3.25, 5, 8.5, 12, 22, apex, Math.max(0.25, apex - 0.45), apex + 0.45]),
  ].sort((a, b) => a - b);
  const p = await pg();
  for (let i = 0; i < shots.length; i++) {
    const t = shots[i];
    const cases = [[0, 1, 0, 2]];
    if (t === 3.25 || t === apex)
      cases.push(
        [0, 1, 1, 2],
        [0, 1, 2, 2],
        [0, 0, 1, 2],
        [0, 2, 1, 2],
        [0, 3, 1, 2],
        [0, 1, 0, 0],
        [2, 1, 0, 2],
      );
    for (const [camera, variant, angle, tier] of cases) {
      const name =
        "s" +
        String(i).padStart(2, "0") +
        "-v" +
        variant +
        "-c" +
        camera +
        "-a" +
        angle +
        "-q" +
        tier;
      const { jpg, ...frame } = await p.evaluate((arg) => window.rollFrame(arg), {
        t,
        w: 928,
        h: 826,
        angle,
        camera,
        variant,
        tier,
      });
      const raw = Buffer.from(jpg, "base64");
      fs.writeFileSync(path.join(out, name + ".jpg"), raw, { flag: "wx" });
      assert(frame.sigma > 4);
      if (prev) {
        const before = prev.frames.find((q) => q.name === name);
        assert(before);
        for (const k of ["station", "speed", "seconds", "pose"])
          assert.deepEqual(frame[k], before[k], k);
        assert.deepEqual(
          frame.patches.map((q) => [q.position, q.yaw]),
          before.patches.map((q) => [q.position, q.yaw]),
          "Wheel moved",
        );
      }
      report.frames.push({ name, ...frame, sha256: sha(raw) });
    }
  }
  if (prev)
    assert.deepEqual(
      report.sweep.map((f) => [f.pose, f.station]),
      prev.sweep.map((f) => [f.pose, f.station]),
    );
  console.log(report.frames.length, "images", report.errors.length, "faults");
  assert.deepEqual(report.errors, []);
} finally {
  save();
  await browser?.close();
  await server.close();
}
