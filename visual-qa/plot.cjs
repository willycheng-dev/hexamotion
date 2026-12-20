const { journey } = require("./journey.cjs");
const assert = require("node:assert/strict");
function panel() {
  const s = document.querySelector(".scope"),
    r = s.getBoundingClientRect(),
    canvas = s.querySelector("canvas"),
    c = canvas.getBoundingClientRect();
  const issues = [],
    others = [];
  if (!canvas.width || !canvas.height || c.width < 182 || c.height < 61)
    issues.push(["canvas", canvas.width, canvas.height, c.width, c.height]);
  for (const el of s.querySelectorAll(
    "button,.scope-plot,.scope-live,.scope-freeze,.scope-tag,[data-mark],button b,button span,.scope-mapping :is(span,b)",
  )) {
    const b = el.getBoundingClientRect();
    if (!b.width) continue;
    const name = el.dataset.mark ?? (el.getAttribute("class") || el.textContent.slice(0, 21));
    if (b.x < r.x - 1 || b.y < r.y - 1 || b.right > r.right + 1 || b.bottom > r.bottom + 1)
      issues.push(["outside", name]);
    if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 3)
      issues.push([
        "clip",
        name,
        [el.scrollWidth, el.scrollHeight, el.clientWidth, el.clientHeight],
      ]);
    if (
      el.tagName === "BUTTON" &&
      !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
    )
      issues.push(["hit", name]);
    for (let [q, z, k] of others)
      if (
        !el.contains(q) &&
        !q.contains(el) &&
        Math.min(b.bottom, z.bottom) - Math.max(b.y, z.y) > 1.5 &&
        Math.min(b.right, z.right) - Math.max(b.x, z.x) > 1.5
      )
        issues.push(["overlap", name, k]);
    others.push([el, b, name]);
  }
  return { issues, cells: { scope: [r.width, r.height], canvas: [c.width, c.height] } };
}
module.exports = { panel };
if (require.main === module)
  journey(
    "plot",
    async ({
      p,
      w,
      h,
      tap,
      drag,
      up,
      loc,
      wait,
      until,
      slot,
      tab,
      capture,
      download,
      visible,
      close,
    }) => {
      const shot = (k, ms = 138) => capture(k, { check: panel, sleep: ms });
      const active = async () =>
        Number(await loc(".scope-plot canvas").getAttribute("aria-valuenow"));
      const channel = async (k) => {
        await tap(".scope-channel");
        await tap('[data-channel="' + k + '"]');
        await p.locator(".scope-channel").waitFor();
      };
      await tab("tasks");
      await tap("[data-command=tracking]");
      await until("action", "tracking");
      await slot("signal");
      await wait(1340);
      const chart = ".scope-plot canvas";
      // The scope displays a five second window. Until it fills, the right
      // side is blank and the pointer correctly clamps to the newest sample.
      await p.waitForFunction(
        () => Number(document.querySelector(".scope")?.dataset.samples) > 120,
        {},
        { timeout: 18000 },
      );
      assert((await active()) > 115);
      await shot("sine");
      await drag(chart, [0.37, 0.44], [0.56, 0.66], 8, 20, true);
      await p.locator('.scope[data-held="true"]').waitFor();
      await shot("probe");
      await up();
      const point = await active();
      await wait(360);
      assert.equal(point, await active());
      assert((await loc(".scope").getAttribute("data-samples")) > point);
      await tap("[data-mark=b]");
      await p.keyboard.press("End");
      await wait(90);
      assert.equal(
        await active(),
        Number(await loc(".scope-plot canvas").getAttribute("aria-valuemax")),
      );
      assert((await active()) > point);
      await p.keyboard.press("ArrowUp");
      await wait(70);
      assert.equal(await active(), point);
      await p.keyboard.press("ArrowLeft");
      await wait(70);
      assert.equal(await active(), point - 1);
      await shot("cursor");
      await tap(".scope-size");
      await until("focus", "signal");
      await shot("held");
      await tap(".scope-config-key");
      await tap(".scope-config-lines button:first-of-type");
      const { bytes } = await download("[data-save=scope]", "plot");
      assert.equal(bytes.readUInt32BE(16), 1800);
      assert.equal(bytes.readUInt32BE(20), 920);
      await tap(".scope-config-key");
      const f = await download("[data-save=values]", "plot");
      const lines = f.bytes.toString().trim().split(/\r?\n/);
      assert(lines.length > 18);
      const values = lines.slice(1).map((q) => q.split(",").map(Number));
      for (const [i, nums] of values.entries()) {
        assert(nums.length >= 4 && nums.every(Number.isFinite), lines[i + 1]);
        if (i) assert(nums[0] >= values[i - 1][0]);
      }
      await tap(".scope-freeze");
      await p.locator('.scope[data-held="false"]').waitFor();
      await channel("error");
      await p.locator('.scope[data-signals="6"]').waitFor();
      await shot("all");
      await tap(".scope-config-key");
      await tap(".scope-config .sensor-switch button:first-of-type");
      if (await visible(".scope-config")) await close();
      await tap(".scope-size");
      await until("focus", "all");
      await shot("legs");
      await tap(".scope-freeze");
      await shot("error");
      await tap(".scope-freeze");
      await channel("length");
      await tap(".scope-channel");
      await tap('.scope-source [data-probe="5"]');
      await until("selected", 5);
      await shot("leg6");
      for (const k of (process.env.COMPLETE
        ? "surge,sway,heave,roll,pitch,yaw,ball,speed,force,travel,load,work"
        : "force,load,work"
      ).split(",")) {
        await channel(k);
        await shot(k, 85);
      }
      await tap(".scope-config-key");
      await tap(".scope-config .sensor-switch button:last-child");
      if (await visible(".scope-config")) await close();
      if (await visible("[data-split=scope]")) {
        await drag("[data-split=scope]", [0.5, 0.5], [0.5, -9.5]);
        await shot("tall", 300);
      }
      await tap(".scope-size");
      await until("focus", "signal");
      await p.setViewportSize({ width: Math.max(320, h), height: Math.max(320, w) });
      await shot("turned", 370);
      await tap(".scope-size");
      await wait(250);
      await slot("signal");
      await shot("return");
    },
  );
