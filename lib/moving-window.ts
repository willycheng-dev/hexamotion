/**
 * One short-lived optical gate for each canvas during a change of layout.
 * The two renderers share the eased window geometry, never pixel readbacks.
 * The gate's aspect is what the operator actually sees. A stable backing store
 * avoids reallocating depth, reflection and multisample targets every frame.
 */
export interface MovingWindow {
  width: number;
  height: number;
  offset: number;
  bufferWidth: number;
  bufferHeight: number;
}
const screens = new WeakMap<HTMLElement, MovingWindow>();
export function movingWindow(host: HTMLElement) {
  return screens.get(host);
}
export function followWindow(host: HTMLElement, gate: MovingWindow) {
  screens.set(host, gate);
  return () => {
    if (screens.get(host) === gate) screens.delete(host);
  };
}

export function springTravel(time: number) {
  if (time <= 0) return 0;
  if (time >= 1) return 1;
  const k = 6.35;
  return (1 - (1 + k * time) * Math.exp(-k * time)) / (1 - (1 + k) * Math.exp(-k));
}
