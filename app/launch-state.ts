type LaunchState = "ready" | "webgl-unavailable" | "scene-error";

// The static preview intentionally lives outside React. The app remains laid out
// under it so both canvases can render their first frame, but it is not focusable.
export function settleLaunchPreview(state: LaunchState) {
  const preview = document.getElementById("launch-preview");
  if (!preview || preview.hidden) return;
  preview.dataset.state = state;
  if (state === "ready") {
    const hadFocus = preview.contains(document.activeElement);
    const root = document.getElementById("root");
    preview.hidden = true;
    root?.removeAttribute("inert");
    if (hadFocus) root?.querySelector<HTMLElement>("a[href], button:not([disabled])")?.focus();
  }
}
