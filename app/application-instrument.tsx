import { useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, BookOpen, ChartNoAxesCombined, ChevronDown, Info, X } from "lucide-react";
import { Horizon } from "./attitude";
import { Flyout } from "./console-elements";
import type { ApplicationPlane, ApplicationSession } from "../lib/applications";
import { clamp } from "../lib/kinematics";
import type { Simulation } from "../lib/simulation";
import "./application-instrument.css";

function Reticle({ plane }: { plane: ApplicationPlane }) {
  const span = plane.span,
    scale = 25 / span,
    x = clamp(plane.x * scale, -42, 42),
    y = clamp(-plane.y * scale, -25, 25);
  const offScale = x !== plane.x * scale || y !== -plane.y * scale;
  return (
    <svg
      viewBox="0 0 120 64"
      aria-label={"測點 X " + plane.x.toFixed(2) + "、Y " + plane.y.toFixed(2) + " " + plane.unit}
    >
      <rect x=".5" y=".5" width="119" height="63" rx="8" fill="#131519" stroke="#383b3f" />
      <path d="M14 7h6m-6 0v6m86-6h6v6m-92 39v5h6m80 0h6v-5" fill="none" stroke="#8d8f92" />
      <g transform="translate(60 32)" fill="none">
        {Array.from({ length: 36 }, (_, i) => (
          <path
            key={i}
            d={i % 3 ? "M0 -27v1.6" : "M0 -29v4"}
            stroke={i % 3 ? "#476e85" : "#bfc2c7"}
            transform={"rotate(" + i * 10 + ")"}
          />
        ))}
        <path d="M-45 0h90M0 -25v50" stroke="#8db7d8" strokeWidth=".85" strokeDasharray="2.2 3" />
        <circle r="12.5" stroke="#4e5055" strokeWidth=".75" />
        <circle r="25" stroke="#a3a5a8" strokeWidth=".75" />
        {plane.radius !== undefined && (
          <circle
            r={plane.radius * scale}
            stroke="#68e8c6"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
        )}
        <path d={"M0 0L" + x + " " + y} stroke="#ff9962" strokeWidth="1" opacity=".75" />
        <circle cx={x} cy={y} r="6.4" fill="#ff7e3a28" stroke="#ffa376" strokeWidth=".55" />
        <circle
          cx={x}
          cy={y}
          r="3.6"
          fill={offScale ? "#ff6727" : "#ff965a"}
          stroke="#ffe3cf"
          strokeWidth="1.3"
        />
      </g>
    </svg>
  );
}

type Sample = { time: number; value: number };
function Signal({ sim, apps }: { sim: Simulation; apps: ApplicationSession }) {
  const [samples, setSamples] = useState<Sample[]>([]),
    id = apps.current.id;
  useEffect(() => {
    setSamples([]);
    const take = () =>
      setSamples((prev) => {
        const time = sim.time,
          value = apps.metric.value,
          last = prev.at(-1);
        if (!Number.isFinite(value) || last?.time === time) return prev;
        const keep = last && last.time < time ? prev.filter((s) => s.time >= time - 6) : [];
        return [...keep, { time, value }];
      });
    take();
    const timer = setInterval(take, 95);
    return () => clearInterval(timer);
  }, [sim, apps, id]);
  const factor = id === "vibration";
  const nominal = factor ? 4 : id === "seismic" ? 10 : 30;
  const range = Math.max(nominal, ...samples.map((s) => Math.abs(s.value)));
  const y = (val: number) => (factor ? 54 - (46 * val) / range : 31 - (23 * val) / range);
  const now = samples.at(-1)?.time ?? 0;
  const points = samples
    .map((s) => [(109 + (s.time - now) * 16).toFixed(2), y(s.value).toFixed(2)].join(","))
    .join(" ");
  return (
    <svg viewBox="0 0 120 64" aria-label="最近六個模擬秒的量測變化">
      <rect x=".5" y=".5" width="119" height="63" rx="8" fill="#131519" stroke="#383b3f" />
      <path
        d="M12 8v46h98M12 31h98M36 8v46m24-46v46m24-46v46m24-46v46"
        stroke="#4a4d52"
        fill="none"
        strokeWidth=".65"
      />
      <path d={"M12 " + y(0) + "h98"} stroke="#7d7f85" strokeWidth=".8" />
      <polyline
        points={points}
        fill="none"
        stroke="#61e0cf"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {samples.length > 0 && (
        <circle cx="109" cy={y(samples[samples.length - 1].value)} r="2.3" fill="#ffa16f" />
      )}
    </svg>
  );
}

