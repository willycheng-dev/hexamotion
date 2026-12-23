import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowLeftRight,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  Clock3,
  Crosshair,
  Expand,
  FileSpreadsheet,
  ImageDown,
  Minimize,
  Radio,
  SlidersHorizontal,
} from "lucide-react";
import { drawPlot, saveScope, type GraphScale } from "../lib/plot";
import {
  axisKeys,
  axisNames,
  legs,
  numberAt,
  signal,
  signalWindow,
  seriesCSV,
  type Channel,
  type Signal,
} from "../lib/signals";
import { cropTrace, type TimeBase } from "../lib/trace-window";
import { useScopeHands } from "./scope-hands";
import { pulse } from "../lib/render-profile";
import { Flyout } from "./console-elements";
import type { Bench } from "./bench";
import { saveBlob } from "./save-blob";

const drawDigits = (u: string) => (u === "m/s" || u === "°" ? 3 : 2);
const at = (n: number, u: string) => numberAt(n, u === "s" ? 3 : 2);
export function TracePlot({
  data,
  period,
  children,
  expanded,
  expand,
  timeBase,
  empty = "尚無量測資料",
  label,
  errors = true,
}: {
  data: Signal;
  period?: number;
  children?: ReactNode;
  expanded?: boolean;
  expand?: () => void;
  timeBase?: TimeBase;
  empty?: string;
  label: string;
  errors?: boolean;
}) {
  const [hidden, hide] = useState<number[]>([]);
  const [failed, failure] = useState(false);
  const [dim, setDim] = useState({ w: 0, h: 0, d: 1 });
  const canvas = useRef<HTMLCanvasElement>(null);
  const scale = useRef<GraphScale | null>(null);
  const { held, hover, measure, selectPeriod, choose, props, pinching } = useScopeHands(
    canvas,
    scale,
    data,
    timeBase,
  );
  const sig = held ? cropTrace(held) : data,
    rows = sig.samples,
    n = rows.length;
  const all = held?.source.samples ?? rows;
  const cursor = held?.cursor ?? null;
  const seconds = held?.rate ? held.steps / held.rate : n < all.length ? undefined : period;
  const opts = {
    signal: sig,
    cursor,
    period: seconds,
    empty,
    hover,
    hidden,
    window: held ? { rows: all, first: held.first } : undefined,
  };
  const focusIndex = sig.names.findIndex((_, i) => !hidden.includes(i));
  const a = cursor ? all[cursor.a] : null,
    b = cursor ? all[cursor.b] : null;
  const digits = drawDigits(sig.unit);
  const focus = cursor
    ? all[cursor[cursor.active]]
    : hover != null
      ? (rows[hover] ?? rows.at(-1))
      : rows.at(-1);
  const describe = (j: number, row = focus) => numberAt(row?.values[j], digits);
  const summary =
    cursor && a && b
      ? "A " +
        at(a.t, sig.xUnit) +
        " " +
        sig.xUnit +
        " · B " +
        at(b.t, sig.xUnit) +
        " " +
        sig.xUnit +
        " · Δ " +
        numberAt(b.values[focusIndex] - a.values[focusIndex], digits) +
        " " +
        sig.unit
      : sig.names[focusIndex] + " " + describe(focusIndex) + " " + sig.unit;
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    function resize() {
      const w = el!.clientWidth,
        h = el!.clientHeight,
        d = Math.min(2, devicePixelRatio || 1);
      setDim((o) => (o.w === w && o.h === h && o.d === d ? o : { w, h, d }));
    }
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const c = canvas.current,
      g = c?.getContext("2d");
    if (!g || !c || dim.w < 20 || dim.h < 20) return;
    const { w, h, d } = dim;
    if (c.width !== Math.round(d * w) || c.height !== Math.round(d * h)) {
      c.width = Math.round(d * w);
      c.height = Math.round(d * h);
    }
    g.setTransform(d, 0, 0, d, 0, 0);
    scale.current = drawPlot(g, w, h, opts);
  });
  function hideLine(j: number) {
    pulse(5);
    if (hidden.includes(j)) hide(hidden.filter((v) => v !== j));
    else if (hidden.length === sig.names.length - 1) hide([]);
    else hide([...hidden, j]);
  }
  const png = async () => {
    try {
      failure(false);
      saveBlob("HEXAMOTION-" + sig.key.replace(/\s*[/·]\s*/g, "-") + ".png", await saveScope(opts));
    } catch {
      failure(true);
    }
  };
  const file = () =>
    saveBlob(
      "HEXAMOTION-signals.csv",
      new Blob([seriesCSV(sig)], { type: "text/csv;charset=utf-8" }),
    );
  return (
    <div
      className="scope"
      data-held={!!cursor}
      data-signals={sig.names.length}
      data-samples={n}
      data-first={held?.first}
      data-intervals={held?.steps}
      data-archive={all.length}
    >
      <div className="scope-mast">
        {children ?? (
          <strong className="scope-tag">
            <Activity size={16} />
            {sig.key}
            <small>{sig.unit}</small>
          </strong>
        )}
        <div className="scope-live" title={label}>
          {held && n < all.length && seconds ? numberAt(seconds, 1) + " s" : held ? "HOLD" : label}
        </div>
        <button
          className="scope-freeze"
          disabled={!n}
          aria-pressed={!!cursor}
          title={held ? "繼續更新圖表" : "凍結並量測"}
          aria-label={held ? "繼續更新圖表" : "凍結並量測"}
          onClick={measure}
        >
          {held ? <Radio size={17} /> : <Crosshair size={17} />}
          <span>{held ? "追蹤" : "量測"}</span>
        </button>
        <Flyout
          name="hx-fly scope-config"
          className="scope-config-key"
          title="圖表設定與匯出"
          trigger={<SlidersHorizontal size={16} />}
        >
          {(close) => (
            <>
              <div className="scope-settings" data-timed={!!timeBase} data-count={sig.names.length}>
                {timeBase && (
                  <div className="scope-time">
                    <div className="console-caption">
                      <Clock3 size={14} />
                      時間範圍
                      <b>{held && seconds ? numberAt(seconds, 2) + " s" : "30 Hz"}</b>
                    </div>
                    <div className="sensor-switch" role="group" aria-label="時間範圍">
                      {[2, 5, 10, 15, 30].map((t) => (
                        <button
                          type="button"
                          key={t}
                          data-seconds={t}
                          aria-pressed={seconds === t}
                          onClick={() => selectPeriod(t)}
                        >
                          {t} s
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <section className="scope-lines" aria-label="顯示曲線">
                  <div className="console-caption">
                    顯示曲線
                    <b>
                      {cursor ? cursor.active.toUpperCase() : label} ·{" "}
                      {sig.names.length - hidden.length} / {sig.names.length}
                    </b>
                  </div>
                  <div className="scope-config-lines">
                    {sig.names.map((name, j) => (
                      <button
                        type="button"
                        aria-pressed={!hidden.includes(j)}
                        onClick={() => hideLine(j)}
                        key={name}
                      >
                        <i style={{ background: sig.color[j] }} />
                        <span>{name}</span>
                        <small>
                          {describe(j)} {sig.unit}
                        </small>
                        {!hidden.includes(j) && <Check size={14} />}
                      </button>
                    ))}
                  </div>
                </section>
                <div className="hx-fly-pair scope-files">
                  <button
                    disabled={!n}
                    data-save="scope"
                    onClick={() => {
                      void png();
                      close();
                    }}
                  >
                    <ImageDown />
                    圖表 PNG
                  </button>
                  <button
                    disabled={!n}
                    data-save="values"
                    onClick={() => {
                      file();
                      close();
                    }}
                  >
                    <FileSpreadsheet />
                    數據 CSV
                  </button>
                </div>
                <div className="scope-explain">
                  <p className="scope-intro">拖曳量測，雙指平移或縮放。點 A、B 找回游標。</p>
                  <small className="scope-quick">拖曳量測 · 雙指縮放 · 點 A 或 B 定位</small>
                  <p className="scope-keys">
                    方向鍵移動或切換游標，按 ＋、－ 縮放。凍結圖表不會暫停模擬。
                  </p>
                  {timeBase?.tracking && (
                    <p className="scope-note">
                      目標線來自自動控制或關卡。沒有目標的時段僅顯示球位。
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </Flyout>
        {expand && (
          <button
            className="scope-size"
            aria-label={expanded ? "還原圖表" : "放大圖表"}
            title={expanded ? "還原圖表" : "放大圖表"}
            onClick={expand}
          >
            {expanded ? <Minimize size={16} /> : <Expand size={16} />}
          </button>
        )}
      </div>
      <div className="scope-plot">
        <canvas
          ref={canvas}
          role="slider"
          aria-label={"量測游標" + " · " + sig.key}
          aria-valuemin={0}
          aria-valuemax={Math.max(all.length - 1, 0)}
          aria-valuenow={cursor?.[cursor.active] ?? Math.max(0, n - 1)}
          aria-valuetext={summary}
          tabIndex={0}
          {...props}
        />
        {pinching && held && (
          <span className="scope-loupe">
            {seconds
              ? numberAt(seconds, 2) + " s"
              : at(rows[n - 1].t - rows[0].t, sig.xUnit) + " " + sig.xUnit}
          </span>
        )}
        {failed && errors && (
          <button className="scope-error" onClick={() => failure(false)}>
            無法匯出圖片
          </button>
        )}
      </div>
      {cursor && a && b ? (
        <div className="scope-mapping">
          {(["a", "b"] as const).map((k, j) => {
            const row = j ? b : a;
            return (
              <button
                key={k}
                onClick={() => choose(k)}
                data-out={
                  held && row.t < rows[0].t
                    ? "left"
                    : held && row.t > rows[n - 1].t
                      ? "right"
                      : undefined
                }
                aria-pressed={cursor.active === k}
                data-mark={k}
              >
                <i>{k.toUpperCase()}</i>
                <span>
                  {at(row.t, sig.xUnit)}
                  <em>{sig.xUnit}</em>
                </span>
                <b>
                  {describe(focusIndex, row)}
                  <em>{sig.unit}</em>
                </b>
              </button>
            );
          })}
          <div data-mark="delta">
            <i>Δ</i>
            <span>
              {at(b.t - a.t, sig.xUnit)}
              <em>{sig.xUnit}</em>
            </span>
            <b>
              {numberAt(b.values[focusIndex] - a.values[focusIndex], digits)}
              <em>{sig.unit}</em>
            </b>
          </div>
        </div>
      ) : (
        <div className="scope-legend">
          {sig.names.map((name, j) => (
            <button
              type="button"
              onClick={() => hideLine(j)}
              key={name}
              aria-pressed={!hidden.includes(j)}
              title={name + " · " + describe(j) + " " + sig.unit}
            >
              <i style={{ background: sig.color[j] }} />
              <span>{name}</span>
              <b>{describe(j)}</b>
              <em>{sig.unit}</em>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const channels: [Channel, string][] = [
  ...axisKeys.map((key, i) => [key, axisNames[i]] as [Channel, string]),
  ["ball", "球心 X / Y"],
  ["speed", "球速"],
  ["trackX", "追蹤 X"],
  ["trackY", "追蹤 Y"],
  ["length", "單腿長度"],
  ["force", "單腿推力"],
  ["travel", "六腿長度"],
  ["load", "六腿推力"],
  ["error", "六腿誤差"],
  ["work", "機械功"],
];
export function Oscilloscope({
  b,
  index,
  expanded,
  expand,
  channel: linked,
  onChannel,
}: {
  b: Pick<Bench, "sim" | "onSelect">;
  index: number;
  expanded?: boolean;
  expand?: () => void;
  channel?: Channel;
  onChannel?: (v: Channel) => void;
}) {
  const s = b.sim;
  const [local, setChannel] = useState<Channel>("pitch");
  const channel = linked ?? local,
    tune = onChannel ?? setChannel;
  const [period, setPeriod] = useState(5);
  const motor = channel === "length" || channel === "force";
  const data = signal(signalWindow(s, period), channel, index);
  return (
    <TracePlot
      key={channel + "-" + (motor ? index : "") + "-" + s.replaying}
      data={data}
      period={period}
      label={s.replaying ? "REPLAY" : s.paused ? "PAUSE" : "LIVE"}
      expand={expand}
      expanded={expanded}
      timeBase={{
        period,
        setPeriod,
        history: () => signal(signalWindow(s, 30), channel, index),
        tracking: channel === "trackX" || channel === "trackY",
      }}
    >
      <Flyout
        className="scope-channel"
        title="示波器通道"
        name="hx-fly scope-source"
        placement="start"
        trigger={
          <>
            <ChartNoAxesCombined size={16} />
            <span>{data.key}</span>
            <em>{data.unit}</em>
            <ChevronDown size={13} />
          </>
        }
      >
        {(close) => (
          <>
            <div className="console-caption">平台六自由度</div>
            <div className="hx-fly-pair">
              {channels.map(([key, title], i) => (
                <button
                  key={key}
                  data-channel={key}
                  aria-pressed={key === channel}
                  onClick={() => {
                    tune(key);
                    close();
                  }}
                >
                  {i < 6 ? <Activity /> : i < 10 ? <Crosshair /> : <ArrowLeftRight />}
                  {title}
                </button>
              ))}
            </div>
            <div className="console-caption">單腿量測對象</div>
            <div className="sensor-switch">
              {legs.map((name, j) => (
                <button
                  key={j}
                  data-probe={j}
                  aria-pressed={index === j}
                  onClick={() => {
                    b.onSelect(j);
                    if (!motor) tune("length");
                    close();
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </>
        )}
      </Flyout>
    </TracePlot>
  );
}
