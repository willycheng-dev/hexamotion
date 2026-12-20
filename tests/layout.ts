import assert from "node:assert/strict";
import { test } from "node:test";
import { layout, initialPrefs } from "../lib/workspace-layout";
import { insetDock, nextInsetCorner } from "../lib/inset-dock";
test("Resizing, rotating, mirroring and collapsing keep every panel in the viewport", () => {
  let count = 0;
  for (const w of [
    222, 270, 295, 320, 390, 431, 432, 433, 449, 450, 451, 463, 464, 465, 480, 503, 504, 558, 640,
    768, 820, 1060, 1093, 1094, 1095, 1200, 1410, 1880,
  ]) {
    for (const h of [
      185, 230, 264, 269, 270, 271, 304, 329, 330, 331, 400, 475, 476, 477, 515, 680, 850, 1075,
      1210,
    ]) {
      for (const n of [0, 1, 960]) {
        for (let i = 0; i < 16; i++) {
          const state = {
            ...initialPrefs,
            flip: !!(i & 1),
            hideInputs: !!(i & 2),
            hideReadings: !!(i & 4),
            hideScope: !!(i & 8),
            controls: n,
            numbers: n,
            scope: n,
            width: n,
            depth: n,
          };
          for (const key of ["signal", "inputs", "readings"] as const) {
            const { area, split } = layout(w, h, state, key);
            const rects = Object.values(area);
            assert.equal(
              rects.reduce((sum, r) => sum + r.height * r.width, 0),
              w * h,
            );
            for (const [j, r] of rects.entries()) {
              assert(r.x >= 0 && r.y >= 0 && r.x + r.width <= w && r.y + r.height <= h);
              assert(r.width > 0 && r.height > 0);
              for (const b of rects.slice(j + 1)) {
                assert(
                  r.x + r.width <= b.x ||
                    r.y + r.height <= b.y ||
                    b.x + b.width <= r.x ||
                    b.y + b.height <= r.y,
                );
              }
            }
            for (const step of split) assert(step.min <= step.value && step.value <= step.max);
            assert(area.stage);
            count++;
          }
        }
      }
    }
  }
  console.log(count, "dock arrangements");
});

test("Fast releases dock to the indicated corner, slow drags and short taps stay free", () => {
  const here = { u: 0.23, v: 0.72 };
  assert.equal(insetDock(here, 390, 75, -210, 0, 0), undefined);
  assert.equal(insetDock(here, 390, 8, -4, 1650, -900), undefined);
  assert.equal(insetDock(here, 880, 250, 0, 860, 0), undefined);
  assert.deepEqual(insetDock(here, 350, 76, -5, 860, -110), { u: 1, v: 1 });
  assert.deepEqual(insetDock(here, 350, 2, -65, 53, -768), { u: 0, v: 0 });
  assert.deepEqual(insetDock(here, 900, 242, -205, 1570, -1108), { u: 1, v: 0 });
  assert.deepEqual(insetDock(here, 900, -240, 180, -1570, 1108), { u: 0, v: 1 });
});

test("Accessible inset activation cycles all four corners", () => {
  let p = { u: 1, v: 1 };
  const steps = new Set<string>();
  for (let i = 0; i < 4; i++) {
    p = nextInsetCorner(p);
    steps.add(JSON.stringify(p));
  }
  assert.equal(steps.size, 4);
  assert.deepEqual(p, { u: 1, v: 1 });
});

import { beginSeek, moveSeek, reviewSignal, sampleSeek } from "../lib/review-track";
import type { Pose } from "../lib/kinematics";

test("Replay profile preserves the strongest valid speed and ignores lost balls", () => {
  const pose: Pose = [0, 0, 0, 0, 0, 0];
  const inputs = Array.from({ length: 9000 }, (_, i) => ({
    pose,
    ballState: {
      speed: i === 3796 ? 1.6 : i === 20 ? 4 : 0.23,
      lost: i < 60 || (i >= 4000 && i < 4300),
    },
  }));
  const line = reviewSignal(inputs);
  assert.equal(line.ball, true);
  assert.equal(line.peak, 3796);
  assert.equal(line.value, 1600);
  assert.equal(line.values[20], null);
  assert.equal(line.stroke.split("M").length - 1, 2);
  assert(line.stroke.includes(Math.round((2000 * 3796) / 8999) + " 16"));
  const grip = beginSeek(line, 42, 214, (214 * 3796) / 8999 + 3, 91);
  assert.equal(grip.pick, true);
  assert.equal(sampleSeek(grip), 3796);
});

test("Replay total tilt equals the angle from world vertical without a false yaw peak", () => {
  const z = Math.PI / 180;
  const flat: Pose = [0.018, -0.021, 0, 0, 0, 0.7];
  const pitches: Pose[] = [
    flat,
    [0.01, 0, 0, -4 * z, 0, 1.9],
    [0, 0.02, 0.04, 6 * z, 8 * z, -0.5],
    [0, 0, 0, 5 * z, 4 * z, 0],
  ];
  const tilt = reviewSignal(pitches.map((pose) => ({ pose })));
  assert(!tilt.ball);
  assert.equal(tilt.peak, 2);
  assert.equal(tilt.values[0], 0);
  assert(Math.abs(tilt.value - Math.acos(Math.cos(6 * z) * Math.cos(8 * z)) / z) < 1e-9);
  assert.equal(reviewSignal([{ pose: flat }, { pose: flat }]).peak, null);
  assert.equal(reviewSignal([]).peak, null);
});

test("Pulling away from the playhead changes gain without a time jump or edge drift", () => {
  const pose: Pose = [0, 0, 0, 0, 0, 0];
  for (const count of [2, 133, 450, 9000]) {
    const curve = reviewSignal(Array.from({ length: count }, () => ({ pose })));
    for (const width of [98, 141, 239, 412, 690, 1500]) {
      const p = beginSeek(curve, 0, width, 0.47 * width, 431);
      assert(Math.abs(p.at - (count - 1) * 0.47) < 1e-8);
      const away = moveSeek(p, p.x, 389);
      assert(away.fine);
      assert.equal(sampleSeek(away), sampleSeek(p));
      const s = moveSeek(away, p.x + 24, 410);
      assert(s.fine);
      assert(Math.abs(s.at - p.at - 24 * Math.min((count - 1) / width / 8, 0.2)) < 1e-8);
      assert.equal(sampleSeek(s), sampleSeek(moveSeek(s, s.x, 430)));
      let q = p;
      for (let i = 1; i <= 24; i++) q = moveSeek(q, p.x + i, 367);
      assert(Math.abs(q.at - s.at) < 1e-7);
      q = moveSeek(q, q.x, 432);
      q = moveSeek(q, q.x + width, 430);
      assert.equal(sampleSeek(q), count - 1);
      assert.equal(sampleSeek(moveSeek(q, q.x - 2 * width, 438)), 0);
    }
  }
});
