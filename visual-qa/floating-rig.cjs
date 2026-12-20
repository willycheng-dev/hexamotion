// Real mouse, touch and keyboard runs on the production immersive surface.
const { run, save, live, snap } = require("./kit.cjs");
const { mode } = require("./focus.cjs");
const sizes = (
  process.env.ONLY || "320x480,390x844,568x320,844x390,768x1024,1024x768,1440x900"
).split(",");
const pictures = process.env.STILLS === "1";
const checks = [],
  issues = [],
  errors = [];
function watch() {
  const find = (s) => document.querySelector(s);
  const rect = (e) => {
    const r = e.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height].map((x) => Math.round(x * 10) / 10);
  };
  const sample = () => {
    const viewer = find(".viewer"),
      box = rect(viewer),
      stop = find(".focus-stop");
    const [x, y, w, h] = rect(stop);
    return {
      box,
      active: viewer.dataset.moving === "true",
      glide: viewer.dataset.docking === "true",
      brake: stop.contains(document.elementFromPoint(x + w * 0.5, y + h * 0.5)),
      inside:
        box[0] >= -1 &&
        box[1] >= -1 &&
        box[0] + box[2] <= innerWidth + 1 &&
        box[1] + box[3] <= innerHeight + 1,
    };
  };
  const events = (window.qaHands = []);
  for (let type of [
    "pointerdown",
    "pointermove",
    "pointerup",
    "pointercancel",
    "lostpointercapture",
    "click",
    "contextmenu",
  ])
    addEventListener(
      type,
      (e) => {
        if (type === "pointerdown") {
          const { box, glide } = sample();
          window.qaCatch = {
            during: glide && !!e.target.closest?.(".pip-grip"),
            x: box[0],
            trusted: e.isTrusted,
          };
        }
        if (!e.target.closest?.(".floating-rig")) return;
        events.push([
          type,
          Math.round(e.timeStamp),
          Math.round(e.clientX),
          Math.round(e.clientY),
          e.pointerType,
          e.isTrusted,
        ]);
      },
      true,
    );
  let ticket = 0;
  const trace = (window.qaTravel = []);
  window.markTravel = () => {
    cancelAnimationFrame(ticket);
    trace.length = 0;
    const frame = () => {
      trace.push(sample());
      ticket = requestAnimationFrame(frame);
    };
    frame();
  };
  window.stopTravel = () => {
    cancelAnimationFrame(ticket);
    return { frames: trace.slice(), after: sample() };
  };
  window.checkInset = sample;
}
run(async (browser, url) => {
  for (const lang of (process.env.LOCALE || "zh-Hant,en").split(","))
    for (const size of sizes) {
      const [width, height] = size.split("x").map(Number),
        touch = width < 1120;
      const page = await browser.newPage({
        viewport: { width, height },
        isMobile: touch,
        hasTouch: touch,
      });
      const key = (lang === "en" ? "en-" : "tw-") + size;
      const emit = () => save("inset", { checks, issues, errors });
      const row = { key, touch, samples: [], gestures: [] };
      checks.push(row);
      const check = (v, msg) => {
        if (!v) issues.push([key, msg]);
      };
      const wait = (t) => page.waitForTimeout(t);
      const read = async (name) => {
        const data = await page.evaluate(() => window.checkInset());
        row.samples.push({ name, ...data });
        check(data.brake && data.inside, name + " geometry");
        return data.box;
      };
      const grip = page.locator(".pip-grip"),
        handle = page.locator(".pip-size");
      const focusHome = async () => {
        await grip.focus();
        await page.keyboard.press("Home");
        await wait(104);
      };
      const getCenter = async (e) => {
        let b = await e.boundingBox();
        if (!b) throw Error("Missing handle");
        return [b.x + b.width * 0.5, b.y + b.height * 0.5];
      };
      const eq = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 3);
      const home = async () => {
        await focusHome();
        check(eq(row.from, await read("home")), "Home changed the inset");
      };
      const record = async (name, action, reduce = false) => {
        await page.evaluate(() => window.markTravel());
        await action();
        await wait(345);
        const d = await page.evaluate(() => window.stopTravel());
        const count = d.frames.filter((f) => f.glide).length;
        row.gestures.push({
          name,
          frames: d.frames.length,
          gliding: count,
          positions: [...new Set(d.frames.map((f) => f.box.join(" ")))].length,
        });
        check(
          d.frames.every((f) => f.brake && f.inside),
          name + " blocked transport or left screen",
        );
        check(!d.after.active && !d.after.glide, name + " stuck");
        if (reduce) check(!count, "Travel in reduced motion");
        return read(name);
      };
      try {
        page.setDefaultTimeout(7000);
        page.on("pageerror", (e) => errors.push([key, e.message.slice(0, 170)]));
        await page.goto(url + "?lang=" + lang + "&scene=driving", { timeout: 65000 });
        await live(page, "driving");
        await mode(page, "immerse");
        await page.evaluate(watch);
        const cd = await page.context().newCDPSession(page);
        const input = (type, x, y, timestamp) =>
          cd.send("Input.dispatchMouseEvent", {
            type,
            timestamp,
            button: "left",
            buttons: type === "mouseReleased" ? 0 : 1,
            x,
            y,
            clickCount: 1,
          });
        const point = (type, x, y, timestamp) =>
          cd.send("Input.dispatchTouchEvent", {
            type: "touch" + type,
            timestamp,
            touchPoints: ["Move", "Start"].includes(type) ? [{ x, y }] : [],
          });
        const swipe = async ({ tab = grip, dx, dy, hold = 0, cancel = false }) => {
          const [x, y] = await getCenter(tab);
          if (touch) await point("Start", x, y);
          else {
            await page.mouse.move(x, y);
            await page.mouse.down();
          }
          for (let i = 1; i <= 3; i++) {
            const px = x + (dx * i) / 3,
              py = y + (dy * i) / 3;
            if (touch) await point("Move", px, py);
            else await page.mouse.move(px, py);
          }
          if (hold) await wait(hold);
          if (touch) await point(cancel ? "Cancel" : "End");
          else await page.mouse.up();
        };
        // Explicit sample times isolate the speed threshold from the duration of
        // Playwright round trips. Use trusted CDP input throughout. Still measure
        // the resulting travel on the real clock. Ordinary placement stays untimed.
        const flick = async () => {
          const [x, y] = await getCenter(grip);
          const start = Date.now() / 1000 - 0.07;
          const dx = -Math.min(width * 0.265, 242),
            dy = -Math.min(height * 0.212, 186);
          for (let i = 0; i <= 3; i++) {
            const px = x + (dx * i) / 3,
              py = y + (dy * i) / 3,
              stamp = start + i * 0.019;
            if (touch) await point(i ? "Move" : "Start", px, py, stamp);
            else await input(i ? "mouseMoved" : "mousePressed", px, py, stamp);
          }
          if (touch) await point("End", x + dx, y + dy, start + 0.064);
          else await input("mouseReleased", x + dx, y + dy, start + 0.064);
        };
        row.from = await read("start");
        // The final trusted mouse event changes position without another move.
        // A coalesced preview alone cannot serve as the release location.
        for (const [name, button] of [
          ["release", grip],
          ["resize", handle],
        ]) {
          const [x, y] = await getCenter(button);
          await page.mouse.move(x, y);
          await input("mousePressed", x, y);
          await wait(152);
          await input("mouseReleased", x - 26, y - (name === "resize" ? 0 : 18));
          await wait(152);
          const a = await read(name);
          if (name === "resize") check(a[2] >= row.from[2] + 9, "Dropped final width");
          else
            check(
              Math.abs(a[0] - row.from[0] + 26) < 3 && Math.abs(a[1] - row.from[1] + 18) < 3,
              "Dropped release coordinates",
            );
          await home();
        }
        const moveLeft = Math.min(82, width * 0.17),
          moveUp = Math.min(height * 0.16, 122);
        const held = await record("held", () => swipe({ dx: -moveLeft, dy: -moveUp, hold: 162 }));
        check(
          Math.abs(held[0] - row.from[0] + moveLeft) < 3 &&
            Math.abs(held[1] - row.from[1] + moveUp) < 3,
          "Deliberate placement lost",
        );
        if (touch) {
          const [x, y] = await getCenter(grip);
          const stamp = Date.now() / 1000 - 0.19;
          for (const offset of [0, 0.145]) {
            await point("Start", x, y, stamp + offset);
            await point("End", x, y, stamp + offset + 0.03);
          }
          await wait(108);
        } else {
          await grip.dblclick();
          await wait(108);
        }
        check(eq(row.from, await read("double")), "Double tap reset failed");
        await home();
        const docked = await record("flick", flick);
        check(docked[0] < 28 && docked[1] < row.from[1] - 17, "Throw did not dock");
        if (pictures) await snap(page, key + "-flick");
        await home();
        await grip.focus();
        const corners = [];
        for (const key of ["Enter", "Space", "Enter", "Enter"]) {
          const c = await record("keyboard-" + key, () => page.keyboard.press(key));
          corners.push(c.map(Math.round).join("/"));
        }
        check(new Set(corners).size === 4, "Keyboard did not cycle four positions");
        await home();
        await handle.focus();
        await page.keyboard.press("Enter");
        await wait(100);
        const magnified = await read("size-key");
        check(magnified[2] > row.from[2] + 6, "Size not keyboard activatable");
        await home();
        const explicit = await record("cancel", () =>
          swipe({ dx: -moveLeft, dy: -moveUp, hold: 135, cancel: touch }),
        );
        check(!eq(docked, explicit), "Pointer cancellation flung an inset");
        await home();
        await page.emulateMedia({ reducedMotion: "reduce" });
        const reduced = await record("reduce", flick, true);
        check(eq(reduced, docked), "Reduced-motion docking mismatch");
        await home();
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await flick();
        await grip.focus();
        await page.keyboard.press("Home");
        await wait(375);
        check(eq(row.from, await read("interrupt")), "Old frame overrode reset");
        // Let a keyboard dock approach the left side, then catch the same live
        // handle with a real touch (or mouse) before the spring reaches the wall.
        // Observe capture at dispatch, and require the inset to stay in hand.
        let intercepted = false;
        for (let attempt = 0; attempt < 3 && !intercepted; attempt++) {
          await focusHome();
          const rect = await grip.boundingBox();
          const offset = rect.x + rect.width * 0.5 - row.from[0],
            cy = rect.y + rect.height * 0.5;
          await page.keyboard.press("Enter");
          const intercept = await page.evaluate(
            async ({ start, radius, insetOffset }) => {
              const t = performance.now();
              while (performance.now() - t < 400) {
                const { box, glide } = window.checkInset();
                if (!glide) return null;
                if (box[0] < start + radius - insetOffset) {
                  return [start + radius * 0.36, box[0]];
                }
                await new Promise(requestAnimationFrame);
              }
              return null;
            },
            { start: docked[0] + offset, radius: rect.width * 0.52, insetOffset: offset },
          );
          if (!intercept) continue;
          const cx = intercept[0];
          if (touch) await point("Start", cx, cy);
          else await input("mousePressed", cx, cy);
          const caught = await page.evaluate(() => window.qaCatch);
          if (caught?.during && caught.trusted) {
            intercepted = true;
            const step = Math.min(66, width * 0.13);
            if (touch) await point("Move", cx + step, cy - 24);
            else await input("mouseMoved", cx + step, cy - 24);
            await wait(102);
            const repositioned = await read("grab");
            await wait(248);
            const stationary = await read("hold-grab");
            check(
              eq(stationary, repositioned) && Math.abs(stationary[0] - caught.x - step) < 3,
              "Spring or old frame moved a held inset",
            );
            row.regrab = { caught, stationary, step, attempt: attempt + 1 };
          }
          if (touch) await point("End");
          else
            await input(
              "mouseReleased",
              cx + (intercepted ? Math.min(66, width * 0.13) : 0),
              cy - (intercepted ? 24 : 0),
            );
          await wait(104);
        }
        check(intercepted, "Unable to intercept a live inset");
        await home();
        await grip.focus();
        await page.keyboard.press("ArrowLeft");
        await page.keyboard.press("ArrowUp");
        await wait(85);
        const arrows = await read("arrows");
        check(
          Math.abs(arrows[0] - row.from[0] + 20) < 2 && Math.abs(arrows[1] - row.from[1] + 20) < 2,
          "Arrow-key move",
        );
        await home();
        const [x, y] = await getCenter(grip);
        if (touch) {
          await point("Start", x, y);
          await point("Move", x - 30, y - 38);
        } else {
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x - 32, y - 36);
        }
        await wait(60);
        await page.setViewportSize({ width: height, height: width });
        await wait(610);
        if (touch) await point("End");
        else await page.mouse.up();
        await wait(225);
        await read("rotate");
        const rotated = await page.evaluate(() => window.checkInset());
        check(!rotated.active && !rotated.glide, "Rotation retained a stale drag");
        if (pictures) await snap(page, key + "-rotated");
        await page.setViewportSize({ width, height });
        await wait(550);
        await home();
        row.events = await page.evaluate(() => window.qaHands);
        check(!row.events.some((r) => r[0] === "contextmenu"), "Context menu");
        console.log(
          key,
          JSON.stringify(row.from),
          JSON.stringify(docked),
          row.samples.length,
          "issues",
          JSON.stringify(issues.filter((x) => x[0] === key)),
        );
      } catch (e) {
        console.log(key, "ERROR", String(e).slice(0, 140));
        errors.push([key, String(e).slice(0, 260)]);
        await snap(page, key + "-error").catch(() => {});
      } finally {
        await page.close();
        emit();
      }
    }
  if (errors.length || issues.length) process.exitCode = 1;
}).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
