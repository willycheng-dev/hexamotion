import {
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ChartSpline,
  Check,
  ChevronDown,
  CircleStop,
  Columns2,
  Crosshair,
  Ellipsis,
  GripHorizontal,
  Layers,
  Pause,
  PictureInPicture2,
  Play,
  Scan,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { LabScene } from "../lib/scene";
import { DEG } from "../lib/kinematics";
import { Glide } from "./v9/glide";
import { SwapIcon } from "./v9/swap-icon";
import { pulse, quietMotion } from "../lib/render-profile";
import { Flyout, useDisplay } from "./console-elements";
import { DragSpeed, Release } from "./direct-motion";
import { insetDock, nextInsetCorner, type InsetCorner } from "../lib/inset-dock";

export type StageLayout = "split" | "immerse" | "study";
const layouts = [
  ["split", Columns2, "雙視窗", "並排看場景與平台，使用完整控制臺。"],
  ["immerse", PictureInPicture2, "沉浸", "拖動或縮放平台小窗，快甩把手即可停靠在角落。"],
  ["study", ChartSpline, "機構觀測", "放大機構、對照六軸反應。在小場景裡照常操控。"],
] as const;
interface SelectorProps {
  layout: StageLayout;
  choose: (mode: StageLayout) => void;
}
interface Shortcuts {
  library?: () => void;
  center?: () => void;
  disabled: boolean;
}
export function LayoutSelector({ layout, choose, extra }: SelectorProps & { extra?: Shortcuts }) {
  const [, Icon, caption] = layouts.find(([mode]) => mode === layout)!;
  return (
    <div className="stage-choice v8-plate">
      <Flyout
        title={extra ? "版面與操作" : "畫面配置"}
        className="layout-select"
        name="layout-menu"
        trigger={
          extra ? (
            <Ellipsis size={21} />
          ) : (
            <>
              <Icon size={17} />
              <span>{caption}</span>
              <ChevronDown size={13} />
            </>
          )
        }
      >
        {(close) => (
          <>
            {extra && (
              <div className="layout-actions">
                {extra.library && (
                  <button
                    type="button"
                    data-action="library"
                    onClick={() => {
                      close();
                      extra.library?.();
                    }}
                  >
                    <Layers size={17} />
                    場景庫
                  </button>
                )}
                {extra.center && (
                  <button
                    type="button"
                    data-action="center"
                    disabled={extra.disabled}
                    onClick={() => {
                      close();
                      extra.center?.();
                    }}
                  >
                    <Crosshair size={17} />
                    輸入歸零
                  </button>
                )}
              </div>
            )}
            {layouts.map(([mode, Glyph, label, hint]) => (
              <button
                type="button"
                key={mode}
                data-pick-layout={mode}
                aria-pressed={layout === mode}
                onClick={() => {
                  close();
                  choose(mode);
                  pulse();
                }}
              >
                <Glyph size={22} />
                <span>
                  <b>{label}</b>
                  <small>{hint}</small>
                </span>
                {mode === layout && <Check size={16} />}
              </button>
            ))}
          </>
        )}
      </Flyout>
      <div className="layout-tabs sensor-switch" aria-label="畫面配置">
        {layouts.map(([mode, Glyph, label, hint]) => (
          <button
            type="button"
            key={mode}
            data-pick-layout={mode}
            aria-pressed={layout === mode}
            title={hint}
            onClick={() => {
              choose(mode);
              pulse();
            }}
          >
            <Glyph size={16} />
            {label}
          </button>
        ))}
        <Glide />
      </div>
    </div>
  );
}
type Area = RefObject<HTMLDivElement | null>;
type Box = { left: number; top: number; width: number; height: number };
const bound = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export function FocusBar({
  workspace,
  layout,
  choose,
  paused,
  braked,
  locked,
  waiting,
  onPause,
  onStop,
  title,
  sound,
  onMute,
  onCenter,
  onLibrary,
  children,
}: SelectorProps & {
  workspace: Area;
  paused: boolean;
  braked: boolean;
  locked: boolean;
  waiting: boolean;
  sound: boolean;
  title: string;
  onPause: () => void;
  onStop: () => void;
  onMute: () => void;
  onCenter: () => void;
  onLibrary: () => void;
  children?: ReactNode;
}) {
  const { autoHide } = useDisplay();
  const toolbar = useRef<HTMLDivElement>(null);
  const [overflow, fold] = useState(0);
  useLayoutEffect(() => {
    const area = toolbar.current!;
    const meter = area.querySelector<HTMLElement>(".axes-select");
    // Account for the actual safe area, number of visible readouts and
    // target size. Keep transport controls outside the overflow menu.
    const fit = () => {
      const width = area.clientWidth;
      if (width >= 410) {
        fold(0);
        return;
      }
      const pitch =
        (area.querySelector("button")?.offsetWidth || 44) +
        parseFloat(getComputedStyle(area).columnGap);
      const remaining = Math.floor(width / pitch) - 5 - (meter?.offsetWidth ? 1 : 0);
      fold(Math.max(0, Math.min(2, 2 - remaining)));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(area);
    if (meter) observer.observe(meter);
    return () => observer.disconnect();
  }, [layout]);
  useLayoutEffect(() => {
    const area = workspace.current;
    if (!area) return;
    const root = area.closest<HTMLElement>(".station-app")!;
    const nav = root.querySelector<HTMLElement>(".station-topbar")!;
    nav.inert = true;
    const studio = area.closest<HTMLElement>(".studio")!;
    const siblings = Array.from(
      studio.querySelectorAll<HTMLElement>(
        ":scope > :is(.mobile-head,.mast,.mobile-dock), .studio-main > :not(.workspace)",
      ),
    );
    siblings.forEach((el) => {
      el.inert = true;
    });
    const controls = area.querySelector<HTMLElement>(".focus-return");
    controls?.focus({ preventScroll: true });
    return () => {
      nav.inert = false;
      siblings.forEach((el) => {
        el.inert = false;
      });
    };
  }, [workspace]);
  useLayoutEffect(() => {
    const area = workspace.current;
    if (!area || layout !== "immerse" || !autoHide || paused || braked || quietMotion()) return;
    let timer: number;
    function idle() {
      if (
        area!.querySelector(":focus-visible,.floating-rig:active,[aria-expanded=true]") ||
        document.querySelector("dialog[open]")
      ) {
        wake();
        return;
      }
      area!.dataset.idle = "true";
    }
    function wake() {
      delete area!.dataset.idle;
      clearTimeout(timer);
      timer = window.setTimeout(idle, 3400);
    }
    const events = ["pointerdown", "pointermove", "pointerup", "keydown", "focusin", "wheel"];
    events.forEach((name) => area.addEventListener(name, wake, { passive: true }));
    wake();
    return () => {
      clearTimeout(timer);
      delete area.dataset.idle;
      events.forEach((name) => area.removeEventListener(name, wake));
    };
  }, [autoHide, workspace, layout, paused, braked]);
  return (
    <div className="focus-bar v8-plate" ref={toolbar} data-fold={overflow}>
      <button
        type="button"
        className="focus-return"
        title="返回雙視窗"
        aria-label="返回雙視窗"
        onClick={() => choose("split")}
      >
        <ArrowLeft size={19} />
      </button>
      <strong>{title}</strong>
      <LayoutSelector
        layout={layout}
        choose={choose}
        extra={
          overflow
            ? {
                center: onCenter,
                disabled: locked || braked || waiting,
                library: overflow === 2 ? onLibrary : undefined,
              }
            : undefined
        }
      />
      {overflow < 2 && (
        <button
          type="button"
          onClick={onLibrary}
          className="focus-catalog"
          aria-label="場景庫"
          title="場景庫"
        >
          <Layers size={18} />
        </button>
      )}
      <div className="focus-spacer" />
      {children}
      {!overflow && (
        <button
          type="button"
          className="focus-center"
          aria-label="輸入歸零"
          title="輸入歸零"
          onClick={onCenter}
          disabled={locked || braked || waiting}
        >
          <Crosshair size={19} />
        </button>
      )}
      <button
        type="button"
        className="focus-mute"
        aria-pressed={sound}
        aria-label={sound ? "關閉音效" : "開啟音效"}
        onClick={onMute}
        data-sound-toggle
      >
        <SwapIcon on={sound} yes={Volume2} no={VolumeX} size={18} />
      </button>
      <button
        type="button"
        className="focus-pause"
        onClick={onPause}
        disabled={locked || braked}
        aria-label={paused ? "繼續模擬" : "暫停模擬"}
      >
        <SwapIcon on={paused} yes={Play} no={Pause} size={17} />
      </button>
      <button
        type="button"
        className={"focus-stop" + (braked ? " engaged" : "")}
        aria-label={braked ? "解除制動" : "緊急停止"}
        aria-pressed={braked}
        onClick={onStop}
      >
        <CircleStop size={18} />
        <span>{braked ? "解鎖" : "急停"}</span>
      </button>
    </div>
  );
}

type Bounds = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  limit: number;
};
type Drag = {
  kind: "move" | "size";
  id: number;
  button: HTMLButtonElement;
  x: number;
  y: number;
  box: Box;
  speedX: DragSpeed;
  speedY: DragSpeed;
  moved: boolean;
};
function safeBounds(area: HTMLElement): Bounds {
  const r = area.getBoundingClientRect();
  const header = area.querySelector(".focus-bar")!.getBoundingClientRect();
  const pad = Math.min(innerWidth, innerHeight) < 580 ? 8 : 17;
  const room = area.querySelector(".world-window")!;
  const channel = room.querySelector<HTMLElement>(".world-channel");
  const speed = room.querySelector(".mobile-readback,.seismic-trace");
  const cue = room.querySelector<HTMLElement>(".world-cue");
  const width = header.width;
  // Keep the camera switch, finger readout and status text in a shared
  // strip just below transport. A small corner gauge needs its own row
  // only if neither side can reliably fit it alongside the floating rig.
  const channelWidth = channel?.offsetWidth ?? 0;
  area.style.setProperty("--reserved-shot", channelWidth + "px");
  const line = Math.max(44, channel?.offsetHeight ?? 0, Math.min(80, cue?.offsetHeight ?? 0));
  const shelf = !!speed && width < 530;
  const inset = parseFloat(getComputedStyle(area).paddingBottom) || 0;
  const bottom = r.height - pad - inset - (shelf ? Math.min(56, Math.max(0, r.height - 261)) : 0);
  const top = Math.min(bottom - 90, header.bottom - r.top + line + 2 * pad);
  return {
    left: header.left - r.left,
    right: header.right - r.left,
    top,
    bottom,
    limit: speed && !shelf ? width - 332 : Infinity,
  };
}
export function FloatingRig({
  viewer,
  workspace,
  inspect,
}: {
  viewer: Area;
  workspace: Area;
  inspect: () => void;
}) {
  const position = useRef({ u: 1, v: 1, scale: -1 });
  const bounds = useRef<Bounds>({ top: 0, bottom: 0, left: 0, right: 0, limit: Infinity });
  const drag = useRef<Drag | null>(null);
  const frame = useRef<Box>({ left: 0, top: 0, width: 0, height: 0 });
  const token = useRef(0);
  const glide = useRef<Release | null>(null);
  const tap = useRef<{
    kind: Drag["kind"];
    time: number;
    x: number;
    y: number;
  } | null>(null);
  function apply(dx = 0, dy = 0, kind?: Drag["kind"], start = frame.current) {
    const el = viewer.current;
    if (!el) return;
    const r = bounds.current,
      remember = position.current;
    const w = r.right - r.left,
      h = r.bottom - r.top,
      small = w < 650 || h < 425;
    const aspect = small ? 1.28 : 1.36;
    const max = Math.min(w * (w < 490 ? 0.84 : 0.54), h * aspect * 0.89, 670, r.limit);
    const min = Math.min(max, small ? 125 : 184);
    const def = Math.min(
      max,
      Math.max(
        min,
        small ? Math.min(w * (w > h ? 0.26 : 0.425), h * 0.68) : Math.max(240, w * 0.218),
      ),
    );
    const span = Math.max(1, max - min);
    const size =
      kind === "size"
        ? start.width + (dy * aspect - dx) * 0.62
        : remember.scale < 0
          ? def
          : min + span * remember.scale;
    const width = Math.round(bound(size, min, max)),
      height = Math.round(width / aspect);
    const left = Math.round(
      bound(
        kind === "move"
          ? start.left + dx
          : kind === "size"
            ? start.left + start.width - width
            : r.left + remember.u * (w - width),
        r.left,
        r.right - width,
      ),
    );
    const top = Math.round(
      bound(
        kind === "move"
          ? start.top + dy
          : kind === "size"
            ? start.top
            : r.top + remember.v * (h - height),
        r.top,
        r.bottom - height,
      ),
    );
    if (kind === "size") remember.scale = (width - min) / span;
    if (kind) {
      remember.u = bound((left - r.left) / Math.max(1, w - width));
      remember.v = bound((top - r.top) / Math.max(1, h - height));
    }
    frame.current = { left, top, width, height };
    const readAt = left + width * 0.5 < (r.left + r.right) * 0.5 ? "right" : "left";
    if (workspace.current && workspace.current.dataset.gauge !== readAt)
      workspace.current.dataset.gauge = readAt;
    for (const [k, v] of Object.entries(frame.current))
      el.style.setProperty("--pip-" + k, v + "px");
  }
  function stopMotion() {
    cancelAnimationFrame(token.current);
    token.current = 0;
    glide.current?.stop();
    glide.current = null;
    if (viewer.current) delete viewer.current.dataset.docking;
  }
  function interrupt() {
    stopMotion();
    tap.current = null;
    const hand = drag.current;
    drag.current = null;
    if (viewer.current) delete viewer.current.dataset.moving;
    if (hand?.button.hasPointerCapture(hand.id)) hand.button.releasePointerCapture(hand.id);
  }
  function reset() {
    interrupt();
    position.current = { u: 1, v: 1, scale: -1 };
    apply();
  }
  function dock({ u, v }: InsetCorner, vx = 0, vy = 0) {
    stopMotion();
    const start = frame.current,
      r = bounds.current;
    const dx = (u ? r.right - start.width : r.left) - start.left;
    const dy = (v ? r.bottom - start.height : r.top) - start.top;
    const length = Math.hypot(dx, dy);
    const done = () => {
      glide.current = null;
      if (viewer.current) delete viewer.current.dataset.docking;
      position.current.u = u;
      position.current.v = v;
      apply();
    };
    if (length < 2 || quietMotion()) {
      done();
      return;
    }
    if (viewer.current) viewer.current.dataset.docking = "true";
    const spring = new Release((remaining) => {
      const t = 1 - remaining / length;
      apply(dx * t, dy * t, "move", start);
    });
    glide.current = spring;
    spring.set(length);
    const approach = (vx * dx + vy * dy) / length;
    spring.to(0, -bound(approach, 0, 34 * length), done, 37);
  }
  useLayoutEffect(() => {
    const area = workspace.current!,
      el = viewer.current!;
    const resize = () => {
      const prev = bounds.current;
      const next = safeBounds(area);
      if (
        prev.left !== next.left ||
        prev.top !== next.top ||
        prev.right !== next.right ||
        prev.bottom !== next.bottom ||
        prev.limit !== next.limit
      ) {
        interrupt();
      }
      bounds.current = next;
      apply();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(area);
    area
      .querySelectorAll(".focus-bar,.world-channel,.world-cue")
      .forEach((node) => observer.observe(node));
    window.addEventListener("blur", interrupt);
    document.addEventListener("visibilitychange", interrupt);
    resize();
    return () => {
      observer.disconnect();
      window.removeEventListener("blur", interrupt);
      document.removeEventListener("visibilitychange", interrupt);
      interrupt();
      delete el.dataset.moving;
      delete el.dataset.docking;
      area.style.removeProperty("--reserved-shot");
      delete area.dataset.gauge;
      for (const k of ["top", "left", "height", "width"]) el.style.removeProperty("--pip-" + k);
    };
  }, [viewer, workspace]);
  function down(e: PointerEvent<HTMLButtonElement>, kind: Drag["kind"]) {
    if (drag.current || e.button !== 0) return;
    stopMotion();
    const speedX = new DragSpeed(),
      speedY = new DragSpeed();
    speedX.add(e.timeStamp, e.clientX);
    speedY.add(e.timeStamp, e.clientY);
    drag.current = {
      kind,
      id: e.pointerId,
      button: e.currentTarget,
      x: e.clientX,
      y: e.clientY,
      box: frame.current,
      speedX,
      speedY,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function track(e: PointerEvent<HTMLButtonElement>) {
    const a = drag.current;
    if (!a || e.pointerId !== a.id) return;
    const dx = e.clientX - a.x,
      dy = e.clientY - a.y;
    const vx = a.speedX.add(e.timeStamp, e.clientX),
      vy = a.speedY.add(e.timeStamp, e.clientY);
    if (!a.moved && Math.hypot(dx, dy) >= 3) {
      a.moved = true;
      tap.current = null;
      viewer.current!.dataset.moving = "true";
    }
    if (e.type === "pointermove") {
      if (!a.moved) return;
      cancelAnimationFrame(token.current);
      token.current = requestAnimationFrame(() => apply(dx, dy, a.kind, a.box));
      return;
    }
    // PointerUp may carry a final point that was never sent as PointerMove.
    // No queued paint may alter an inset after reset or pointer cancellation.
    stopMotion();
    drag.current = null;
    delete viewer.current!.dataset.moving;
    if (!a.moved) {
      const last = tap.current;
      if (
        last &&
        last.kind === a.kind &&
        e.timeStamp - last.time < 340 &&
        Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24
      )
        reset();
      else tap.current = { kind: a.kind, time: e.timeStamp, x: e.clientX, y: e.clientY };
      return;
    }
    apply(dx, dy, a.kind, a.box);
    if (a.kind === "move") {
      const r = bounds.current;
      const corner = insetDock(
        position.current,
        Math.min(r.right - r.left, r.bottom - r.top),
        dx,
        dy,
        vx,
        vy,
      );
      if (corner) dock(corner, vx, vy);
    }
    pulse(5);
  }
  function cancelled(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerId === drag.current?.id) interrupt();
  }
  function bind(kind: Drag["kind"]) {
    return {
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => down(e, kind),
      onLostPointerCapture: cancelled,
      onPointerMove: track,
      onPointerUp: track,
      onPointerCancel: cancelled,
      "aria-keyshortcuts": "ArrowLeft ArrowRight ArrowUp ArrowDown Home Enter Space",
      onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
        if (e.detail !== 0 || drag.current) return;
        interrupt();
        if (kind === "move") dock(nextInsetCorner(position.current));
        else {
          const p = position.current;
          p.scale = p.scale < 0 ? 1 : p.scale < 0.25 ? 0.5 : p.scale < 0.75 ? 1 : 0;
          apply();
        }
      },
      onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
          e.preventDefault();
          interrupt();
          apply(
            e.key === "ArrowLeft" ? -20 : e.key === "ArrowRight" ? 20 : 0,
            e.key === "ArrowUp" ? -20 : e.key === "ArrowDown" ? 20 : 0,
            kind,
          );
        }
        if (e.key === "Home") {
          e.preventDefault();
          reset();
        }
      },
    };
  }
  return (
    <div className="floating-rig v8-plate">
      <button
        type="button"
        className="pip-grip"
        {...bind("move")}
        aria-label="拖移小窗，甩向角落停靠，雙點復位"
        title="拖移小窗，甩向角落停靠，雙點復位"
      >
        <GripHorizontal size={21} />
        <span>HX–06</span>
      </button>
      <button
        type="button"
        className="pip-size"
        {...bind("size")}
        aria-label="縮放小窗"
        title="縮放小窗"
      >
        <ArrowDownLeft size={16} />
      </button>
      <button
        type="button"
        className="pip-expand"
        aria-label="放大機構"
        title="放大機構"
        onClick={inspect}
      >
        <Scan size={16} />
      </button>
    </div>
  );
}

export function LiveAxes({ rig, inspect }: { rig: LabScene; inspect: (index: number) => void }) {
  const s = rig.lastState;
  if (!s) return null;
  const legs = s.actuators;
  const g = s.geometry;
  return (
    <section className="live-axes v8-plate" aria-label="姿態與行程">
      <header>
        <b>6 DOF</b>
        <span>mm / °</span>
      </header>
      <div className="axis-values">
        {["X", "Y", "Z", "RX", "RY", "RZ"].map((k, i) => (
          <span key={k}>
            <small>{k}</small>
            {(i < 3 ? s.pose[i] * 1000 : s.pose[i] / DEG).toFixed(2)}
          </span>
        ))}
      </div>
      <header>
        <b>致動器行程</b>
        <span>mm</span>
      </header>
      <div className="axis-strokes">
        {legs.map((a, i) => (
          <button type="button" key={i} data-leg={i} onClick={() => inspect(i)}>
            <small>A0{i + 1}</small>
            <i>
              <span
                style={{
                  width: bound((a.length - g.minLength) / (g.maxLength - g.minLength)) * 100 + "%",
                }}
              />
            </i>
            <b>{(1000 * a.length).toFixed(1)}</b>
          </button>
        ))}
      </div>
    </section>
  );
}
