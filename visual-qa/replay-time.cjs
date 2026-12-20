// Trusted inputs only. Covers recent frames and the experiment archive.
const { run, secondary, save, snap } = require("./replay-browser.cjs");
const sizes = (
  process.env.ONLY || "280x600,320x480,390x844,568x320,653x280,844x390,768x1024,1024x768,1440x900"
).split(",");
const modes = (process.env.START || "free,engineering,records").split(",");
const langs = (process.env.LOCALE || "zh-Hant,en").split(",");
const photos = process.env.STILLS === "1";
const report = { checks: [], issues: [], errors: [] };
function measure(sel) {
  const e = document.querySelector(sel),
    a = e.querySelector("input"),
    r = e.getBoundingClientRect(),
    i = a.getBoundingClientRect();
  const row = e.closest(".hx-review"),
    tray = document.querySelector(".hx-recap");
  const rect = (n) => {
    const v = n.getBoundingClientRect();
    return [v.left, v.top, v.width, v.height].map((x) => Math.round(x * 10) / 10);
  };
  const inside = (child, parent, pad = 1) =>
    child.left >= parent.left - pad &&
    child.top >= parent.top - pad &&
    child.bottom <= parent.bottom + pad &&
    child.right <= parent.right + pad;
  const pairs = [];
  const screen = { top: 0, right: innerWidth, bottom: innerHeight, left: 0 };
  const open = (el) => el.offsetWidth && el.offsetHeight;
  const body = row.querySelectorAll("button,input");
  for (const target of body) {
    if (!open(target)) continue;
    const box = target.getBoundingClientRect();
    if (!inside(box, screen)) pairs.push(["edge", target.className, rect(target)]);
    const x = box.left + box.width * 0.5,
      y = box.top + box.height * 0.5;
    if (!target.contains(document.elementFromPoint(x, y)))
      pairs.push(["blocked", target.className]);
    for (const other of body) {
      if (!open(other) || target === other) continue;
      const b = other.getBoundingClientRect();
      if (
        Math.min(b.right, box.right) - Math.max(b.left, box.left) > 1 &&
        Math.min(b.bottom, box.bottom) - Math.max(b.top, box.top) > 1
      )
        pairs.push(["overlap", target.className, other.className]);
    }
  }
  const caption = e.querySelector("header");
  if (caption) {
    let prev = r.left;
    for (const el of caption.children) {
      if (!open(el)) continue;
      const b = el.getBoundingClientRect();
      if (b.left < prev - 1 || !inside(b, r, 1.5) || el.clientWidth + 1 < el.scrollWidth)
        pairs.push(["caption", el.nodeName, rect(el)]);
      prev = b.right;
    }
  }
  const at = e.dataset.index == null ? +a.value : +e.dataset.index;
  const t = tray?.querySelector(".hx-peak");
  if (t && open(t)) {
    const b = t.getBoundingClientRect();
    if (t.scrollWidth - t.clientWidth > 1 || !inside(b, screen)) pairs.push(["clip-peak", rect(t)]);
    if (!t.contains(document.elementFromPoint(b.left + b.width * 0.5, b.top + b.height * 0.5)))
      pairs.push(["blocked peak", rect(t)]);
  }
  if (tray) {
    const body = tray.parentElement;
    if (body.scrollWidth > body.clientWidth + 1 || body.scrollHeight > body.clientHeight + 1)
      pairs.push([
        "rail-tray",
        body.clientWidth,
        body.clientHeight,
        body.scrollWidth,
        body.scrollHeight,
      ]);
  }
  const hit = [0.1, 0.5, 0.9].map(
    (f) => document.elementFromPoint(i.left + i.width * 0.51, i.top + i.height * f) === a,
  );
  return {
    at,
    read: +a.value,
    full: +a.max,
    peak: e.dataset.peak == null ? null : +e.dataset.peak,
    signal: e.dataset.signal,
    focus: document.activeElement === a,
    hands: e.dataset.grab === "true",
    fine: e.dataset.fine === "true",
    rect: rect(e),
    range: rect(a),
    hit,
    errors: pairs,
    card: t && open(t) ? rect(t) : null,
    label: a.getAttribute("aria-valuetext"),
    scroll: document.documentElement.scrollWidth - innerWidth,
    transport: rect(row),
    ink: caption?.innerText.trim().slice(0, 110),
  };
}
run(async (browser, url) => {
  report.engine = browser.version();
  report.family = secondary || "chromium";
  for (const size of sizes)
    for (const space of modes)
      for (const lang of langs) {
        const [width, height] = size.split("x").map(Number),
          touch = width <= 1120;
        const key = (lang === "en" ? "en" : "tw") + "-" + space + "-" + size;
        const p = await browser.newPage({
          viewport: { width, height },
          hasTouch: touch,
          isMobile: touch && secondary !== "firefox",
        });
        const item = { key, touch, dragType: touch && !secondary ? "touch" : "mouse", samples: [] };
        report.checks.push(item);
        const bad = (msg) => report.issues.push([key, msg]);
        const check = (v, msg) => {
          if (!v) bad(msg);
        };
        p.setDefaultTimeout(6100);
        p.on("pageerror", (e) => report.errors.push([key, e.message.slice(0, 180)]));
        const loc = (k) => p.locator(k).first(),
          wait = (t) => p.waitForTimeout(t),
          visible = async (k) => loc(k).isVisible();
        const tap = async (k, ms = 122) => {
          if (touch) await loc(k).tap();
          else await loc(k).click();
          await wait(ms);
        };
        const sel =
          (space === "records"
            ? ".archive-film "
            : space === "engineering"
              ? ".ee-view "
              : ".hx-play ") + ".hx-review .hx-track";
        const slider = loc(sel + " input");
        const sample = async (name) => {
          const q = await p.evaluate(measure, sel);
          check(!q.errors.length, name + " " + JSON.stringify(q.errors));
          check(q.scroll <= 1, name + " horizontal overflow");
          check(q.hit.every(Boolean), name + " incomplete hit area");
          check(q.range[3] >= 31.8, name + " short touch target");
          check(q.label?.length > 5, name + " missing label");
          check(Math.abs(q.read - q.at) < 0.073, name + " slider mismatch");
          if (lang === "en")
            check(!/[\u3400-\u9fff]/.test(q.ink + q.label), name + " label locale");
          item.samples.push({ name, ...q });
          return q;
        };
        try {
          const play = space === "free";
          await p.goto(url + "?panel=" + (play ? "free" : "engineering") + "&lang=" + lang, {
            timeout: 60000,
          });
          await loc(
            (play ? ".hx-play " : ".ee-grid[data-ready=true] ") + ".hx-holder canvas",
          ).waitFor({ timeout: 44000 });
          await wait(960);
          if (await visible(".boot-step")) await tap(".boot-step");
          if (play) {
            await tap('[data-launch="drop"]', 375);
            await tap('[data-motion="circle"]', 1450);
          } else await wait(790);
          if (space === "records") {
            if (await visible('.ee-nav [data-dialog="experiments"]'))
              await tap('.ee-nav [data-dialog="experiments"]');
            else {
              await tap(".ee-switcher");
              await tap('.ee-layout-settings [data-dialog="experiments"]');
            }
            await loc(".ee-dialog").waitFor();
            if (!(await visible('[data-tab="records"][aria-pressed=true]')))
              await tap('.ee-dialog [data-tab="records"]', 240);
            await loc(".lab-camera canvas").waitFor();
            await tap('[data-tape="toggle"]', 1350);
            await tap('[data-tape="toggle"]', 220);
            await tap('[data-tape="play"]');
          } else {
            await tap(".hx-speed");
            await tap('[data-review="buffer"]');
          }
          await slider.waitFor();
          await wait(380);
          if (photos) await snap(p, key + "-replay");
          const first = await sample("play");
          const [l, t, w, h] = first.range;
          const input = secondary ? null : await p.context().newCDPSession(p);
          const finger = (action, x, y) =>
            input.send("Input.dispatchTouchEvent", {
              type: "touch" + action,
              touchPoints: ["Move", "Start"].includes(action) ? [{ x, y }] : [],
            });
          const mouse = async (action, x, y) => {
            if (!secondary)
              return input.send("Input.dispatchMouseEvent", {
                type: "mouse" + action,
                button: "left",
                buttons: action === "Released" ? 0 : 1,
                clickCount: 1,
                x,
                y,
              });
            await p.mouse.move(x, y);
            if (action === "Pressed") await p.mouse.down();
            else if (action === "Released") await p.mouse.up();
          };
          const start = (x, y) =>
            item.dragType === "touch" ? finger("Start", x, y) : mouse("Pressed", x, y);
          const slide = (x, y) =>
            item.dragType === "touch" ? finger("Move", x, y) : mouse("Moved", x, y);
          const release = (x, y) =>
            item.dragType === "touch" ? finger("End") : mouse("Released", x, y);
          await slider.focus();
          const keyframe = async (k) => {
            await p.keyboard.press(k);
            await wait(95);
            return sample(k);
          };
          const origin = await keyframe("Home");
          check(origin.at === 0, "Home");
          const step = await keyframe("ArrowRight");
          check(Math.abs(step.at - 1) < 0.001, "One frame");
          const tick = await keyframe("Shift+ArrowRight");
          check(Math.abs(tick.at - 1.125) < 0.001, "Interpolated frame");
          const end = await keyframe("End");
          check(Math.abs(end.at - end.full) < 0.001, "End");
          if (play)
            check(first.peak !== null && first.signal === "speed", "Expected rolling trace");
          if (first.peak !== null) {
            const atPeak = await keyframe("p");
            check(Math.abs(atPeak.at - first.peak) < 0.001, "P missed peak");
            if (first.card) {
              await keyframe("Home");
              await tap(".hx-peak");
              check(Math.abs((await sample("peak-card")).at - first.peak) < 0.001, "Peak button");
            }
            const px = l + (w * first.peak) / first.full;
            const targetX = Math.min(l + w - 2, Math.max(l + 2, px));
            if (secondary && touch) await p.touchscreen.tap(targetX, t + h * 0.69);
            else {
              await start(targetX, t + h * 0.69);
              await release(targetX, t + h * 0.69);
            }
            await wait(160);
            check(Math.abs((await sample("diamond")).at - first.peak) < 0.126, "Peak diamond");
          }
          const x = Math.round(l + w * 0.22),
            y = Math.round(t + h * 0.36),
            mid = Math.round(l + w * 0.5),
            dy = y - 57;
          await start(x, y);
          await slide(mid, y);
          await wait(120);
          const a = await sample("seek");
          check(a.hands && !a.fine, "Normal motion not captured");
          check(Math.abs(a.at / a.full - 0.5) < 0.093, "Incorrect coarse seek");
          await slide(mid, dy);
          await wait(90);
          const f = await sample("fine");
          check(f.fine && f.hands && Math.abs(a.at - f.at) < 0.14, "Fine seek jumped");
          const dx = 27;
          await slide(mid + dx, dy);
          await wait(110);
          const q = await sample("nudge");
          const expect = dx * Math.min(0.2, first.full / w / 8);
          check(
            q.fine && Math.abs(q.at - f.at - expect) < 0.18,
            "Fine seek gain " + [q.at - f.at, expect],
          );
          if (photos) await snap(p, key + "-fine");
          await release(mid + dx, dy);
          await wait(180);
          const stop = await sample("release");
          check(!stop.hands && !stop.fine && Math.abs(stop.at - q.at) < 0.14, "Release drift");
          if (item.dragType === "touch") {
            await start(x, y);
            await slide(x + 26, dy);
            await wait(88);
            await finger("Cancel");
            await wait(103);
            const c = await sample("cancel");
            check(!c.fine && !c.hands, "Stuck after cancel");
          }
          await keyframe("Home");
          await tap(sel.replace(".hx-track", "button:nth-child(3)"));
          check(Math.abs((await sample("advance")).at - 1) < 0.001, "Step button");
          await tap(sel.replace(".hx-track", ".hx-return"));
          check(!(await slider.isVisible()), "Return to live");
          console.log(
            key,
            first.signal,
            first.peak,
            w,
            h,
            item.samples.length,
            "issues",
            JSON.stringify(report.issues.filter((k) => k[0] === key).slice(0, 2)),
          );
        } catch (e) {
          const msg = e.message.slice(0, 318);
          report.errors.push([key, msg]);
          console.log("ERROR", key, msg.slice(0, 175));
          await snap(p, key + "-error").catch(() => {});
        } finally {
          await p.close();
          save("review-rail", report);
        }
      }
  if (report.errors.length || report.issues.length) process.exitCode = 1;
}).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
