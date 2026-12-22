/* Contextual toolbar container. The measured-width technique follows Motion
 * Primitives "Toolbar Dynamic" (MIT, (c) 2024 ibelick); the anchored, one
 * surface per task idea follows Cult UI "Toolbar Expandable" and "Dynamic
 * Island" (MIT, (c) 2023 Jordan-Gilliam). */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, usePresence } from "motion/react";
import { animate } from "motion/mini";
import { spring as springEase } from "motion";
import { quietMotion } from "../../lib/render-profile";
import { bezier, spring, tween } from "./motion";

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
      <AnimatePresence initial={false}>
        <Face key={context}>{children}</Face>
      </AnimatePresence>
    </div>
  );
}

/** One tool set. Its fade starts in the same commit as the width change, not a
 * few frames later, so a busy GPU never shows a clipped label in between. */
function Face({ children }: { children: ReactNode }) {
  const own = useRef<HTMLDivElement>(null);
  const [present, remove] = usePresence();
  // Telemetry renders the parent ten times a second and renews this callback.
  const leave = useRef(remove);
  leave.current = remove;
  const settled = useRef(false);
  useLayoutEffect(() => {
    const el = own.current!;
    const first = !settled.current;
    settled.current = true;
    if (present) {
      // The first set of all is simply there.
      if (!first || el.parentElement!.childElementCount < 2 || quietMotion()) return;
      const run = el.animate(
        { opacity: [0, 1], transform: ["translateY(6px)", "none"] },
        { duration: tween.selection.duration * 1000, easing: bezier(tween.selection.ease) },
      );
      return () => run.cancel();
    }
    if (quietMotion()) {
      leave.current?.();
      return;
    }
    const run = el.animate(
      { opacity: [+getComputedStyle(el).opacity, 0], transform: ["none", "translateY(-4px)"] },
      {
        duration: tween.leave.duration * 1000,
        easing: bezier(tween.leave.ease),
        fill: "forwards",
      },
    );
    run.onfinish = () => leave.current?.();
    return () => run.cancel();
  }, [present]);
  return (
    <div className="morph-content" data-live={present} ref={own}>
      {children}
    </div>
  );
}
