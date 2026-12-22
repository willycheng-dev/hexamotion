import { useDragCapture } from "./drag-capture";
import { useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { actuatorDimensions, clamp, DEG, type Geometry } from "../lib/kinematics";
import { numberAt, seriesColors, type Signal } from "../lib/signals";
import { stepResponse } from "../lib/servo";
import type { calibration } from "../lib/calibration";
import { Strip } from "./engine-parts";
import { TracePlot } from "./oscilloscope";

export type Datum = ReturnType<typeof calibration>;
type DragKey = "baseRadius" | "topRadius" | "maxLength" | "minLength" | "offset";
interface Props {
  g: Geometry;
  offset: number;
  datum: Datum;
  change: (key: DragKey, v: number) => void;
}
const aqua = "#5cebd5",
  hot = "#ffa773",
  white = "#edeff2",
  grey = "#a4a7ac",
  red = "#ff948d";
const tint = (a: number) => (a === 0 ? aqua : hot);
function lead(x: number, y: number, dx: number, dy: number) {
  return "M" + x + " " + y + "L" + dx + " " + dy + "h" + (dx > 0 ? 102 : -102);
}
const mm = (m: number) => numberAt(m * 1000, 1);
function useDiagram({ g, offset, change }: Props) {
  const active = useRef<{
    id: number;
    key: DragKey;
    origin: number;
    value: number;
  } | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const [key, mark] = useState<DragKey | null>(null);
  function sample(e: PointerEvent, k: DragKey) {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      ref.current!.getScreenCTM()!.inverse(),
    );
    if (k === "offset") return pt.x / 1000;
    if (k === "minLength" || k === "maxLength") return pt.x / 700;
    return Math.hypot(pt.x, pt.y) / 420;
  }
  function move(e: PointerEvent) {
    const a = active.current;
    if (!a || a.id !== e.pointerId) return;
    const range = {
      baseRadius: [300, 550],
      topRadius: [200, 380],
      maxLength: [500, 850],
      minLength: [250, 500],
      offset: [-150, 150],
    }[a.key];
    change(
      a.key,
      clamp(Math.round(1000 * (a.value + sample(e, a.key) - a.origin)), range[0], range[1]) / 1000,
    );
  }
  const input = useDragCapture(() => {
    active.current = null;
    mark(null);
  });
  function end(e: PointerEvent) {
    if (active.current?.id === e.pointerId) {
      if (input.finish(e)) move(e);
      active.current = null;
      mark(null);
    }
  }
  return {
    key,
    attrs: {
      ref,
      onPointerCancel: end,
      onLostPointerCapture: end,
      onPointerUp: end,
      onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
        if (active.current || e.button !== 0) return;
        const k = (e.target as SVGElement).closest<SVGElement>("[data-drag]")?.dataset
          .drag as DragKey;
        if (!k) return;
        e.preventDefault();
        e.stopPropagation();
        input.start(e);
        active.current = {
          id: e.pointerId,
          key: k,
          origin: sample(e, k),
          value: k === "offset" ? offset : g[k],
        };
        mark(k);
      },
      onPointerMove: input.track(move),
    },
  };
}

// Physical spacings projected through the same viewBox as the joints.
// Plan units are 420 per metre. A small division is exactly 50 mm.
function PlanGrid() {
  return (
    <g className="geo-graticule" stroke="#a4d7ea" strokeWidth={0.75} aria-hidden="true">
      {Array.from({ length: 23 }, (_, i) => {
        const v = 21 * (i - 11),
          end = Math.sqrt(235 * 235 - v * v);
        return v === 0 ? null : (
          <path
            key={i}
            d={"M" + v + " " + -end + "V" + end + "M" + -end + " " + v + "H" + end}
            strokeOpacity={i % 2 === 1 ? 0.134 : 0.052}
          />
        );
      })}
    </g>
  );
}

