// Controlled A/B test: mount each generation's home-position mechanism
// on the same virtual bench, without either version's native floor or FX.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile, readFile, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
import { createServer } from "vite";
const { chromium } = createRequire(import.meta.url)(
  process.env.HEXAMOTION_PLAYWRIGHT || "playwright",
);
const { QA_REFERENCE, HEXAMOTION_CHROMIUM } = process.env;
if (!QA_REFERENCE)
  throw Error("Set QA_REFERENCE to the trusted V7 source tree with its dependencies.");
const out = resolve(process.env.QA_OUT || "work/bench-light");
const roots = [await realpath(QA_REFERENCE), await realpath(".")];
assert.notEqual(roots[0], roots[1]);
await mkdir(out, { recursive: true });
const result = { errors: [], checks: [], roots: [] };
const lights = [
  [[2.17, -1.3, 3.17], 0xfff4e5, 2.48],
  [[-1.92, 0.79, 1.926], 0xc4deff, 2.31],
  [[-1.6, -1.1, 0.613], 0xffe0cc, 0.493],
];
const shots = [
  ["hero", [0.94, -1.35, 0.93], [0, 0, 0.157], 31],
  ["joint", [0.41, -0.74, 0.22], [0.025, -0.365, 0.15], 28],
  ["drive", [0.482, -0.761, 0.42], [0.055, -0.321, 0.24], 22],
  ["plate", [0.34, -0.71, 0.455], [0.092, -0.311, 0.247], 30],
  ["rear", [-0.93, 1.28, 0.685], [0, 0, 0.17], 34],
  ["datum", [0, -0.001, 2.1], [0, 0, 0.157], 31],
  ["bore", [0.126, -0.559, 0.292], [0, 0, 0.011], 24],
  ["badge", [0.061, -0.755, 0.054], [0, -0.425, -0.002], 23],
  ["underside", [1.56, -0.25, 0.205], [0, 0, 0.18], 31],
];
const digest = (raw) => createHash("sha256").update(raw).digest("hex");
const browser = await chromium.launch({ executablePath: HEXAMOTION_CHROMIUM });
try {
  for (const [i, root] of roots.entries()) {
    const version = i === 0 ? "v7" : "v8";
    const files = {};
    for (const f of ["lib/machined-model.ts", "lib/scene.ts"])
      files[f] = digest(await readFile(join(root, f)));
    result.roots.push({ version, files });
    const server = await createServer({
      root,
      configFile: false,
      resolve: { alias: { "@": root } },
      server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
      logLevel: "error",
      plugins: [
        {
          name: "studio-benchmark",
          resolveId(name) {
            if (name === "/bench.js") return join(root, "bench.js");
          },
          load(path) {
            if (path.replaceAll("\\", "/") === join(root, "bench.js").replaceAll("\\", "/"))
              return 'export * as T from "three";export {LabScene} from "/lib/scene.ts";export {RoomEnvironment} from "three/addons/environments/RoomEnvironment.js"';
          },
        },
      ],
      optimizeDeps: {
        entries: ["lib/scene.ts"],
        include: ["three", "three/addons/environments/RoomEnvironment.js"],
      },
    });
    const page = await browser.newPage({
      viewport: { width: 1248, height: 904 },
      deviceScaleFactor: 1,
    });
    try {
      await server.listen();
      const url = server.resolvedUrls.local[0];
      page.on("pageerror", (err) => result.errors.push(version + " " + err.message));
      page.on("console", (ev) => {
        if (ev.type() === "error") console.log(version, ev.text().slice(0, 170));
      });
      await page.route("**/bench.html", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><style>body{margin:0}</style><div id="rig" style="width:1248px;height:904px"></div>',
        }),
      );
      await page.goto(url + "bench.html");
      const home = await page.evaluate(async (lights) => {
        const { T, LabScene, RoomEnvironment } = await import("/bench.js");
        const rig = new LabScene(document.querySelector("#rig"));
        const gl = rig.renderer;
        const camera = new T.PerspectiveCamera(31, 1248 / 904, 0.004, 18);
        camera.up.set(0, 0, 1);
        const bench = new T.Scene();
        gl.toneMapping = T.ACESFilmicToneMapping;
        gl.toneMappingExposure = 0.96;
        gl.outputColorSpace = T.SRGBColorSpace;
        gl.setPixelRatio(1);
        gl.setSize(1248, 904);
        gl.shadowMap.enabled = true;
        gl.shadowMap.type = T.PCFShadowMap;
        gl.shadowMap.autoUpdate = true;
        const pm = new T.PMREMGenerator(gl),
          room = new RoomEnvironment(),
          map = pm.fromScene(room, 0.035);
        bench.background = new T.Color(0x141b22);
        bench.environment = map.texture;
        bench.environmentIntensity = 0.68;
        bench.add(new T.HemisphereLight(0xcbdff7, 0x3f332a, 0.282));
        lights.forEach(([pos, color, intensity], i) => {
          const l = new T.DirectionalLight(color, intensity);
          l.position.set(...pos);
          l.target.position.set(0, 0, 0.24);
          if (!i) {
            l.castShadow = true;
            Object.assign(l.shadow.camera, {
              left: -0.83,
              right: 0.83,
              top: 0.83,
              bottom: -0.83,
              near: 2.5,
              far: 5.9,
            });
            l.shadow.camera.updateProjectionMatrix();
            l.shadow.mapSize.set(2048, 2048);
            l.shadow.normalBias = 0.0008;
            l.shadow.bias = -0.0001;
          }
          bench.add(l, l.target);
        });
        const rigging = [rig.base, rig.top, ...rig.legs, ...rig.cables];
        const nodes = rigging.filter((m) => m.isObject3D);
        bench.add(...nodes);
        const surface = new T.Mesh(
          new T.PlaneGeometry(10, 10),
          new T.MeshStandardMaterial({ color: 0x18202a, roughness: 0.74 }),
        );
        surface.position.z = -0.0728;
        surface.receiveShadow = true;
        bench.add(surface);
        window.fixture = { camera, gl, bench, rig };
        return {
          three: T.REVISION,
          aa: gl.getContext().getContextAttributes().antialias,
          nodes: nodes.length,
          pose: rig.lastState.pose,
          base: rig.lastState.base,
          origins: nodes.slice(0, 8).map((node) => node.position.toArray()),
        };
      }, lights);
      result.roots[i].home = home;
      console.log(version, JSON.stringify(home).slice(0, 238));
      if (i === 1) assert.deepEqual(home, result.roots[0].home);
      for (const shot of shots) {
        const [name] = shot;
        const { data, ...meta } = await page.evaluate(([_, eye, target, fov]) => {
          const { camera, gl, bench } = window.fixture;
          camera.position.set(...eye);
          camera.lookAt(...target);
          camera.fov = fov;
          camera.updateProjectionMatrix();
          gl.render(bench, camera);
          gl.render(bench, camera);
          const { triangles, calls } = gl.info.render;
          const { width, height } = gl.domElement;
          return {
            triangles,
            calls,
            width,
            height,
            proj: camera.projectionMatrix.toArray(),
            eye: camera.matrixWorld.toArray(),
            data: gl.domElement.toDataURL("image/jpeg", 0.975).split(",")[1],
          };
        }, shot);
        const buf = Buffer.from(data, "base64"),
          sha256 = digest(buf);
        const file = version + "-" + name + ".jpg";
        await writeFile(join(out, file), buf);
        const before = result.checks.find((c) => c.name === name);
        result.checks.push({ version, name, shot, lights, file, sha256, ...meta });
        if (i === 1) {
          assert.deepEqual(before.proj, meta.proj);
          assert.deepEqual(before.eye, meta.eye);
          assert.notEqual(before.sha256, sha256);
        }
        assert(buf.length > 12000 && meta.triangles > 35000);
        console.log(file, buf.length, meta.triangles, meta.calls);
      }
    } finally {
      await page.close();
      await server.close();
    }
  }
  assert.equal(result.checks.length, shots.length * 2);
  assert.deepEqual(result.errors, []);
} catch (e) {
  result.errors.push(String(e));
  throw e;
} finally {
  await browser.close();
  await writeFile(join(out, "bench-light.json"), JSON.stringify(result, null, 2));
}
