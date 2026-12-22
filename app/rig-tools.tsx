import { useId, useState, type ReactNode } from "react";
import {
  Axis3D,
  BoxSelect,
  ChartNoAxesCombined,
  ChevronDown,
  CircleDot,
  Compass,
  Crosshair,
  Focus,
  Funnel,
  Gauge,
  Move3D,
  RotateCcw,
  Route,
  Scan,
  Telescope,
  X,
} from "lucide-react";
import { Vector3 } from "three";
import { Flyout } from "./console-elements";
import { diagnostics, readMount, type Diagnostic } from "../lib/measurement-layer";
import { DEG, quaternion } from "../lib/kinematics";
import { levelEnvelope } from "../lib/reach";
import { pulse } from "../lib/render-profile";
import type { LabScene, VisualState } from "../lib/scene";

export const panes = {
  off: [Scan, "量測", "選一個量測項目，再移動平台觀察變化。"],
  force: [Move3D, "軸向力", "綠色箭頭向外推，橘色向內拉。箭頭長度依推力比例的平方根顯示。"],
  stress: [Gauge, "負載比例", "以推力絕對值除以額定推力。顏色採對數刻度，藍色最低，紅色最高。"],
  target: [BoxSelect, "目標姿態", "橘色框線是指令姿態。下方顯示台面中心到目標的直線距離。"],
  reach: [Funnel, "平移範圍", "青色包絡只計算台面平行底座時的行程與關節角限制，未計入碰撞或負載。"],
  trace: [Route, "中心軌跡", "亮端是台面中心，往暗端回看最近三秒的實際路徑。"],
  joint: [Compass, "關節角度", "從安裝面法線量到伸縮軸線。橘色弧線標示下關節夾角。"],
  solve: [Axis3D, "逆向運動學", "長度等於兩個關節中心的距離。比較目標姿態算出的腿長與實際行程。"],
  level: [
    ChartNoAxesCombined,
    "姿態比較",
    "白色為水平，橘色為底座，綠色為台面。比較兩者相對水平面的傾角。",
  ],
} as const;
const mm = (x: number, n = 1) => (1000 * x).toFixed(n) + " mm";
const sign = (x: number, u: string) => (x > 0 ? "+" : "") + x.toFixed(1) + u;
const angle = (x: number) => x.toFixed(1) + "°";
const vector = (x: number[]) => new Vector3(x[0], x[1], x[2]);
type Row = [string, string];
export const metricLeg = (mode: Diagnostic) =>
  ["force", "stress", "joint", "solve", "target"].includes(mode);
export function readouts(s: VisualState, mode: Diagnostic, index: number): Row[] {
  const actual = vector(s.pose);
  const e = readMount(s, index);
  const id = "A0" + (index + 1);
  switch (mode) {
    case "joint":
      return [
        [id, angle(e.baseAngle)],
        ["上關節", angle(e.topAngle)],
        ["上限", angle(s.geometry.jointLimit / DEG)],
      ];
    case "solve":
      return [
        [id, mm(e.measured, 2)],
        ["IK", mm(e.request, 2)],
        ["誤差", mm(e.measured - e.request, 2)],
      ];
    case "force":
      return [
        [id, sign(e.force, " N")],
        ["額定", s.geometry.maxForce + " N"],
      ];
    case "stress":
      return [
        [id, (100 * e.load).toFixed(1) + "%"],
        ["行程餘量", mm(e.remaining)],
      ];
    case "target":
      return [
        ["Δ XYZ", mm(actual.distanceTo(vector(s.target)), 2)],
        [id, mm(e.measured - e.request, 2)],
      ];
    case "reach": {
      const pos = actual.sub(vector(s.basePose)).applyQuaternion(quaternion(s.basePose).invert());
      const r = levelEnvelope(s.geometry).span(pos.x, pos.y);
      return r
        ? [
            ["Z", mm(pos.z)],
            ["Z min", mm(r.lo)],
            ["Z max", mm(r.hi)],
          ]
        : [["XY", "超出範圍"]];
    }
    case "trace":
      return [
        ["X", mm(s.pose[0])],
        ["Y", mm(s.pose[1])],
        ["Z", mm(s.pose[2])],
      ];
    case "level": {
      const tilt = (p: typeof s.pose) =>
        angle(Math.acos(Math.max(-1, Math.min(1, Math.cos(p[3]) * Math.cos(p[4])))) / DEG);
      return [
        ["台面", tilt(s.pose)],
        ["底座", tilt(s.basePose)],
      ];
    }
    default:
      return [];
  }
}
export function InstrumentRows({ rows }: { rows: Row[] }) {
  return (
    <div className="tool-readout">
      {rows.map(([k, v]) => (
        <span key={k}>
          <small>{k}</small>
          <b>{v}</b>
        </span>
      ))}
    </div>
  );
}
export function useRigMode(rig: LabScene) {
  const [, redraw] = useState(0);
  const m = rig.measure;
  function change(mode: Diagnostic, index = m.index) {
    m.mode = mode;
    m.index = index;
    pulse();
    redraw((x) => x + 1);
  }
  return { m, change };
}

