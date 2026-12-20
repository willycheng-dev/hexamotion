import { useMemo, useState, type CSSProperties } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  CircleDot,
  Gauge,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Ruler,
} from "lucide-react";
import type { Simulation } from "../lib/simulation";
import type { LabScene } from "../lib/scene";
import { axisKeys, axisNames, displayPose, legs, numberAt, type Channel } from "../lib/signals";
import { HOME, ik, clamp } from "../lib/kinematics";
import { pulse } from "../lib/render-profile";
import { strokeBand } from "../lib/leg-stroke";
import { Horizon } from "./attitude";
import { Dial } from "./engine-parts";
import { Oscilloscope } from "./oscilloscope";
import { LegDrawing } from "./rig-tools";

const axisLabel = ["X 位移", "Y 位移", "升降", "橫滾", "俯仰", "偏航"];
type Props = {
  sim: Simulation;
  rig: LabScene;
  index: number;
  select: (i: number) => void;
};
type Channels = Props & {
  inspect: (i: number) => void;
  fps: number;
  channel: Channel;
  tune: (v: Channel) => void;
};

export function Transport({
  sim,
  rig,
  pause,
}: {
  sim: Simulation;
  rig: LabScene;
  pause: () => void;
}) {
  const frozen = rig.exploded || sim.estop;
  const action = sim.estop
    ? "制動中"
    : rig.exploded
      ? "分解中"
      : sim.paused
        ? "繼續模擬"
        : "暫停模擬";
  return (
    <button
      type="button"
      className="cs-transport"
      data-time-toggle=""
      disabled={frozen}
      data-hold={sim.paused || frozen}
      aria-label={action}
      title={action}
      onClick={pause}
    >
      {sim.paused ? <Play size={15} /> : <Pause size={15} />}
      <span>{action}</span>
    </button>
  );
}

