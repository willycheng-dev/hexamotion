import { test } from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera } from "three";
import { exposeStill, printPattern } from "../lib/print-lens";

// Verify sensor rays independently of browser colour conversion. A sub-frustum
// and a shifted film plane catch accidental updateProjectionMatrix() resets.
function camera() {
  const c = new PerspectiveCamera(39, 0.75, 0.031, 370);
  c.zoom = 1.81;
  c.filmOffset = -3.62;
  c.setViewOffset(1457, 959, 137, 480, 614, 412);
  c.updateProjectionMatrix();
  return c;
}
function sensor(w: number, h: number, fail = "") {
  const weights: number[] = [];
  let canvases = 0;
  const ctx = {
    globalAlpha: 1,
    isContextLost: () => fail === "initial" || (fail === "during" && weights.length > 0),
    drawImage(image: HTMLCanvasElement, x: number, y: number) {
      assert.equal(image, input);
      assert.deepEqual([x, y], [0, 0]);
      if (fail === "copy") throw Error("copy interrupted");
      weights.push(ctx.globalAlpha);
    },
  };
  const output = {
    width: 0,
    height: 0,
    getContext: (type: string) => {
      assert.equal(type, "2d");
      return fail === "unavailable" ? null : ctx;
    },
  } as unknown as HTMLCanvasElement;
  const ownerDocument = {
    createElement: (tag: string) => {
      assert.equal(tag, "canvas");
      canvases++;
      return output;
    },
  };
  const input = { width: w, height: h, ownerDocument } as unknown as HTMLCanvasElement;
  return { input, output, weights, allocations: () => canvases };
}
test("Still exposure preserves a cropped and off-axis camera, including its inverse", () => {
  for (const [w, h] of [
    [1920, 1080],
    [1080, 1920],
    [1379, 1379],
    [1800, 1500],
    [653, 280],
    [33, 129],
  ]) {
    for (const tier of [0, 1, 2]) {
      const c = camera();
      const before = c.projectionMatrix.clone(),
        inverse = c.projectionMatrixInverse.clone();
      const im = sensor(w, h);
      const pattern = printPattern(tier, w * h);
      const seen: number[][] = [];
      const image = exposeStill(c, im.input, tier, () => {
        const p = c.projectionMatrix;
        assert(c.projectionMatrixInverse.equals(p.clone().invert()));
        const x = ((p.elements[8] - before.elements[8]) * w) / 2;
        const y = ((p.elements[9] - before.elements[9]) * h) / 2;
        for (let i = 0; i < 16; i++)
          if (i !== 8 && i !== 9) assert.equal(p.elements[i], before.elements[i]);
        assert(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5);
        seen.push([x, y]);
      });
      assert(c.projectionMatrix.equals(before));
      assert(c.projectionMatrixInverse.equals(inverse));
      assert.equal(image, tier > 0 ? im.output : im.input);
      assert.equal(im.allocations(), tier ? 1 : 0);
      assert.equal(image.width, w);
      assert.equal(image.height, h);
      assert.equal(seen.length, [1, 3, 5][tier]);
      assert.deepEqual(seen.at(-1), [0, 0]);
      assert.equal(pattern.length, seen.length);
      for (const axis of [0, 1]) {
        const coords = seen.map((v) => v[axis]);
        assert.equal(new Set(coords).size, seen.length);
        assert(Math.abs(coords.reduce((sum, x) => sum + x)) < 1e-10);
      }
      assert.deepEqual(im.weights, tier ? seen.map((_, i) => 1 / (i + 1)) : []);
    }
  }
});
test("No scratch image for economy or a large sensor, retain central sample when the 2D buffer is lost", () => {
  for (const [w, h, tier, reason, n] of [
    [280, 553, 0, "", 1],
    [1801, 1500, 2, "", 1],
    [3600, 750, 2, "unavailable", 1],
    [1920, 1080, 1, "initial", 1],
    [1080, 1920, 2, "during", 5],
    [0, 0, 2, "", 1],
  ] as const) {
    const c = camera(),
      p = c.projectionMatrix.clone();
    const { input, allocations } = sensor(w, h, reason);
    let calls = 0;
    assert.equal(
      exposeStill(c, input, tier, () => {
        if (++calls === n) assert(c.projectionMatrix.equals(p));
      }),
      input,
    );
    assert.equal(calls, n);
    assert.equal(allocations(), reason ? 1 : 0);
  }
});
test("Failed drawing and failed copying restore both matrices without swallowing the error", () => {
  for (const at of [1, 2, 3, 4, 5, "copy"] as const) {
    const c = camera(),
      p = c.projectionMatrix.clone(),
      q = c.projectionMatrixInverse.clone();
    const { input } = sensor(773, 1175, at === "copy" ? at : "");
    let calls = 0;
    assert.throws(
      () =>
        exposeStill(c, input, 2, () => {
          if (++calls === at) throw Error("draw interrupted");
        }),
      /interrupted/,
    );
    assert(c.projectionMatrix.equals(p));
    assert(c.projectionMatrixInverse.equals(q));
  }
});