export function RigTools({
  rig,
  onSelect,
  resetCamera,
  children,
}: {
  children?: ReactNode;
  rig: LabScene;
  onSelect?: (v: number) => void;
  resetCamera: () => void;
}) {
  const { m, change } = useRigMode(rig);
  const focused = rig.inspectingMount;
  const on = m.mode !== "off",
    ref = rig.lastState;
  const [Icon, caption, detail] = panes[m.mode];
  const values = ref ? readouts(ref, m.mode, m.index) : [];
  const choose = (i: number) => {
    if (focused) rig.inspectMount(i);
    change(m.mode === "off" ? "joint" : m.mode, i);
    onSelect?.(i);
  };
  function clear() {
    if (focused) resetCamera();
    change("off");
  }
  return (
    <div className="rig-tools v8-plate" data-mode={m.mode}>
      <Flyout
        placement="end"
        label="平台量測圖層"
        title="平台量測"
        name="rig-meter"
        className="open-meter"
        disabled={rig.exploded}
        trigger={
          <>
            <Icon size={17} />
            <span>{caption}</span>
            <ChevronDown size={13} />
          </>
        }
      >
        {(close) => (
          <>
            <div className="layer-picks">
              {diagnostics.map((k) => {
                const [ButtonIcon, title] = panes[k];
                return (
                  <button
                    type="button"
                    key={k}
                    data-layer={k}
                    aria-pressed={m.mode === k}
                    onClick={() => {
                      if (focused && !metricLeg(k)) {
                        resetCamera();
                      }
                      change(k);
                      if (innerHeight < 505 || innerWidth < 620) close();
                    }}
                  >
                    <ButtonIcon size={17} />
                    {title}
                  </button>
                );
              })}
            </div>
            <div className="meter-body">
              <p className="console-note">{detail}</p>
              {metricLeg(m.mode) && (
                <div className="sensor-switch">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={m.index === i}
                      data-probe={i}
                      onClick={() => choose(i)}
                    >
                      A0{i + 1}
                    </button>
                  ))}
                </div>
              )}
              <InstrumentRows rows={values} />
              {m.mode === "solve" && ref && (
                <div className="formula">
                  <b>L = √(Δx² + Δy² + Δz²)</b>
                  {readMount(ref, m.index)
                    .v.toArray()
                    .map((x, i) => (
                      <span key={i}>
                        Δ{"xyz"[i]} {mm(x)}
                      </span>
                    ))}
                </div>
              )}
              {m.mode === "stress" && (
                <div className="meter-scale">
                  0%
                  <span />
                  10%
                  <span />
                  100%
                </div>
              )}
              <div className="meter-actions">
                {on && (
                  <button
                    type="button"
                    onClick={() => {
                      clear();
                      close();
                    }}
                  >
                    <X size={15} />
                    關閉圖層
                  </button>
                )}
                {m.mode === "trace" && (
                  <button
                    type="button"
                    onClick={() => {
                      m.clearTrace();
                      close();
                    }}
                  >
                    <RotateCcw size={15} />
                    清空軌跡
                  </button>
                )}
                {metricLeg(m.mode) && (
                  <button
                    type="button"
                    data-focus-leg
                    onClick={() => {
                      if (focused) resetCamera();
                      else rig.inspectMount(m.index);
                      close();
                    }}
                  >
                    {focused ? <Telescope size={16} /> : <Focus size={16} />}
                    {focused ? "全景" : "近看關節"}
                  </button>
                )}
                <button type="button" onClick={close}>
                  {on ? "看平台" : "返回"}
                </button>
              </div>
            </div>
          </>
        )}
      </Flyout>
      {children}
      {on && (
        <>
          <div className="rig-inline">
            <InstrumentRows rows={values} />
            <button type="button" aria-label="關閉圖層" onClick={clear}>
              <X size={15} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function LegDrawing({ rig, i, focus }: { rig: LabScene; i: number; focus: () => void }) {
  const uid = useId();
  const s = rig.lastState;
  if (!s) return null;
  const { measured, request, force, baseAngle, topAngle, remaining } = readMount(s, i);
  const { minLength: min, maxLength: max } = s.geometry;
  const u = Math.min(1, Math.max(0, (measured - min) / (max - min)));
  const toX = (m: number) => 17 + (316 * Math.min(max, Math.max(min, m))) / max;
  const x = toX(measured),
    x0 = toX(min),
    goal = toX(request);
  const coat = "url(#" + uid + "coat)",
    ring = "url(#" + uid + "ring)",
    joint = "url(#" + uid + "joint)";
  return (
    <div className="leg-drawing v8-plate">
      <header>
        <span>
          <CircleDot size={14} />
          A0{i + 1} · {(100 * u).toFixed(1)}%
        </span>
        <button type="button" onClick={focus} disabled={rig.exploded}>
          <Crosshair size={15} />
          近看關節
        </button>
      </header>
      <svg viewBox="0 0 350 91" aria-label="即時行程">
        <defs>
          <linearGradient id={uid + "coat"} x2="0" y2="1">
            <stop stopColor="#6d7075" />
            <stop stopColor="#ced1d6" offset=".1" />
            <stop stopColor="#fbfbfd" offset=".22" />
            <stop stopColor="#a6a9ae" offset=".32" />
            <stop stopColor="#72757a" offset=".52" />
            <stop stopColor="#383b3f" offset=".58" />
            <stop stopColor="#191b1e" offset=".81" />
            <stop stopColor="#a3a6ab" offset="1" />
          </linearGradient>
          <linearGradient id={uid + "ring"} x2="0" y2="1">
            <stop stopColor="#212225" />
            <stop stopColor="#7b7e82" offset=".12" />
            <stop stopColor="#3c3e43" offset=".37" />
            <stop stopColor="#17191d" offset=".76" />
            <stop stopColor="#303237" offset=".96" />
            <stop stopColor="#7e8186" offset="1" />
          </linearGradient>
          <radialGradient id={uid + "joint"} fx=".32" fy=".26">
            <stop stopColor="#c5c7cb" />
            <stop offset=".45" stopColor="#606367" />
            <stop offset=".8" stopColor="#33363a" />
            <stop offset="1" stopColor="#16181b" />
          </radialGradient>
        </defs>
        <path d="M3 43H347" stroke="#95989d" strokeDasharray="6 3 1 3" opacity=".6" fill="none" />
        <path d={"M" + x0 + " 20H333"} stroke="#979a9f" opacity=".45" />
        {Array.from({ length: 31 }, (_, k) => {
          const px = x0 + ((333 - x0) * k) / 30;
          return (
            <path
              key={k}
              d={"M" + px + " 19v" + (k % 5 === 0 ? -10 : -4)}
              stroke={px < x ? "#6bd4c9" : "#909398"}
              strokeWidth={k % 5 ? ".65" : "1.2"}
            />
          );
        })}
        <path d={"M" + x0 + " 20H" + x} stroke="#65f0d8" strokeWidth="1.5" />
        <path d={"M" + goal + " 6l-4 -5h8Z"} fill="#ff965b" />
        <path d={"M" + x + " 9V64"} stroke="#65f0d8" opacity=".93" />
        <rect x="17" y="37" width={x - 17} height="12" rx="2" fill={coat} />
        <rect x="44" y="28" width="121" height="30" rx="2" fill={coat} />
        <rect
          x="34"
          y="25"
          width="24"
          height="36"
          rx="2"
          fill={ring}
          stroke="#82858a"
          strokeWidth=".6"
        />
        <rect
          x="147"
          y="24"
          width="16"
          height="38"
          rx="2"
          fill={ring}
          stroke="#808388"
          strokeWidth=".6"
        />
        <rect x="164" y="28" width="8" height="30" rx="1" fill={ring} />
        <rect x="172" y="32" width="5" height="22" rx="1" fill={coat} />
        <rect x="177" y="34" width="3" height="18" rx=".9" fill={ring} />
        {[28, 60, 142, 166, x - 15].map((a, k) => (
          <rect
            key={k}
            x={a}
            y={k === 0 || k === 4 ? 35 : 27}
            width={k === 3 ? 2 : 4}
            rx=".7"
            height={k === 0 || k === 4 ? 16 : 32}
            fill={k === 0 || k === 4 ? ring : "#ff803a"}
            stroke="#292c30"
            strokeWidth=".6"
          />
        ))}
        {[17, x].map((cx, k) => (
          <g key={k}>
            <circle cx={cx} cy="43" r="12" fill={joint} stroke={coat} strokeWidth="2" />
            <circle cx={cx} cy="43" r="7" fill={coat} />
            <circle cx={cx} cy="43" r="4.6" fill="#111316" stroke={ring} strokeWidth="1.5" />
            <path
              d={
                "M" + cx + " 36V28 M" + cx + " 50V58 M" + (cx - 15) + " 43h8 M" + (cx + 7) + " 43h8"
              }
              stroke="#c6c9ce"
              strokeWidth=".55"
            />
          </g>
        ))}
        {[38, 53, 152, 159].map((px) => (
          <g key={px} fill={coat} stroke="#181a1e" strokeWidth=".6">
            <circle cx={px} cy="29" r="1.8" />
            <circle cx={px} cy="57" r="1.8" />
          </g>
        ))}
        {Array.from({ length: 6 }, (_, k) => (
          <rect key={k} x={37 + k * 3.2} y="36" width="1.6" height="13" rx=".8" fill="#17181c" />
        ))}
        <path d="M65 35H142 M65 50H142" stroke="#1e2024" strokeWidth=".6" />
        <rect x="74" y="38" width="42" height="9" fill="#1f2125" rx="1" />
        <path d="M77 42h5m2 0h1m2 0h1m2 0h4m4 0h2m3 0h2m2 0h5" stroke="#e1e3e6" strokeWidth="4" />
        <path d="M124 45l3 -6h10l-3 6Z" fill="#ff7321" />
        <path d="M124 64H67Q49 64 48 60" stroke="#15171b" strokeWidth="4" fill="none" />
        <path d="M124 64H67Q49 64 48 60" stroke="#ed7c3f" strokeWidth="1.5" fill="none" />
        <rect x="120" y="61" width="12" height="6" rx="1" fill={coat} />
        <path
          d={force >= 0 ? "M103 14h46l-6-4m6 4l-6 4" : "M149 14h-46l6-4m-6 4l6 4"}
          stroke={force >= 0 ? "#6ee7cd" : "#ff8c4a"}
          strokeWidth="2"
          fill="none"
        />
        <g fill="#d9dce1" fontSize="12" fontFamily="var(--mono,monospace)">
          <text x="3" y="86">
            {angle(baseAngle)}
          </text>
          <text x="175" y="86" textAnchor="middle">
            {mm(remaining)}
          </text>
          <text x="347" y="86" textAnchor="end">
            {angle(topAngle)}
          </text>
        </g>
      </svg>
      <div>
        <span>下關節</span>
        <span>行程餘量</span>
        <span>上關節</span>
      </div>
    </div>
  );
}
