/* A single surface that travels between the selected items of a control group.
 *
 * Interaction model after Animate UI "Highlight" (parent mode, one measured
 * highlight per container) and Motion Primitives "Animated Background" (one
 * shared background, MIT). Written for this project: it follows the ARIA state
 * already on the buttons, so it neither owns selection nor takes part in the
 * ten-times-a-second telemetry render. See docs/v9/08-third-party-licenses.md. */
import { memo, useLayoutEffect, useRef } from "react";
import { animate } from "motion/mini";
import { spring as springEase } from "motion";
import { quietMotion } from "../../lib/render-profile";
import { spring } from "./motion";

const selected = ':is([aria-pressed="true"],[aria-current="page"],[aria-selected="true"])';
type Box = { x: number; y: number; w: number; h: number };
const near = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) < 0.5;

/** Place last inside a positioned container. `item` names the element to back
 * when it is not the pressed control itself (a whole row, for instance). */
export const Glide = memo(function Glide({ item = selected }: { item?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const mark = ref.current!;
    const group = mark.parentElement!;
    let at: Box | null = null;
    let run: ReturnType<typeof animate> | undefined;
    let current: HTMLElement | null = null;
    group.dataset.glide = "true";
    // Inline styles always hold the destination, so a run is cancelled, never
    // stopped: stop() writes the current frame back and throws once hidden.
    const place = (box: Box) => {
      mark.style.transform = "translate(" + box.x + "px," + box.y + "px)";
      mark.style.width = box.w + "px";
      mark.style.height = box.h + "px";
    };
    function follow(travel: boolean) {
      const next = Array.from(group.querySelectorAll<HTMLElement>(item)).find(
        (el) => el.offsetWidth,
      );
      if (!next) {
        run?.cancel();
        mark.dataset.on = "false";
        at = current = null;
        return;
      }
      // Layout offsets ignore the press scale of the button being measured.
      let x = next.offsetLeft,
        y = next.offsetTop;
      for (
        let p = next.offsetParent as HTMLElement | null;
        p && p !== group && group.contains(p);
        p = p.offsetParent as HTMLElement | null
      ) {
        x += p.offsetLeft;
        y += p.offsetTop;
      }
      const box = { x, y, w: next.offsetWidth, h: next.offsetHeight };
      if (at && near(at, box)) return;
      const moved = current !== next;
      current = next;
      if (!at || !travel || !moved || quietMotion()) {
        run?.cancel();
        run = undefined;
        place(box);
      } else {
        // Retarget from the presented frame, so a rapid reversal never jumps.
        const seen = getComputedStyle(mark);
        const from = {
          transform: seen.transform,
          width: seen.width,
          height: seen.height,
        };
        run?.cancel();
        place(box);
        run = animate(
          mark,
          {
            transform: [from.transform, "translate(" + box.x + "px," + box.y + "px)"],
            width: [from.width, box.w + "px"],
            height: [from.height, box.h + "px"],
          },
          { ...spring.precise, type: springEase },
        );
      }
      at = box;
      mark.dataset.on = "true";
    }
    follow(false);
    const state = new MutationObserver(() => follow(true));
    state.observe(group, {
      subtree: true,
      childList: true,
      attributeFilter: ["aria-pressed", "aria-current", "aria-selected", "data-preview"],
    });
    const size = new ResizeObserver(() => follow(false));
    size.observe(group);
    return () => {
      state.disconnect();
      size.disconnect();
      run?.cancel();
      delete group.dataset.glide;
    };
  }, [item]);
  return <span ref={ref} className="glide" data-on="false" aria-hidden="true" />;
});
