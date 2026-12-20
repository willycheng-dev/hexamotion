// End-user round trip for mounted close-ups. No direct renderer access.
const assert = require("node:assert/strict");
const { journey } = require("./journey.cjs");
const { live } = require("./kit.cjs");
const { inspectStudio } = require("./studio-fit.cjs");
const { inspectWindow } = require("./lab-windows.cjs");
const ids = [
  "flight",
  "driving",
  "rail",
  "cinema",
  "seismic",
  "vibration",
  "camera",
  "optics",
  "balance",
  "docking",
  "machining",
  "photonics",
  "marine",
];
const canvas = ".studio .webgl canvas";
function cameras() {
  const issues = [],
    cells = {};
  const buttons = [...document.querySelectorAll(".rig-cameras button")].filter(
    (b) => b.offsetHeight,
  );
  if (buttons.length !== 7) issues.push(["expected 7 cameras", buttons.length]);
  for (const b of buttons) {
    const r = b.getBoundingClientRect(),
      s = b.querySelector("span");
    const i = b.querySelector("img"),
      name = b.dataset.angle;
    const d = [r.x, r.y, r.width, r.height, i.clientWidth, i.clientHeight].map(Math.round);
    cells[name] = d;
    if (!i.naturalWidth || !i.src.endsWith(".webp")) issues.push(["missing picture", name, i.src]);
    if (
      !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) ||
      r.right > innerWidth + 1 ||
      r.left < -1 ||
      r.top < -0.1 ||
      r.bottom > innerHeight + 1
    )
      issues.push(["off-screen", name, d]);
    if (
      s.scrollWidth > s.clientWidth + 2 ||
      s.scrollHeight > s.clientHeight + 2 ||
      b.scrollWidth > b.clientWidth + 2 ||
      b.scrollHeight > b.clientHeight + 2
    )
      issues.push(["truncation", name, d]);
    if (r.width < 34 || r.height < 31 || i.clientHeight < 8) issues.push(["target", name, d]);
  }
  return { issues, cells };
}
journey(
  "payload-flow",
  async ({ p, log, id, w, loc, tap, wait, xy, down, up, drag, visible, capture }, lang) => {
    await live(p, "marine");
    const full = process.env.EVERY && w === 1440;
    const compact = (await loc(".studio").getAttribute("data-compact")) === "true";
    const tools = () =>
      tap(
        compact ? ".studio>.mobile-dock button:nth-child(4)" : ".mast-nav button:nth-child(2)",
        305,
      );
    const current = (key) =>
      loc('[data-angle-current="' + key + '"]').waitFor({ state: "attached" });
    const shot = (key, sleep = 200, photo = false) =>
      capture(key, { check: inspectStudio, sleep, photo });
    const visual = (key) => capture(key, { check: cameras, sleep: 170 });
    const banner = async (name, stage) => {
      const btn = loc(stage + " [data-angle=payload]");
      await btn.waitFor();
      await btn.evaluate((b) => b.querySelector("img").decode());
      const url = await btn.locator("img").getAttribute("src");
      assert(url.endsWith("payload-" + name + ".webp"), url);
      return btn;
    };
    await tools();
    if (!(await visible(".cs-lenses .rig-cameras"))) await tap("[data-shelf-pick=lenses]");
    await banner("marine", ".cs-lenses");
    await capture("sheet", { check: inspectWindow, sleep: 180, photo: /390x844|844x390/.test(id) });
    await visual("lenses");
    await tap(".cs-lenses [data-angle=payload]");
    await current("payload");
    await shot("mounted", 933);
    await tools();
    await tap("[data-machine=size]");
    await loc(".viewer.expanded").waitFor();
    await shot("wide", 418);
    // A drag manipulates the view. A clean tap on the same sensor returns
    // to the mechanism, even on touch input after pointer capture.
    await drag(canvas, [0.5, 0.467], [0.639, 0.47], 9, 25);
    await wait(420);
    await current("payload");
    await shot("orbit-in-place");
    const [x, y] = await xy(canvas, 0.5, 0.46);
    await down(x, y);
    await wait(50);
    await up();
    await current("orbit");
    await shot("restored", 916);
    await tap(".viewer.expanded .select-cam");
    await banner("marine", ".rig-gallery");
    await visual("gallery");
    await tap(".rig-gallery [data-angle=payload]");
    await current("payload");
    await shot("tracked", 876, /1440x900|320x480/.test(id));
    await tap(".viewer.expanded .rig-stop");
    assert.equal(await loc(".rig-stop").getAttribute("aria-pressed"), "true");
    await current("payload");
    await tap(".viewer.expanded .rig-stop");
    await tap(".viewer.expanded [data-zoom-rig]");
    await shot("shrink", 507);
    if (full) {
      const surface = await loc(canvas).elementHandle();
      for (const name of ids) {
        await tap(".photo-" + name);
        await live(p, name);
        await p.waitForFunction(() => scrollY < 1);
        await current("payload");
        await shot(name + "-follow", 855, lang !== "en");
        const img = await loc(canvas).evaluate((el) => [el.width, el.height]);
        assert(
          await p.evaluate((c) => c === document.querySelector(".studio .webgl canvas"), surface),
          "replaced canvas",
        );
        await tap(".viewer .select-cam");
        const btn = await banner(name, ".rig-gallery");
        assert.equal(await btn.getAttribute("aria-pressed"), "true");
        await visual(name + "-entry");
        log.steps.at(-1).surface = img;
        await tap(".rig-gallery [data-angle=payload]");
      }
    }
    await tools();
    await tap("[data-machine=manual]");
    await current("orbit");
    await shot("unmounted", 1090);
    await tools();
    if (!(await visible(".cs-lenses .rig-cameras"))) await tap("[data-shelf-pick=lenses]");
    assert.equal(await p.locator("[data-angle=payload]").count(), 0);
    await capture("plain-sheet", { check: inspectWindow });
  },
  { panel: "&scene=marine", ready: canvas },
);
