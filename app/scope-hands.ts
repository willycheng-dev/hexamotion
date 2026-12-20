import { useDragCapture } from "./drag-capture";
import { useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { clamp } from "../lib/kinematics";
import { nearest, type Signal } from "../lib/signals";
import {
  focusMark,
  freezeTrace,
  tracePeriod,
  zoomTrace,
  type TraceWindow,
  type TimeBase,
} from "../lib/trace-window";
import type { GraphScale } from "../lib/plot";
import { pulse } from "../lib/render-profile";

type CanvasEvent = PointerEvent<HTMLCanvasElement>;
type Point = { x: number; y: number };
type Drag = { id: number; initial: TraceWindow; base: TraceWindow };
type Zoom = { initial: TraceWindow; pivot: number; distance: number };

export function useScopeHands(
  canvas: RefObject<HTMLCanvasElement | null>,
  scale: RefObject<GraphScale | null>,
  data: Signal,
  time?: TimeBase,
) {
  const [held, hold] = useState<TraceWindow | null>(null);
  const [hover, inspect] = useState<number | undefined>();
  const [pinching, setPinch] = useState(false);
  const drag = useRef<Drag | null>(null);
  const pinch = useRef<Zoom | null>(null);
  const fingers = useRef(new Map<number, Point>());
  const noDoubleBefore = useRef(0);
  const n = held?.source.samples.length ?? data.samples.length;
  function finish() {
    fingers.current.clear();
    drag.current = null;
    pinch.current = null;
    setPinch(false);
  }
  const input = useDragCapture(finish);
  function reset() {
    finish();
    hold(null);
    inspect(undefined);
  }
  function measure() {
    if (held) reset();
    else if (n) {
      hold(freezeTrace(data, time));
      inspect(undefined);
    }
    pulse(8);
  }
  function selectPeriod(value: number) {
    finish();
    if (held) hold(tracePeriod(held, value));
    time?.setPeriod(value);
    inspect(undefined);
    pulse(5);
  }
  function choose(key: "a" | "b") {
    if (held) hold(focusMark(held, key));
    canvas.current?.focus({ preventScroll: true });
  }
  function position(clientX: number) {
    const view = scale.current,
      el = canvas.current;
    if (!view || !el) return 0;
    return clamp(
      (clientX - el.getBoundingClientRect().left - view.left) / (view.right - view.left),
      0,
      1,
    );
  }
  function nearestIndex(clientX: number, h: TraceWindow | null) {
    const view = scale.current;
    const rows = h?.source.samples ?? data.samples;
    if (!rows.length || !view) return 0;
    return nearest(rows, view.start + position(clientX) * (view.end - view.start));
  }
  function spread() {
    const [a, b] = fingers.current.values();
    const pivot = position((a.x + b.x) / 2);
    return { pivot, distance: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) };
  }
  function down(e: CanvasEvent) {
    if (!n || e.button || pinch.current) return;
    const id = e.pointerId;
    if (drag.current) {
      if (e.pointerType !== "touch" || fingers.current.size !== 1 || drag.current.id === id) return;
      e.preventDefault();
      input.start(e);
      fingers.current.set(id, { x: e.clientX, y: e.clientY });
      // Undo the first touch's provisional marker movement. The original
      // measurement is independent of both finger positions.
      const initial = drag.current.initial;
      drag.current = null;
      pinch.current = { initial, ...spread() };
      setPinch(true);
      hold(initial);
      pulse(9);
      return;
    }
    if (!e.isPrimary || fingers.current.size) return;
    e.preventDefault();
    input.start(e);
    if (e.pointerType === "touch") fingers.current.set(id, { x: e.clientX, y: e.clientY });
    const h = held ?? freezeTrace(data, time),
      i = nearestIndex(e.clientX, h);
    const key = !held ? "a" : Math.abs(i - h.cursor.a) < Math.abs(i - h.cursor.b) ? "a" : "b";
    const base = focusMark(h, key, i);
    if (!held && Math.abs(base.cursor.b - i) < 3)
      base.cursor.b = i + 3 < h.source.samples.length ? i + 3 : Math.max(h.first, i - 3);
    drag.current = { id, base, initial: h };
    hold(base);
    inspect(undefined);
    pulse(7);
  }
  function move(e: CanvasEvent) {
    if (fingers.current.has(e.pointerId)) {
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.current && fingers.current.size === 2) {
        const { initial, pivot, distance } = pinch.current;
        const now = spread();
        const frame = zoomTrace(
          initial,
          (initial.steps * distance) / now.distance,
          pivot,
          now.pivot,
        );
        hold((v) => (v?.steps === frame.steps && v.first === frame.first ? v : frame));
        return;
      }
    }
    const hand = drag.current;
    if (hand && hand.id === e.pointerId) {
      const { base } = hand;
      hold(focusMark(base, base.cursor.active, nearestIndex(e.clientX, base)));
    } else if (e.pointerType === "mouse" && !held) {
      const i = nearestIndex(e.clientX, null);
      if (i !== hover) inspect(i);
    }
  }
  function end(e: CanvasEvent) {
    if (input.finish(e) && (drag.current?.id === e.pointerId || fingers.current.has(e.pointerId)))
      move(e);
    if (drag.current?.id === e.pointerId) drag.current = null;
    if (!fingers.current.delete(e.pointerId)) return;
    if (pinch.current) {
      // The remaining finger must not move a cursor or generate a double tap.
      noDoubleBefore.current = performance.now() + 520;
      if (!fingers.current.size) {
        pinch.current = null;
        setPinch(false);
      }
    }
  }
  function key(e: KeyboardEvent<HTMLCanvasElement>) {
    if (!n || e.altKey || e.ctrlKey || e.metaKey) return;
    if (
      ![
        "ArrowRight",
        "ArrowLeft",
        "ArrowUp",
        "ArrowDown",
        "Escape",
        "Enter",
        "Home",
        "End",
        "+",
        "=",
        "-",
      ].includes(e.key)
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      reset();
      return;
    }
    if (e.key === "Enter") {
      measure();
      return;
    }
    if (fingers.current.size) return;
    const h = held ?? freezeTrace(data, time);
    const cursor = h.cursor,
      marker = cursor.active;
    if (e.key === "+" || e.key === "=" || e.key === "-") {
      const pivot = clamp((cursor[marker] - h.first) / Math.max(1, h.steps), 0, 1);
      hold(zoomTrace(h, h.steps * (e.key === "-" ? 2 : 0.5), pivot, pivot));
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      hold(focusMark(h, marker === "a" ? "b" : "a"));
    } else {
      const index =
        e.key === "End"
          ? n - 1
          : e.key === "Home"
            ? 0
            : cursor[marker] + (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 10 : 1);
      hold(focusMark(h, marker, index));
    }
    inspect(undefined);
  }
  const props = {
    onKeyDown: key,
    onPointerDown: down,
    onPointerMove: input.track(move),
    onPointerLeave: () => inspect(undefined),
    onPointerUp: end,
    onLostPointerCapture: end,
    onPointerCancel: end,
    onDoubleClick: () => {
      if (performance.now() > noDoubleBefore.current) reset();
    },
  };
  return { held, hover, measure, selectPeriod, choose, props, pinching };
}
