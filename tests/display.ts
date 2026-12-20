import assert from "node:assert/strict";
import { test } from "node:test";
import { placePanel } from "../lib/flyout-placement";
import { displayRatio, qualityLimits, FrameBudget } from "../lib/render-profile";

test("Subpixel detail improves at desktop 1x without doubling a phone DPR or exceeding a render budget", (t) => {
  let cases = 0;
  for (const subject of ["scene", "rig"] as const) {
    const sizes = [
      [220, 160],
      [390, 350],
      [375, 765],
      [480, 420],
      [840, 426],
      [1160, 850],
      [1920, 1080],
      [3840, 2160],
      [5120, 720],
      [7680, 4320],
    ];
    const caps = subject === "rig" ? [1152000, 2073600, 3686400] : [730000, 1220000, 2460000];
    for (const [w, h] of sizes) {
      for (const density of [0.8, 1, 1.25, 1.5, 2, 2.625, 3, 4]) {
        let last = 0;
        for (const [tier, profile] of [
          [0, "economy"],
          [1, "standard"],
          [2, "auto"],
          [2, "high"],
        ] as const) {
          const n = displayRatio(w, h, density, tier, profile, subject);
          assert(n > 0 && n <= qualityLimits[tier].dpr);
          assert(w * h * n * n <= caps[tier] + 0.01);
          assert(Math.max(w, h) * n <= 4096.01);
          if (tier < 2) assert(n <= density);
          assert(n >= last);
          last = n;
          cases++;
        }
      }
    }
    assert(displayRatio(480, 420, 1, 2, "auto", subject) > 1);
    assert.equal(displayRatio(480, 420, 2, 2, "high", subject), 2);
    assert.equal(displayRatio(480, 420, 2.6, 0, "economy", subject), 1);
    assert.equal(displayRatio(480, 420, Number.NaN, 0, "economy", subject), 1);
  }
  t.diagnostic(cases + " viewport / quality cases");
});

test("Small panes use the native grid first and back off before sacrificing the environment", (t) => {
  for (const item of ["matchMedia", "devicePixelRatio", "document"]) {
    const original = Object.getOwnPropertyDescriptor(globalThis, item);
    t.after(() => {
      if (original) Object.defineProperty(globalThis, item, original);
      else Reflect.deleteProperty(globalThis, item);
    });
  }
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: true }),
    devicePixelRatio: 3,
    document: { hidden: false },
  });
  const b = new FrameBudget();
  let now = 10;
  const advance = (fps: number, seconds: number, observe = true) => {
    for (let i = 0; i < fps * seconds; i++) b.update((now += 1000 / fps), observe);
  };
  assert.equal(b.tier, 1);
  const detail = () => b.screenRatio(227, 230, "rig");
  assert.equal(detail(), 2);
  assert(b.screenRatio(369, 311, "scene") > 1.7);
  assert.equal(b.screenRatio(844, 390, "scene"), 1.45);
  advance(15, 5, false);
  assert.equal(detail(), 2);
  advance(32, 2);
  assert.equal(detail(), 2);
  advance(32, 2);
  assert.equal(detail(), 1.45);
  assert.equal(b.tier, 1);
  advance(60, 5);
  assert.equal(detail(), 1.45);
  advance(60, 12);
  assert.equal(detail(), 2);
  advance(20, 10);
  assert.equal(detail(), 1);
  assert.equal(b.tier, 0);
  advance(59, 18);
  assert.equal(b.tier, 1);
  assert.equal(detail(), 1.45);
  advance(59, 18);
  assert.equal(detail(), 2);
  assert(b.revision >= 3);
});

test("Tool overlays never split the stop between the panel and the workstation", (t) => {
  let pairs = 0,
    mirrors = 0;
  for (const [w, h] of [
    [280, 420],
    [320, 480],
    [457, 458],
    [466, 280],
    [641, 479],
    [812, 375],
    [1024, 768],
    [1440, 950],
  ]) {
    for (const [left, top] of [
      [8, 8],
      [23.5, 49.5],
    ]) {
      const bounds = { left, top, bottom: top + h - 16, right: left + w - 16 };
      for (const [px, py] of [
        [left + 5, top + 3],
        [bounds.right - 92, top + 36],
        [bounds.right - 92, bounds.bottom - 52],
        [left + 0.48 * w, top + 0.51 * h],
      ]) {
        const stop = { left: px, right: px + 90, top: py, bottom: py + 44 };
        for (const [pw, ph] of [
          [390, 411],
          [540, 276],
          [156, 123],
          [270, 257],
          [320, 130],
          [530, 880],
        ]) {
          const width = Math.min(pw, w - 16),
            height = Math.min(ph, h - 16);
          for (const x of [
            left - 40,
            left,
            left + 25.5,
            px - width + 3,
            px + 15,
            bounds.right - width,
            bounds.right,
          ]) {
            for (const y of [
              top - 40,
              top,
              top + 20.5,
              py - height + 7,
              py + 15,
              bounds.bottom - height,
              bounds.bottom,
            ]) {
              const panel = { x, y, width, height };
              const { x: a, y: b, mirror } = placePanel(panel, bounds, stop);
              assert(
                a >= left && b >= top && a + width <= bounds.right && b + height <= bounds.bottom,
              );
              if (mirror) {
                assert(a <= px && b <= py && a + width >= stop.right && b + height >= stop.bottom);
                mirrors++;
              } else
                assert(a + width <= px || b + height <= py || a >= stop.right || b >= stop.bottom);
              const next = placePanel({ ...panel, x: a, y: b }, bounds, stop);
              assert.deepEqual(next, { x: a, y: b, mirror });
              pairs++;
            }
          }
        }
      }
    }
  }
  assert(mirrors > 0 && mirrors < pairs);
  t.diagnostic(pairs + " panel positions including " + mirrors + " mirrored stops");
});
