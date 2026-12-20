import { test } from "node:test";
import assert from "node:assert/strict";
import {
  families,
  frequencies,
  runStudy,
  studySetup,
  trialSignal,
  type Tone,
  type Trial,
} from "../lib/studies";
import { Simulation } from "../lib/simulation";
import { lqrGain } from "../lib/controllers";

test("Comparison uses five fresh models, same release and two identical A/B setups are reproducible", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  s.setPayload(1, 0.04);
  s.control.delay = 15;
  s.control.rate = 60;
  s.control.kind = "LQR";
  const setup = studySetup(s);
  const orig = JSON.stringify(s.exportExperiment());
  const trial: Trial[] = [];
  const before = structuredClone(setup);
  for (const type of ["family", "pair"] as const) {
    await runStudy({ type, setup, reference: { ...setup.control } }, (u) => {
      if (u.type === "trial") trial.push(u.value);
    });
  }
  assert.deepEqual(setup, before);
  assert.equal(JSON.stringify(s.exportExperiment()), orig);
  assert.deepEqual(
    trial.slice(0, 5).map((v) => v.label),
    families,
  );
  assert.equal(trial.length, 7);
  assert.equal(trial[0].series.length, 420);
  assert.deepEqual(trial[2].series, trial[5].series);
  assert.deepEqual(trial[6].series, trial[5].series);
  assert.deepEqual(trial[5].series[0], trial[0].series[0]);
  for (const q of trial) {
    t.diagnostic([q.label, q.residual, q.rms, q.tilt, q.energy, q.settled].join(" "));
    assert(q.energy > 0 && q.tilt > 0 && q.series.every((r) => Number.isFinite(r.error)));
  }
  const traces = trialSignal(trial.slice(0, 5), "error");
  assert.equal(traces.samples[0].values.length, 5);
  assert.equal(traces.samples.length, 420);
  s.controller.run(0.05, 0, 0, 0, s.control, 1 / 60, 0.12);
  assert.deepEqual(s.controller.gain, lqrGain(1 / 60));
});
test("Sine sweep measures gain and phase without disturbing the active simulation", async (t) => {
  const s = await Simulation.create();
  t.after(() => s.dispose());
  const rows: Tone[] = [];
  await runStudy({ type: "sweep", setup: studySetup(s) }, (u) => {
    if (u.type === "tone") rows.push(u.value);
  });
  assert.equal(s.time, 0);
  t.diagnostic(JSON.stringify(rows));
  assert.deepEqual(
    rows.map((r) => r.frequency),
    frequencies,
  );
  assert(rows.every((r) => r.valid && Number.isFinite(r.gain) && Number.isFinite(r.phase)));
  assert(Math.abs(rows[0].gain) < 1);
  assert(rows[1].phase < 0 && rows[2].phase < rows[1].phase);
});
