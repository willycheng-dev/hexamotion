// Enter at the requested size. Exercise the compact rack's actual page
// switcher, bank, position inputs, six-leg readback and independent brake.
const { journey } = require("./journey.cjs");
const assert = require("node:assert/strict");
journey(
  "short-flow",
  async ({ tap, visible, enter, section, tab, slot, drag, until, capture, loc }) => {
    const bank = async (group) => {
      const b = ".ee-axis-mini [data-pick=" + group + "]";
      if (await visible(b)) await tap(b);
    };
    const knob = (id) => '[data-knob="' + id + '"] .ee-entry input';
    const stop = ".bench-actions .hx-brake";
    await capture("initial");
    await drag("[data-knob=surge] .ee-slide", [0.5, 0.5], [0.75, 0.5], 8, 22);
    const move = await capture("move");
    assert.ok(move.target[0] > 0.004 && move.pose[0] > 0.0003, "drag not reflected in pose");
    await bank("two");
    await enter(knob("pitch"), 2);
    const turn = await capture("tilt", { sleep: 620 });
    assert.ok(Math.abs(turn.target[4] - Math.PI / 90) < 0.0001, "pitch command");
    await tap(stop);
    await until("brake", true);
    assert.ok(await loc(knob("pitch")).isDisabled(), "pitch remains editable under brake");
    await capture("brake");
    await tap(stop);
    await until("brake", false);
    await tab("actuators");
    await bank("two");
    const current = Number(await loc(knob("a6")).inputValue());
    await enter(knob("a6"), (current - 0.6).toFixed(1));
    assert.ok(
      Math.abs(Number(await loc(knob("a6")).inputValue()) - current + 0.6) < 0.15,
      "leg command",
    );
    await capture("leg");
    await tab("overview");
    await section("overview", "health");
    await capture("health");
    await section("overview", "motors");
    await capture("motors");
    await tap('[data-actuator="3"]');
    await until("display", "inspector");
    await until("selected", 3);
    await capture("detail");
    await slot("signal");
    await tap(".scope-freeze");
    await loc(".scope[data-held=true] [data-mark=delta]").waitFor();
    await capture("cursors");
    await tap(".scope-freeze");
    await tab("pose");
    await bank("one");
    assert.ok(await visible(knob("surge")));
    await capture("returned");
  },
);
