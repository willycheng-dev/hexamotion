import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { LocateFixed, MoveUp, Diamond } from "lucide-react";
import { TimePinContext } from "./review-pair-state";
import type { Bench } from "./bench";
import { recordingHz } from "../lib/replay";
import { pulse } from "../lib/render-profile";
import {
  beginSeek,
  moveSeek,
  reviewSignal,
  sampleSeek,
  speed,
  tilt,
  type RailDrag,
  type ReviewSignal,
} from "../lib/review-track";
import "./review-time.css";

const hint = "拖曳時間尺，往上拉開再左右微調。點菱形或按 P 跳到峰值。";
const compareHint = "按 A 固定參考點，按住 Shift 拖曳或用第二指調整 A。";
const clock = (frame: number, digits = 2) => (frame / recordingHz).toFixed(digits);
function format(s: ReviewSignal, value: number | null) {
  return value == null ? "—" : s.ball ? Math.round(value) + " mm/s" : value.toFixed(2) + "°";
}
function useTrace(b: Bench) {
  const frames = b.sim.playback;
  return useMemo(() => reviewSignal(frames), [frames]);
}
function seek(b: Bench, at: number) {
  const s = b.sim;
  if (!s.replaying) return;
  s.seekReplay(at / Math.max(1, s.playback.length - 1));
  b.refresh();
}

function Profile({ trace }: { trace: ReviewSignal }) {
  return (
    <svg viewBox="0 0 2000 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d={trace.shade} stroke="none" fill="currentColor" opacity=".23" />
      <path
        d={trace.stroke}
        stroke="currentColor"
        fill="none"
        vectorEffect="non-scaling-stroke"
        strokeWidth="1.3"
      />
    </svg>
  );
}

