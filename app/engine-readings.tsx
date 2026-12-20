import { Horizon } from "./attitude";
import { useState, type CSSProperties } from "react";
import {
  Activity,
  AlertTriangle,
  ChevronRight,
  CircleDot,
  Cpu,
  Focus,
  Orbit,
  Plus,
  ScanLine,
  Settings2,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { clamp, condition, limits } from "../lib/kinematics";
import { axisNames, displayPose, legs, numberAt } from "../lib/signals";
import { pulse } from "../lib/render-profile";
import { type Engine, handsOff, selectMotor } from "./engine-model";
import { Strip, Select, Switch, SectionTitle, DataList, Readouts } from "./engine-parts";
import { Scrub } from "./bench";
import { MeasureBall, BallPick } from "./play-tray";
import { LegDrawing } from "./rig-tools";
import { Rack } from "./engine-drive";
import { BodyMenu } from "./engine-launch";

export const sensorTabs = [
  ["overview", "總覽", Activity],
  ["ball", "球體", CircleDot],
  ["physics", "物理", Orbit],
  ["inspector", "檢視器", ScanLine],
] as const;

function Attitude({ b }: { b: Engine }) {
  const { pose } = b.viewFrame;
  function col(start: number) {
    return (
      <div className="ee-xyz">
        {axisNames.slice(start, start + 3).map((axis, j) => (
          <div key={axis}>
            <span>{axis}</span>
            <b>
              {numberAt(displayPose(pose, start + j), 2)}
              <em>{start ? "°" : "mm"}</em>
            </b>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="ee-attitude">
      {col(0)}
      <Horizon pose={pose} target={b.viewFrame.target} />
      {col(3)}
    </div>
  );
}
function MotorStatus({ b }: { b: Engine }) {
  const { actuators } = b.viewFrame;
  const s = b.sim,
    g = s.geometry;
  const hover = (i: number) => {
    b.rig.selected = i;
  };
  return (
    <div className="ee-motors" onPointerLeave={() => hover(b.index)}>
      <SectionTitle name="致動器" side={actuators.filter((a) => !a.failed).length + " / 6"} />
      <div className="ee-motor-head">
        <span>ID</span>
        <span>{"長度"} · mm</span>
        <span>{"推力"} · N</span>
      </div>
      {actuators.map((a, i) => {
        const span = g.maxLength - g.minLength,
          u = clamp((a.length - g.minLength) / span, 0, 1),
          v = clamp((a.target - g.minLength) / span, 0, 1);
        const load = Math.abs(a.force) / g.maxForce;
        const state = a.failed
          ? "bad"
          : load > 0.95 || Math.min(u, 1 - u) < 0.04
            ? "edge"
            : a.force < 0
              ? "pull"
              : "push";
        return (
          <button
            key={i}
            data-actuator={i}
            data-health={state}
            title={legs[i] + " · " + numberAt(load * 100, 1) + "%"}
            style={
              {
                "--physical": u * 100 + "%",
                "--target": v * 100 + "%",
                "--force": Math.min(100, load * 100) + "%",
              } as CSSProperties
            }
            aria-pressed={b.rig.selected === i}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") hover(i);
            }}
            onFocus={() => hover(i)}
            onBlur={() => hover(b.index)}
            onClick={() => {
              selectMotor(b, i);
              b.setInstrument("inspector");
              pulse();
            }}
          >
            <span>
              {a.failed ? <AlertTriangle size={12} /> : <i />}
              {legs[i]}
            </span>
            <div>
              <b>
                {numberAt(a.length * 1000, 2)}
                <em>mm</em>
              </b>
              <div className="ee-motor-line">
                <i />
              </div>
            </div>
            <div>
              <b>
                {numberAt(a.force, 1)}
                <em>N</em>
              </b>
              <div className="ee-force-line">
                <i />
              </div>
            </div>
            <ChevronRight size={13} />
          </button>
        );
      })}
    </div>
  );
}
function Limits({ b }: { b: Engine }) {
  const s = b.sim,
    f = b.viewFrame,
    g = s.geometry;
  const margin = s.replaying
    ? clamp((limits(f.pose, g, f.basePose).stroke / (g.maxLength - g.minLength)) * 200, 0, 100)
    : s.strokeMargin;
  const jac = s.replaying ? condition(f.pose, g, f.basePose) : s.condition;
  const alarm = s.estop ? "EMERGENCY STOP" : s.replaying ? "REPLAY" : s.status;
  return (
    <div className="ee-limits">
      <SectionTitle
        name="機構狀態"
        side={
          <span className="ee-alarm" data-state={alarm}>
            {alarm}
          </span>
        }
      />
      <div className="ee-boundary" data-alert={margin < 8}>
        <span>行程裕度</span>
        <b>{numberAt(margin, 1)} %</b>
        <i>
          <span style={{ width: margin + "%" }} />
        </i>
      </div>
      <DataList
        items={[
          ["雅可比條件數", numberAt(jac, 2)],
          ["控制頻率", s.control.rate, "Hz"],
        ]}
      />
    </div>
  );
}
function Overview({ b }: { b: Engine }) {
  const [section, set] = useState<"tilt" | "motors" | "health">("tilt");
  return (
    <div className="ee-overview" data-section={section}>
      <Strip
        name="總覽"
        className="ee-subgroup"
        active={section}
        items={[
          ["tilt", "姿態"],
          ["motors", "行程"],
          ["health", "機構"],
        ]}
        onChange={set}
      />
      <div className="ee-group" data-zone="tilt">
        <SectionTitle name="平台姿態" side={b.sim.replaying ? "REPLAY" : "ACTUAL"} />
        <Attitude b={b} />
      </div>
      <div className="ee-group" data-zone="motors">
        <MotorStatus b={b} />
      </div>
      <div className="ee-group" data-zone="health">
        <Limits b={b} />
      </div>
    </div>
  );
}

function BallData({ b }: { b: Engine }) {
  const [section, set] = useState<"position" | "detail" | "tracking">("position");
  const s = b.sim,
    ball = s.replaying ? b.viewFrame.ballState : s.ball,
    live = !s.replaying ? s.ball : null;
  const condition = !ball
    ? "投放球體後會顯示軌跡與讀值。"
    : ball.lost
      ? "球離開平台了"
      : !ball.contact
        ? "未接觸台面"
        : s.replaying
          ? "回放中"
          : (live?.envelope ?? "");
  const circle = s.auto && s.ballMotion === "circle" && live ? s.circleTarget : null;
  return (
    <div className="ee-ball" data-section={section}>
      <Strip
        name="球體追蹤"
        className="ee-subgroup"
        active={section}
        items={[
          ["position", "軌跡"],
          ["detail", "數據"],
          ["tracking", "追蹤"],
        ]}
        onChange={set}
      />
      <div className="ee-group" data-zone="position">
        <MeasureBall b={b} route={s.activeTask === "path"} />
        <p className="ee-advice">{condition}</p>
        {circle && (
          <div className="ee-read-state">
            <strong>
              {
                { waiting: "等待接觸", capture: "接入圓周", ramp: "逐漸加速", orbit: "圓周追蹤" }[
                  circle.phase
                ]
              }
            </strong>
            <small>R {numberAt(Math.hypot(live!.x, live!.y) * 1e3, 1)} mm</small>
          </div>
        )}
      </div>
      <Strip
        name="球體追蹤"
        className="ee-secondary"
        items={[
          ["detail", "台面座標"],
          ["tracking", "追蹤"],
        ]}
        active={section === "tracking" ? "tracking" : "detail"}
        onChange={set}
      />
      <div className="ee-group" data-zone="detail">
        <SectionTitle name="台面座標" side="LOCAL" />
        <Readouts
          className="ee-dual"
          items={[
            ["X", ball ? numberAt(ball.x * 1e3, 1) : "—", "mm"],
            ["Y", ball ? numberAt(ball.y * 1e3, 1) : "—", "mm"],
            ["VX", numberAt(ball?.vx, 3), "m/s"],
            ["VY", numberAt(ball?.vy, 3), "m/s"],
            ["Z", ball?.z !== undefined ? numberAt(ball.z * 1e3, 1) : "—", "mm"],
            ["球自轉", numberAt(ball?.spin, 1), "rad/s"],
          ]}
        />
        {ball?.rmsRadius !== undefined && (
          <DataList
            items={[
              ["球群 RMS 半徑", numberAt(ball.rmsRadius * 1000, 1), "mm"],
              ["接觸台面", ball.contactCount ?? "—"],
              ["未接觸", ball.airborneCount ?? "—"],
              ["已掉落", ball.lostCount ?? "—"],
            ]}
          />
        )}
      </div>
      <div className="ee-group" data-zone="tracking">
        <BallPick b={b} />
        <Switch
          label="速度與加速度箭頭"
          checked={b.rig.showBallVectors}
          change={(on) => {
            b.rig.showBallVectors = on;
            b.refresh();
          }}
        />
        <Switch
          label="球體光跡"
          checked={b.rig.trail.showTrails}
          change={(on) => {
            b.rig.trail.showTrails = on;
            b.refresh();
          }}
        />
      </div>
    </div>
  );
}
const coatings = [
  ["0.7", "橡膠"],
  ["0.38", "鋁合金"],
  ["0.22", "碳纖維"],
  ["0.08", "玻璃"],
  ["0.01", "冰面"],
] as const;
function Physics({ b }: { b: Engine }) {
  const [section, set] = useState<"env" | "body" | "system">("env");
  const s = b.sim,
    block = handsOff(b),
    mass = s.geometry.payload;
  const setScene = (v: string) => {
    if (block || s.dynamic === (v === "dynamic")) return;
    s.dynamic = v === "dynamic";
    b.reset();
    s.log("物理模式已切換，模擬已重設");
    b.refresh();
  };
  return (
    <div className="ee-physics" data-section={section}>
      <Strip
        name="物理"
        className="ee-subgroup"
        active={section}
        items={[
          ["env", "環境"],
          ["body", "負載"],
          ["system", "診斷"],
        ]}
        onChange={set}
      />
      <div className="ee-group" data-zone="env">
        <SectionTitle name="物理模式" side={s.dynamic ? "18 JOINTS" : "FK"} />
        <Select
          name="物理模式"
          short
          value={s.dynamic ? "dynamic" : "kinematic"}
          disabled={block}
          options={[
            ["dynamic", "全動力學", "透過六腿與 18 組關節傳遞作用力。切換會重設模擬。"],
            ["kinematic", "運動學平台", "球體仍有剛體碰撞，但接觸力不會反推平台。切換會重設模擬。"],
          ]}
          onChange={setScene}
        />
        <p className="ee-advice">
          {s.dynamic ? "剛體接觸會改變平台受力。" : "平台由正運動學驅動，負載力為估算值。"}
        </p>
        <div className="ee-parameter-grid">
          <Select
            value={String(s.friction)}
            name="平台表面"
            disabled={block}
            options={coatings.map(([v, name]) => [v, name + " · " + v])}
            onChange={(v) => {
              s.setSurface(Number(v), s.restitution);
              b.refresh();
            }}
          />
          <Scrub
            label="碰撞回彈係數"
            min={0}
            max={1}
            step={0.01}
            digits={2}
            disabled={block}
            value={s.restitution}
            onChange={(v) => {
              s.setSurface(s.friction, v);
              b.refresh();
            }}
          />
          <Scrub
            label="重力"
            value={s.gravity}
            min={0}
            max={20}
            step={0.01}
            digits={2}
            reset={9.81}
            unit="m/s²"
            disabled={block}
            onChange={(v) => {
              s.gravity = v;
              s.world.gravity = { x: 0, y: 0, z: -v };
              if (s.control.kind === "LQR")
                s.controller.setTimeStep(1 / s.control.rate, s.rollingResponse);
              s.objects.forEach((o) => o.body.wakeUp());
              b.refresh();
            }}
          />
        </div>
      </div>
      <Strip
        name="物理"
        className="ee-secondary"
        items={[
          ["body", "物體與配重"],
          ["system", "診斷"],
        ]}
        active={section === "system" ? "system" : "body"}
        onChange={set}
      />
      <div className="ee-group" data-zone="body">
        <SectionTitle name="物體與配重" side={s.objects.length + " / 12"} />
        <div className="ee-release-head">
          <BodyMenu b={b} />
          <button
            className="ee-icon"
            title="加入"
            aria-label="加入"
            disabled={block || s.objects.length >= 12}
            onClick={() => {
              s.spawn(b.kind);
              b.refresh();
            }}
          >
            <Plus size={16} />
          </button>
          <button
            className="ee-icon"
            title="清空"
            aria-label="清空"
            disabled={!s.objects.length || block}
            onClick={() => {
              s.clearObjects();
              b.refresh();
            }}
          >
            <Trash2 size={16} />
          </button>
        </div>
        <div className="ee-parameter-grid">
          <Scrub
            label="負載"
            min={0}
            max={300}
            step={1}
            unit="kg"
            reset={0}
            value={mass}
            disabled={block}
            onChange={(v) => {
              s.setPayload(v);
              b.refresh();
            }}
          />
          <Scrub
            label="偏心距 X"
            min={-150}
            max={150}
            step={1}
            unit="mm"
            reset={0}
            value={s.payloadOffset * 1000}
            disabled={block}
            onChange={(v) => {
              s.setPayload(mass, v / 1000);
              b.refresh();
            }}
          />
        </div>
      </div>
      <div className="ee-group" data-zone="system">
        <SectionTitle name="診斷" side={<Cpu size={14} />} />
        <DataList
          items={[
            ["固定步長", "4.167", "ms"],
            ["剛體", s.world.bodies.len()],
            ["關節", s.world.impulseJoints.len()],
            ["解算迭代", s.world.numSolverIterations],
            ["機械功", numberAt(b.viewFrame.workJ, 2), "J"],
            ["球自轉", numberAt(b.viewFrame.ballState?.spin, 1), "rad/s"],
          ]}
        />
        <button className="hx-key" disabled={block} onClick={() => b.open("geometry")}>
          <Settings2 />
          幾何與機械限制
        </button>
      </div>
    </div>
  );
}

export function SensorSettings({ b }: { b: Engine }) {
  const s = b.sim,
    block = handsOff(b),
    control = s.control;
  function put(key: "noise" | "bias" | "delay" | "dropout", x: number) {
    control[key] = x;
    b.refresh();
  }
  return (
    <div className="ee-parameter-grid">
      <Scrub
        label="位置雜訊"
        min={0}
        max={8}
        step={0.1}
        digits={1}
        value={control.noise}
        reset={0}
        unit="mm"
        disabled={block}
        onChange={(v) => put("noise", v)}
      />
      <Scrub
        label="位置偏差"
        min={-10}
        max={10}
        step={0.1}
        digits={1}
        value={control.bias}
        reset={0}
        unit="mm"
        disabled={block}
        onChange={(v) => put("bias", v)}
      />
      <Scrub
        label="訊號延遲"
        min={0}
        max={300}
        step={1}
        value={control.delay}
        reset={0}
        unit="ms"
        disabled={block}
        onChange={(v) => put("delay", v)}
      />
      <Scrub
        label="訊號遺失率"
        min={0}
        max={80}
        step={1}
        value={control.dropout * 100}
        reset={0}
        unit="%"
        disabled={block}
        onChange={(v) => put("dropout", v / 100)}
      />
    </div>
  );
}

function Motor({ b }: { b: Engine }) {
  const [section, set] = useState<"joint" | "values" | "fault">("joint");
  const [row, group] = useState<"move" | "load">("move");
  const s = b.sim,
    i = b.index,
    a = b.viewFrame.actuators[i];
  if (!a) return null;
  const change = (v: boolean) => {
    if (handsOff(b)) return;
    s.actuators[i].failed = v;
    s.log(legs[i] + (v ? " 驅動失效" : " 已恢復"), v ? "warning" : "info");
    b.refresh();
  };
  const read = [
    ["長度", numberAt(a.length * 1000), "mm"],
    ["目標", numberAt(a.target * 1000), "mm"],
    ["位置誤差", numberAt((a.target - a.length) * 1000, 3), "mm"],
    ["速度", numberAt(a.velocity * 1000), "mm/s"],
    ["加速度", numberAt(a.acceleration * 1000, 1), "mm/s²"],
    ["軸向力", numberAt(a.force), "N"],
    ["估計電流", numberAt(a.current), "A"],
    ["機械功率", numberAt(a.power), "W"],
    ["估計溫度", numberAt(a.temperature), "°C"],
    ["累計行程", numberAt(a.travel * 1000, 1), "mm"],
  ] as [string, string, string][];
  return (
    <div className="ee-inspect" data-section={section}>
      <Strip
        name="檢視器"
        className="ee-subgroup"
        active={section}
        items={[
          ["joint", "關節"],
          ["values", "量測"],
          ["fault", "故障"],
        ]}
        onChange={set}
      />
      <div className="ee-group" data-zone="joint">
        <div className="ee-probes" role="group" aria-label="選擇致動器">
          {legs.map((id, k) => (
            <button
              key={id}
              aria-label={id}
              data-leg={k}
              data-fault={b.viewFrame.actuators[k].failed}
              aria-pressed={i === k}
              onClick={() => {
                selectMotor(b, k);
                pulse();
              }}
            >
              {id}
            </button>
          ))}
        </div>
        <LegDrawing
          rig={b.rig}
          i={i}
          focus={() => {
            b.rig.inspectMount(i);
            b.onSelect(i);
            b.refresh();
          }}
        />
        {b.rig.inspectingMount && (
          <button className="hx-key" onClick={() => b.preset("orbit")}>
            <Focus />
            回到全景
          </button>
        )}
      </div>
      <Strip
        name="檢視器"
        className="ee-secondary"
        items={[
          ["values", "致動器量測"],
          ["fault", "故障"],
        ]}
        active={section === "fault" ? "fault" : "values"}
        onChange={set}
      />
      <div className="ee-group" data-zone="values" data-group={row}>
        <Strip
          name="致動器量測"
          className="ee-read-group"
          items={[
            ["move", legs[i] + " · " + "運動"],
            ["load", "力與功率"],
          ]}
          active={row}
          onChange={group}
        />
        <SectionTitle name="致動器量測" side={legs[i]} />
        <DataList items={read} />
      </div>
      <div className="ee-group" data-zone="fault">
        <Switch
          icon={<ShieldAlert size={17} />}
          label={legs[i] + " · " + "致動器失效注入"}
          checked={a.failed}
          change={change}
          danger
          disabled={handsOff(b)}
        />
        <p className="ee-advice">
          {s.dynamic
            ? "失效腿的軸向力會歸零，平台可能失穩。電流和溫度為馬達模型估算。"
            : "失效腿保留最後的命令長度，驅動力與電流歸零。切換全動力學可觀察失去支撐的結果。"}
        </p>
        <SectionTitle name="感測器模擬" side="XY" />
        <SensorSettings b={b} />
      </div>
    </div>
  );
}
export function Readings({ b }: { b: Engine }) {
  return (
    <Rack label="遙測與診斷" tabs={sensorTabs} active={b.instrument} change={b.setInstrument}>
      {b.instrument === "overview" ? (
        <Overview b={b} />
      ) : b.instrument === "ball" ? (
        <BallData b={b} />
      ) : b.instrument === "physics" ? (
        <Physics b={b} />
      ) : (
        <Motor b={b} />
      )}
    </Rack>
  );
}
