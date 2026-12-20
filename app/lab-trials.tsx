import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  Activity,
  ArrowDownToDot,
  Axis3d,
  CircleDot,
  CircleStop,
  Crosshair,
  IterationCw,
  Move3d,
  Pause,
  Play,
  ScanLine,
  TriangleAlert,
  Waves,
  Zap,
} from "lucide-react";
import { clamp, DEG, HOME } from "../lib/kinematics";
import { DT, SCENARIOS, Simulation } from "../lib/simulation";
import { legName, numberAt } from "../lib/signals";
import { pulse, quietMotion } from "../lib/render-profile";
import type { Bench } from "./bench";
import { Strip } from "./engine-parts";
import { handsOff } from "./engine-model";
import { LabInfo } from "./lab-chrome";
import { LabMonitor } from "./lab-monitor";

const samples = [
  ["basic", Move3d, "六軸巡航", "觀察台面同時平移與旋轉。七秒後自動回到原點。"],
  ["dance", Activity, "六腿波動", "六支缸依序伸縮，相鄰兩腿相差 60°。正運動學把腿長換成台面姿態。"],
  ["tracking", Axis3d, "空間循跡", "平台沿六個不同頻率的指令移動。比較目標姿態與實際姿態。"],
  ["singularity", ScanLine, "極限掃描", "邊升高邊偏轉，觀察行程餘量與條件數如何改變。"],
  ["drop", ArrowDownToDot, "自由落球", "從台面上方釋放乒乓球，觀察落下、碰撞和每一次反彈。"],
  ["recovery", CircleDot, "邊緣救球", "讓帶有初速的球落在台面外側，觀察控制器能否及時把球接回來。"],
  ["disturbance", Zap, "抗擾測試", "每兩秒對台面施加一次線衝量，觀察偏移與恢復。"],
  ["sea", Waves, "船體補償", "底座隨波浪搖晃，六腿持續補償，讓台面盡量維持水平。"],
  ["failure", TriangleAlert, "單腿失效", "切斷 A03 的軸向驅動。觀察其餘五腿的受力，平台可能失穩。"],
  ["estop", CircleStop, "制動測試", "第三秒切斷控制指令，觀察制動後的慣性。需要手動解除制動。"],
] as const;
const groups = [
  ["travel", "機構運動"],
  ["response", "球體與擾動"],
  ["interlock", "故障與制動"],
] as const;
type Example = (typeof samples)[number][0];
const ids: Record<(typeof groups)[number][0], number[]> = {
  travel: [0, 1, 2, 3],
  response: [4, 5, 6, 7],
  interlock: [8, 9],
};
export function startTrial(s: Simulation, id: Example) {
  // Unlike the task switches in the engineering rack, these are repeatable
  // experiments. The base, elapsed time and dropped objects start at home.
  s.fixtureId = "manual";
  s.seed = 137;
  if (id === "sea" || id === "tracking") s.initialize();
  s.runScenario(id);
  s.paused = false;
}

function model(b: Bench, id: Example) {
  const s = b.sim;
  const test = new Simulation();
  Object.assign(test, {
    control: { ...s.control },
    geometry: { ...s.geometry },
    payloadOffset: s.payloadOffset,
    dynamic: s.dynamic,
    friction: s.friction,
    restitution: s.restitution,
    gravity: s.gravity,
    airDrag: s.airDrag,
    ballMass: s.ballMass,
    rollingDamping: s.rollingDamping,
  });
  startTrial(test, id);
  return test;
}
function LiveStrokes({ s }: { s: Simulation }) {
  const g = s.geometry;
  return (
    <div className="trial-strokes">
      {s.actuators.map((leg, i) => {
        const fill = clamp((leg.length - g.minLength) / (g.maxLength - g.minLength), 0, 1);
        return (
          <span
            data-qa-text
            key={i}
            data-failed={leg.failed}
            style={{ "--fraction": fill } as CSSProperties}
          >
            <b>{legName(i)}</b>
            <i />
            <em>{numberAt(leg.length * 1000, 1)}</em>
          </span>
        );
      })}
    </div>
  );
}
function trialMetric(id: Example, s: Simulation) {
  switch (id) {
    case "failure":
      return ["A03", numberAt(s.actuators[2].force, 1) + " N"];
    case "drop":
      return ["Z", numberAt(s.ball?.z !== undefined ? s.ball.z * 1000 : NaN, 1) + " mm"];
    case "recovery":
      return ["Δr", numberAt(s.ball?.error !== undefined ? s.ball.error * 1000 : NaN, 1) + " mm"];
    case "singularity":
      return ["κ", numberAt(s.condition, 2)];
    case "sea":
      return [
        "Roll",
        numberAt(s.basePose[3] / DEG, 1) + "° → " + numberAt(s.pose[3] / DEG, 1) + "°",
      ];
    case "tracking":
      return ["ΔY", numberAt((s.pose[1] - s.target[1]) * 1000, 2) + " mm"];
    case "estop":
      return ["Brake", s.estop ? "ON" : "OFF"];
    case "dance":
      return ["A01", numberAt(s.actuators[0].length * 1000, 1) + " mm"];
    default:
      return ["ΔZ", numberAt((s.pose[2] - HOME[2]) * 1000, 2) + " mm"];
  }
}

