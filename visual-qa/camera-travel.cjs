const { run, save, snap, live } = require("./kit.cjs");

// Observe actual GPU passes, not React button state. On a paused model there
// is no scene motion to disguise a cut or drift on a round trip.
function instrument() {
  const tools = (window.__THREE_DEVTOOLS__ = new EventTarget());
  window.trace = { views: [], exposures: [] };
  tools.addEventListener("observe", ({ detail: scene }) => {
    if (!scene.isScene) return;
    const prior = scene.onBeforeRender;
    scene.onBeforeRender = function (...args) {
      prior.apply(this, args);
      const [gl, , cam] = args;
      if (!gl.domElement.closest(".world-webgl")) return;
      const target = gl.getRenderTarget();
      if (
        cam.isPerspectiveCamera &&
        (!target ||
          (target.width === gl.domElement.width && target.height === gl.domElement.height))
      ) {
        const r = cam.projectionMatrix.elements;
        window.trace.views.push({
          at: Math.round(performance.now()),
          eye: cam.position.toArray(),
          q: cam.quaternion.toArray(),
          lens: [r[0], r[5], r[8], r[9]],
        });
      }
      if (!target && cam.isOrthographicCamera) {
        const uniforms = scene.children[0]?.material?.uniforms;
        if (uniforms?.overlap)
          window.trace.exposures.push({
            at: Math.round(performance.now()),
            alpha: uniforms.overlap.value,
            texture: !!uniforms.previousImage.value,
          });
      }
    };
  });
}
const delta = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
function compare(a, b) {
  return {
    eye: delta(a.eye, b.eye),
    angle: Math.min(
      delta(a.q, b.q),
      delta(
        a.q,
        b.q.map((n) => -n),
      ),
    ),
    lens: delta(a.lens, b.lens),
  };
}

run(async (browser, url) => {
  const output = { checks: [], issues: [], errors: [] };
  const sizes = (process.env.ONLY || "1440x900,390x844,844x390").split(",");
  for (const size of sizes)
    for (const id of (process.env.WORLDS || "flight,driving,marine,docking,balance").split(",")) {
      const [width, height] = size.split("x").map(Number),
        touch = Math.min(width, height) < 700;
      const p = await browser.newPage({
        viewport: { width, height },
        isMobile: touch,
        hasTouch: touch,
        reducedMotion: "no-preference",
      });
      const key = size + "-" + id;
      const issue = (message, detail) => output.issues.push({ key, message, detail });
      const hit = async (s) => (touch ? p.locator(s).first().tap() : p.locator(s).first().click());
      const inspect = () =>
        p.evaluate(() => {
          const old = window.trace;
          window.trace = { views: [], exposures: [] };
          return old;
        });
      p.setDefaultTimeout(8500);
      p.on("pageerror", (err) => output.errors.push({ key, error: err.message }));
      p.on("console", (e) => {
        if (e.type() === "error" || /GL_INVALID_|GL_ERROR|INVALID_OPERATION/.test(e.text()))
          output.errors.push({ key, error: e.text().slice(0, 260) });
      });
      try {
        await p.addInitScript(instrument);
        await p.goto(url + "?scene=" + id + "&lang=zh-Hant", { timeout: 65000 });
        await live(p, id);
        await p.waitForTimeout(225);
        await hit('.studio button[aria-label="暫停模擬"]:visible');
        await p.locator(".world-broadcast.held").waitFor({ state: "attached" });
        await p.waitForTimeout(220);
        const home = (await inspect()).views.at(-1);
        const checks = { key, home };
        output.checks.push(checks);
        async function choose(index, wait, label, photo = false) {
          await hit(".shot-select");
          await p.locator(".take-menu").waitFor();
          await hit('[data-shot="' + index + '"]');
          await p.locator(".take-menu").waitFor({ state: "hidden" });
          if (photo && !process.env.DRY) {
            await p.waitForTimeout(id === "flight" ? 245 : 176);
            await snap(p, key + "-" + label);
          }
          await p.waitForTimeout(wait);
          const log = await inspect();
          checks[label] = log;
          if (!log.views.length) issue("no projected frames", label);
          return log;
        }
        const target = id === "balance" ? 1 : 3;
        const there = await choose(target, 955, "orbit", true);
        const back = await choose(0, 955, "return");
        const independent = new Set(
          there.views.map((r) => r.eye.map((x) => x.toFixed(3)).join("/")),
        );
        if (independent.size < (process.env.QA_NATIVE ? 5 : 2))
          issue("hard cut on exterior", independent.size);
        if (there.exposures.some((r) => r.texture) || back.exposures.some((r) => r.texture))
          issue("exterior used still frame");
        for (const [k, f] of [
          ["first", there.views[0]],
          ["return", back.views.at(-1)],
        ]) {
          if (f && home) {
            const err = compare(home, f);
            if (Math.max(...Object.values(err)) > 1e-5) issue(k + " camera drift", err);
          } else issue(k + " missing pose");
        }
        const inside = await choose(id === "balance" ? 2 : 1, 410, "dissolve");
        if (inside.exposures.length) {
          const alpha = inside.exposures.map((x) => x.alpha);
          if (!alpha.includes(1) || alpha.at(-1) !== 0 || inside.exposures.at(-1).texture)
            issue("incomplete texture lifetime", alpha);
          if (process.env.QA_NATIVE && !alpha.some((n) => n > 0.04 && n < 0.96))
            issue("hard cut on interior", alpha);
        } else if (process.env.QA_NATIVE) issue("missing native resolve");
        await p.emulateMedia({ reducedMotion: "reduce" });
        const direct = await choose(0, 405, "direct");
        if (direct.exposures.some((r) => r.texture)) issue("reduced motion blended frames");
        if (home && direct.views.some((f) => Math.max(...Object.values(compare(home, f))) > 1e-5))
          issue("reduced motion moved camera");
        const paused = await p.locator(".world-broadcast").innerText();
        if (paused.trim() !== "HOLD") issue("pause released");
        console.log(
          key,
          independent.size,
          "camera poses",
          inside.exposures.filter((x) => x.texture).length,
          "held samples",
        );
      } catch (e) {
        output.errors.push({ key, error: String(e) });
        console.log(key, String(e));
      } finally {
        await p.close();
        save("camera-travel", output);
      }
    }
  if (output.errors.length || output.issues.length) process.exitCode = 1;
});
