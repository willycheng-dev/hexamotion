import { useDragCapture } from "./drag-capture";
import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import {
  Activity,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Columns2,
  Columns3,
  Cpu,
  FlaskConical,
  LayoutPanelLeft,
  PanelBottom,
  PanelLeft,
  PanelRight,
  RotateCcw,
  ScanLine,
  SlidersHorizontal,
  SquareTerminal,
} from "lucide-react";
import { Flyout } from "./console-elements";
import { clamp } from "../lib/kinematics";
import { pulse } from "../lib/render-profile";
import { type Engine, type Dock } from "./engine-model";
import {
  getLayout,
  initialPrefs,
  layout,
  playSpaceKey,
  type Area,
  type Split,
  type WorkspacePrefs,
} from "../lib/workspace-layout";

export function useWorkspace(b: Engine) {
  const root = useRef<HTMLDivElement>(null);
  const [dim, size] = useState([0, 0]);
  const [prefs, write] = useState(getLayout);
  const [full, focus] = useState<"stage" | "signal" | null>(null);
  const last = useRef(prefs);
  const [drag, moving] = useState(false);
  const [width, height] = dim;
  const current = layout(width || 640, height || 600, prefs, b.dock, full);
  const { area, mode } = current;
  function prepare(p: WorkspacePrefs) {
    last.current = p;
    write(p);
  }
  function store(p = last.current) {
    try {
      localStorage.setItem(playSpaceKey, JSON.stringify(p));
    } catch {
      /* Ephemeral layout. */
    }
  }
  function change(delta: Partial<WorkspacePrefs>) {
    const p = { ...last.current, ...delta };
    prepare(p);
    store(p);
  }
  function place(k: Area): CSSProperties {
    const r = area[k];
    if (!r) return { display: "none" };
    return { left: r.x, top: r.y, width: r.width, height: r.height };
  }
  function resize(s: Split, n: number) {
    prepare({ ...last.current, [s.z]: n ? Math.round(clamp(n, s.min, s.max)) : 0 });
  }
  function visible(d: Dock) {
    if (full) focus(null);
    if (d === "inputs" && prefs.hideInputs) change({ hideInputs: false });
    if (d === "readings" && prefs.hideReadings) change({ hideReadings: false });
    if (d === "signal" && prefs.hideScope) change({ hideScope: false });
    b.setDock(d);
    pulse();
  }
  function reset() {
    change({ ...initialPrefs });
    focus(null);
    pulse(12);
  }
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (w && h) size((old) => (old[0] === w && old[1] === h ? old : [w, h]));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!b.active) {
      focus(null);
      moving(false);
    }
  }, [b.active]);
  useLayoutEffect(() => {
    if (!b.active || !full) return;
    function escape(e: KeyboardEvent) {
      if (
        e.key === "Escape" &&
        !(e.target as Element)?.closest?.("dialog,[role=dialog],input,textarea,canvas")
      )
        focus(null);
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [b.active, full]);
  return {
    root,
    place,
    resize,
    store,
    moving,
    drag,
    visible,
    full,
    focus,
    ...current,
    prefs,
    change,
    reset,
    ready: width > 0 && height > 0,
    wide: mode === "triptych",
  };
}
export type DeckLayout = ReturnType<typeof useWorkspace>;
export function Divider({ dock: d, bar: s }: { dock: DeckLayout; bar: Split }) {
  const grip = useRef<{ id: number; at: number; initial: number } | null>(null);
  const coord = (e: PointerEvent) => (s.alongX ? e.clientX : e.clientY);
  function resize(e: PointerEvent) {
    const g = grip.current;
    if (!g || e.pointerId !== g.id) return;
    d.resize(s, Math.max(1, g.initial + (coord(e) - g.at) * s.sign));
  }
  // A rotation can unmount the horizontal splitter before pointerup is delivered.
  function stop() {
    if (!grip.current) return;
    grip.current = null;
    d.moving(false);
    d.store();
  }
  const hand = useDragCapture(stop, d.mode);
  const end = (e: PointerEvent) => {
    if (e.pointerId !== grip.current?.id) return;
    if (hand.finish(e)) resize(e);
    stop();
  };
  function change(v: number) {
    d.resize(s, v);
    d.store();
  }
  return (
    <div
      role="separator"
      className="ee-grip"
      data-split={s.z}
      tabIndex={0}
      aria-label={s.name}
      title={s.name + " · " + "雙擊還原"}
      aria-valuenow={s.value}
      aria-valuemin={s.min}
      aria-valuemax={s.max}
      aria-orientation={s.alongX ? "vertical" : "horizontal"}
      style={d.place(s.z)}
      onDoubleClick={() => {
        change(0);
        pulse(8);
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button || grip.current || d.drag) return;
        e.preventDefault();
        hand.start(e);
        grip.current = { id: e.pointerId, at: coord(e), initial: s.value };
        d.moving(true);
      }}
      onPointerMove={hand.track(resize)}
      onKeyDown={(e) => {
        if (e.key === "Home") {
          e.preventDefault();
          change(0);
          return;
        }
        if (!e.key.startsWith("Arrow")) return;
        const vector = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
        e.preventDefault();
        e.stopPropagation();
        change(s.value + vector * s.sign * (e.shiftKey ? 30 : 8));
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <span />
    </div>
  );
}

export function EngineNav({ b, d }: { b: Engine; d: DeckLayout }) {
  const docks = [
    [
      "inputs",
      b.sim.replaying ? "比對" : "控制",
      b.sim.replaying ? ArrowLeftRight : SlidersHorizontal,
    ],
    ["readings", "遙測", Activity],
    ["signal", "波形", PanelBottom],
  ] as const;
  const [[, name, Icon]] = docks.filter(([k]) => k === b.dock);
  const p = d.prefs,
    Wide = d.wide ? Columns3 : Columns2;
  const show = (k: Dock, close: () => void) => {
    if (d.full === k) d.focus(null);
    d.visible(k);
    close();
  };
  function main(direct = false) {
    return (
      <div className={"ee-pref-buttons" + (direct ? " direct" : "")}>
        <button
          className="ee-menu-control"
          data-dialog="controller"
          disabled={b.session.active || b.sim.replaying}
          onClick={() => b.open("controller")}
        >
          <Cpu size={17} />
          <span>控制器</span>
        </button>
        <button
          data-dialog="experiments"
          disabled={b.session.active}
          onClick={() => b.open("experiments")}
        >
          <FlaskConical size={17} />
          <span>實驗室</span>
        </button>
        <button data-dialog="console" aria-pressed={b.commandOpen} onClick={b.terminal}>
          <SquareTerminal size={17} />
          <span>指令</span>
        </button>
        <button data-dialog="reset" disabled={b.sim.estop} onClick={b.reset}>
          <RotateCcw size={16} />
          <span>歸零</span>
        </button>
      </div>
    );
  }
  return (
    <nav aria-label="工程工作區" className="ee-nav">
      <Flyout
        title="工作區與版面"
        name="hx-fly ee-layout-settings"
        className="ee-switcher"
        placement="start"
        trigger={
          <>
            {d.wide ? (
              <>
                <Wide size={17} />
                <span className="ee-space-label">工作區</span>
              </>
            ) : (
              <>
                <LayoutPanelLeft size={18} className="ee-space-icon" />
                <span className="ee-space-current">
                  <Icon size={16} />
                  {name}
                </span>
              </>
            )}
            <ChevronDown size={13} />
          </>
        }
      >
        {(close) => (
          <>
            <div className="ee-docks">
              {docks.map(([key, title, Symbol]) => (
                <button
                  key={key}
                  data-switch-panel={key}
                  aria-pressed={!!d.area[key]}
                  onClick={() => show(key, close)}
                >
                  <Symbol size={19} />
                  {title}
                </button>
              ))}
            </div>
            <div className="console-caption">面板配置</div>
            <div className="hx-fly-pair">
              {d.mode !== "below" && (
                <button
                  aria-pressed={p.flip}
                  data-layout="swap"
                  onClick={() => {
                    d.change({ flip: !p.flip });
                    pulse();
                  }}
                >
                  <ArrowLeftRight />
                  交換左右
                </button>
              )}
              <button
                data-layout="reset"
                onClick={() => {
                  d.reset();
                  close();
                }}
              >
                <RotateCcw />
                預設版面
              </button>
              <button
                data-layout="stage"
                aria-pressed={d.full === "stage"}
                onClick={() => {
                  d.focus(d.full === "stage" ? null : "stage");
                  close();
                }}
              >
                <ScanLine />
                放大平台
              </button>
              <button
                data-layout="graph"
                aria-pressed={d.full === "signal"}
                onClick={() => {
                  d.focus(d.full === "signal" ? null : "signal");
                  close();
                }}
              >
                <Activity />
                放大波形
              </button>
            </div>
            {d.wide && (
              <div className="ee-layout-visibility">
                {(
                  [
                    [
                      "hideInputs",
                      b.sim.replaying ? "比對面板" : "控制面板",
                      p.flip ? PanelRight : PanelLeft,
                    ],
                    ["hideReadings", "遙測面板", p.flip ? PanelLeft : PanelRight],
                    ["hideScope", "示波器", PanelBottom],
                  ] as const
                ).map(([key, title, Symbol]) => (
                  <button
                    className="hx-fly-link"
                    key={key}
                    data-layout={key}
                    onClick={() => {
                      d.change({ [key]: !p[key] });
                      d.focus(null);
                    }}
                    aria-pressed={!p[key]}
                  >
                    <Symbol />
                    {title}
                    {!p[key] && <Check size={16} />}
                  </button>
                ))}
              </div>
            )}
            <p className="console-note">
              拖曳面板之間的分隔線來調整大小，雙擊可以還原。本機會記住你的配置。
            </p>
            <div className="console-caption">常用工具</div>
            <div
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("button")) close();
              }}
            >
              {main()}
            </div>
          </>
        )}
      </Flyout>
      {!d.wide && (
        <div className="ee-panel-tabs">
          {docks.map(([key, title, Symbol]) => (
            <button
              key={key}
              data-switch-panel={key}
              aria-pressed={!!d.area[key]}
              title={title}
              aria-label={title}
              onClick={() => d.visible(key)}
            >
              <Symbol size={16} />
              <span>{title}</span>
            </button>
          ))}
        </div>
      )}
      {main(true)}
    </nav>
  );
}
