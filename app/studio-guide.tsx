import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type CSSProperties,
} from "react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  Crosshair,
  Hand,
  Keyboard,
  Move3d,
  Pause,
  Play,
  Pointer,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Touchpad,
  Undo2,
} from "lucide-react";
import { APPLICATIONS, type ApplicationId } from "../lib/applications";
import { type WorldDraw } from "../lib/director";
import type { SceneCommand } from "../lib/world-gesture";
import type { LabScene } from "../lib/scene";
import type { Simulation } from "../lib/simulation";
import { locale } from "../lib/locale";
import { pulse, quietMotion } from "../lib/render-profile";
import { Rehearsal } from "../lib/rehearsal";
import { Flyout } from "./console-elements";
import { worldGuides } from "./world-cue";
import { icons } from "./scenario-panels";
import { SceneControls, sceneGestureInfo } from "./scene-controls";
import { lessonPath, quickTips, axisLabels } from "./coach-example";
import { DirectPad, driveTypes, normalizePose, poseAt, twistAt, type Drive } from "./motion-pad";
import {
  DemoOverlay,
  PracticeTouch,
  PracticeImpact,
  blankHit,
  type Exercise,
} from "./coach-gesture";

const zero = { x: 0, y: 0 };
const axes = ["x", "y"] as const;
type Mode = "single" | "pair" | "fine" | Drive | Exercise;
const manual = [
  ["tilt", "傾斜", "左右拖動調整橫滾，上下拖動調整俯仰。"],
  ["translate", "平移", "橫向拖動改變 X 位置，往上拖動讓台面向前平移。"],
  [
    "twist",
    "升轉",
    "雙指張開讓平台升高，像轉瓶蓋一樣旋轉雙指改變偏航。也能單指左右旋轉、上下升降。",
  ],
  ["launch", "投球", "按住台面選起點。拖出拋物線，讓橘色落點留在台面上再放手。"],
  ["push", "推台", "從靠近邊緣處拖出施力方向，放開後看伺服如何將台面拉回。"],
] as const;
function show(n: number) {
  const x = Math.round(n * 100);
  return (x > 0 ? "+" : "") + x + "%";
}
type Props = {
  id: ApplicationId;
  sim: Simulation;
  rig: LabScene;
  drive: Drive;
  draw: MutableRefObject<WorldDraw | null>;
  practice: MutableRefObject<Rehearsal | null>;
  close: () => void;
  braked: boolean;
};

