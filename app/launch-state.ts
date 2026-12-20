type LaunchState = "ready" | "webgl-unavailable" | "scene-error";
type Phase = "physics" | "rig" | "scene" | "frame";

// Report only work actually reached. Asset discovery may add more files while
// a glTF is loading, so show counts instead of a fictitious percent.
export function launchPhase(phase: Phase, done = 0, total = 0) {
  const preview = document.getElementById("launch-preview");
  if (!preview || preview.hidden || preview.dataset.state !== "loading") return;
  preview.dataset.phase = phase;
  const count = preview.querySelector<HTMLElement>(".launch-assets");
  if (count) count.textContent = total ? " " + done + " / " + total : "";
}

export function launchFailure(message: string) {
  return /WebGL|graphics context/i.test(message) ? "webgl-unavailable" : "scene-error";
}

// The app is measured behind the launch view, but is not focusable until
// its initial workspace is ready. A reference route never requires a GPU.
export function settleLaunchPreview(state: LaunchState, entryFailure = false) {
  const preview = document.getElementById("launch-preview");
  const root = document.getElementById("root");
  if (!preview || !root || (preview.hidden && !entryFailure)) return;
  if (state !== "ready") {
    if (entryFailure && preview.hidden) {
      preview.hidden = false;
      root.setAttribute("inert", "");
    }
    preview.dataset.state = state;
    return;
  }
  const hadFocus = preview.contains(document.activeElement);
  preview.dataset.state = state;
  preview.hidden = true;
  root.removeAttribute("inert");
  if (hadFocus) root.querySelector<HTMLElement>("a[href], button:not([disabled])")?.focus();
}

/** A module, asset queue or even a shader promise can finish before the first
 * back-buffer submission. Keep the visible plate and inert root together
 * until every surface needed by the current route has actually drawn. */
export function revealAfterDraw(hasFrame: () => boolean, afterReveal?: () => void) {
  const plate = document.getElementById("launch-preview");
  let frame = 0;
  const check = () => {
    if (!plate || plate.hidden) {
      afterReveal?.();
      return;
    }
    if (plate.dataset.state !== "loading") return;
    if (!hasFrame()) {
      frame = requestAnimationFrame(check);
      return;
    }
    settleLaunchPreview("ready");
    afterReveal?.();
  };
  check();
  return () => cancelAnimationFrame(frame);
}
