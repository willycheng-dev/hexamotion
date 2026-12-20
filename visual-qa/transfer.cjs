// Launch each deep link with an empty browser cache. The no-store fixture
// exposes mismatched CORS modes, incorrect paths, and redundant preloads.
// Compare against the actual files requested by the save-data path rather
// than trusting a second, hand-maintained copy of the asset manifest.
const { run, live, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const ids =
  "flight,driving,marine,seismic,optics,docking,rail,cinema,camera,balance,machining,vibration,photonics";
const selection = (
  !process.env.WORLDS || process.env.WORLDS === "all" ? ids : process.env.WORLDS
).split(",");
run(async (browser, root) => {
  const rows = [],
    errors = [],
    issues = [];
  const checkpoint = () => save("transfer", { rows, errors, issues });
  for (const id of selection) {
    const row = { id };
    for (const variant of ["save", "normal"]) {
      const saveData = variant === "save";
      const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
      page.on("pageerror", (e) => errors.push([id, variant, e.message]));
      page.on("response", (r) => {
        if (r.status() >= 400) errors.push([id, variant, new URL(r.url()).pathname, r.status()]);
      });
      page.on("console", (msg) => {
        const text = msg.text();
        if (msg.type() === "error" || /preload.+not used|credentials mode.+match/i.test(text))
          errors.push([id, variant, text.slice(0, 340)]);
      });
      await page.addInitScript((saveData) => {
        if (navigator.connection)
          Object.defineProperty(navigator.connection, "saveData", { value: saveData });
        else Object.defineProperty(navigator, "connection", { value: { saveData } });
        performance.setResourceTimingBufferSize(700);
        document.addEventListener("DOMContentLoaded", () => {
          const preview = document.querySelector("#launch-preview");
          const closed = () => {
            if (preview.hidden && !window.__readyAt) window.__readyAt = performance.now();
          };
          new MutationObserver(closed).observe(preview, {
            attributes: true,
            attributeFilter: ["hidden"],
          });
          closed();
        });
      }, saveData);
      try {
        await page.goto(root + "?scene=" + id, { timeout: 60000 });
        await live(page, id);
        await page.waitForTimeout(190);
        const data = await page.evaluate(
          ({ root, id }) => {
            const path = (u) => u.replace(root, "");
            const resources = performance
              .getEntriesByType("resource")
              .filter((x) => x.name.startsWith(root));
            const preview = resources.filter(
              (x) =>
                x.startTime < window.__readyAt - 1 &&
                path(x.name).startsWith("worlds/previews/") &&
                !["/" + id + ".poster.webp", "/" + id + ".webp"].some((file) =>
                  path(x.name).endsWith(file),
                ),
            );
            const files = resources.filter((x) =>
              /^worlds\/(?!previews\/|views\/)|^stage\/(room|softboxes)-/.test(path(x.name)),
            );
            const hints = Array.from(document.querySelectorAll("link[rel=preload]"), (el) =>
              path(el.href),
            ).filter((v) => v.startsWith("worlds/"));
            return {
              ready: Math.round(window.__readyAt || 0),
              first: Math.round(
                Math.min(
                  ...files
                    .filter((x) => path(x.name).startsWith("worlds/"))
                    .map((x) => x.startTime),
                ),
              ),
              earlyReels: preview.map((x) => path(x.name)),
              hints,
              files: files.map((x) => [
                path(x.name),
                x.initiatorType,
                Math.round(x.startTime),
                x.transferSize,
              ]),
            };
          },
          { root, id },
        );
        if (!data.ready || !data.first || data.earlyReels.length)
          issues.push([id, variant, "launch order", data.ready, data.first, data.earlyReels]);
        if (saveData !== !data.hints.length)
          issues.push([id, variant, "preload hints", data.hints]);
        row[variant] = data;
      } catch (e) {
        errors.push([id, variant, e.message.slice(0, 375)]);
      } finally {
        await page.close();
      }
    }
    if (row.save && row.normal) {
      const packets = (x) =>
        x.files
          .filter((f) => f[3] > 0)
          .map((f) => f[0])
          .sort();
      const a = packets(row.save),
        b = packets(row.normal);
      const counts = (set, file) => set.filter((x) => x === file).length;
      for (const file of new Set([...a, ...b, ...row.normal.hints])) {
        if (counts(b, file) > counts(a, file) || !b.includes(file))
          issues.push([id, "transfers", file, counts(a, file), counts(b, file)]);
      }
      console.log(
        id,
        a.length,
        b.length,
        "requests. First world file at",
        row.save.first,
        row.normal.first,
        "ms",
      );
    }
    rows.push(row);
    checkpoint();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(issues, []);
});
