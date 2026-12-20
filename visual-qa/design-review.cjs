// Use a fresh context per assessment, a read-only route for the verified
// detector and no live-writing endpoint, credential or external network.
const { run, live, snap, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const cp = require("node:child_process"),
  crypto = require("node:crypto");
const ref = "637e3adaa1adc72a38bbb80c82e1f200f239ceec";
const root = process.env.HEXAMOTION_IMPECCABLE;
assert(root, "Set HEXAMOTION_IMPECCABLE to the inspected local checkout of pbakaus/impeccable");
const detector = cp.execFileSync(
  "git",
  ["-C", root, "show", ref + ":crates/live/assets/detect-antipatterns-browser.js"],
  { windowsHide: true, maxBuffer: 2e7 },
);
const fingerprint = crypto.createHash("sha256").update(detector).digest("hex");
assert.equal(fingerprint, "90f6c0eb822001d1239261ee2e0d27c40d4cb0915b45288264070c2a5174ae6b");
const pages = {
  marine: "scene=marine",
  catalog: "scene=marine&sheet=catalog",
  play: "panel=free",
  engineering: "panel=engineering",
  film: "panel=film",
};
const data = { ref, fingerprint, screens: [], errors: [] };
const choices = (process.env.START || Object.keys(pages).join(",")).split(",");
const sizes = (process.env.ONLY || "1440x900,390x844,844x390,768x1024,320x480,568x320").split(",");
run(async (browser, origin) => {
  const source = origin + "detect.js";
  for (let size of sizes) {
    const [width, height] = size.split("x").map(Number);
    for (let name of choices) {
      assert(pages[name]);
      const id = size + "-" + name,
        touch = width <= 1024;
      const ctx = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: 1,
        hasTouch: touch,
        isMobile: touch,
        serviceWorkers: "block",
      });
      const p = await ctx.newPage();
      const row = { id, errors: [], blocked: [], log: [], warnings: [], detector: 0, dialogs: 0 };
      data.screens.push(row);
      row.nodes = [];
      p.on("pageerror", (e) => row.errors.push(e.message.slice(0, 320)));
      p.on("console", (m) => {
        const s = m.text();
        const handle = m.args().at(-1)?.asElement();
        if (row.detector && handle)
          handle
            .evaluate((el) => {
              const r = el.getBoundingClientRect(),
                cs = getComputedStyle(el);
              const ap = el.closest("dialog"),
                modal = document.querySelector("dialog[open]");
              const path = (n) =>
                n.tagName?.toLowerCase() + "." + [...n.classList].slice(0, 3).join(".");
              return {
                node: path(el),
                parent: el.parentElement && path(el.parentElement),
                font: cs.fontSize,
                visible:
                  !!r.width &&
                  !!r.height &&
                  r.right > 0 &&
                  r.bottom > 0 &&
                  r.top < innerHeight &&
                  r.left < innerWidth &&
                  cs.visibility !== "hidden" &&
                  (!modal || ap === modal),
              };
            })
            .then((info) =>
              row.nodes.push({ ...info, label: s.split("color:")[0].replaceAll("%c", "").trim() }),
            )
            .catch(() => {});
        if (row.detector && !/GL Driver Message|ReadPixels|shader (error|warning)/.test(s))
          row.log.push([m.type(), s.slice(0, 3000)]);
        else if (["error", "warning"].includes(m.type())) row.warnings.push(s.slice(0, 250));
      });
      await ctx.route("**/*", (route) => {
        let req = route.request(),
          u = req.url();
        if (u === source && req.method() === "GET") {
          row.detector++;
          return route.fulfill({
            status: 200,
            contentType: "text/javascript; charset=utf-8",
            body: detector,
          });
        }
        if (
          (u.startsWith(origin) || u.startsWith("data:") || u.startsWith("blob:" + origin)) &&
          ["GET", "HEAD"].includes(req.method())
        )
          return route.continue();
        row.blocked.push([req.method(), new URL(u).protocol]);
        return route.abort("blockedbyclient");
      });
      try {
        await p.goto(origin + "?lang=zh-Hant&" + pages[name], { waitUntil: "domcontentloaded" });
        await p.locator("#launch-preview").waitFor({ state: "hidden", timeout: 55000 });
        await p.locator(".station-tabs").first().waitFor({ state: "attached", timeout: 18000 });
        if (name === "marine") await live(p, "marine");
        if (name === "catalog") await p.locator("dialog[open]").first().waitFor();
        if (name === "film") await p.locator("dialog.director-portal[open]").first().waitFor();
        await p.evaluate(() => document.fonts.ready);
        await p.waitForTimeout(1150);
        row.dialogs = await p.locator("dialog[open]").count();
        await p.evaluate(() => scrollTo(0, 0));
        await snap(p, id + "-view");
        await p.addScriptTag({ url: source });
        await p.waitForTimeout(2850);
        row.markers = await p.evaluate(() =>
          [...document.querySelectorAll("[data-impeccable], [id*=impeccable], [class*=impeccable]")]
            .slice(0, 20)
            .map((x) => x.nodeName + "." + x.className.toString().slice(0, 55)),
        );
        await snap(p, id + "-overlay");
        row.hasLog = row.log.some((x) => x[1].includes("[impeccable]"));
        if (
          !row.hasLog ||
          row.detector !== 1 ||
          row.errors.length ||
          row.blocked.length ||
          row.log.some((x) => /detector core unavailable|scan failed/.test(x[1]))
        )
          data.errors.push(id);
        console.log(
          id,
          row.detector,
          row.log
            .filter((x) => x[1].includes("[impeccable]"))
            .slice(0, 2)
            .map((x) => x[1].slice(0, 146))
            .join(" "),
        );
      } catch (e) {
        row.errors.push(e.message.slice(0, 280));
        data.errors.push(id);
        console.log("failure", id, e.message.slice(0, 140));
      } finally {
        await ctx.close();
        save("impeccable", data);
      }
    }
  }
  assert.deepEqual(data.errors, []);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
