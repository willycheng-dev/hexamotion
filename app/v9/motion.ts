/** V9 motion tokens. One value per role, shared by Motion, WAAPI and (as custom
 * properties in tokens.css) CSS. Simulation time never reads any of these. */
export const spring = {
  /** Indicators and thumbs: quick, critically damped, no overshoot. */
  precise: { type: "spring", stiffness: 520, damping: 44 },
  /** Panels and popovers answering a press. About 2% past, then still. */
  responsive: { type: "spring", stiffness: 420, damping: 34 },
  /** Small confirmations. The only role allowed a visible overshoot. */
  subtle: { type: "spring", stiffness: 500, damping: 26 },
  /** A container changing size around new content. */
  morph: { type: "spring", stiffness: 380, damping: 38 },
} as const;
export type SpringToken = (typeof spring)[keyof typeof spring];

export const ease = {
  out: [0.17, 0.86, 0.25, 1],
  smooth: [0.32, 0.72, 0, 1],
  leave: [0.4, 0, 1, 1],
} as const;

export const tween = {
  selection: { duration: 0.2, ease: ease.out },
  leave: { duration: 0.12, ease: ease.leave },
  cinematic: { duration: 0.46, ease: ease.smooth },
} as const;

export const bezier = (points: readonly number[]) => "cubic-bezier(" + points.join(",") + ")";
