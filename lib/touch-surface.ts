import { attachToolLabels } from "./tool-labels";

type Contact = { x: number; y: number; until: number };

// The CSS marker follows the rendered control, including SVG parts and dialog contents.
function isTouchControl(target: EventTarget | null, root: HTMLElement) {
  return (
    target instanceof Element &&
    (root.contains(target) ||
      target.closest(".lab-dialog, .lab-select-menu,.console-fly,.director-portal,.gx-recovery") !==
        null) &&
    getComputedStyle(target).getPropertyValue("--hex-touch-control").trim() === "1"
  );
}

// Retain only live pointers. Deliver cancellation to the owner, including
// a captured slider or repeating step key, before a recovery modal takes focus.
const pointers = new Map<number, PointerEvent>();
export function cancelLivePointers() {
  for (const [pointerId, event] of pointers) {
    const node = event.target;
    if (!(node instanceof Element) || !node.isConnected) continue;
    node.dispatchEvent(
      new PointerEvent("pointercancel", {
        bubbles: true,
        composed: true,
        pointerId,
        isPrimary: event.isPrimary,
        clientX: event.clientX,
        clientY: event.clientY,
        pointerType: event.pointerType,
      }),
    );
    if (node.hasPointerCapture(pointerId)) node.releasePointerCapture(pointerId);
  }
  pointers.clear();
}

