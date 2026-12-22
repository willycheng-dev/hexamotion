/* Contextual toolbar container. The measured-width technique follows Motion
 * Primitives "Toolbar Dynamic" (MIT, (c) 2024 ibelick); the anchored, one
 * surface per task idea follows Cult UI "Toolbar Expandable" and "Dynamic
 * Island" (MIT, (c) 2023 Jordan-Gilliam). */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { animate } from "motion/mini";
import { spring as springEase } from "motion";
import { quietMotion } from "../../lib/render-profile";
import { spring, tween } from "./motion";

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
      run.stop();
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
      <AnimatePresence initial={false} mode="popLayout">
        <m.div
          key={context}
          className="morph-content"
          data-live="true"
          initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -4, transition: tween.leave }}
          transition={tween.selection}
        >
          {children}
        </m.div>
      </AnimatePresence>
    </div>
  );
}
