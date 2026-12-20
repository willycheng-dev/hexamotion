import { useLayoutEffect, useRef, type PointerEvent } from "react";

type Contact = { el: Element; x: number; y: number };

// Pointerup can contain a new position, even with no preceding pointermove.
// Remember the last sample so release can commit it once. Never sample the
// coordinates of pointercancel or lostpointercapture (often 0,0).
export function useDragCapture(interrupt: () => void, scope?: unknown) {
  const active = useRef(new Map<number, Contact>());
  const cancel = useRef(interrupt);
  useLayoutEffect(() => {
    cancel.current = interrupt;
  });
  useLayoutEffect(() => {
    const contacts = active.current;
    function stop() {
      if (!contacts.size) return;
      const pending = Array.from(contacts);
      contacts.clear();
      cancel.current();
      for (const [id, { el }] of pending)
        if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    }
    window.addEventListener("blur", stop);
    window.addEventListener("resize", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      window.removeEventListener("blur", stop);
      window.removeEventListener("resize", stop);
      document.removeEventListener("visibilitychange", stop);
      stop();
    };
  }, [scope]);
  function start(e: PointerEvent) {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    active.current.set(e.pointerId, { el, x: e.clientX, y: e.clientY });
  }
  function track<T extends Element>(apply: (e: PointerEvent<T>) => unknown) {
    return (e: PointerEvent<T>) => {
      const prev = active.current.get(e.pointerId);
      if (prev) {
        prev.x = e.clientX;
        prev.y = e.clientY;
      }
      apply(e);
    };
  }
  function finish(e: PointerEvent) {
    const prev = active.current.get(e.pointerId);
    if (!prev) return false;
    active.current.delete(e.pointerId);
    return e.type === "pointerup" && (prev.x !== e.clientX || prev.y !== e.clientY);
  }
  return { start, track, finish };
}
