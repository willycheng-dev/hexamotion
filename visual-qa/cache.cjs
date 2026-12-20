// Launch the same server as the offline Windows edition. Count actual requests
// (including worker imports) instead of inferring cache hits from elapsed time.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { once } = require("node:events");
const { chromium } = require("./server.cjs");
const { save, snap } = require("./kit.cjs");

const result = { requests: [], checks: [], errors: [] };
const labels = ["en", "zh-Hant", "en"];
const source = process.env.HEX_DIST || path.join(__dirname, "../dist");

async function measure() {
  const { createPreviewServer } = await import("../scripts/serve-local.mjs");
  const { server, base } = createPreviewServer(source);
  const { requests, checks, errors } = result;
  let last = "start";
  server.on("request", (req, res) => {
    const label = last;
    res.once("finish", () => {
      if (!req.url.endsWith(".js") && !req.url.endsWith(".css")) return;
      requests.push({
        label,
        url: req.url,
        status: res.statusCode,
        bytes: Number(res.getHeader("Content-Length")) || 0,
      });
    });
  });
  let browser;
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const prefix = "http://127.0.0.1:" + server.address().port + base;
    browser = await chromium.launch({
      executablePath: process.env.HEXAMOTION_CHROMIUM || undefined,
      args: process.env.QA_NATIVE
        ? []
        : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    page.on("pageerror", (e) => errors.push([last, e.message]));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push([last, r.url(), r.status()]);
    });
    page.setDefaultTimeout(25000);
    const first = (q) => page.locator(q).first();
    let tones;
    for (const [i, lang] of labels.entries()) {
      const visit = (last = lang + "-" + i);
      const before = requests.length;
      const started = performance.now();
      if (i === 0)
        await page.goto(prefix + "?lang=" + lang + "&panel=engineering", { timeout: 60000 });
      else
        await Promise.all([
          page.waitForURL((url) => url.searchParams.get("lang") === lang),
          first("[data-language-switch]").click(),
        ]);
      await first('html[lang="' + lang + '"] .ee-grid[data-ready=true] .hx-holder canvas').waitFor({
        timeout: 60000,
      });
      await first("#launch-preview").waitFor({ state: "hidden" });
      assert.equal(new URL(page.url()).searchParams.get("panel"), "engineering");
      const readyMs = Math.round(performance.now() - started);
      const entries = await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .filter((e) => /\.js$|\.css$/.test(e.name))
          .map((e) => ({
            path: new URL(e.name).pathname,
            transferred: e.transferSize,
            decoded: e.decodedBodySize,
            initiator: e.initiatorType,
          })),
      );
      const engine = entries.filter((e) => e.path.includes("/shared/rapier-"));
      assert.equal(engine.length, 1, "main page should request Rapier once");
      assert.ok(engine[0].decoded > 2_000_000);
      assert.equal(
        engine[0].transferred === 0,
        i > 0,
        "The language switch must reuse cached Rapier",
      );
      const loaded = requests.slice(before).map((r) => r.url);
      if (i === 1)
        assert.equal(loaded.filter((x) => /\.css$/.test(x)).length, 0, "CSS transferred twice");
      if (i === 2) assert.equal(loaded.length, 0, "Previously visited language transferred twice");

      last = visit + "-sweep";
      const button = first('.ee-nav [data-dialog="experiments"]');
      if (await button.isVisible()) await button.click();
      else {
        await first(".ee-switcher").click();
        await first('.ee-layout-settings [data-dialog="experiments"]').click();
      }
      await first('.ee-dialog [data-tab="frequency"]').click();
      const job = performance.now();
      await first(".lab-sweep [data-study=start]").click();
      await first(".lab-sweep[data-job=ready]").waitFor({ timeout: 120000 });
      assert.equal(await first(".lab-sweep").getAttribute("data-via"), "worker");
      const jobMs = Math.round(performance.now() - job);
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        first("[data-dump=study]").click(),
      ]);
      const data = JSON.parse(await fs.readFile(await file.path(), "utf8"));
      assert.equal(data.tones?.length, 7);
      assert.ok(
        data.tones.every((t) => t.valid && Number.isFinite(t.gain) && Number.isFinite(t.phase)),
      );
      if (tones) assert.deepEqual(data.tones, tones, "Locale changed numeric frequency response");
      tones = data.tones;
      const batch = requests.slice(before);
      const check = {
        visit,
        readyMs,
        jobMs,
        tones: tones.length,
        entries,
        files: batch.length,
        bodyBytes: batch.reduce((n, r) => n + r.bytes, 0),
      };
      checks.push(check);
      console.log(visit, readyMs, jobMs, check.bodyBytes, check.files, tones.length);
      if (!process.env.DRY) await snap(page, visit);
      await page.keyboard.press("Escape");
      await first(".ee-dialog").waitFor({ state: "detached" });
    }
    for (const part of ["/shared/rapier-", "/study-worker-"]) {
      const loaded = requests.filter((e) => e.url.includes(part));
      assert.equal(loaded.length, 1, part + " traffic was not coalesced " + JSON.stringify(loaded));
      assert.equal(loaded[0].status, 200);
    }
    assert.equal(checks.length, 3);
    assert.deepEqual(errors, []);
  } catch (err) {
    errors.push([last, String(err.stack || err).slice(0, 1600)]);
    throw err;
  } finally {
    save("cache", result);
    await browser?.close();
    server.close();
  }
}
measure().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
