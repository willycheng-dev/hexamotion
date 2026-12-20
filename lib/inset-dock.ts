export type InsetCorner = { u: 0 | 1; v: 0 | 1 };

// Compare the last few samples, not the average speed over the drag. An
// intentional pause at the destination leaves the inset exactly where it is.
export function insetDock(
  place: { u: number; v: number },
  span: number,
  dx: number,
  dy: number,
  vx: number,
  vy: number,
): InsetCorner | undefined {
  const speed = Math.hypot(vx, vy);
  const threshold = Math.min(1100, Math.max(570, span * 1.45));
  if (Math.hypot(dx, dy) < 32 || speed < threshold) return;
  // A sideways flick should not jump diagonally because of slight finger drift.
  function side(v: number, location: number): 0 | 1 {
    return Math.abs(v) < speed * 0.32 ? (location < 0.5 ? 0 : 1) : v > 0 ? 1 : 0;
  }
  return { u: side(vx, place.u), v: side(vy, place.v) };
}

export function nextInsetCorner({ u, v }: { u: number; v: number }): InsetCorner {
  return { u: v < 0.5 ? 1 : 0, v: u < 0.5 ? 0 : 1 };
}
