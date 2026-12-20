// Share the same static server and browser selection for keyboard and touch replays.
const { run: chromium, save, snap } = require("./kit.cjs");
const secondary = process.env.SECONDARY;
async function run(fn) {
  if (!secondary) return chromium(fn);
  if (!["webkit", "firefox"].includes(secondary))
    throw Error("Only WebKit and Firefox as secondary engines");
  const pw = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");
  const { serveDist, base } = require("./server.cjs");
  const [server, origin] = await serveDist();
  let browser;
  try {
    browser = await pw[secondary].launch();
    await fn(browser, origin + base);
  } finally {
    await browser?.close();
    server.close();
  }
}
module.exports = { run, secondary, save, snap };
