/** Mouse-only companion to lib/tool-labels.ts: one delegated tooltip, plus the
 * local light position for surfaces marked with `data-spot`. Nothing here
 * captures a pointer, prevents a default or renders React. The first tip waits
 * for intent; moving along a toolbar then reads each neighbour at once. */
const key = "button[title],a[title],button[aria-label]";
const restDelay = 420;
const warmFor = 500;

function wording(el: HTMLElement) {
  const text = (el.dataset.tip || el.title || el.getAttribute("aria-label") || "").trim();
  const face = (el.innerText || "").replace(/\s+/g, " ").trim();
  return text && text !== face ? text : "";
}

export function attachPointerHints(doc: Document, signal: AbortSignal) {
  const win = doc.defaultView!;
  let owner: HTMLElement | null = null,
    tip: HTMLDivElement | null = null,
    timer = 0,
    warm = 0,
    frame = 0;
  let light: { el: HTMLElement; x: number; y: number } | null = null;
  // A control can change its meaning under a resting pointer (record, stop).
  const renamed = new win.MutationObserver(() => hide());
  function restore() {
    if (owner?.dataset.tip !== undefined) {
      // React may have written a newer title while the tip was open.
      if (!owner.title) owner.title = owner.dataset.tip;
      delete owner.dataset.tip;
    }
    owner = null;
  }
  function hide() {
    win.clearTimeout(timer);
    renamed.disconnect();
    if (tip) warm = performance.now() + warmFor;
    tip?.remove();
    tip = null;
    restore();
  }
  function show(el: HTMLElement) {
    if (!el.isConnected) return;
    const text = wording(el);
    if (!text) return;
    if (el.title && (el.getAttribute("aria-label") || el.textContent?.trim())) {
      el.dataset.tip = el.title;
      el.removeAttribute("title");
    }
    const box = el.getBoundingClientRect();
    tip = doc.createElement("div");
    tip.className = "hover-tip";
    tip.setAttribute("aria-hidden", "true");
    tip.append(text);
    const shortcut = el.getAttribute("aria-keyshortcuts");
    if (shortcut && /^[A-Z]$/.test(shortcut)) {
      const kbd = doc.createElement("kbd");
      kbd.textContent = shortcut;
      tip.append(kbd);
    }
    if (performance.now() < warm) tip.dataset.warm = "true";
    (el.closest("dialog[open]") ?? doc.fullscreenElement ?? doc.body).append(tip);
    const w = tip.offsetWidth,
      h = tip.offsetHeight,
      above = box.top > h + 14;
    const x = Math.max(8, Math.min(win.innerWidth - w - 8, box.x + (box.width - w) / 2));
    tip.style.left = Math.round(x) + "px";
    tip.style.top = Math.round(above ? box.top - h - 8 : box.bottom + 8) + "px";
    tip.style.transformOrigin = box.x + box.width / 2 - x + "px " + (above ? "100%" : "0%");
    renamed.observe(el, { attributeFilter: ["title", "aria-label"] });
  }
  const passive = { capture: true, passive: true, signal };
  doc.addEventListener(
    "pointerover",
    (e) => {
      if (e.pointerType !== "mouse" || e.buttons) return;
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>(key) : null;
      if (el === owner) return;
      hide();
      if (!el || el.closest("[inert]")) return;
      owner = el;
      timer = win.setTimeout(() => show(el), performance.now() < warm ? 30 : restDelay);
    },
    passive,
  );
  doc.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-spot]") : null;
      if (!el) return;
      light = { el, x: e.clientX, y: e.clientY };
      frame ||= win.requestAnimationFrame(() => {
        frame = 0;
        if (!light) return;
        const r = light.el.getBoundingClientRect();
        light.el.style.setProperty("--spot-x", Math.round(light.x - r.x) + "px");
        light.el.style.setProperty("--spot-y", Math.round(light.y - r.y) + "px");
      });
    },
    passive,
  );
  for (const name of ["pointerdown", "keydown", "wheel", "scroll"])
    doc.addEventListener(name, hide, passive);
  win.addEventListener("blur", hide, { signal });
  signal.addEventListener("abort", () => {
    hide();
    win.cancelAnimationFrame(frame);
  });
}
