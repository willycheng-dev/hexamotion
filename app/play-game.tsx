import { useState, type CSSProperties } from "react";
import {
  Award,
  ArrowLeft,
  ArrowRight,
  Check,
  Crosshair,
  Download,
  Flag,
  History,
  Lightbulb,
  Medal,
  Play,
  RotateCcw,
  Share2,
  Target,
  Trophy,
  Waves,
  Zap,
} from "lucide-react";
import { MAZES } from "../lib/mazes";
import { DEFAULT_GEOMETRY, HOME } from "../lib/kinematics";
import { locale } from "../lib/locale";
import { pulse } from "../lib/render-profile";
import { CHALLENGES, ENERGY_HOLD, type PlayResult, type PlaySession } from "../lib/play-session";
import type { VisualState } from "../lib/scene";
import { scoreCard } from "../lib/score-card";
import { Flyout } from "./console-elements";
import { SignalTag, type Bench } from "./bench";
import { PlateLabel, MeasureBall } from "./play-tray";
import type { PlayProps } from "./play-hands";

// While choosing a level the engine is parked. Its objects remain intact
// until the player explicitly starts a timed run under standard conditions.
export function coursePreview(p: PlaySession, clock: number): VisualState {
  const maze = p.mode === "maze" ? p.maze : null;
  const start = maze?.start ?? { x: 0.115, y: -0.085 };
  return {
    time: clock,
    pose: HOME,
    target: HOME,
    basePose: [0, 0, 0, 0, 0, 0],
    geometry: DEFAULT_GEOMETRY,
    actuators: [],
    objects: [
      {
        id: 0,
        type: "ball",
        position: { x: start.x, y: start.y, z: HOME[2] + 0.042 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
      },
    ],
    maze,
    checkpoint: 0,
    gateOffsets: maze?.gates?.map(
      (g) => g.sense * g.travel * Math.sin((clock * Math.PI * 2) / g.period),
    ),
    gameTarget: !maze
      ? {
          ...p.challenge.target,
          radius: 0.015,
          ...(p.challenge.id === "sea" ? { safeRadius: 0.18 } : {}),
        }
      : undefined,
  };
}
function GoalArt({ id }: { id: string }) {
  const Icon =
    id === "center" ? Crosshair : id === "precision" ? Target : id === "sea" ? Waves : Zap;
  return (
    <div className="hx-goal-pic">
      <svg viewBox="-50 -50 100 100" fill="none" stroke="currentColor">
        <circle r="40" strokeDasharray=".72 3.46" strokeWidth="4" />
        <circle r="34" opacity=".6" />
        <path d="M0 -43V-30M0 30V43M-43 0H-30M30 0H43" strokeWidth="2" />
      </svg>
      <Icon size={24} />
    </div>
  );
}

function Progress({ b }: { b: Bench }) {
  const p = b.session,
    r = p.run!,
    s = b.sim;
  const next = r.checkpoint === p.maze.checkpoints.length;
  const ball = s.ball;
  const distance = ball ? Math.hypot(ball.x - r.target.x, ball.y - r.target.y) : 0;
  const text =
    r.phase === "ready"
      ? "等待球落到起點"
      : r.kind === "sea"
        ? "留在安全圓內"
        : r.kind === "maze" && !next
          ? "下一個光圈" + " " + (r.checkpoint + 1)
          : "在目標內停穩";
  const hold = r.kind === "energy" ? ENERGY_HOLD : r.kind === "maze" ? 0.6 : 0.8;
  const meter =
    r.kind === "maze" && !next ? r.checkpoint / p.maze.checkpoints.length : p.dwellFraction;
  const remaining = Math.max(0, r.limit - r.elapsed);
  return (
    <div
      className="hx-game-run"
      data-position={ball ? [ball.x, ball.y].map((v) => v.toFixed(5)).join(",") : ""}
      data-velocity={ball ? [ball.vx, ball.vy].map((v) => v.toFixed(5)).join(",") : ""}
      data-target={[r.target.x, r.target.y].join(",")}
      data-time={r.elapsed.toFixed(4)}
      data-checkpoint={r.checkpoint}
    >
      <div className="hx-time">
        <div>
          <small>{text}</small>
          <strong data-final={remaining < 8}>
            {remaining.toFixed(1)} <em>s</em>
          </strong>
        </div>
        <div className="hx-progress" style={{ "--done": meter * 360 + "deg" } as CSSProperties}>
          <b>
            {r.kind === "maze" && !next
              ? r.checkpoint + " / " + p.maze.checkpoints.length
              : r.kind === "sea"
                ? Math.floor(r.elapsed) + " s"
                : Math.min(hold, r.dwell).toFixed(1) + " s"}
          </b>
          <small>{r.kind === "maze" && !next ? "通過" : r.kind === "sea" ? "存活" : "停穩"}</small>
        </div>
      </div>
      {r.kind === "maze" && (
        <div className="hx-checkpoints">
          {p.maze.checkpoints.map((_, i) => (
            <span key={i} data-collected={r.checkpoint > i} data-next={i === r.checkpoint}>
              {r.checkpoint > i ? <Check size={14} /> : i + 1}
            </span>
          ))}
          <span data-next={next}>
            <Flag size={13} />
          </span>
        </div>
      )}
      <div className="hx-game-facts">
        <SignalTag label="距離目標" value={(distance * 1000).toFixed(1)} unit="mm" />
        <SignalTag
          label="球速"
          value={Math.round((ball?.speed ?? 0) * 1000).toString()}
          unit="mm/s"
        />
        {r.kind === "energy" ? (
          <SignalTag label="機械功" value={r.workJ.toFixed(2)} unit="J" />
        ) : (
          <SignalTag label="碰撞" value={r.collisions.toString()} unit="" />
        )}
      </div>
      <p className="hx-play-advice">
        {r.kind === "sea"
          ? "觀察底座起伏，讓球保持在安全圓內。"
          : r.kind === "maze" && !next
            ? "跟著薄荷色光圈走。轉彎前先反向滑動，球才會減速。"
            : "進圈後輕輕反向煞車。停穩 " + hold + " 秒就過關。"}
      </p>
    </div>
  );
}

function Score({ r, b, notice }: { r: PlayResult; b: Bench; notice: (s: string) => void }) {
  const [making, wait] = useState(false);
  const download = async () => {
    wait(true);
    try {
      const url = URL.createObjectURL(await scoreCard(r));
      const a = document.createElement("a");
      a.href = url;
      a.download = "HEXAMOTION-" + r.key + "-" + r.score + ".png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 6000);
    } catch {
      notice("成績卡未能建立，請再試一次。");
    } finally {
      wait(false);
    }
  };
  const link = async () => {
    const url = new URL(location.href);
    url.hash = "";
    url.search = "";
    if (locale !== "en") url.searchParams.set("lang", locale);
    const panel = MAZES.some((m) => m.id === r.key) ? "maze" : "challenge";
    url.searchParams.set("panel", panel);
    url.searchParams.set(panel, r.key);
    try {
      await navigator.clipboard.writeText(url.href);
      notice("挑戰連結已複製，可以傳給朋友！");
    } catch {
      notice(url.href);
    }
  };
  return (
    <div className="hx-run-score" data-won={r.success}>
      <div className="hx-prize">
        {r.success ? <Trophy size={40} /> : <Flag size={34} />}
        <div>
          <small>{r.medal}</small>
          <strong>{r.success ? r.score + " " + "分" : r.reason}</strong>
        </div>
        <span>{r.elapsed.toFixed(2)} s</span>
      </div>
      <div className="hx-game-facts">
        <SignalTag label="碰撞" value={r.collisions.toString()} unit="" />
        <SignalTag label="均方根誤差" value={(r.rms * 1000).toFixed(1)} unit="mm" />
        {r.workJ != null && <SignalTag label="機械功" value={r.workJ.toFixed(2)} unit="J" />}
      </div>
      <div className="hx-reward">
        <button
          className="hx-key"
          aria-label="即時回看"
          disabled={b.sim.estop || b.sim.recent.length < 2}
          onClick={() => {
            if (b.sim.replay(true)) b.sim.speed = 0.5;
            b.refresh();
          }}
        >
          <History />
          <span>回看</span>
        </button>
        <button
          className="hx-key"
          disabled={making}
          aria-label="下載成績卡"
          onClick={() => void download()}
        >
          <Download />
          <span>成績卡</span>
        </button>
        <button className="hx-key" aria-label="複製挑戰連結" onClick={() => void link()}>
          <Share2 />
          <span>分享</span>
        </button>
      </div>
    </div>
  );
}

function HowTo({ maze }: { maze: boolean }) {
  return (
    <Flyout
      title="玩法與計分"
      className="hx-config"
      name="hx-fly"
      trigger={<Lightbulb size={18} />}
    >
      <p className="hx-instruction">
        <span>01</span>在台面上按住並滑動，滑得越遠，平台傾斜越大。也可以使用方向鍵或 WASD。
      </p>
      <p className="hx-instruction">
        <span>02</span>放開會讓台面回水平，球仍會往前滾。要減速，往反方向輕滑。
      </p>
      <p className="hx-instruction">
        <span>03</span>
        {maze
          ? "照順序通過亮起的光圈，在終點停穩 0.6 秒。超過標準時間和碰撞都會扣分。"
          : "精準停球需保持 0.8 秒，節能控制需保持 1.2 秒。海浪生存依距離中心的誤差計分，節能控制則依六腿的機械功計分。"}
      </p>
      <p className="console-note">
        開始後會重設目前的實驗條件，並以原速計分。個人最佳紀錄保存在此裝置。
      </p>
    </Flyout>
  );
}
export function GameTray({ b, notice, panel, begin }: PlayProps) {
  const p = b.session,
    s = b.sim,
    maze = panel === "maze",
    r = p.run;
  const current = maze ? p.maze : p.challenge;
  const best = p.best[current.id];
  const select = (index: number) => {
    if (p.active || s.replaying) return;
    if (maze) p.mazeIndex = index;
    else p.challengeId = CHALLENGES[index].id;
    b.chooseCourse(maze ? p.maze.id : p.challenge.id);
    b.refresh();
    pulse();
  };
  const out = () => {
    s.endReplay();
    p.cancel();
    p.run = null;
    p.keys.clear();
    p.setJoystick(0, 0);
    if (s.maze || s.playTarget) {
      const stopped = s.estop;
      s.initialize();
      if (stopped) s.stop();
    }
    b.preset(maze ? "board" : "track");
    b.refresh();
  };
  const disabled = s.estop || s.replaying || b.filmActive || b.toggles.exploded;
  const label = r?.result
    ? "再挑戰一次"
    : p.active
      ? "重新開始"
      : maze
        ? "開始關卡並放球"
        : "開始挑戰並放球";
  return (
    <div className="hx-tray-body hx-game" data-state={r?.phase ?? "select"}>
      <PlateLabel
        lead={r?.result ? "RESULT" : maze ? "MAZE" : "CHALLENGE"}
        text={current.name}
        extra={<HowTo maze={maze} />}
      />
      {!r ? (
        <>
          <div className="hx-levels" data-courses={maze}>
            {(maze ? MAZES : CHALLENGES).map((c, i) => (
              <button
                key={c.id}
                data-course={c.id}
                disabled={disabled}
                aria-label={c.name}
                aria-pressed={current.id === c.id}
                onClick={() => select(i)}
              >
                {maze ? (
                  <img
                    alt=""
                    src={import.meta.env.BASE_URL + "stage/courses/" + c.id + ".webp"}
                    width={96}
                    height={96}
                    draggable={false}
                  />
                ) : (
                  <GoalArt id={c.id} />
                )}
                <span>{maze ? "0" + (i + 1) : ["置中", "定點", "海浪", "節能"][i]}</span>
                {p.best[c.id] && <Medal size={14} />}
              </button>
            ))}
          </div>
          <div className="hx-briefing">
            <p>{current.description}</p>
            <div className="hx-game-facts">
              <SignalTag label="限時" value={current.limit.toString()} unit="s" />
              <SignalTag label="標準時間" value={current.par.toString()} unit="s" />
              <SignalTag label="個人最佳" value={best ? best.score.toString() : "—"} unit="" />
            </div>
          </div>
        </>
      ) : r.result ? (
        <Score b={b} r={r.result} notice={notice} />
      ) : (
        <Progress b={b} />
      )}
      <div className="hx-run-actions">
        {r && (
          <button className="hx-key" onClick={out} aria-label="返回選關" title="返回選關">
            <ArrowLeft />
            <span>選關</span>
          </button>
        )}
        <button className="hx-primary" data-launch="play" disabled={disabled} onClick={begin}>
          {r ? <RotateCcw /> : <Play fill="currentColor" />}
          {label}
        </button>
      </div>
      <div className="hx-data">
        {r ? (
          <MeasureBall b={b} game={!r.result} />
        ) : (
          <div className="hx-rule-card">
            <div>
              <ArrowRight />
              <b>滑動台面</b>
              <span>傾斜平台，讓球加速</span>
            </div>
            <div>
              <ArrowLeft />
              <b>反向輕推</b>
              <span>進彎前提早減速</span>
            </div>
            <div>
              <Award />
              <b>保持穩定</b>
              <span>
                {current.id === "sea"
                  ? "留在安全圓內"
                  : maze
                    ? "在終點停穩 0.6 秒"
                    : current.id === "energy"
                      ? "在目標停穩 1.2 秒"
                      : "在目標停穩 0.8 秒"}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
