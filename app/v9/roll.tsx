import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { tween } from "./motion";

/** A short label or index changing after a choice. Never for live telemetry:
 * measured values must be printed as sampled. */
export function Roll({ value, direction = 1 }: { value: string; direction?: number }) {
  return (
    <span className="roll">
      <AnimatePresence initial={false} mode="popLayout" custom={direction}>
        <m.span
          key={value}
          initial={{ opacity: 0, y: 9 * direction }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -9 * direction, transition: tween.leave }}
          transition={tween.selection}
        >
          {value}
        </m.span>
      </AnimatePresence>
    </span>
  );
}
