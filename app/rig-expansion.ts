import { useLayoutEffect, type RefObject } from "react";

/** Keep the original WebGL canvas in place while using a modal-sized surface.
 * A native child sheet or a portalled camera palette may still receive focus.
 */
export function useRigExpansion(
  enabled: boolean,
  stage: RefObject<HTMLElement | null>,
  active: boolean,
) {
  useLayoutEffect(() => {
    const rig = stage.current;
    if (!enabled || !active || !rig) return;
    const restore: HTMLElement[] = [];
    const prior = document.activeElement;
    const topbar = rig.closest(".station-app")?.querySelector<HTMLElement>(".station-topbar");
    function skip(e: Element | null | undefined) {
      if (e instanceof HTMLElement && !e.inert) {
        restore.push(e);
        e.inert = true;
      }
    }
    skip(topbar);
    for (
      let p: HTMLElement | null = rig;
      p && !p.classList.contains("studio");
      p = p.parentElement
    ) {
      for (const child of p.parentElement?.children ?? []) {
        if (child !== p && !child.matches("dialog,.toast,.console-fly")) skip(child);
      }
    }
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    const zoom = rig.querySelector<HTMLButtonElement>("[data-zoom-rig]");
    zoom?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = overflow;
      restore.forEach((e) => {
        e.inert = false;
      });
      if (!rig.isConnected) return;
      if (prior instanceof HTMLElement && prior !== document.body && prior.offsetWidth)
        prior.focus({ preventScroll: true });
      else zoom?.focus({ preventScroll: true });
    };
  }, [enabled, active, stage]);
}
