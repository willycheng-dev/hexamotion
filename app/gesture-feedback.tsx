import { memo, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { APPLICATIONS } from "../lib/applications";
import { WorldGesture, type SceneCommand, type GesturePoint } from "../lib/world-gesture";
import type { WorldId } from "../lib/worlds/types";
import { minimalMotion } from "./direct-motion";
import { worldGuides } from "./world-cue";

const percent = (v: number) => (Math.round(v * 100) > 0 ? "+" : "") + Math.round(v * 100) + "%";
const percentText = (id: WorldId, v: SceneCommand) => {
  const labels = APPLICATIONS.find((a) => a.id === id)!.axes;
  return [labels[0] + " " + percent(v.x), labels[1] + " " + percent(v.y)];
};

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

function example(id: WorldId, pair: boolean, t: number): GesturePoint[] {
  const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, p)));
  const drag = ease((t - 0.07) * 2.6),
    second = ease((t - 0.51) * 2.65);
  const precision = ["optics", "docking", "photonics"].includes(id);
  const yoke = ["flight", "driving", "rail"].includes(id);
  const spread = ["marine", "seismic", "balance", "camera"].includes(id);
  const sign = id === "flight" ? 1 : -1;
  if (!pair) {
    if (id === "marine" || id === "seismic" || id === "balance") {
      const angle = 0.48 * drag,
        radius = 0.66 * 63 + 19 * second;
      return [{ x: 128 + radius * Math.sin(angle), y: 106 - radius * Math.cos(angle) }];
    }
    return [{ x: 110 + 66 * drag, y: 60 + 29 * sign * second }];
  }
  const rotation = yoke || spread ? 0.55 * drag : 0;
  const distance = precision || yoke ? 44 : 38 + 25 * second;
  const x = precision || (!spread && !yoke) ? 114 + 60 * drag : 146;
  // Center the whole pitch stroke so both 14 px contact rings stay inside
  // the 110 px viewBox, even at the peak rotation of the yoke.
  const y = yoke ? 55 + sign * (26 * second - 13) : precision ? 57 - 26 * second : 55;
  return [-1, 1].map((s) => ({
    x: x + s * Math.cos(rotation) * distance,
    y: y + s * Math.sin(rotation) * distance,
  }));
}

// Rehearse both phases through the real gesture integrator in an isolated
// instance. A guide never moves the active rig or starts audio.
export const GestureLesson = memo(function GestureLesson({ id }: { id: WorldId }) {
  const [pair, setPair] = useState(false);
  const [revision, repeat] = useState(0);
  const [playing, setPlaying] = useState(() => !minimalMotion());
  const [progress, seek] = useState(() => (minimalMotion() ? 1 : 0));
  const elapsed = useRef(progress);
  const svg = useRef<SVGSVGElement>(null);
  const readings = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = svg.current!;
    const fingers = [...host.querySelectorAll<SVGGElement>(".lesson-probe")];
    const trails = [...host.querySelectorAll<SVGPathElement>(".lesson-trail")];
    const chord = host.querySelector("line")!;
    const engine = new WorldGesture(id);
    let v = { x: 0, y: 0 },
      step = -1,
      frame = 0;
    function draw(time: number) {
      const stepEnd = Math.round(time * 120);
      while (step < stepEnd) {
        step++;
        example(id, pair, step / 120).forEach((p, i) => {
          if (step === 0) engine.begin(i, p, 0);
          else engine.move(i, p);
        });
        v = engine.sample(v, { width: 292, height: 110 });
      }
      const points = example(id, pair, time);
      fingers.forEach((g, i) => {
        const p = points[i];
        if (!p) return;
        g.setAttribute("transform", "translate(" + p.x + " " + p.y + ")");
        const trail = Array.from(
          { length: Math.floor(time * 36) + 1 },
          (_, k) => example(id, pair, k / 36)[i],
        );
        trails[i].setAttribute("d", strokePath(trail, p));
      });
      if (pair) {
        chord.setAttribute("x1", String(points[0].x));
        chord.setAttribute("y1", String(points[0].y));
        chord.setAttribute("x2", String(points[1].x));
        chord.setAttribute("y2", String(points[1].y));
      }
      const fields = percentText(id, v);
      for (let i = 0; i < 2; i++) readings.current!.children[i].textContent = fields[i];
    }
    elapsed.current = progress;
    draw(progress);
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, progress + (now - start) / 2850);
      elapsed.current = t;
      draw(t);
      if (t < 1) frame = requestAnimationFrame(tick);
      else {
        seek(1);
        setPlaying(false);
      }
    };
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      if (motion.matches) {
        setPlaying(false);
        seek(1);
      }
    };
    motion.addEventListener("change", stop);
    if (playing) frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", stop);
    };
  }, [id, pair, playing, progress, revision]);
  const step = (next: boolean) => {
    setPair(next);
    seek(minimalMotion() ? 1 : 0);
    setPlaying(!minimalMotion());
    repeat((n) => n + 1);
  };
  const action = playing ? "暫停示範" : progress >= 1 ? "重播示範" : "播放示範";
  const Action = playing ? Pause : progress >= 1 ? RotateCcw : Play;
  return (
    <section className="gesture-lesson" aria-label="手勢示範">
      <header>
        <button type="button" onClick={() => step(false)} aria-pressed={!pair}>
          單指拖曳
        </button>
        <button type="button" onClick={() => step(true)} aria-pressed={pair}>
          雙指操作
        </button>
        <button
          type="button"
          aria-label={action}
          title={action}
          onClick={() => {
            seek(playing ? elapsed.current : progress >= 1 ? 0 : progress);
            setPlaying(!playing);
          }}
        >
          <Action size={16} />
        </button>
      </header>
      <div className="lesson-surface">
        <img src={"/worlds/previews/" + id + ".webp"} alt="" />
        <svg viewBox="0 0 292 110" ref={svg} aria-hidden="true">
          <line opacity={pair ? 1 : 0} stroke="#e0fff7" strokeDasharray="3 4" strokeWidth="1.5" />
          {[0, 1].map((i) => (
            <g key={i} opacity={!i || pair ? 1 : 0}>
              <path className="lesson-trail" fill="none" stroke="#ffb789" strokeWidth="2.2" />
              <g className="lesson-probe">
                <circle r="14" fill="#0f1b29b0" stroke="#ffc69a" strokeWidth="1.5" />
                <circle r="6" fill="#ff985b" stroke="#fff" />
              </g>
            </g>
          ))}
        </svg>
      </div>
      <div ref={readings} className="lesson-output">
        <span />
        <span />
      </div>
      <p className="lesson-text">{pair ? worldGuides[id].pair : worldGuides[id].single}</p>
    </section>
  );
});
