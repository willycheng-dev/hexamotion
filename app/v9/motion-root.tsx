import type { ReactNode } from "react";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { tween } from "./motion";

/** One feature set and one reduced-motion policy for every `m` element.
 * "user" keeps opacity changes and drops transforms when the OS asks for less. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={tween.panel}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
