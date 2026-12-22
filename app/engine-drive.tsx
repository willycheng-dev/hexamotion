import { useState, type ReactNode, type CSSProperties } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpRight,
  Axis3D,
  Box,
  Check,
  CircleDot,
  Crosshair,
  Hand,
  Home,
  Move3D,
  Orbit,
  Rotate3D,
  Route,
  SlidersHorizontal,
  Waves,
  Waypoints,
  Wind,
  Zap,
} from "lucide-react";
import { DEG, HOME, ik, type Pose } from "../lib/kinematics";
import { pulse } from "../lib/render-profile";
import { axisNames, axisKeys, displayPose, displayToAxis, legs, numberAt } from "../lib/signals";
import type { Simulation, Profile } from "../lib/simulation";
import { families } from "../lib/studies";
import { handsOff, selectMotor, type Engine } from "./engine-model";
import { Dial, SectionTitle, Switch, Strip, Select } from "./engine-parts";
import { Flyout } from "./console-elements";
import { LaunchDesk } from "./engine-launch";
import { Scrub } from "./bench";
import { Glide } from "./v9/glide";

export const driveTabs = [
  ["pose", "姿態", Move3D],
  ["actuators", "六腿", Axis3D],
  ["tasks", "自動", Orbit],
  ["launch", "投球", ArrowUpRight],
] as const;
const tasks = [
  ["level", "自動水平", ArrowDownToLine],
  ["center", "自動置中", Crosshair],
  ["sea", "海浪補償", Waves],
  ["tracking", "六維路徑", Waypoints],
  ["circle", "圓周運動", CircleDot],
  ["path", "循跡", Route],
] as const;
export type TaskKey = (typeof tasks)[number][0];
export const motorColors = ["#ff9765", "#74dfbd", "#93c4ff"];
export function runTask(s: Simulation, name: TaskKey) {
  if (s.estop || s.replaying) return;
  const enable = s.activeTask !== name;
  if (name === "center") s.setAuto(enable);
  else if (name === "circle") s.setCircle(enable);
  else if (name === "path") s.setPath(enable);
  else s.setTask(name);
  s.paused = false;
  pulse(9);
}
export function toPose(s: Simulation, index: number, value: number, stream = false) {
  const pose = [...s.target] as Pose;
  pose[index] = displayToAxis(value, index);
  return stream ? s.followHand(pose) : s.setPose(pose);
}
export const profiles: Profile[] = ["S-Curve", "Minimum Jerk", "Trapezoid", "Linear", "Step"];
function profilePath(profile: Profile) {
  let path = "";
  for (let j = 0; j <= 32; j++) {
    const t = j / 32;
    const y =
      profile === "S-Curve"
        ? t * t * (3 - 2 * t)
        : profile === "Linear"
          ? t
          : profile === "Step"
            ? j === 0
              ? 0
              : 1
            : profile === "Trapezoid"
              ? t < 0.25
                ? (t * t) / 0.375
                : t > 0.75
                  ? 1 - (1 - t) ** 2 / 0.375
                  : (t - 0.125) / 0.75
              : t * t * t * (10 + t * (6 * t - 15));
    path += (j ? " L" : "M") + (2 + t * 46) + " " + (26 - 22 * y);
  }
  return path;
}
export function ProfileMenu({ b }: { b: Engine }) {
  const s = b.sim;
  return (
    <Flyout
      className="ee-profile"
      title="運動曲線"
      name="hx-fly ee-profiles"
      placement="start"
      trigger={
        <>
          <svg viewBox="0 0 50 30" width="27" height="19">
            <path d={profilePath(s.profile)} stroke="currentColor" fill="none" strokeWidth="3.5" />
          </svg>
          <span>{s.profile}</span>
        </>
      }
    >
      {(close) => (
        <>
          {profiles.map((profile, i) => (
            <button
              key={profile}
              className="hx-fly-link"
              data-profile={profile}
              aria-pressed={s.profile === profile}
              disabled={handsOff(b)}
              onClick={() => {
                s.profile = profile;
                b.refresh();
                pulse();
                close();
              }}
            >
              <svg width="55" height="34" viewBox="0 0 50 30">
                <path d="M2 2V26H49" fill="none" stroke="#73767b" />
                <path d={profilePath(profile)} stroke="currentColor" fill="none" strokeWidth="2" />
              </svg>
              <span>
                {profile}
                <small>
                  {
                    [
                      "平滑加速與減速",
                      "減少起步和停止的頓挫",
                      "分段加速、等速、減速",
                      "命令以固定速度變化",
                      "直接跳到目標命令",
                    ][i]
                  }
                </small>
              </span>
              {s.profile === profile && <Check size={16} />}
            </button>
          ))}
          <p className="console-note">曲線只規劃目標，實際姿態仍受速度、加速度與推力限制。</p>
        </>
      )}
    </Flyout>
  );
}

