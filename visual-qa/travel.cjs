// A recorded animation can look smooth even when the underlying GL output
// stretches. Observe both live camera projections and the painted viewport,
// including the handoff frame and an immediate reversal.
const { run, live, save, snap } = require("./kit.cjs");

function observe() {
  const tools = (window.__THREE_DEVTOOLS__ = new EventTarget());
  const box = (node) => {
    const r = node.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 100) / 100);
  };
  const hosts = [".world-webgl", ".viewer .webgl"];
  const pair = () => hosts.map((selector) => box(document.querySelector(".studio " + selector)));
  const get = (el) => document.querySelector(".studio " + el);
  const interlock = () => {
    const buttons = document.querySelectorAll(".studio .focus-stop,.studio .m-stop,.studio .estop");
    for (const el of buttons) {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height || el.disabled || el.closest("[inert]")) continue;
      if (el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)))
        return true;
    }
    return false;
  };
  window.startFrames = () => {
    const root = get(".workspace");
    const shot = () => ({
      t: Math.round(performance.now()),
      pair: pair(),
      brake: interlock(),
      travel: root.hasAttribute("data-travel"),
      layout: document.querySelector(".studio").dataset.layout,
    });
    const all = (window.flights = []);
    document.addEventListener(
      "click",
      (ev) => {
        const btn = ev.target.closest("[data-pick-layout],.focus-return,.pip-expand");
        if (!btn) return;
        const next = btn.dataset.pickLayout ?? (btn.matches(".pip-expand") ? "study" : "split");
        const old = shot();
        if (next !== old.layout) all.push({ next, old, frames: [[], []] });
      },
      true,
    );
    const observer = new MutationObserver(() => {
      const q = all.at(-1);
      if (!q) return;
      const f = shot();
      if (f.layout === q.next && !q.open) q.open = f;
      if (!f.travel) q.end = f;
    });
    observer.observe(document.querySelector(".studio"), {
      attributes: true,
      attributeFilter: ["data-layout"],
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-travel"] });
  };
  tools.addEventListener("observe", ({ detail: scene }) => {
    if (!scene.isScene) return;
    const original = scene.onBeforeRender;
    scene.onBeforeRender = function (...args) {
      original.apply(this, args);
      const q = window.flights?.at(-1);
      if (!q || q.end) return;
      const [gl, , cam] = args;
      if (!cam.isPerspectiveCamera || cam.isArrayCamera) return;
      const host = gl.domElement.parentElement;
      if (!host || !host.closest(".studio .workspace[data-travel]")) return;
      const role = host.matches(hosts[0]) ? 0 : host.matches(hosts[1]) ? 1 : -1;
      // Exclude the rig reflection, and all auxiliary cameras. The primary
      // marine perspective camera has a near plane of 0.18 metres.
      if (
        role < 0 ||
        (role === 1 && (cam.position.z <= 0 || !scene.getObjectByName("moving platen assembly"))) ||
        (role === 0 && cam.near !== 0.18)
      )
        return;
      const rect = box(host);
      const m = cam.projectionMatrix.elements;
      const error = Math.abs(((m[5] / m[0]) * rect[3]) / rect[2] - 1);
      q.frames[role].push({
        t: Math.round(performance.now()),
        rect,
        error: Math.round(error * 1e5) / 1e5,
        pixels: [gl.domElement.width, gl.domElement.height],
        brake: interlock(),
      });
    };
  });
}
function findings(rows, reduced = false) {
  const issues = [];
  for (const [index, row] of rows.entries()) {
    const { old, open, end, frames } = row;
    function issue(key, details) {
      issues.push({ index, key, details });
    }
    if (!open) {
      issue("no new layout");
      continue;
    }
    if (!open.brake) issue("brake unavailable at handoff");
    if (reduced) {
      if (open.travel || frames.some((x) => x.length)) issue("reduced motion");
      continue;
    }
    if (!open.travel) issue("no travel");
    const interrupted = index < rows.length - 1 && !end;
    if (!end && !interrupted) issue("handoff did not settle");
    const delta = Math.max(
      ...old.pair.flatMap((a, i) => a.map((x, j) => Math.abs(x - open.pair[i][j]))),
    );
    if (delta > 1.25) issue("origin moved", delta);
    for (const [role, steps] of frames.entries()) {
      if (!interrupted && steps.length < (process.env.QA_NATIVE ? 4 : 1))
        issue("insufficient visible frames", { role, n: steps.length });
      const error = Math.max(0, ...steps.map((v) => v.error));
      if (error > 0.012) issue("optical stretch", { role, error });
      if (steps.some((v) => !v.brake)) issue("covered stop", { role });
      const targets = new Set(steps.map((v) => v.pixels.join("/")));
      if (targets.size > 3) issue("excessive backing stores", { role, count: targets.size });
      if (end) {
        const range = old.pair[role].map((a, i) => [
          Math.min(a, end.pair[role][i]),
          Math.max(a, end.pair[role][i]),
        ]);
        const overshoot = steps.find((v) =>
          v.rect.some((x, j) => x < range[j][0] - 2 || x > range[j][1] + 2),
        );
        if (overshoot) issue("unexpected overshoot", { role, range, rect: overshoot.rect });
      }
    }
  }
  return issues;
}

run(async (browser, url) => {
  const report = { checks: [], issues: [], errors: [] };
  for (const [index, size] of (
    process.env.ONLY || "1440x900,390x844,844x390,768x1024,320x480,568x320"
  )
    .split(",")
    .entries()) {
    const [width, height] = size.split("x").map(Number),
      touch = Math.min(width, height) < 720;
    const p = await browser.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
      reducedMotion: "no-preference",
    });
    p.setDefaultTimeout(6000);
    p.on("pageerror", (e) => report.errors.push({ size, error: e.message }));
    const hit = async (locator) => (touch ? locator.first().tap() : locator.first().click());
    const switchTo = async (mode) => {
      const button = p.locator("[data-pick-layout=" + mode + "]:visible");
      if (!(await button.count())) await hit(p.locator(".layout-select:visible"));
      await hit(button);
    };
    const settled = (mode) =>
      p.waitForSelector(".studio[data-layout=" + mode + "] .workspace:not([data-travel])", {
        timeout: 5000,
      });
    try {
      await p.addInitScript(observe);
      await p.goto(url + "?scene=marine&lang=" + (index % 2 ? "en" : "zh-Hant"), {
        timeout: 60000,
      });
      await live(p, "marine");
      await p.waitForTimeout(320);
      await p.evaluate(() => window.startFrames());
      for (const mode of ["immerse", "study", "split"]) {
        await switchTo(mode);
        if (!process.env.DRY) {
          await p.waitForTimeout(85);
          await snap(p, size + "-" + mode + "-move");
        }
        await settled(mode);
        if (mode === "immerse") {
          await hit(p.locator(".focus-pause"));
          await p.locator(".world-broadcast.held").waitFor({ state: "attached" });
        }
      }
      await switchTo("immerse");
      await p.waitForTimeout(76);
      await hit(p.locator(".focus-return"));
      await settled("split");
      await p.waitForTimeout(120);
      const routes = await p.evaluate(() => window.flights.splice(0));
      await p.emulateMedia({ reducedMotion: "reduce" });
      await switchTo("study");
      await settled("study");
      await hit(p.locator(".focus-return"));
      await settled("split");
      const quiet = await p.evaluate(() => window.flights);
      const flags = [...findings(routes), ...findings(quiet, true)];
      if (routes.length !== 5 || quiet.length !== 2) flags.push({ key: "missing layout change" });
      report.checks.push({ size, routes, quiet });
      for (const flag of flags) report.issues.push({ size, ...flag });
      console.log(
        size,
        routes.map((q) => q.frames.map((x) => x.length).join("/")).join(","),
        flags.length,
      );
    } catch (e) {
      report.errors.push({ size, error: String(e) });
      console.log(size, String(e));
    } finally {
      await p.close();
      save("travel", report);
    }
  }
  if (report.errors.length || report.issues.length) process.exitCode = 1;
});
