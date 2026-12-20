import { useId, useMemo, useState, type CSSProperties } from "react";
import {
  Activity,
  ArrowDownToLine,
  ChevronRight,
  Download,
  FlaskConical,
  Play,
  Square,
  Target,
  Timer,
} from "lucide-react";
import {
  families,
  frequencies,
  studyColors,
  studySetup,
  trialSignal,
  sweepSignal,
  type ComparisonMetric,
  type Trial,
} from "../lib/studies";
import type { ControllerSettings } from "../lib/controllers";
import { numberAt } from "../lib/signals";
import { pulse } from "../lib/render-profile";
import type { Runner } from "./use-study";
import { TracePlot } from "./oscilloscope";
import { LabInfo, LabTitle } from "./lab-chrome";
import { Strip } from "./engine-parts";
import type { Bench } from "./bench";
import { saveBlob } from "./save-blob";

const gain = (c: ControllerSettings) =>
  c.kind === "MPC"
    ? "N = " + c.horizon
    : c.kind === "LQR"
      ? "Q [1, 0.7]  R 3"
      : [c.kp, c.ki, c.kd].map((x) => +numberAt(x, 3)).join(" / ");
export function SettingsStamp({ label, c }: { label: string; c: ControllerSettings }) {
  return (
    <div className="study-stamp">
      <i>{label}</i>
      <span>
        <b>{c.kind}</b>
        <small>{gain(c)}</small>
      </span>
      <span>
        {c.rate} Hz<small>ζ {numberAt(c.damping, 2)}</small>
      </span>
    </div>
  );
}
function downloadResults(run: Runner) {
  const result = { setup: run.source, trials: run.trials, tones: run.tones };
  saveBlob(
    "HEXAMOTION-" + run.source?.type + ".json",
    new Blob([JSON.stringify(result)], { type: "application/json" }),
  );
}
export function RunStudy({
  run,
  onClick,
  label,
  disabled = false,
}: {
  run: Runner;
  onClick: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="study-actions" data-state={run.status}>
      {run.status === "ready" && (
        <button
          className="hx-key"
          data-dump="study"
          title="下載完整結果"
          aria-label="下載完整結果"
          onClick={() => downloadResults(run)}
        >
          <Download />
        </button>
      )}
      <button
        className={run.running ? "hx-key" : "hx-primary"}
        data-study={run.running ? "cancel" : "start"}
        disabled={!run.running && disabled}
        onClick={() => {
          if (run.running) run.cancel();
          else onClick();
          pulse(9);
        }}
      >
        {run.running ? (
          <>
            <Square />
            {"停止計算"} <span>{Math.round(run.progress * 100)}%</span>
          </>
        ) : (
          <>
            <Play />
            {label}
          </>
        )}
      </button>
    </div>
  );
}
function ReportProgress({ run }: { run: Runner }) {
  if (run.status === "error")
    return (
      <div className="lab-warning" role="alert">
        計算未完成，請重試。<small>{run.error}</small>
      </div>
    );
  if (run.status === "interrupted")
    return (
      <div role="status" className="lab-warning">
        已停止計算，僅顯示完成的項目。
      </div>
    );
  if (!run.running) return null;
  return (
    <div className="study-status" data-via={run.via}>
      <progress max={1} value={run.progress} aria-label="計算進度" />
      <span>
        {run.source?.type === "sweep"
          ? (frequencies[run.tones.length] ?? 2)
          : ((run.source?.type === "pair"
              ? run.trials.length
                ? "B"
                : "A"
              : families[run.trials.length]) ?? "")}
        {run.source?.type === "sweep" ? " Hz" : ""}
      </span>
    </div>
  );
}
function TaskDiagram({ run }: { run: Runner }) {
  const id = useId();
  // Real release position in millimetres. Centring test uses a fixed
  // velocity, not an invented path or a controller-specific target.
  return (
    <svg className="study-diagram" viewBox="0 0 460 220" role="img" aria-label="共同初始條件">
      <defs>
        <radialGradient id={id}>
          <stop stopColor="#284854" stopOpacity=".69" />
          <stop offset="1" stopColor="#0d1925" />
        </radialGradient>
        <radialGradient id={id + "ball"} cx=".32" cy=".24" r=".76">
          <stop stopColor="#fff7eb" />
          <stop offset=".54" stopColor="#c4d3d3" />
          <stop offset="1" stopColor="#678493" />
        </radialGradient>
      </defs>
      <g transform="translate(140 110)">
        <circle r="98" fill={"url(#" + id + ")"} stroke="#516775" />
        {[25, 50, 75].map((r) => (
          <circle key={r} r={r} fill="none" stroke="#4c6776" opacity=".65" />
        ))}
        <path d="M-111 0H113M0 -108V107" stroke="#7797a6" strokeDasharray="3 4" />
        {Array.from({ length: 72 }, (_, j) => (
          <path
            d={j % 6 ? "M0 94v4" : "M0 90v8"}
            key={j}
            stroke="#87a5b1"
            transform={"rotate(" + 5 * j + ")"}
          />
        ))}
        <path d="M-12 0H12M0 -12V12" stroke="#88ffdd" strokeWidth="2" />
        <circle r="4" fill="#66dace" />
        <g transform="translate(64 41.6)">
          <ellipse cy="7" rx="14" ry="7" fill="#000" opacity=".46" />
          <circle r="12.8" fill={"url(#" + id + "ball)"} />
          <path
            d="M15 -9l27 -16 -3 7 M42 -25l-8 -1"
            stroke="#ff9859"
            strokeWidth="2.5"
            fill="none"
          />
        </g>
        <path d="M78 43h28l26 -20h103" fill="none" stroke="#98b7c2" opacity=".7" />
      </g>
      <g fill="#a8beca" fontFamily="monospace" fontSize="13">
        <text x="20" y="102">
          −X
        </text>
        <text x="126" y="30">
          +Y
        </text>
        <text x="278" y="54">
          V₀ · mm/s
        </text>
        <text x="278" y="80" fill="#ffb887" fontSize="21">
          +25, +15
        </text>
        <text x="278" y="126">
          XY · mm
        </text>
        <text x="278" y="160" fill="#edf5f8" fontSize="21">
          +100, −65
        </text>
        <text x="278" y="191" fill="#77e7d7">
          14 s / 240 Hz
        </text>
      </g>
      {run.running && (
        <path
          d="M0 218h460"
          pathLength="1"
          stroke="#60dfcb"
          strokeWidth="3"
          strokeDasharray={run.progress + " 1"}
        />
      )}
    </svg>
  );
}
function TrialTable({
  rows,
  metric,
  select,
  index,
}: {
  rows: Trial[];
  metric: ComparisonMetric;
  select: (n: number) => void;
  index: number;
}) {
  const val = (t: Trial) =>
    metric === "work"
      ? t.energy
      : metric === "tilt"
        ? t.tilt
        : metric === "speed"
          ? Math.max(...t.series.map((s) => s.speed), 0)
          : t.rms;
  const max = Math.max(...rows.map(val), 0.00001);
  return (
    <div className="study-lines" data-lines={rows.length}>
      <div className="study-line study-head">
        <span>控制器</span>
        <span>穩定 · s</span>
        <span>RMS · mm</span>
        <span>{metric === "tilt" ? "θ · °" : metric === "speed" ? "V · m/s" : "W · J"}</span>
      </div>
      {rows.map((t, j) => (
        <button
          className="study-line"
          key={t.label}
          data-trial={j}
          aria-pressed={j === index}
          style={
            { "--mark": studyColors[j], "--frac": (val(t) / max) * 100 + "%" } as CSSProperties
          }
          onClick={() => select(j)}
        >
          <span>
            <i />
            {t.label}
          </span>
          <b data-lost={!t.finished}>
            {t.lost ? "LOST" : !t.finished ? "STOP" : numberAt(t.settled ?? undefined, 2)}
          </b>
          <b>{numberAt(t.rms, 2)}</b>
          <b>
            {numberAt(
              metric === "tilt" || metric === "speed" ? val(t) : t.energy,
              metric === "speed" ? 3 : 2,
            )}
          </b>
        </button>
      ))}
    </div>
  );
}

