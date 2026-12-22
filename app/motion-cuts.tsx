import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Crosshair,
  Diamond,
  Ellipsis,
  Move3d,
  Pause,
  Play,
  Plus,
  Trash2,
  Undo2,
  Waypoints,
} from "lucide-react";
import { clamp, HOME, DEG, limits, ik, type Pose } from "../lib/kinematics";
import {
  axisNames,
  axisKeys,
  displayPose,
  displayToAxis,
  numberAt,
  seriesColors,
} from "../lib/signals";
import {
  assessTrajectory,
  legBounds,
  maximumKeys,
  readKeys,
  trainingMotion,
  trajectoryLength,
  trajectoryPose,
  type PoseKey,
  type RepeatStyle,
} from "../lib/trajectory";
import { pulse } from "../lib/render-profile";
import type { VisualState } from "../lib/scene";
import type { Simulation } from "../lib/simulation";
import { Scrub, type Bench } from "./bench";
import { Flyout } from "./console-elements";
import { Strip } from "./engine-parts";
import { handsOff } from "./engine-model";
import { LabMonitor } from "./lab-monitor";

const repeat = [
  ["once", "單次"],
  ["mirror", "往返"],
  ["loop", "循環"],
] as const;
const planes = [
  ["shift", "平移"],
  ["rotate", "旋轉"],
] as const;

export function CutRail({
  keys,
  duration,
  time,
  index,
  seek,
  label,
  disabled = false,
}: {
  keys: { t: number }[];
  duration: number;
  time: number;
  index: number;
  seek: (time: number) => void;
  label: string;
  disabled?: boolean;
}) {
  const max = duration || 1;
  return (
    <div
      className="cut-rail"
      data-disabled={disabled}
      style={
        {
          "--playhead": "calc(" + (100 * time) / max + "% + " + (10 - (20 * time) / max) + "px)",
        } as CSSProperties
      }
    >
      <div className="cut-wire">
        <span />
        <i />
        {keys.map((f, j) => (
          <b
            key={j}
            data-selected={index === j}
            style={{ left: "calc(" + (100 * f.t) / max + "% + " + (10 - (20 * f.t) / max) + "px)" }}
          />
        ))}
        <em />
      </div>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={numberAt(time, 2) + " s"}
        step=".01"
        min={0}
        max={max}
        value={time}
        disabled={disabled}
        onChange={(e) => seek(+e.target.value)}
      />
    </div>
  );
}

function planState(s: Simulation, p: Pose): VisualState {
  return {
    pose: p,
    target: p,
    basePose: s.basePose,
    geometry: s.geometry,
    actuators: ik(p, s.geometry, s.basePose).map((length) => ({ length, force: 0 })),
    objects: [],
  };
}
function PathTrace({
  points,
  bank,
  time,
  duration,
  style,
}: {
  points: ReturnType<typeof assessTrajectory>["points"];
  bank: number[];
  time: number;
  duration: number;
  style: RepeatStyle;
}) {
  if (points.length < 2 || duration === 0) return null;
  const timeline =
    style === "mirror"
      ? [
          ...points,
          ...points
            .slice(0, -1)
            .reverse()
            .map((p) => ({ ...p, t: duration - p.t })),
        ]
      : points;
  const max = Math.max(
    1,
    ...timeline.flatMap((p) => bank.map((i) => Math.abs(displayPose(p.pose, i)))),
  );
  return (
    <svg className="cut-wave" aria-hidden="true" viewBox="0 0 480 90" preserveAspectRatio="none">
      <path stroke="#55575c" strokeDasharray="4 3" d="M0 45H480" />
      {bank.map((i, k) => (
        <polyline
          key={i}
          fill="none"
          stroke={seriesColors[k + 1]}
          strokeWidth="1.6"
          vectorEffect="non-scaling-stroke"
          points={timeline
            .map(
              (p) =>
                ((p.t / duration) * 480).toFixed(2) +
                "," +
                (45 - (displayPose(p.pose, i) / max) * 38).toFixed(2),
            )
            .join(" ")}
        />
      ))}
      <path stroke="#fefeff" d={"M" + (time / duration) * 480 + " 0v90"} />
    </svg>
  );
}

