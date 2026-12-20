import { useDragCapture } from "./drag-capture";
import { useRef, type PointerEvent, type KeyboardEvent } from "react";
import { ChevronsUpDown, Hand, Locate, Move, Orbit, SkipForward } from "lucide-react";
import { DEG, HOME, clamp, type Pose } from "../lib/kinematics";
import { pulse } from "../lib/render-profile";
import type { Stick } from "./gesture-disc";

export type Drive = "tilt" | "translate" | "twist";
export const driveTypes = [
  { id: "tilt", label: "傾斜", axes: ["ROLL", "PITCH"], scale: [10, 10], unit: ["°", "°"] },
  { id: "translate", label: "平移", axes: ["X", "Y"], scale: [70, 70], unit: ["mm", "mm"] },
  { id: "twist", label: "升降與旋轉", axes: ["YAW", "HEAVE"], scale: [14, 85], unit: ["°", "mm"] },
] as const;
export function normalizePose(p: Pose, group: Drive): Stick {
  if (group === "tilt") return { x: p[3] / (10 * DEG), y: p[4] / (10 * DEG) };
  if (group === "translate") return { x: p[0] / 0.07, y: p[1] / 0.07 };
  return { x: p[5] / (14 * DEG), y: (p[2] - HOME[2]) / 0.085 };
}
/** All manual surfaces use the same physical scales and twin-touch delta. */
export function poseAt(previous: Pose, group: Drive, { x, y }: Stick): Pose {
  const next = [...previous] as Pose;
  if (group === "tilt") {
    next[3] = x * 10 * DEG;
    next[4] = y * 10 * DEG;
  } else if (group === "translate") {
    next[0] = x * 0.07;
    next[1] = y * 0.07;
  } else {
    next[5] = x * 14 * DEG;
    next[2] = HOME[2] + y * 0.085;
  }
  return next;
}
export function twistAt(previous: Pose, height: number, yaw: number): Pose {
  const next = [...previous] as Pose;
  next[2] = clamp(next[2] + height, 0.395, 0.565);
  next[5] = clamp(next[5] + yaw, -14 * DEG, 14 * DEG);
  return next;
}
function adjustKey(event: KeyboardEvent, apply: (n: number) => void, x: number, step: number) {
  switch (event.key) {
    case "Home":
      apply(0);
      break;
    case "ArrowUp":
    case "ArrowRight":
      apply(x + step);
      break;
    case "ArrowLeft":
    case "ArrowDown":
      apply(x - step);
      break;
    default:
      return;
  }
  event.preventDefault();
}
interface Input {
  disabled: boolean;
  value: Stick;
  onMove: (x: number, y: number) => void;
}
export function AxisScrub({
  group,
  disabled,
  value,
  measured,
  axis,
  onMove,
}: Input & {
  group: Drive;
  measured: Stick;
  axis: 0 | 1;
}) {
  const drag = useRef<{ id: number; x: number; y: number; v: number; last: number } | null>(null);
  const def = driveTypes.find((d) => d.id === group)!;
  const max = def.scale[axis],
    k = axis === 0 ? "x" : "y";
  const v = measured[k] * max;
  const actual = Math.abs(v) < 0.05 ? "0.0" : v.toFixed(1);
  function apply(n: number) {
    if (disabled) return;
    const bounded = clamp(n, -1, 1);
    if (axis === 0) onMove(bounded, value.y);
    else onMove(value.x, bounded);
  }
  const input = useDragCapture(() => {
    drag.current = null;
  }, disabled);
  function move(e: PointerEvent) {
    const a = drag.current;
    if (disabled || !a || a.id !== e.pointerId) return;
    const nv = a.v + (a.y - e.clientY + 0.42 * (e.clientX - a.x)) / 190;
    const tick = Math.round(clamp(nv, -1, 1) * 4);
    if (tick !== a.last) {
      a.last = tick;
      pulse(4);
    }
    apply(nv);
  }
  function done(e: PointerEvent) {
    if (drag.current?.id !== e.pointerId) return;
    if (input.finish(e)) move(e);
    drag.current = null;
  }
  return (
    <div
      className="axis-digits"
      role="slider"
      tabIndex={disabled ? -1 : 0}
      title="上下拖動可微調，雙點回零"
      aria-label={def.axes[axis]}
      aria-orientation="vertical"
      aria-disabled={disabled}
      aria-valuenow={Number((value[k] * max).toFixed(2))}
      aria-valuemin={-max}
      aria-valuemax={max}
      aria-valuetext={(value[k] * max).toFixed(1) + def.unit[axis]}
      onKeyDown={(e) => adjustKey(e, apply, value[k], (e.shiftKey ? 1 : 0.1) / max)}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0 || drag.current) return;
        input.start(e);
        drag.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          v: value[k],
          last: Math.round(value[k] * 4),
        };
      }}
      onPointerMove={input.track(move)}
      onPointerCancel={done}
      onPointerUp={done}
      onLostPointerCapture={done}
      onDoubleClick={() => apply(0)}
    >
      <small>{def.axes[axis]}</small>
      <b>{actual}</b>
      <em>{def.unit[axis]}</em>
      <i className="axis-track">
        <span style={{ left: 50 + 46 * clamp(measured[k], -1, 1) + "%" }} />
        <span style={{ left: 50 + 46 * clamp(value[k], -1, 1) + "%" }} />
      </i>
      <ChevronsUpDown className="scrub-mark" size={13} />
    </div>
  );
}

