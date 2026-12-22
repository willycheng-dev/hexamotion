import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as HandEvent,
  type CSSProperties,
} from "react";
import { Glide } from "./v9/glide";
import { createPortal } from "react-dom";
import { ArrowUpRight, Hand, Move3D, Orbit, PenLine, Undo2 } from "lucide-react";
import { Vector3 } from "three";
import { clamp, DEG, quaternion } from "../lib/kinematics";
import { pulse } from "../lib/render-profile";
import { type SphereKind, specimens } from "../lib/test-bodies";
import type { PlayMode } from "../lib/play-session";
import type { Point2 } from "../lib/drawn-path";
import type { LaunchSettings } from "../lib/launch";
import type { Bench } from "./bench";

export type Activity = PlayMode | "film";
export type Action = "orbit" | "cast" | "draw" | "tilt";
type P = { clientX: number; clientY: number };
const point = (e: P) => ({ x: e.clientX, y: e.clientY });
const origin = (mode: Activity): Action =>
  mode === "free" ? "cast" : mode === "path" ? "draw" : mode === "film" ? "orbit" : "tilt";
export const swatch = (k: SphereKind) =>
  import.meta.env.BASE_URL + "stage/specimens/" + k + ".webp";

export interface PlayProps {
  b: Bench;
  panel: Activity;
  notice: (s: string, ms?: number) => void;
  sphere: SphereKind;
  pick: (k: SphereKind) => void;
  height: number;
  setHeight: (h: number) => void;
  begin: () => void;
}
type Gesture = {
  id: number;
  start: Point2;
  layer: Exclude<Action, "orbit">;
  origin: Point2;
  line: Point2[];
  launch?: LaunchSettings;
};
const depth = (b: Bench) => Math.min(0.2, b.sim.geometry.topRadius * 0.866 - 0.045);
function limit(p: Point2, r: number) {
  const k = Math.min(1, r / Math.max(1e-8, Math.hypot(p.x, p.y)));
  return { x: p.x * k, y: p.y * k };
}
type Feedback = { layer: Action; anchor: Point2; at: Point2; speed: number };
export function usePlayHands({ b, panel, sphere, height, pick, begin, notice }: PlayProps) {
  const { sim: s, rig, session: p } = b;
  const [mode, select] = useState<Action>(origin(panel));
  const [feedback, show] = useState<Feedback | null>(null);
  const [ghost, float] = useState<{ kind: SphereKind; x: number; y: number; ok: boolean } | null>(
    null,
  );
  const drag = useRef<{
    id: number;
    kind: SphereKind;
    start: Point2;
    moving: boolean;
    launch?: LaunchSettings;
  } | null>(null);
  const pointer = useRef<Gesture | null>(null);
  const undo = useRef<Point2[] | null>(null);
  const drawing = panel === "path",
    game = panel === "maze" || panel === "challenge";
  const locked = s.estop || s.replaying || b.toggles.exploded || !b.active;
  const tool = locked || b.manipulator !== "off" || (p.run?.result && game) ? "orbit" : mode;
  function finish() {
    const g = pointer.current;
    if (g?.layer === "tilt") {
      p.setJoystick(0, 0);
      if (!game && !s.estop && !s.auto && !s.replaying) s.home();
    }
    if (g?.layer === "cast" || drag.current) rig.setLaunchPreview(null);
    if (g?.layer === "draw") rig.draftPath = null;
    pointer.current = null;
    drag.current = null;
    float(null);
    show(null);
  }
  const finalize = useRef(finish);
  finalize.current = finish;
  useEffect(() => {
    const reset = () => finalize.current();
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("blur", reset);
      reset();
      rig.previewPath = null;
      rig.draftPath = null;
    };
  }, [rig]);
  useEffect(() => {
    finalize.current();
    select(origin(panel));
  }, [panel]);
  useEffect(() => {
    if (locked || tool === "orbit") finalize.current();
  }, [locked, tool]);
  useEffect(() => {
    rig.previewPath = drawing && !s.replaying ? s.drawnPath.points : null;
  }, [rig, drawing, s.replaying, s.drawnPath.points]);
  const change = (v: Action) => {
    finish();
    select(v);
    pulse(6);
    if (b.manipulator !== "off") b.setManip("off");
    if (v !== "orbit" && rig.inspectingMount)
      b.preset(game ? "board" : drawing ? "track" : "orbit");
    if (v === "tilt" && !game && s.auto) {
      s.setAuto(false);
      b.refresh();
    }
    if (v === "draw" && b.view !== "track") b.preset("track");
  };
  function undoLine() {
    if (!undo.current) return;
    const prior = s.pathPoints;
    s.configurePath(undo.current);
    undo.current = prior;
    b.refresh();
  }
  function setLine(next: Point2[]) {
    const prior = s.pathPoints;
    if (s.configurePath(next)) {
      undo.current = prior;
      notice("路線已平滑，首尾已接合");
      pulse(9);
    } else notice(s.message);
    b.refresh();
  }
  function guard() {
    if (locked || s.estop || s.replaying || b.filmActive) return false;
    if (s.objects.length >= 12) {
      notice("已放置 12 個物體，請先清空");
      return false;
    }
    return true;
  }
  function send(config: LaunchSettings, k: SphereKind) {
    if (!guard()) return;
    if (s.launch(config, k) === undefined) notice(s.message);
    else {
      s.paused = false;
      pulse(10);
      notice(
        specimens[k].name +
          " · " +
          Math.round(config.height * 1000) +
          " mm · " +
          config.speed.toFixed(2) +
          " m/s",
        1250,
      );
    }
    b.refresh();
  }
  function trayMotion(e: HandEvent<HTMLButtonElement>, end = false) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id || locked) return;
    if (!d.moving && Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 5) return;
    d.moving = true;
    const r = rig.renderer.domElement.getBoundingClientRect();
    const q =
      e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
        ? rig.localPointer(e)
        : null;
    const ok = !!q && Math.hypot(q.x, q.y) < s.geometry.topRadius * 0.967;
    d.launch = ok ? { x: q!.x, y: q!.y, height, speed: 0, azimuth: 0, elevation: 0 } : undefined;
    rig.setLaunchPreview(d.launch ?? null);
    if (!end) float({ kind: d.kind, x: e.clientX, y: e.clientY, ok });
  }
  const handleItem = (k: SphereKind) => ({
    onPointerDown: (e: HandEvent<HTMLButtonElement>) => {
      if (drag.current || pointer.current || !e.isPrimary || e.button || locked) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pick(k);
      drag.current = { id: e.pointerId, kind: k, start: point(e), moving: false };
    },
    onPointerMove: (e: HandEvent<HTMLButtonElement>) => trayMotion(e),
    onPointerUp: (e: HandEvent<HTMLButtonElement>) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      trayMotion(e, true);
      if (d.moving && !locked) {
        if (d.launch) send(d.launch, d.kind);
        else notice("把球移到圓盤上方，看到落點再放開");
      }
      finish();
    },
    onPointerCancel: finish,
    onLostPointerCapture: () => {
      if (drag.current) finish();
    },
    onClick: () => pick(k),
  });
  function move(e: HandEvent<HTMLDivElement>) {
    const g = pointer.current;
    if (!g || e.pointerId !== g.id || locked || s.estop) return;
    const r = e.currentTarget.getBoundingClientRect();
    const at = { x: e.clientX - r.left, y: e.clientY - r.top };
    const anchor = { x: g.start.x - r.left, y: g.start.y - r.top };
    if (g.layer === "tilt") {
      // Map screen right into the deck, including arbitrary camera yaw.
      const basis = new Vector3(1, 0, 0)
        .applyQuaternion(rig.camera.quaternion)
        .applyQuaternion(quaternion(s.pose).invert());
      const phi = Math.atan2(basis.y, basis.x),
        a = Math.sin(phi),
        c = Math.cos(phi);
      const radius = clamp(Math.min(r.width, r.height) * 0.22, 45, 92);
      const v = limit({ x: (at.x - anchor.x) / radius, y: (anchor.y - at.y) / radius }, 1);
      const x = c * v.x - a * v.y,
        y = a * v.x + c * v.y;
      if (game) {
        if (!p.active || s.paused) return;
        p.setJoystick(x, y);
      } else if (!s.auto) s.setPose([0, 0, 0.48, -y * 4.5 * DEG, x * 4.5 * DEG, 0], true, 0.1);
      show({
        at: { x: anchor.x + v.x * radius, y: anchor.y - v.y * radius },
        anchor,
        layer: g.layer,
        speed: 4.5 * Math.hypot(v.x, v.y),
      });
      return;
    }
    if (g.layer === "draw") {
      const q = rig.localPointer(e);
      if (!q) return;
      const ps = g.line,
        last = ps.at(-1),
        pt = limit(q, depth(b));
      if ((!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.0024) && ps.length < 1600)
        ps.push(pt);
      rig.draftPath = ps;
      show({ anchor, at, layer: g.layer, speed: ps.length });
    } else {
      g.launch = rig.castAt(g.origin, g.start, e, rig.renderer.domElement, height);
      if (!g.launch) {
        rig.setLaunchPreview(null);
        return;
      }
      const speed = g.launch.speed;
      rig.setLaunchPreview(g.launch);
      show({ anchor, at, layer: g.layer, speed });
    }
  }
  const surface = {
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
    onPointerDown: (e: HandEvent<HTMLDivElement>) => {
      if (
        pointer.current ||
        drag.current ||
        e.button ||
        !e.isPrimary ||
        tool === "orbit" ||
        s.estop
      )
        return;
      if (tool === "cast" && !guard()) return;
      const q = rig.localPointer(e);
      if (tool !== "tilt" && (!q || Math.hypot(q.x, q.y) > s.geometry.topRadius * 1.055)) {
        notice(tool === "cast" ? "請從圓盤內開始拋球" : "從圓盤內起筆，畫一條曲線");
        return;
      }
      if (game && !p.active) begin();
      if (tool === "tilt" && s.paused) s.paused = false;
      if (tool === "tilt" && !game && s.auto) s.setAuto(false);
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const start = point(e);
      pointer.current = {
        id: e.pointerId,
        start,
        layer: tool,
        origin: q ? limit(q, depth(b) + 0.025) : { x: 0, y: 0 },
        line: [],
      };
      move(e);
    },
    onPointerMove: move,
    onPointerUp: (e: HandEvent<HTMLDivElement>) => {
      const g = pointer.current;
      if (!g || e.pointerId !== g.id) return;
      if (!locked && !s.estop) {
        move(e);
        if (g.layer === "cast" && g.launch) send(g.launch, sphere);
        if (g.layer === "draw") setLine(g.line);
      }
      finish();
    },
    onLostPointerCapture: (e: HandEvent<HTMLDivElement>) => {
      if (e.pointerId === pointer.current?.id) finish();
    },
    onPointerCancel: finish,
  };
  const act = tool === "orbit" ? mode : tool;
  const hint = feedback
    ? feedback.layer === "cast"
      ? feedback.speed.toFixed(2) + " m/s"
      : feedback.layer === "draw"
        ? feedback.speed + " pts"
        : feedback.speed.toFixed(1) + "°"
    : ghost
      ? ghost.ok
        ? "放開，投放到這裡"
        : "拖到台面內"
      : b.manipulator !== "off"
        ? "拖動彩色軸線調整姿態"
        : tool === "orbit"
          ? "拖曳環視，雙指或滾輪縮放"
          : tool === "draw"
            ? "在圓盤上畫線，放開接合首尾"
            : tool === "tilt"
              ? "滑動傾斜，反向減速，放開回水平"
              : "點台面落球，往拋出的方向滑動";
  const modes = (
    drawing
      ? [
          ["orbit", "環視", Orbit],
          ["draw", "畫路徑", PenLine],
        ]
      : game
        ? [
            ["orbit", "環視", Orbit],
            ["tilt", "控球", Move3D],
          ]
        : [
            ["orbit", "環視", Orbit],
            ["cast", "拋球", ArrowUpRight],
            ["tilt", "傾斜", Move3D],
          ]
  ) as [Action, string, typeof Hand][];
  const toolbars =
    panel === "film" || locked || (game && p.run?.result) ? null : (
      <div className="hx-hand-modes" aria-label="操作手勢">
        {modes.map(([key, title, Icon]) => (
          <button
            key={key}
            title={title}
            aria-label={title}
            data-hand={key}
            aria-pressed={tool === key}
            onClick={() => {
              if (key === "orbit" && act === "orbit")
                b.preset(game ? "board" : drawing ? "track" : "orbit");
              change(key);
            }}
          >
            <Icon size={16} />
            <span>{title}</span>
          </button>
        ))}
        {drawing && (
          <button disabled={!undo.current} aria-label="還原上一條路線" onClick={undoLine}>
            <Undo2 size={16} />
          </button>
        )}
        <Glide />
      </div>
    );
  const overlay = (
    <>
      {tool !== "orbit" && (
        <div
          {...surface}
          className="hx-surface"
          data-action={tool}
          aria-label={
            tool === "draw"
              ? "手繪球體路徑"
              : tool === "tilt"
                ? "滑動台面控制方向"
                : "在 3D 畫面拋球"
          }
        />
      )}
      {feedback && (
        <svg className="hx-ink" width="100%" height="100%">
          {feedback.layer !== "draw" && (
            <>
              <circle cx={feedback.anchor.x} cy={feedback.anchor.y} r="18" />
              <circle cx={feedback.anchor.x} cy={feedback.anchor.y} r="4" />
              <line
                x1={feedback.anchor.x}
                y1={feedback.anchor.y}
                x2={feedback.at.x}
                y2={feedback.at.y}
              />
            </>
          )}
          <circle
            className="hx-touch"
            cx={feedback.at.x}
            cy={feedback.at.y}
            r={feedback.layer === "draw" ? 8 : 12}
          />
        </svg>
      )}
      {ghost &&
        createPortal(
          <span
            className="hx-carry"
            style={
              {
                left: ghost.x,
                top: ghost.y,
                "--swatch": "url(" + swatch(ghost.kind) + ")",
              } as CSSProperties
            }
            data-ok={ghost.ok}
          />,
          document.body,
        )}
    </>
  );
  return { change, tool, feedback, hint, setLine, handleItem, send, overlay, toolbars };
}
export type Hands = ReturnType<typeof usePlayHands>;