type Contact = { anchor: boolean; id: number; el: HTMLInputElement; drag: RailDrag; left: number };
export function ReviewTime({ b }: { b: Bench }) {
  const trace = useTrace(b),
    s = b.sim;
  const frame = s.replayIndex,
    last = trace.last;
  const pair = useContext(TimePinContext);
  const metric = trace.ball ? "球速" : "台面傾角";
  const hands = useRef(new Map<number, Contact>());
  const [fine, showFine] = useState(false);
  const [held, engage] = useState(false);
  const [movingA, showA] = useState(false);
  const source = movingA && pair ? pair.frame : b.viewFrame;
  const current = trace.ball ? speed(source) : tilt(source);
  const note = pair ? hint + " " + compareHint : hint;
  useEffect(() => {
    const stop = () => {
      const active = [...hands.current.values()];
      hands.current.clear();
      for (const a of active) {
        if (a.el.hasPointerCapture(a.id)) a.el.releasePointerCapture(a.id);
      }
      showFine(false);
      engage(false);
      showA(false);
    };
    window.addEventListener("blur", stop);
    window.addEventListener("resize", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      window.removeEventListener("blur", stop);
      window.removeEventListener("resize", stop);
      document.removeEventListener("visibilitychange", stop);
      stop();
    };
  }, [trace]);

  function feedback() {
    const contacts = [...hands.current.values()];
    engage(contacts.length > 0);
    showFine(contacts.some((c) => c.drag.fine));
    showA(contacts.some((c) => c.anchor));
  }
  function down(e: PointerEvent<HTMLInputElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const active = [...hands.current.values()];
    // Roles stay with their original pointer IDs even if B is lifted first.
    const anchor =
      !!pair && (e.shiftKey || (e.pointerType === "touch" && active.some((c) => !c.anchor)));
    if (active.some((c) => c.anchor === anchor) || hands.current.has(e.pointerId)) return;
    const el = e.currentTarget,
      box = el.getBoundingClientRect();
    el.focus({ preventScroll: true });
    el.setPointerCapture(e.pointerId);
    const start = anchor && pair ? pair.index : s.replayIndex;
    const drag = beginSeek(trace, start, box.width, e.clientX - box.left, e.clientY);
    hands.current.set(e.pointerId, { anchor, id: e.pointerId, el, drag, left: box.left });
    feedback();
    if (drag.pick || anchor) pulse(9);
    if (anchor && pair) {
      if (!s.paused) seek(b, s.replayIndex);
      pair.pin(sampleSeek(drag));
    } else seek(b, sampleSeek(drag));
  }
  function move(e: PointerEvent<HTMLInputElement>) {
    const a = hands.current.get(e.pointerId);
    if (!a) return;
    e.preventDefault();
    const d = moveSeek(a.drag, e.clientX - a.left, e.clientY);
    const changed = d.fine !== a.drag.fine;
    a.drag = d;
    if (changed) {
      feedback();
      pulse(5);
    }
    const t = sampleSeek(d);
    if (a.anchor) {
      if (pair && t !== pair.index) pair.pin(t);
    } else if (t !== s.replayIndex) seek(b, t);
  }
  function end(e: PointerEvent<HTMLInputElement>) {
    if (!hands.current.has(e.pointerId)) return;
    if (e.type === "pointerup") move(e);
    hands.current.delete(e.pointerId);
    feedback();
  }
  function keys(e: KeyboardEvent<HTMLInputElement>) {
    if (e.metaKey || e.altKey || e.ctrlKey || hands.current.size) return;
    if (pair && (e.key === "a" || e.key === "A")) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) {
        pair.pin(s.replayIndex);
        pulse(9);
      }
      return;
    }
    const step = e.shiftKey ? 0.125 : 1;
    const cursor = e.shiftKey ? frame : Math.round(frame);
    const actions: Record<string, number | null> = {
      ArrowRight: cursor + step,
      ArrowLeft: cursor - step,
      ArrowUp: cursor + step,
      ArrowDown: cursor - step,
      Home: 0,
      End: last,
      PageUp: frame + recordingHz,
      PageDown: frame - recordingHz,
      p: trace.peak,
      P: trace.peak,
    };
    if (!Object.hasOwn(actions, e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const at = actions[e.key];
    if (at != null) seek(b, at);
  }
  const reading = movingA && pair ? pair.index : frame;
  const digits = held || s.paused ? 3 : 2;
  const stamp = (movingA && pair ? "A " : "") + clock(reading, digits);
  const duration = clock(Math.max(0, s.playback.length - 1), digits);
  const time = stamp + " / " + duration + " s";
  const atA = pair?.index ?? 0;
  const keysList = "ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Home End P";
  const value = format(trace, current);
  return (
    <div
      className="hx-track hx-rail-time"
      title={note}
      data-fine={fine}
      data-grab={held}
      data-ref={pair?.index}
      data-pin={movingA}
      data-signal={trace.ball ? "speed" : "tilt"}
      data-index={frame}
      data-peak={trace.peak ?? undefined}
      style={
        {
          "--hx-anchor": (100 * atA) / last + "%",
          "--hx-pair-from": (100 * Math.min(frame, atA)) / last + "%",
          "--hx-pair-size": (100 * Math.abs(frame - atA)) / last + "%",
          "--hx-progress": (100 * frame) / last + "%",
          "--hx-landmark": (100 * (trace.peak ?? 0)) / last + "%",
        } as CSSProperties
      }
    >
      <header aria-hidden="true">
        <em>
          {fine ? "逐格微調" : metric} <i>{value}</i>
        </em>
        {!fine && (
          <small>
            <MoveUp size={12} />
            {held ? "上移微調" : "向上拉開微調"}
          </small>
        )}
        <b>
          {stamp}
          <span> / {duration}</span> s
        </b>
      </header>
      <section aria-hidden="true">
        <Profile trace={trace} />
        {trace.peak !== null && <i className="hx-landmark" />}
        {pair && (
          <>
            <i className="hx-interval" />
            <i className="hx-anchor" />
          </>
        )}
        <i className="hx-position" />
      </section>
      <input
        className="hx-rail-input"
        type="range"
        min={0}
        max={last}
        step={0.125}
        value={frame}
        aria-label="回看時間"
        aria-description={note}
        aria-valuetext={time + " · " + metric + " " + value}
        aria-keyshortcuts={pair ? keysList + " A" : keysList}
        disabled={s.playback.length < 2}
        onKeyDown={keys}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onClick={(e) => {
          if (e.detail > 0) e.preventDefault();
        }}
        onChange={(e) => {
          if (!hands.current.size) seek(b, Number(e.target.value));
        }}
      />
    </div>
  );
}

export function ReviewPeak({ b }: { b: Bench }) {
  const t = useTrace(b);
  if (t.peak === null) return null;
  const peak = t.peak;
  return (
    <button
      type="button"
      className="hx-peak"
      title="跳到峰值"
      aria-label={[
        "跳到峰值",
        t.ball ? "球速" : "台面傾角",
        format(t, t.value),
        clock(peak) + " s",
      ].join(" ")}
      data-peak={peak}
      data-on={Math.abs(b.sim.replayIndex - peak) < 0.06}
      onClick={() => {
        seek(b, peak);
        pulse(8);
      }}
    >
      <Diamond size={13} fill="currentColor" aria-hidden="true" />
      <strong>{t.ball ? "球速峰值" : "最大傾角"}</strong>
      <b>{format(t, t.value)}</b>
      <time>{clock(peak)} s</time>
      <LocateFixed size={17} aria-hidden="true" />
    </button>
  );
}