type Pin = { x: number; y: number };
function pair(points: Map<number, Pin>) {
  const [a, b] = [...points.values()];
  return { angle: Math.atan2(b.y - a.y, b.x - a.x), span: Math.hypot(a.x - b.x, a.y - b.y) };
}
export function DirectPad({
  group,
  disabled,
  value,
  onMove,
  onTwist,
  onCenter,
}: Input & {
  group: Drive;
  onTwist: (height: number, yaw: number) => void;
  onCenter: () => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    contacts = useRef(new Map<number, Pin>()),
    start = useRef({ value, x: 0, y: 0, multiple: false, travel: 0 }),
    prior = useRef<ReturnType<typeof pair> | null>(null),
    tap = useRef({ x: 0, y: 0, t: 0 });
  const drag = useDragCapture(
    () => {
      contacts.current.clear();
      prior.current = null;
      tap.current.t = 0;
      if (root.current) delete root.current.dataset.direct;
    },
    group + String(disabled),
  );
  function down(e: PointerEvent<HTMLDivElement>) {
    if (disabled || contacts.current.size >= 2 || e.button !== 0) return;
    const node = e.currentTarget,
      b = node.getBoundingClientRect();
    drag.start(e);
    const p = { x: e.clientX, y: e.clientY };
    contacts.current.set(e.pointerId, p);
    if (contacts.current.size === 1) {
      start.current = { ...p, value, travel: 0, multiple: false };
      node.style.setProperty("--pin-x", p.x - b.left + "px");
      node.style.setProperty("--pin-y", p.y - b.top + "px");
      node.style.setProperty("--travel", "0px");
    } else {
      start.current.multiple = true;
      prior.current = pair(contacts.current);
    }
    node.dataset.direct = String(contacts.current.size);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!contacts.current.has(e.pointerId) || disabled) return;
    const node = e.currentTarget,
      p = { x: e.clientX, y: e.clientY };
    contacts.current.set(e.pointerId, p);
    const a = start.current;
    if (contacts.current.size === 2) {
      const b = pair(contacts.current),
        last = prior.current;
      if (last) {
        const d = b.angle - last.angle;
        onTwist((b.span - last.span) * 0.00065, Math.atan2(Math.sin(d), Math.cos(d)) * 0.65);
      }
      prior.current = b;
      return;
    }
    if (a.multiple) return;
    const dx = p.x - a.x,
      dy = p.y - a.y;
    const span = clamp(Math.min(node.clientWidth, node.clientHeight) * 0.405, 78, 248);
    const travel = Math.hypot(dx, dy);
    a.travel = Math.max(travel, a.travel);
    if (a.travel < 3) return;
    node.style.setProperty("--travel", travel + "px");
    node.style.setProperty("--theta", Math.atan2(dy, dx) + "rad");
    onMove(clamp(a.value.x + dx / span, -1, 1), clamp(a.value.y - dy / span, -1, 1));
  }
  function done(e: PointerEvent<HTMLDivElement>) {
    if (drag.finish(e)) move(e);
    if (!contacts.current.delete(e.pointerId)) return;
    if (contacts.current.size) return;
    delete e.currentTarget.dataset.direct;
    if (e.type === "pointerup" && !start.current.multiple && start.current.travel < 6) {
      const a = tap.current,
        now = performance.now();
      if (now - a.t < 350 && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 23) {
        onCenter();
        a.t = 0;
      } else tap.current = { x: e.clientX, y: e.clientY, t: now };
    } else tap.current.t = 0;
    prior.current = null;
  }
  const def = driveTypes.find((d) => d.id === group)!;
  return (
    <div
      ref={root}
      className="direct-pad"
      data-group={group}
      role="group"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-label="拖曳調整台面，雙指開合升降，雙指旋轉偏航"
      onPointerDown={down}
      onPointerMove={drag.track(move)}
      onPointerUp={done}
      onPointerCancel={done}
      onLostPointerCapture={done}
      onKeyDown={(e) => {
        if (disabled) return;
        const speed = e.shiftKey ? 0.2 : 0.03;
        if (e.key === "Home") {
          e.preventDefault();
          onCenter();
          return;
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight")
          adjustKey(e, (n) => onMove(clamp(n, -1, 1), value.y), value.x, speed);
        if (e.key === "ArrowUp" || e.key === "ArrowDown")
          adjustKey(e, (n) => onMove(value.x, clamp(n, -1, 1)), value.y, speed);
      }}
    >
      <i className="drag-vector" />
      <div className="direct-hint">
        <Move size={15} />
        <span>
          ↔ {def.axes[0]}　↕ {def.axes[1]}
        </span>
        <small>雙指開合升降，旋轉偏航</small>
      </div>
    </div>
  );
}

export function FeedSelector({
  direct,
  pick,
  disabled,
}: {
  direct: boolean;
  pick: (v: boolean) => void;
  disabled: boolean;
}) {
  return (
    <div className="feed-selector v8-plate">
      <div className="sensor-switch">
        <button type="button" aria-label="環視" aria-pressed={!direct} onClick={() => pick(false)}>
          <Orbit size={15} />
          <span>環視</span>
        </button>
        <button
          type="button"
          aria-label="直接拖動台面"
          aria-pressed={direct}
          disabled={disabled && !direct}
          onClick={() => pick(!direct)}
        >
          <Hand size={15} />
          <span>拖動台面</span>
        </button>
      </div>
    </div>
  );
}
export function BootMeter({ time, clear }: { time: number; clear: () => void }) {
  return (
    <button
      type="button"
      className="boot-step"
      title="結束自檢並歸零"
      onClick={clear}
      aria-label="結束自檢並歸零"
    >
      <Locate size={14} />
      <span>行程自檢</span>
      <i aria-hidden>
        <b style={{ transform: "scaleX(" + clamp(time / 2.4, 0, 1) + ")" }} />
      </i>
      <SkipForward size={15} />
    </button>
  );
}
