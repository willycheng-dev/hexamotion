// Repeatable free-camera paths through the actual LabScene renderer in a blank Vite entry.
const { chromium } = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs");
const folder = process.env.QA_OUT || "work/optics",
  result = { errors: [], views: {} };
fs.mkdirSync(folder, { recursive: true });
async function main() {
  const { createServer } = await import("vite");
  const server = await createServer({
    mode: "zh",
    server: { host: "127.0.0.1", port: 0, watch: null, hmr: false },
    optimizeDeps: {
      noDiscovery: true,
      include: [
        "three",
        "three/addons/controls/OrbitControls.js",
        "three/addons/controls/TransformControls.js",
        "three/addons/utils/BufferGeometryUtils.js",
        "three/addons/environments/RoomEnvironment.js",
        "three/addons/loaders/HDRLoader.js",
      ],
    },
  });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.HEXAMOTION_CHROMIUM });
    const thumbnails = !!process.env.THUMBS;
    const page = await browser.newPage({
      viewport: thumbnails ? { width: 480, height: 312 } : { width: 1160, height: 850 },
      deviceScaleFactor: 1,
    });
    page.on("console", (m) => {
      if (m.type() === "error") {
        console.log(m.text().slice(0, 800));
        result.errors.push(m.text().slice(0, 2000));
      }
    });
    page.on("pageerror", (e) => {
      console.log(e.message);
      result.errors.push(e.message);
    });
    await page.route("**/rig.html", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<style>body{margin:0}#rig{width:100vw;height:100vh}</style><div id="rig"></div>',
      }),
    );
    await page.goto(url + "rig.html");
    result.setup = await page.evaluate(async () => {
      const { LabScene } = await import("/lib/scene.ts");
      const start = performance.now();
      if (!location.search.includes("raw"))
        await (await import("/lib/studio-light.ts")).prepareLight("softboxes");
      const s = (window.rig3 = new LabScene(document.querySelector("#rig")));
      s.setInspection(false);
      window.neutral = s.lastState;
      if (s.present) {
        s.present(performance.now());
        requestAnimationFrame(function animate(t) {
          if (s.disposed) return;
          s.present(t);
          requestAnimationFrame(animate);
        });
      }
      const gl = s.renderer.getContext(),
        ext = gl.getExtension("WEBGL_debug_renderer_info");
      return {
        ms: Math.round(performance.now() - start),
        gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown",
      };
    });
    for (const [id, eye, target] of [
      ["hero", [0.94, -1.35, 0.93]],
      ["profile", [0.39, -1.68, 0.39]],
      ["macro", [0.34, -0.71, 0.455], [0.092, -0.311, 0.247]],
      ["back", [-0.93, 1.28, 0.685]],
      ["top", [0, -0.001, 2.1]],
      ["lab", [0.94, -1.35, 0.93]],
      ["bay", [0.94, -1.35, 0.93]],
      ["baylow", [0, -1.78, 0.48]],
      ["close", [0.35, -0.94, 0.855], [0.02, -0.16, 0.422]],
      ["joint", [0.41, -0.74, 0.22], [0.025, -0.365, 0.15]],
      ["ultra", [0.482, -0.761, 0.42], [0.055, -0.321, 0.24]],
      ["fromBelow", [1.56, -0.25, 0.205]],
      ["film", [0.94, -1.35, 0.93]],
    ]) {
      if (process.env.SHOTS && !process.env.SHOTS.split(",").includes(id)) continue;
      await page.evaluate(
        async ({ id, eye, target }) => {
          const s = rig3,
            style = id === "lab" ? "inspection" : id.includes("bay") ? "hangar" : "midnight";
          if (s.setStage) s.setStage(style);
          else s.setInspection(style === "inspection");
          s.controls.minDistance = 0.28;
          s.controls.target.set(...(target || [0, 0, 0.157]));
          s.camera.position.set(...eye);
          s.controls.update();
          if (id === "film" && s.lens) s.lens.aperture = 1;
        },
        { id, eye, target },
      );
      await page.waitForTimeout(id.startsWith("bay") ? 1550 : 280);
      const sample = await page.evaluate(
        async (long) => {
          const rig = window.rig3;
          const frames = [];
          let prev = 0;
          await new Promise((done) =>
            requestAnimationFrame(function tick(t) {
              if (prev) frames.push(t - prev);
              prev = t;
              if (frames.length < (long ? 140 : 5)) requestAnimationFrame(tick);
              else done();
            }),
          );
          frames.sort((a, b) => a - b);
          const stats = rig.renderer.info;
          return {
            median: frames[Math.floor(frames.length / 2)],
            p95: frames[Math.floor(frames.length * 0.95)],
            max: frames.at(-1),
            gpu: stats.memory,
            calls: rig.lens?.stats.calls ?? stats.render.calls,
            triangles: rig.lens?.stats.triangles ?? stats.render.triangles,
            depth: rig.lens?.available,
            tier: rig.budget?.tier,
          };
        },
        id === "hero" || id === "bay",
      );
      if (process.env.PRINT_AA) {
        sample.print = await page.evaluate(async () =>
          (await import("/visual-qa/print-sampling.mjs")).samplePrint(),
        );
        (result.checks ??= []).push({ id, ...sample.print });
      }
      result.views[id] = sample;
      await page.screenshot({ path: path.join(folder, id + ".jpg"), quality: 96 });
      if ((thumbnails && ["hero", "lab", "baylow"].includes(id)) || process.env.PORTRAITS) {
        // Keep a real screenshot above for the live review. Separately photograph
        // the identical camera with the application's print pipeline.
        const data = await page.evaluate((thumb) => {
          const r = window.rig3;
          const frame = r.printStill();
          const copy = document.createElement("canvas");
          copy.width = innerWidth;
          copy.height = innerHeight;
          const g = copy.getContext("2d", { alpha: false });
          g.imageSmoothingQuality = "high";
          g.drawImage(frame, 0, 0, copy.width, copy.height);
          return copy.toDataURL("image/jpeg", thumb ? 0.92 : 0.97).split(",")[1];
        }, thumbnails);
        fs.writeFileSync(path.join(folder, id + "-print.jpg"), Buffer.from(data, "base64"));
        if (thumbnails)
          fs.writeFileSync("public/stage/" + id + ".jpg", Buffer.from(data, "base64"));
      }
      console.log(id, sample.calls, sample.triangles, sample.p95.toFixed(2));
    }
    if (process.env.PAYLOADS) await require("./payload-views.cjs")(page, folder, result);
    if (process.env.RIG_CAMERAS) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const photos = await page.evaluate(async () => {
        const { Simulation } = await import("/lib/simulation.ts");
        const { spheres } = await import("/lib/test-bodies.ts");
        const { MAZES } = await import("/lib/mazes.ts");
        const s = await Simulation.create(),
          r = window.rig3;
        r.showBallVectors = false;
        r.setRenderingActive(false);
        r.outputGate(1216, 768);
        r.setStage("midnight");
        r.lens.focus = 0;
        r.lens.aperture = 0;
        // A previous payload shot may leave the seismic tower mounted and
        // its reduced field of view active. Start all icons from a bare rig.
        s.initialize();
        r.update(s.view());
        r.camera.fov = 36.6;
        r.camera.updateProjectionMatrix();
        if (r.application !== "manual") throw Error("Rig icon inherited an application");
        const shots = {},
          preview = document.createElement("canvas");
        preview.width = 342;
        preview.height = 216;
        const g = preview.getContext("2d");
        g.imageSmoothingQuality = "high";
        for (const name of [
          "orbit",
          "top",
          "front",
          "side",
          "actuator",
          "cinematic",
          "iso",
          "board",
          "ball",
        ]) {
          if (name === "ball") {
            s.spawn("ball", 0.032, -0.058, 0.064);
            for (let k = 0; k < 202; k++) s.tick();
            r.update(s.view());
          }
          r.preset(name);
          r.controls.update();
          g.drawImage(r.printStill(), 0, 0, 342, 216);
          shots[name] = preview.toDataURL("image/webp", 0.91).split(",")[1];
          shots[name + "-proof"] = preview.toDataURL("image/jpeg", 0.97).split(",")[1];
        }
        // The launcher uses individual compositions with more headroom than
        // the view icons. Each is a real frame of the same rig and fixtures.
        r.outputGate(1440, 910);
        for (const id of ["engineering", "free", "maze", "challenge", "path", "film"]) {
          s.initialize();
          let count = 60,
            aim = [0, 0, 0.5],
            eye = [0.1, -0.6, 0.844],
            iris = 0.52,
            fov = 34;
          let target;
          if (id === "free") {
            for (const [j, type] of spheres.entries())
              s.spawn(type, (j - 2) * 0.062, 0.035, 0.136, 0, -0.068);
            count = 94;
            aim = [0, -0.024, 0.545];
            eye = [0.087, -0.417, 0.766];
            iris = 0.38;
            fov = 33;
          }
          if (id === "path") {
            s.spawn("ball", -0.02, -0.05, 0.048);
            s.setPath(true);
            count = 634;
            aim = [0, 0, 0.494];
            eye = [-0.051, -0.24, 1.025];
            iris = 0.18;
            fov = 31;
          }
          if (id === "maze") {
            const maze = MAZES.find((m) => m.id === "tide");
            s.installMaze(maze);
            s.spawn("ball", maze.start.x, maze.start.y, 0.046);
            count = 121;
            aim = [0, 0, 0.515];
            eye = [0.118, -0.4, 1.115];
            iris = 0.36;
            fov = 33;
          }
          if (id === "challenge") {
            s.spawn("steel", -0.105, -0.032, 0.049, 0.076, 0.02);
            target = { x: 0.041, y: 0.047, radius: 0.051, safeRadius: 0.024, dwell: 0.57 };
            count = 157;
            eye = [0.087, -0.325, 0.715];
            fov = 31;
            iris = 0.54;
          }
          if (id === "engineering") {
            s.followHand([0, 0, 0.465, -0.036, 0.067, 0.023]);
            count = 417;
            eye = [0.466, -0.715, 0.334];
            aim = [0.103, -0.305, 0.224];
            iris = 0.57;
            fov = 34;
          }
          if (id === "film") {
            s.followHand([0, 0, 0.491, 0.128, -0.069, 0.108]);
            count = 485;
            eye = [-0.8, -1.3, 0.819];
            aim = [0, 0, 0.216];
            iris = 0.22;
            fov = 31;
          }
          for (let k = 0; k < count; k++) s.tick();
          r.update({ ...s.view(), gameTarget: target });
          r.camera.position.set(...eye);
          r.controls.target.set(...aim);
          r.controls.update();
          r.camera.fov = fov;
          r.camera.updateProjectionMatrix();
          r.lens.aperture = iris;
          r.lens.focus = 0;
          preview.width = 583;
          preview.height = 369;
          g.imageSmoothingQuality = "high";
          g.drawImage(r.printStill(), 0, 0, 583, 369);
          shots[id] = preview.toDataURL("image/webp", 0.92).split(",")[1];
          shots[id + "-proof"] = preview.toDataURL("image/jpeg", 0.94).split(",")[1];
        }
        s.dispose();
        return shots;
      });
      const output = "public/stage/cameras";
      if (process.env.SWATCHES) fs.mkdirSync(output, { recursive: true });
      for (const [id, data] of Object.entries(photos)) {
        const file = id.endsWith("-proof") ? id + ".jpg" : id + ".webp";
        fs.writeFileSync(path.join(folder, file), Buffer.from(data, "base64"));
        if (process.env.SWATCHES && file.endsWith(".webp"))
          fs.writeFileSync(path.join(output, file), Buffer.from(data, "base64"));
      }
    }
    if (process.env.ART) {
      const { frames } = await page.evaluate(async () => {
        const { Simulation } = await import("/lib/simulation.ts");
        const { DEG } = await import("/lib/kinematics.ts");
        const sim = await Simulation.create(),
          r = window.rig3;
        r.setRenderingActive(false);
        r.outputGate(1800, 1440);
        r.setStage("midnight");
        r.showBallVectors = false;
        const frames = {};
        for (const [name, eye, aim, fov, iris, offset] of [
          ["hero", [0.96, -1.44, 0.98], [0, 0, 0.18], 31, 0.16],
          ["profile", [0.44, -1.81, 0.78], [0, 0, 0.19], 29, 0.15],
          [
            "motion",
            [0.84, -1.525, 0.97],
            [0, 0, 0.19],
            31,
            0.23,
            [0.011, -0.017, 0.446, 4 * DEG, 9 * DEG, -5 * DEG],
          ],
          [
            "elevate",
            [-0.815, -1.53, 0.655],
            [0, 0, 0.215],
            30,
            0.225,
            [-0.006, 0.016, 0.496, 8 * DEG, -5 * DEG, 4 * DEG],
          ],
          ["joint", [0.396, -0.765, 0.266], [0.126, -0.284, 0.269], 28, 0.82],
          ["bearing", [0.437, -0.746, 0.349], [0.082, -0.332, 0.18], 29, 0.58],
          ["deck", [0.28, -0.55, 0.772], [0.03, -0.174, 0.38], 36, 0.63],
          ["top", [0.1, -0.37, 2.1], [0, 0, 0.22], 29, 0.17],
        ]) {
          sim.initialize();
          if (offset) sim.followHand(offset);
          for (let i = 0; i < (offset ? 780 : 12); i++) sim.tick();
          r.update(sim.view());
          r.camera.position.set(...eye);
          r.controls.target.set(...aim);
          r.controls.minDistance = 0.25;
          r.camera.fov = fov;
          r.camera.updateProjectionMatrix();
          r.controls.update();
          r.lens.aperture = iris;
          r.lens.focus = 0;
          const print = r.printStill();
          const scaled = document.createElement("canvas");
          scaled.width = 1350;
          scaled.height = 1080;
          const ctx = scaled.getContext("2d");
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(print, 0, 0, scaled.width, scaled.height);
          frames[name] = scaled.toDataURL("image/webp", 0.94).split(",")[1];
          frames[name + "-m"] = scaled.toDataURL("image/webp", 0.86).split(",")[1];
          scaled.width = 450;
          scaled.height = 360;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(print, 0, 0, 450, 360);
          frames[name + "-proof"] = scaled.toDataURL("image/jpeg", 0.97).split(",")[1];
        }
        sim.dispose();
        return { frames };
      });
      for (const [name, data] of Object.entries(frames)) {
        const file = name + (name.endsWith("-proof") ? ".jpg" : ".webp");
        fs.writeFileSync(path.join(folder, file), Buffer.from(data, "base64"));
      }
    }
    if (process.env.TAKES) {
      const { takes } = await page.evaluate(async () => {
        const { cameraTour, lensAt, gateAngle } = await import("/lib/cine-camera.ts");
        const { Simulation } = await import("/lib/simulation.ts");
        const s = await Simulation.create(),
          r = window.rig3;
        r.setRenderingActive(false);
        r.outputGate(840, 526);
        r.setStage("midnight");
        r.showBallVectors = false;
        const takes = {};
        for (const [move, u] of [
          ["reveal", 0.765],
          ["orbit", 0.43],
          ["crane", 0.95],
          ["bearing", 0.07],
          ["follow", 0.42],
          ["still", 0],
        ]) {
          s.initialize();
          if (move === "follow") {
            s.spawn("ball", 0.082, -0.016, 0.07);
            s.spawn("steel", 0.017, 0.04, 0.07);
            s.spawn("rubber", 0.125, 0.08, 0.07);
          }
          for (let j = 0; j < 98; j++) s.tick();
          const state = s.view();
          r.update(state);
          const snap = (f) => {
            const lens = lensAt(cameraTour(move), f, state);
            r.camera.position.copy(lens.eye);
            r.controls.target.copy(lens.aim);
            r.camera.fov = gateAngle(lens.mm, r.camera.aspect);
            r.camera.updateProjectionMatrix();
            r.lens.aperture = lens.iris;
            r.lens.focus = lens.focus;
            r.controls.update();
            return r.printStill();
          };
          const image = snap(u);
          takes[move] = image.toDataURL("image/webp", 0.94).split(",")[1];
          const scaled = document.createElement("canvas");
          scaled.width = 340;
          scaled.height = 213;
          scaled.getContext("2d").drawImage(image, 0, 0, scaled.width, scaled.height);
          takes[move + "-small"] = scaled.toDataURL("image/webp", 0.9).split(",")[1];
          for (let k = 0; k <= 6; k++)
            takes[move + "-" + k] = snap(k / 6)
              .toDataURL("image/webp", 0.94)
              .split(",")[1];
        }
        s.dispose();
        return { takes };
      });
      if (process.env.SWATCHES) fs.mkdirSync("public/stage/takes", { recursive: true });
      for (const [id, url] of Object.entries(takes)) {
        const buffer = Buffer.from(url, "base64");
        fs.writeFileSync(path.join(folder, "take-" + id + ".webp"), buffer);
        if (process.env.SWATCHES && id.endsWith("-small"))
          fs.writeFileSync("public/stage/takes/" + id.slice(0, -6) + ".webp", buffer);
      }
      result.views.takes = Object.keys(takes).length;
    }
    if (process.env.MATERIALS || process.env.MAZES) {
      const sim = await page.evaluate(async () => {
        const { Simulation } = await import("/lib/simulation.ts");
        const { spheres } = await import("/lib/test-bodies.ts");
        const { MAZES } = await import("/lib/mazes.ts");
        window.testRig = await Simulation.create();
        const r = window.rig3;
        // This section also runs after the film and payload reviews, both of
        // which suspend presentation and leave a custom sensor gate behind.
        r.setRenderingActive(false);
        r.outputGate(1160, 850);
        r.lens.focus = 0;
        r.lens.aperture = 0;
        r.showBallVectors = false;
        return { bodies: spheres, mazes: MAZES.map((m) => m.id) };
      });
      const review = async (name) => {
        const stats = await page.evaluate(async (name) => {
          const s = window.testRig,
            r = window.rig3;
          const { MAZES } = await import("/lib/mazes.ts");
          const { spheres } = await import("/lib/test-bodies.ts");
          s.initialize();
          r.setStage("midnight");
          r.controls.minDistance = 0.046;
          r.camera.near = 0.004;
          r.camera.fov = 35;
          r.camera.clearViewOffset();
          r.camera.updateProjectionMatrix();
          r.showBallVectors = false;
          let steps = 0,
            target = [0, 0, 0.52],
            angle = [0, -0.067, 0.557];
          const maze = MAZES.find((m) => name === m.id || name === "above-" + m.id);
          if (maze) {
            s.installMaze(maze);
            s.spawn("ball", maze.start.x, maze.start.y, 0.045);
            target = [0, 0, 0.47];
            angle = name.startsWith("above") ? [0, -0.0001, 1.41] : [0.519, -0.846, 1.245];
            steps = 114;
          } else if (name === "row" || name === "impacts" || name === "fleet") {
            for (const [j, type] of spheres.entries()) {
              const x = (j - 2) * 0.061;
              s.spawn(type, x, 0.02, 0.156, 0, -0.06);
            }
            steps = name === "row" ? 512 : name === "impacts" ? 72 : 110;
            target = [0, -0.02, 0.534];
            angle =
              name === "fleet"
                ? [0.161, -0.768, 0.969]
                : name === "impacts"
                  ? [0.111, -0.402, 0.796]
                  : [0, -0.421, 0.659];
          } else {
            s.spawn(name, 0, 0, 0.042);
            steps = 147;
          }
          for (let j = 0; j < steps; j++) s.tick();
          r.camera.position.set(...angle);
          r.controls.target.set(...target);
          r.controls.update();
          r.update(s.view());
          const frame = (window.specimenPhoto = r.printStill());
          return {
            proof: frame.toDataURL("image/jpeg", 0.95).split(",")[1],
            glr: r.lens.stats,
            frames: steps,
            pieces: [...r.balls.values()].map((m) => m.userData.kind),
            contacts: s.impacts.length,
          };
        }, name);
        if (stats.pieces.length === 1 && sim.bodies.includes(name))
          assert.equal(stats.pieces[0], name);
        const { proof, ...data } = stats;
        result.views[name] = data;
        fs.writeFileSync(path.join(folder, name + ".jpg"), Buffer.from(proof, "base64"));
        if (process.env.LEVELS && name.startsWith("above-")) {
          const src = await page.evaluate(() => {
            const img = window.specimenPhoto;
            const tile = document.createElement("canvas");
            tile.width = tile.height = 300;
            const a = img.height * 0.777;
            tile
              .getContext("2d")
              .drawImage(img, (img.width - a) / 2, (img.height - a) / 2, a, a, 0, 0, 300, 300);
            return tile.toDataURL("image/webp", 0.94).split(",")[1];
          });
          fs.mkdirSync("public/stage/courses", { recursive: true });
          fs.writeFileSync(
            "public/stage/courses/" + name.slice(6) + ".webp",
            Buffer.from(src, "base64"),
          );
        }
        if (process.env.SWATCHES && sim.bodies.includes(name)) {
          const b64 = await page.evaluate(() => {
            const img = window.specimenPhoto;
            const tile = document.createElement("canvas");
            tile.width = tile.height = 216;
            const paint = tile.getContext("2d");
            paint.drawImage(
              img,
              (img.width - img.height) / 2,
              0,
              img.height,
              img.height,
              0,
              0,
              216,
              216,
            );
            return tile.toDataURL("image/webp", 0.929).split(",")[1];
          });
          fs.mkdirSync("public/stage/specimens", { recursive: true });
          fs.writeFileSync("public/stage/specimens/" + name + ".webp", Buffer.from(b64, "base64"));
        }
        console.log(name, stats.glr.calls, stats.contacts);
      };
      if (process.env.MATERIALS)
        for (const name of [...sim.bodies, "row", "impacts", "fleet"]) await review(name);
      if (process.env.MAZES)
        for (const maze of sim.mazes) {
          await review(maze);
          await review("above-" + maze);
        }
      await page.evaluate(() => testRig.dispose());
    }
    await page.evaluate(() => rig3.dispose());
    assert.deepEqual(result.errors, []);
  } finally {
    fs.writeFileSync(path.join(folder, "report.json"), JSON.stringify(result, null, 2));
    await browser?.close();
    await server.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
