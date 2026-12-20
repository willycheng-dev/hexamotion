const { run, save, snap } = require("./kit.cjs");
const assert = require("node:assert/strict");
run(async (browser, url) => {
  const report = { errors: [], cases: [] },
    errors = report.errors;
  for (const locale of ["zh-Hant", "en"]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      isMobile: true,
      hasTouch: true,
    });
    page.setDefaultTimeout(14000);
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 180));
    });
    const wait = (t) => page.waitForTimeout(t);
    await page.goto(url + "?lang=" + locale, { timeout: 60000 });
    await page.locator("#launch-preview").waitFor({ state: "hidden", timeout: 60000 });
    await page.locator(".viewer canvas").first().waitFor();
    const click = (s) => page.locator(s).first().tap();
    const canvas = await page.locator(".viewer canvas").first().elementHandle();
    const btn = ".station-preferences";
    await click(btn);
    for (const look of ["inspection", "hangar", "midnight"]) {
      await click("[data-look=" + look + "]");
      await wait(look === "hangar" ? 1350 : 350);
      assert.equal(await page.locator(".station-app").getAttribute("data-stage"), look);
      await snap(page, "stage-" + locale + "-" + look);
      assert(await canvas.evaluate((el) => el.isConnected));
    }
    for (const q of ["economy", "high", "standard", "auto"]) {
      await click("[data-quality=" + q + "]");
      await wait(240);
      assert.equal(
        await page.locator("[data-quality=" + q + "]").getAttribute("aria-pressed"),
        "true",
      );
    }
    for (const [width, height] of [
      [280, 590],
      [310, 620],
      [320, 480],
      [280, 420],
      [325, 465],
      [327, 464],
      [375, 445],
      [390, 446],
      [391, 447],
      [457, 458],
      [459, 461],
      [464, 465],
      [465, 428],
      [465, 470],
      [466, 470],
      [467, 471],
      [466, 280],
      [474, 317],
      [480, 320],
      [488, 358],
      [519, 462],
      [520, 382],
      [521, 384],
      [520, 471],
      [521, 479],
      [519, 518],
      [520, 519],
      [521, 520],
      [641, 479],
      [653, 280],
      [844, 295],
      [843, 296],
      [842, 294],
      [356, 588],
      [357, 588],
      [360, 780],
      [390, 844],
      [412, 915],
      [442, 845],
      [443, 845],
      [481, 810],
      [487, 820],
      [568, 320],
      [640, 355],
      [644, 365],
      [667, 375],
      [740, 420],
      [756, 430],
      [760, 600],
      [761, 601],
      [768, 1024],
      [820, 1180],
      [844, 390],
      [984, 601],
      [994, 612],
      [1048, 769],
      [1068, 760],
      [1160, 770],
      [1280, 760],
      [1440, 900],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      await wait(178);
      const issues = await page.evaluate(() => {
        const fail = [];
        if (document.documentElement.scrollWidth > innerWidth) fail.push("scrollWidth");
        const panel = document.querySelector(".lookbook");
        if (!panel) fail.push("no display panel");
        else if (
          panel.scrollHeight > panel.clientHeight + 2 ||
          panel.scrollWidth > panel.clientWidth + 1
        )
          fail.push([
            "panel",
            panel.clientHeight,
            panel.scrollHeight,
            panel.scrollWidth,
            panel.clientWidth,
          ]);
        if (panel) {
          const b = [
            ...document.querySelectorAll(".station-workspace:not([hidden]) :is(.m-stop,.estop)"),
          ].find((e) => e.offsetWidth);
          if (!b) fail.push("missing brake");
          else {
            const rect = b.getBoundingClientRect(),
              x = panel.offsetLeft,
              y = panel.offsetTop;
            const right = x + panel.offsetWidth,
              bottom = y + panel.offsetHeight;
            const mirror = panel.querySelector(".fly-stop");
            const overlaps =
              right > rect.left && x < rect.right && y < rect.bottom && bottom > rect.top;
            if (overlaps !== !!mirror) fail.push(["brake mirror", overlaps, !!mirror]);
            if (
              overlaps &&
              (rect.left < x - 1 ||
                rect.top < y - 1 ||
                rect.right > right + 1 ||
                rect.bottom > bottom + 1)
            )
              fail.push([
                "split brake",
                rect.left,
                rect.top,
                rect.right,
                rect.bottom,
                x,
                y,
                right,
                bottom,
              ]);
            if (mirror) {
              const r = mirror.getBoundingClientRect();
              if (
                !mirror.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
              )
                fail.push("brake unreachable");
            }
          }
        }
        const main = document.querySelector(".station-preferences");
        if (getComputedStyle(main).webkitTapHighlightColor !== "rgba(0, 0, 0, 0)")
          fail.push("tap highlight");
        for (const el of document.querySelectorAll(
          ".station-topbar :is(a,button),.console-fly :is(button,header)",
        )) {
          if (!el.clientWidth) continue;
          const b = el.getBoundingClientRect();
          if (
            b.left < -0.5 ||
            b.right > innerWidth + 0.5 ||
            el.scrollWidth > el.clientWidth + 2 ||
            el.scrollHeight > el.clientHeight + 2
          )
            fail.push([
              el.className || el.innerText,
              b.left,
              b.right,
              el.scrollWidth,
              el.clientWidth,
            ]);
        }
        return fail;
      });
      const id = locale + "-" + width + "x" + height;
      if (issues.length) errors.push([id, issues]);
      report.cases.push([id, issues.length]);
      if (width === 320) {
        const stop = page.locator(".m-stop:visible");
        assert(await page.locator(".fly-stop").isVisible(), "Overlaid stop unavailable");
        await click(".fly-stop");
        await page.locator(".m-stop.engaged").waitFor();
        await snap(page, "brake-" + id);
        await stop.tap();
        await page.locator(".m-stop.engaged").waitFor({ state: "detached" });
        await click(btn);
        await wait(150);
      }
      if (
        issues.length ||
        [280, 320, 390, 457, 466, 568, 653, 844, 768, 1048, 1440].includes(width)
      )
        await snap(page, "look-" + id);
    }
    await page.keyboard.press("Escape");
    await page.locator(".console-fly").waitFor({ state: "detached" });
    await click(btn);
    await click("[data-look=hangar]");
    await click("[data-quality=economy]");
    const switches = page.locator(".lookbook [role=switch]");
    const changes = await switches.count();
    assert(changes >= 1);
    for (let i = 0; i < changes; i++) await switches.nth(i).tap();
    await page.keyboard.press("Escape");
    await click(".station-light");
    await page.locator(".station-app[data-stage=inspection]").waitFor();
    await click(".station-light");
    await page.locator(".station-app[data-stage=hangar]").waitFor();
    const again = async () => {
      await page.reload({ timeout: 60000 });
      await page.locator("#launch-preview").waitFor({ state: "hidden", timeout: 60000 });
      await page.locator(".viewer canvas").first().waitFor();
      await click(btn);
    };
    await again();
    await page.locator(".station-app[data-stage=hangar]").waitFor();
    assert.equal(await page.locator("[data-quality=economy][aria-pressed=true]").count(), 1);
    assert.equal(
      await page.locator(".lookbook [role=switch][aria-checked=false]").count(),
      changes,
    );
    report.cases.push([locale + "-saved", 0]);
    await page.evaluate(() =>
      localStorage.setItem(
        "hexamotion.display.v1",
        '{"quality":"extreme","stage":"unknown","haptics":"false"}',
      ),
    );
    await again();
    await page.locator(".station-app[data-stage=midnight]").waitFor();
    assert.equal(await page.locator("[data-quality=auto][aria-pressed=true]").count(), 1);
    assert.equal(await page.locator(".lookbook [role=switch][aria-checked=true]").count(), changes);
    report.cases.push([locale + "-invalid", 0]);
    await page.addInitScript(() =>
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("No storage", "SecurityError");
        },
      }),
    );
    await again();
    await click("[data-look=inspection]");
    await page.locator(".station-app[data-stage=inspection]").waitFor();
    await click("[data-quality=standard]");
    assert.equal(await page.locator("[data-quality=standard][aria-pressed=true]").count(), 1);
    report.cases.push([locale + "-temporary", 0]);
    await page.close();
    save("settings", report);
  }
  console.log(JSON.stringify(errors).slice(0, 650));
  assert.deepEqual(errors, []);
});
