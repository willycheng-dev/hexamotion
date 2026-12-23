/* Contextual toolbar container. A bar that changes width with the task follows
 * Motion Primitives "Toolbar Dynamic", measuring its content follows their
 * "Toolbar Expandable" (MIT, (c) 2024 ibelick); one anchored surface per task
 * follows Cult UI "Toolbar Expandable" and "Dynamic Island" (MIT, (c) 2023
 * Jordan-Gilliam). */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { animate } from "motion/mini";
import { spring as springEase } from "motion";
import { quietMotion } from "../../lib/render-profile";
import { spring } from "./motion";
import { usePresenceMotion } from "./presence";

export function MorphBar({
  context,
  label,
  children,
}: {
  context: string;
  label: string;
  children: ReactNode;
}) {
  const shell = useRef<HTMLDivElement>(null);
  const width = useRef(0);
  const last = useRef(context);
  useLayoutEffect(() => {
    const el = shell.current!;
    if (last.current === context) {
      width.current = el.offsetWidth;
      return;
    }
    last.current = context;
    const from = width.current;
    const live = el.querySelector<HTMLElement>('.morph-content[data-live="true"]');
    const edges = getComputedStyle(el);
    const target = Math.min(
      (live?.scrollWidth ?? 0) +
        parseFloat(edges.paddingLeft) +
        parseFloat(edges.paddingRight) +
        parseFloat(edges.borderLeftWidth) +
        parseFloat(edges.borderRightWidth),
      (el.offsetParent?.clientWidth ?? innerWidth) - 16,
    );
    width.current = target;
    if (!from || !live || quietMotion() || Math.abs(from - target) < 1) return;
    const run = animate(
      el,
      { width: [from + "px", target + "px"] },
      { ...spring.morph, type: springEase },
    );
    let live_ = true;
    void run.then(() => {
      if (live_) el.style.removeProperty("width");
    });
    return () => {
      live_ = false;
      width.current = el.offsetWidth;
      run.cancel();
      el.style.removeProperty("width");
    };
  }, [context]);
  return (
    <div
      className="view-toolbar morph-bar"
      role="toolbar"
      aria-label={label}
      data-context={context}
      ref={shell}
    >
      <AnimatePresence initial={false}>
        <Face key={context}>{children}</Face>
      </AnimatePresence>
    </div>
  );
}

/** One tool set. Its fade starts in the same commit as the width change, so a
 * busy GPU never shows a clipped label in between. */
function Face({ children }: { children: ReactNode }) {
  const own = useRef<HTMLDivElement>(null);
  const present = usePresenceMotion(own, {
    from: { translate: "0 6px" },
    to: { translate: "0 -4px" },
    // The first set of all is simply there.
    still: () => own.current!.parentElement!.childElementCount < 2,
  });
  return (
    <div className="morph-content" data-live={present} ref={own}>
      {children}
    </div>
  );
}