function TrialRoutes({
  rows,
  index,
  choose,
}: {
  rows: Trial[];
  index: number;
  choose: (n: number) => void;
}) {
  const trial = rows[index] ?? rows[0];
  const d = useMemo(
    () =>
      rows.map((t) =>
        t.series
          .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
          .map((p, i) => (i ? "L" : "M") + numberAt(p.x, 2) + " " + numberAt(-p.y, 2))
          .join(""),
      ),
    [rows],
  );
  const max = useMemo(
    () =>
      Math.max(
        133,
        ...rows.map((t) =>
          Math.max(...t.series.map((p) => Math.max(Math.abs(p.x) || 0, Math.abs(p.y) * 1.35 || 0))),
        ),
      ),
    [rows],
  );
  const extent = Math.ceil((max + 12) / 20) * 20;
  const path = d[index] ?? d[0];
  const last = trial?.series.at(-1);
  return (
    <div className="study-routes">
      <div className="study-route-title">
        <Target size={14} />
        {"球心軌跡"} <span>XY · mm</span>
      </div>
      <svg
        viewBox={[-extent, -extent * 0.78, extent * 2, extent * 1.56].join(" ")}
        className="study-route-art"
        role="img"
        aria-label="球心軌跡"
      >
        <g fill="none" stroke="#475864" strokeWidth={extent * 0.005}>
          {[20, 40, 60, 80, 100, 120].map((x) => (
            <circle key={x} r={x} opacity={x % 40 ? 0.45 : 0.88} />
          ))}
          <path d={`M${-extent} 0H${extent}M0 ${-extent}V${extent}`} strokeDasharray="3 3" />
          <circle r={4} fill="#6df3d433" stroke="#6df3d4" />
          {d.map((line, i) => (
            <path
              key={i}
              d={line}
              opacity=".32"
              stroke={studyColors[i]}
              strokeWidth={extent * 0.01}
            />
          ))}
          <path
            d={path}
            stroke={studyColors[index] ?? studyColors[0]}
            strokeWidth={extent * 0.013}
            strokeLinecap="round"
          />
        </g>
        <circle cx="100" cy="65" r="5" fill="#ffbb81" stroke="#ffd6b4" />
        {last && Number.isFinite(last.x) && Number.isFinite(last.y) && (
          <circle cx={last.x} cy={-last.y} r="4" fill={studyColors[index] ?? studyColors[0]} />
        )}
        <g fontSize={extent * 0.075} fontFamily="monospace" fill="#95afc4">
          <text x="5" y={-extent * 0.67}>
            +Y
          </text>
          <text x={extent * 0.8} y="-6">
            +X
          </text>
          <text x="98" y="-6">
            100
          </text>
        </g>
      </svg>
      <div className="study-route-keys">
        {rows.map((row, i) => (
          <button
            key={row.label}
            data-route-index={i}
            aria-pressed={index === i}
            style={{ "--mark": studyColors[i] } as CSSProperties}
            onClick={() => choose(i)}
          >
            {row.label}
          </button>
        ))}
      </div>
    </div>
  );
}