function Joint({ x = 0, y = 0, c, r = 13 }: { x?: number; y?: number; c: string; r?: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      <circle r={r + 4} stroke={c} strokeWidth={1} opacity=".52" fill="#212428" />
      <circle r={r} stroke={c} strokeWidth={2} fill="#171a1d" />
      <circle r={r * 0.51} fill={c} opacity=".82" />
      <circle r={r * 0.2} fill="#1b1d21" />
    </g>
  );
}

export function PlanDrawing(props: Props) {
  const { datum, g } = props;
  const { key, attrs } = useDiagram(props);
  const { top, base } = datum.points;
  const xy = (v: { x: number; y: number }) => [v.x * 420, -v.y * 420];
  const id = useId();
  return (
    <svg
      viewBox="-352 -266 704 532"
      className="geo-board geo-plan"
      {...attrs}
      aria-label="原點俯視圖，拖曳接點可調整半徑"
      role="img"
    >
      <defs>
        <linearGradient gradientUnits="userSpaceOnUse" x2="115" id={id}>
          <stop stopColor="#7fced6" />
          <stop offset=".54" stopColor="#eaedf1" />
          <stop offset="1" stopColor="#ffab78" />
        </linearGradient>
      </defs>
      <PlanGrid />
      <g stroke="#82858a" fill="none">
        <circle r="245" strokeOpacity=".4" />
        <circle r="235" strokeOpacity=".5" />
        {Array.from({ length: 120 }, (_, i) => (
          <path
            key={i}
            d={"M0 -245v" + (i % 10 === 0 ? 15 : i % 5 === 0 ? 10 : 5)}
            transform={"rotate(" + i * 3 + ")"}
            strokeWidth={i % 10 === 0 ? 2 : 1}
          />
        ))}
        {[100, 200, 300, 400, 500].map((r) => (
          <circle key={r} r={r * 0.42} strokeDasharray="2 8" strokeOpacity=".62" />
        ))}
        <path d="M-318 0H318M0 -249V249" strokeDasharray="10 4 3 4" />
      </g>
      <g fontSize={17} fill={grey}>
        <text x="282" y="-11">
          +X
        </text>
        <text x="12" y="-236">
          +Y
        </text>
        <text x="-322" y="215">
          100 mm
        </text>
        <text x="323" y="-197" textAnchor="end">
          XY · mm
        </text>
        <path d="M-322 223v8h42v-8m-21 8v-5" stroke={grey} strokeWidth="2" fill="none" />
      </g>
      {[base, top].map((set, i) => {
        const c = tint(i),
          name = i ? "topRadius" : "baseRadius";
        return (
          <g key={name} stroke={c} fill="none">
            <circle r={420 * g[name]} strokeWidth={key === name ? 3 : 1.8} strokeDasharray="5 6" />
            <polygon
              points={set.map((v) => xy(v).join(",")).join(" ")}
              fill={c}
              fillOpacity={key === name ? 0.11 : 0.027}
              strokeWidth="1.8"
            />
            <g data-drag={name}>
              <circle r={420 * g[name]} stroke="transparent" strokeWidth={30} />
            </g>
          </g>
        );
      })}
      {top.map((v, i) => {
        const [x, y] = xy(base[i]),
          [a, b] = xy(v);
        const dist = Math.hypot(a - x, b - y),
          angle = Math.atan2(b - y, a - x) / DEG;
        return (
          <g key={i} transform={"translate(" + x + " " + y + ") rotate(" + angle + ")"}>
            <path d={"M0 0H" + dist} stroke="#23262a" strokeWidth="17" />
            <path d={"M0 0H" + dist} stroke={"url(#" + id + ")"} strokeWidth="6" />
            <rect
              x="5"
              y="-9"
              width={dist * 0.56}
              height="18"
              rx="4"
              stroke={aqua}
              strokeWidth="1.5"
              fill="#313337"
            />
            <path
              d={"M" + dist * 0.56 + " -9v18M" + (dist * 0.56 - 5) + " -9v18M16 -9v18"}
              stroke={aqua}
              strokeWidth="1.8"
            />
            <path d={"M22 0H" + (dist * 0.56 - 10)} stroke={grey} strokeWidth="2" />
          </g>
        );
      })}
      <circle r="20" stroke={grey} fill="none" />
      <circle r="4" fill={white} />
      <path d="M0 -32V32M-32 0H32" stroke={white} strokeWidth="1.5" />
      {[base, top].map((set, i) => {
        const c = tint(i),
          name = i ? "topRadius" : "baseRadius";
        const [x, y] = xy(set[i ? 2 : 5]);
        const dx = i ? -222 : 222,
          dy = i ? -179 : 188;
        return (
          <g key={name} data-drag={name}>
            <path d={lead(x, y, dx, dy)} fill="none" stroke={c} strokeWidth="1.5" opacity=".84" />
            <text
              x={i ? -327 : 324}
              y={dy - 10}
              textAnchor={i ? "start" : "end"}
              fill={c}
              fontSize="21"
              fontWeight="600"
            >
              {i ? "R₁" : "R₀"} {numberAt(1000 * g[name], 0)}
            </text>
            {set.map((v, j) => {
              const [a, b] = xy(v);
              return (
                <g key={j} transform={"translate(" + a + " " + b + ")"}>
                  {key === name && <circle r="27" fill={c} opacity=".19" />}
                  <Joint c={c} r={12} />
                  <circle r="37" fill="transparent" />
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

function sectionPath(x: number, y: number, w: number) {
  return "M" + x + " " + y + "h" + w + "m-9 -5l9 5 -9 5M" + (x + 9) + " " + (y - 5) + "l-9 5 9 5";
}
export function SectionDrawing(props: Props) {
  const { g, datum: d } = props;
  const { attrs, key } = useDiagram(props);
  const dim = actuatorDimensions(g.maxLength);
  const unit = 700,
    x0 = -300,
    b = dim.barrel * unit,
    r = dim.rod * unit,
    L = d.length * unit;
  const hatch = useId(),
    ix = x0 + g.minLength * unit,
    ax = x0 + g.maxLength * unit;
  // Keep the actual stroke limits on the ruler, but fan the grips out
  // when their touch areas would overlap (even for zero travel).
  const spread = Math.max(0, (88 - (ax - ix)) / 2);
  return (
    <svg
      role="img"
      aria-label="致動器縱剖面，拖曳上下限調整行程"
      className="geo-board geo-section"
      viewBox="-360 -230 720 460"
      {...attrs}
    >
      <defs>
        <pattern
          id={hatch}
          patternUnits="userSpaceOnUse"
          width="7"
          height="7"
          patternTransform="rotate(40)"
        >
          <rect width="7" height="7" fill="#3c3e43" />
          <path d="M0 0V7" stroke="#84cdd6" strokeWidth="2" />
        </pattern>
      </defs>
      <g transform={"translate(" + x0 + " 0)"}>
        <path d="M0 -89V104M-24 0H635" stroke={grey} strokeDasharray="7 4" />
        <path d={"M" + L + " -89V65"} stroke={white} strokeDasharray="7 4" />
        <path d={sectionPath(0, -74, L)} stroke={white} fill="none" strokeWidth="1.7" />
        <text x={L * 0.5} y="-88" fill={white} fontSize="23" fontWeight="600" textAnchor="middle">
          L₀ {mm(d.length)}
        </text>
        <path d={sectionPath(0, 91, b)} stroke={grey} strokeWidth="1.7" fill="none" />
        <path d={"M" + b + " 46V102"} stroke={grey} strokeDasharray="6 4" />
        <text x={b * 0.5} y="119" fill={grey} fontSize="22" textAnchor="middle">
          {mm(dim.barrel)}
        </text>
        <g stroke={aqua} strokeWidth="2">
          {[-1, 1].map((sign) => (
            <g key={sign} transform={"scale(1 " + sign + ")"}>
              <path
                fill={"url(#" + hatch + ")"}
                d={"M12 0v32H" + b * 0.76 + "v-7H" + b + "v-13H" + b * 0.74 + "v-6H33V0Z"}
              />
              <path d={"M26 33v7H49V33M" + b * 0.7 + " 33v7h20v-7"} fill="#33363a" />
              <path d={"M" + (b - 10) + " 11V29h7V11z"} fill={hot} stroke={hot} />
            </g>
          ))}
          <path
            d={"M" + (L - r) + " -16v32h10v-6H" + L + "v-20H" + (L - r + 10) + "v-6Z"}
            fill="#513525"
            stroke={hot}
          />
          <path d={"M" + (L - r + 10) + " -4H" + L} stroke="#ffcaaa" />
        </g>
        <Joint c={aqua} r={18} />
        <Joint c={hot} x={L} r={18} />
        <path
          d={"M" + (g.minLength * unit - r) + " -26v52"}
          stroke={d.clearance >= 0 ? aqua : red}
          strokeWidth="4"
        />
      </g>
      <g fill={grey} fontSize="18">
        <text x="-300" y="-183">
          A01–06
        </text>
        <text x="300" y="-183" textAnchor="end">
          L · mm
        </text>
      </g>
      <g stroke="#8c8f94" pointerEvents="none" aria-hidden="true">
        {Array.from({ length: 86 }, (_, k) => (
          <path
            key={k}
            d={"M" + (x0 + 7 * k) + " 159v" + (k % 10 === 0 ? -14 : k % 5 === 0 ? -9 : -5)}
            strokeWidth={k % 10 === 0 ? 2 : 1}
            opacity={k % 5 === 0 ? 0.84 : 0.48}
          />
        ))}
      </g>
      <path d="M-301 160H300" stroke="#696c71" strokeWidth="2" />
      <path d={"M" + ix + " 160H" + ax} stroke={d.issue ? red : aqua} strokeWidth="6" />
      <path d={"M" + (L + x0) + " 127v46"} stroke={white} strokeWidth="2" />
      {(["minLength", "maxLength"] as const).map((name, i) => {
        const c = tint(i),
          x = i ? ax + spread : ix - spread;
        const shift = i ? -spread : spread;
        return (
          <g key={i} data-drag={name} transform={"translate(" + x + " 160)"}>
            <path d={"M" + shift + " -300V-22"} stroke={c} strokeDasharray="5 7" opacity=".64" />
            {spread > 0 && (
              <path d={"M0 0h" + shift + "v-22"} fill="none" stroke={c} strokeWidth="3" />
            )}
            <rect
              x="-15"
              y="-19"
              width="30"
              height="38"
              rx="7"
              stroke={c}
              strokeWidth="2"
              fill={key === name ? c : "#222529"}
            />
            <path d="M-4 -9v18M4 -9v18" stroke={key === name ? "#202226" : c} strokeWidth="3" />
            <rect x="-41" y="-45" width="82" height="90" fill="transparent" />
            <text
              x={i ? 14 : -14}
              y="49"
              fontSize="22"
              fontWeight={600}
              textAnchor={i && x < 226 ? "start" : "end"}
              fill={c}
            >
              {mm(g[name])}
            </text>
          </g>
        );
      })}
      <text x="286" y="-83" fill={d.stroke >= 0 ? white : red} fontSize="23" textAnchor="end">
        θ {numberAt(d.angle / DEG, 1)}°
      </text>
    </svg>
  );
}

export function LoadDrawing(props: Props) {
  const { datum: d, g, offset } = props,
    { attrs, key } = useDiagram(props);
  const f = d.forces ?? [];
  const scale = Math.max(...f.map(Math.abs), 1);
  const p = offset * 1000;
  return (
    <svg
      role="img"
      className="geo-board geo-load"
      aria-label="靜態軸力，拖曳配重改變偏心"
      viewBox="-340 -250 680 500"
      {...attrs}
    >
      <g stroke={grey} fill="none" strokeWidth="2">
        <path d="M-203 -119h406l11 9v12h-428v-12Z" fill="#34373b" />
        <path
          d="M-184 -97l-38 52h-17l35 -52m388 0 38 52h17l-35 -52M0 -225v189"
          strokeDasharray="5 4"
        />
        <path d="M-245 -38h490M-273 -17h546" />
        {Array.from({ length: 31 }, (_, i) => (
          <path
            key={i}
            d={"M" + (i * 10 - 150) + " -118v" + (i % 5 === 0 ? 14 : 6)}
            strokeWidth={1.5}
          />
        ))}
      </g>
      <g data-drag="offset" transform={"translate(" + p + " -119)"}>
        <rect
          x="-49"
          width="98"
          y="-74"
          height="72"
          rx="6"
          stroke={hot}
          strokeWidth="2"
          fill="#503225"
        />
        <path d="M-36 -17h72M-36 -59h72" stroke={hot} />
        <path
          d="M-60 -36h-36l9 -8m-9 8l9 8M60 -36h36l-9 -8m9 8l-9 8"
          fill="none"
          stroke={hot}
          strokeWidth="2"
        />
        <text x="0" y="-31" textAnchor="middle" fill={white} fontSize="21">
          {numberAt(g.payload, 0)} kg
        </text>
        <path d="M0 -5V48l-8 -14m8 14 8 -14" stroke={hot} fill="none" strokeWidth="4" />
        <rect x="-80" width="160" y="-100" height="106" fill={hot} opacity={key ? 0.14 : 0} />
      </g>
      <g fill={grey} fontSize="19">
        <text x="-292" y="-60">
          −X
        </text>
        <text x="292" y="-60" textAnchor="end">
          +X
        </text>
        <text y="-211" fill={hot} textAnchor="middle">
          {numberAt(p, 0)} mm
        </text>
        <text x="-295" y="2">
          F
        </text>
        <text x="295" y="2" textAnchor="end">
          N
        </text>
      </g>
      {f.map((n, i) => {
        const x = (i - 2.5) * 100,
          h = (115 * Math.abs(n)) / scale,
          c = Math.abs(n) > g.maxForce ? red : n < 0 ? hot : aqua;
        return (
          <g key={i} transform={"translate(" + x + " 175)"}>
            <rect x="-23" y="-115" width="46" height="115" fill="#34363b" opacity=".69" rx="2" />
            <rect x="-23" y={-h} width="46" height={h} fill={c} opacity=".23" rx="2" />
            <path d={"M-23 " + -h + "h46"} stroke={c} strokeWidth={3} />
            <text y={-131} fontSize="21" fill={c} textAnchor="middle">
              {numberAt(n, 1)}
            </text>
            <text y="33" fontSize="22" fill={white} textAnchor="middle">
              A0{i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function ResponseDiagram({ g, damping }: { g: Geometry; damping: number }) {
  const [kind, choose] = useState<"position" | "velocity" | "acceleration">("position");
  const sample = useMemo(() => stepResponse(g, damping), [g, damping]);
  const data = useMemo<Signal>(() => {
    const y = kind === "position",
      v = kind === "velocity";
    const name = y ? "位移" : v ? "速度" : "加速度";
    return {
      key: name,
      unit: y ? "mm" : v ? "mm/s" : "m/s²",
      xUnit: "s",
      names: y ? ["指令", "目標"] : ["指令"],
      color: [seriesColors[1], seriesColors[2]],
      minimumSpan: y ? 0.5 : v ? 1 : 0.02,
      zero: true,
      samples: sample.points.map((row) => ({
        t: row.t,
        values: y ? [row.position, sample.span] : [row[kind]],
      })),
    };
  }, [sample, kind]);
  return (
    <div className="geo-response">
      <Strip
        name="階躍響應"
        items={[
          ["position", "位移"],
          ["velocity", "速度"],
          ["acceleration", "加速度"],
        ]}
        active={kind}
        onChange={choose}
      />
      <div className="geo-trace">
        <TracePlot
          key={
            kind +
            "-" +
            g.payload +
            "-" +
            g.mass +
            "-" +
            g.maxVelocity +
            "-" +
            g.maxAcceleration +
            "-" +
            g.maxJerk +
            "-" +
            g.minLength +
            "-" +
            g.maxLength
          }
          data={data}
          label="SIM"
          errors={false}
        />
      </div>
    </div>
  );
}
