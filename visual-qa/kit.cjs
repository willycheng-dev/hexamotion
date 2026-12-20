const { chromium, base, serveDist } = require("./server.cjs"),
  fs = require("node:fs"),
  path = require("node:path");
const out = path.resolve(process.env.QA_OUT || path.join(__dirname, "results"));
fs.mkdirSync(out, { recursive: true });
async function run(fn) {
  const [server, origin] = await serveDist();
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.HEXAMOTION_CHROMIUM || undefined,
      args: process.env.QA_NATIVE
        ? []
        : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    });
    console.log(browser.version());
    await fn(browser, origin + base);
  } finally {
    await browser?.close();
    server.close();
  }
}
async function live(p, id = "marine") {
  await p.waitForFunction(
    (id) =>
      document.querySelector('[data-world="' + id + '"] .world-broadcast')?.textContent.trim() ===
      "LIVE",
    id,
    { timeout: 60000 },
  );
  await p.locator("#launch-preview").waitFor({ state: "hidden" });
  await p.locator(".world-loading").waitFor({ state: "hidden" });
  await p.locator(".world-webgl canvas").waitFor();
}
const { createHash } = require("node:crypto");
const group = (process.env.QA_CASE_ID || path.parse(process.argv[1] || "interactive").name).replace(
  /[^\w-]/g,
  "_",
);
const sampled = process.env.QA_PHOTOS === "sample";
const fullPhotoGroups = new Set((process.env.QA_KEEP_PHOTOS || "").split(","));
let shot = 0;
async function snap(p, name) {
  const file = name + ".jpg";
  const bytes = await p.screenshot({ type: "jpeg", quality: 91, timeout: 30000 });
  // Sample only output storage. Capture, timing and assertion code are identical.
  const stored =
    !sampled ||
    shot === 0 ||
    fullPhotoGroups.has(group) ||
    /fail|error|missing|broken|problem|inspect-4|issue/i.test(name);
  if (stored) fs.writeFileSync(path.join(out, file), bytes);
  if (sampled) {
    const receipt = {
      file,
      stored,
      bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    };
    fs.appendFileSync(path.join(out, "shots-" + group + ".jsonl"), JSON.stringify(receipt) + "\n");
  }
  shot++;
  console.log(name);
}
async function state(p) {
  return await p.evaluate(() => {
    let r = {
      scroll: [scrollX, scrollY, document.documentElement.scrollWidth],
      lang: document.documentElement.lang,
      cmd: [...document.querySelectorAll(".command-reading")].map((x) => Number(x.dataset.value)),
    };
    for (let sel of [
      ".world-window",
      ".world-view",
      ".viewer",
      ".world-data",
      ".scene-feedback",
      ".mobile-dock",
      ".station-tabs",
      ".station-language",
      ".world-cue",
      ".precision-toggle",
      ".feedback-reset",
      ".instrument-zone",
      ".mobile-head",
      ".studio-dialog",
      ".scene-card",
      ".station-doc",
      ".station-tabs a:nth-child(3)",
      ".world-broadcast",
      ".world-metric",
      ".sheet-heading",
      ".world-guidance",
      ".workspace",
      ".world-window canvas",
    ]) {
      let e = document.querySelector(sel);
      if (!e || !e.offsetWidth) continue;
      let { x, y, width: w, height: h } = e.getBoundingClientRect();
      r[sel] = [x, y, w, h, e.scrollWidth, e.scrollHeight].map(Math.round);
    }
    return r;
  });
}
function save(name, data) {
  fs.writeFileSync(path.join(out, name + ".json"), JSON.stringify(data, null, 2));
}
module.exports = { run, live, snap, state, save, out };
