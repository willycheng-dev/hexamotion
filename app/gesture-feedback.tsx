import { memo } from "react";
import { APPLICATIONS } from "../lib/applications";
import { type SceneCommand, type GesturePoint } from "../lib/world-gesture";
import type { WorldId } from "../lib/worlds/types";

const percent = (v: number) => (Math.round(v * 100) > 0 ? "+" : "") + Math.round(v * 100) + "%";

// The marks encode commanded motion, never measured pose. Angles on the small
// icons are deliberately exaggerated so the direction remains readable at 1x.
function SymbolMark({ id, value: { x, y } }: { id: WorldId; value: SceneCommand }) {
  const rotate = (n: number) => "rotate(" + n + ")";
  if (id === "flight" || id === "rail")
    return (
      <g transform={rotate(x * 36)}>
        <path d={"M-16 0H-6L0 " + (-5 - 4 * y) + " 6 0H16 M0 0v6"} />
        <path className="ice" d={"M-12 " + (8 - y * 6) + "h24"} />
      </g>
    );
  if (id === "driving")
    return (
      <g transform={rotate(110 * x)}>
        <circle r="13" />
        <path d="M-13 -1H13 M0 0V13" />
        <path className="ice" d="M0 -17v6" />
      </g>
    );
  if (id === "marine" || id === "seismic" || id === "balance") {
    const deg = id === "marine" ? 41.25 : id === "seismic" ? 90 : 60;
    return (
      <g transform={rotate(deg * x)}>
        <path d={"M0 8V" + (-10 - 6 * y)} />
        <path d="M-5 0l5 -5 5 5" transform={"translate(0 " + (-8 - 6 * y) + ")"} />
        <path className="ice" d={id === "marine" ? "M-13 10q3 -4 7 0t7 0t7 0t6 0" : "M-12 12H12"} />
      </g>
    );
  }
  if (id === "optics" || id === "docking" || id === "photonics")
    return (
      <g>
        <path d="M-16 0h8M8 0h8M0 -16v8M0 8v8" />
        <circle className="ice" r="4" cx={x * 10} cy={-y * 10} />
      </g>
    );
  if (id === "camera" || id === "machining")
    return (
      <g>
        <circle r={10 + 4 * y} />
        <path className="ice" transform={rotate(135 * x)} d="M0 -16v9M-4 -16h8" />
      </g>
    );
  if (id === "cinema")
    return (
      <g>
        <path d="M-12 -10v20l16 -10Z" />
        <path className="ice" d="M7 -10v20l9 -10Z" />
      </g>
    );
  return (
    <path
      d={Array.from(
        { length: 28 },
        (_, i) => (i ? "L" : "M") + (i - 14) + " " + Math.sin(i * (0.46 + x * 0.2)) * (9 - y * 5),
      ).join(" ")}
    />
  );
}
export const GestureFeedback = memo(function GestureFeedback({
  id,
  value,
}: {
  id: WorldId;
  value: SceneCommand;
}) {
  const labels = APPLICATIONS.find((a) => a.id === id)!.axes;
  return (
    <>
      <svg
        className="world-gesture-trace"
        width="100%"
        height="100%"
        aria-hidden="true"
        focusable="false"
        pointerEvents="none"
      >
        <line className="world-gesture-chord" visibility="hidden" />
        {[0, 1].map((i) => (
          <g key={i}>
            <path className="world-gesture-path" />
            <g className="touch-probe" visibility="hidden">
              <g className="probe-ring">
                <circle className="world-gesture-point" r="21" />
                <circle
                  className="probe-dashes"
                  r="27"
                  strokeDasharray="1 6.069"
                  transform={"rotate(" + value.x * 75 + ")"}
                />
                <circle
                  className="probe-strength"
                  r="25"
                  pathLength="100"
                  strokeDasharray={50 + value.y * 43 + " 100"}
                  transform="rotate(-90)"
                />
                <g className="probe-mark">
                  <SymbolMark id={id} value={value} />
                </g>
              </g>
            </g>
          </g>
        ))}
      </svg>
      <div className="gesture-values" aria-hidden="true">
        <svg className="probe-mark" width="23" height="23" viewBox="-20 -20 40 40">
          <SymbolMark id={id} value={value} />
        </svg>
        <span>
          {labels[0]} <b>{percent(value.x)}</b>
        </span>
        <i />
        <span>
          {labels[1]} <b>{percent(value.y)}</b>
        </span>
      </div>
    </>
  );
});

// Rounded interpolation uses only previously observed points. The newest
// segment ends at the live touch location, without smoothing the controls.
export function strokePath(points: GesturePoint[], last: GesturePoint) {
  if (points.length < 2) return "";
  const f = (n: number) => n.toFixed(1);
  let d = "M" + f(points[0].x) + " " + f(points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1];
    d += "Q" + f(a.x) + " " + f(a.y) + " " + f((a.x + b.x) * 0.5) + " " + f((a.y + b.y) * 0.5);
  }
  return d + "L" + f(last.x) + " " + f(last.y);
}
