import { useDragCapture } from "./drag-capture";
import { useId, useRef, useState, type PointerEvent } from "react";
import { Vector3 } from "three";
import {
  ArrowDown,
  ArrowUpRight,
  Box,
  ChevronDown,
  Crosshair,
  Cylinder,
  RotateCcw,
  Send,
  Trash2,
  Weight,
} from "lucide-react";
import { DEG, clamp, quaternion } from "../lib/kinematics";
import {
  aimLaunchAtCenter,
  DEFAULT_LAUNCH,
  estimateFlight,
  launchVelocity,
  updateLaunch,
  type LaunchSettings,
} from "../lib/launch";
import { isSphere, specimens, spheres, type TestBody } from "../lib/test-bodies";
import { pulse } from "../lib/render-profile";
import { numberAt } from "../lib/signals";
import { type Engine, handsOff, releaseBody } from "./engine-model";
import { SectionTitle, Strip } from "./engine-parts";
import { Flyout } from "./console-elements";
import { Scrub } from "./bench";
const other = {
  cube: ["木塊", "120 g", Box],
  cylinder: ["圓柱", "350 g", Cylinder],
  weight: ["重物", "10 kg", Weight],
} as const;
const kinds: TestBody[] = [...spheres, "cube", "cylinder", "weight"];
function shape(k: TestBody) {
  if (isSphere(k))
    return (
      <img
        src={import.meta.env.BASE_URL + "stage/specimens/" + k + ".webp"}
        alt=""
        width="32"
        height="32"
        draggable={false}
      />
    );
  const Icon = other[k][2];
  return <Icon />;
}
function Presets({ b }: { b: Engine }) {
  const config = b.launch;
  return (
    <div className="ee-landmarks">
      <button
        aria-label="投放到中心"
        onClick={() => b.putLaunch({ ...DEFAULT_LAUNCH, x: 0, y: 0, speed: 0 })}
      >
        <Crosshair size={14} />
        中心
      </button>
      <button onClick={() => b.putLaunch({ ...DEFAULT_LAUNCH, x: 0.13, y: -0.07, speed: 0 })}>
        <ArrowDown size={14} />
        邊緣
      </button>
      <button
        aria-pressed={!!config.aimAtCenter}
        onClick={() =>
          b.putLaunch(
            config.aimAtCenter ? { ...config, aimAtCenter: false } : aimLaunchAtCenter(config),
          )
        }
      >
        <Send size={14} />
        朝中心
      </button>
    </div>
  );
}
export function BodyMenu({ b, launch = false }: { b: Engine; launch?: boolean }) {
  const label = (kind: TestBody) => (isSphere(kind) ? specimens[kind].name : other[kind][0]);
  const mass = (kind: TestBody) =>
    isSphere(kind)
      ? numberAt(
          (kind === "ball" ? b.sim.ballMass : specimens[kind].mass) * 1000,
          kind === "ball" ? 1 : 0,
        ) + " g"
      : other[kind][1];
  return (
    <Flyout
      placement="start"
      name="hx-fly ee-bodies"
      title="投放物體"
      className="ee-body-menu"
      trigger={
        <>
          {shape(b.kind)}
          <span>{label(b.kind)}</span>
          <small>{mass(b.kind)}</small>
          <ChevronDown size={15} />
        </>
      }
    >
      {(close) => (
        <>
          <div className="hx-fly-pair">
            {kinds.map((k) => (
              <button
                key={k}
                aria-pressed={b.kind === k}
                data-object={k}
                onClick={() => {
                  b.pick(k);
                  close();
                  pulse();
                }}
              >
                {shape(k)}
                <span>
                  {label(k)}
                  <small>{mass(k)}</small>
                </span>
              </button>
            ))}
          </div>
          {launch && (
            <div
              className="ee-menu-presets"
              onClick={(e) => {
                if ((e.target as Element).closest("button")) close();
              }}
            >
              <Presets b={b} />
              <button className="hx-fly-link" onClick={() => b.putLaunch({ ...DEFAULT_LAUNCH })}>
                <RotateCcw size={16} />
                恢復投球設定
              </button>
            </div>
          )}
        </>
      )}
    </Flyout>
  );
}
type LaunchMode = "point" | "vector";
export function clearance(kind: TestBody) {
  return isSphere(kind) ? 0.02 : kind === "cylinder" ? 0.0375 : 0.0325;
}
export function FlightMap({ b }: { b: Engine }) {
  const [mode, select] = useState<LaunchMode>("point");
  const id = useId();
  const hand = useRef<number | null>(null);
  const drag = useDragCapture(() => {
    hand.current = null;
  }, mode);
  function finish(e: PointerEvent<SVGSVGElement>) {
    if (hand.current !== e.pointerId) return;
    if (drag.finish(e)) point(e);
    hand.current = null;
  }
  const s = b.sim,
    config = b.launch;
  const radius = s.geometry.topRadius;
  const scale = 100 / radius;
  const vel = launchVelocity(config);
  const grav = new Vector3(0, 0, -s.gravity).applyQuaternion(quaternion(b.viewFrame.pose).invert());
  const { at, hit, spot } = estimateFlight(config, grav, clearance(b.kind));
  const local = (pos: { x: number; y: number }) => [pos.x * scale, -pos.y * scale];
  const [x, y] = local(config);
  const [tx, ty] = spot ? local(spot) : [0, 0];
  const path = Array.from(
    { length: 25 },
    (_, i) => (i ? "L" : "M") + local(at(Number.isFinite(hit) ? (i * hit) / 24 : i / 32)).join(" "),
  ).join("");
  const len = 36 * Math.min(1.5, config.speed);
  const arrowX = x + Math.cos(config.azimuth * DEG) * len,
    arrowY = y - Math.sin(config.azimuth * DEG) * len;
  const set = (p: Partial<LaunchSettings>) => b.putLaunch(updateLaunch(config, p));
  function point(e: PointerEvent<SVGSVGElement>) {
    if (hand.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    const k = 242 / (Math.min(r.width, r.height) * scale);
    const u = (e.clientX - r.left - r.width / 2) * k,
      v = (r.top + r.height / 2 - e.clientY) * k;
    if (mode === "point")
      set({
        x: clamp(u, -radius * 0.95, radius * 0.95),
        y: clamp(v, -radius * 0.95, radius * 0.95),
      });
    else {
      const dx = u - config.x,
        dy = v - config.y;
      set({
        azimuth: Math.atan2(dy, dx) / DEG,
        speed: Math.min(1.5, (Math.hypot(dx, dy) * scale) / 70),
      });
    }
  }
  return (
    <div className="ee-flight-map">
      <svg
        viewBox="-121 -121 242 242"
        aria-label="投球位置俯視圖，點選或用方向鍵移動"
        role="application"
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button || !e.isPrimary || hand.current != null) return;
          e.preventDefault();
          hand.current = e.pointerId;
          drag.start(e);
          point(e);
          pulse();
        }}
        onPointerMove={drag.track(point)}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
        onKeyDown={(e) => {
          if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
          e.preventDefault();
          e.stopPropagation();
          const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft"),
            dy = Number(e.key === "ArrowUp") - Number(e.key === "ArrowDown");
          if (mode === "point")
            set({
              x: clamp(config.x + 0.005 * dx, -radius * 0.95, radius * 0.95),
              y: clamp(config.y + 0.005 * dy, -radius * 0.95, radius * 0.95),
            });
          else
            set({
              azimuth: clamp(config.azimuth - dx * 2, -180, 180),
              speed: clamp(config.speed + dy * 0.05, 0, 1.5),
            });
        }}
      >
        <defs>
          <radialGradient id={id + "floor"}>
            <stop stopColor="#203441" />
            <stop offset="1" stopColor="#101b23" />
          </radialGradient>
          <pattern width={16} height={16} id={id + "pattern"} patternUnits="userSpaceOnUse">
            <path d="M0 16V0H16" stroke="#7697ab" strokeWidth=".5" fill="none" />
          </pattern>
          <marker
            id={id + "arrow"}
            markerWidth="6"
            markerHeight="6"
            orient="auto"
            refX="5"
            refY="3"
          >
            <path d="M0 0L6 3 0 6 2 3z" fill="#ff9a57" />
          </marker>
        </defs>
        <circle r={117} fill="#091016" stroke="#39515f" />
        <circle r={107} fill={"url(#" + id + "floor)"} />
        <polygon
          points={Array.from({ length: 6 }, (_, i) =>
            [100 * Math.sin((i * Math.PI) / 3), 100 * Math.cos((i * Math.PI) / 3)].join(","),
          ).join(" ")}
          stroke="#617588"
          strokeWidth="1.8"
          fill={"url(#" + id + "pattern)"}
        />
        <g stroke="#527180" fill="none">
          <circle r={75} />
          <circle r={50} />
          <circle r={25} />
          <path d="M-104 0H104M0 -104V104" />
        </g>
        {Array.from({ length: 72 }, (_, n) => (
          <path
            key={n}
            d={n % 3 ? "M0 109V112" : "M0 106V114"}
            stroke={n % 9 ? "#788d9f" : "#ff995e"}
            transform={"rotate(" + n * 5 + ")"}
          />
        ))}
        <text x="85" y="-5" fill="#a5bfd3" fontSize="10">
          X
        </text>
        <text x="6" y="-84" fill="#a5bfd3" fontSize="10">
          Y
        </text>
        <circle r={3} fill="#dff8ff" />
        {config.speed > 0.001 && (
          <path
            d={"M" + x + " " + y + "L" + arrowX + " " + arrowY}
            stroke="#ff9a57"
            strokeWidth="2.5"
            markerEnd={"url(#" + id + "arrow)"}
          />
        )}
        <path d={path} stroke="#72efcf" strokeWidth="2.4" strokeDasharray="4 3" fill="none" />
        {spot && <circle cx={tx} cy={ty} r="9" stroke="#72efcf" fill="#16382f" strokeWidth="2" />}
        <circle cx={x} cy={y} r="11" stroke="#ffb752" fill="none" />
        <circle cx={x} cy={y} r="6" fill="#ff9058" stroke="white" strokeWidth="1.4" />
      </svg>
      <div className="ee-flight-side">
        <Strip
          name="投放手勢"
          active={mode}
          items={[
            ["point", "位置"],
            ["vector", "方向"],
          ]}
          onChange={select}
        />
        <span>
          <i />
          {mode === "point" ? "拖曳設定起點" : "從起點拉出方向與速度"}
        </span>
        <div className="ee-flight-time">
          <b>{spot ? numberAt(hit, 3) + " s" : "—"}</b>
          <small>{"預估觸面時間"}</small>
        </div>
        <div className="ee-flight-xyz">
          <b>
            {numberAt(vel.x)} · {numberAt(vel.y)} · {numberAt(vel.z)}
          </b>
          <small>V₀ [X, Y, Z] m/s</small>
        </div>
      </div>
    </div>
  );
}

