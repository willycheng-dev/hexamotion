import { useRef } from "react";
import { AnimatePresence } from "motion/react";
import { usePresenceMotion } from "./presence";

/** A short label or index changing after a choice. Never for live telemetry:
 * measured values must be printed as sampled. */
export function Roll({ value }: { value: string }) {
  return (
    <span className="roll">
      <AnimatePresence initial={false}>
        <Face key={value} value={value} />
      </AnimatePresence>
    </span>
  );
}

function Face({ value }: { value: string }) {
  const own = useRef<HTMLSpanElement>(null);
  const present = usePresenceMotion(own, {
    from: { translate: "0 9px" },
    to: { translate: "0 -9px" },
    still: () => own.current!.parentElement!.childElementCount < 2,
  });
  return (
    <span ref={own} data-live={present} aria-hidden={!present}>
      {value}
    </span>
  );
}
