// Studio checks that supplement the historical audit without replacing its baseline.
const { run, live, save, snap } = require("./kit.cjs");
run(async (browser, url) => {
  const report = { views: [], states: {}, errors: [] };
  const check = (ok, key) => {
    if (!ok) report.errors.push(key);
  };
  const open = async (width, height, touch) => {
    const p = await browser.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
    });
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => report.errors.push(e.message));
    return p;
  };
  const d = await open(1920, 1080, false);
  await d.goto(url + "?lang=zh-Hant", { timeout: 60000 });
  await d.locator("#launch-preview").waitFor({ state: "hidden", timeout: 60000 });
  const canvas = d.locator(".viewer canvas").first();
  const camera = d.locator(".select-cam");
  const choose = async (key) => {
    await camera.click();
    await d.locator('.rig-gallery [data-angle="' + key + '"]').click();
  };
  await canvas.waitFor();
  const element = await canvas.elementHandle();
  for (const view of ["orbit", "actuator", "inspection", "front", "side", "top", "custom"]) {
    if (view === "inspection") {
      await d.locator(".station-light").click();
      check(
        (await d.locator(".station-app").getAttribute("data-inspection")) === "true",
        "inspection",
      );
      check(
        (await camera.locator("span").getAttribute("data-angle-current")) === "actuator",
        "camera preserved",
      );
    } else if (view === "custom") {
      await choose("orbit");
      const { x, y, width, height } = await canvas.boundingBox();
      await d.mouse.move(x + width * 0.42, y + height * 0.5);
      await d.mouse.down();
      await d.mouse.move(x + width * 0.62, y + height * 0.41, { steps: 20 });
      await d.mouse.up();
    } else {
      if (view === "front") await d.locator(".station-light").click();
      await choose(view);
    }
    await d.waitForTimeout(840);
    await snap(d, "view-" + view);
    check(await element.evaluate((el) => el.isConnected), "no renderer remount: " + view);
    report.views.push(view);
  }
  await d.close();
  const p = await open(390, 844, true);
  await p.goto(url + "?scene=marine&intro=en&lang=en", { timeout: 60000 });
  await live(p);
  await p.waitForFunction(
    () => document.querySelector(".world-data .reduction b")?.textContent.includes("%"),
    null,
    { timeout: 30000 },
  );
  report.reduction = await p.locator(".reduction b").innerText();
  const precision = p.locator(".precision-toggle");
  for (const [width, height] of [
    [320, 568],
    [360, 740],
    [375, 667],
    [390, 844],
    [412, 915],
    [510, 375],
    [511, 375],
    [512, 375],
    [568, 320],
    [600, 360],
    [667, 375],
    [711, 375],
    [740, 360],
    [844, 390],
    [914, 412],
    [699, 990],
    [700, 990],
    [768, 1024],
    [820, 1180],
    [1024, 1366],
    [1024, 650],
    [1024, 651],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(350);
    const name = "rotate-" + width + "x" + height;
    if (!(await precision.isVisible())) {
      report.errors.push(name + " missing toggle");
      continue;
    }
    await precision.tap();
    check((await precision.getAttribute("aria-expanded")) === "true", name + " expand");
    await p.waitForTimeout(280);
    const r = await p.evaluate(() => {
      const rect = (s) => {
        const e = document.querySelector(s);
        if (!e) return null;
        const { x, y, width: w, height: h } = e.getBoundingClientRect();
        const hit = e.contains(document.elementFromPoint(x + w / 2, y + h / 2));
        return { x, y, w, h, hit };
      };
      const clipped = [];
      for (const el of document.querySelectorAll(
        ".station-topbar :is(a,button),.measure>span,.measure>b,.feedback-head button,.mobile-dock button,.world-cue,.instrument-face",
      )) {
        if (!el.clientWidth) continue;
        const b = el.getBoundingClientRect();
        if (
          b.x < -0.6 ||
          b.right > innerWidth + 0.6 ||
          el.scrollWidth > el.clientWidth + 2 ||
          el.scrollHeight > el.clientHeight + 2
        )
          clipped.push([
            el.className,
            el.innerText.slice(0, 30),
            el.clientWidth,
            el.scrollWidth,
            el.clientHeight,
            el.scrollHeight,
          ]);
      }
      return {
        viewport: [innerWidth, innerHeight],
        overflow: document.documentElement.scrollWidth - innerWidth,
        viewer: rect(".viewer"),
        world: rect(".world-window"),
        toggle: rect(".precision-toggle"),
        lang: rect(".station-language"),
        light: rect(".station-light"),
        preferences: rect(".station-preferences"),
        clipped,
      };
    });
    report.states[name] = r;
    check(
      !r.overflow &&
        r.viewer.h >= 80 &&
        r.world.h >= 80 &&
        r.toggle.hit &&
        r.lang.hit &&
        (r.light.w ? r.light.hit : width <= 336 && r.preferences.hit) &&
        r.preferences.hit &&
        !r.clipped.length,
      name + " geometry",
    );
    await snap(p, name);
    if (!r.light.w) {
      // All three studio lights remain reachable on the narrow navigation bar.
      await p.locator(".station-preferences").tap();
      const look = p.locator(".looks button[data-look=inspection]");
      await look.tap();
      check((await look.getAttribute("aria-pressed")) === "true", name + " inspection");
      await p.locator(".looks button[data-look=midnight]").tap();
      await p.keyboard.press("Escape");
    }
    await precision.tap({ timeout: 3500 }).catch(() => {
      report.errors.push(name + " tap");
      return precision.press("Enter");
    });
    check((await precision.getAttribute("aria-expanded")) === "false", name + " collapse");
    save("studio", report);
  }
  await p.close();
  console.log(report.errors);
  if (report.errors.length) process.exitCode = 1;
});
