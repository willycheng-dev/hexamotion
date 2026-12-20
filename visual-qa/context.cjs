// Exercise real context loss and restoration. No replacement event handlers
// or physics globals. The extension asks Chromium to drop actual GL resources.
const { run, live, save, snap } = require("./kit.cjs");
const assert = require("node:assert/strict");
const cases = (
  process.env.GX ||
  "marine:both,flight:world,manual:platform,free:platform,engineering:platform,film:world"
).split(",");
const sizes = (process.env.ONLY || "390x844,1440x900")
  .split(",")
  .map((k) => k.split("x").map(Number));
const locales = (process.env.LOCALE || "zh-Hant").split(",");

async function sample(p, selector) {
  const c = p.locator(selector).first();
  const area = await c.boundingBox();
  if (!area) return null;
  const left = Math.max(0, area.x + 0.13 * area.width);
  const top = Math.max(0, area.y + 0.12 * area.height);
  const clip = {
    x: left,
    y: top,
    width: Math.min(p.viewportSize().width - left, area.width * 0.74),
    height: Math.min(p.viewportSize().height - top, area.height * 0.76),
  };
  if (clip.width <= 3 || clip.height <= 3) return null;
  const buf = await p.screenshot({ type: "png", clip });
  return p.evaluate(async (a) => {
    const bytes = Uint8Array.from(atob(a), (x) => x.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const g = document.createElement("canvas").getContext("2d");
    g.drawImage(image, 0, 0, 96, 64);
    image.close();
    const data = g.getImageData(0, 0, 96, 64).data;
    let avg = 0,
      dev = 0,
      light = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i] * 0.22 + data[i + 1] * 0.7 + data[i + 2] * 0.08;
      avg += a;
      dev += a * a;
      if (a >= 95) light++;
    }
    avg /= 6144;
    return [avg, Math.sqrt(dev / 6144 - avg * avg), light / 6144].map((v) => +v.toFixed(3));
  }, buf.toString("base64"));
}

