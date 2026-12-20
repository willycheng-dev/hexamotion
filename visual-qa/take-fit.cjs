process.env.ONLY = "390x844";
const { journey } = require("./journey.cjs");
const { fit } = require("./take-picker.cjs");
const { live } = require("./kit.cjs");
const { snap } = require("./kit.cjs");
const start = process.env.START || "driving";
const base = [
  "1440x900",
  "390x844",
  "844x390",
  "320x480",
  "360x640",
  "457x458",
  "280x600",
  "568x320",
  "653x280",
  "768x1024",
  "1024x768",
  "1280x720",
  "932x430",
  "375x320",
  "320x320",
  "429x279",
  "280x280",
  "384x230",
  "458x238",
  "496x255",
  "416x266",
  "559x272",
  "310x270",
  "568x230",
  "646x241",
  "636x264",
  "731x285",
  "522x265",
  "335x255",
  "329x231",
];
const points = [
  [560, 320],
  [336, 480],
  [310, 586],
  [454, 444],
  [345, 444],
  [350, 382],
  [647, 320],
  [414, 314],
  [546, 504],
  [764, 504],
  [656, 312],
  [368, 463],
  [283, 324],
  [460, 380],
  [700, 390],
  [735, 420],
  [641, 365],
];
const sizes = process.env.SIZES
  ? process.env.SIZES.split(",")
  : +process.env.FULL
    ? [...base, ...points.flatMap(([w, h]) => [-1, 0, 1].map((d) => w + d + "x" + (h + d)))]
    : base;
journey(
  "take-fit",
  async ({ p, tap, visible, capture, wait, log, id }) => {
    await live(p, start);
    await tap(".shot-select", 274);
    await p.evaluate(() =>
      Promise.all([...document.querySelectorAll(".take-board img")].map((i) => i.decode())),
    );
    for (const name of sizes) {
      const [width, height] = name.split("x").map(Number);
      log.action = name;
      await p.setViewportSize({ width, height });
      await wait(238);
      if (!(await visible(".take-board"))) await tap(".shot-select", 273);
      const n = log.issues.length;
      await capture(name, { check: fit, sleep: 76 });
      if (n !== log.issues.length) {
        console.log(name, JSON.stringify(log.issues.at(-1).issues.slice(0, 2)).slice(0, 210));
        if (n < 12 && process.env.DRY) await snap(p, id + "-" + name);
      }
    }
  },
  { panel: "&scene=" + start, ready: ".studio .webgl canvas", locales: "zh-Hant,en" },
);