function LiveAxes({ sim, channel, tune }: Pick<Channels, "sim" | "channel" | "tune">) {
  const col = (start: number) => (
    <div className="cs-radials">
      {axisKeys.slice(start, start + 3).map((key, j) => {
        const i = j + start,
          unit = start ? "°" : "mm",
          raw = numberAt(displayPose(sim.pose, i));
        return (
          <button
            type="button"
            data-axis={key}
            key={key}
            aria-pressed={key === channel}
            aria-label={axisLabel[i] + " " + raw + " " + unit}
            title={axisLabel[i]}
            onClick={() => {
              tune(key);
              pulse(6);
            }}
          >
            <span>
              {axisNames[i]}
              <em>{unit}</em>
            </span>
            <b>{raw}</b>
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="cs-face">
      {col(0)}
      <Horizon pose={sim.pose} target={sim.target} />
      {col(3)}
    </div>
  );
}

function LegBank({ sim, inspect }: Pick<Channels, "sim" | "inspect">) {
  const { minLength, maxLength } = sim.geometry;
  const val = (v: number) => 100 * clamp((v - minLength) / (maxLength - minLength), 0, 1) + "%";
  return (
    <div className="cs-leg-bank">
      {sim.actuators.map((a, i) => {
        const len = numberAt(a.length * 1000, 1);
        return (
          <button
            type="button"
            data-rod={i}
            key={i}
            onClick={() => {
              inspect(i);
              pulse();
            }}
            aria-label={legs[i] + " · " + len + " mm"}
            style={{ "--u": val(a.length), "--goal": val(a.target) } as CSSProperties}
          >
            <span>{legs[i]}</span>
            <i aria-hidden="true">
              <i />
            </i>
            <b>{len}</b>
            <ChevronRight size={14} />
          </button>
        );
      })}
    </div>
  );
}

export function StudioTelemetry(p: Channels) {
  const { sim, channel, tune, inspect, select, fps, index } = p;
  const [expanded, full] = useState(false);
  const [bottom, switcher] = useState(false);
  return (
    <div className="cs-telemetry" data-full={expanded} data-motors={bottom}>
      <div className="cs-overview">
        <div className="sensor-switch cs-source" role="group" aria-label="即時讀數">
          <button data-bank="axes" aria-pressed={!bottom} onClick={() => switcher(false)}>
            <Gauge size={15} />
            姿態
          </button>
          <button data-bank="legs" aria-pressed={bottom} onClick={() => switcher(true)}>
            <Ruler size={15} />
            致動器
          </button>
        </div>
        <div className="cs-subhead cs-attitude-label">
          <Gauge />
          平台姿態<span>6 DOF</span>
        </div>
        <LiveAxes sim={sim} channel={channel} tune={tune} />
        <div className="cs-subhead cs-linear-label">
          <Ruler />
          致動器行程<span>mm</span>
        </div>
        <LegBank sim={sim} inspect={inspect} />
      </div>
      <div className="cs-scope">
        <div className="cs-readout-bar">
          <div className="cs-subhead">
            <Activity />
            即時訊號
          </div>
          <time>{numberAt(sim.time, 1)} s</time>
          <span>{fps || "—"} FPS</span>
        </div>
        <Oscilloscope
          b={{ sim, onSelect: select }}
          index={index}
          expanded={expanded}
          expand={() => full(!expanded)}
          channel={channel}
          onChannel={tune}
        />
        <div className="cs-sampling">
          <span>
            <Radio size={15} />
            240 Hz <small>物理</small>
          </span>
          <span>
            30 Hz <small>取樣</small>
          </span>
          <a href={import.meta.env.BASE_URL + "?panel=engineering"}>
            工程臺
            <ArrowUpRight size={15} />
          </a>
        </div>
      </div>
    </div>
  );
}

function ActuatorReadout({ sim, index }: { sim: Simulation; index: number }) {
  const a = sim.actuators[index];
  const items = [
    ["實際長度", a.length * 1000, "mm"],
    ["伺服指令", a.command * 1000, "mm"],
    ["軸向推力", a.force, "N"],
    ["伸縮速度", a.velocity * 1000, "mm/s"],
  ] as const;
  return (
    <dl className="cs-rod-values">
      {items.map(([label, value, unit]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {numberAt(value)}
            <em>{unit}</em>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function LegRuler({
  sim: s,
  rig,
  index: i,
  sync,
}: {
  sim: Simulation;
  rig: LabScene;
  index: number;
  sync: () => void;
}) {
  const a = s.actuators[i],
    g = s.geometry;
  const [out, report] = useState<number | null>(null);
  const origin = ik(HOME, g, s.basePose)[i] * 1000;
  const set = ik(s.target, g, s.basePose);
  // The interval depends on the *other five* requested lengths. Moving this
  // target alone must not shift the scale under the pointer.
  const fixed = set.map((n, k) => (k === i ? 0 : Math.round(n * 10000))).join(".");
  const disabled = s.estop || rig.exploded;
  const { low, high } = useMemo(
    () =>
      s.auto
        ? { low: g.minLength * 1000, high: g.maxLength * 1000 }
        : strokeBand(s.target, i, g, s.basePose),
    [s, i, g, fixed, disabled, s.auto],
  );
  const target = set[i] * 1000,
    locked = disabled || s.auto || !(high > low);
  const available = origin >= low && origin <= high;
  function move(n: number, stream = false) {
    if (locked) return;
    if (!s.setActuator(i, n / 1000, stream)) {
      report(n);
      pulse(15);
      return;
    }
    report(null);
    sync();
  }
  return (
    <div className="cs-ruler">
      <Dial
        id={"rod-" + i}
        label="目標腿長"
        unit="mm"
        value={target}
        step={0.5}
        digits={2}
        min={low}
        max={Math.max(high, low)}
        ink="var(--v8-hot)"
        actual={a.length * 1000}
        disabled={locked}
        reset={available ? origin : undefined}
        change={move}
        onOutside={report}
      />
      <div className="cs-band">
        <span>{numberAt(low, 1)}</span>
        <small>mm</small>
        <span>{numberAt(high, 1)}</span>
      </div>
      <div className="cs-tuning">
        <div role="status" data-limit={out != null}>
          {s.estop ? (
            "解除制動後才能調整。"
          ) : rig.exploded ? (
            "組裝後才能調整。"
          ) : s.auto ? (
            "請先停用自動置中。"
          ) : locked ? (
            "目前姿態沒有可調行程。"
          ) : out != null ? (
            <>{numberAt(out, 1)} mm · 超出可調範圍</>
          ) : s.paused ? (
            "已暫停，繼續後才會移動。"
          ) : (
            "只調這一支，其他五支保持目標長度。"
          )}
        </div>
        {s.auto ? (
          <button
            disabled={disabled}
            onClick={() => {
              s.setAuto(false);
              sync();
            }}
          >
            停止自動置中
          </button>
        ) : (
          <button
            data-rod-home=""
            title="回到原點腿長"
            disabled={locked || !available}
            onClick={() => move(origin)}
          >
            <RotateCcw size={15} />
            復位
          </button>
        )}
      </div>
    </div>
  );
}

export function StudioRod(
  p: Props & {
    focus: () => void;
    sync: () => void;
    back: () => void;
    manual: boolean;
    free: () => void;
    chart: () => void;
  },
) {
  const { sim, rig, index, select, manual } = p;
  return (
    <div className="cs-rod" data-readonly={!manual}>
      <div className="cs-rod-stack">
        <div className="cs-rod-nav">
          <button type="button" data-overview="" onClick={p.back}>
            <ArrowLeft size={16} />
            即時遙測
          </button>
          <time>{numberAt(sim.time, 1)} s</time>
        </div>
        <LegDrawing rig={rig} i={index} focus={p.focus} />
        <RodSignal sim={sim} i={index} open={p.chart} />
        <div className="sensor-switch cs-rod-targets" role="group" aria-label="選擇致動器">
          {legs.map((key, j) => (
            <button
              key={key}
              data-actuator={j}
              aria-pressed={index === j}
              onClick={() => {
                select(j);
                pulse(7);
              }}
            >
              {key}
            </button>
          ))}
        </div>
      </div>
      <div className="cs-rod-info">
        <div className="cs-subhead">
          <CircleDot />
          致動器讀數<span>{legs[index]}</span>
        </div>
        <ActuatorReadout sim={sim} index={index} />
        {manual ? (
          <LegRuler key={index} sim={sim} rig={rig} index={index} sync={p.sync} />
        ) : (
          <div className="cs-scene-lock">
            <p>場景正在控制六支致動器。回到自由操控後，可以單獨調整腿長。</p>
            <button type="button" data-manual-return="" disabled={sim.estop} onClick={p.free}>
              自由操控
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// A four-second view into the same physical samples as the oscilloscope.
// Time continues left-to-right even when the first four seconds aren't full.
function RodSignal({ sim, i, open }: { sim: Simulation; i: number; open: () => void }) {
  const rows = sim.history.slice(-121);
  const from = Math.max(0, (rows.at(-1)?.t ?? 0) - 4);
  let floor = Infinity,
    ceiling = -Infinity;
  for (const row of rows) {
    floor = Math.min(floor, row.lengths[i], row.targets[i], row.commands[i]);
    ceiling = Math.max(ceiling, row.lengths[i], row.targets[i], row.commands[i]);
  }
  if (!Number.isFinite(floor + ceiling)) floor = ceiling = sim.actuators[i].length * 1000;
  const middle = (floor + ceiling) * 0.5;
  const half = Math.max(0.5, (ceiling - floor) * 0.57);
  const path = (channel: "lengths" | "targets" | "commands") =>
    rows
      .map((sample, k) => {
        const x = clamp((sample.t - from) * 100, 0, 400);
        const y = 40 - (40 * (sample[channel][i] - middle)) / half;
        return (k ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
      })
      .join("");
  const label = "在示波器比較實際長度、目標和伺服指令";
  return (
    <button type="button" className="cs-rod-signal" aria-label={label} title={label} onClick={open}>
      <span className="cs-rod-legend">
        <span>實際</span>
        <span>目標</span>
        <span>伺服</span>
        <small>mm　·　4 s</small>
        <ArrowUpRight size={15} />
      </span>
      <span className="cs-rod-trace" aria-hidden="true">
        <svg viewBox="0 0 400 80" preserveAspectRatio="none">
          <path
            d="M0 1H400 M0 40H400 M0 79H400 M100 0V80 M200 0V80 M300 0V80"
            stroke="#2e424f"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={path("lengths")}
            fill="none"
            stroke="#70eed5"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={path("targets")}
            fill="none"
            stroke="#ffa66b"
            strokeWidth={1.6}
            strokeDasharray="6 6"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={path("commands")}
            fill="none"
            stroke="#B6C8FF"
            strokeWidth={1.6}
            strokeDasharray="2 4"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span>{numberAt(middle + half, 1)}</span>
        <span>{numberAt(middle - half, 1)}</span>
      </span>
    </button>
  );
}