export function MotionCuts({ b, close }: { b: Bench; close: () => void }) {
  const s = b.sim,
    keys = s.trajectory;
  const [index, select] = useState(Math.max(0, keys.length - 1));
  const [time, cue] = useState(keys[index]?.t ?? 0);
  const [playing, play] = useState(false);
  const [plane, switchPlane] = useState<(typeof planes)[number][0]>("shift");
  const [deleted, remember] = useState<PoseKey[] | null>(null);
  const [style, mode] = useState<RepeatStyle>(s.trajectoryStyle);
  const [editing, change] = useState(false);
  const source = keys[index];
  const selected = source ?? { t: 0, pose: s.target };
  const previous = keys[index - 1];
  const gap = previous ? selected.t - previous.t : 0;
  const duration = trajectoryLength(keys, style);
  const blocked = handsOff(b);
  const base = s.basePose.join("/");
  const analysis = useMemo(
    () => assessTrajectory(keys, style, s.geometry, s.basePose),
    [keys, style, s.geometry, base],
  );
  const { badIndex, peak, margin } = analysis;
  const cursor = useRef(0);
  useEffect(() => {
    if (!playing || s.estop || duration <= 0) {
      play(false);
      return;
    }
    let last = performance.now(),
      raf = 0;
    const loop = (t: number) => {
      cursor.current += clamp((t - last) * 0.001, 0, 0.1);
      last = t;
      if (cursor.current >= duration && style === "once") {
        cue(duration);
        play(false);
        return;
      }
      cursor.current %= duration;
      cue(cursor.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, s.estop, duration, style]);
  const p = source ? trajectoryPose(keys, style, time) : s.target;
  const check = limits(p, s.geometry, s.basePose);
  const atKey = Math.abs(time - selected.t) < 0.0001 && !playing;
  const panel = plane === "shift" ? [0, 1, 2] : [3, 4, 5];
  function point(i: number, frames = keys) {
    play(false);
    const next = clamp(i, 0, Math.max(0, frames.length - 1));
    select(next);
    cue(frames[next]?.t ?? 0);
  }
  function commit(frames: PoseKey[], i: number, revert = true) {
    if (blocked) return;
    if (s.scenario === "trajectory") {
      s.scenario = "manual";
      s.plan = null;
    }
    if (revert) remember(keys);
    s.trajectory = frames;
    point(i, frames);
    b.refresh();
  }
  function save(pose: Pose) {
    if (keys.length >= maximumKeys) return;
    commit(
      [...keys, { t: keys.length ? keys[keys.length - 1].t + 2 : 0, pose: [...pose] }],
      keys.length,
    );
    pulse(9);
  }
  function write(pose: Pose) {
    if (!source) return;
    commit(
      keys.map((f, i) => (i === index ? { ...f, pose } : f)),
      index,
      false,
    );
  }
  function retime(seconds: number) {
    if (!source || index === 0) return;
    const delta = seconds - gap;
    commit(
      keys.map((f, i) => (i >= index ? { ...f, t: +(f.t + delta).toFixed(3) } : f)),
      index,
      false,
    );
  }
  function start() {
    if (blocked || badIndex >= 0) return;
    b.session.cancel();
    b.session.run = null;
    if (s.startTrajectory()) {
      b.refresh();
      pulse(10);
      close();
    }
  }
  function seek(t: number) {
    play(false);
    cue(t);
    let idx = 0;
    for (let i = 1; i < keys.length; i++)
      if (Math.abs(keys[i].t - t) < Math.abs(keys[idx].t - t)) idx = i;
    select(idx);
  }
  function preview() {
    if (playing) {
      play(false);
      return;
    }
    cursor.current = time >= duration - 0.01 ? 0 : time;
    play(true);
  }
  const hint = blocked
    ? s.estop
      ? "請先解除制動"
      : "請先返回即時模擬。"
    : badIndex >= 0
      ? "姿態或中途路段超出限制"
      : keys.length < 2
        ? "至少需要兩格姿態。"
        : peak > s.geometry.maxVelocity
          ? "指令太快，實際平台會落後。"
          : "";
  return (
    <div
      className="motion-cuts"
      data-frames={keys.length}
      data-selected={index}
      data-playing={playing}
      data-time={numberAt(time, 2)}
    >
      <div className="cut-viewport">
        <LabMonitor
          b={b}
          badge={check.valid ? "IK · " + numberAt(time, 2) + " s" : "LIMIT"}
          live={playing}
          feed={{ frame: () => planState(s, p) }}
        >
          <button
            data-cut-action="preview"
            disabled={keys.length < 2 || s.estop}
            aria-pressed={playing}
            onClick={preview}
            title="預覽關鍵影格"
            aria-label="預覽關鍵影格"
          >
            {playing ? <Pause /> : <Play />}
          </button>
        </LabMonitor>
        <div className="cut-track">
          <div className="cut-time">
            <Diamond size={13} />
            <b>
              {keys.length ? index + 1 : 0} / {keys.length}
            </b>
            <span>
              {numberAt(time, 2)} <em>/ {numberAt(duration, 2)} s</em>
            </span>
          </div>
          <PathTrace
            points={analysis.points}
            bank={panel}
            time={time}
            duration={duration}
            style={style}
          />
          <CutRail
            keys={keys}
            time={time}
            index={index}
            duration={duration}
            disabled={keys.length < 2}
            label="軌跡時間"
            seek={seek}
          />
          <div className="cut-legend">
            {panel.map((k, i) => (
              <span key={k} data-qa-text style={{ color: seriesColors[i + 1] }}>
                {axisNames[k]} {numberAt(displayPose(p, k), 1)}
                {k < 3 ? " mm" : "°"}
              </span>
            ))}
          </div>
        </div>
      </div>
      <section className="cut-editor">
        <div className="cut-step">
          <button
            className="hx-key"
            data-cut-action="back"
            title="上一格"
            aria-label="上一格"
            disabled={!index}
            onClick={() => point(index - 1)}
          >
            <ArrowLeft />
          </button>
          <button
            className="cut-current"
            title="跳到選取影格"
            data-cut-action="jump"
            disabled={!source}
            onClick={() => point(index)}
          >
            <Diamond size={15} fill={atKey && source ? "currentColor" : "none"} />
            {source ? "K" + String(index + 1).padStart(2, "0") : "—"}
            <small>{numberAt(selected.t, 2)} s</small>
          </button>
          <button
            className="hx-key"
            data-cut-action="next"
            title="下一格"
            aria-label="下一格"
            disabled={index + 1 >= keys.length}
            onClick={() => point(index + 1)}
          >
            <ArrowRight />
          </button>
          <Flyout
            className="hx-key cut-add"
            name="hx-fly"
            title="影格選單"
            trigger={<Ellipsis size={17} />}
          >
            {(hide) => (
              <>
                <button
                  className="hx-fly-link"
                  disabled={blocked || !source || keys.length >= maximumKeys}
                  data-cut-op="duplicate"
                  onClick={() => {
                    save(selected.pose);
                    hide();
                  }}
                >
                  <Copy />
                  複製到結尾
                </button>
                <button
                  className="hx-fly-link"
                  disabled={blocked || !source}
                  data-cut-op="origin"
                  onClick={() => {
                    write([...HOME]);
                    hide();
                  }}
                >
                  <Crosshair />
                  此格設為原點
                </button>
                <button
                  className="hx-fly-link"
                  disabled={blocked}
                  data-cut-op="example"
                  onClick={() => {
                    commit(trainingMotion(), 1);
                    hide();
                  }}
                >
                  <Waypoints />
                  載入範例動作
                </button>
                <button
                  className="hx-fly-link"
                  disabled={blocked || !source}
                  data-cut-op="delete"
                  onClick={() => {
                    commit(readKeys(keys.filter((_, j) => j !== index)), index);
                    hide();
                  }}
                >
                  <Trash2 />
                  移除影格
                </button>
                {deleted && (
                  <button
                    className="hx-fly-link"
                    disabled={blocked}
                    data-cut-op="undo"
                    onClick={() => {
                      commit(deleted, 0);
                      hide();
                    }}
                  >
                    <Undo2 />
                    還原影格編輯
                  </button>
                )}
                <p className="console-note">
                  加入的是目前目標姿態。可以逐格改姿態與間隔，最多 30
                  格。預覽只看指令，執行時經過各腿的伺服限制。
                </p>
              </>
            )}
          </Flyout>
        </div>
        {source ? (
          <div className="lab-shelf cut-bank">
            <div className="cut-choice">
              <Strip
                items={[...planes, ["time", "時間"]]}
                active={editing ? "time" : plane}
                onChange={(v) => {
                  change(v === "time");
                  if (v !== "time") switchPlane(v);
                }}
                name="影格姿態"
              />
            </div>
            {editing ? (
              <div className="cut-clock">
                <Strip
                  items={repeat}
                  active={style}
                  name="重複方式"
                  disabled={blocked}
                  onChange={(v) => {
                    s.trajectoryStyle = v;
                    mode(v);
                    point(index);
                    b.refresh();
                  }}
                />
                {previous ? (
                  <Scrub
                    label="間隔"
                    value={gap}
                    min={0.2}
                    max={Math.max(10, gap)}
                    step={0.1}
                    digits={2}
                    unit="s"
                    disabled={blocked}
                    onChange={retime}
                  />
                ) : (
                  <p>起始影格固定在零秒。請到下一格調整間隔。</p>
                )}
                <p className="cut-help">
                  {style === "loop"
                    ? "首尾姿態不同時，會用兩秒平滑接回第一格。"
                    : style === "once"
                      ? "走到最後一格後，保持該姿態。"
                      : "沿相同姿態軌跡原路返回，持續往返。"}
                </p>
              </div>
            ) : (
              <div className="cut-settings">
                {panel.map((k, i) => {
                  const bound =
                    k === 3 || k === 4 ? Math.min(s.geometry.tiltLimit / DEG, 12) : legBounds[k];
                  return (
                    <div
                      data-frame-axis={axisKeys[k]}
                      key={axisKeys[k]}
                      style={{ "--mark": seriesColors[i + 1] } as CSSProperties}
                    >
                      <Scrub
                        label={axisNames[k]}
                        unit={k < 3 ? "mm" : "°"}
                        min={-bound}
                        max={bound}
                        value={displayPose(selected.pose, k)}
                        disabled={blocked}
                        step={k < 3 ? 1 : 0.1}
                        digits={1}
                        reset={0}
                        onChange={(n) => {
                          const pose: Pose = [...selected.pose];
                          pose[k] = displayToAxis(n, k);
                          write(pose);
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            )}
            <div className="cut-read">
              <span>ΔL {numberAt(margin * 1000, 1)} mm</span>
              <span>Vₘ {numberAt(peak * 1000, 0)} mm/s</span>
            </div>
          </div>
        ) : (
          <div className="cut-empty lab-shelf">
            <Move3d size={33} />
            <h3>編排平台動作</h3>
            <p>
              先加入平台目前的目標姿態，或從四格範例開始。拖曳時間軸可以預覽，執行時由六支缸帶動台面。
            </p>
            <button
              className="hx-key"
              data-cut-action="example"
              disabled={blocked}
              onClick={() => commit(trainingMotion(), 1)}
            >
              <Waypoints />
              試用範例動作
            </button>
          </div>
        )}
        <div className="cut-lower">
          {hint && !!source && (
            <p data-qa-text role="status" className="cut-alert">
              {badIndex >= 0 && "K" + String(badIndex + 1).padStart(2, "0") + " · "}
              {hint}
            </p>
          )}
          <div className="lab-pair">
            <button
              data-cut-action="save"
              disabled={blocked || keys.length >= maximumKeys}
              className="hx-key"
              onClick={() => save(s.target)}
            >
              <Plus />
              加入姿態
            </button>
            <button
              data-cut-action="run"
              disabled={blocked || keys.length < 2 || badIndex >= 0}
              className="hx-primary"
              onClick={start}
            >
              <Play fill="currentColor" />
              執行軌跡
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
