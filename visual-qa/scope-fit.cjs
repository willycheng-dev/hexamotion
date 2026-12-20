// Exercise reflow without a reload. All six traces must stay accessible.
// A/B times must survive both a resize and moving the flyout across the
// tablet breakpoint. Use the real touch entry route at 390 × 844.
process.env.ONLY = "390x844";
const { journey } = require("./journey.cjs");
const { layout } = require("./scope-hands.cjs");
const { live } = require("./kit.cjs");
const assert = require("node:assert/strict");
const base = [
  "280x600",
  "320x480",
  "360x640",
  "390x844",
  "820x1180",
  "280x280",
  "320x320",
  "457x458",
  "442x365",
  "429x279",
  "468x318",
  "480x320",
  "568x320",
  "653x280",
  "844x390",
  "932x430",
  "1024x768",
  "1440x900",
];
const edges = [
  [315, 480],
  [367, 480],
  [464, 320],
  [541, 320],
  [558, 335],
  [768, 535],
  [845, 540],
  [534, 585],
  [780, 650],
  [548, 365],
  [689, 355],
  [414, 333],
  [396, 421],
  [360, 413],
  [345, 350],
  [380, 306],
  [416, 279],
  [438, 332],
  [335, 455],
  [568, 337],
];
const full = +process.env.FULL;
const sizes = process.env.SIZES
  ? process.env.SIZES.split(",")
  : full
    ? [...base, ...edges.flatMap(([w, h]) => [-1, 0, 1].map((x) => w + x + "x" + (h + x)))]
    : base;
journey(
  "scope-fit",
  async ({ p, tap, wait, loc, visible, log, capture }) => {
    await live(p);
    await tap(".studio>.mobile-dock button:nth-child(3)");
    await loc(".cs-telemetry .scope canvas").waitFor();
    await tap(".scope-size", 268);
    await tap(".scope-channel");
    await tap("[data-channel=load]");
    await p.waitForFunction(
      () => Number(document.querySelector(".cs-telemetry .scope")?.dataset.samples) > 59,
    );
    await tap(".scope-freeze", 212);
    const marker = () => loc("[data-mark=a] span").textContent();
    const a = await marker();
    assert(a?.length);
    for (const mode of ["held", "export"]) {
      if (mode === "export") await tap(".scope-config-key", 221);
      for (const size of mode === "export" ? [...sizes].reverse() : sizes) {
        const [width, height] = size.split("x").map(Number);
        const key = mode + "-" + size;
        log.action = key;
        await p.setViewportSize({ width, height });
        await wait(216);
        if (mode === "export" && !(await visible(".scope-config")))
          await tap(".scope-config-key", 187);
        assert.equal(await marker(), a, "Lost A/B after reflow");
        const before = log.issues.length;
        await capture(key, { check: layout, sleep: 70 });
        if (log.issues.length > before)
          console.log("ISSUES", key, JSON.stringify(log.issues.at(-1).issues).slice(0, 187));
      }
    }
  },
  { panel: "&scene=marine", ready: ".studio .webgl canvas", locales: "zh-Hant,en" },
);