export function ArmMode({ b, small = false }: { b: Engine; small?: boolean }) {
  const [selected, name, Icon] = armModes.find(([m]) => m === b.manipulator) ?? armModes[0];
  return (
    <Flyout
      name="hx-fly ee-options"
      title="3D 操縱器"
      className={"ee-arm" + (selected !== "off" ? " active" : "")}
      disabled={handsOff(b) && b.manipulator === "off"}
      trigger={
        <>
          <Icon size={16} />
          {!small && <span>{name}</span>}
        </>
      }
    >
      {(close) => (
        <>
          <div className="hx-fly-pair">
            {armModes.map(([key, label, Glyph]) => (
              <button
                key={key}
                data-arm={key}
                disabled={handsOff(b) && key !== "off"}
                aria-pressed={b.manipulator === key}
                onClick={() => {
                  if (b.casting) b.cast();
                  b.setManip(key);
                  close();
                }}
              >
                <Glyph />
                {label}
              </button>
            ))}
          </div>
          <p className="console-note">
            開啟後，直接在平台上拖動彩色箭頭或圓弧。關閉可恢復完整環視。
          </p>
        </>
      )}
    </Flyout>
  );
}
const armModes = [
  ["off", "環視", Hand],
  ["translate", "平移", Move3D],
  ["rotate", "旋轉", Rotate3D],
] as const;

function Axes({ b, actuators }: { b: Engine; actuators: boolean }) {
  const s = b.sim,
    stop = handsOff(b),
    g = s.geometry;
  const [bank, slide] = useState<"one" | "two">(actuators && b.index > 2 ? "two" : "one");
  const caption = actuators ? "六腿行程" : "姿態命令";
  const partTitles = actuators ? ["A01 – 03", "A04 – 06"] : ["平移", "旋轉"];
  const homes = actuators ? ik(HOME, g, s.basePose) : [];
  const target = actuators ? ik(b.viewFrame.target, g, b.viewFrame.basePose) : [];
  const { actuators: motors } = b.viewFrame;
  const select = (i: number) => {
    if (i !== b.index || b.rig.selected !== i) selectMotor(b, i);
  };
  function settings(i: number) {
    if (actuators) {
      const leg = motors[i];
      return (
        <Dial
          key={legs[i]}
          id={"a" + (i + 1)}
          label={legs[i]}
          name={leg.failed ? "失效" : undefined}
          value={target[i] * 1000}
          step={0.1}
          digits={2}
          min={Math.round(g.minLength * 1000)}
          max={Math.round(g.maxLength * 1000)}
          unit="mm"
          disabled={stop || leg.failed}
          actual={leg.length * 1000}
          ink={leg.failed ? "#ff8089" : i === b.index ? "#ffa97a" : "#84dacd"}
          reset={homes[i] * 1000}
          chosen={i === b.index}
          onFocus={() => select(i)}
          change={(x, stream) => {
            if (!handsOff(b)) {
              s.setActuator(i, x * 0.001, stream);
              b.refresh();
            }
          }}
        />
      );
    }
    const limit =
      i === 2 ? 100 : i < 2 ? 65 : Math.min(12, Math.round((g.tiltLimit / DEG) * 10) / 10);
    return (
      <Dial
        key={axisNames[i]}
        id={axisKeys[i]}
        label={axisNames[i]}
        name={i < 3 ? axisKeys[i].toUpperCase() : undefined}
        min={i === 2 ? -80 : -limit}
        max={limit}
        value={displayPose(b.viewFrame.target, i)}
        actual={displayPose(b.viewFrame.pose, i)}
        reset={0}
        step={0.1}
        digits={1}
        unit={i < 3 ? "mm" : "°"}
        disabled={stop}
        ink={motorColors[i % 3]}
        change={(v, stream) => {
          if (!handsOff(b)) {
            toPose(s, i, v, stream);
            b.refresh();
          }
        }}
      />
    );
  }
  return (
    <div className="ee-axis-board" data-bank={bank}>
      <div className="ee-axis-mini">
        <Strip
          name={caption}
          active={bank}
          items={[
            ["one", partTitles[0], actuators ? "1–3" : "XYZ"],
            ["two", partTitles[1], actuators ? "4–6" : "R°"],
          ]}
          onChange={slide}
        />
        <ProfileMenu b={b} />
        <button
          className="ee-icon"
          disabled={stop}
          aria-label="回到原點"
          title="回到原點"
          onClick={() => {
            s.home();
            b.refresh();
          }}
        >
          <Home size={16} />
        </button>
      </div>
      {[0, 1].map((k) => (
        <div key={k} className="ee-bank" data-index={k}>
          <SectionTitle
            name={partTitles[k]}
            side={
              <>
                <i className="axis-mark" />
                {"實際"} <i className="axis-ref" />
                {"目標"}
              </>
            }
          />
          {[0, 1, 2].map((i) => settings(k * 3 + i))}
        </div>
      ))}
      <div className="ee-axis-bottom">
        <ProfileMenu b={b} />
        <button
          className="hx-key"
          disabled={stop}
          onClick={() => {
            s.home();
            b.refresh();
          }}
        >
          <Home />
          {"回原點"}
        </button>
      </div>
      <p className="ee-advice">
        {actuators
          ? "拖動一支致動器，正運動學會反算平台姿態。超出機構限制的命令會被拒絕。"
          : "拖動刻度，或點數值直接輸入。按住加減鍵可連續微調，雙擊刻度回零。"}
      </p>
    </div>
  );
}

