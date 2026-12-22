import { useState } from "react";
import {
  Activity,
  ChartNoAxesCombined,
  Check,
  Cpu,
  Crosshair,
  FlaskConical,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Square,
} from "lucide-react";
import {
  DEFAULT_CONTROL,
  predictionLimits,
  type ControllerSettings,
  type ControllerKind,
} from "../lib/controllers";
import { clamp, DEG } from "../lib/kinematics";
import { numberAt, signal, signalWindow } from "../lib/signals";
import { families } from "../lib/studies";
import { pulse } from "../lib/render-profile";
import { LabInfo, LabTabs, LabTitle, LabWindow } from "./lab-chrome";
import { Scrub, type Bench } from "./bench";
import { handsOff } from "./engine-model";
import { DataList, Readouts, Strip } from "./engine-parts";
import { TracePlot } from "./oscilloscope";
import { Comparison, SettingsStamp } from "./study-panels";
import { useStudy } from "./use-study";

const tabs = [
  ["tune", "調校", SlidersHorizontal],
  ["response", "即時響應", ChartNoAxesCombined],
  ["compare", "比較", FlaskConical],
] as const;
const description: Record<ControllerKind, string> = {
  PID: "依球的位置、速度與累積誤差調整傾角。輸出飽和時暫停累積積分。",
  "Cascaded PID": "外圈算出目標球速，內圈用速度誤差決定平台傾角。",
  LQR: "依球體慣量、重力與取樣率求解離散 Riccati 方程式，取得位置和速度增益。",
  MPC: "預測接下來一段時間的球路，限制傾角並執行第一步。每次更新都重新計算。",
  Adaptive: "球離目標較遠時放大比例增益，靠近後逐步減小。倍率介於 0.75 和 1.3 之間。",
};
export function useControlLab(visible: boolean) {
  const run = useStudy(visible);
  const [pair, switchPair] = useState<"family" | "pair">("family");
  const [reference, save] = useState<ControllerSettings | null>(null);
  const [page, show] = useState<(typeof tabs)[number][0]>("tune");
  return { run, reference, save, page, show, pair, switchPair };
}
type Model = ReturnType<typeof useControlLab>;
function output(c: ControllerSettings) {
  if (c.kind === "LQR") return "Q [1, 0.7] · R 3";
  if (c.kind === "MPC") return "Δt 35 ms · " + numberAt(c.horizon * 0.035, 2) + " s";
  if (c.kind === "Cascaded PID") return "V ± 0.25 m/s";
  return "Kp  /  Ki  /  Kd";
}
function Tune({ b, model }: { b: Bench; model: Model }) {
  const s = b.sim,
    c = s.control;
  const stop = handsOff(b);
  function patch(part: Partial<ControllerSettings>) {
    if (handsOff(b)) return;
    const reset = part.rate != null || part.kind != null;
    Object.assign(c, part);
    if (reset) {
      s.controller.reset();
      s.controller.setTimeStep(1 / c.rate, s.rollingResponse);
    }
    b.refresh();
  }
  const equal = model.reference && JSON.stringify(model.reference) === JSON.stringify(c);
  return (
    <section className="lab-tune lab-shelf" data-algorithm={c.kind}>
      <LabTitle title="回授控制" label={output(c)} icon={Cpu}>
        <LabInfo title="控制器設定">
          <p>{description[c.kind]}</p>
          <p>
            拖曳滑桿即可即時調整，雙擊可還原單一項目。阻尼比會改變致動器追隨命令的速度與超調量。
          </p>
          <p>控制頻率只改變回授更新間距。物理模擬維持每秒 240 步。</p>
        </LabInfo>
      </LabTitle>
      <Strip
        className="ctl-types"
        name="演算法"
        active={c.kind}
        items={families.map((k) => [k, k] as const)}
        disabled={stop}
        onChange={(v) => patch({ kind: v })}
      />
      <div className="ctl-text" key={c.kind}>
        {description[c.kind]}
      </div>
      <div className="ctl-knobs">
        {c.kind === "MPC" ? (
          <>
            <Scrub
              label="預測步數"
              min={predictionLimits.min}
              max={predictionLimits.max}
              step={1}
              value={c.horizon}
              reset={30}
              disabled={stop}
              onChange={(v) => patch({ horizon: Math.round(v) })}
            />
            <DataList
              items={[
                ["預測長度", numberAt(0.035 * c.horizon, 3), "s"],
                ["投影殘差 X", numberAt(s.controller.mpc[0].residual, 5)],
                ["投影殘差 Y", numberAt(s.controller.mpc[1].residual, 5)],
              ]}
            />
          </>
        ) : c.kind === "LQR" ? (
          <>
            <DataList
              items={[
                ["位置增益", numberAt(s.controller.gain[0], 5)],
                ["速度增益", numberAt(s.controller.gain[1], 5)],
                ["取樣間隔", numberAt(1000 / c.rate, 3), "ms"],
              ]}
            />
          </>
        ) : (
          (
            [
              ["kp", "Kp", 3, 0.05],
              ["ki", "Ki", 0.5, 0.005],
              ["kd", "Kd", 2, 0.025],
            ] as const
          ).map(([key, label, max, step]) => (
            <Scrub
              key={key}
              label={label}
              min={0}
              max={max}
              step={step}
              digits={3}
              reset={DEFAULT_CONTROL[key]}
              value={c[key]}
              disabled={stop}
              onChange={(v) => patch({ [key]: v })}
            />
          ))
        )}
        <Scrub
          label="伺服阻尼"
          min={0.6}
          max={1.8}
          step={0.05}
          digits={2}
          reset={DEFAULT_CONTROL.damping}
          unit="ζ"
          value={c.damping}
          disabled={stop}
          onChange={(damping) => patch({ damping })}
        />
      </div>
      <div className="ctl-rate">
        <strong>控制頻率</strong>
        <Strip
          name="控制頻率"
          active={String(c.rate)}
          items={[
            ["60", "60 Hz"],
            ["120", "120 Hz"],
            ["240", "240 Hz"],
          ]}
          disabled={stop}
          onChange={(v) => patch({ rate: +v })}
        />
      </div>
      <div className="lab-pair ctl-actions">
        <button
          className="hx-key"
          data-control="reference"
          aria-pressed={!!equal}
          onClick={() => {
            model.save({ ...c });
            pulse(10);
          }}
        >
          {equal ? <Check /> : <Save />}
          {equal ? "已記下 A" : "記下 A"}
        </button>
        <button
          className="hx-key"
          data-control="defaults"
          disabled={stop}
          onClick={() => {
            const { kind, kp, kd, ki, rate, horizon, damping } = DEFAULT_CONTROL;
            patch({ kind, kp, ki, kd, rate, horizon, damping });
            pulse();
          }}
        >
          <RotateCcw />
          還原參數
        </button>
      </div>
      {model.reference && (
        <button
          className="ctl-baseline"
          data-control="apply-a"
          disabled={stop || !!equal}
          onClick={() => {
            if (model.reference) patch({ ...model.reference });
          }}
        >
          <SettingsStamp c={model.reference} label="A" />
          <span>套用</span>
        </button>
      )}
    </section>
  );
}

