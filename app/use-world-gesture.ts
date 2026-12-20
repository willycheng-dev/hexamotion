import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { MouseSpan, WorldGesture, worldKeyCommand, type SceneCommand } from "../lib/world-gesture";
import { strokePath } from "./gesture-feedback";
import type { WorldId } from "../lib/worlds/types";

// One queue per running studio. The simulation loop consumes coalesced
// commands before stepping both views. A private animation callback also
// works when the studio loop is absent, e.g. a standalone gesture preview.
export const BeforeSimulation = createContext<Set<() => void> | null>(null);

export function useWorldGesture(
  id: WorldId,
  disabled: boolean,
  stick: SceneCommand,
  onInput: (x: number, y: number) => void,
  practicePair = false,
) {
  const beforeSimulation = useContext(BeforeSimulation);
  const surface = useRef<HTMLDivElement>(null);
  const send = useRef(onInput);
  const value = useRef(stick);
  useLayoutEffect(() => {
    send.current = onInput;
  }, [onInput]);
  useLayoutEffect(() => {
    value.current = { x: stick.x, y: stick.y };
  }, [stick.x, stick.y]);
  useLayoutEffect(() => {
    const node = surface.current;
    if (node) delete node.dataset.learned;
  }, [id]);

  useLayoutEffect(() => {
    const node = surface.current;
    if (!node || disabled) return;
    const gesture = new WorldGesture(id);
    const traces = Array.from(node.querySelectorAll<SVGPathElement>(".world-gesture-path"));
    const dots = Array.from(node.querySelectorAll<SVGGElement>(".touch-probe"));
    const chord = node.querySelector<SVGLineElement>(".world-gesture-chord");
    let bounds: DOMRect | null = null;
    let frame: number | null = null;
    let fine = false;
    let mouse: MouseSpan | null = null;
    let showValuesBelow = false;
    function paint(linger = false) {
      const contacts = [...gesture.contacts.values()];
      if (contacts.length) {
        delete node!.dataset.interrupted;
        node!.dataset.dragging = String(contacts.length);
        if (contacts.some((c) => !c.tap)) node!.dataset.learned = "true";
        if (showValuesBelow) node!.dataset.readBelow = "true";
        else delete node!.dataset.readBelow;
      } else {
        delete node!.dataset.dragging;
        if (linger) return;
        node!.dataset.interrupted = "true";
      }
      for (let i = 0; i < dots.length; i++) {
        const c = contacts[i];
        dots[i].setAttribute("visibility", c ? "visible" : "hidden");
        traces[i].setAttribute("d", c ? strokePath(c.trail, c.point) : "");
        if (c) dots[i].setAttribute("transform", "translate(" + c.point.x + " " + c.point.y + ")");
      }
      if (chord) {
        chord.setAttribute("visibility", contacts.length === 2 ? "visible" : "hidden");
        if (contacts.length === 2) {
          chord.setAttribute("x1", String(contacts[0].point.x));
          chord.setAttribute("y1", String(contacts[0].point.y));
          chord.setAttribute("x2", String(contacts[1].point.x));
          chord.setAttribute("y2", String(contacts[1].point.y));
        }
      }
    }
    function publish(next: SceneCommand) {
      if (next.x === value.current.x && next.y === value.current.y) return;
      value.current = next;
      send.current(next.x, next.y);
    }
    function unschedule() {
      if (frame === null) return;
      cancelAnimationFrame(frame);
      frame = null;
      beforeSimulation?.delete(applyPending);
    }
    function flush() {
      unschedule();
      if (bounds) publish(gesture.sample(value.current, bounds, fine));
    }
    function applyPending() {
      if (frame === null) return;
      flush();
      paint();
    }
    function schedule() {
      if (frame !== null) return;
      frame = requestAnimationFrame(applyPending);
      beforeSimulation?.add(applyPending);
    }
    function point(e: PointerEvent) {
      return { x: e.clientX - bounds!.left, y: e.clientY - bounds!.top };
    }
    function engage(span: MouseSpan, time: number) {
      gesture.clear();
      const [a, b] = span.project(span.origin);
      gesture.begin(span.pointer, a, time);
      gesture.begin(MouseSpan.partner, b, time);
    }
    function advance(e: PointerEvent) {
      const p = point(e);
      if (!mouse) return gesture.move(e.pointerId, p);
      if (gesture.contacts.size === 1) {
        // Preserve a normal left double-click to reset in the two-finger lesson.
        if (Math.hypot(p.x - mouse.origin.x, p.y - mouse.origin.y) < 2) return false;
        engage(mouse, e.timeStamp);
      }
      const [a, b] = mouse.project(p);
      const first = gesture.move(mouse.pointer, a);
      const second = gesture.move(MouseSpan.partner, b);
      return first || second;
    }
    function context(e: MouseEvent) {
      if (!(e.target as Element)?.closest("button,a")) e.preventDefault();
    }
    function down(e: PointerEvent) {
      const right = e.pointerType === "mouse" && e.button === 2;
      const pair = right || (practicePair && e.pointerType === "mouse");
      if (
        (e.button !== 0 && !right) ||
        mouse ||
        (pair && gesture.contacts.size) ||
        gesture.contacts.size >= 2 ||
        (e.target as Element)?.closest("button,a")
      )
        return;
      if (!gesture.contacts.size) {
        bounds = node!.getBoundingClientRect();
        showValuesBelow = e.clientY - bounds.top < Math.min(72, bounds.height * 0.4);
      } else flush();
      if (!gesture.begin(e.pointerId, point(e), e.timeStamp)) return;
      if (pair) {
        mouse = new MouseSpan(e.pointerId, point(e), id, bounds!);
        if (right) engage(mouse, e.timeStamp);
      }
      fine = e.shiftKey;
      e.preventDefault();
      node!.setPointerCapture(e.pointerId);
      node!.focus({ preventScroll: true });
      paint();
    }
    function move(e: PointerEvent) {
      if (!bounds || !gesture.contacts.has(e.pointerId)) return;
      fine = e.shiftKey;
      let moved = false;
      for (const sample of e.getCoalescedEvents?.() ?? []) if (advance(sample)) moved = true;
      if (advance(e) || moved) schedule();
    }
    function end(e: PointerEvent) {
      if (!bounds || !gesture.contacts.has(e.pointerId)) return;
      const cancelled = e.type !== "pointerup";
      if (cancelled) unschedule();
      else {
        fine = e.shiftKey;
        advance(e);
        flush();
      }
      if (mouse) {
        if (gesture.contacts.has(MouseSpan.partner))
          gesture.end(MouseSpan.partner, e.timeStamp, e.pointerType, true);
        mouse = null;
      }
      const reset = gesture.end(e.pointerId, e.timeStamp, e.pointerType, cancelled);
      if (node!.hasPointerCapture(e.pointerId)) node!.releasePointerCapture(e.pointerId);
      if (reset) {
        delete node!.dataset.learned;
        publish({ x: 0, y: 0 });
      }
      if (!gesture.contacts.size) bounds = null;
      paint(!cancelled);
    }
    function cancel() {
      const captured = mouse ? [mouse.pointer] : [...gesture.contacts.keys()];
      mouse = null;
      gesture.clear();
      bounds = null;
      unschedule();
      for (const pointer of captured)
        if (node!.hasPointerCapture(pointer)) node!.releasePointerCapture(pointer);
      paint();
    }
    function visibility() {
      if (document.hidden) cancel();
    }
    function key(e: KeyboardEvent) {
      if (e.target !== node || e.ctrlKey || e.altKey || e.metaKey) return;
      const next = worldKeyCommand(id, value.current, e.key, e.shiftKey);
      if (!next) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Home") {
        cancel();
        delete node!.dataset.learned;
      }
      publish(next);
    }
    node.addEventListener("contextmenu", context);
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", end);
    node.addEventListener("pointercancel", end);
    node.addEventListener("lostpointercapture", end);
    node.addEventListener("keydown", key);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancel();
      delete node.dataset.readBelow;
      node.removeEventListener("contextmenu", context);
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", end);
      node.removeEventListener("pointercancel", end);
      node.removeEventListener("lostpointercapture", end);
      node.removeEventListener("keydown", key);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("resize", cancel);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [id, disabled, practicePair, beforeSimulation]);
  return surface;
}
