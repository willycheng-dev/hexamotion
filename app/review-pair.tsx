import { useContext, useMemo, useState, type CSSProperties } from "react";
import { ArrowLeftRight, Eye, EyeOff, Pin, ScanLine } from "lucide-react";
import { compareStates, comparisonTrace, signedReading, type PairField } from "../lib/review-pair";
import { recordingHz } from "../lib/replay";
import { numberAt } from "../lib/signals";
import { pulse } from "../lib/render-profile";
import { selectMotor, type Engine } from "./engine-model";
import { TimePinContext, type ReplayPair } from "./review-pair-state";
import "./review-pair.css";

const fields = [
  ["length", "長度"],
  ["force", "推力"],
  ["pose", "姿態"],
] as const;
const clock = (n: number) => (n / recordingHz).toFixed(3);
const pinLabel = "以目前畫面固定 A 點";
const swapLabel = "交換 A 與 B 的時間";
const eyeLabel = "疊合 A 點的台面輪廓";

type Row = ReturnType<typeof compareStates>[number];
type Props = { b: Engine; pair: ReplayPair };
function Detail({
  b,
  pair,
  row,
  field,
  index,
}: Props & { row: Row; field: PairField; index: number }) {
  const tape = b.sim.playback;
  const trace = useMemo(() => comparisonTrace(tape, field, index), [tape, field, index]);
  const a = trace.x(pair.index) / 10;
  const z = trace.x(b.sim.replayIndex) / 10;
  return (
    <div className="ab-detail" aria-hidden="true">
      <div>
        <b>{row.name}</b>
        <strong>
          {signedReading(row.diff, row.digits)} <small>{row.unit}</small>
        </strong>
        <span>Δt {signedReading((b.sim.replayIndex - pair.index) / recordingHz, 3)} s</span>
      </div>
      <figure>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
          <rect
            x={Math.min(a, z) * 10}
            width={Math.abs(z - a) * 10}
            height={100}
            fill="#81dfec"
            fillOpacity=".075"
          />
          <path
            d={trace.path}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.45"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <i style={{ left: `calc(6px + (100% - 12px) * ${a / 100})` }}>
          <span style={{ top: trace.y(row.from) + "%" }} />
        </i>
        <i style={{ left: `calc(6px + (100% - 12px) * ${z / 100})` }}>
          <span style={{ top: trace.y(row.to) + "%" }} />
        </i>
      </figure>
    </div>
  );
}

export function ReviewStamp({ b, open }: { b: Engine; open?: () => void }) {
  const pair = useContext(TimePinContext);
  if (!pair) return null;
  return open ? (
    <button
      className="ab-access"
      type="button"
      title="比對面板"
      aria-label="比對面板"
      onClick={open}
    >
      <ArrowLeftRight size={17} />
      <span>比對</span>
    </button>
  ) : (
    <span className="ab-offset">
      Δt {signedReading((b.sim.replayIndex - pair.index) / recordingHz, 3)} s
    </span>
  );
}

export function ReviewDesk({ b, pair }: Props) {
  const [field, change] = useState<PairField>("length");
  const [axis, choose] = useState(3);
  const index = field === "pose" ? axis : b.index;
  const rows = compareStates(pair.frame, b.viewFrame, field);
  const s = b.sim;
  function act(i: number) {
    if (field === "pose") choose(i);
    else selectMotor(b, i);
    pulse(7);
  }
  return (
    <section
      className="ab-desk"
      aria-label="回放比對"
      data-field={field}
      data-anchor={pair.index}
      data-head={s.replayIndex}
      data-ghost={pair.visible}
    >
      <div className="ab-inner">
        <header>
          <ScanLine size={17} />
          <strong>雙點比對</strong>
          <span>A / B</span>
        </header>
        <div className="ab-tools">
          <button
            type="button"
            data-pair="pin"
            title={pinLabel}
            aria-label={pinLabel}
            onClick={() => {
              pair.pin(s.replayIndex);
              pulse(10);
            }}
          >
            <Pin size={15} />
            <span>固定 A</span>
            <time>
              {clock(pair.index)}
              <small> s</small>
            </time>
          </button>
          <button
            type="button"
            data-pair="swap"
            title={swapLabel}
            aria-label={swapLabel}
            onClick={() => {
              pair.swap();
              pulse(8);
            }}
          >
            <ArrowLeftRight size={17} />
          </button>
          <div className="ab-current">
            <span>B</span>
            <time>
              {clock(s.replayIndex)}
              <small> s</small>
            </time>
          </div>
          <button
            type="button"
            data-pair="eye"
            title={eyeLabel}
            aria-label={eyeLabel}
            aria-pressed={pair.outline}
            disabled={b.toggles.exploded}
            onClick={() => {
              pair.pin(pair.index, !pair.outline);
              pulse(6);
            }}
          >
            {pair.outline ? <Eye size={17} /> : <EyeOff size={17} />}
          </button>
        </div>
        <nav aria-label="比對項目">
          {fields.map(([key, label]) => (
            <button
              key={key}
              type="button"
              data-compare={key}
              aria-pressed={key === field}
              onClick={() => {
                change(key);
                pulse(6);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <Detail b={b} pair={pair} field={field} index={index} row={rows[index]} />
        <div className="ab-headers" aria-hidden="true">
          <span>{field === "pose" ? "AXIS" : "ID"}</span>
          <span>A</span>
          <span>B</span>
          <span>Δ B−A</span>
          <span />
        </div>
        <div className="ab-table">
          {rows.map((r, i) => {
            const a = numberAt(r.from, r.digits),
              z = numberAt(r.to, r.digits);
            const delta = signedReading(r.diff, r.digits);
            const style = {
              "--ab-start": 50 + Math.min(0, r.ratio * 50) + "%",
              "--ab-wide": Math.abs(r.ratio * 50) + "%",
            } as CSSProperties;
            const summary = [r.name, "A", a, "B", z, "Δ", delta, r.unit].join(" ");
            return (
              <button
                type="button"
                data-channel={i}
                data-from={r.from}
                data-to={r.to}
                data-diff={r.diff}
                key={r.name}
                title={summary}
                aria-label={summary}
                aria-pressed={i === index}
                onClick={() => act(i)}
                style={style}
              >
                <b>{r.name}</b>
                <span>{a}</span>
                <span>{z}</span>
                <strong>{delta}</strong>
                <small>{r.unit}</small>
                <em aria-hidden="true">
                  {a} → {z}
                </em>
                <i aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <footer>
          <p>固定 A，再拖曳時間尺移動 B。</p>
          <p>按住 Shift 拖曳，或用第二指移動 A。</p>
        </footer>
      </div>
    </section>
  );
}
