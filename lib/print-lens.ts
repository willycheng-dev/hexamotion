import type { PerspectiveCamera } from "three";

// A rotated grid with all five x and y strata occupied. The final exposure
// is always centred so a paused WebGL back buffer is left exactly in place.
type Sample = readonly [number, number];
const five: readonly Sample[] = [
  [-0.4, -0.2],
  [0.4, 0.2],
  [-0.2, 0.4],
  [0.2, -0.4],
  [0, 0],
];
const three: readonly Sample[] = [
  [-0.306, 0.26],
  [0.306, -0.26],
  [0, 0],
];
const one: readonly Sample[] = [[0, 0]];

export function printPattern(tier: number, pixels: number) {
  // Do not promote the display tier or reserve a higher resolution MSAA
  // target for the print. The only scratch buffer is one SDR colour image.
  if (tier < 1 || pixels > 2700000) return one;
  return tier > 1 ? five : three;
}

/** Spatially integrate one frozen frame at its native print size. Subpixel
 * shifts apply only to geometry, never to the film typography or timeline.
 * Off-axis interactive cameras retain their existing crop and lens shift. */
export function exposeStill(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  tier: number,
  draw: () => void,
) {
  const w = canvas.width,
    h = canvas.height;
  const pattern = printPattern(tier, w * h);
  if (!w || !h || pattern.length === 1) {
    draw();
    return canvas;
  }
  const result = canvas.ownerDocument.createElement("canvas");
  result.width = w;
  result.height = h;
  const ctx = result.getContext("2d", { alpha: false });
  if (!ctx || ctx.isContextLost?.()) {
    draw();
    return canvas;
  }
  const p = camera.projectionMatrix;
  const projection = p.clone(),
    inverse = camera.projectionMatrixInverse.clone();
  try {
    for (let i = 0; i < pattern.length; i++) {
      const [x, y] = pattern[i];
      p.copy(projection);
      p.elements[8] += (2 * x) / w;
      p.elements[9] += (2 * y) / h;
      if (x || y) camera.projectionMatrixInverse.copy(p).invert();
      else camera.projectionMatrixInverse.copy(inverse);
      draw();
      // Average after the normal display transform. Native 1:1 copies,
      // without resizing, filtering or blending in time-adjacent poses.
      ctx.globalAlpha = 1 / (i + 1);
      ctx.drawImage(canvas, 0, 0);
    }
    // The centred exposure is already in the original canvas. A low-memory
    // device can lose its 2D buffer mid-composite without losing WebGL.
    return ctx.isContextLost?.() ? canvas : result;
  } finally {
    p.copy(projection);
    camera.projectionMatrixInverse.copy(inverse);
  }
}
