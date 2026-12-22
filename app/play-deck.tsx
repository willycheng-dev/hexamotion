import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowUpRight,
  Camera,
  Focus,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Expand,
  Hand,
  History,
  Route,
  Trophy,
  Waypoints,
  X,
  Zap,
} from "lucide-react";
import { Flyout } from "./console-elements";
import { RigTools } from "./rig-tools";
import { Glide } from "./v9/glide";
import {
  BenchActions,
  CameraMenu,
  OverlayMenu,
  ReviewDock,
  StageNotice,
  StatusLine,
  useMessage,
  type Bench,
} from "./bench";
import { pulse } from "../lib/render-profile";
import { tilt } from "../lib/review-track";
import { type SphereKind } from "../lib/test-bodies";
import { GameTray } from "./play-game";
import { ReviewPeak } from "./review-time";
import { MaterialTray, MeasureBall, RouteTray, TelemetryMenu } from "./play-tray";
import { usePlayHands, type Activity as Mode, type PlayProps } from "./play-hands";

export const games = [
  ["free", "自由玩", Hand, "選球、拋球與自動控制"],
  ["path", "畫路徑", Route, "在台面上畫出路線"],
  ["maze", "迷宮", Waypoints, "穿過光圈，避開陷阱"],
  ["challenge", "挑戰", Trophy, "選擇計時或節能挑戰"],
  ["film", "拍影片", Clapperboard, "佈置鏡頭與錄影"],
] as const;
function GameNav({ panel, b }: { panel: Mode; b: Bench }) {
  const [, name, Icon] = games.find(([k]) => k === panel) ?? games[0];
  function pick(v: Mode) {
    if (v !== panel) {
      pulse();
      b.onPanel(v);
    }
  }
  return (
    <>
      <nav className="hx-activities" aria-label="遊玩內容">
        {games.map(([id, text, Glyph]) => (
          <button
            key={id}
            data-game={id}
            aria-pressed={panel === id}
            disabled={b.filmActive && panel !== id}
            onClick={() => pick(id)}
          >
            <Glyph size={17} />
            {text}
          </button>
        ))}
        <Glide />
      </nav>
      <Flyout
        name="hx-fly hx-choices"
        placement="start"
        title="遊玩內容"
        label={"遊玩內容" + " · " + name}
        className="hx-mode-menu"
        trigger={
          <>
            <Icon size={18} />
            <strong>{name}</strong>
            <ChevronDown size={15} />
          </>
        }
      >
        {(close) => (
          <nav aria-label="選擇玩法">
            {games.map(([id, text, Glyph, line]) => (
              <button
                className="hx-fly-link"
                key={id}
                data-game={id}
                aria-pressed={panel === id}
                disabled={b.filmActive && panel !== id}
                onClick={() => {
                  close();
                  pick(id);
                }}
              >
                <Glyph />
                <span>
                  {text}
                  <small>{line}</small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </nav>
        )}
      </Flyout>
    </>
  );
}
function VisualOptions({ b }: { b: Bench }) {
  const r = b.rig;
  return (
    <OverlayMenu
      b={b}
      extra={
        <>
          <div className="console-caption">運動顯示</div>
          <button
            className="console-option"
            role="switch"
            aria-checked={r.trail.showTrails}
            onClick={() => {
              r.trail.showTrails = !r.trail.showTrails;
              b.refresh();
            }}
          >
            <Route size={16} />
            球體光跡
            <span />
          </button>
          <button
            className="console-option"
            role="switch"
            aria-checked={r.trail.showContacts}
            onClick={() => {
              r.trail.showContacts = !r.trail.showContacts;
              b.refresh();
            }}
          >
            <Zap size={16} />
            碰撞波紋
            <span />
          </button>
          <button
            className="console-option"
            role="switch"
            aria-checked={r.showBallVectors}
            onClick={() => {
              r.showBallVectors = !r.showBallVectors;
              b.refresh();
            }}
          >
            <ArrowUpRight size={16} />
            速度與加速度箭頭
            <span />
          </button>
          <p className="console-note">青綠色代表速度，琥珀色代表加速度，紫色指向目標。</p>
        </>
      }
    />
  );
}

export function PlayDeck({ b, panel, viewport }: { b: Bench; panel: Mode; viewport: ReactNode }) {
  const [sphere, pick] = useState<SphereKind>("ball");
  const [height, setHeight] = useState(0.12);
  const [message, notice] = useMessage();
  const { sim: s, session: p, rig } = b;
  const match = panel === "challenge" || panel === "maze",
    preview = match && !p.run && !s.replaying;
  const film = panel === "film";
  const props: PlayProps = { b, panel, sphere, pick, height, setHeight, notice, begin };
  const hands = usePlayHands(props);
  const [CodeIcon, caption] = match
    ? [Trophy, p.run?.title ?? (panel === "maze" ? p.maze.name : p.challenge.name)]
    : panel === "path"
      ? [Route, "路線循跡"]
      : [Activity, "即時物理"];
  const defaultCamera =
    panel === "maze" ? "board" : panel === "challenge" || panel === "path" ? "track" : "orbit";
  useEffect(() => {
    if (b.active && panel !== "film" && b.manipulator !== "off") b.setManip("off");
  }, [panel, b.active]);
  function begin() {
    if (s.estop || s.replaying || b.filmActive) return;
    if (panel === "challenge") p.startChallenge();
    else p.startMaze();
    b.preset(defaultCamera);
    hands.change("tilt");
    pulse(13);
    b.refresh();
  }
  const replay = () => {
    if (s.replay(true)) {
      s.speed = 0.5;
      hands.change("orbit");
      b.refresh();
    }
  };
  const status = s.estop
    ? "STOP"
    : s.replaying
      ? "REPLAY"
      : preview
        ? "PREVIEW"
        : s.paused
          ? "PAUSED"
          : "LIVE";
  const elapsed = s.replaying ? b.viewFrame.time : p.run && match ? p.run.elapsed : s.time;
  const clock =
    String(Math.floor(elapsed / 60)).padStart(2, "0") +
    ":" +
    String(Math.floor(elapsed % 60)).padStart(2, "0");
  return (
    <div
      className="hx-bay hx-play"
      data-play={panel}
      data-expanded={b.expanded}
      data-active={p.active && match}
      data-review={s.replaying}
      data-bodies={s.objects.length}
      data-sphere={sphere}
      data-run={p.run?.phase ?? "menu"}
      data-task={s.activeTask ?? "idle"}
      data-follow={s.ballControlMode}
      data-speed={s.speed}
      data-x={s.pose[4].toFixed(5)}
      data-y={s.pose[3].toFixed(5)}
      data-steer={[p.joystick.x.toFixed(2), p.joystick.y.toFixed(2)].join(",")}
      data-lap={Math.round(s.drawnPath.length * 1000)}
      data-course-id={p.run?.key ?? (preview ? (panel === "maze" ? p.maze.id : p.challengeId) : "")}
    >
      <header className="hx-mast">
        <GameNav panel={panel} b={b} />
        <BenchActions b={b} mode="play" />
      </header>
      <div className="hx-play-layout">
        <section
          className="hx-screen"
          data-stage={s.replaying ? "review" : preview ? "preview" : status.toLowerCase()}
          data-moving={!!hands.feedback}
        >
          <header className="hx-visor">
            <div className="hx-led">
              <i />
              {status}
            </div>
            <span className="hx-ident">
              <CodeIcon size={15} />
              {caption}
            </span>
            {hands.toolbars}
            <div className="hx-viewset">
              {!film && (
                <RigTools
                  rig={rig}
                  onSelect={b.onSelect}
                  resetCamera={() => b.preset(defaultCamera)}
                />
              )}

              {!preview && <TelemetryMenu b={b} />}
              <CameraMenu b={b} />
              <VisualOptions b={b} />
              <button
                title="保存截圖"
                aria-label="保存截圖"
                className="hx-shot"
                onClick={b.screenshot}
              >
                <Camera size={17} />
              </button>
              <button
                title={b.expanded ? "退出展示" : "展示模式"}
                aria-label={b.expanded ? "退出展示" : "展示模式"}
                className="hx-expand"
                onClick={() => b.expand(!b.expanded)}
              >
                {b.expanded ? <X size={17} /> : <Expand size={16} />}
              </button>
            </div>
          </header>
          <div className="hx-render">
            {viewport}
            {hands.overlay}
            {!match && !film && rig.measure.mode === "off" && (
              <div className="hx-legend">
                <small>HX–06</small>
                <span>
                  {"台面傾角"}
                  <b>{tilt(b.viewFrame)?.toFixed(1) ?? "—"}°</b>
                </span>
              </div>
            )}
            <StageNotice b={b} />
            {p.active && match && p.run && (
              <div className="hx-score-tick">
                <FlagTag b={b} />
              </div>
            )}
            {message && !s.estop && (
              <div className="hx-tip" role="status">
                {message}
              </div>
            )}
            {!match && !film && !s.replaying && (
              <div className="hx-quick">
                <button
                  aria-label="重設視角"
                  title="重設視角"
                  onClick={() => b.preset(defaultCamera)}
                >
                  <Focus />
                </button>
                <button
                  aria-label="即時回看"
                  title="即時回看"
                  disabled={s.recent.length < 2 || s.estop || s.recording}
                  onClick={replay}
                >
                  <History />
                  <span>回看</span>
                </button>
              </div>
            )}
          </div>
          {s.replaying ? (
            <ReviewDock b={b} />
          ) : (
            <div className="hx-hint">
              <Hand size={15} />
              <span>{hands.hint}</span>
              <time data-time={elapsed.toFixed(4)}>{preview ? "— : —" : clock}</time>
            </div>
          )}
        </section>
        <aside className="hx-tray" data-task={panel}>
          <div className="hx-tray-page" key={panel}>
            {s.replaying && !film ? (
              <ReviewPanel b={b} />
            ) : panel === "free" ? (
              <MaterialTray {...props} hands={hands} />
            ) : panel === "path" ? (
              <RouteTray {...props} hands={hands} />
            ) : match ? (
              <GameTray {...props} />
            ) : (
              <div className="hx-loading">正在準備導播台…</div>
            )}
          </div>
        </aside>
      </div>
      <StatusLine b={b} />
    </div>
  );
}
function FlagTag({ b }: { b: Bench }) {
  const r = b.session.run!;
  return (
    <>
      <b>{Math.max(0, r.limit - r.elapsed).toFixed(1)} s</b>
      {r.kind === "maze" && (
        <small>
          {r.checkpoint} / {b.session.maze.checkpoints.length}
        </small>
      )}
    </>
  );
}
function ReviewPanel({ b }: { b: Bench }) {
  const s = b.sim;
  return (
    <div className="hx-tray-body hx-recap">
      <History size={36} />
      <strong>{s.reviewingRecent ? "即時回看" : "重播錄製"}</strong>
      <p>拖曳時間尺，往上拉開再左右微調。點菱形或按 P 跳到峰值。</p>
      <ReviewPeak b={b} />
      <div className="sensor-switch">
        {[0.1, 0.25, 0.5, 1].map((n) => (
          <button
            key={n}
            aria-pressed={s.speed === n}
            onClick={() => {
              s.speed = n;
              b.refresh();
            }}
          >
            {n}×
          </button>
        ))}
      </div>
      <button className="hx-key" onClick={b.screenshot}>
        <Camera />
        保存截圖
      </button>
      <button className="hx-primary" onClick={() => b.onPanel("film")}>
        <Clapperboard />
        拍影片
      </button>
      {b.viewFrame.ballState && (
        <div className="hx-data">
          <MeasureBall b={b} />
        </div>
      )}
    </div>
  );
}
