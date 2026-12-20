import assert from "node:assert/strict";
import { manualFraming } from "../lib/manual-framing";

const sample = [
  // Desktop strip, landscape split, portrait stack and narrow side icons.
  [1010, 533, 54, 0, 58],
  [444, 282, 51, 26, 0],
  [370, 355, 51, 0, 0],
  [244, 195, 90, 66, 0],
  [168, 194, 90, 30, 0],
  [931, 729, 54, 0, 58],
] as const;
let checked = 0;
function check(w: number, h: number, depth: number, lateral: number, toolbar: number) {
  const choice = manualFraming(
    w,
    h,
    [{ depth, lateral }],
    toolbar ? [{ depth: toolbar, lateral: 0 }] : [],
  );
  const lens = h / choice.scale;
  const center = h / 2 - choice.shift;
  const lo = center - 0.378 * lens;
  const hi = center + 0.411 * lens;
  const margin = h < 250 ? 8 : h < 400 ? 10 : 12;
  const room = lo - depth;
  const side = lateral - lens * 0.316;
  assert(Number.isFinite(choice.scale) && Number.isFinite(choice.shift));
  assert(lens <= Math.min(h, w / 1.12) + 1e-6);
  assert(lo >= margin - 1e-6 && hi <= h - toolbar - margin + 1e-6);
  assert(Math.max(room, side) >= margin - 1e-6);
  assert(lens > 0.5 * Math.min(h, w / 1.12));
  checked++;
}
for (const [w, h, depth, lateral, toolbar] of sample) check(w, h, depth, lateral, toolbar);
for (let w = 250; w <= 1500; w += 7)
  for (let h = 166; h <= 1100; h += 13) {
    const compact = h < 235 && w <= 385;
    const depth = compact ? 89 : 52;
    const lateral = w > 625 && h > 500 ? 0 : Math.max(0, w / 2 - (compact ? 53 : 198));
    check(w, h, depth, lateral, h < 360 ? 0 : 58);
  }
console.log(checked, "lens fit and safety margins checked");
