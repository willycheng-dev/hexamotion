import { useLayoutEffect, useRef, type RefObject } from "react";
import { usePresence } from "motion/react";
import { spring as generator } from "motion";
import { quietMotion } from "../../lib/render-profile";
import { bezier, tween, type SpringToken } from "./motion";

type Frame = { scale?: string; translate?: string };

/** The browser's own form of a spring token, for element.animate(). */
const compiled = new Map<SpringToken, KeyframeAnimationOptions>();
export function springTiming(token: SpringToken): KeyframeAnimationOptions {
  let timing = compiled.get(token);
  if (!timing) {
    const { stiffness, damping } = token;
    const text = generator({ keyframes: [0, 1], stiffness, damping }).toString();
    const [, duration, easing] = /^(\d+)ms (.+)$/.exec(text)!;
    timing = { duration: Number(duration), easing };
    compiled.set(token, timing);
  }
  return timing;
}

/** Enter and leave for a child of AnimatePresence. Runs on the compositor from
 * the commit that caused it, so a slow 3D frame cannot leave it half drawn, and
 * a reversal continues from the opacity already on screen. */
export function usePresenceMotion(
  ref: RefObject<HTMLElement | null>,
  move: { from: Frame; to: Frame; spring?: SpringToken; still?: () => boolean },
) {
  const [present, remove] = usePresence();
  // Telemetry renders the parent ten times a second and renews both of these.
  const leave = useRef(remove);
  leave.current = remove;
  const now = useRef(move);
  now.current = move;
  const shown = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const { from, to, spring, still } = now.current;
    const start = shown.current;
    if (present && start === null && still?.()) {
      shown.current = 1;
      return;
    }
    if (quietMotion()) {
      shown.current = present ? 1 : 0;
      if (!present) leave.current?.();
      return;
    }
    const pace = present ? tween.selection : tween.leave;
    const fade = el.animate(
      { opacity: [start ?? 0, present ? 1 : 0] },
      { duration: pace.duration * 1000, easing: bezier(pace.ease), fill: "both" },
    );
    const rest = { scale: "1", translate: "0 0" };
    const travel = el.animate(present ? [{ ...rest, ...from }, rest] : [rest, { ...rest, ...to }], {
      ...(present && spring
        ? springTiming(spring)
        : { duration: pace.duration * 1000, easing: bezier(pace.ease) }),
      fill: present ? "none" : "both",
    });
    fade.onfinish = () => {
      shown.current = present ? 1 : 0;
      if (present) fade.cancel();
      else leave.current?.();
    };
    return () => {
      if (fade.playState === "running") shown.current = +getComputedStyle(el).opacity;
      fade.cancel();
      travel.cancel();
    };
  }, [present, ref]);
  return present;
}