function Targeting({ b }: { b: Bench }) {
  const s = b.sim;
  const ball = s.ball,
    valid = !!ball && !ball.lost;
  const x = ball?.x ?? 0,
    y = ball?.y ?? 0;
  const range = s.geometry.topRadius;
  const q = 51 / range,
    tx = clamp(x * q, -56, 56),
    ty = clamp(-y * q, -56, 56);
  const active = s.activeTask === "center";
  return (
    <div className="ctl-radar" data-tracking={active} data-detected={valid}>
      <svg viewBox="-62 -62 124 124" aria-label="球體位置" role="img">
        <circle r="58" fill="#15171a" stroke="#585a5f" />
        {[14, 28, 42, 51].map((k) => (
          <circle key={k} r={k} stroke="#3e4045" fill="none" />
        ))}
        <path d="M-55 0H55M0 -55V55" stroke="#66686d" />
        <path d="M-7 0h14M0 -7V7" stroke="#7df5d5" strokeWidth="2" />
        {Array.from({ length: 36 }, (_, i) => (
          <path
            d={i % 3 ? "M0 -58v3" : "M0 -58v6"}
            key={i}
            stroke="#86888e"
            transform={"rotate(" + 10 * i + ")"}
          />
        ))}
        {valid && (
          <>
            <path d={"M0 0L" + tx + " " + ty} stroke="#ffc39a" strokeDasharray="3 2" />
            <circle cx={tx} cy={ty} r="9" fill="#ffa47533" />
            <circle cx={tx} cy={ty} r="4" stroke="#ffdbc0" fill="#ff9256" />
          </>
        )}
      </svg>
      <div>
        <h3>{valid ? s.control.kind : "等待投球"}</h3>
        <span>{valid ? (ball.contact ? "接觸台面" : "未接觸台面") : "即時球體位置"}</span>
        <b>
          {valid ? numberAt(1e3 * Math.hypot(x, y), 1) : "—"} <small>mm</small>
        </b>
      </div>
      <button
        className="hx-primary"
        data-control="center"
        aria-pressed={active && valid}
        disabled={handsOff(b) || (!valid && s.objects.length >= 12)}
        onClick={() => {
          if (handsOff(b)) return;
          if (!valid && s.spawn("ball", 0.1, -0.065, 0.08, 0.025, 0.015) === undefined) return;
          s.setAuto(!(active && valid));
          s.paused = false;
          b.refresh();
          pulse(9);
        }}
      >
        {active && valid ? <Square /> : <Crosshair />}
        {!valid ? "投球並置中" : active ? "停止控制" : "自動置中"}
      </button>
    </div>
  );
}
function Live({ b }: { b: Bench }) {
  const [show, switchTo] = useState<"pitch" | "ball" | "speed">("pitch");
  const sim = b.sim;
  const count = sim.rmsCount;
  const trace = signal(signalWindow(sim, 6), show);
  return (
    <section className="lab-live lab-shelf">
      <LabTitle title="即時響應" label={sim.dynamic ? "DYNAMICS" : "FK"} icon={Activity} />
      <Targeting b={b} />
      <Strip
        name="量測訊號"
        active={show}
        items={[
          ["pitch", "俯仰角"],
          ["ball", "球心"],
          ["speed", "球速"],
        ]}
        onChange={switchTo}
      />
      <div className="ctl-plot">
        <TracePlot key={show} data={trace} period={6} label={sim.paused ? "PAUSE" : "LIVE"} />
      </div>
      <Readouts
        items={[
          ["穩定時間", numberAt(sim.settled ?? undefined, 2), "s"],
          ["均方根誤差", count ? numberAt(Math.sqrt(sim.rmsSum / count) * 1000, 2) : "—", "mm"],
          ["最大誤差", count ? numberAt(sim.maxError * 1000, 2) : "—", "mm"],
          ["最大傾角", count ? numberAt(sim.peakTilt / DEG, 2) : "—", "°"],
          ["機械功", numberAt(sim.energy, 2), "J"],
          ["控制頻率", sim.control.rate, "Hz"],
        ]}
      />
    </section>
  );
}
export function ControllerWindow({
  model,
  b,
  close,
}: {
  model: Model;
  b: Bench;
  close: () => void;
}) {
  const { run, page, show, reference, save } = model;
  return (
    <LabWindow
      name="controller"
      icon={Cpu}
      title="控制器"
      code="FEEDBACK"
      b={b}
      close={close}
      nav={<LabTabs name="控制器" items={tabs} value={page} change={show} />}
    >
      {page === "compare" ? (
        <Comparison
          b={b}
          mode={model.pair}
          choose={model.switchPair}
          reference={reference}
          setA={save}
          run={run}
          goTune={() => show("tune")}
        />
      ) : (
        <div className="lab-controller" data-ctl={page}>
          <Tune b={b} model={model} />
          <Live b={b} />
        </div>
      )}
    </LabWindow>
  );
}
