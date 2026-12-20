// Pause only the compositor entrance at an exact point. The following input,
// including touch cancellation, goes through the browser's native dispatcher.
const { run, live, save } = require("./kit.cjs");
const assert = require("node:assert/strict");
const sizes = (process.env.ONLY || "320x480,390x844,653x280,844x390,1440x900").split(",");
const checks = [],
  errors = [];
const state = () => {
  const root = document.querySelector("dialog.studio-dialog[open]");
  if (!root) return null;
  const hdr = root.querySelector(".sheet-heading").getBoundingClientRect();
  const mat = getComputedStyle(root).transform;
  const mt = mat === "none" ? new DOMMatrixReadOnly() : new DOMMatrixReadOnly(mat);
  const a = root.querySelector('.scene-queue [data-preview="true"]'),
    r = a?.getBoundingClientRect();
  const q = root.querySelector(".scene-queue"),
    rect = q?.getBoundingClientRect();
  const fit =
    r && rect ? Math.round(Math.min(r.top - rect.top, rect.bottom - r.bottom) * 10) / 10 : null;
  return {
    sheet: [Math.round(hdr.x + 0.21 * hdr.width), Math.round(hdr.y + 0.54 * hdr.height)],
    shift: [mt.m41, mt.m42],
    focused: document.activeElement?.matches(".sheet-heading .icon-btn"),
    stage: root
      .getAnimations()
      .filter((x) => x.id === "hx-sheet-in")
      .map((x) => x.playState),
    pull: root.dataset.pull || "",
    active: a?.dataset.row,
    row: r && [Math.round(r.top - rect.top), Math.round(r.height), q.scrollTop, q.scrollHeight],
    fit,
  };
};
function prepare() {
  const motion = Element.prototype.animate;
  window.paneHold = true;
  Element.prototype.animate = function (...args) {
    const clip = motion.apply(this, args);
    if (window.paneHold && clip.id === "hx-sheet-in" && this.localName === "dialog") {
      clip.pause();
      clip.currentTime = 40;
    }
    return clip;
  };
}
run(async (b, url) => {
  const version = b.version();
  for (const size of sizes) {
    const [w, h] = size.split("x").map(Number);
    const touch = w < 1100 && (w < 760 || h <= 620);
    const ctx = await b.newContext({
      viewport: { width: w, height: h },
      isMobile: touch,
      hasTouch: touch,
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(4800);
    const active = "photonics";
    const row = { size, touch, active };
    checks.push(row);
    p.on("pageerror", (e) => errors.push([size, e.message.slice(0, 240)]));
    try {
      await p.goto(url + "?scene=" + active + "&lang=zh-Hant", { timeout: 60000 });
      await live(p, active);
      await p.evaluate(prepare);
      const dlg = p.locator("dialog.studio-dialog[open]");
      const cd = await ctx.newCDPSession(p);
      const touchAt = (kind, x, y) =>
        cd.send("Input.dispatchTouchEvent", {
          type: "touch" + kind,
          touchPoints: x === undefined ? [] : [{ x, y, id: 1 }],
        });
      const open = async (hold = true) => {
        await p.evaluate((hold) => (window.paneHold = hold), hold);
        const menu = p.locator(".mobile-dock button").nth(1);
        const btn = (await menu.isVisible()) ? menu : p.locator(".mast-nav button").first();
        if (touch) await btn.tap();
        else await btn.click();
        await dlg.waitFor({ state: "visible" });
        return p.evaluate(state);
      };
      const inactive = async () => {
        await dlg.waitFor({ state: "detached" });
      };
      const esc = async () => {
        await p.keyboard.press("Escape");
        await inactive();
      };
      const settled = async () => {
        await p.waitForTimeout(540);
        const s = await p.evaluate(state);
        assert(
          s && !s.stage.length && !s.pull && s.shift.every((n) => Math.abs(n) < 0.5),
          "Dialog did not settle",
        );
        return s;
      };
      const start = (row.start = await open());
      assert.equal(start.focused, true, "Focus outside the close button");
      assert.deepEqual(start.stage, ["paused"]);
      const axis = touch && w > h ? 0 : 1;
      const pos = start.shift[axis];
      assert(pos > 2, "Missing opening offset");
      if (touch) {
        const [x, y] = start.sheet;
        await touchAt("Start", x, y);
        const hand = (row.hand = await p.evaluate(state));
        assert.equal(hand.pull, "holding");
        assert(!hand.stage.length);
        assert(Math.abs(hand.shift[axis] - pos) < 0.5, "Jump on takeover");
        await touchAt("Move", x - (axis ? 0 : 16), y - (axis ? 16 : 0));
        await touchAt("End");
        row.returned = await settled();
        assert.equal(row.returned.active, active);
        assert(row.returned.fit !== null && row.returned.fit >= -1, "Active row not visible");
        await esc();
        const early = await open();
        const [sx, sy] = early.sheet;
        await touchAt("Start", sx, sy);
        await touchAt("Move", sx + (axis ? 0 : 70), sy + (axis ? 70 : 0));
        await touchAt("End");
        await inactive();
        row.flickClosed = true;
        const next = await open();
        await touchAt("Start", ...next.sheet);
        await touchAt("Cancel");
        row.cancelled = await settled();
        await esc();
        await open();
        await p.setViewportSize({ width: w + 2, height: h });
        row.resized = await settled();
      }
      await esc();
      row.escaped = await open();
      await esc();
      row.natural = await open(false);
      row.final = await settled();
      const { natural, final } = row;
      assert.equal(final.active, active);
      assert(final.fit !== null && final.fit >= -1, "Final row clipped");
      assert(natural.row && Math.abs(final.row[0] - natural.row[0]) <= 1, "Active row moved");
      await esc();
      await p.emulateMedia({ reducedMotion: "reduce" });
      row.reduced = await open();
      assert(
        !row.reduced.stage.length && row.reduced.shift.every((n) => Math.abs(n) < 0.5),
        "Reduced motion still animated",
      );
      await esc();
    } catch (e) {
      errors.push([size, e.message.slice(0, 300)]);
      row.failed = e.message.slice(0, 130);
    } finally {
      console.log(
        size,
        row.failed || "ok",
        row.start?.shift,
        row.hand?.shift,
        row.natural?.row,
        row.final?.row,
      );
      save("entry-grab", { version, checks, errors });
      await ctx.close();
    }
  }
  assert.deepEqual(errors, []);
}).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
