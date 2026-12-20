import { useEffect, useId, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { ViewMenu } from "./rig-cameras";
import { ReviewTime } from "./review-time";
import {
  ArrowUpRight,
  Box,
  Boxes,
  Camera,
  CircleHelp,
  CircleStop,
  Clock3,
  Cog,
  Eye,
  Grid3x3,
  History,
  Layers3,
  Maximize,
  Minimize,
  Move3d,
  PanelTop,
  Pause,
  Play,
  RotateCcw,
  ScanLine,
  Settings2,
  SlidersHorizontal,
  StepBack,
  StepForward,
  Thermometer,
  Timer,
  Trash2,
  Videotape,
  Volume2,
  VolumeX,
  X,
  Zap,
  Check,
  Repeat,
} from "lucide-react";
import { Flyout } from "./console-elements";
import type { VisualState } from "../lib/scene";
import type { LabScene } from "../lib/scene";
import type { Simulation } from "../lib/simulation";
import type { PlaySession } from "../lib/play-session";
import { pulse } from "../lib/render-profile";
import type { LabPanel } from "../lib/workspace-route";

export type MonitorFeed = {
  frame?: (dt: number) => VisualState;
  audio?: () => Simulation | undefined;
};
export interface Bench {
  monitor: { current: MonitorFeed | null };
  sim: Simulation;
  viewFrame: ReturnType<Simulation["view"]>;
  rig: LabScene;
  session: PlaySession;
  refresh(): void;
  fps: number;
  active: boolean;
  onSelect(i: number): void;
  onPanel(panel: LabPanel): void;
  chooseCourse(id: string): void;
  view: string;
  preset(name: string): void;
  toggles: Record<"xray" | "exploded" | "forces" | "grid" | "heat" | "workspace", boolean>;
  toggle(key: keyof Bench["toggles"]): void;
  screenshot(): void;
  reset(): void;
  open(id: string): void;
  volume: number;
  setVolume(v: number): void;
  enabled: boolean;
  sound(): void;
  configureThrow(): void;
  driveHere(tab: "pose" | "actuators" | "tasks"): void;
  document(kind: "manual" | "verification"): void;
  expand(value: boolean): void;
  expanded: boolean;
  manipulator: string;
  setManip(v: string): void;
  filmActive: boolean;
}
export function Scrub({
  label,
  value,
  min,
  max,
  step,
  unit = "",
  onChange,
  disabled = false,
  digits = 0,
  reset,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  digits?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  reset?: number;
}) {
  const id = useId();
  const number = useRef<HTMLInputElement>(null);
  const [draft, edit] = useState<string | null>(null);
  function commit() {
    if (draft === null) return;
    const n = Number(draft);
    if (draft.trim() && isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
    edit(null);
  }
  return (
    <div className="bench-scrub" data-disabled={!!disabled}>
      <label htmlFor={id}>{label}</label>
      <div className="scrub-value">
        <input
          type="number"
          ref={number}
          value={draft ?? Number(value.toFixed(digits))}
          aria-label={label + " · " + (unit || "123")}
          disabled={disabled}
          min={min}
          max={max}
          step={step}
          inputMode={min < 0 ? "text" : "decimal"}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
            if (e.key === "Escape") {
              edit(null);
              e.stopPropagation();
            }
          }}
          onBlur={commit}
        />
        {unit && <small>{unit}</small>}
      </div>
      <input
        id={id}
        className="hx-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={value.toFixed(digits) + " " + unit}
        disabled={disabled}
        style={
          { "--at": (100 * (value - min)) / Math.max(max - min, 0.00001) + "%" } as CSSProperties
        }
        onDoubleClick={() => {
          if (reset != null) onChange(reset);
        }}
        onChange={(e) => {
          edit(null);
          onChange(Number(e.target.value));
        }}
      />
    </div>
  );
}

