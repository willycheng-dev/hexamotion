type Box = Pick<DOMRectReadOnly, "top" | "bottom" | "left" | "right">;
type Panel = { x: number; y: number; width: number; height: number };

const clamp = (value: number, lo: number, hi: number) =>
  Math.min(Math.max(value, lo), Math.max(hi, lo));
/** A command must be fully visible. If a small translation can't avoid
 * the stop, cover the whole key and mirror it in the fixed panel header. */
export function placePanel(panel: Panel, bounds: Box, stop?: Box) {
  const { width: w, height: h } = panel;
  const fitX = (x: number) => clamp(x, bounds.left, bounds.right - w);
  const fitY = (y: number) => clamp(y, bounds.top, bounds.bottom - h);
  // Preserve a fractional viewport edge (e.g. during pinch zoom). Round
  // only inside the available interval so a second placement can't drift.
  const snap = (v: number, fit: (v: number) => number) =>
    fit(v + 0.5) !== v + 0.5 || fit(v - 0.5) !== v - 0.5 ? fit(v) : Math.round(v);
  const x = snap(panel.x, fitX),
    y = snap(panel.y, fitY);
  if (!stop || stop.top >= y + h || stop.bottom <= y || stop.left >= x + w || stop.right <= x)
    return { x, y, mirror: false };
  const gap = 7;
  // Keep the flyout near its trigger. Don't move over an unrelated
  // instrument on the opposite side of the workspace.
  const choices = [
    { x: Math.floor(stop.left - gap - w), y },
    { x: Math.ceil(stop.right + gap), y },
    { x, y: Math.ceil(stop.bottom + gap) },
    { x, y: Math.floor(stop.top - gap - h) },
  ]
    .map((a) => ({ ...a, shift: Math.abs(a.x - x) + Math.abs(a.y - y) }))
    .filter((a) => a.shift <= 88 && fitX(a.x) === a.x && fitY(a.y) === a.y)
    .sort((a, b) => a.shift - b.shift);
  if (choices.length) return { x: choices[0].x, y: choices[0].y, mirror: false };
  return {
    x: fitX(clamp(x, Math.ceil(stop.right + gap - w), Math.floor(stop.left - gap))),
    y: fitY(clamp(y, Math.ceil(stop.bottom + gap - h), Math.floor(stop.top - gap))),
    mirror: true,
  };
}