type FocusProps = {
  mode: "family" | "pair";
  choose: (m: "family" | "pair") => void;
  b: Bench;
  run: Runner;
  reference: ControllerSettings | null;
  setA: (c: ControllerSettings) => void;
  goTune: () => void;
};
export function Comparison({ b, run, reference, setA, goTune, mode, choose }: FocusProps) {
  const [view, display] = useState<"plot" | "values" | "map">("plot");
  const [metric, pick] = useState<ComparisonMetric>("error");
  const [index, highlight] = useState(0);
  const s = b.sim,
    pair = mode === "pair",
    applicable = run.source?.type === mode;
  const rows = applicable ? run.trials : [];
  const data = useMemo(() => trialSignal(rows, metric), [metric, rows]);
  const compare = s.control;
  function start() {
    if (pair && !reference) return;
    highlight(0);
    display("plot");
    run.start({
      type: mode,
      setup: studySetup(s),
      reference: pair ? (reference ?? undefined) : undefined,
    });
  }
  const chosen = rows[index] ?? rows[0];
  const lastRun = run.source?.type !== "sweep" ? run.source : undefined;
  const changed =
    applicable &&
    !!lastRun &&
    (JSON.stringify(lastRun.setup) !== JSON.stringify(studySetup(s)) ||
      (pair && JSON.stringify(reference) !== JSON.stringify(lastRun.reference)));
  return (
    <div
      className="study-grid"
      data-results={!!chosen}
      data-cut={view}
      data-compare={mode}
      data-job={run.status}
      data-via={run.via}
    >
      <aside className="lab-aside">
        <LabTitle title="對照實驗" icon={FlaskConical}>
          <LabInfo title="比較方法">
            <p>
              每組從相同的位置、速度、負載與雜訊種子開始。運算會另外建立物理世界，畫面中的平台可以繼續運作。
            </p>
            <p>
              誤差小於 4 mm、球速低於 15 mm/s，並連續維持 0.75 秒才算穩定。破折號表示尚未達標，LOST
              表示落球。
            </p>
            {pair && reference && (
              <>
                <SettingsStamp c={reference} label="A" />
                <SettingsStamp c={s.control} label="B" />
              </>
            )}
            <p>
              RMS 是球心到目標的均方根距離。W 是累積機械功，θ 和 V
              分別為最大傾角與球速。成績須連同是否落球一起看。
            </p>
          </LabInfo>
        </LabTitle>
        <Strip
          items={[
            ["family", "五種控制器"],
            ["pair", "A / B"],
          ]}
          active={mode}
          disabled={run.running}
          onChange={(v) => {
            highlight(0);
            display("plot");
            choose(v);
          }}
          name="比較對象"
        />
        <div className="study-describe">
          {chosen ? (
            <TrialRoutes rows={rows} index={index} choose={highlight} />
          ) : pair ? (
            <>
              {reference ? (
                <SettingsStamp label="A" c={reference} />
              ) : (
                <p>先記下 A 組參數，調整後再和目前的 B 組比較。</p>
              )}
              <SettingsStamp label="B" c={compare} />
            </>
          ) : (
            <>
              <p>從同一處投球，觀察哪種控制器最快讓球停在中央。</p>
              <div className="study-families">
                {families.map((name, i) => (
                  <span key={name}>
                    <i style={{ background: studyColors[i] }} />
                    {name}
                  </span>
                ))}
              </div>
            </>
          )}
          <p className="study-params">
            {s.dynamic ? "動力學" : "運動學"} · {s.geometry.payload} kg · {s.gravity} m/s²
          </p>
        </div>
        {pair && (
          <div className="lab-pair study-pair">
            <button
              className="hx-key"
              disabled={run.running}
              data-test="copy"
              onClick={() => setA({ ...s.control })}
            >
              <ArrowDownToLine />
              {reference ? "更新 A" : "記下 A"}
            </button>
            <button className="hx-key" data-test="edit" onClick={goTune}>
              調整 B<ChevronRight />
            </button>
          </div>
        )}
        {chosen && (
          <Strip
            className="study-cuts"
            name="結果檢視"
            active={view}
            onChange={display}
            items={[
              ["plot", "圖表"],
              ["values", "數值"],
              ["map", "路徑"],
            ]}
          />
        )}
        <RunStudy
          run={run}
          onClick={start}
          disabled={s.estop || (pair && !reference)}
          label={pair ? "比較 A / B" : "開始比較"}
        />
        {applicable && <ReportProgress run={run} />}
        {changed && (
          <p role="status" className="lab-warning">
            參數已變更，圖表保留上一次結果。
          </p>
        )}
      </aside>
      <section className="study-data">
        {!chosen ? (
          <div className="study-blank">
            <TaskDiagram run={run} />
            <LabTitle title="共同初始條件" label="14 s" icon={Target} />
            <p>釋放高度 80 mm。每組模擬 14 秒，球離開平台時會提前結束。</p>
          </div>
        ) : (
          <>
            <TrialRoutes rows={rows} index={index} choose={highlight} />
            <Strip
              name="比較指標"
              className="study-metric"
              items={[
                ["error", "誤差"],
                ["tilt", "傾角"],
                ["work", "機械功"],
                ["speed", "球速"],
              ]}
              active={metric}
              onChange={pick}
            />
            <div className="study-plot">
              <TracePlot
                key={metric + rows.length}
                data={data}
                label={run.running ? "RUN" : "TEST"}
              />
            </div>
            <TrialTable rows={rows} index={index} metric={metric} select={highlight} />
            <div className="study-summary">
              <i style={{ background: studyColors[index] }} />
              <span>{chosen.label}</span>
              <b>
                {chosen.settled != null
                  ? numberAt(chosen.settled, 2) + " s"
                  : chosen.lost
                    ? "落球"
                    : "未穩定"}
              </b>
              <span>
                {"最大誤差"} {numberAt(chosen.peakError, 1)} mm
              </span>
              <span>
                {"末端誤差"} {numberAt(chosen.residual, 1)} mm
              </span>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function Spectrum({ amp }: { amp: number }) {
  const path = frequencies.map((freq, j) => {
    const periods = freq * 3;
    return Array.from({ length: 69 }, (_, i) => {
      const t = i / 68;
      const theta = t * periods * 2 * Math.PI;
      return (
        (i ? "L" : "M") +
        (23 + (j + t) * 64).toFixed(2) +
        " " +
        (95 - Math.sin(theta) * 33).toFixed(2)
      );
    }).join("");
  });
  return (
    <svg className="study-diagram" viewBox="0 0 495 202" role="img" aria-label="正弦波測試頻率">
      <path stroke="#566776" d="M22 95H473" />
      {path.map((line, j) => (
        <g key={j}>
          <path d={"M" + (23 + j * 64) + " 36v112"} stroke="#55697a" strokeDasharray="2 4" />
          <path d={line} fill="none" stroke={j > 3 ? "#ff985f" : "#66e6c9"} strokeWidth="2" />
          <text
            textAnchor="middle"
            x={55 + j * 64}
            y={174}
            fontFamily="monospace"
            fontSize="15"
            fill="#a9c1d4"
          >
            {frequencies[j]}
          </text>
        </g>
      ))}
      <text x={22} y={24} fill="#b5cbdb" fontSize="14" fontFamily="monospace">
        PITCH · ±{numberAt(amp, 1)}°
      </text>
      <text x={470} textAnchor="end" y={24} fill="#b5cbdb" fontSize="14" fontFamily="monospace">
        f / Hz
      </text>
    </svg>
  );
}
export function Sweep({ b, run }: { b: Bench; run: Runner }) {
  const [mode, select] = useState<"gain" | "phase">("gain");
  const [view, display] = useState<"plot" | "values">("plot");
  const s = b.sim;
  const rows = run.tones;
  const data = useMemo(() => sweepSignal(rows, mode), [mode, rows]);
  const changed = run.source && JSON.stringify(run.source.setup) !== JSON.stringify(studySetup(s));
  const amplitude = Math.min(2, (s.geometry.tiltLimit * 180) / Math.PI);
  return (
    <div
      className="study-grid lab-sweep"
      data-results={!!rows.length}
      data-cut={view}
      data-job={run.status}
      data-via={run.via}
    >
      <aside className="lab-aside">
        <LabTitle title="頻率響應" icon={Activity}>
          <LabInfo title="掃頻方法">
            <p>
              沿 Pitch
              輸入正弦波，依序測試七個頻率。先等待至少四秒與兩個週期，再對完整週期計算基頻分量。
            </p>
            <p>
              增益是實際傾角與命令振幅比值的 20
              倍常用對數。相位為負代表輸出落後。測試包含關節、平台與伺服限制，沒有加入滾球回授。
            </p>
          </LabInfo>
        </LabTitle>
        <Strip
          items={[
            ["gain", "增益"],
            ["phase", "相位"],
          ]}
          active={mode}
          onChange={select}
          name="頻率響應"
        />
        <div className="study-describe">
          <p>平台俯仰得愈快，實際角度還能跟上多少？</p>
          <dl className="ee-data-list">
            <div>
              <dt>正弦振幅</dt>
              <dd>{numberAt(amplitude, 1)}°</dd>
            </div>
            <div>
              <dt>伺服阻尼</dt>
              <dd>{numberAt(s.control.damping, 2)}</dd>
            </div>
            <div>
              <dt>平台與負載</dt>
              <dd>{numberAt(s.geometry.mass + s.geometry.payload, 1)} kg</dd>
            </div>
            <div>
              <dt>頻率</dt>
              <dd>0.1 – 2 Hz</dd>
            </div>
          </dl>
        </div>
        {!!rows.length && (
          <Strip
            className="study-cuts"
            name="結果檢視"
            active={view}
            onChange={display}
            items={[
              ["plot", "圖表"],
              ["values", "數值"],
            ]}
          />
        )}
        <RunStudy
          run={run}
          disabled={s.estop}
          onClick={() => {
            display("plot");
            run.start({ type: "sweep", setup: studySetup(s) });
          }}
          label={rows.length ? "重新掃頻" : "開始掃頻"}
        />
        <ReportProgress run={run} />
        {changed && <p className="lab-warning">參數已變更，圖表保留上一次結果。</p>}
      </aside>
      <section className="study-data">
        {!rows.length ? (
          <div className="study-blank">
            <Spectrum amp={amplitude} />
            <LabTitle title="七段正弦波" label="0.1 → 2 Hz" icon={Timer} />
            <p>選擇增益或相位。測試只改變獨立副本的俯仰角。</p>
          </div>
        ) : (
          <>
            <div className="study-plot">
              <TracePlot
                key={mode + rows.length}
                data={data}
                label={run.running ? "RUN" : "TEST"}
              />
            </div>
            <div className="study-freq-list" data-lines={rows.length}>
              <div className="study-line study-head">
                <span>Hz</span>
                <span>dB</span>
                <span>°</span>
              </div>
              {rows.map((r) => (
                <div className="study-line" key={r.frequency} data-hz={r.frequency}>
                  <b>{r.frequency}</b>
                  <b className={mode === "gain" ? "selected" : ""}>{numberAt(r.gain, 2)}</b>
                  <b className={mode === "phase" ? "selected" : ""}>{numberAt(r.phase, 2)}</b>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
