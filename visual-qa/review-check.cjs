// Check the static evidence viewer using file: URLs, including offline navigation.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { pathToFileURL, fileURLToPath } = require("node:url");
const { chromium } = require("./server.cjs");
const dir = path.resolve(process.argv[2] || process.env.QA_OUT || "visual-qa/results");
const pageUrl = pathToFileURL(path.join(dir, "index.html")).href;
const results = JSON.parse(fs.readFileSync(path.join(dir, "run.json"), "utf8"));
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.HEXAMOTION_CHROMIUM || undefined,
  });
  const errors = [];
  try {
    const page = await browser.newPage({ offline: true });
    page.setDefaultTimeout(4200);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (!r.url().startsWith("file:")) errors.push(r.url());
    });
    await page.goto(pageUrl);
    const documents = await page.evaluate(() => ({
      links: Array.from(document.querySelectorAll("a[href]"), (e) => e.href),
      media: Object.values(JSON.parse(document.getElementById("media").textContent)).flat(),
      states: document.querySelectorAll(".line").length,
    }));
    assert.equal(documents.states, Object.keys(results.results).length);
    for (const href of [...documents.links, ...documents.media.map((row) => row.href)]) {
      const ref = new URL(href, pageUrl);
      assert.equal(ref.protocol, "file:");
      assert(fs.existsSync(fileURLToPath(ref)), ref.href);
    }
    const search = page.locator("input");
    const first = page.locator(".photos button").first();
    const verify = async () => {
      const item = await page.evaluate(() => {
        const dlg = document.querySelector("dialog[open]");
        const top = dlg || document.documentElement;
        const box = (x) => x.getBoundingClientRect();
        const controls = dlg
          ? dlg.querySelectorAll("button,a,img")
          : document.querySelectorAll("input,summary,details[open] button");
        const clipped = Array.from(controls).filter(
          (x) =>
            box(x).right > innerWidth + 1 ||
            box(x).left < -1 ||
            (dlg && (box(x).bottom > innerHeight + 1 || box(x).top < -1)),
        );
        return {
          clipped: clipped.slice(0, 3).map((x) => x.textContent),
          overflow: top.scrollWidth - top.clientWidth,
        };
      });
      assert.deepEqual(item.clipped, []);
      assert(item.overflow <= 1, JSON.stringify(item));
    };
    for (const [width, height] of [
      [1440, 900],
      [280, 600],
      [320, 480],
      [390, 844],
      [568, 320],
      [844, 390],
      [768, 1024],
      [649, 569],
      [650, 570],
      [651, 571],
    ]) {
      await page.setViewportSize({ width, height });
      await search.fill("!no matching files!");
      assert.equal(await first.count(), 0);
      await verify();
      if (!documents.media.length) continue;
      const name = documents.media[0].name;
      await search.fill(name);
      await first.waitFor();
      await verify();
      await search.fill("");
      await first.click();
      const img = page.locator("dialog[open] img");
      const current = async () =>
        img.evaluate(async (x) => {
          await x.decode();
          return x.alt;
        });
      assert.equal(await current(), name);
      await verify();
      await page.keyboard.press("ArrowLeft");
      assert.equal(await current(), documents.media.at(-1).name);
      await page.locator('dialog [data-go="1"]').click();
      assert.equal(await current(), name);
      await page.keyboard.press("Escape");
      await img.waitFor({ state: "hidden" });
      console.log(width + "x" + height, "OK");
    }
    assert.deepEqual(errors, []);
    console.log(
      "Evidence files",
      documents.media.length,
      "captures",
      documents.links.length,
      "links",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