export function togglePause(b: Bench) {
  const { sim: s } = b;
  if (s.replaying && s.reviewProgress >= 1) s.seekReplay(0);
  s.paused = !s.paused;
  b.refresh();
  pulse(6);
}
export function Brake({ b }: { b: Bench }) {
  const { sim: s } = b;
  return (
    <button
      type="button"
      aria-label={s.estop ? "解除制動" : "緊急停止"}
      aria-pressed={s.estop}
      className={"estop hx-brake" + (s.estop ? " engaged" : "")}
      onClick={() => {
        if (s.estop) s.release();
        else s.stop();
        b.refresh();
        pulse(24);
      }}
    >
      <CircleStop size={18} />
      <span className="brake-full">{s.estop ? "解除制動" : "緊急停止"}</span>
      <span className="brake-short">{s.estop ? "解鎖" : "急停"}</span>
    </button>
  );
}

export function BenchActions({
  b,
  mode,
  children,
}: {
  b: Bench;
  mode: "play" | "engineer";
  children?: ReactNode;
}) {
  const { sim: s, session: p } = b;
  const slow = s.speed < 1;
  const replay = () => {
    if (s.replaying) s.endReplay();
    else if (s.replay(true)) s.speed = 0.5;
    b.refresh();
  };
  return (
    <div className="bench-actions">
      {children}
      <button
        type="button"
        className="instant-sound"
        aria-label="致動器音效"
        title="致動器音效"
        aria-pressed={b.enabled}
        onClick={b.sound}
      >
        {b.enabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>
      <Flyout
        name="hx-fly hx-rates"
        title="模擬速度與回放"
        trigger={
          <>
            <Timer size={17} />
            <b>{s.speed}×</b>
          </>
        }
        className={"hx-speed" + (slow ? " on" : "")}
      >
        {(close) => (
          <>
            <div className="console-caption">播放速度</div>
            <div className="sensor-switch">
              {[0.1, 0.25, 0.5, 1, 2, 4].map((n) => (
                <button
                  key={n}
                  aria-pressed={s.speed === n}
                  disabled={p.active || b.toggles.exploded}
                  onClick={() => {
                    s.speed = n;
                    b.refresh();
                    pulse();
                  }}
                >
                  {n}×
                </button>
              ))}
            </div>
            <p className="console-note">
              {p.active ? "計分中保持原速。" : "回看最近 15 秒，結束後接回目前的模擬。"}
            </p>
            <button
              className="hx-fly-link"
              data-review="buffer"
              disabled={
                p.active ||
                s.estop ||
                s.recording ||
                b.toggles.exploded ||
                (!s.replaying && s.recent.length < 2)
              }
              onClick={() => {
                replay();
                close();
              }}
            >
              {s.replaying ? <Repeat /> : <History />}
              {s.replaying ? "回到現場" : "即時回看"}
              <small>{(s.recent.length / 30).toFixed(1)} s</small>
            </button>
            <button
              className="hx-fly-link"
              data-review="step"
              disabled={s.estop || p.active || b.toggles.exploded}
              onClick={() => {
                s.paused = true;
                if (s.replaying)
                  s.seekReplay(s.reviewProgress + 1 / Math.max(1, s.playback.length - 1));
                else s.tick();
                b.refresh();
              }}
            >
              <StepForward />
              {s.replaying ? "下一影格" : "單步模擬"}
              <small>{s.replaying ? "1 / 30 s" : "1 / 240 s"}</small>
            </button>
            {s.record.length > 0 && (
              <button
                className="hx-fly-link"
                disabled={p.active || s.estop || s.recording || b.toggles.exploded}
                onClick={() => {
                  s.replay();
                  b.refresh();
                  close();
                }}
              >
                <Videotape />
                重播錄製<small>{(s.record.length / 30).toFixed(1)} s</small>
              </button>
            )}
          </>
        )}
      </Flyout>
      <Flyout
        name="hx-fly hx-tools"
        title="工作臺工具"
        trigger={<Settings2 size={19} />}
        className="bench-aux"
      >
        {(close) => (
          <>
            <div className="hx-fly-pair">
              <button
                data-window-link="help"
                onClick={() => {
                  b.open("help");
                  close();
                }}
              >
                <CircleHelp />
                使用說明
              </button>
              <button
                data-window-link="geometry"
                onClick={() => {
                  b.open("geometry");
                  close();
                }}
                disabled={p.active || s.replaying || b.toggles.exploded}
              >
                <Cog />
                模型設定
              </button>
              <button
                onClick={() => {
                  b.configureThrow();
                  close();
                }}
                disabled={p.active || s.replaying}
              >
                <SlidersHorizontal />
                投球設定
              </button>
              <button
                data-window-link="experiments"
                onClick={() => {
                  b.open("experiments");
                  close();
                }}
                disabled={p.active}
              >
                <Boxes />
                實驗與紀錄
              </button>
              <button
                onClick={() => {
                  b.screenshot();
                  close();
                }}
              >
                <Camera />
                保存截圖
              </button>
              <button
                onClick={() => {
                  b.expand(!b.expanded);
                  close();
                }}
              >
                {b.expanded ? <Minimize /> : <Maximize />}
                {b.expanded ? "退出展示" : "展示模式"}
              </button>
            </div>
            {mode === "engineer" && (
              <div className="hx-fly-pair">
                <button
                  data-window-link="controller"
                  onClick={() => {
                    b.open("controller");
                    close();
                  }}
                  disabled={p.active || s.replaying}
                >
                  <SlidersHorizontal />
                  控制器
                </button>
                <button
                  onClick={() => {
                    b.document("manual");
                    close();
                  }}
                >
                  <PanelTop />
                  系統手冊
                </button>
              </div>
            )}
            <div className="hx-audio-row">
              <button
                type="button"
                aria-label="聲音開關"
                aria-pressed={b.enabled}
                onClick={b.sound}
              >
                {b.enabled ? <Volume2 /> : <VolumeX />}
              </button>
              <Scrub
                label="致動器音量"
                value={b.volume}
                min={0}
                max={100}
                step={1}
                unit="%"
                onChange={b.setVolume}
              />
            </div>
            {mode === "play" && (
              <div className="hx-fly-pair">
                <button
                  onClick={() => {
                    s.clearObjects();
                    b.refresh();
                    close();
                  }}
                  disabled={!s.objects.length || p.active || s.replaying}
                >
                  <Trash2 />
                  清空物體
                </button>
                <button
                  onClick={() => {
                    b.reset();
                    close();
                  }}
                  disabled={s.estop}
                >
                  <RotateCcw />
                  全部歸零
                </button>
              </div>
            )}
            <div className="hx-sim-info">
              <span>{s.dynamic ? "DYNAMIC" : "KINEMATIC"}</span>
              <b>{s.control.rate} Hz</b>
              <span>{b.fps || "—"} FPS</span>
            </div>
          </>
        )}
      </Flyout>
      <i className="bench-slash" />
      <button
        type="button"
        aria-label={s.paused ? "繼續模擬" : "暫停模擬"}
        className="hx-pause"
        data-paused={s.paused}
        disabled={b.toggles.exploded || (mode === "engineer" && p.active)}
        onClick={() => togglePause(b)}
      >
        {s.paused ? <Play size={17} fill="currentColor" /> : <Pause size={18} />}
      </button>
      <Brake b={b} />
    </div>
  );
}

export function CameraMenu({ b, choose }: { b: Bench; choose?: (name: string) => void }) {
  return <ViewMenu selected={b.view} choose={choose ?? b.preset} extended />;
}
export function OverlayMenu({ b, extra }: { b: Bench; extra?: ReactNode }) {
  const disabled = b.session.active;
  return (
    <Flyout
      title="機構與圖層"
      className="hx-overlays"
      trigger={<Layers3 size={18} />}
      name="hx-fly"
    >
      <div className="hx-fly-pair">
        {(
          [
            [Box, "xray", "X-Ray 透視"],
            [Layers3, "exploded", "Exploded 分解"],
            [ArrowUpRight, "forces", "致動器受力"],
            [Grid3x3, "grid", "地面網格"],
            [ScanLine, "workspace", "平移可達範圍"],
            [Thermometer, "heat", "負載熱圖"],
          ] as const
        ).map(([Icon, key, title]) => (
          <button
            key={key}
            data-model={key}
            aria-pressed={b.toggles[key]}
            disabled={
              key === "exploded" && (disabled || b.sim.estop || b.filmActive || b.sim.replaying)
            }
            onClick={() => b.toggle(key)}
          >
            <Icon />
            {title}
            {b.toggles[key] && <Check size={12} />}
          </button>
        ))}
      </div>
      {extra}
      <div className="console-caption">
        <Move3d size={14} />
        平移與旋轉操縱器
      </div>
      <div className="sensor-switch">
        {[
          ["off", "關閉"],
          ["translate", "平移"],
          ["rotate", "旋轉"],
        ].map(([key, title]) => (
          <button
            key={key}
            aria-pressed={b.manipulator === key}
            disabled={disabled || b.sim.estop || b.sim.replaying || b.toggles.exploded}
            onClick={() => b.setManip(key)}
          >
            {title}
          </button>
        ))}
      </div>
    </Flyout>
  );
}

export function ReviewDock({ b }: { b: Bench }) {
  const s = b.sim;
  const frames = s.playback;
  function seek(n: number) {
    s.seekReplay((Math.round(s.replayIndex) + n) / Math.max(1, frames.length - 1));
    b.refresh();
  }
  return (
    <div className="hx-review">
      <button type="button" aria-label="上一影格" onClick={() => seek(-1)}>
        <StepBack size={16} />
      </button>
      <button
        type="button"
        aria-label={s.paused ? "播放回看" : "暫停回看"}
        onClick={() => togglePause(b)}
      >
        {s.paused ? <Play size={17} /> : <Pause size={17} />}
      </button>
      <button type="button" aria-label="下一影格" onClick={() => seek(1)}>
        <StepForward size={16} />
      </button>
      <ReviewTime b={b} />
      <button
        className="hx-return"
        aria-label="回到現場"
        onClick={() => {
          s.endReplay();
          b.refresh();
        }}
      >
        <X size={17} />
        <span>回到現場</span>
      </button>
    </div>
  );
}
export function SignalTag({ value, unit, label }: { value: string; unit: string; label: string }) {
  return (
    <div className="hx-tag">
      <small>{label}</small>
      <b>
        {value}
        <em>{unit}</em>
      </b>
    </div>
  );
}
export function StageNotice({ b }: { b: Bench }) {
  const s = b.sim;
  if (s.estop)
    return (
      <div role="alert" className="hx-banner">
        <CircleStop size={17} />
        制動保持<span>控制器已關閉</span>
      </div>
    );
  if (b.toggles.exploded)
    return (
      <div className="hx-banner info">
        <Eye size={16} />
        分解視圖 · 不代表實際物理位置
      </div>
    );
  if (b.toggles.workspace)
    return <div className="hx-banner info">台面平行於底座時，行程與關節角容許的平移範圍。</div>;
  return null;
}
export function StatusLine({ b }: { b: Bench }) {
  return (
    <div className="hx-status">
      <i />
      <span>{b.sim.message}</span>
      <div>
        <Zap size={12} /> 240 Hz
      </div>
      <div>
        <Clock3 size={12} /> {b.fps || "—"} FPS
      </div>
    </div>
  );
}

export function useMessage() {
  const [message, set] = useState("");
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  function notify(msg: string, ms = 2250) {
    clearTimeout(timer.current);
    set(msg);
    if (ms) timer.current = window.setTimeout(() => set(""), ms);
  }
  return [message, notify] as const;
}