type Sensors = { sim: Simulation; apps: ApplicationSession };
export function ApplicationInstrument({ sim, apps }: Sensors) {
  const current = apps.current;
  const reading = apps.metric,
    plane = apps.planarReading;
  const attitude = ["flight", "driving", "marine", "rail"].includes(current.id);
  const title = attitude ? "地平儀" : plane ? "位置量測" : "響應波形";
  const number = Math.abs(reading.value) < 0.005 ? 0 : reading.value;
  const velocity = ["flight", "driving", "rail"].includes(current.id);
  const marine = current.id === "marine";
  const aux = velocity
    ? Math.round(apps.world.speed * 3.6) + " km/h"
    : marine
      ? (apps.world.baseHeave * 100).toFixed(2) + " m"
      : plane
        ? "Δ " + plane.x.toFixed(1) + " · " + plane.y.toFixed(1) + " " + plane.unit
        : "6 s";
  return (
    <div
      className="application-instrument"
      data-gauge={attitude ? "attitude" : plane ? "position" : "wave"}
      aria-label={title + " · " + reading.label}
    >
      <div className="ai-optic" title={title}>
        {attitude ? (
          <Horizon pose={sim.pose} target={marine ? sim.basePose : sim.target} />
        ) : plane ? (
          <Reticle plane={plane} />
        ) : (
          <Signal sim={sim} apps={apps} />
        )}
      </div>
      <div className="ai-reading">
        <span>{reading.label}</span>
        <strong>
          {number.toFixed(Math.abs(number) < 1 ? 2 : 1)}
          {/^[°%]$/.test(reading.unit) ? "" : " "}
          <small>{reading.unit}</small>
        </strong>
        <b className="ai-aux">
          {velocity
            ? current.id === "flight"
              ? "地速"
              : "車速"
            : marine
              ? "船舶升沉"
              : plane
                ? null
                : "取樣窗"}{" "}
          {aux}
        </b>
      </div>
    </div>
  );
}
export function SceneBrief({
  apps,
  sim,
  leave,
  blocked,
  mobile,
}: {
  leave: () => void;
  blocked: boolean;
  mobile?: { title: string; subtitle: string; icon: ReactNode };
} & Sensors) {
  const app = apps.current;
  const note =
    app.id === "seismic"
      ? "樓層側移放大 90 倍"
      : app.id === "marine"
        ? "橘色虛線為船身姿態，白線為台面姿態。"
        : ["rail", "driving", "flight"].includes(app.id)
          ? "橘色虛線為目標姿態，白線為台面姿態。"
          : apps.planarReading
            ? "十字中心為參考位置，橘點為當前量測位置。"
            : "顯示最近六秒的模擬量測。";
  const about = (
    <>
      <p>{app.description}</p>
      <p>{note}</p>
      <div className="sb-detail">{apps.metric.detail}</div>
      <div className="sb-sources">
        <a href={import.meta.env.BASE_URL + "?reference=credits:" + app.id} className="sb-credits">
          <BookOpen size={16} />
          情境素材來源
        </a>
        {app.source && (
          <a className="coach-link" href={app.source.url} target="_blank" rel="noreferrer">
            <ArrowUpRight size={17} />
            {app.source.label}
          </a>
        )}
      </div>
    </>
  );
  if (mobile)
    return (
      <Flyout
        title={app.title}
        className="sb-phone"
        label={mobile.title + " · 場景觀測"}
        name="sb-description"
        placement="start"
        trigger={
          <>
            {mobile.icon}
            <span className="sb-name">
              <small>{mobile.subtitle}</small>
              <span>{mobile.title}</span>
            </span>
            <ChevronDown aria-hidden="true" size={15} />
          </>
        }
      >
        {(close) => (
          <>
            <ApplicationInstrument sim={sim} apps={apps} />
            {about}
            <button
              className="sb-exit"
              disabled={blocked}
              onClick={() => {
                close();
                leave();
              }}
            >
              <X size={15} />
              返回自由操控
            </button>
          </>
        )}
      </Flyout>
    );
  return (
    <section className="scene-brief">
      <div className="sb-row">
        <h3>
          <ChartNoAxesCombined size={16} />
          場景觀測
        </h3>
        <Flyout
          title={app.title}
          label="場景原理與量測"
          className="sb-info"
          name="sb-description"
          trigger={<Info size={17} />}
        >
          {about}
        </Flyout>
        <button
          className="sb-leave"
          title="返回自由操控"
          aria-label="退出場景"
          disabled={blocked}
          onClick={leave}
        >
          <X size={14} />
          <span>退出場景</span>
        </button>
      </div>
      <ApplicationInstrument sim={sim} apps={apps} />
    </section>
  );
}