function state() {
  const modal = document.querySelector(".gx-recovery[open]");
  const timer = document.querySelector(".simtime,.ee-watch,.hx-play time");
  const player = document.querySelector(".hx-play"),
    bench = document.querySelector(".ee-engine");
  const now = timer?.dataset.time || timer?.textContent;
  const target = bench?.dataset.target;
  const controls = [...document.querySelectorAll(".command-reading")].map((e) => e.dataset.value);
  const held = !!document.querySelector(".world-window[data-dragging]");
  const views = (window.losses ?? []).map((t) => [
    t.key,
    t.canvas.isConnected,
    t.gl.isContextLost(),
  ]);
  const issues = [];
  if (modal) {
    for (const el of [modal, ...modal.querySelectorAll("button,h2,p")]) {
      const b = el.getBoundingClientRect();
      if (
        b.left < 0 ||
        b.top < 0 ||
        b.right > innerWidth + 1 ||
        b.bottom > innerHeight + 1 ||
        el.scrollWidth - el.clientWidth > 1 ||
        el.scrollHeight - el.clientHeight > 2
      )
        issues.push([
          el.className,
          [b.x, b.y, b.width, b.height].map(Math.round),
          el.scrollWidth,
          el.scrollHeight,
        ]);
      if (
        el.tagName === "BUTTON" &&
        !el.contains(document.elementFromPoint(b.x + b.width * 0.5, b.y + b.height * 0.5))
      )
        issues.push("covered " + el.className);
    }
  }
  return {
    now,
    controls,
    held,
    target,
    bodies: player?.dataset.bodies,
    phase: modal?.dataset.status,
    brake: modal?.querySelector(".gx-stop").disabled,
    issues,
    views,
  };
}
async function exercise(p, url, log, id, choice, touch, lang) {
  const [mode, key] = choice.split(":"),
    film = mode === "film",
    lab = mode === "engineering" || mode === "free";
  const entry = film ? "driving" : mode;
  const platform = lab ? ".hx-holder canvas" : ".studio .webgl canvas";
  const world = ".world-webgl canvas";
  const loc = (k) => p.locator(k).first();
  const tap = async (k) => (touch ? loc(k).tap() : loc(k).click());
  const gx = ".gx-recovery";
  const take = async (name, pic = true) => {
    const at = await p.evaluate(state);
    log.steps.push({ id, name, ...at });
    if (at.issues.length) log.issues.push([id, name, at.issues]);
    if (pic && !process.env.DRY) await snap(p, id + "-" + name);
    return at;
  };
  const wait = (ms) => p.waitForTimeout(ms);
  const ready = async (k) => loc(gx + "[open][data-status=" + k + "]").waitFor({ timeout: 45000 });
  await p.goto(url + "?lang=" + lang + "&" + (lab ? "panel=" : "scene=") + entry, {
    timeout: 80000,
  });
  if (!lab && entry !== "manual") await live(p, entry);
  await loc(platform).waitFor({ timeout: 50000 });
  await loc("#launch-preview").waitFor({ state: "hidden" });
  await wait(750);
  if (lab) await tap(mode === "free" ? "[data-launch=drop]" : "[data-op=drop]");
  if (film) {
    await tap(".station-film");
    await loc(".director-portal canvas").waitFor();
    await wait(650);
    await tap("[data-shutter=record]");
    await loc("[data-shutter=record][aria-pressed=true]").waitFor();
    await wait(490);
  }
  if (!film && !lab && entry !== "manual") await loc(".world-window").press("ArrowUp");
  const scopes = key === "both" ? ["world", "platform"] : [key];
  const pictures = film
    ? [".director-portal canvas"]
    : scopes.map((k) => (k === "world" ? world : platform));
  const pre = [];
  if (!film) for (const sel of pictures) pre.push(await sample(p, sel));
  let held = false;
  if (!film && (mode === "engineering" || (mode === "marine" && touch))) {
    const target = loc(
      mode === "engineering" ? '[data-knob=surge] .ee-nudge[data-step="1"]' : ".world-window",
    );
    if (await target.isVisible()) {
      const r = await target.boundingBox(),
        x = r.x + r.width * 0.5,
        y = r.y + r.height * 0.48;
      held = touch ? await p.context().newCDPSession(p) : true;
      if (touch) {
        await held.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        });
        if (mode !== "engineering")
          await held.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: x + 25, y: y + 13 }],
          });
      } else {
        await p.mouse.move(x, y);
        await p.mouse.down();
      }
    }
  }
  const before = await take("before", false);
  await p.evaluate(
    ([regions, rig, windowSelector]) => {
      window.losses = regions.map((key) => {
        const canvas = document.querySelector(key === "world" ? windowSelector : rig);
        const gl = canvas.getContext("webgl2");
        return { key, ext: gl.getExtension("WEBGL_lose_context"), gl, canvas };
      });
      for (const t of window.losses) t.ext.loseContext();
    },
    [scopes, platform, world],
  );
  await ready("waiting");
  await wait(320);
  const stopped = await take("interrupted");
  assert(!stopped.held, "gesture remained captured");
  assert(
    stopped.views.every((v) => v[2]),
    "context still active",
  );
  assert.equal(before.bodies, stopped.bodies);
  if (process.env.EXPIRE) await wait(9200);
  await p.keyboard.press("Escape");
  await wait(540);
  const rest = await take("locked", !!process.env.EXPIRE);
  assert.equal(rest.phase, "waiting");
  assert.equal(stopped.now, rest.now, "physics did not suspend");
  assert.equal(stopped.target, rest.target, "nudge leaked");
  assert.deepEqual(stopped.controls, rest.controls);
  if (held) {
    if (touch) await held.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    else await p.mouse.up();
  }
  if (film) {
    // Finishing a partial take mounts the review transport in place of
    // the record button. The director stays open in both cases.
    await loc(".director-portal[open][data-writing=false]").waitFor({
      state: "attached",
      timeout: 12000,
    });
    const saved = await loc(".director-portal[data-viewing=true]").count();
    if (saved) {
      const clip = loc(".director-portal video");
      await p.waitForFunction(
        () => document.querySelector(".director-portal video")?.readyState >= 2,
      );
      const sample = await clip.evaluate((e) => [
        e.videoWidth,
        e.videoHeight,
        e.duration,
        e.paused,
      ]);
      assert(
        sample[0] > 0 && sample[1] > 0 && sample[2] > 0 && sample[3],
        "invalid partial take " + JSON.stringify(sample),
      );
      log.pictures.push({ id, sel: "video", sample });
    } else
      assert(
        await loc("[data-shutter=record][aria-pressed=false]").count(),
        "missing record transport",
      );
  }
  if (process.env.BRAKE) {
    if (lang === "en") await p.keyboard.press("e");
    else await tap(".gx-stop");
    await wait(170);
    assert((await p.evaluate(state)).brake, "disabled stop");
  }
  if (key === "both") {
    await p.evaluate(() => window.losses[0].ext.restoreContext());
    await p.waitForFunction(() => !window.losses[0].gl.isContextLost());
    const half = await take("partial", false);
    assert.equal(half.phase, "waiting");
    assert.equal(half.views[1][2], true);
  }
  if (process.env.RESTORE === "event")
    await p.evaluate(() => window.losses.at(-1).ext.restoreContext());
  else await tap(".gx-primary");
  await ready("ready");
  const complete = await take("recovered");
  assert(
    complete.views.every((v) => v[1] && !v[2]),
    "context replaced or still lost",
  );
  if (!process.env.BRAKE) assert.equal(complete.now, rest.now);
  await tap(".gx-primary");
  await loc(gx).waitFor({ state: "hidden" });
  if (film) {
    assert(await loc(".director-portal").isVisible(), "lost director");
    if (await loc(".film-back button").isVisible()) await tap(".film-back button");
  }
  await wait(mode === "free" ? 1440 : 745);
  const after = await take("after");
  assert.equal(before.bodies, after.bodies);
  assert.equal(after.views.length, scopes.length);
  if (!process.env.BRAKE && !film) assert.notEqual(after.now, stopped.now, "clock did not resume");
  if (process.env.BRAKE) {
    const locked = film
      ? ".film-bar .estop[aria-pressed=true]"
      : lab
        ? ".hx-brake[aria-pressed=true]"
        : ".studio :is(.m-stop,.estop).engaged";
    assert((await p.locator(locked).count()) > 0, "brake released by recovery");
  }
  for (const [i, sel] of pictures.entries()) {
    const post = await sample(p, sel),
      old = pre[i];
    log.pictures.push({ id, sel, pre: old, post });
    assert(post && post[1] > 8, "3D output missing " + JSON.stringify(post));
    if (old && !film && !process.env.BRAKE && sel === platform && entry !== "marine")
      assert(Math.abs(old[0] - post[0]) < Math.max(17, old[0] * 0.38), "exposure mismatch");
  }
}
run(async (browser, url) => {
  const log = { steps: [], errors: [], issues: [], pictures: [], notes: [] };
  for (const [width, height] of sizes)
    for (const lang of locales)
      for (const choice of cases) {
        const touch = width < 1025 || height > width;
        const id =
          (lang === "en" ? "en" : "tw") +
          "-" +
          choice.replace(":", "-") +
          "-" +
          width +
          "x" +
          height;
        const p = await browser.newPage({
          viewport: { width, height },
          hasTouch: touch,
          isMobile: touch,
        });
        p.setDefaultTimeout(30000);
        p.on("console", (m) => {
          if (
            m.type() === "error" ||
            /INVALID_OPERATION|INVALID_VALUE|GL_OUT_OF_MEMORY|INVALID_FRAMEBUFFER_OPERATION/.test(
              m.text(),
            )
          )
            log.errors.push([id, m.text().slice(0, 300)]);
          if (m.type() === "warning") log.notes.push([id, m.text().slice(0, 175)]);
        });
        p.on("pageerror", (e) => log.errors.push([id, e.stack?.slice(0, 440)]));
        try {
          await exercise(p, url, log, id, choice, touch, lang);
          console.log("OK", id, log.steps.length, log.issues.length, log.errors.length);
        } catch (e) {
          const err = e.stack?.slice(0, 690) ?? String(e);
          log.errors.push([id, err]);
          console.log("FAILED", id, err);
          await snap(p, id + "-error").catch(() => {});
        } finally {
          await p.close();
          save("context", log);
        }
      }
  console.log("summary", log.steps.length, log.issues.length, log.errors.length, log.notes.length);
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.issues, []);
});
