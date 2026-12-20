// Verify the production replay readout using only real pointer and key events.
const { run, secondary, save, snap } = require("./replay-browser.cjs");
const sizes = (
  process.env.ONLY || "280x600,320x480,390x844,568x320,653x280,844x390,768x1024,1024x768,1440x900"
).split(",");
const langs = (process.env.LOCALE || "zh-Hant,en").split(",");
const photos = process.env.STILLS === "1";
const report = { checks: [], issues: [], errors: [] };
// Capture the composited stage, not the visibility flag or WebGL draw calls.
// Only saturated cyan *added* at the same A/B positions counts as a match.
async function readOutline(page, [x, y, width, height]) {
  const clip = { x, y, width, height };
  return (await page.screenshot({ type: "png", clip, scale: "css" })).toString("base64");
}
async function outlineDelta([before, after]) {
  const decode = async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = document.createElement("canvas");
    const { width, height } = bitmap;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return ctx.getImageData(0, 0, width, height);
  };
  const a = await decode(before),
    b = await decode(after);
  if (a.width !== b.width || a.height !== b.height)
    throw Error("Stage resized while replay was paused");
  const mint = (rgba, i) => rgba[i + 1] > rgba[i] + 20 && rgba[i + 2] > rgba[i] + 15;
  let gain = 0,
    loss = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const amount = b.data[i + 1] - a.data[i + 1];
    if (amount > 20 && mint(b.data, i)) gain++;
    if (amount < -20 && mint(a.data, i)) loss++;
  }
  return { width: a.width, height: a.height, gain, loss };
}
function inspectPair() {
  const desk = document.querySelector(".ab-desk");
  const rail = document.querySelector(".ee-view .hx-rail-time");
  const grid = document.querySelector(".ee-engine");
  const visible = (n) => n && n.offsetWidth && n.offsetHeight;
  const rect = (n) => n.getBoundingClientRect();
  const summary = (r) => [r.left, r.top, r.width, r.height].map((x) => Math.round(x * 10) / 10);
  const screen = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const inside = (a, b, t = 1) =>
    a.left >= b.left - t &&
    a.top >= b.top - t &&
    a.right <= b.right + t &&
    a.bottom <= b.bottom + t;
  const issues = [];
  const r = rect(desk),
    controls = [...desk.querySelectorAll("button")].filter(visible);
  if (!visible(desk) || !inside(r, screen)) issues.push(["offscreen", summary(r)]);
  if (visible(document.querySelector(".ee-drives .ee-rack"))) issues.push(["stale drives"]);
  const ref = desk.querySelector(".ab-inner");
  if (ref.scrollWidth > ref.clientWidth + 1 || ref.scrollHeight > ref.clientHeight + 1)
    issues.push([
      "overflow",
      ref.scrollWidth - ref.clientWidth,
      ref.scrollHeight - ref.clientHeight,
    ]);
  const id = (n) =>
    n.dataset.pair || n.dataset.compare || n.dataset.channel || n.className || n.localName;
  const elements = [...desk.querySelectorAll(".ab-inner *:not(svg,svg *,i,figure *)")].filter(
    visible,
  );
  const overlap = (a, b) =>
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  for (const el of elements) {
    const q = rect(el);
    if (!inside(q, r, 1)) issues.push(["clip", id(el), summary(q)]);
    // Inline boxes have no clientWidth. Firefox also reports the font's
    // full ascent and descent as scrollHeight on tight, visible line boxes.
    // Test painted text against its containing cell, including the last
    // glyph and unit. Keep the overflow check for boxes that can clip it.
    const style = getComputedStyle(el);
    const textLeaf = !el.children.length && el.textContent.trim();
    if (textLeaf) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const bounds = style.overflow === "visible" ? rect(el.parentElement) : q;
      for (const line of range.getClientRects()) {
        if (!inside(line, bounds, 1.25) || !inside(line, r, 1.25))
          issues.push(["ink", id(el), el.textContent.slice(0, 32), summary(line), summary(bounds)]);
      }
    }
    if (
      style.display !== "inline" &&
      (el.scrollWidth - el.clientWidth > 1 ||
        ((!textLeaf || style.overflowY !== "visible") && el.scrollHeight - el.clientHeight > 1))
    )
      issues.push([
        "text",
        id(el),
        el.innerText.slice(0, 32),
        el.scrollWidth - el.clientWidth,
        el.scrollHeight - el.clientHeight,
      ]);
    const kids = [...el.children].filter(
      (n) =>
        visible(n) &&
        n.localName !== "i" &&
        !n.closest("figure") &&
        getComputedStyle(n).position !== "absolute",
    );
    kids.forEach((a, j) => {
      const g = rect(a);
      if (!inside(g, q, 1.25)) issues.push(["inner", id(el), id(a), summary(g), summary(q)]);
      for (const b of kids.slice(j + 1))
        if (overlap(g, rect(b))) issues.push(["overlap", id(el), id(a), id(b)]);
    });
  }
  for (const c of controls) {
    const q = rect(c);
    for (const f of [0.2, 0.5, 0.8]) {
      if (!c.contains(document.elementFromPoint(q.left + q.width * 0.47, q.top + q.height * f)))
        issues.push(["occluded", id(c)]);
    }
  }
  const head = rail.querySelector("header");
  if (head.scrollWidth - head.clientWidth > 1) issues.push(["rail", head.innerText]);
  const rows = [...desk.querySelectorAll(".ab-table button")].map((n) => ({
    a: +n.dataset.from,
    b: +n.dataset.to,
    d: +n.dataset.diff,
    diff: n.querySelector("strong").textContent,
    label: n.getAttribute("aria-label"),
    active: n.getAttribute("aria-pressed") === "true",
  }));
  const pin = desk.querySelector('[data-pair="pin"]');
  const sel = rows.findIndex((r) => r.active);
  return {
    r: summary(r),
    stage: summary(rect(document.querySelector(".ee-view .hx-render"))),
    visible: controls.length,
    issues: issues.slice(0, 6),
    labels: [...controls].map((n) => n.innerText + " " + n.getAttribute("aria-label")).join(" "),
    field: desk.dataset.field,
    A: +desk.dataset.anchor,
    B: +desk.dataset.head,
    at: +rail.dataset.index,
    ref: +rail.dataset.ref,
    end: +rail.querySelector("input").max,
    ghost: desk.dataset.ghost === "true",
    pin: pin.querySelector("time").innerText,
    grab: rail.dataset.grab === "true",
    movingA: rail.dataset.pin === "true",
    fine: rail.dataset.fine === "true",
    rail: summary(rect(rail)),
    view: grid.dataset.pose?.split(",").map(Number),
    picked: +grid.dataset.selected,
    rows,
    sel,
    scroll: document.documentElement.scrollWidth - innerWidth,
    minControl: Math.min(...controls.map((c) => Math.min(rect(c).width, rect(c).height))),
  };
}
module.exports = { inspectPair };
if (require.main === module)
  run(async (browser, url) => {
    report.engine = browser.version();
    report.family = secondary || "chromium";
    for (const size of sizes)
      for (const lang of langs) {
        const [width, height] = size.split("x").map(Number),
          touch = width <= 1120;
        const key = (lang === "en" ? "en" : "tw") + "-" + size;
        const p = await browser.newPage({
          viewport: { width, height },
          hasTouch: touch,
          isMobile: touch && secondary !== "firefox",
        });
        const item = { key, touch, tests: [], checks: 0 };
        report.checks.push(item);
        const bad = (msg) => report.issues.push([key, msg]);
        const check = (v, msg) => {
          item.checks++;
          if (!v) bad(msg);
        };
        p.setDefaultTimeout(6800);
        p.on("pageerror", (e) => report.errors.push([key, e.message.slice(0, 180)]));
        const loc = (k) => p.locator(k).first(),
          wait = (t) => p.waitForTimeout(t),
          visible = async (k) => loc(k).isVisible();
        const tap = async (k, ms = 115) => {
          if (touch) await loc(k).tap();
          else await loc(k).click();
          await wait(ms);
        };
        const slider = loc(".ee-view .hx-rail-input");
        const match = (a, b) => Math.abs(a - b) < 0.00001;
        const sample = async (label) => {
          const q = await p.evaluate(inspectPair);
          check(!q.issues.length, label + " " + JSON.stringify(q.issues));
          check(q.scroll <= 1, label + " horizontal overflow");
          check(q.visible === 12, label + " missing controls " + q.visible);
          check(
            q.rows.length === 6 && q.sel >= 0 && q.rows.filter((r) => r.active).length === 1,
            label + " missing rows",
          );
          check(match(q.ref, q.A) && match(q.at, q.B), label + " rail disagreement");
          check(match(parseFloat(q.pin), +(q.A / 30).toFixed(3)), label + " time mismatch");
          if (lang === "en") check(!/[\u3400-\u9fff]/.test(q.labels), label + " untranslated");
          for (const r of q.rows) {
            const error = q.field === "force" ? 0.05001 : 0.00501;
            check(
              match(r.b - r.a, r.d) && Math.abs(r.d - Number(r.diff)) < error,
              label + " delta",
            );
          }
          if (q.field === "pose")
            q.rows.forEach((r, i) =>
              check(
                match(
                  r.b,
                  i < 3 ? (q.view[i] - (i === 2 ? 0.48 : 0)) * 1e3 : (q.view[i] * 180) / Math.PI,
                ),
                label + " pose " + i,
              ),
            );
          const { labels, ...measured } = q;
          item.tests.push({ label, ...measured });
          return q;
        };
        try {
          await p.addInitScript(() => {
            window.qaPairInput = [];
            for (const event of [
              "pointerdown",
              "pointermove",
              "pointerup",
              "pointercancel",
              "lostpointercapture",
            ]) {
              addEventListener(
                event,
                (e) => {
                  if (e.target?.matches?.(".hx-rail-input"))
                    window.qaPairInput.push([e.type, e.pointerType, e.pointerId, e.isTrusted]);
                },
                true,
              );
            }
          });
          await p.goto(url + "?panel=engineering&lang=" + lang, { timeout: 60000 });
          await loc(".ee-grid[data-ready=true] .hx-holder canvas").waitFor({ timeout: 44000 });
          await wait(950);
          if (await visible(".boot-step")) await tap(".boot-step");
          await tap('[data-page="tasks"]');
          await tap('.ee-tasks [data-command="tracking"]', 1790);
          await tap(".hx-speed");
          await tap('[data-review="buffer"]');
          await slider.waitFor();
          await wait(175);
          if (!(await visible(".ab-desk"))) await tap(".ee-panel-tabs [data-switch-panel=inputs]");
          const first = await sample("play");
          check(!first.ghost && first.A === 0 && first.B > 0, "initial playback");
          const focus = async (key) => {
            await slider.focus();
            await p.keyboard.press(key);
            await wait(86);
          };
          await focus("Home");
          await focus("ArrowRight");
          await focus("Shift+ArrowRight");
          await focus("a");
          const pinned = await sample("pinned");
          check(
            match(pinned.A, 1.125) && match(pinned.A, pinned.B) && pinned.ghost,
            "keyboard pin",
          );
          await focus("End");
          const end = await sample("end");
          check(match(end.B, end.end) && end.ghost && match(end.A, pinned.A), "anchor moved");
          check(
            end.rows.some((r) => Math.abs(r.d) > 0.05),
            "no movement in tape",
          );
          if (photos) await snap(p, key + "-compare");
          await tap(".ab-table [data-channel='4']");
          const leg = await sample("leg");
          check(leg.sel === 4 && leg.picked === 4, "leg linking");
          await tap("[data-pair=swap]");
          const flipped = await sample("swap");
          check(match(flipped.A, end.B) && match(flipped.B, end.A), "swap");
          check(
            flipped.rows.every(
              (r, i) =>
                match(r.a, end.rows[i].b) &&
                match(r.b, end.rows[i].a) &&
                match(r.d, -end.rows[i].d),
            ),
            "non-reversible difference",
          );
          await tap("[data-pair=eye]");
          const off = await sample("off");
          check(!off.ghost && match(off.A, end.B), "outline switch");
          const independent = await readOutline(p, off.stage);
          if (photos) await snap(p, key + "-hidden");
          await tap("[data-pair=eye]");
          await wait(145);
          const overlay = await readOutline(p, off.stage);
          item.outline = await p.evaluate(outlineDelta, [independent, overlay]);
          check(item.outline.gain > item.outline.loss + 40, "Missing outline in rendered stage");
          if (photos) await snap(p, key + "-shown");
          await tap("[data-compare=force]");
          const force = await sample("force");
          check(force.field === "force" && force.sel === 4, "force tab");
          await tap("[data-compare=pose]");
          await tap(".ab-table [data-channel='2']");
          const pose = await sample("pose");
          check(pose.field === "pose" && pose.sel === 2, "pose tab");
          if (photos) await snap(p, key + "-pose");
          await tap("[data-pair=pin]");
          const again = await sample("repin");
          check(
            match(again.A, again.B) && again.rows.every((r) => r.diff === "0.00"),
            "zero baseline",
          );
          const [l, t, w, h] = again.rail;
          const y = t + h * 0.49,
            x = (u) => l + w * u;
          await p.keyboard.down("Shift");
          await p.mouse.move(x(0.36), y);
          await p.mouse.down();
          await p.mouse.move(x(0.51), y, { steps: 3 });
          await wait(115);
          const shifted = await sample("shift");
          await p.mouse.up();
          await p.keyboard.up("Shift");
          await wait(120);
          check(
            shifted.movingA &&
              shifted.grab &&
              Math.abs(shifted.A / shifted.end - 0.51) < 0.11 &&
              match(shifted.B, again.B),
            "Shift must move only A",
          );
          if (touch && !secondary) {
            const cd = await p.context().newCDPSession(p);
            const finger = (id, u, dy = 0) => ({ id, x: x(u), y: y + dy });
            const send = (action, ...touchPoints) =>
              cd.send("Input.dispatchTouchEvent", { type: "touch" + action, touchPoints });
            await send("Start", finger(1, 0.76));
            await wait(90);
            await send("Start", finger(1, 0.76), finger(2, 0.23));
            await wait(90);
            await send("Move", finger(1, 0.91), finger(2, 0.34));
            await wait(160);
            const dual = await sample("split");
            check(
              dual.grab &&
                dual.movingA &&
                Math.abs(dual.A / dual.end - 0.34) < 0.11 &&
                Math.abs(dual.B / dual.end - 0.91) < 0.11,
              "independent fingers " + [dual.A, dual.B, dual.end],
            );
            if (photos) await snap(p, key + "-dual");
            await send("Move", finger(1, 0.91), finger(2, 0.34, -50));
            await wait(120);
            const fine = await sample("fine");
            check(
              fine.fine &&
                fine.grab &&
                fine.movingA &&
                match(fine.B, dual.B) &&
                match(fine.A, dual.A),
              "anchor fine tracking",
            );
            await send("End");
            await wait(155);
            const released = await sample("released");
            check(
              !released.grab &&
                !released.movingA &&
                !released.fine &&
                match(released.B, dual.B) &&
                match(released.A, dual.A),
              "release changed playhead",
            );
            await send("Start", finger(1, 0.76), finger(2, 0.19));
            await wait(98);
            await send("Cancel");
            await wait(123);
            const cancelled = await sample("cancelled");
            check(!cancelled.grab && !cancelled.movingA && !cancelled.fine, "cancel cleanup");
            // Also test a mouse contact on B and a simultaneous touch on A. CDP
            // ends all touches together. Independent pointers can lift separately.
            await p.mouse.move(x(0.73), y);
            await p.mouse.down();
            await wait(98);
            await send("Start", finger(7, 0.27));
            await wait(110);
            const mixed = await sample("mixed");
            check(mixed.grab && mixed.movingA, "simultaneous inputs");
            await p.mouse.up();
            await wait(112);
            await send("Move", finger(7, 0.46));
            await wait(110);
            const independent = await sample("remaining");
            check(
              independent.grab &&
                independent.movingA &&
                match(mixed.B, independent.B) &&
                independent.A > mixed.A,
              "first release must preserve A",
            );
            await send("End");
            await wait(140);
          }
          await p.mouse.move(x(0.32), y);
          await p.mouse.down();
          await wait(90);
          await p.setViewportSize({ width: width + 1, height: height + 1 });
          await wait(260);
          await p.mouse.up();
          await wait(112);
          const resized = await sample("resize");
          check(!resized.grab && !resized.movingA && !resized.fine, "viewport resize");
          item.events = await p.evaluate(() => window.qaPairInput);
          check(
            item.events.length > 0 && item.events.every((e) => e[3]),
            "untrusted pointer input",
          );
          await tap(".ee-view .hx-return");
          check(
            !(await visible(".ab-desk")) && !(await visible(".ee-view .hx-review")),
            "live teardown",
          );
          check(await visible(".ee-drives .ee-rack[data-pane=tasks]"), "controls not restored");
          await tap(".hx-speed");
          await tap('[data-review="buffer"]');
          await slider.waitFor();
          await wait(195);
          const next = await sample("another");
          check(!next.ghost && next.A === 0, "stale reference on next session");
          await tap(".ee-view .hx-return");
          console.log(
            key,
            item.checks,
            first.r.slice(2).join("x"),
            first.minControl,
            "issues",
            JSON.stringify(report.issues.filter((r) => r[0] === key).slice(0, 2)),
          );
        } catch (e) {
          const msg = e.message.slice(0, 420);
          report.errors.push([key, msg]);
          console.log("ERROR", key, msg.slice(0, 225));
          await snap(p, key + "-error").catch(() => {});
        } finally {
          await p.close();
          save("compare", report);
        }
      }
    if (report.errors.length || report.issues.length) process.exitCode = 1;
  }).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
