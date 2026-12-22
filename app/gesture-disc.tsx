import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { clamp } from "../lib/kinematics";

export type Stick = { x: number; y: number };
type Props = {
  value: Stick;
  measured: Stick;
  disabled: boolean;
  axes: readonly string[];
  onMove: (x: number, y: number) => void;
  onTwist: (height: number, yaw: number) => void;
  onCenter: () => void;
};
const ticks = Array.from({ length: 72 }, (_, i) => i);
const polar = (r: number, a: number) => [
  100 + r * Math.sin((a * Math.PI) / 180),
  100 - r * Math.cos((a * Math.PI) / 180),
];
export function GestureDisc({ value, measured, disabled, axes, onMove, onTwist, onCenter }: Props) {
  const disc = useRef<SVGSVGElement>(null);
  const pinchMark = useRef<SVGGElement>(null);
  const touches = useRef(new Map<number, Stick>()),
    pair = useRef<{ distance: number; angle: number } | null>(null);
  const tap = useRef({ time: 0, x: 0, y: 0 }),
    origin = useRef({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const target = disc.current!;
    const reset = () => {
      const captured = [...touches.current.keys()];
      touches.current.clear();
      tap.current.time = 0;
      pair.current = null;
      delete target.dataset.fingers;
      for (const id of captured) if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
    };
    function visibility() {
      if (document.hidden) reset();
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("resize", reset);
    window.addEventListener("blur", reset);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("resize", reset);
      window.removeEventListener("blur", reset);
      reset();
    };
  }, [disabled, axes]);
  const moveOne = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect(),
      range = b.width * 0.36;
    let x = (e.clientX - b.left - b.width / 2) / range,
      y = (b.top + b.height / 2 - e.clientY) / range;
    const length = Math.max(1, Math.hypot(x, y));
    onMove(x / length, y / length);
  };
  function pairGeometry() {
    const [a, b] = [...touches.current.values()];
    const distance = Math.hypot(b.x - a.x, b.y - a.y),
      angle = Math.atan2(b.y - a.y, b.x - a.x);
    // Use the dial as the reference so the two markers remain visible when
    // a finger moves beyond the rim or the pinch is deliberately off-centre.
    const radius = clamp((distance * 100) / Math.max(1, disc.current!.clientWidth), 24, 80);
    const ring = pinchMark.current!;
    ring.setAttribute("transform", "translate(100 100) rotate(" + (angle * 180) / Math.PI + ")");
    ring.children[0].setAttribute("r", String(radius));
    ring.children[1].setAttribute("d", "M" + -radius + " 0H" + radius);
    ring.children[2].setAttribute("cx", String(-radius));
    ring.children[3].setAttribute("cx", String(radius));
    return { distance, angle };
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (disabled || e.button !== 0) return;
    // A sheet or orientation change can revoke pending capture before a lost event fires.
    for (const id of touches.current.keys()) {
      if (!e.currentTarget.hasPointerCapture(id)) touches.current.delete(id);
    }
    if (touches.current.size === 0) pair.current = null;
    if (touches.current.size >= 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.dataset.fingers = String(touches.current.size);
    if (touches.current.size === 2) {
      pair.current = pairGeometry();
      tap.current.time = 0;
      return;
    }
    if (touches.current.size === 1) {
      origin.current = { x: e.clientX, y: e.clientY };
      if (e.pointerType !== "touch") moveOne(e);
    }
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (disabled || !touches.current.has(e.pointerId)) return;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.current.size > 1) {
      const next = pairGeometry(),
        prev = pair.current;
      if (prev) {
        const a = next.angle - prev.angle;
        onTwist(
          (next.distance - prev.distance) * 0.00065,
          Math.atan2(Math.sin(a), Math.cos(a)) * 0.65,
        );
      }
      pair.current = next;
    } else if (!pair.current) moveOne(e);
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    if (!touches.current.has(e.pointerId)) return;
    const multi = !!pair.current;
    const previous = touches.current.get(e.pointerId)!;
    // Preserve the distinct touch tap/double-tap behaviour inside the dead zone.
    const tapZone = Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) <= 8;
    if (
      e.type === "pointerup" &&
      (multi || !tapZone || e.pointerType !== "touch") &&
      (previous.x !== e.clientX || previous.y !== e.clientY)
    )
      move(e);
    touches.current.delete(e.pointerId);
    if (touches.current.size) e.currentTarget.dataset.fingers = String(touches.current.size);
    else delete e.currentTarget.dataset.fingers;
    if (e.type !== "pointerup") tap.current.time = 0;
    if (touches.current.size === 0) pair.current = null;
    if (e.type !== "pointerup" || disabled || multi || !tapZone) return;
    const prev = tap.current,
      now = performance.now();
    if (
      prev.time &&
      now - prev.time < 340 &&
      Math.hypot(prev.x - e.clientX, prev.y - e.clientY) < 22
    ) {
      onCenter();
      tap.current.time = 0;
    } else {
      tap.current = { time: now, x: e.clientX, y: e.clientY };
      if (e.pointerType === "touch") moveOne(e);
    }
  }
  function key(e: KeyboardEvent) {
    if (disabled) return;
    const d = e.shiftKey ? 0.2 : 0.05;
    const steps: Record<string, number[]> = {
      ArrowLeft: [-d, 0],
      ArrowRight: [d, 0],
      ArrowDown: [0, -d],
      ArrowUp: [0, d],
    };
    if (e.key === "Home") {
      e.preventDefault();
      onCenter();
    } else if (steps[e.key]) {
      e.preventDefault();
      const [x, y] = steps[e.key];
      onMove(clamp(value.x + x, -1, 1), clamp(value.y + y, -1, 1));
    }
  }
  const command = Math.max(1, Math.hypot(value.x, value.y));
  const x = 100 + (value.x * 65) / command,
    y = 100 - (value.y * 65) / command;
  const mag = Math.max(1, Math.hypot(measured.x, measured.y));
  const feedback = { x: 100 + (measured.x * 65) / mag, y: 100 - (measured.y * 65) / mag };
  return (
    <svg
      ref={disc}
      viewBox="0 0 200 200"
      className="gesture-disc"
      tabIndex={0}
      role="group"
      aria-label={axes.join("、") + "手勢控制盤，方向鍵微調，Home 歸零"}
      aria-disabled={disabled}
      onKeyDown={key}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={(e) => {
        if (e.target === e.currentTarget) up(e);
      }}
    >
      <defs>
        <radialGradient id="pad">
          <stop stopColor="#313438" />
          <stop offset=".78" stopColor="#202226" />
          <stop offset="1" stopColor="#0f1012" />
        </radialGradient>
        <linearGradient id="bezel" x2=".62" y2="1">
          <stop stopColor="#a6a9af" />
          <stop offset=".22" stopColor="#404247" />
          <stop offset=".58" stopColor="#1c1e21" />
          <stop offset="1" stopColor="#5e6166" />
        </linearGradient>
        <radialGradient id="puck" cx=".35" cy=".24" r=".85">
          <stop stopColor="#ffa975" />
          <stop offset=".54" stopColor="#ff701f" />
          <stop offset="1" stopColor="#ce4c00" />
        </radialGradient>
        <pattern id="discGrid" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="6" cy="6" r=".7" fill="#8c8e91" opacity=".45" />
        </pattern>
      </defs>
      <circle cx="100" cy="100" r="94" fill="#0d0e10" stroke="#44474b" />
      <circle cx="100" cy="100" r="91" fill="url(#bezel)" />
      <circle cx="100" cy="100" r="87" fill="url(#pad)" stroke="#111215" strokeWidth="1" />
      <circle cx="100" cy="100" r="78" fill="url(#discGrid)" stroke="#414244" />
      {ticks.map((i) => {
        const a = polar(i % 6 === 0 ? 80 : 83, i * 5),
          b = polar(86, i * 5);
        return (
          <line
            key={i}
            x1={a[0]}
            y1={a[1]}
            x2={b[0]}
            y2={b[1]}
            stroke={i % 6 === 0 ? "#c2c2c3" : "#696a6b"}
            strokeWidth={i % 6 === 0 ? 1.1 : 0.7}
          />
        );
      })}
      {[26, 51, 72].map((r) => (
        <circle
          key={r}
          cx="100"
          cy="100"
          r={r}
          fill="none"
          stroke="#5a5d62"
          strokeWidth=".75"
          strokeDasharray={r === 51 ? "2 3" : undefined}
        />
      ))}
      <path d="M21 100h158 M100 21v158" stroke="#6e6f71" strokeWidth=".7" strokeDasharray="3 3" />
      <g fill="#cbced2" fontFamily="monospace" fontSize="8" textAnchor="middle">
        <text x="100" y="38">
          {axes[1]}
        </text>
        <text x="158" y="96">
          {axes[0]}
        </text>
      </g>
      <path
        d="M28 46 A90 90 0 0 1 74 14 M126 186 A90 90 0 0 0 172 154"
        fill="none"
        stroke="#e77942"
        strokeWidth="2"
      />
      <g
        className="disc-motion"
        transform={"rotate(" + (Math.atan2(value.x, value.y) * 180) / Math.PI + " 100 100)"}
      >
        <path d="M69 17 A89 89 0 0 1 131 17" stroke="#ffb287" fill="none" strokeWidth="3" />
        <path d="M54 174 A87 87 0 0 0 146 174" stroke="#6de8d5" fill="none" strokeWidth="2" />
      </g>
      <path
        d={"M100 100H" + x + "V" + y}
        stroke="#65e3cb"
        fill="none"
        strokeWidth="1"
        strokeDasharray="2 2"
      />
      <path d={"M100 100L" + x + " " + y} stroke="#ff7831" strokeWidth="2" />
      <g transform={"translate(" + x + " " + y + ")"}>
        <circle className="disc-halo" r="22" fill="#ff98632c" stroke="#ffbc95" strokeWidth="1" />
        <circle cy="2" r="16" fill="#0a0c0d" opacity=".65" />
        <circle r="17" fill="url(#bezel)" stroke="#1b1c1e" />
        <circle r="14" fill="#141517" stroke="#ff8a4d" />
        <circle r="11.5" fill="url(#puck)" />
        <path d="M-4 0h8M0-4v8" stroke="#6b391f" strokeWidth="1.4" />
      </g>
      <g
        className="disc-feedback"
        transform={"translate(" + feedback.x + " " + feedback.y + ")"}
        fill="none"
        stroke="#8cffe7"
      >
        <circle r="20" strokeWidth="1" opacity=".52" />
        <path
          d="M-6 -19a20 20 0 0 1 12 0 M19 -6a20 20 0 0 1 0 12 M-6 19a20 20 0 0 0 12 0 M-19 -6a20 20 0 0 0 0 12"
          strokeWidth="2"
        />
      </g>
      <g ref={pinchMark} className="disc-pinch" fill="none" stroke="#8affe6" strokeWidth="2">
        <circle strokeWidth="1.5" fill="#67dfb611" />
        <path strokeDasharray="4 4" />
        <circle r="7.5" fill="#2d2f33" />
        <circle r="7.5" fill="#2d2f33" />
      </g>
    </svg>
  );
}
