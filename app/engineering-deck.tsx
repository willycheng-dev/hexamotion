import {
  Activity as Preserve,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Activity,
  ArrowUpRight,
  Camera,
  Check,
  CircleDot,
  Clapperboard,
  Crosshair,
  Download,
  Expand,
  Hand,
  History,
  Home,
  Minimize,
  Play,
  Plus,
  Settings2,
  Square,
  SquareTerminal,
  Trash2,
  X,
} from "lucide-react";
import { commandSamples } from "../lib/commands";
import type { Bench } from "./bench";
import { numberAt, fullCSV } from "../lib/signals";
import { pulse } from "../lib/render-profile";
import {
  BenchActions,
  CameraMenu,
  OverlayMenu,
  ReviewDock,
  StageNotice,
  StatusLine,
  useMessage,
} from "./bench";
import { type Engine, handsOff } from "./engine-model";
import { EngineNav, Divider, useWorkspace, type DeckLayout } from "./engine-layout";
import { ReviewDesk, ReviewStamp } from "./review-pair";
import { useReplayPair, TimePinContext } from "./review-pair-state";
import { ArmMode, DrivePanel, runTask } from "./engine-drive";
import { clearance } from "./engine-launch";
import { Readings } from "./engine-readings";
import { Flyout } from "./console-elements";
import { Oscilloscope } from "./oscilloscope";
import { RigTools } from "./rig-tools";
import { saveBlob } from "./save-blob";
import type { Simulation } from "../lib/simulation";
export function downloadExperiment(s: Simulation) {
  saveBlob(
    "HEXAMOTION-experiment.json",
    new Blob([JSON.stringify(s.exportExperiment())], { type: "application/json" }),
  );
}
export function downloadData(s: Simulation) {
  saveBlob(
    "HEXAMOTION-signals.csv",
    new Blob([fullCSV(s.history)], { type: "text/csv;charset=utf-8" }),
  );
}
export function record(b: Bench) {
  const s = b.sim;
  if (s.recording) {
    s.recording = false;
    s.log("錄製完成，可以回放或下載實驗檔。");
  } else if (!handsOff(b)) {
    s.startRecord();
    s.paused = false;
  }
  b.refresh();
  pulse();
}
function Recording({ b }: { b: Engine }) {
  const s = b.sim,
    block = handsOff(b);
  const time = (s.record.length / 30).toFixed(1);
  return (
    <Flyout
      name="hx-fly ee-recording"
      title="錄製與回放"
      className={"ee-record-menu" + (s.recording ? " is-recording" : "")}
      trigger={
        <>
          <i />
          {s.recording ? <span>{time} s</span> : <span>REC</span>}
        </>
      }
    >
      {(close) => (
        <>
          <div className="ee-record-box">
            <span>
              <i />
              {s.recording ? "錄製中" : "實驗紀錄"}
            </span>
            <b>{time} s</b>
            <span>{s.record.length} f</span>
          </div>
          <div className="hx-fly-pair">
            <button
              data-record="toggle"
              disabled={block && !s.recording}
              onClick={() => {
                record(b);
                close();
              }}
            >
              {s.recording ? (
                <>
                  <Square />
                  停止錄製
                </>
              ) : (
                <>
                  <CircleDot />
                  開始錄製
                </>
              )}
            </button>
            <button
              data-record="play"
              disabled={
                !s.record.length || s.recording || s.estop || b.session.active || b.toggles.exploded
              }
              onClick={() => {
                s.replay();
                b.refresh();
                close();
              }}
            >
              <Play />
              重播錄製
            </button>
            <button data-record="json" onClick={() => downloadExperiment(s)}>
              <Download />
              實驗 JSON
            </button>
            <button data-record="csv" disabled={!s.history.length} onClick={() => downloadData(s)}>
              <Activity />
              信號 CSV
            </button>
          </div>
          <p className="console-note">
            每秒保留 30 個完整影格，最多五分鐘。開始新的錄製會取代上一段，請先下載要保留的實驗。
          </p>
          <button
            className="hx-fly-link"
            data-record="recent"
            disabled={block || s.recording || s.recent.length < 2}
            onClick={() => {
              if (s.replay(true)) s.speed = 0.5;
              b.refresh();
              close();
            }}
          >
            <History />
            慢速回看最近 15 秒
          </button>
          <button
            className="hx-fly-link"
            disabled={b.session.active || b.toggles.exploded}
            onClick={() => {
              close();
              b.onPanel("film");
            }}
          >
            <Clapperboard />
            影片工作室
          </button>
        </>
      )}
    </Flyout>
  );
}
export const prompts = commandSamples;
function Console({ b }: { b: Engine }) {
  const ref = useRef<HTMLInputElement>(null),
    s = b.sim;
  const [value, edit] = useState("");
  const [history, remember] = useState<string[]>([]);
  const [pos, which] = useState(-1);
  const [result, receive] = useState<boolean | null>(null);
  const [sent, log] = useState("");
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        b.terminal();
      }
    }
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, []);
  function run() {
    const v = value.trim();
    if (!v) return;
    const ok = v === "estop" || !handsOff(b);
    if (ok) {
      const success = s.command(v);
      receive(success);
      log(v);
      if (success) {
        remember((prev) => [v, ...prev.filter((k) => k !== v)].slice(0, 24));
        edit("");
      }
    } else {
      receive(false);
      log(s.estop ? "請先解除制動" : "請先返回即時模擬");
    }
    b.refresh();
    which(-1);
    ref.current?.focus({ preventScroll: true });
  }
  return (
    <div
      className="ee-shade"
      onPointerDown={(e) => {
        if (e.currentTarget === e.target) b.terminal();
      }}
    >
      <div role="dialog" aria-label="指令控制台" className="ee-terminal">
        <header>
          <SquareTerminal size={17} />
          指令控制台<small>HX–06</small>
          <button onClick={b.terminal} aria-label="關閉控制台">
            <X size={16} />
          </button>
        </header>
        <div className="ee-transcript">
          {s.events.slice(0, 8).map((e, i) => (
            <p key={i} className={e.level}>
              <time>{numberAt(e.t, 3)}</time>
              {e.text}
            </p>
          ))}
        </div>
        <div className="ee-history">
          {[...history, ...prompts.filter((p) => !history.includes(p))].slice(0, 12).map((t) => (
            <button
              key={t}
              onClick={() => {
                edit(t);
                ref.current?.focus({ preventScroll: true });
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {result != null && (
          <p className="ee-echo" role="status" data-ok={result}>
            {result ? <Check size={14} /> : <X size={14} />}
            {sent}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <b>›</b>
          <input
            value={value}
            ref={ref}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
              e.preventDefault();
              const i = Math.max(
                -1,
                Math.min(history.length - 1, pos + (e.key === "ArrowUp" ? 1 : -1)),
              );
              if (history[i] || i < 0) {
                which(i);
                edit(history[i] ?? "");
              }
            }}
            placeholder="pose pitch 5deg"
            aria-label="工程指令"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          <button className="hx-primary" disabled={!value.trim()} type="submit">
            執行
          </button>
        </form>
      </div>
    </div>
  );
}
function Viewport({ b, d, children }: { b: Engine; d: DeckLayout; children: ReactNode }) {
  const s = b.sim;
  const inspect = d.full === "stage";
  const hold = handsOff(b),
    frame = b.viewFrame;
  const [message, notice] = useMessage();
  const top = s.events[0];
  const userHint =
    b.manipulator !== "off"
      ? "拖動彩色軸線調整姿態"
      : b.casting
        ? "點台面落球，往拋出的方向滑動"
        : "拖曳環視，點選致動器查看細節";
  useEffect(() => {
    if (!top || s.estop || top.level === "info") return;
    notice(top.text);
  }, [top, s.estop]);
  const status = s.estop
    ? "STOP"
    : s.replaying
      ? "REPLAY"
      : s.paused
        ? "PAUSED"
        : s.recording
          ? "REC"
          : "LIVE";
  function toggleFocus() {
    d.focus(inspect ? null : "stage");
    pulse();
  }
  const center = s.activeTask === "center";
  return (
    <section
      className="ee-view hx-screen"
      data-stage={status.toLowerCase()}
      data-active-hand={b.manipulator}
      data-view={b.view}
    >
      <header className="hx-visor">
        <div className="hx-led">
          <i />
          {status}
        </div>
        {!s.replaying && (
          <>
            <time className="ee-watch" data-time={frame.time.toFixed(4)}>
              {numberAt(frame.time, 2)} s
            </time>
            <div className="ee-gestures">
              <ArmMode b={b} />
              <button
                aria-pressed={b.casting}
                aria-label="在 3D 畫面拋球"
                title="在 3D 畫面拋球"
                data-throw="hand"
                disabled={hold}
                onClick={b.cast}
              >
                <ArrowUpRight size={17} />
                <span>拋球</span>
              </button>
            </div>
          </>
        )}
        {s.replaying && (
          <ReviewStamp b={b} open={d.area.inputs ? undefined : () => d.visible("inputs")} />
        )}
        <div className="hx-viewset">
          <RigTools rig={b.rig} onSelect={b.onSelect} resetCamera={() => b.preset("orbit")} />
          <CameraMenu b={b} />
          <OverlayMenu b={b} />
          <button className="hx-shot" aria-label="保存截圖" title="保存截圖" onClick={b.screenshot}>
            <Camera size={16} />
          </button>
          <button
            className="ee-focus-stage"
            aria-label={inspect ? "還原視窗" : "放大平台"}
            title={inspect ? "還原視窗" : "放大平台"}
            onClick={toggleFocus}
          >
            {inspect ? <Minimize size={16} /> : <Expand size={16} />}
          </button>
        </div>
      </header>
      <div
        className="hx-render"
        data-count={frame.objects.length}
        data-action={s.activeTask ?? s.scenario}
        data-state={s.status}
      >
        {children}
        {b.rig.measure.mode === "off" && !b.casting && (
          <div className="ee-serial">
            <strong>HX–06</strong>
            <span>{s.dynamic ? "DYNAMICS" : "KINEMATICS"}</span>
          </div>
        )}
        <StageNotice b={b} />
        {b.session.active ? (
          <div className="ee-suspended">
            <span>挑戰已暫停</span>
            <button
              className="hx-primary"
              onClick={() => {
                if (!s.estop) s.paused = false;
                b.onPanel(b.session.mode);
              }}
            >
              繼續挑戰
            </button>
            <button
              className="hx-key"
              onClick={() => {
                b.session.selectMode("free");
                b.refresh();
              }}
            >
              離開挑戰
            </button>
          </div>
        ) : (
          !s.estop &&
          !b.toggles.exploded &&
          !b.toggles.workspace && (
            <>
              {s.paused && !s.replaying && !b.casting && !message ? (
                <button
                  className="ee-resume"
                  onClick={() => {
                    s.paused = false;
                    b.refresh();
                  }}
                >
                  <Play size={14} />
                  繼續模擬
                </button>
              ) : message ? (
                <div className="hx-tip" role="status">
                  {message}
                </div>
              ) : (
                <div className="ee-region-tip" data-priority={b.casting || b.manipulator !== "off"}>
                  <Hand size={14} />
                  {b.release ? numberAt(b.release.speed, 2) + " m/s" : userHint}
                </div>
              )}
            </>
          )
        )}
        {s.recording && (
          <span className="ee-tally">
            <i />
            REC · {(s.record.length / 30).toFixed(1)} s
          </span>
        )}
      </div>
      {s.replaying ? (
        <ReviewDock b={b} />
      ) : (
        <div className="ee-quick">
          <button
            data-op="drop"
            title="投放乒乓球"
            aria-label="投放乒乓球"
            disabled={hold || s.objects.length >= 12}
            onClick={() => {
              s.spawn();
              s.paused = false;
              b.refresh();
              pulse();
            }}
          >
            <Plus size={17} />
            <span>投球</span>
          </button>
          <button
            data-op="launch"
            aria-label="投球設定"
            disabled={hold}
            title="投球設定"
            onClick={() => {
              d.visible("inputs");
              b.setDrive("launch");
            }}
          >
            <Settings2 size={16} />
          </button>
          <button
            data-op="auto"
            title="自動置中"
            aria-label="自動置中"
            aria-pressed={center}
            disabled={hold}
            onClick={() => {
              runTask(s, "center");
              b.refresh();
            }}
          >
            <Crosshair size={16} />
            <span>自動置中</span>
          </button>
          <button
            data-op="clear"
            aria-label="清空物體"
            title="清空物體"
            disabled={hold || !s.objects.length}
            onClick={() => {
              s.clearObjects();
              b.refresh();
            }}
          >
            <Trash2 size={16} />
          </button>
          <button
            data-op="home"
            aria-label="回到原點"
            title="回到原點"
            disabled={hold}
            onClick={() => {
              s.home();
              b.refresh();
            }}
          >
            <Home size={16} />
          </button>
          <Recording b={b} />
        </div>
      )}
    </section>
  );
}
export function EngineeringDeck({ b, viewport }: { b: Engine; viewport: ReactNode }) {
  const d = useWorkspace(b);
  const pair = useReplayPair(b);
  const s = b.sim;
  useLayoutEffect(() => {
    const sc = b.rig,
      orig = sc.onSelect;
    sc.onSelect = (i) => {
      if (b.monitor.current) return;
      orig?.(i);
      d.visible("readings");
      b.setInstrument("inspector");
    };
    return () => {
      sc.onSelect = orig;
    };
  }, [b.rig, d.prefs.hideReadings, d.full]);
  const trajectory =
    b.active &&
    !b.dialog &&
    d.ready &&
    b.drive === "launch" &&
    !!d.area.inputs &&
    !handsOff(b) &&
    !b.casting;
  useLayoutEffect(() => {
    if (!trajectory) return;
    b.rig.setLaunchPreview(b.launch, clearance(b.kind));
    return () => b.rig.setLaunchPreview(null);
  }, [trajectory, b.launch, b.kind, b.rig]);
  useEffect(() => {
    if (b.drive === "launch") d.visible("inputs");
  }, [b.drive]);
  useLayoutEffect(() => {
    if (b.driveRequest) d.visible("inputs");
  }, [b.driveRequest]);
  useEffect(() => {
    if (handsOff(b)) {
      if (b.casting) b.cast();
      if (b.manipulator !== "off") b.setManip("off");
    }
  }, [s.estop, s.replaying, b.toggles.exploded]);
  return (
    <TimePinContext.Provider value={pair}>
      <div
        className="hx-bay ee-engine"
        data-expanded={b.expanded}
        data-sizing={d.drag}
        data-setup={d.mode}
        data-dock={b.dock}
        data-focus={d.full || "all"}
        data-command={b.drive}
        data-display={b.instrument}
        data-flight={trajectory}
        data-kind={b.kind}
        data-casting={b.casting}
        data-selected={b.index}
        data-brake={s.estop}
        data-recording={s.recording}
        data-review={s.replaying}
        data-target={b.viewFrame.target.join(",")}
        data-pose={b.viewFrame.pose.join(",")}
        data-dynamic={s.dynamic}
      >
        <header className="hx-mast">
          <EngineNav b={b} d={d} />
          <BenchActions mode="engineer" b={b} />
        </header>
        <div ref={d.root} data-ready={d.ready} className="ee-grid">
          <div className="ee-slot ee-drives" style={d.place("inputs")}>
            <Preserve mode={pair ? "hidden" : "visible"}>
              <DrivePanel b={b} />
            </Preserve>
            {pair && <ReviewDesk b={b} pair={pair} />}
          </div>
          <div className="ee-slot ee-stage" style={d.place("stage")}>
            <Viewport b={b} d={d}>
              {viewport}
            </Viewport>
          </div>
          <div className="ee-slot ee-monitors" style={d.place("readings")}>
            <Readings b={b} />
          </div>
          <div className="ee-slot ee-signals" style={d.place("signal")}>
            <Oscilloscope
              b={b}
              index={b.index}
              expanded={d.full === "signal"}
              expand={() => {
                if (!d.wide) b.setDock("signal");
                d.focus(d.full === "signal" ? null : "signal");
              }}
            />
          </div>
          {d.split.map((s) => (
            <Divider dock={d} key={s.z} bar={s} />
          ))}
          {b.commandOpen && <Console b={b} />}
        </div>
        <StatusLine b={b} />
      </div>
    </TimePinContext.Provider>
  );
}
