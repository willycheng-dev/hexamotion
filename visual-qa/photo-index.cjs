// Decode each shipped photo in the browser. The test runs on the packaged
// files. It catches a suspended sensor, an accidentally copied gate or a
// preview saved under the wrong extension, including re-encoded duplicates.
const { run, save, out } = require("./kit.cjs");
const path = require("node:path");
const assert = require("node:assert/strict");
const scenes =
  "flight driving marine seismic optics docking rail cinema camera balance machining vibration photonics".split(
    " ",
  );
const sheets = [];
function sheet(id, columns, items) {
  sheets.push({ id, columns, items });
}
function group(id, folder, names, width, height, ext = "webp") {
  return names.map((name) => ({ id, name, file: folder + "/" + name + "." + ext, width, height }));
}
sheet("stage", 6, [
  ...group("light", "stage", ["hero", "lab", "baylow"], 480, 312, "jpg"),
  ...group("machine", "stage", ["profile", "motion", "top", "bearing", "deck"], 1350, 1080),
  ...group("plate", "stage", ["plaque"], 640, 640),
  ...group(
    "equipment",
    "stage/cameras",
    scenes.map((s) => "payload-" + s),
    342,
    216,
  ),
  ...group(
    "rig",
    "stage/cameras",
    "orbit top front side actuator cinematic iso board ball".split(" "),
    342,
    216,
  ),
  ...group(
    "starter",
    "stage/cameras",
    "engineering free maze challenge path film".split(" "),
    583,
    369,
  ),
  ...group("camera", "stage/takes", "orbit reveal still follow crane bearing".split(" "), 340, 213),
  ...group("specimens", "stage/specimens", ["ball", "rubber", "steel", "glass", "wood"], 216, 216),
  ...group("courses", "stage/courses", ["switchback", "slalom", "islands", "tide"], 300, 300),
]);
sheet("library", 5, [
  ...group("previews", "worlds/previews", scenes, 594, 342),
  ...group(
    "posters",
    "worlds/previews",
    scenes.map((id) => id + ".poster"),
    1056,
    528,
  ),
]);
const optics = scenes.flatMap((id) => {
  const count = id === "driving" ? 4 : id === "seismic" ? 3 : 2;
  return group(
    id,
    "worlds/views",
    Array.from(
      { length: 4 * count },
      (_, i) => id + "-" + (i % 4) + (i < 4 ? "" : "-v" + Math.floor(i / 4)),
    ),
    384,
    230,
  );
});
sheet("worlds-a", 8, optics.slice(0, 56));
sheet("worlds-b", 8, optics.slice(56));

run(async (browser, base) => {
  const p = await browser.newPage({ viewport: { width: 1360, height: 940 } });
  const report = { checks: [], issues: [], errors: [] };
  p.on("response", (r) => {
    if (r.status() >= 400) report.errors.push([r.status(), r.url()]);
  });
  p.on("pageerror", (e) => report.errors.push(String(e)));
  try {
    // Only the contact-sheet shell is supplied here. All images are real
    // same-origin GET requests below the configured Pages prefix.
    await p.route(base + "photo-sheet.html", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>*{box-sizing:border-box}body{display:grid;gap:4px;margin:8px;background:#0a1016;color:#d3e4ef;font:12px/1.8 system-ui,sans-serif}figure{margin:0;min-width:0;background:#111e27}img{display:block;width:100%;height:122px;object-fit:contain;background:#070b0f}figcaption{padding-left:6px}</style><body></body>',
      }),
    );
    await p.goto(base + "photo-sheet.html");
    for (const plan of sheets) {
      const rows = await p.evaluate(async ({ columns, items }) => {
        document.body.replaceChildren();
        document.body.style.gridTemplateColumns = "repeat(" + columns + ",minmax(0,1fr))";
        const c = document.createElement("canvas");
        c.width = 56;
        c.height = 40;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.imageSmoothingQuality = "high";
        const samples = (window.bits ??= new Map());
        for (const item of items) {
          const img = new Image();
          img.src = item.file;
          await img.decode();
          const tile = document.createElement("figure"),
            label = document.createElement("figcaption");
          label.textContent = item.id + " / " + item.name;
          tile.append(img, label);
          document.body.append(tile);
          item.size = [img.naturalWidth, img.naturalHeight];
          ctx.clearRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const data = ctx.getImageData(0, 0, c.width, c.height).data;
          samples.set(item.file, { group: item.id, data });
          let a = 0,
            b = 0;
          for (let i = 0; i < data.length; i += 4) {
            const y = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
            a += y;
            b += y * y;
          }
          const n = data.length / 4;
          item.sigma = Math.sqrt(Math.max(0, b / n - (a / n) ** 2));
        }
        const rows = [];
        for (const item of items) {
          const { data } = samples.get(item.file);
          let min = Infinity,
            near = null;
          for (const [file, entry] of samples) {
            if (entry.group !== item.id || file === item.file) continue;
            let sum = 0;
            for (let k = 0; k < data.length; k++)
              if (k % 4 !== 3) sum += (entry.data[k] - data[k]) ** 2;
            const diff = Math.sqrt(sum / ((3 * data.length) / 4));
            if (diff < min) {
              min = diff;
              near = file;
            }
          }
          rows.push({ ...item, nearest: near, delta: near ? min : null });
        }
        return rows;
      }, plan);
      for (const r of rows) {
        if (r.size[0] !== r.width || r.size[1] !== r.height)
          report.issues.push([r.file, "size", r.size]);
        if (r.sigma < 3) report.issues.push([r.file, "low contrast", r.sigma]);
        if (r.nearest && r.delta < 1.2)
          report.issues.push([r.file, "near duplicate", r.nearest, r.delta]);
        report.checks.push(r);
      }
      await p.screenshot({ path: path.join(out, plan.id + ".jpg"), fullPage: true, quality: 93 });
      console.log(
        plan.id,
        rows.length,
        "frames",
        Math.min(...rows.filter((r) => r.nearest).map((r) => r.delta)).toFixed(2),
        "closest pair",
      );
    }
    assert.equal(report.checks.length, 194);
    assert.deepEqual(report.issues, []);
    assert.deepEqual(report.errors, []);
  } finally {
    save("photo-index", report);
    await p.close();
  }
});
