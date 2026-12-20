// Audit actual chromium controls. Count the labels exported to the accessibility
// tree, then press Tab, without focus() or scrollIntoView() shortcuts. A field
// behind a fixed tool strip is unusable even when its DOMRect has positive area.
const assert = require("node:assert/strict");
const { readInk } = require("./ink.cjs");
const { run, save, snap } = require("./kit.cjs");
const sizes = (process.env.ONLY || "1440x900,390x844,844x390,320x480,568x320,768x1024")
  .split(",")
  .map((size) => size.split("x").map(Number));
const routes = {
  manual: "scene=manual",
  marine: "scene=marine",
  catalog: "scene=marine&sheet=catalog",
  free: "panel=free",
  maze: "panel=maze",
  engineering: "panel=engineering",
  film: "panel=film",
  help: "scene=driving&sheet=help",
  data: "scene=marine&sheet=telemetry",
  instructions: "reference=manual",
};
const targets = (process.env.START || Object.keys(routes).join(",")).split(",");
const log = { checks: [], issues: [], errors: [], warnings: [] };
const roles = new Set([
  "button",
  "tab",
  "link",
  "slider",
  "switch",
  "checkbox",
  "radio",
  "combobox",
  "searchbox",
  "textbox",
  "spinbutton",
  "menuitem",
  "listbox",
  "option",
  "treeitem",
]);
async function controls(tc) {
  const { nodes } = await tc.send("Accessibility.getFullAXTree");
  const list = nodes.filter((n) => !n.ignored && roles.has(n.role?.value));
  const unlabeled = [];
  for (const item of list.filter((n) => !n.name?.value?.trim())) {
    const { node } = await tc.send("DOM.describeNode", { backendNodeId: item.backendDOMNodeId });
    const attrs = node.attributes || [];
    const tags = [
      "class",
      "name",
      "id",
      "role",
      "type",
      "aria-hidden",
      "title",
      "data-channel",
    ].map((k) => (attrs.includes(k) ? attrs[attrs.indexOf(k) + 1] : null));
    unlabeled.push([item.role.value, tags.filter(Boolean).join(" ").slice(0, 94)]);
  }
  return { count: list.length, unlabeled };
}
function focusInfo() {
  const e = document.activeElement;
  if (!e || e === document.body) return null;
  const rect =
    Array.from(e.getClientRects()).sort((a, b) => b.width * b.height - a.width * a.height)[0] ??
    e.getBoundingClientRect();
  const name = e.getAttribute("aria-label") || e.title || e.innerText?.trim().slice(0, 36);
  const desc = (el) =>
    (
      el?.tagName +
      "." +
      Array.from(el?.classList || [])
        .slice(0, 2)
        .join(".")
    ).slice(0, 80);
  const id = desc(e.parentElement) + " > " + desc(e) + " " + name;
  const hits = [];
  const test = (u, v) => {
    const x = rect.left + rect.width * u,
      y = rect.top + rect.height * v;
    const top = document.elementFromPoint(x, y);
    if (!e.contains(top) && !(top instanceof HTMLLabelElement && top.control === e))
      hits.push(top ? desc(top) : "outside");
  };
  test(0.5, 0.5);
  test(0.25, 0.25);
  test(0.75, 0.75);
  test(0.25, 0.75);
  test(0.75, 0.25);
  // A transparent native range may proxy a larger waveform. Accept it
  // only when the parent visibly outlines the focused input and the input
  // still receives pointer hits. An unmarked hidden proxy is an error.
  const ringOn = (node) => {
    const css = getComputedStyle(node);
    return css.outlineStyle !== "none" && css.outlineColor !== "rgba(0, 0, 0, 0)"
      ? parseFloat(css.outlineWidth)
      : 0;
  };
  const owner = e.parentElement,
    proxy = !!owner && ringOn(owner) > 0 && owner.matches(":focus-within") && e.matches("input");
  const ring = Math.max(ringOn(e), proxy ? ringOn(owner) : 0);
  let opacity = 1;
  for (let a = proxy ? owner : e; a; a = a.parentElement)
    opacity *= Number(getComputedStyle(a).opacity);
  // Count a pseudo-element only if it really expands the hit area.
  const span = (direction, size) => {
    if (size >= 24) return Math.round(size);
    const cx = rect.x + rect.width / 2,
      cy = rect.y + rect.height / 2;
    let count = 0;
    for (let k = -24; k <= 24; k++)
      if (e.contains(document.elementFromPoint(cx + (direction ? k : 0), cy + (direction ? 0 : k))))
        count++;
    return count;
  };
  const registry = (window.focusRegistry ??= { ids: new WeakMap(), n: 0 });
  if (!registry.ids.has(e)) registry.ids.set(e, ++registry.n);
  const key = registry.ids.get(e);
  const reason =
    rect.width < 1 || rect.height < 1 || opacity < 0.1
      ? "invisible"
      : hits.length === 5
        ? "covered"
        : "";
  return {
    key,
    id,
    rect: [
      Math.round(rect.x),
      Math.round(rect.y),
      span(true, rect.width),
      span(false, rect.height),
    ],
    focus: e.matches(":focus-visible"),
    ring,
    reason,
    hits: [...new Set(hits)],
    opacity,
  };
}
async function scan(p, tc, id) {
  const { count, unlabeled } = await controls(tc);
  const ink = await readInk(p);
  const check = { id, count, unlabeled, ink, tabs: 0, small: [], gaps: [], blocked: [] };
  if (unlabeled.length) log.issues.push([id, "missing names", ...unlabeled]);
  const steps = new Set();
  let empty = 0;
  for (let i = 0; i < Math.max(210, 2 * count + 24); i++) {
    await p.keyboard.press("Tab");
    let spot = await p.evaluate(focusInfo);
    if (!spot) {
      if (++empty >= 3) break;
      continue;
    }
    empty = 0;
    if (steps.has(spot.key)) break;
    steps.add(spot.key);
    check.tabs++;
    if (spot.reason) {
      await p.waitForTimeout(250);
      spot = await p.evaluate(focusInfo);
      if (spot?.reason) {
        check.blocked.push(spot);
        log.issues.push([id, spot.id, spot.reason]);
        if (check.blocked.length <= 1) await snap(p, id + "-focus");
      }
    }
    if (!spot) continue;
    if (spot.rect[2] < 24 || spot.rect[3] < 24) check.small.push([spot.id, ...spot.rect]);
    if (parseFloat(spot.ring) < 1 && spot.focus) check.gaps.push(spot.id);
  }
  if (count < 1 || check.tabs < 1) log.issues.push([id, "empty"]);
  if (check.small.length || check.gaps.length || check.ink.low.length) {
    log.warnings.push([id, check.small.length, check.gaps.length, check.ink.low.length]);
  }
  log.checks.push(check);
  console.log(
    id,
    count,
    "controls",
    check.tabs,
    "tabs",
    unlabeled.length,
    "unnamed",
    check.blocked.length,
    "covered",
    check.small.length,
    "small",
    check.gaps.length,
    "rings to inspect",
    ink.low.length + "/" + ink.tested,
    "contrast",
  );
}
run(async (b, url) => {
  for (const lang of (process.env.LOCALE || "zh-Hant").split(","))
    for (const [width, height] of sizes) {
      const touch = width < 1000;
      const p = await b.newPage({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
        reducedMotion: "reduce",
      });
      p.setDefaultTimeout(22000);
      const tc = await p.context().newCDPSession(p);
      let id;
      p.on("pageerror", (e) => log.errors.push([id, e.message]));
      try {
        for (const target of targets) {
          assert(routes[target]);
          id = [lang === "en" ? "en" : "zh", target, width + "x" + height].join("-");
          await p.goto(url + "?lang=" + lang + "&" + routes[target], {
            waitUntil: "domcontentloaded",
          });
          await p.locator("#launch-preview").waitFor({ state: "hidden" });
          if (/sheet=|reference=/.test(routes[target]))
            await p.locator("dialog[open]").first().waitFor();
          await p.evaluate(() => document.fonts.ready);
          await p.waitForTimeout(450);
          await scan(p, tc, id);
          save("operators", log);
        }
      } catch (e) {
        log.errors.push([id, String(e).slice(0, 245)]);
        console.log("Error", id, String(e).slice(0, 245));
        await snap(p, id + "-error").catch(() => {});
      } finally {
        await tc.detach();
        await p.close();
        save("operators", log);
      }
    }
  assert.equal(log.errors.length + log.issues.length, 0);
});
