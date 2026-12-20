// Real Director exports via a clean Playwright context. Draw and record through
// the application's normal browser API only. No render frames are supplied.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { run, live, save, snap, out } = require("./kit.cjs");
const crypto = require("node:crypto");
const movies = {
  ocean: {
    id: "marine",
    seconds: 10,
    ratio: "wide",
    px: [1920, 1080],
    layout: "pair",
    cam: "crane",
    variant: "0",
    view: "0",
    overlay: "instrument",
    gesture: true,
  },
  wings: {
    id: "flight",
    seconds: 10,
    ratio: "square",
    px: [1440, 1440],
    layout: "pair",
    cam: "orbit",
    variant: "1",
    view: "0",
    overlay: "signature",
    gesture: true,
  },
  climb: {
    id: "flight",
    seconds: 10,
    ratio: "square",
    px: [1440, 1440],
    layout: "pair",
    cam: "orbit",
    variant: "0",
    view: "0",
    overlay: "instrument",
    gesture: true,
  },
  machine: {
    id: "manual",
    seconds: 10,
    ratio: "wide",
    px: [1920, 1080],
    layout: "rig",
    cam: "bearing",
    overlay: "signature",
  },
  garage: {
    id: "driving",
    seconds: 10,
    ratio: "wide",
    px: [1920, 1080],
    layout: "rig",
    cam: "reveal",
    overlay: "signature",
  },
  gt: {
    id: "driving",
    seconds: 15,
    ratio: "tall",
    px: [1080, 1920],
    layout: "pair",
    cam: "orbit",
    variant: "1",
    view: "0",
    overlay: "instrument",
    gesture: true,
  },
};
const requested = (process.env.START || "ocean,wings").split(",");
const record = { files: [], problems: [] };
run(async (browser, base) => {
  const results = [];
  for (const key of requested) {
    let f = movies[key];
    assert(f);
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
      acceptDownloads: true,
    });
    const tap = (s) => page.locator(s).first().click({ timeout: 5300 });
    const wait = (t) => page.waitForTimeout(t);
    const tab = (s) => tap('[data-film-tab="' + s + '"]');
    const choice = (s) => tap('[data-option="' + s + '"]');
    page.on("pageerror", (e) => record.problems.push([key, e.message]));
    const filepath = path.join(out, key + ".mp4");
    assert(!fs.existsSync(filepath));
    try {
      await page.addInitScript(() =>
        localStorage.setItem(
          "hexamotion.display.v1",
          JSON.stringify({ quality: "high", stage: "midnight" }),
        ),
      );
      await page.goto(base + "?lang=zh-Hant&scene=" + f.id, { waitUntil: "domcontentloaded" });
      if (f.id === "manual") {
        await page.locator("#launch-preview").waitFor({ state: "hidden", timeout: 60000 });
        await wait(2850);
      } else await live(page, f.id);
      await tap(".station-film");
      const room = page.locator(".director-portal");
      await room.locator("canvas").first().waitFor({ timeout: 24000 });
      await wait(540);
      await tab("frame");
      await choice(f.ratio);
      await choice("full");
      if (f.id !== "manual") await choice(f.layout);
      await choice(f.overlay);
      if (f.gesture) {
        await tap('[data-eye="' + f.view + '"]');
        await choice(f.variant);
      }
      await tab("motion");
      await tap('[data-move="' + f.cam + '"]');
      await tab("source");
      await choice(String(f.seconds));
      const mic = page.locator('[data-shutter="audio"]');
      if ((await mic.getAttribute("aria-pressed")) !== "true") await mic.click();
      await wait(1300);
      await snap(page, key + "-prepare");
      await tap('[data-shutter="record"]');
      await page.locator(".director-portal[data-writing=true]").waitFor({ timeout: 30000 });
      const start = Date.now();
      const frame = page.locator(".film-world");
      if (f.gesture) {
        const r = await frame.boundingBox();
        assert(r);
        const ox = r.x + r.width * 0.48,
          oy = r.y + r.height * 0.52;
        await page.mouse.move(ox, oy);
        await page.mouse.down();
        let progress = 0,
          points = 0;
        while (progress < 0.905) {
          const t = progress * Math.PI * 2;
          let dx, dy;
          if (f.id === "marine") {
            dx = 56 * Math.sin(t * 1.28);
            dy = -49 + 18 * Math.cos(t * 1.15) + 31 * Math.exp(-progress * 30);
          } else if (f.id === "flight") {
            dx = 191 * Math.sin(t * 1.06);
            dy = 51 * Math.sin(t * 1.84);
          } else {
            dx = 145 * Math.sin(t * 2.14);
            dy = -90 * Math.sin(t * 0.6) - 42 * Math.sin(t * 1.8);
          }
          await page.mouse.move(ox + dx, oy + dy);
          points++;
          await wait(24);
          progress = (Date.now() - start) / 1000 / f.seconds;
        }
        await page.mouse.up();
        assert(points > 55);
        f.moves = points;
      }
      const media = page.locator(".film-aperture video");
      await media.waitFor({ timeout: f.seconds * 1000 + 20000 });
      await page.waitForFunction(
        () => document.querySelector(".film-aperture video").readyState >= 2,
      );
      const details = await media.evaluate((v) => ({
        duration: v.duration,
        width: v.videoWidth,
        height: v.videoHeight,
      }));
      assert.deepEqual([details.width, details.height], f.px);
      assert(Math.abs(details.duration - f.seconds) < 0.2);
      const waitFor = page.waitForEvent("download", { timeout: 16000 });
      await tap('[data-save="latest"]');
      const download = await waitFor;
      assert(download.suggestedFilename().endsWith(".mp4"));
      await download.saveAs(filepath);
      const source = fs.readFileSync(filepath);
      assert.equal(source.toString("ascii", 4, 8), "ftyp");
      const proof = {
        key,
        config: f,
        bytes: source.length,
        sha256: crypto.createHash("sha256").update(source).digest("hex"),
        ...details,
      };
      record.files.push(proof);
      console.log(JSON.stringify(proof));
      await tap('[data-player="play"]');
      await wait(650);
      assert(await media.evaluate((v) => v.currentTime > 0.12));
      await tap('[data-player="play"]');
      await page.locator('[data-player="seek"]').fill("0.58");
      await wait(320);
      await snap(page, key + "-playback");
    } catch (e) {
      record.problems.push([key, e.message.slice(0, 410)]);
      await snap(page, key + "-error").catch(() => {});
      console.error(key, e.message.slice(0, 425));
    } finally {
      await page.close();
      save("releases", record);
    }
  }
  assert.deepEqual(record.problems, []);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