function Notes({ id }: { id: ApplicationId }) {
  const source = APPLICATIONS.find((a) => a.id === id)!.source;
  const [page, choose] = useState(0);
  return (
    <Flyout
      className="coach-notes"
      name="coach-keys"
      title="操作提示"
      label="鍵盤、手勢與手冊"
      trigger={
        <>
          <Keyboard size={17} />
          <span>操作提示</span>
        </>
      }
    >
      <div className="sensor-switch coach-topics">
        {["操控", "台面", "鍵盤"].map((label, i) => (
          <button key={i} type="button" aria-pressed={page === i} onClick={() => choose(i)}>
            {label}
          </button>
        ))}
      </div>
      <ul className="coach-tips" data-topic={page}>
        {id !== "manual" ? (
          <>
            <li>
              <Pointer />
              <p>從畫面任意位置開始拖動。放開會保持指令，雙點實景回中。</p>
            </li>
            <li data-index="2">
              <Keyboard />
              <p>右鍵拖曳模擬雙指。按住 Shift 慢速拖曳，方向鍵微調，Home 歸零。</p>
            </li>
            <li>
              <SlidersHorizontal />
              <p>{sceneGestureInfo[id].hint}</p>
            </li>
          </>
        ) : (
          <>
            <li>
              <Move3d />
              <p>開啟拖動台面後，可直接拖曳 3D 畫面。雙點回原點，雙指開合升降、旋轉偏航。</p>
            </li>
            <li data-index="2">
              <Keyboard />
              <p>方向鍵微調，Home 回原點。投球和推台練習可按 Enter 示範。</p>
            </li>
          </>
        )}
        <li data-index="1">
          <Target />
          <p>在實驗工具選「投球」。按住台面，拖出拋物線後放手。</p>
        </li>
        <li data-index="1">
          <Hand />
          <p>選「推台」，輕點台面即可敲擊。拖得越遠，放開後的衝量越大。</p>
        </li>
        <li data-index="2">
          <Crosshair />
          <p>在視窗拖曳環視、雙指縮放。選一支致動器可檢查其長度、速度與負載。</p>
        </li>
      </ul>
      {source && (
        <a className="coach-link" href={source.url} target="_blank" rel="noreferrer">
          <ArrowUpRight size={16} />
          應用依據
        </a>
      )}
      <a className="coach-link" href="/?reference=manual">
        <BookOpen size={16} />
        系統手冊
      </a>
    </Flyout>
  );
}
const tolerance = 0.085;
function goalError(live: SceneCommand, target: SceneCommand) {
  return Math.max(Math.abs(live.x - target.x), Math.abs(live.y - target.y));
}
const ticks = Array.from({ length: 21 }, (_, i) => {
  const half = i === 10 ? 8 : i % 5 === 0 ? 6 : 3;
  return "M" + 10 * i + " " + (8 - half) + "v" + 2 * half;
}).join("");
function Gauge({ now, aim, mini = false }: { now: number; aim: number; mini?: boolean }) {
  const position = (n: number) => Math.min(100, Math.max(0, 50 + 50 * n)) + "%";
  return (
    <i
      aria-hidden="true"
      className={mini ? "coach-mini" : "coach-scale"}
      style={
        {
          "--now": position(now),
          "--aim": position(aim),
          "--left": position(aim - tolerance),
          "--right": position(aim + tolerance),
        } as CSSProperties
      }
    >
      {!mini && (
        <svg viewBox="0 0 200 16" preserveAspectRatio="none" width="100%" height="100%" fill="none">
          <path d="M0 8H200" stroke="#64676c" vectorEffect="non-scaling-stroke" />
          <path d={ticks} stroke="#9fa2a7" opacity=".82" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <i />
      <b />
      <strong />
    </i>
  );
}
function Goal({
  names,
  live,
  target,
  hands,
  done,
  format,
}: {
  names: readonly [string, string];
  live: SceneCommand;
  target: SceneCommand;
  hands: boolean;
  done: boolean;
  format: (i: number, x: number) => string;
}) {
  return (
    <section className="coach-goal" data-aligned={done}>
      <h4>
        {done ? (
          <>
            <Check size={16} />
            兩軸已對準
          </>
        ) : (
          <>
            <Crosshair size={16} />
            拖曳對準綠色標記
          </>
        )}
      </h4>
      {axes.map((a, i) => (
        <div
          className="coach-track"
          key={a}
          data-good={hands && Math.abs(live[a] - target[a]) <= tolerance}
        >
          <div>
            <b>{names[i]}</b>
            <em>{format(i, target[a])}</em>
          </div>
          <Gauge now={live[a]} aim={target[a]} />
        </div>
      ))}
    </section>
  );
}
export function StudioGuide({ id, sim, rig, drive, draw, practice, close, braked }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const resetInstrument = useRef<(() => void) | null>(null);
  const [mode, select] = useState<Mode>(id === "manual" ? drive : "single");
  const deck = id === "manual";
  const fine = mode === "fine";
  const impact = mode === "push" || mode === "launch" ? mode : null;
  const pair = mode === "pair";
  const axis = mode === "twist" || mode === "translate" ? mode : "tilt";
  const path = useMemo(() => lessonPath(id, pair, axis), [id, pair, axis]);
  const [step, seek] = useState(() => (quietMotion() || braked ? 120 : 0));
  const [playing, play] = useState(() => !quietMotion() && !braked);
  const [hands, control] = useState(false);
  const [hit, setHit] = useState(blankHit);
  const [stick, setStick] = useState(zero);
  const [revision, bump] = useState(0);
  const progress = useRef(step);
  const info = APPLICATIONS.find((a) => a.id === id)!;
  const Icon = icons[id];
  const active = hands || fine || !!impact;
  const live = active ? stick : path[step].command;
  const aim = path[120].command;
  const guided = !impact && !fine;
  const parked = !active && !playing && step >= 120;
  const error = goalError(live, aim);
  const aligned = hands && guided && error <= tolerance;
  const latched = useRef(false);
  useEffect(() => {
    if (aligned && !latched.current && !braked) {
      pulse();
      latched.current = true;
    }
    if (!hands || error > tolerance * 1.5) latched.current = false;
  }, [aligned, braked, hands, error]);
  const definition = driveTypes.find((a) => a.id === axis)!;
  const format = (i: number, v: number) =>
    deck ? (v * definition.scale[i]).toFixed(1) + definition.unit[i] : show(v);
  const names = id === "manual" ? definition.axes : axisLabels(id);
  const caption =
    id === "manual"
      ? manual.find((d) => d[0] === mode)![2]
      : fine
        ? sceneGestureInfo[id].hint
        : pair
          ? worldGuides[id].pair
          : worldGuides[id].single;
  const actual = practice.current;
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const trial = new Rehearsal(id, sim, rig, (arg) => draw.current?.(arg), canvas.current!);
    practice.current = trial;
    setReady(true);
    return () => {
      practice.current = null;
      trial.dispose();
    };
  }, [id, practice, sim, rig, draw]);
  useLayoutEffect(() => {
    const trial = practice.current;
    if (!trial) return;
    trial.overhead = !!impact;
    trial.playing = !braked && (active || playing);
    if (braked) {
      play(false);
      return;
    }
    if (!impact && !(active && deck)) {
      if (deck) trial.sim.followHand(poseAt(trial.sim.target, axis, live));
      else trial.apps.setInput(live.x, live.y);
    }
    if (!active && !playing && step === 120 && trial.sim.time === 0) trial.still();
    trial.invalidate();
  }, [practice, deck, axis, playing, braked, live, impact, active, mode, revision, step]);
  useEffect(() => {
    if (!playing || active || braked) return;
    let frame = 0;
    let t = performance.now();
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      if (motion.matches) {
        play(false);
        seek(120);
        progress.current = 120;
      }
    };
    function tick(now: number) {
      const dt = Math.min(100, Math.max(0, now - t));
      t = now;
      progress.current = Math.min(120, progress.current + (dt * 120) / 2850);
      seek(Math.round(progress.current));
      if (progress.current < 120) frame = requestAnimationFrame(tick);
      else play(false);
    }
    frame = requestAnimationFrame(tick);
    motion.addEventListener("change", stop);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", stop);
    };
  }, [playing, braked, active, revision]);

  function change(next: Mode, run = !quietMotion()) {
    const trial = practice.current;
    if (braked || !trial) return;
    trial.reset();
    control(false);
    setStick(zero);
    setHit(blankHit());
    select(next);
    progress.current = run ? 0 : 120;
    seek(progress.current);
    play(run && next !== "fine" && next !== "launch" && next !== "push");
    bump((n) => n + 1);
  }
  function center() {
    const trial = practice.current;
    if (!trial || braked) return;
    play(false);
    control(true);
    setStick(zero);
    setHit(blankHit());
    if (deck) {
      trial.sim.clearObjects();
      trial.sim.home();
    } else trial.apps.setInput(0, 0);
  }
  function take() {
    const trial = practice.current;
    if (!trial || braked || active) return;
    control(true);
    play(false);
    if (deck) trial.sim.followHand(poseAt(trial.sim.target, axis, zero));
    else trial.apps.setInput(0, 0);
  }
  function send(x: number, y: number) {
    const trial = practice.current;
    if (!trial || braked) return;
    take();
    const value = { x, y };
    if (!deck || trial.sim.followHand(poseAt(trial.sim.target, axis, value))) setStick(value);
  }
  function twist(height: number, yaw: number) {
    const trial = practice.current;
    if (!trial || braked) return;
    take();
    const s = trial.sim;
    if (s.followHand(twistAt(s.target, height, yaw))) setStick(normalizePose(s.target, axis));
  }
  const replay = step >= 120 || hands;
  const action = playing ? "暫停示範" : replay ? "重播示範" : "播放示範";
  const Action = playing ? Pause : replay ? RotateCcw : Play;
  const state = braked
    ? "制動中"
    : aligned
      ? "兩軸已對準"
      : active
        ? "練習中"
        : playing
          ? "示範中"
          : step >= 120
            ? "換你試試"
            : "已暫停";
  const NotesIcon = fine ? Touchpad : SlidersHorizontal;
  const lock = !ready || braked;
  return (
    <section
      className="gesture-lesson"
      data-kind={deck ? "rig" : fine ? "fine" : "scene"}
      data-mode={mode}
      data-control={active}
      data-stage={active ? "hands" : parked ? "ready" : "demo"}
      aria-label="手勢示範"
    >
      <header className="lesson-tools">
        {deck ? (
          manual.map(([key, text]) => (
            <button
              type="button"
              key={key}
              data-lesson={key}
              aria-pressed={mode === key}
              disabled={lock}
              onClick={() => change(key)}
              aria-label={text}
            >
              {locale === "en"
                ? { tilt: "Tilt", translate: "Slide", twist: "Lift", launch: "Cast", push: "Push" }[
                    key
                  ]
                : text}
            </button>
          ))
        ) : (
          <>
            <button
              type="button"
              data-lesson="single"
              disabled={lock}
              aria-pressed={mode === "single"}
              onClick={() => change("single")}
            >
              <Pointer size={17} />
              單指拖曳
            </button>
            <button
              type="button"
              data-lesson="pair"
              disabled={lock}
              aria-pressed={pair}
              onClick={() => change("pair")}
            >
              <Hand size={17} />
              雙指操作
            </button>
          </>
        )}
        {impact || fine ? (
          <button
            type="button"
            onClick={() => (fine ? resetInstrument.current?.() : center())}
            aria-label="練習歸零"
            title="練習歸零"
            disabled={lock}
          >
            <Crosshair size={17} />
          </button>
        ) : (
          <button
            type="button"
            disabled={lock}
            aria-label={action}
            title={action}
            onClick={() => (playing ? play(false) : replay ? change(mode, true) : play(true))}
          >
            <Action size={17} />
          </button>
        )}
      </header>
      <div
        className="lesson-surface"
        data-braked={braked}
        onPointerDownCapture={(e) => {
          if (e.button === 0 || (!deck && e.pointerType === "mouse" && e.button === 2)) take();
        }}
      >
        <canvas ref={canvas} aria-label="獨立的即時練習場景" />
        {!active && <DemoOverlay step={step} path={path} />}
        {id !== "manual" ? (
          <PracticeTouch pair={pair} id={id} value={stick} send={send} disabled={lock} />
        ) : impact ? (
          <PracticeImpact
            key={impact}
            practice={practice}
            rig={rig}
            mode={impact}
            disabled={lock}
            onHit={setHit}
          />
        ) : (
          <DirectPad
            group={axis}
            disabled={lock}
            value={stick}
            onMove={send}
            onTwist={twist}
            onCenter={center}
          />
        )}
        <small className="lesson-state" data-live={active} role="status">
          {aligned && !braked ? <Check size={14} /> : <i />}
          {state}
        </small>
        {braked && <b className="lesson-lock">解除制動後繼續練習</b>}
        {!active && (
          <div
            className="lesson-duration"
            aria-hidden="true"
            style={{ transform: "scaleX(" + step / 120 + ")" }}
          />
        )}
      </div>
      <div className="lesson-output">
        {impact ? (
          <>
            <span>
              {impact === "launch" ? "出手速度" : "施力衝量"} {hit.value.toFixed(2)}{" "}
              {impact === "launch" ? "m/s" : "N·s"}
            </span>
            <span>
              {impact === "launch" ? "投球次數" : "推台次數"} {hit.count}
            </span>
          </>
        ) : (
          axes.map((a, i) => (
            <span
              key={a}
              data-axis={a}
              data-value={Math.round(live[a] * 100)}
              data-good={hands && Math.abs(live[a] - aim[a]) <= tolerance}
            >
              {names[i]} {format(i, live[a])}
              {guided && <Gauge mini now={live[a]} aim={aim[a]} />}
            </span>
          ))
        )}
      </div>
      <div className="coach-column">
        <div className="coach-heading">
          <Icon size={22} />
          <h3>{info.title}</h3>
        </div>
        <div className="coach-instruction">
          <h4>
            {impact
              ? impact === "launch"
                ? "練習投球"
                : "練習施力"
              : fine
                ? sceneGestureInfo[id as Exclude<ApplicationId, "manual">].name
                : "直接在畫面上練習"}
          </h4>
          <p className="lesson-text" id="practice-caption">
            {id !== "manual" && fine ? (
              <>
                <span className="coach-full">{caption}</span>
                <span className="coach-brief">{quickTips[id]}</span>
              </>
            ) : (
              caption
            )}
          </p>
          {guided && (
            <small>
              {pair && matchMedia("(pointer:fine)").matches
                ? "在這裡直接拖曳，回到實景用右鍵拖曳。"
                : "雙點畫面歸零，放手保持指令。"}
            </small>
          )}
        </div>
        {id !== "manual" && fine && actual ? (
          <SceneControls
            id={id}
            resetControl={resetInstrument}
            frame={actual.apps.world}
            value={stick}
            disabled={lock}
            onMove={send}
            onCenter={center}
          />
        ) : impact ? (
          <div className="coach-art">
            <img
              alt=""
              src={
                import.meta.env.BASE_URL +
                "stage/" +
                (impact === "launch" ? "top" : "profile") +
                ".webp"
              }
            />
            <span>
              <Check size={16} />
              {hit.count ? "已完成練習" : "可重複練習"}
            </span>
          </div>
        ) : (
          <Goal
            done={aligned}
            format={format}
            names={names}
            live={live}
            target={aim}
            hands={hands}
          />
        )}
        <small className="coach-reminder">練習時，原場景會停在原處。關閉後就能接著操作。</small>
      </div>
      <div className="coach-actions">
        <Notes id={id} />
        {!deck ? (
          <button
            className="coach-next"
            disabled={lock}
            onClick={() => change(fine ? "single" : "fine")}
            data-fine={fine}
          >
            <NotesIcon size={16} />
            {fine ? "手勢練習" : "儀器練習"}
          </button>
        ) : (
          <button disabled={lock} className="coach-center" onClick={center}>
            <Crosshair size={16} />
            {locale === "en" ? "Reset" : "歸零"}
          </button>
        )}
        <button className="coach-release" onClick={close}>
          <Undo2 size={16} />
          結束練習
        </button>
      </div>
    </section>
  );
}