export function CircleSetup({ b }: { b: Engine }) {
  const s = b.sim,
    g = s.geometry;
  return (
    <div className="ee-parameter-grid">
      <Scrub
        label="圓周半徑"
        value={Math.round(s.circleRadius * 1000)}
        min={20}
        max={Math.floor(Math.min(180, g.topRadius * 866 - 45))}
        step={1}
        unit="mm"
        disabled={handsOff(b)}
        onChange={(r) => {
          s.configureCircle({ radius: r * 0.001 });
          b.refresh();
        }}
      />
      <Scrub
        label="圓周速度"
        value={Math.round(s.circleSpeed * 1000)}
        min={10}
        max={180}
        step={1}
        unit="mm/s"
        disabled={handsOff(b)}
        onChange={(v) => {
          s.configureCircle({ speed: v * 0.001 });
          b.refresh();
        }}
      />
      <Strip
        name="圓周方向"
        active={s.circleDirection === 1 ? "ccw" : "cw"}
        items={[
          ["ccw", "逆時針"],
          ["cw", "順時針"],
        ]}
        disabled={handsOff(b)}
        onChange={(v) => {
          s.configureCircle({ direction: v === "ccw" ? 1 : -1 });
          b.refresh();
        }}
      />
      <p className="ee-advice">
        {s.circleEffectiveSpeed < s.circleSpeed ? "小半徑已限速" : "實際設定"} ·{" "}
        {numberAt(s.circleEffectiveSpeed * 1000, 1)} mm/s ·{" "}
        {numberAt((2 * Math.PI * s.circleRadius) / s.circleEffectiveSpeed, 2)} s
      </p>
    </div>
  );
}
function Assists({ b }: { b: Engine }) {
  const [pick, switchTo] = useState<"auto" | "jog" | "circle">("auto");
  const s = b.sim,
    stop = handsOff(b);
  return (
    <div className="ee-assist" data-section={pick}>
      <Strip
        name="自動與擾動"
        className="ee-subgroup"
        items={[
          ["auto", "任務"],
          ["jog", "擾動"],
          ["circle", "圓周"],
        ]}
        active={pick}
        onChange={switchTo}
      />
      <div className="ee-group" data-zone="auto">
        <SectionTitle name="自動任務" side={s.activeTask ? "ACTIVE" : "MANUAL"} />
        <div className="ee-tasks">
          {tasks.map(([name, label, Icon]) => (
            <button
              key={name}
              className="hx-key"
              data-command={name}
              disabled={stop}
              aria-pressed={s.activeTask === name}
              onClick={() => {
                runTask(s, name);
                b.refresh();
              }}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
        <p className="ee-advice">
          {s.auto && !s.ball ? "請先投放球體。" : "再次點選，停止任務並保持當下姿態。"}
        </p>
        <div className="ee-control-fit">
          <Select
            value={s.control.kind}
            name="控制器"
            options={families.map((k) => [k, k])}
            disabled={stop}
            onChange={(v) => {
              s.control.kind = v;
              s.controller.reset();
              s.controller.setTimeStep(1 / s.control.rate);
              b.refresh();
            }}
          />
          <button
            className="ee-icon"
            title="控制參數與比較"
            aria-label="控制參數與比較"
            onClick={() => b.open("controller")}
          >
            <SlidersHorizontal size={17} />
          </button>
        </div>
      </div>
      <Strip
        name="自動與擾動"
        className="ee-secondary"
        items={[
          ["jog", "擾動"],
          ["circle", "圓周追蹤"],
        ]}
        active={pick === "circle" ? "circle" : "jog"}
        onChange={switchTo}
      />
      <div className="ee-group" data-zone="jog">
        <SectionTitle name="平移點動" side="10 mm" />
        <div className="ee-jog">
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ "--ink": motorColors[i] } as CSSProperties}>
              {[-1, 1].map((sign) => (
                <button
                  key={sign}
                  data-jog={i + ":" + sign}
                  disabled={stop}
                  onClick={() => {
                    toPose(s, i, displayPose(s.target, i) + sign * 10);
                    b.refresh();
                    pulse();
                  }}
                >
                  {axisNames[i]}
                  {sign > 0 ? "+" : "−"}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="ee-pair">
          <button
            className="hx-key"
            disabled={stop}
            onClick={() => {
              s.impulse();
              b.refresh();
              pulse(12);
            }}
          >
            <Activity />
            線衝量
          </button>
          <button
            className="hx-key"
            disabled={stop}
            onClick={() => {
              s.impulse("torque");
              b.refresh();
              pulse(12);
            }}
          >
            <Zap />
            角衝量
          </button>
        </div>
        {!s.dynamic && (
          <p className="ee-advice">
            運動學模式只估算維持姿態所需的腿力。到物理面板切換全動力學，可觀察台面受力偏移。
          </p>
        )}
        <Switch
          icon={<Wind size={16} />}
          label="連續擾動"
          checked={s.turbulence}
          disabled={stop}
          change={(v) => {
            s.turbulence = v;
            b.refresh();
          }}
        />
      </div>
      <div className="ee-group" data-zone="circle">
        <SectionTitle name="圓周追蹤" side={s.activeTask === "circle" ? "ACTIVE" : "SETUP"} />
        <CircleSetup b={b} />
      </div>
    </div>
  );
}

export function DrivePanel({ b }: { b: Engine }) {
  return (
    <Rack tabs={driveTabs} label="平台控制" active={b.drive} change={b.setDrive}>
      {b.drive === "launch" ? (
        <LaunchDesk b={b} />
      ) : b.drive === "tasks" ? (
        <Assists b={b} />
      ) : (
        <Axes key={b.drive} b={b} actuators={b.drive === "actuators"} />
      )}
    </Rack>
  );
}
export function Rack<T extends string>({
  children,
  tabs,
  active,
  label,
  change,
}: {
  children: ReactNode;
  tabs: readonly (readonly [T, string, typeof Box])[];
  active: T;
  label: string;
  change: (d: T) => void;
}) {
  return (
    <div className="ee-rack" data-pane={active}>
      <nav className="ee-tabs" aria-label={label}>
        {tabs.map(([key, name, Icon]) => (
          <button
            key={key}
            aria-pressed={active === key}
            data-page={key}
            title={name}
            aria-label={name}
            onClick={() => {
              pulse();
              change(key);
            }}
          >
            <Icon size={16} />
            <span>{name}</span>
          </button>
        ))}
        <Glide />
      </nav>
      <div className="ee-scroll" key={active}>
        {children}
      </div>
    </div>
  );
}