export function Trials({ b, close }: { b: Bench; close: () => void }) {
  const [family, select] = useState<(typeof groups)[number][0]>("travel");
  const [index, choose] = useState(0);
  const [stopped, stop] = useState(quietMotion);
  const [generation, restart] = useState(0);
  const [id, Icon, name, story] = samples[index];
  const rows = ids[family];
  const source = SCENARIOS.find(([k]) => id === k)!;
  const active = useRef<Simulation | null>(null);
  const bank = useRef(0);
  const frozen = stopped || b.sim.estop || b.toggles.exploded;
  useLayoutEffect(() => {
    const s = model(b, id);
    active.current = s;
    bank.current = 0;
    return () => {
      s.dispose();
      active.current = null;
    };
  }, [b.sim, id, generation]);
  function frame(elapsed: number) {
    const s = active.current;
    if (!s) return b.sim.view();
    s.paused = frozen || s.estop;
    if (!s.paused) {
      if (s.time >= (id === "singularity" ? 20 : 9)) startTrial(s, id);
      bank.current += elapsed;
      while (bank.current >= DT) {
        bank.current -= DT;
        s.tick();
        if (id === "basic" && s.scenario === "basic" && s.scenarioTime > 7) s.home();
        if (s.estop) {
          s.paused = true;
          break;
        }
      }
    }
    return s.view();
  }
  function run() {
    if (handsOff(b) || b.sim.recording) return;
    b.session.cancel();
    b.session.run = null;
    b.setManip("off");
    startTrial(b.sim, id);
    pulse(11);
    b.refresh();
    close();
  }
  const test = active.current;
  const [label, value] = test ? trialMetric(id, test) : ["T", "—"];
  const num = String(index + 1).padStart(2, "0");
  return (
    <div className="trial-room" data-case={id}>
      <div className="trial-view">
        <LabMonitor
          b={b}
          badge={test?.estop ? "BRAKE" : frozen ? "HOLD" : "SIM · " + num}
          live={!frozen && !test?.estop}
          feed={{ frame, audio: () => active.current ?? undefined }}
          footer={
            <div className="trial-time" data-qa-text>
              <time>{numberAt(test?.time, 1)} s</time>
              <i />
              {label}
              <b>{value}</b>
            </div>
          }
        >
          <button
            data-case-action="restart"
            aria-label="重新預覽"
            title="重新預覽"
            disabled={b.sim.estop}
            onClick={() => {
              restart((v) => v + 1);
              stop(false);
            }}
          >
            <IterationCw size={16} />
          </button>
          <button
            data-case-action="pause"
            disabled={b.sim.estop || test?.estop}
            aria-pressed={frozen}
            title={frozen ? "繼續預覽" : "暫停預覽"}
            aria-label={frozen ? "繼續預覽" : "暫停預覽"}
            onClick={() => stop(!frozen)}
          >
            {frozen ? <Play size={16} /> : <Pause size={16} />}
          </button>
        </LabMonitor>
        <div className="trial-track">
          <div>
            <Crosshair size={15} />
            致動器行程<small>mm</small>
          </div>
          {test && <LiveStrokes s={test} />}
        </div>
      </div>
      <section className="trial-options">
        <div className="trial-pick lab-shelf">
          <Strip
            className="trial-types"
            items={groups}
            name="試驗類別"
            active={family}
            onChange={(k) => {
              select(k);
              choose(ids[k][0]);
            }}
          />
          <div className="trial-buttons">
            {rows.map((j) => {
              const [k, Mark, text] = samples[j];
              return (
                <button
                  data-trial-name={k}
                  key={k}
                  aria-pressed={index === j}
                  onClick={() => {
                    choose(j);
                    pulse();
                  }}
                >
                  <Mark size={19} />
                  <span>{text}</span>
                  <small>{String(j + 1).padStart(2, "0")}</small>
                </button>
              );
            })}
          </div>
          <div className="trial-about" key={id}>
            <div className="trial-topline">
              <Icon size={19} />
              <small>{source[1]}</small>
            </div>
            <h3>{name}</h3>
            <p data-qa-text>{story}</p>
          </div>
        </div>
        <div className="trial-footer">
          <div className="lab-actions">
            <LabInfo title="關於試驗">
              <p>{story}</p>
              <p>
                預覽使用相同的機構、負載與控制參數。預覽時原實驗會停在原處，開始試驗後才會清空測試物並歸零。
              </p>
              <p>執行時可以用工程臺波形面板追蹤實際值和目標值。按歸零會結束試驗。</p>
            </LabInfo>
            <button
              className="hx-primary"
              data-case-action="apply"
              disabled={handsOff(b) || b.sim.recording}
              onClick={run}
            >
              <Play size={16} fill="currentColor" />
              歸零並執行
            </button>
          </div>
          {handsOff(b) || b.sim.recording ? (
            <div className="lab-warning" role="status">
              {b.sim.estop
                ? "請先解除制動"
                : b.sim.recording
                  ? "請先停止資料錄製。"
                  : "請先返回即時模擬。"}
            </div>
          ) : (
            <small className="trial-id">
              {b.sim.dynamic ? "DYNAMIC" : "FK"} · {b.sim.control.rate} Hz
            </small>
          )}
        </div>
      </section>
    </div>
  );
}
