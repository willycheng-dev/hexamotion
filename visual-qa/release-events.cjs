// A short, trusted release at a new point. Exercises coalescing and a changing viewport.
// Pointercancel and unexpected capture loss must never apply the cancel coordinates.
const { run, live, save, snap } = require("./kit.cjs");
const { setPage } = require("./director.cjs");
const { openDocument } = require("./reference.cjs");
const assert = require("node:assert/strict");
const rows = [],
  errors = [],
  issues = [],
  lastPoints = [];
const wanted = process.env.START
  ? process.env.START.split(",")
  : ["engineering", "manual", "marine", "film", "guide"];
const screenshots = process.env.STILLS === "1";
const screen = (process.env.ONLY || "1440x900").split("x").map(Number);
run(async (b, url) => {
  const report = { version: b.version(), screen, rows, errors, issues, lastPoints };
  function emit() {
    save("last-point", report);
  }
  for (const mode of wanted) {
    const p = await b.newPage({ viewport: { width: screen[0], height: screen[1] } });
    const cd = await p.context().newCDPSession(p);
    const wait = (ms) => p.waitForTimeout(ms);
    const at = (sel) => p.locator(sel).first();
    const box = (sel) => at(sel).boundingBox();
    const hit = async (sel, s = 165) => {
      await at(sel).click();
      await wait(s);
    };
    const attr = (sel, name) => at(sel).getAttribute(name);
    const down = (type, x, y) =>
      cd.send("Input.dispatchMouseEvent", {
        type,
        button: "left",
        buttons: type === "mouseReleased" ? 0 : 1,
        x,
        y,
        clickCount: 1,
      });
    const seen = (key, from, expected, to, ok) => {
      const r = { mode, key, from, expected, to, ok: !!ok };
      rows.push(r);
      if (!ok) issues.push([mode, key]);
      console.log(key, JSON.stringify([from, expected, to]), ok ? "PASS" : "FAIL");
      emit();
    };
    const probe = async (key, x, y, dx, dy, read, goal, check) => {
      const from = await read(),
        target = typeof goal === "function" ? goal(from) : goal;
      await p.mouse.move(x, y);
      await p.evaluate(() => {
        window.qaReleases = [];
      });
      await down("mousePressed", x, y);
      await wait(121);
      await down("mouseReleased", x + dx, y + dy);
      await wait(213);
      const to = await read();
      const raw = await p.evaluate(() => window.qaReleases);
      lastPoints.push({ key, raw });
      assert.deepEqual(
        raw.map((i) => i[0]),
        ["pointerdown", "pointerup"],
      );
      assert(raw.every((a) => a[1]));
      seen(key, from, target, to, check(to, target, from));
      if (screenshots) await snap(p, "release-" + key);
      return { to, from };
    };
    const center = (r) => [r.x + r.width * 0.5, r.y + r.height * 0.5];
    p.on("pageerror", (e) => errors.push([mode, e.message.slice(0, 150)]));
    p.setDefaultTimeout(7100);
    await p.addInitScript(() => {
      for (const name of ["pointerdown", "pointermove", "pointerup"])
        addEventListener(
          name,
          (e) => {
            window.qaReleases?.push([
              e.type,
              e.isTrusted,
              e.clientX,
              e.clientY,
              e.target.closest?.("[role]")?.role || e.target.localName,
            ]);
          },
          true,
        );
    });
    try {
      if (mode === "engineering") {
        await setPage(p, url, "zh-Hant", "engineering");
        await at(".ee-grid[data-ready=true]").waitFor();
        await wait(430);
        const divider = ".ee-grip[aria-orientation=horizontal]";
        const isVisible = await at(divider).isVisible();
        const split = isVisible ? divider : ".ee-grip[aria-orientation=vertical]";
        const a = await box(split),
          [x, y] = center(a);
        const value = async () => Number(await attr(split, "aria-valuenow"));
        const small = Number(await attr(split, "aria-valuemin")),
          large = Number(await attr(split, "aria-valuemax"));
        const k = await attr(split, "data-split");
        const dir = k === "controls" ? 1 : -1;
        const delta = (await value()) + 28 < large ? 27 : -27;
        const d = isVisible ? delta : dir * delta;
        await probe(
          "split",
          x,
          y,
          isVisible ? 0 : d,
          isVisible ? -delta : 0,
          value,
          (v) => v + delta,
          (to, t, from) => Math.abs(Math.abs(to - from) - 27) <= 1,
        );
        const bar = await box(split);
        await p.mouse.move(...center(bar));
        await p.mouse.down();
        await p.mouse.move(bar.x + bar.width * 0.5 + 24, bar.y + bar.height * 0.5 - 3);
        await wait(84);
        const busy = () => attr(".ee-engine", "data-sizing");
        const held = await busy();
        await p.setViewportSize({ width: 844, height: 390 });
        await wait(520);
        await p.mouse.up();
        await wait(150);
        const released = await busy();
        const clicks = await at(".ee-stage").evaluate((el) => getComputedStyle(el).pointerEvents);
        seen(
          "rotate",
          held,
          "false",
          released,
          held === "true" && released === "false" && clicks !== "none",
        );
        if (screenshots) await snap(p, "release-rotate");
        await p.setViewportSize({ width: screen[0], height: screen[1] });
        await wait(350);
        if (released === "true") {
          await p.reload();
          await at(".ee-grid[data-ready=true]").waitFor();
          await wait(1100);
        }
        await hit('[data-page="launch"]');
        const map = ".ee-flight-map>svg";
        const mapBox = await box(map);
        const reach = Math.min(mapBox.width, mapBox.height);
        await probe(
          "throw-target",
          ...center(mapBox),
          -reach * 0.16,
          0,
          async () => Number(await attr(map + ' circle[r="6"][fill="#ff9058"]', "cx")),
          -242 * 0.16,
          (to, t) => Math.abs(to - t) < 2.4,
        );
        await hit('[data-page="pose"]');
        await hit(".bench-aux");
        await hit("[data-window-link=geometry]", 260);
        await at(".geo-table").waitFor();
        const [gx, gy, sx, sy] = await at(".geo-board").evaluate((el) => {
          const m = el.getScreenCTM(),
            q = (12 * Math.PI) / 180;
          const pt = new DOMPoint(176.4 * Math.cos(q), -176.4 * Math.sin(q)).matrixTransform(m);
          return [pt.x, pt.y, 25.2 * Math.cos(q) * m.a, -25.2 * Math.sin(q) * m.d];
        });
        await probe(
          "base-radius",
          gx,
          gy,
          sx,
          sy,
          async () => +(await at('[data-param="baseRadius"] input[type=number]').inputValue()),
          480,
          (to, t) => Math.abs(to - t) < 5,
        );
      }
      if (mode === "manual") {
        await setPage(p, url, "zh-Hant", "manual");
        await wait(1760);
        const meter = ".axis-digits";
        const v = async () => Number(await attr(meter, "aria-valuenow"));
        const max = Number(await attr(meter, "aria-valuemax"));
        const pad = await box(".gesture-disc");
        await probe(
          "wheel",
          ...center(pad),
          pad.width * 0.18,
          0,
          v,
          max * 0.5,
          (to, t) => Math.abs(to - t) < 0.02 * max,
        );
        const m = await box(meter);
        await probe(
          "digits",
          ...center(m),
          0,
          38,
          v,
          (from) => from - 0.2 * max,
          (to, t) => Math.abs(to - t) < 0.02 * max,
        );
        await hit('.feed-selector button[aria-label="直接拖動台面"]');
        const r = await box(".direct-pad");
        const span = Math.min(248, Math.max(78, Math.min(r.width, r.height) * 0.405));
        await probe(
          "surface",
          ...center(r),
          span * 0.34,
          4,
          v,
          (from) => from + 0.34 * max,
          (to, t) => Math.abs(to - t) < 0.02 * max,
        );
      }
      if (mode === "marine") {
        await p.goto(url + "?scene=marine&lang=zh-Hant", { timeout: 60000 });
        await live(p);
        if (await at(".mast-right .engine-status").isVisible())
          await hit(".mast-right .engine-status");
        else {
          await hit(".mast-nav button:nth-child(2)");
          await hit("[data-machine=telemetry]");
        }
        const scope = ".cs-telemetry .scope",
          canvas = scope + " canvas";
        await at(canvas).waitFor();
        await hit(".scope-size", 320);
        await p.waitForFunction(
          (s) => Number(document.querySelector(s)?.dataset.samples) > 133,
          scope,
          { timeout: 13000 },
        );
        await hit(".scope-freeze", 210);
        const r = await box(canvas),
          x = r.x + r.width * 0.25,
          y = r.y + r.height * 0.53;
        const marker = () => at(scope + " [data-mark][aria-pressed=true] span").textContent();
        // Two taps establish the exact expected reading for this frozen signal.
        await p.mouse.click(x + r.width * 0.125, y);
        await wait(120);
        const expect = await marker();
        await p.mouse.click(x, y);
        await wait(228);
        await probe(
          "scope",
          x,
          y,
          r.width * 0.125,
          0,
          marker,
          expect,
          (to, t, from) => to === t && from !== to,
        );
      }
      if (mode === "film") {
        await setPage(p, url, "zh-Hant", "film");
        await at("dialog[open] .film-aperture canvas").waitFor({ timeout: 30000 });
        await hit("[data-film-tab=motion]");
        await hit("[data-move=bearing]");
        const yaw = async () => Number(await at("[data-film-slider=yaw]").inputValue());
        const aim = await box(".film-aim");
        const distance = (u, v) => Math.abs(((u - v + 540) % 360) - 180);
        const current = await yaw();
        const direction = current > 0 ? 1 : -1;
        await probe(
          "camera",
          ...center(aim),
          direction * aim.width * 0.1,
          0,
          yaw,
          (n) => n - direction * 15.4,
          (to, t) => distance(t, to) < 1.5,
        );
        let count = await p.locator(".film-ruler [data-node]").count();
        if (count < 3) {
          await hit(".film-cut-row [aria-label=在時間軸加入鏡位]");
          count++;
        }
        const ruler = await box(".film-ruler");
        const n = ".film-ruler [data-node='1']";
        const node = await box(n);
        const time = () => at(n).evaluate((el) => parseFloat(el.style.left));
        const towards = (await time()) > 0.58 * 100 ? -6 : 6;
        await probe(
          "key",
          ...center(node),
          ruler.width * towards * 0.01,
          0,
          time,
          (v) => v + towards,
          (to, t) => Math.abs(to - t) < 0.6,
        );
      }
      if (mode === "guide") {
        await openDocument(p, url, "zh-Hant");
        await hit("[data-ref-image]", 320);
        const dark = ".ref-darkroom";
        await at(dark).waitFor();
        const r = await box(dark);
        await probe(
          "slide",
          ...center(r),
          -Math.min(162, r.width * 0.35),
          1,
          async () => Number(await attr(dark, "data-photo-index")),
          (from) => from + 1,
          (to, t) => to === t,
        );
      }
    } catch (e) {
      errors.push([mode, e.message.slice(0, 320)]);
      console.log(mode, "error", e.message.slice(0, 230));
      if (screenshots) await snap(p, "error-" + mode).catch(() => {});
    } finally {
      await p.close();
      emit();
    }
  }
  assert(
    rows.length ===
      wanted.reduce(
        (n, id) => n + { engineering: 4, manual: 3, marine: 1, film: 2, guide: 1 }[id],
        0,
      ) &&
      !issues.length &&
      !errors.length,
  );
}).catch((e) => {
  console.error(e.message.slice(0, 210));
  process.exitCode = 1;
});