export function LaunchDesk({ b }: { b: Engine }) {
  const config = b.launch,
    s = b.sim;
  const r = Math.round(s.geometry.topRadius * 950);
  const limit = handsOff(b);
  const [fine, adjust] = useState<"xyz" | "velocity">("xyz");
  const [part, page] = useState<"place" | "velocity" | "xyz">("place");
  function patch(p: Partial<LaunchSettings>) {
    b.putLaunch(updateLaunch(config, p));
  }
  return (
    <div className="ee-launcher" data-section={part} data-fine={fine}>
      <div className="ee-release-head">
        <BodyMenu b={b} launch />
        <button
          className="ee-icon"
          onClick={() => b.putLaunch({ ...DEFAULT_LAUNCH })}
          aria-label="恢復投球設定"
          title="恢復投球設定"
        >
          <RotateCcw size={16} />
        </button>
      </div>
      <Strip
        name="投球設定"
        className="ee-subgroup"
        items={[
          ["place", "俯視圖"],
          ["xyz", "起點"],
          ["velocity", "速度"],
        ]}
        active={part}
        onChange={(k) => {
          if (k !== "place") adjust(k);
          page(k);
        }}
      />
      <div className="ee-group" data-zone="place">
        <FlightMap b={b} />
        <Presets b={b} />
      </div>
      <Strip
        name="投球設定"
        className="ee-launch-fine"
        items={[
          ["xyz", "釋放位置"],
          ["velocity", "發射速度"],
        ]}
        active={fine}
        onChange={(k) => {
          adjust(k);
          page(k);
        }}
      />
      <div className="ee-group" data-zone="xyz">
        <SectionTitle name="釋放位置" side="LOCAL XYZ" />
        <div className="ee-parameter-grid">
          <Scrub
            label="X"
            min={-r}
            max={r}
            step={1}
            value={config.x * 1000}
            digits={1}
            unit="mm"
            onChange={(v) => patch({ x: v * 0.001 })}
          />
          <Scrub
            label="Y"
            min={-r}
            max={r}
            step={1}
            value={config.y * 1000}
            digits={1}
            unit="mm"
            onChange={(v) => patch({ y: v * 0.001 })}
          />
          <Scrub
            label="釋放高度"
            min={40}
            max={600}
            step={5}
            value={config.height * 1000}
            unit="mm"
            onChange={(v) => patch({ height: v * 0.001 })}
          />
        </div>
      </div>
      <div className="ee-group" data-zone="velocity">
        <SectionTitle name="發射速度" side="V₀" />
        <div className="ee-parameter-grid">
          <Scrub
            label="方位角"
            min={-180}
            max={180}
            step={1}
            value={config.azimuth}
            digits={1}
            unit="°"
            onChange={(v) => patch({ azimuth: v })}
          />
          <Scrub
            label="仰角"
            min={-80}
            max={80}
            step={1}
            value={config.elevation}
            digits={1}
            unit="°"
            onChange={(v) => patch({ elevation: v })}
          />
          <Scrub
            label="初速度"
            min={0}
            max={1.5}
            step={0.01}
            value={config.speed}
            digits={2}
            unit="m/s"
            onChange={(v) => patch({ speed: v })}
          />
        </div>
        <p className="ee-advice">
          {config.aimAtCenter
            ? "已鎖定中心，調整方位角即可解除。"
            : "0° 沿台面 +X，正仰角向上。初速度為零時自由落下。"}{" "}
          虛線假設台面靜止，實際落點會受平台動作與碰撞影響。
        </p>
      </div>
      <div className="ee-launch-now">
        <button
          className="hx-primary"
          data-cast="execute"
          disabled={limit || s.objects.length >= 12}
          onClick={() => {
            releaseBody(b);
            pulse(12);
          }}
        >
          <ArrowUpRight />
          投放<span>{s.objects.length} / 12</span>
        </button>
        <button
          className="hx-key"
          disabled={limit || !s.objects.length}
          aria-label="清空物體"
          title="清空物體"
          onClick={() => {
            s.clearObjects();
            b.refresh();
          }}
        >
          <Trash2 />
        </button>
      </div>
    </div>
  );
}
