import { useLayoutEffect, useRef, type RefObject } from "react";
import type { LabScene } from "../lib/scene";

type Props = {
  rig: LabScene;
  publish: RefObject<(() => void) | null>;
  height: string;
  length: string;
  inspect: (plate: boolean) => void;
};

// Update the two leaders with the same projection that was just rendered.
// Numeric readouts still use the slower panel clock. No per-frame layout reads
// or React state updates are required, including during camera interpolation.
export function RigCallouts({ rig, publish, height, length, inspect }: Props) {
  const plate = useRef<HTMLDivElement>(null);
  const leg = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const deck = plate.current!,
      cylinder = leg.current!;
    let width = 0,
      depth = 0;
    const last = new WeakMap<HTMLDivElement, string>();
    function place(el: HTMLDivElement, part: "plate" | "actuator") {
      if (width < 800 || depth < 225) {
        if (!el.hidden) el.hidden = true;
        return;
      }
      const moving = part === "plate";
      const { x, y } = rig.projectAnchor(part);
      const span = moving ? 0.745 - x : x - 0.245;
      const h = y * depth;
      // Leads change sides vertically near the upper instruments. The plate
      // follows its threaded port and the motor lead always measures A04.
      const below = h < 130 || (!moving && y < 0.56);
      const fits =
        span >= 0.036 && span <= 0.345 && h >= 65 && h < depth - (below ? 119 : 66) && y < 0.9;
      if (el.hidden === fits) el.hidden = !fits;
      if (!fits) return;
      const shift = "translate(" + (x * width).toFixed(2) + "px," + h.toFixed(2) + "px)";
      const ruler = (span * width).toFixed(2) + "px";
      const mark = shift + ruler + below;
      // A CSS transform readback uses browser-specific rounding. Compare
      // computed coordinates instead so a stationary rig stays idle.
      if (last.get(el) === mark) return;
      last.set(el, mark);
      el.style.transform = shift;
      if (el.dataset.below !== String(below)) el.dataset.below = String(below);
      el.style.setProperty("--leader", ruler);
    }
    function update() {
      place(deck, "plate");
      place(cylinder, "actuator");
    }
    const observer = new ResizeObserver(([{ contentRect }]) => {
      width = contentRect.width;
      depth = contentRect.height;
      update();
    });
    observer.observe(rig.container);
    publish.current = update;
    return () => {
      publish.current = null;
      observer.disconnect();
    };
  }, [rig, publish]);

  return (
    <>
      <div ref={plate} className="machine-tag plate" hidden>
        <i />
        <button type="button" onClick={() => inspect(true)}>
          <small>MOVING PLATE</small>
          <b>
            載台高度 <em>{height} mm</em>
          </b>
        </button>
      </div>
      <div ref={leg} className="machine-tag actuator" hidden>
        <i />
        <button type="button" onClick={() => inspect(false)}>
          <small>LINEAR ACTUATOR</small>
          <b>
            A04 腿長 <em>{length} mm</em>
          </b>
        </button>
      </div>
    </>
  );
}