export function attachTouchGuards(root: HTMLElement): () => void {
  const doc = root.ownerDocument;
  const contacts = new Map<number, Contact>();
  const listeners = new AbortController();
  const options = { capture: true, passive: true, signal: listeners.signal };
  attachToolLabels(doc, listeners.signal);

  const keep = (e: PointerEvent) => {
    pointers.set(e.pointerId, e);
  };
  const forget = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
  };
  doc.addEventListener("pointerdown", keep, options);
  doc.addEventListener("gotpointercapture", keep, options);
  doc.addEventListener("pointerup", forget, options);
  doc.addEventListener("pointercancel", forget, options);
  // Element blur travels through window during capture. Focusing a canvas
  // from a toolbar button must NOT cancel the very pointer that focused it.
  // Only a genuine window blur or background tab ends live contacts.
  const windowOptions = { passive: true, signal: listeners.signal };
  const interrupt = () => {
    cancelLivePointers();
    contacts.clear();
    press = null;
    tap = null;
    dragEnd = -Infinity;
  };
  window.addEventListener("blur", interrupt, windowOptions);
  doc.addEventListener(
    "visibilitychange",
    () => {
      if (doc.hidden) interrupt();
    },
    windowOptions,
  );

  // Touch browsers can suppress click after a fast flick, even when they
  // dispatch both pointer events. Engage on initial contact, never on release
  // of that same contact. An unlock requires a fresh, stationary primary tap.
  type BrakePress = {
    id: number;
    button: HTMLButtonElement;
    x: number;
    y: number;
    unlock: boolean;
    until: number;
  };
  let press: BrakePress | null = null;
  const capture = { capture: true, signal: listeners.signal };
  const engaged = (button: HTMLButtonElement) =>
    button.classList.contains("engaged") || button.getAttribute("aria-pressed") === "true";
  doc.addEventListener(
    "pointerdown",
    (e) => {
      if (e.isPrimary) press = null;
      if (e.pointerType !== "touch" || !(e.target instanceof Element)) return;
      const b = e.target.closest<HTMLButtonElement>(
        "button:is(.m-stop,.estop,.focus-stop,.sheet-stop,.fly-stop,.capture-stop,.gx-stop)",
      );
      if (
        !b ||
        b.disabled ||
        b.closest("[inert]") ||
        !(root.contains(b) || b.closest(".lab-dialog,.console-fly,.director-portal,.gx-recovery"))
      )
        return;
      if (press && press.until === Infinity) return;
      const unlock = engaged(b);
      press = {
        id: e.pointerId,
        button: b,
        x: e.clientX,
        y: e.clientY,
        unlock: unlock && e.isPrimary,
        until: Infinity,
      };
      // A second finger may press STOP while another is moving the deck.
      // It cannot re-enable motion until both fingers have lifted.
      if (!unlock) b.click();
    },
    capture,
  );
  doc.addEventListener(
    "pointermove",
    (e) => {
      if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 13)
        press.unlock = false;
    },
    options,
  );
  doc.addEventListener(
    "pointercancel",
    (e) => {
      if (press?.id === e.pointerId) {
        press.unlock = false;
        press.until = performance.now() + 750;
      }
    },
    options,
  );
  doc.addEventListener(
    "pointerup",
    (e) => {
      if (press?.id !== e.pointerId) return;
      const { button, unlock, x, y } = press;
      press.until = performance.now() + 750;
      const box = button.getBoundingClientRect();
      if (
        unlock &&
        e.isPrimary &&
        Math.hypot(e.clientX - x, e.clientY - y) <= 13 &&
        engaged(button) &&
        button.isConnected &&
        e.clientX >= box.left &&
        e.clientX <= box.right &&
        e.clientY >= box.top &&
        e.clientY <= box.bottom
      )
        button.click();
    },
    capture,
  );
  doc.addEventListener(
    "click",
    (e) => {
      if (!press || !e.isTrusted || !e.detail || performance.now() > press.until) return;
      if (
        (e.target instanceof Node && press.button.contains(e.target)) ||
        Math.hypot(e.clientX - press.x, e.clientY - press.y) < 20
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    capture,
  );

  // Blink can discard the compatibility click for a tap immediately
  // following a fast drag. Recover a *completed* primary tap only within
  // this instrument, and only when no trusted click followed the release.
  // Never infer a tap from a long press, a second finger or a cancelled drag.
  type Tap = {
    id: number;
    x: number;
    y: number;
    t: number;
    button: HTMLButtonElement | null;
    moved: boolean;
    released: boolean;
    recovered: boolean;
  };
  let tap: Tap | null = null;
  let dragEnd = -Infinity;
  const clearTap = () => {
    tap = null;
  };
  doc.addEventListener(
    "pointerdown",
    (e) => {
      clearTap();
      if (
        e.pointerType !== "touch" ||
        !e.isPrimary ||
        e.button !== 0 ||
        !(e.target instanceof Element)
      )
        return;
      const target = e.target;
      if (
        !target.closest(
          ".hx-bench,.hx-fly,.ee-dialog,.director-portal,.gx-recovery,.station-reference,.studio-dialog,.console-fly,.world-window,.focus-bar,.scene-feedback,.mobile-head,.mobile-dock",
        )
      )
        return;
      const el = target.closest<HTMLButtonElement>("button");
      if (
        el?.matches(
          ".estop,.m-stop,.focus-stop,.fly-stop,.capture-stop,.sheet-stop,.ee-nudge,[data-press]",
        ) ||
        el?.disabled
      )
        return;
      tap = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
        button: el,
        moved: false,
        released: false,
        recovered: false,
      };
    },
    options,
  );
  doc.addEventListener(
    "pointermove",
    (e) => {
      if (tap?.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9)
        tap.moved = true;
    },
    options,
  );
  doc.addEventListener("pointercancel", clearTap, options);
  doc.addEventListener(
    "pointerup",
    (e) => {
      if (!tap || tap.id !== e.pointerId) return;
      const token = tap,
        now = performance.now(),
        b = token.button;
      token.released = true;
      if (token.moved) {
        dragEnd = now;
        return;
      }
      if (
        !b ||
        now - dragEnd > 720 ||
        now - token.t > 380 ||
        !e.isPrimary ||
        !b.contains(doc.elementFromPoint(e.clientX, e.clientY))
      )
        return;
      window.setTimeout(() => {
        if (
          token !== tap ||
          listeners.signal.aborted ||
          token.recovered ||
          doc.hidden ||
          performance.now() - now > 280 ||
          b.disabled ||
          !b.isConnected ||
          b.closest("[inert],[hidden]") ||
          !b.contains(doc.elementFromPoint(e.clientX, e.clientY))
        )
          return;
        token.recovered = true;
        b.click();
      }, 68);
    },
    options,
  );
  doc.addEventListener(
    "click",
    (e) => {
      if (!tap || !tap.released || !e.isTrusted || !e.detail) return;
      if (
        tap.recovered &&
        performance.now() - tap.t < 880 &&
        Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 18
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      clearTap();
    },
    capture,
  );
  doc.addEventListener("keydown", clearTap, options);
  doc.addEventListener(
    "touchstart",
    (event) => {
      const now = performance.now();
      for (const [id, point] of contacts) if (point.until < now) contacts.delete(id);
      for (const touch of Array.from(event.changedTouches)) {
        if (isTouchControl(touch.target, root))
          contacts.set(touch.identifier, { x: touch.clientX, y: touch.clientY, until: Infinity });
      }
    },
    options,
  );

  // Some engines deliver the menu just after pointer cancellation or release.
  function finishTouch(event: TouchEvent) {
    for (const touch of Array.from(event.changedTouches)) {
      const point = contacts.get(touch.identifier);
      if (point) point.until = performance.now() + 700;
    }
  }
  doc.addEventListener("touchend", finishTouch, options);
  doc.addEventListener("touchcancel", finishTouch, options);
  doc.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType !== "touch") contacts.clear();
    },
    options,
  );
  doc.addEventListener("keydown", () => contacts.clear(), options);

  doc.addEventListener(
    "contextmenu",
    (event) => {
      const target = event.target;
      const control = isTouchControl(target, root);
      // A captured finger may outlive its SVG part or button and be retargeted to the page.
      const offControl =
        target === doc || target === doc.body || target === doc.documentElement || target === root;
      if (!control && !offControl) return;
      const source = event as MouseEvent & {
        pointerType?: string;
        sourceCapabilities?: { firesTouchEvents: boolean } | null;
      };
      if (
        control &&
        (source.pointerType === "touch" || source.sourceCapabilities?.firesTouchEvents)
      ) {
        event.preventDefault();
        return;
      }
      if (source.pointerType === "pen") return;
      const now = performance.now();
      for (const point of contacts.values()) {
        if (
          point.until >= now &&
          Math.hypot(event.clientX - point.x, event.clientY - point.y) <= 26
        ) {
          event.preventDefault();
          return;
        }
      }
    },
    { capture: true, signal: listeners.signal },
  );
  return () => {
    pointers.clear();
    listeners.abort();
  };
}
