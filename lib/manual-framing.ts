/** Upright HX-06 projected at its calibrated oblique lens.
 * Values are offsets from the optical axis per pixel of sensor height at
 * 36.6°. They enclose the plinth feet and the tilted startup inspection
 * stroke. See visual-qa/clearance.cjs for the independent mesh projection. */
const platen = { above: 0.378, side: 0.316 };
const base = { below: 0.411, side: 0.4 };
interface Inset {
  /** Intrusion from the nearest edge into the field of view. */
  depth: number;
  /** Horizontal distance to the principal point. Zero for centred strips. */
  lateral: number;
}
export function manualFraming(w: number, h: number, ceiling: Inset[], foot: Inset[]) {
  const max = Math.min(h, w / 1.12);
  const air = h < 250 ? 8 : h < 400 ? 10 : 12;
  const min = air + 2;
  const reserve = (at: Inset[], side: number, s: number) => {
    let space = min;
    for (const { lateral, depth } of at)
      if (lateral < s * side + air) space = Math.max(space, depth + air);
    return space;
  };
  const limits = (s: number) => ({
    minShift: reserve(foot, base.side, s) + base.below * s - h / 2,
    maxShift: h / 2 - reserve(ceiling, platen.side, s) - platen.above * s,
  });
  // Each inset can clear the mechanism either laterally or vertically.
  // Fit once on layout change; never pump the zoom as the platform moves.
  let low = 0,
    high = max;
  for (let i = 0; i < 16; i++) {
    const candidate = i ? (low + high) / 2 : max;
    const { minShift, maxShift } = limits(candidate);
    if (minShift <= maxShift) {
      low = candidate;
      if (!i) break;
    } else high = candidate;
  }
  if (low < 1) return { scale: 1, shift: 0 };
  const { minShift, maxShift } = limits(low);
  return {
    scale: h / low,
    shift: Math.max(minShift, Math.min(maxShift, Math.min(16, h * 0.026))),
  };
}

/** Viewport-local layout coordinates, not the transformed screen rectangles
 * of a workspace in mid-transition. Only the free-control camera is framed. */
export function measureManualFrame(stage: HTMLElement, w: number, h: number) {
  const upper: Inset[] = [],
    lower: Inset[] = [];
  function corner(selector: string, fromTop: boolean) {
    const el = stage.querySelector<HTMLElement>(selector);
    if (!el?.offsetHeight || !el.offsetWidth) return;
    const lateral = Math.max(0, w / 2 - el.offsetLeft - el.offsetWidth, el.offsetLeft - w / 2);
    const depth = fromTop ? el.offsetHeight + el.offsetTop : h - el.offsetTop;
    if (depth < h * 0.6) (fromTop ? upper : lower).push({ depth, lateral });
  }
  // The floating input switch is centred by a transform at larger sizes,
  // and moves temporarily during inspection. Reserve its normal home.
  const mode = stage.querySelector<HTMLElement>(".feed-selector");
  if (mode?.offsetHeight) {
    const y = mode.offsetTop;
    const centred = mode.offsetLeft >= w / 2 - 1;
    upper.push({
      depth: mode.offsetHeight + (y > h / 2 ? 12 : y),
      lateral: centred ? 0 : Math.max(0, w / 2 - mode.offsetLeft - mode.offsetWidth),
    });
  }
  corner(".model-id", true);
  corner(".axis", false);
  const tools = stage.querySelector<HTMLElement>(".rig-tools");
  const meter = tools?.querySelector<HTMLElement>(".open-meter");
  if (tools && meter?.offsetHeight) {
    upper.push({
      lateral: Math.max(0, w / 2 - meter.offsetWidth - 16),
      depth: tools.offsetTop + meter.offsetHeight,
    });
  }
  const bar = stage.querySelector<HTMLElement>(".view-toolbar");
  if (bar?.offsetHeight) lower.push({ lateral: 0, depth: h - bar.offsetTop });
  return manualFraming(w, h, upper, lower);
}
