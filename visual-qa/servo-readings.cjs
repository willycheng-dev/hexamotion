const assert = require("node:assert/strict");
const { journey } = require("./journey.cjs");
const { panel } = require("./plot.cjs");

function checkTuning() {
  const fly = document.querySelector(".hx-orbit");
  const note = fly.querySelector(".hx-orbit-values");
  const box = fly.getBoundingClientRect(),
    r = note.getBoundingClientRect();
  const issues = [];
  if (
    box.left < -0.5 ||
    box.top < -0.5 ||
    box.right > innerWidth + 1 ||
    box.bottom > innerHeight + 1
  )
    issues.push(["panel bounds", box.toJSON()]);
  if (r.top < box.top || r.bottom > box.bottom) issues.push(["speed not visible", r.toJSON()]);
  for (const el of fly.querySelectorAll(
    ".bench-scrub label,.hx-orbit-values,.hx-orbit-values>span,.hx-orbit-values b,button",
  )) {
    if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
      issues.push(["clip", el.textContent]);
  }
  return { issues, cells: { limited: note.dataset.limited, values: note.textContent } };
}

journey(
  "servo-readings",
  async ({
    p,
    tap,
    tab,
    slot,
    action,
    section,
    enter,
    until,
    loc,
    capture,
    download,
    close,
    wait,
    visible,
  }) => {
    await tab("tasks");
    await tap("[data-command=tracking]");
    await until("action", "tracking");
    await slot("signal");
    await tap(".scope-channel");
    await tap("[data-channel=length]");
    await p.locator('.scope[data-signals="3"]').waitFor();
    await p.waitForFunction(
      () => Number(document.querySelector(".scope")?.dataset.samples) > 90,
      null,
      { timeout: 20000 },
    );
    await capture("length", { check: panel });
    await tap(".scope-size");
    await until("focus", "signal");
    await capture("full", { check: panel });
    assert.equal(await p.locator(".scope-legend button").count(), 3);
    await tap(".scope-legend button:nth-child(3)");
    assert.equal(
      await loc(".scope-legend button:nth-child(3)").getAttribute("aria-pressed"),
      "false",
    );
    await tap(".scope-legend button:nth-child(3)");
    await tap(".scope-config-key");
    const { bytes } = await download("[data-save=values]", "length");
    const rows = bytes.toString().trim().split(/\r?\n/);
    assert.equal(rows[0].split(",").length, 4);
    assert.match(rows[0], /伺服|Servo/);
    assert(rows.length > 80);
    assert(
      rows.slice(1).some((text) => {
        const [time, measured, goal, servo] = text.split(",").map(Number);
        return (
          Number.isFinite(time) && Math.abs(measured - servo) > 0.01 && Math.abs(servo - goal) > 0.1
        );
      }),
      "Servo curve does not carry independent values",
    );
    if (await visible(".scope-config")) await close();
    await tap(".scope-size");
    await until("focus", "all");
    await action("reset");
    await tab("tasks");
    await tap("[data-command=circle]");
    await until("action", "circle");
    await tab("launch");
    await tap("[data-cast=execute]");
    await until("count", 1);
    await slot("signal");
    await tap(".scope-channel");
    await tap("[data-channel=trackX]");
    await p.waitForFunction(
      () => Number(document.querySelector(".scope")?.dataset.samples) > 92,
      null,
      { timeout: 24000 },
    );
    for (const channel of ["trackX", "trackY"]) {
      if (channel === "trackY") {
        await tap(".scope-channel");
        await tap("[data-channel=trackY]");
      }
      await p.locator('.scope[data-signals="3"]').waitFor();
      await capture(channel, { check: panel });
      await tap(".scope-config-key");
      const file = await download("[data-save=values]", channel);
      const traces = file.bytes
        .toString()
        .trim()
        .split(/\r?\n/)
        .slice(1)
        .map((r) => r.split(","))
        .filter((cells) => cells.length === 4 && cells.every((x) => x.length > 0))
        .map((cells) => cells.map(Number));
      assert(traces.length > 35, "Too few target samples");
      assert(
        traces.some(([time, actual, goal]) => Math.abs(goal) > 1 && Math.abs(actual - goal) > 0.05),
      );
      assert(traces.every(([time, actual, goal, error]) => Math.abs(goal - actual - error) < 1e-8));
      if (await visible(".scope-config")) await close();
    }
    await action("reset");
    await tab("physics");
    await section("physics", "env");
    await tap("[data-zone=env]>.ee-choose");
    await tap("[data-option=kinematic]");
    await until("dynamic", false);
    await tab("inspector");
    await section("inspector", "joint");
    await tap('.ee-inspect [data-leg="1"]');
    await until("selected", 1);
    async function loads(failed, key) {
      await section("inspector", "values");
      if (await visible(".ee-read-group")) await tap(".ee-read-group [data-pick=load]");
      await capture(key, { sleep: 280 });
      const force = loc(".ee-inspect .ee-data-list>div:nth-child(6) dd");
      const current = loc(".ee-inspect .ee-data-list>div:nth-child(7) dd");
      await force.waitFor();
      await current.waitFor();
      const values = [parseFloat(await force.innerText()), parseFloat(await current.innerText())];
      if (failed) assert.deepEqual(values, [0, 0]);
      else assert(values[0] > 1 && values[1] > 0.01, "No force after enabling A02: " + values);
      return values;
    }
    await loads(false, "supported");
    await section("inspector", "fault");
    await tap("[data-zone=fault] .ee-switch");
    await loads(true, "failed");
    await section("inspector", "fault");
    await tap("[data-zone=fault] .ee-switch");
    await loads(false, "restored");
    await tab("physics");
    await section("physics", "env");
    await tap("[data-zone=env]>.ee-choose");
    await tap("[data-option=dynamic]");
    await until("dynamic", true);
    await tap(".station-tabs a:nth-child(2)");
    await loc(".hx-play[data-play=free]").waitFor();
    await tap(".hx-tray .hx-config");
    await loc(".hx-orbit").waitFor();
    const radius = '.hx-orbit .bench-scrub:has(input[type=range][min="20"]) input[type=number]';
    const speed = '.hx-orbit .bench-scrub:has(input[type=range][min="10"]) input[type=number]';
    const data = ".hx-orbit-values";
    await enter(radius, 58);
    await enter(speed, 103);
    await p.locator(data + "[data-limited=true]").waitFor();
    const values = () => p.locator(data + " b").allTextContents();
    assert.deepEqual((await values()).map(parseFloat), [69.6, 5.24]);
    await loc(data).scrollIntoViewIfNeeded();
    await capture("limited", { check: checkTuning });
    await enter(radius, 130);
    await p.locator(data + "[data-limited=false]").waitFor();
    await wait(140);
    assert.deepEqual((await values()).map(parseFloat), [103, 7.93]);
    await loc(data).scrollIntoViewIfNeeded();
    await capture("requested", { check: checkTuning });
    await close();
    await loc(".hx-play[data-play=free] .hx-screen canvas").waitFor();
  },
);
