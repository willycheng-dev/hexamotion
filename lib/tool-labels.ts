import { pulse } from "./render-profile";

// Only non-scrolling toolbars opt in through CSS. Repeat keys, sliders,
// emergency controls and play surfaces retain their own contact semantics.
type Key = HTMLButtonElement;
type Hold = { id: number; x: number; y: number; start: Key; shown: boolean };
const brake = ".estop,.m-stop,.fly-stop,.focus-stop,.sheet-stop,.capture-stop,.gx-stop";
const ignored =
  brake + ",.ee-nudge,[data-press],.pip-grip,.pip-size,[role=slider],[aria-disabled=true]";

function resolve(el: EventTarget | null): Key | null {
  const key = el instanceof Element ? el.closest<Key>("button[aria-label],button[title]") : null;
  if (
    !key ||
    key.disabled ||
    key.matches(ignored) ||
    key.closest("[inert]") ||
    !key.querySelector("svg")
  )
    return null;
  if (getComputedStyle(key).getPropertyValue("--hx-discover").trim() !== "1") return null;
  return key;
}

/** Hold and glide to read tool labels without executing a command.
 * No implicit click, no pointer capture and no preventDefault on a tap.
 * Native keyboard, mouse and assistive activation are left untouched. */
export function attachToolLabels(doc: Document, signal: AbortSignal) {
  const win = doc.defaultView!;
  let hold: Hold | null = null,
    tag: HTMLDivElement | null = null,
    lit: Key | null = null;
  let deadline = 0,
    timer = 0,
    watch = 0;
  let origin: Key | null = null,
    releasing = -1;
  let contact: Element | null = null;
  function clearContact() {
    contact?.removeAttribute("data-hx-contact");
    contact = null;
  }
  const passive = { capture: true, passive: true, signal };

  function hide() {
    if (watch) win.cancelAnimationFrame(watch);
    watch = 0;
    lit?.removeAttribute("data-hx-read");
    lit = null;
    if (tag) doc.documentElement.removeAttribute("data-hx-reading");
    tag?.remove();
    tag = null;
  }
  function reveal(key: Key | null) {
    if (lit === key) return;
    hide();
    if (!key) return;
    const name = key.getAttribute("aria-label")?.trim() || key.title?.trim();
    if (!name) return;
    const box = key.getBoundingClientRect();
    const label = (tag = doc.createElement("div"));
    label.className = "hx-tool-label";
    label.setAttribute("aria-hidden", "true");
    const icons = [...key.querySelectorAll("svg")];
    const glyph = (icons.find((i) => i.getClientRects().length) || icons[0]).cloneNode(
      true,
    ) as SVGElement;
    glyph.removeAttribute("id");
    const text = doc.createElement("span");
    text.textContent = name;
    label.append(glyph, text);
    // A non-interactive manual popover also paints above a modal sheet.
    const native = typeof label.showPopover === "function";
    if (native) label.popover = "manual";
    (key.closest("dialog[open]") ?? doc.body).append(label);
    if (native) {
      try {
        label.showPopover();
      } catch {
        label.removeAttribute("popover");
      }
    }
    const viewport = win.visualViewport;
    const left = viewport?.offsetLeft ?? 0,
      top = viewport?.offsetTop ?? 0;
    const w = viewport?.width ?? win.innerWidth,
      h = viewport?.height ?? win.innerHeight;
    const gutter = 10,
      cx = (box.left + box.right) * 0.5;
    label.style.maxWidth = Math.min(315, w - 2 * gutter) + "px";
    const r = label.getBoundingClientRect();
    const x = Math.max(left + gutter, Math.min(left + w - r.width - gutter, cx - 0.5 * r.width));
    const floor = top + h - gutter - r.height;
    const barriers = [...doc.querySelectorAll<HTMLElement>(brake)]
      .map((b) => b.getBoundingClientRect())
      .filter((b) => b.width && b.height && x < b.right + 6 && x + r.width > b.left - 6);
    const free = (y: number) =>
      y >= top + gutter &&
      y <= floor &&
      (y + r.height < box.top - 8 || y > box.bottom + 8) &&
      barriers.every((b) => y >= b.bottom + 6 || y + r.height <= b.top - 6);
    // Prefer a stable position below the fixed headers. On lower rows put
    // the label above the fingertip. Test both sides before shifting further.
    const above = box.top - r.height - 22,
      under = box.bottom + 34;
    const choices = box.top < top + 135 ? [under, above] : [above, under];
    const candidates = [
      ...choices,
      ...barriers.flatMap((q) => [q.bottom + 10, q.top - r.height - 10]),
      box.top - r.height - 13,
      box.bottom + 13,
      top + gutter,
      floor,
    ];
    const y = candidates.find(free);
    if (y === undefined) {
      label.remove();
      tag = null;
      return;
    }
    const below = y > box.top;
    label.style.left = Math.round(x) + "px";
    label.style.top = Math.round(y) + "px";
    label.dataset.side = below ? "after" : "before";
    doc.documentElement.setAttribute("data-hx-reading", "");
    clearContact();
    key.setAttribute("data-hx-read", "");
    lit = key;
    pulse(7);
    const check = () => {
      if (!key.isConnected || !key.getClientRects().length || key.disabled || doc.hidden) hide();
      else watch = win.requestAnimationFrame(check);
    };
    watch = win.requestAnimationFrame(check);
  }
  function end() {
    clearContact();
    if (hold?.shown) {
      origin = hold.start;
      releasing = hold.id;
      deadline = performance.now() + 790;
    }
    hold = null;
    win.clearTimeout(timer);
    hide();
  }
  doc.addEventListener(
    "pointerdown",
    (e) => {
      end();
      if (!e.isPrimary) return;
      origin = null;
      releasing = -1;
      if (e.pointerType !== "touch" || e.button !== 0) return;
      if (e.target instanceof Element) {
        contact = e.target.closest(".station-topbar :is(a,button:not(:disabled))");
        contact?.setAttribute("data-hx-contact", "");
      }
      const start = resolve(e.target);
      if (!start) return;
      const token: Hold = { id: e.pointerId, x: e.clientX, y: e.clientY, start, shown: false };
      hold = token;
      timer = win.setTimeout(() => {
        if (
          hold !== token ||
          !start.isConnected ||
          !start.contains(doc.elementFromPoint(token.x, token.y))
        )
          return end();
        reveal(start);
        token.shown = lit === start;
      }, 480);
    },
    passive,
  );
  doc.addEventListener(
    "pointermove",
    (e) => {
      if (contact && !contact.contains(doc.elementFromPoint(e.clientX, e.clientY))) clearContact();
      if (!hold || hold.id !== e.pointerId) return;
      if (!hold.shown) {
        if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) end();
        return;
      }
      reveal(resolve(doc.elementFromPoint(e.clientX, e.clientY)));
    },
    passive,
  );
  const release = (e: PointerEvent) => {
    if (e.isPrimary) clearContact();
    if (e.pointerId === hold?.id) end();
    // When another finger interrupted the readout, count from the release
    // of the original finger. Both contacts can outlast the click window.
    if (e.pointerId === releasing) {
      deadline = performance.now() + 790;
      releasing = -1;
    }
  };
  doc.addEventListener("pointerup", release, passive);
  doc.addEventListener("pointercancel", release, passive);
  doc.addEventListener(
    "click",
    (e) => {
      if (!e.isTrusted || !e.detail || performance.now() > deadline || !origin) return;
      if (!(e.target instanceof Node && origin.contains(e.target))) return;
      origin = null;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    { capture: true, signal },
  );
  win.addEventListener("blur", end, { signal });
  win.addEventListener("resize", end, { signal });
  doc.addEventListener("visibilitychange", end, { signal });
  doc.addEventListener("keydown", end, passive);
  signal.addEventListener("abort", end, { once: true });
}
