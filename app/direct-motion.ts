import { useLayoutEffect, useRef, type RefObject } from "react";

export const minimalMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Velocity is measured over a short trailing interval. Holding still before release
// must not act like a flick, even if the OS sends no pointermove during the hold.
export class DragSpeed {
  private samples: { t: number; p: number }[] = [];
  add(t: number, p: number) {
    const a = this.samples;
    a.push({ t, p });
    while (a.length > 1 && t - a[0].t > 95) a.shift();
    const dt = t - a[0].t;
    return dt < 5 ? 0 : Math.max(-2500, Math.min(2500, (1000 * (p - a[0].p)) / dt));
  }
}

// Critically damped release with the velocity of the actual hand. Tracking itself
// never goes through the spring. The current position is available for re-grabbing.
export class Release {
  private frame = 0;
  position = 0;
  constructor(private readonly paint: (p: number) => void) {}
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
  set(position: number) {
    this.position = position;
    this.paint(position);
  }
  to(target: number, velocity = 0, finish?: () => void, rate = 34) {
    this.stop();
    const offset = this.position - target;
    const start = performance.now();
    const coefficient = velocity + rate * offset;
    const settle = () => {
      this.frame = 0;
      this.set(target);
      finish?.();
    };
    if (minimalMotion() || Math.abs(offset) < 0.4) {
      settle();
      return;
    }
    const tick = (now: number) => {
      const t = Math.max(0, now - start) / 1000;
      const remaining = (offset + coefficient * t) * Math.exp(-rate * t);
      if (t >= 0.3 || Math.abs(remaining) < 0.45 || Math.sign(remaining) !== Math.sign(offset)) {
        settle();
        return;
      }
      this.set(target + remaining);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }
}

// Uses the existing native <dialog> for focus, Escape and inert background. The
// same routed sheet can change from bottom to side while a finger is still down.
export function useSheetPull(
  ref: RefObject<HTMLDialogElement | null>,
  compact: boolean,
  close: () => void,
) {
  const done = useRef(close);
  const dismiss = useRef(close);
  useLayoutEffect(() => {
    done.current = close;
  });
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const header = dialog.querySelector<HTMLElement>(".sheet-heading")!;
    let sideways = compact && matchMedia("(orientation:landscape)").matches;
    let axis = sideways ? "x" : "y";
    let travel = axis === "x" ? dialog.offsetWidth : dialog.offsetHeight;
    let hand: {
      id: number;
      x: number;
      y: number;
      start: number;
      speed: DragSpeed;
      locked: boolean;
    } | null = null;
    let closing = false;
    const spring = new Release((p) => {
      const ratio = Math.min(1, Math.max(0, p / Math.max(1, travel)));
      dialog.style.transform =
        p === 0
          ? ""
          : axis === "x"
            ? "translate3d(" + p + "px,0,0)"
            : "translate3d(0," + p + "px,0)";
      dialog.style.setProperty("--sheet-opacity", String(1 - ratio));
      if (!compact) dialog.style.opacity = String(1 - Math.min(1, Math.abs(p) / 20));
    });
    const end = () => {
      if (closing) done.current();
    };
    function hide(speed = 0) {
      if (closing) return;
      closing = true;
      dialog.dataset.pull = "closing";
      const target = compact ? travel + 16 : 18;
      spring.to(target, Math.max(0, speed), end, compact ? 37 : 46);
    }
    dismiss.current = () => hide();
    function settle() {
      closing = false;
      delete dialog.dataset.pull;
      spring.to(0);
    }
    function down(e: PointerEvent) {
      if (
        !compact ||
        !e.isPrimary ||
        e.button !== 0 ||
        hand ||
        (e.target as Element).closest("button,a,input")
      )
        return;
      e.preventDefault();
      spring.stop();
      closing = false;
      hand = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        start: spring.position,
        speed: new DragSpeed(),
        locked: spring.position > 1,
      };
      hand.speed.add(e.timeStamp, spring.position);
      header.setPointerCapture(e.pointerId);
      dialog.dataset.pull = "holding";
    }
    function track(e: PointerEvent) {
      if (e.pointerId !== hand?.id) return 0;
      const dx = e.clientX - hand.x,
        dy = e.clientY - hand.y;
      if (!hand.locked) {
        if (Math.hypot(dx, dy) < 3) return 0;
        // A side sheet also accepts the original down-swipe from its title.
        axis = sideways && Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        travel = axis === "x" ? dialog.offsetWidth : dialog.offsetHeight;
        hand.locked = true;
      }
      const d = hand.start + (axis === "x" ? dx : dy);
      const position = d < 0 ? -Math.min(12, -d * 0.14) : Math.min(d, travel);
      spring.set(position);
      return hand.speed.add(e.timeStamp, position);
    }
    function release(e: PointerEvent) {
      if (e.pointerId !== hand?.id) return;
      const speed = e.type === "pointerup" ? track(e) : 0;
      const offset = spring.position;
      hand = null;
      if (
        e.type === "pointerup" &&
        speed > -460 &&
        (offset >= Math.min(56, travel * 0.2) || (offset > 14 && speed > 520))
      )
        hide(speed);
      else settle();
    }
    function interrupt() {
      if (hand && header.hasPointerCapture(hand.id)) header.releasePointerCapture(hand.id);
      hand = null;
      spring.stop();
      sideways = compact && matchMedia("(orientation:landscape)").matches;
      axis = sideways ? "x" : "y";
      travel = axis === "x" ? dialog.offsetWidth : dialog.offsetHeight;
      if (closing) {
        end();
        return;
      }
      delete dialog.dataset.pull;
      spring.set(0);
    }
    header.addEventListener("pointerdown", down);
    header.addEventListener("pointermove", track);
    header.addEventListener("pointerup", release);
    header.addEventListener("lostpointercapture", release);
    header.addEventListener("pointercancel", release);
    window.addEventListener("blur", interrupt);
    window.addEventListener("resize", interrupt);
    if (!minimalMotion()) {
      spring.set(compact ? Math.min(travel * 0.22, 94) : 15);
      spring.to(0, 0, undefined, 38);
    }
    return () => {
      spring.stop();
      header.removeEventListener("pointerdown", down);
      header.removeEventListener("pointermove", track);
      header.removeEventListener("pointerup", release);
      header.removeEventListener("lostpointercapture", release);
      header.removeEventListener("pointercancel", release);
      window.removeEventListener("blur", interrupt);
      window.removeEventListener("resize", interrupt);
      dialog.style.removeProperty("opacity");
      dialog.style.removeProperty("transform");
      dialog.style.removeProperty("--sheet-opacity");
      delete dialog.dataset.pull;
    };
  }, [ref, compact]);
  return () => dismiss.current();
}
