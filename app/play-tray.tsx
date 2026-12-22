import { useId, type CSSProperties } from "react";
import {
  ArrowDownToLine,
  ChevronRight,
  Circle,
  Check,
  Crosshair,
  Focus,
  Hand,
  Plus,
  Route,
  Settings2,
  Shuffle,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { distanceLabel, targetDistance } from "../lib/ball-reference";
import { MAZE_BOUNDARY, type Maze, type Wall } from "../lib/mazes";
import { Vector3 } from "three";
import { quaternion } from "../lib/kinematics";
import {
  formation,
  grams,
  isSphere,
  properties,
  spheres,
  specimens,
  type SphereKind,
} from "../lib/test-bodies";
import { presetPath, type Point2 } from "../lib/drawn-path";
import { pulse } from "../lib/render-profile";
import { numberAt } from "../lib/signals";
import { Flyout } from "./console-elements";
import { Scrub, SignalTag, type Bench } from "./bench";
import { swatch, type Hands, type PlayProps } from "./play-hands";

type TrayProps = PlayProps & { hands: Hands };
const pos = (p: Point2) => [p.x * 1000, -p.y * 1000].join(",");
const poly = (ps: Point2[], close = false) =>
  ps.map(pos).join(" ") + (close && ps[0] ? " " + pos(ps[0]) : "");
const color = (k: string) =>
  "#" + (isSphere(k) ? specimens[k].ink : 0xffb879).toString(16).padStart(6, "0");

function CourseMap({
  maze: m,
  stage = 0,
  offsets = [],
}: {
  maze: Maze;
  stage?: number;
  offsets?: number[];
}) {
  const walls = (rects: Wall[], kind: string, fill: string) =>
    rects.map((a, i) => (
      <rect
        key={kind + i}
        data-part={kind}
        x={(a.x - a.w / 2 + (kind === "gate" ? (offsets[i] ?? 0) : 0)) * 1000}
        y={-(a.y + a.d / 2) * 1000}
        width={a.w * 1000}
        height={a.d * 1000}
        rx={kind === "pit" ? 6 : 2}
        fill={fill}
        stroke="none"
      />
    ));
  return (
    <>
      {walls(m.holes, "pit", "#7e3942")}
      {m.holes.map((h, i) => (
        <path
          key={i}
          transform={"translate(" + pos(h) + ")"}
          d="M-14-14l28 28m0-28l-28 28"
          stroke="#ffc2a9"
          strokeWidth={5}
        />
      ))}
      {walls(MAZE_BOUNDARY, "rim", "#717479")}
      {walls(m.walls, "wall", "#cdd0d6")}
      {walls(m.gates ?? [], "gate", "#ff9d63")}
      {[...m.checkpoints, m.goal].map(
        (p, i) =>
          i !== stage && (
            <g key={i} transform={"translate(" + pos(p) + ")"}>
              {i === m.checkpoints.length ? (
                <path d="M-7 16v-32l23 8-23 8" stroke="#f9c477" strokeWidth={5} />
              ) : i < stage ? (
                <path stroke="#70dcc5" strokeWidth={6} d="M-11 0l8 9 15-19" />
              ) : (
                <circle r={10} strokeWidth={5} stroke="#909398" />
              )}
            </g>
          ),
      )}
    </>
  );
}

export function OrbitMap({ b, route = false }: { b: Bench; route?: boolean }) {
  const uid = useId(),
    s = b.sim,
    f = b.viewFrame;
  const q = quaternion(f.pose).invert(),
    origin = new Vector3().fromArray(f.pose);
  const r = (f.geometry.topRadius + 0.043) * 1000;
  const maze = f.maze,
    view = maze ? 213 : r + 30;
  const aim = f.gameTarget ?? f.ballAim;
  const active = f.ballState;
  const circle = f.ballAim?.kind === "circle" ? f.ballAim.radius : f.circle?.radius;
  const road =
    f.ballAim?.kind === "path"
      ? f.ballAim.points
      : (f.path?.points ?? (!f.playback && route ? s.drawnPath.points : undefined));
  const outline = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI * (2 * i + 1)) / 6;
    return r * Math.cos(a) + "," + r * Math.sin(a);
  }).join(" ");
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i * Math.PI) / 30,
      dist = r + 9;
    return (
      "M" +
      Math.sin(a) * dist +
      " " +
      Math.cos(a) * dist +
      "l" +
      Math.sin(a) * (i % 5 ? 6 : 15) +
      " " +
      Math.cos(a) * (i % 5 ? 6 : 15)
    );
  }).join("");
  const edge = maze ? 192 : r * 0.866;
  const mode = maze?.id ?? f.ballAim?.kind ?? (road ? "path" : circle ? "circle" : "free");
  return (
    <svg
      className="hx-map"
      aria-label="球體俯視軌跡"
      role="img"
      data-track={mode}
      viewBox={[-view, -view, 2 * view, 2 * view].join(" ")}
      fill="none"
      stroke="#44474b"
      strokeWidth="2"
    >
      <defs>
        <radialGradient id={uid + "bed"}>
          <stop stopColor="#2b2d32" />
          <stop offset="1" stopColor="#111316" />
        </radialGradient>
        <clipPath id={uid}>
          {maze ? <rect x={-205} y={-205} width={410} height={410} /> : <circle r={r + 11} />}
        </clipPath>
      </defs>
      {maze ? (
        <rect x={-190} y={-190} width={380} height={380} fill={"url(#" + uid + "bed)"} />
      ) : (
        <>
          <polygon
            points={outline}
            stroke="#7d8085"
            strokeWidth={4}
            strokeLinejoin="round"
            fill={"url(#" + uid + "bed)"}
          />
          <path d={ticks} strokeWidth={4} stroke="#6e7176" />
          <circle r={edge - 19} stroke="#43464a" strokeWidth={3} />
          <circle r={edge * 0.65} strokeDasharray="10 8" />
          <circle r={edge * 0.32} strokeDasharray="6 8" />
          <path d={"M-11 " + (-r + 32) + "l11-17 11 17z"} stroke="none" fill="#e0e3e7" />
        </>
      )}
      <path
        d={"M-" + edge + " 0h" + edge * 2 + " M0 -" + edge + "v" + edge * 2}
        stroke="#46494e"
        strokeWidth={3}
      />
      {!maze && <path d="M-17 0h34 M0 -17v34" stroke="#adb0b6" strokeWidth="4" />}
      <g clipPath={"url(#" + uid + ")"}>
        {maze && <CourseMap maze={maze} stage={f.checkpoint} offsets={f.gateOffsets} />}
        {circle && (
          <circle r={circle * 1000} strokeDasharray="12 5" stroke="#cca7ff" strokeWidth="5" />
        )}
        {road && (
          <polyline
            data-part="route"
            points={poly(
              road.filter((_, i) => i % 4 === 0),
              true,
            )}
            stroke="#c4a1ff"
            strokeWidth="6"
          />
        )}
        {f.gameTarget?.safeRadius && (
          <circle
            data-part="safe"
            r={f.gameTarget.safeRadius * 1000}
            fill="#54e6c8"
            fillOpacity=".08"
            stroke="#6de7bd"
            strokeDasharray="12 5"
            strokeWidth={5}
          />
        )}
        {aim && (
          <g
            transform={"translate(" + pos(aim) + ")"}
            stroke={f.gameTarget ? "#60f5d1" : "#ffc49d"}
            strokeWidth="5"
            data-part="target"
          >
            <circle
              r={f.gameTarget ? f.gameTarget.radius * 1000 : 15}
              fill={f.gameTarget ? "#60f5d1" : "#ffc49d"}
              fillOpacity=".22"
            />
            <path d="M-38 0h14 m48 0h14 M0 -38v14 m0 48v14" />
          </g>
        )}
        {f.objects.map((o) => {
          if (!isSphere(o.type)) return null;
          const track = f.tracks.get(o.id),
            p = new Vector3().copy(o.position).sub(origin).applyQuaternion(q);
          if (p.z < -0.04) return null;
          const trail = track
            ? Array.from({ length: Math.ceil(track.length / 2) }, (_, i) => {
                const { deckX, deckY } = track.at(i * 2);
                return { x: deckX, y: deckY };
              })
            : [];
          const paint = color(o.type);
          return (
            <g key={o.id} stroke={paint}>
              {trail.length > 1 && (
                <polyline
                  points={poly([...trail, p])}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity=".72"
                />
              )}
              <g transform={"translate(" + pos(p) + ")"}>
                <circle r={19} strokeWidth="3" fill={paint} fillOpacity=".85" />
                <circle cx={-5} cy={-6} r={6} fill="#fff" stroke="none" opacity=".85" />
                {active?.targetId === o.id && (
                  <path d="M-32 0a32 32 0 0 1 32-32M32 0a32 32 0 0 1-32 32" strokeWidth={5} />
                )}
              </g>
            </g>
          );
        })}
        {active?.targetId === null && !active.lost && (
          <path
            transform={"translate(" + pos(active) + ")"}
            d="M-16 0h32 M0 -16v32"
            stroke="#fff"
            strokeWidth="6"
          />
        )}
      </g>
    </svg>
  );
}
export function BallPick({ b }: { b: Bench }) {
  const s = b.sim;
  if (s.replaying) {
    const { ballState: ball, objects } = b.viewFrame;
    if (!ball) return null;
    const kind = objects.find((o) => o.id === ball.targetId)?.type;
    return (
      <p className="console-note">
        {"追蹤對象"}　
        <b>
          {ball.targetId === null
            ? "球群中心"
            : isSphere(kind)
              ? specimens[kind].name + " #" + ball.targetId
              : "—"}
        </b>
      </p>
    );
  }
  const apply = (mode: typeof s.ballControlMode, id: number | null = null) => {
    s.ballControlMode = mode;
    s.focusBallId = id;
    s.measure();
    pulse();
    b.refresh();
  };
  const locked = s.replaying || b.session.active;
  return (
    <>
      <div className="console-caption">追蹤對象</div>
      <div className="sensor-switch">
        <button
          disabled={locked}
          aria-pressed={s.ballControlMode === "latest"}
          onClick={() => apply("latest")}
        >
          最新一顆
        </button>
        <button
          disabled={locked || (s.ballMotion !== "center" && s.auto)}
          aria-pressed={s.ballControlMode === "group"}
          onClick={() => apply("group")}
        >
          球群中心
        </button>
      </div>
      {s.auto && s.ballMotion !== "center" && (
        <p className="console-note">路線循跡一次追蹤一顆球。</p>
      )}
      {!!s.trackedBalls.length && (
        <div className="hx-select-ball">
          {s.trackedBalls.map((d) => {
            const k = s.objects.find((o) => o.id === d.id)?.type;
            if (!isSphere(k)) return null;
            return (
              <button
                key={d.id}
                disabled={locked || d.lost}
                aria-pressed={s.ballControlMode === "selected" && s.focusBallId === d.id}
                onClick={() => apply("selected", d.id)}
                data-ball-id={d.id}
              >
                <img src={swatch(k)} alt="" />
                <span>
                  {specimens[k].name} #{d.id}
                </span>
                <small>{d.lost ? "已離開" : Math.round(d.speed * 1000) + " mm/s"}</small>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function BallStatus({ b }: { b: Bench }) {
  const s = b.sim,
    ball = b.viewFrame.ballState;
  const moving = ball && (ball.vx ?? 0) * (ball.ax ?? 0) + (ball.vy ?? 0) * (ball.ay ?? 0) < -0.001;
  const goal = s.activeTask === "path" ? s.pathTarget : s.circleTarget;
  const note = s.replaying
    ? "回放中"
    : !ball
      ? "等待投球"
      : ball.lost
        ? "球離開平台了"
        : !ball.contact
          ? "未接觸台面"
          : s.auto && s.ballMotion !== "center" && goal.phase === "capture"
            ? "正在接入路線"
            : moving
              ? "球正在減速"
              : s.auto && s.ballMotion === "path"
                ? "循跡中"
                : s.activeTask === "circle"
                  ? "圓周追蹤中"
                  : s.auto
                    ? "自動置中"
                    : ball.speed < 0.003
                      ? "停穩"
                      : "自由滾動";
  return (
    <div className="hx-state">
      <i />
      {note}
    </div>
  );
}
export function MeasureBall({
  b,
  route = false,
  game = false,
}: {
  b: Bench;
  route?: boolean;
  game?: boolean;
}) {
  const f = b.viewFrame,
    ball = f.ballState,
    aim = f.gameTarget ?? f.ballAim;
  const speed = f.ballAim?.speed;
  const tracking = !!f.path || f.ballAim?.kind === "path" || (!f.playback && route);
  const delta = ball && aim && !ball.lost ? { x: aim.x - ball.x, y: aim.y - ball.y } : null;
  const distance = ball && !ball.lost ? targetDistance(ball, aim) : undefined;
  const closing =
    delta && distance && ball?.vx !== undefined && ball.vy !== undefined
      ? (delta.x * ball.vx + delta.y * ball.vy) / distance
      : distance === 0
        ? 0
        : undefined;
  const signed = (n?: number) =>
    n === undefined ? "—" : (n >= 0.0005 ? "+" : "") + Math.round(n * 1000);
  return (
    <div className="hx-read-ball" data-live={!!ball}>
      <OrbitMap b={b} route={route} />
      <div>
        <BallStatus b={b} />
        {game && f.gameTarget ? (
          <div
            className="hx-offset"
            title="ΔX、ΔY 是目標座標減去球心座標。接近速度為正表示正在靠近目標。"
          >
            <SignalTag label="ΔX" value={signed(delta?.x)} unit="mm" />
            <SignalTag label="ΔY" value={signed(delta?.y)} unit="mm" />
            <SignalTag label="接近速度" value={signed(closing)} unit="mm/s" />
          </div>
        ) : (
          <>
            <SignalTag
              label="球速"
              value={ball ? Math.round(ball.speed * 1000).toString() : "—"}
              unit="mm/s"
            />
            <SignalTag
              label={distanceLabel(f)}
              value={distance === undefined ? "—" : (distance * 1000).toFixed(1)}
              unit="mm"
            />
            <SignalTag
              label={tracking ? "目標速度" : "球自轉"}
              value={
                tracking
                  ? speed === undefined
                    ? "—"
                    : Math.round(speed * 1000).toString()
                  : ball
                    ? ball.spin.toFixed(1)
                    : "—"
              }
              unit={tracking ? "mm/s" : "rad/s"}
            />
          </>
        )}
      </div>
    </div>
  );
}

export function TelemetryMenu({ b }: { b: Bench }) {
  const ball = b.viewFrame.ballState;
  return (
    <Flyout
      title="球體追蹤"
      name="hx-fly hx-tracking"
      className="hx-metrics"
      trigger={
        <>
          <Focus size={17} />
          <span>{ball ? Math.round(ball.speed * 1000) : "—"} mm/s</span>
        </>
      }
    >
      <MeasureBall b={b} route={b.session.mode === "path"} />
      <BallPick b={b} />
    </Flyout>
  );
}

export function PlateLabel({
  lead,
  text,
  extra,
}: {
  lead: string;
  text: string;
  extra?: React.ReactNode;
}) {
  return (
    <div className="hx-plate-label">
      <span>
        <small>{lead}</small>
        <strong>{text}</strong>
      </span>
      {extra}
    </div>
  );
}
function MotionTuning({
  b,
  height,
  setHeight,
}: {
  b: Bench;
  height: number;
  setHeight: (n: number) => void;
}) {
  const s = b.sim;
  return (
    <Flyout
      title="投放與繞圈設定"
      name="hx-fly hx-orbit"
      className="hx-config"
      disabled={s.estop || s.replaying || b.filmActive || b.toggles.exploded}
      trigger={<SlidersHorizontal size={17} />}
    >
      {(close) => (
        <>
          <Scrub
            label="投放高度"
            unit="mm"
            min={40}
            max={550}
            step={5}
            value={height * 1000}
            reset={120}
            onChange={(n) => setHeight(n / 1000)}
          />
          <button
            className="hx-fly-link"
            onClick={() => {
              b.configureThrow();
              close();
            }}
          >
            <Settings2 />
            進階投球設定
            <ChevronRight />
          </button>
          <div className="console-caption">圓周運動</div>
          <Scrub
            label="圓周半徑"
            value={s.circleRadius * 1000}
            min={20}
            max={Math.floor(Math.min(0.18, s.geometry.topRadius * 0.866 - 0.045) * 1000)}
            step={5}
            unit="mm"
            onChange={(v) => {
              s.configureCircle({ radius: v / 1000 });
              b.refresh();
            }}
          />
          <Scrub
            label="圓周速度"
            value={s.circleSpeed * 1000}
            min={10}
            max={180}
            step={5}
            unit="mm/s"
            onChange={(v) => {
              s.configureCircle({ speed: v / 1000 });
              b.refresh();
            }}
          />
          <div
            className="hx-orbit-values"
            data-limited={s.circleEffectiveSpeed < s.circleSpeed}
            role="status"
          >
            <span>
              {s.circleEffectiveSpeed < s.circleSpeed ? "小半徑已限速" : "採用速度"}
              <b>
                {numberAt(s.circleEffectiveSpeed * 1000, 1)}
                <small> mm/s</small>
              </b>
            </span>
            <span>
              每圈時間
              <b>
                {numberAt((2 * Math.PI * s.circleRadius) / s.circleEffectiveSpeed, 2)}
                <small> s</small>
              </b>
            </span>
          </div>
          <div className="sensor-switch" aria-label="圓周方向">
            {([1, -1] as const).map((d) => (
              <button
                key={d}
                aria-pressed={s.circleDirection === d}
                onClick={() => {
                  s.configureCircle({ direction: d });
                  b.refresh();
                }}
              >
                {d > 0 ? "逆時針" : "順時針"}
              </button>
            ))}
          </div>
        </>
      )}
    </Flyout>
  );
}

const chip = (k: SphereKind) =>
  ({ "--chip": color(k), "--swatch": "url(" + swatch(k) + ")" }) as CSSProperties;
export function MaterialTray({ b, hands, sphere, pick, height, setHeight, notice }: TrayProps) {
  const s = b.sim,
    Spec = specimens[sphere],
    physical = properties(sphere, s.ballMass, s.friction, s.restitution, s.rollingDamping);
  const disabled = s.estop || s.replaying || b.filmActive || b.toggles.exploded;
  const multi = () => {
    if (s.objects.length > 7) {
      notice("需要五個空位，請先清空物體");
      return;
    }
    if (s.ballMotion === "center") s.ballControlMode = "group";
    s.paused = false;
    formation(5, s.time * 0.53).forEach((pt, i) =>
      s.launch(
        {
          ...pt,
          azimuth: (Math.atan2(pt.vy, pt.vx) * 180) / Math.PI,
          elevation: 0,
          speed: Math.hypot(pt.vx, pt.vy),
        },
        spheres[i],
      ),
    );
    pulse(12);
    b.refresh();
    notice("五種球體已投放");
  };
  function drop() {
    const a = s.objects.length * 2.39996 + 0.68;
    hands.send(
      {
        x: Math.cos(a) * 0.112,
        y: Math.sin(a) * 0.112,
        height,
        azimuth: 0,
        elevation: 0,
        speed: 0,
      },
      sphere,
    );
  }
  const auto = (kind: "center" | "circle") => {
    if (hands.tool === "tilt") hands.change("cast");
    if (kind === "center") s.setAuto(s.activeTask !== kind);
    else s.setCircle(s.activeTask !== kind);
    pulse();
    b.refresh();
    if (s.auto && !s.objects.length) notice("任務已開啟，投球後開始追蹤");
  };
  return (
    <div className="hx-tray-body hx-free">
      <PlateLabel
        lead="BALL LAB"
        text="選一顆球"
        extra={<span className="hx-capacity">{s.objects.length} / 12</span>}
      />
      <div className="hx-mat">
        <div className="hx-mat-title">
          <span>
            <strong>{Spec.name}</strong>
            <b>{grams(physical.mass)} g</b>
          </span>
          <span>Ø 40 mm</span>
          <MotionTuning b={b} height={height} setHeight={setHeight} />
        </div>
        <div className="hx-materials">
          {spheres.map((k) => (
            <button
              key={k}
              style={chip(k)}
              data-piece={k}
              disabled={disabled}
              aria-pressed={k === sphere}
              title={specimens[k].name}
              aria-label={specimens[k].name}
              {...hands.handleItem(k)}
              onKeyDown={(e) => {
                const delta = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
                if (delta) {
                  e.preventDefault();
                  const pos = (spheres.indexOf(k) + delta + spheres.length) % spheres.length;
                  pick(spheres[pos]);
                  (e.currentTarget.parentNode?.children[pos] as HTMLElement | undefined)?.focus();
                }
              }}
            >
              <span />
              <i>{k === sphere && <Check size={10} strokeWidth={3} />}</i>
            </button>
          ))}
        </div>
        <p className="hx-grab-note">
          <Hand size={15} />
          把球拖到台面，或點選後投放。
        </p>
        <div className="hx-specimen-data">
          <SignalTag label="碰撞回彈係數" value={physical.restitution.toFixed(2)} unit="" />
          <SignalTag label="摩擦係數" value={physical.friction.toFixed(2)} unit="" />
          <SignalTag label="投放高度" value={(height * 1000).toFixed(0)} unit="mm" />
        </div>
      </div>
      <div className="hx-launch-row">
        <button
          className="hx-primary"
          disabled={disabled || s.objects.length >= 12}
          data-launch="drop"
          aria-label={"投放" + " " + Spec.name}
          onClick={drop}
        >
          <ArrowDownToLine />
          <span>
            投放<em>{Spec.name}</em>
          </span>
        </button>
        <button
          className="hx-key hx-batch"
          disabled={disabled || s.objects.length > 7}
          aria-label="一次投放五種球"
          title="一次投放五種球"
          onClick={multi}
        >
          <Shuffle />
          <b>×5</b>
        </button>
        <Clear b={b} />
      </div>
      <div className="hx-automate">
        <div className="hx-little-title">
          <span>平台任務</span>
          <span>{s.auto ? "自動" : "手動"}</span>
        </div>
        <div className="play-task-pair">
          <button
            className="hx-key"
            data-motion="center"
            aria-pressed={s.activeTask === "center"}
            disabled={disabled}
            onClick={() => auto("center")}
          >
            <Crosshair />
            自動置中
          </button>
          <button
            className="hx-key"
            data-motion="circle"
            aria-pressed={s.activeTask === "circle"}
            disabled={disabled}
            onClick={() => auto("circle")}
          >
            <Circle />
            圓周運動
          </button>
          <Flyout
            title="選擇追蹤目標"
            name="hx-fly"
            className="hx-key hx-focus"
            trigger={<Focus size={17} />}
          >
            <BallPick b={b} />
          </Flyout>
        </div>
      </div>
      <div className="hx-data">
        <MeasureBall b={b} />
      </div>
    </div>
  );
}
function Clear({ b }: { b: Bench }) {
  const s = b.sim;
  return (
    <button
      title="清空物體"
      className="hx-key clear-balls"
      disabled={!s.objects.length || s.replaying || b.session.active}
      aria-label="清空物體"
      onClick={() => {
        s.clearObjects();
        b.refresh();
      }}
    >
      <Trash2 size={16} />
    </button>
  );
}
const choices = [
  ["eight", "8 字"],
  ["heart", "愛心"],
  ["flower", "花瓣"],
  ["circle", "圓形"],
].map(([id, text]) => ({ id, text, line: presetPath(id) }));
export function RouteTray({ b, hands, notice }: TrayProps) {
  const s = b.sim;
  const on = s.activeTask === "path",
    locked = s.estop || s.replaying || b.toggles.exploded;
  const changeSpeed = (n: number) => {
    s.configurePath(s.pathPoints, n / 1000);
    b.refresh();
  };
  const preset = choices.find(
    (c) =>
      c.line.length === s.pathPoints.length &&
      c.line.every(
        (p, i) => Math.abs(s.pathPoints[i].x - p.x) + Math.abs(s.pathPoints[i].y - p.y) < 0.00001,
      ),
  );
  const add = () =>
    hands.send({ x: 0.064, y: 0.045, height: 0.1, speed: 0, elevation: 0, azimuth: 0 }, "ball");
  const go = () => {
    if (!on && (!s.ball || s.ball.lost) && s.objects.length < 12) add();
    if (!s.setPath(!on)) notice(s.message);
    else if (!on) {
      s.paused = false;
      notice("循跡已啟動，急彎時自動減速");
    }
    pulse();
    b.refresh();
  };
  const rate = (
    <Scrub
      label="循跡速度"
      min={20}
      max={160}
      step={10}
      value={s.pathSpeed * 1000}
      onChange={changeSpeed}
      unit="mm/s"
      disabled={locked}
    />
  );
  return (
    <div className="hx-tray-body hx-path">
      <PlateLabel
        lead="TRACE"
        text={preset?.text ?? "手繪路線"}
        extra={<span className="hx-capacity">{s.drawnPath.period.toFixed(1)} s</span>}
      />
      <p className="hx-route-note">直接在台面上畫一筆。放開時，平台會將首尾接成平滑曲線。</p>
      <div className="hx-presets">
        {choices.map(({ id, text, line }) => (
          <button
            key={id}
            disabled={locked}
            title={text}
            aria-label={text}
            aria-pressed={preset?.id === id}
            onClick={() => {
              hands.setLine(line);
              hands.change("draw");
            }}
          >
            <svg viewBox="-156 -145 312 290">
              <polyline
                points={poly(line, true)}
                fill="none"
                stroke="currentColor"
                strokeWidth="15"
                strokeLinejoin="round"
              />
            </svg>
            <span>{text}</span>
          </button>
        ))}
      </div>
      <div className="hx-chart-stats">
        <SignalTag
          label="路徑長度"
          value={Math.round(s.drawnPath.length * 1000).toString()}
          unit="mm"
        />
        <SignalTag label="一圈約" value={s.drawnPath.period.toFixed(1)} unit="s" />
        <Flyout
          className="hx-config"
          name="hx-fly"
          title="循跡控制"
          trigger={<Settings2 size={17} />}
        >
          {rate}
          <button
            className="hx-fly-link"
            onClick={() => {
              s.setPath(!on);
              b.refresh();
            }}
            disabled={locked}
          >
            <Route />
            {on ? "停止循跡" : "只啟用路線，不加球"}
          </button>
          <p className="console-note">
            沿線追蹤一顆球。交叉點會依序通過，入彎前會自動降低目標速度。
          </p>
          <BallPick b={b} />
        </Flyout>
      </div>
      <div className="hx-path-speed">{rate}</div>
      <div className="hx-launch-row">
        <button
          className="hx-primary"
          disabled={locked}
          data-launch="follow"
          aria-pressed={on}
          onClick={go}
        >
          <Route />
          {on
            ? "停止循跡"
            : (!s.ball || s.ball.lost) && s.objects.length < 12
              ? "投球並循跡"
              : "開始循跡"}
        </button>
        <button
          className="hx-key"
          aria-label="投放乒乓球"
          title="投放乒乓球"
          disabled={locked || s.objects.length >= 12}
          onClick={add}
        >
          <Plus />
        </button>
        <Clear b={b} />
      </div>
      <div className="hx-data">
        <MeasureBall b={b} route />
      </div>
    </div>
  );
}
