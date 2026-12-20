import { useLayoutEffect, useRef, type RefObject } from "react";
import { followWindow, movingWindow, springTravel } from "../lib/moving-window";
import { quietMotion } from "../lib/render-profile";
import type { StageLayout } from "./stage-focus";

const lenses = [
  { window: ".world-window", host: ".world-webgl" },
  { window: ".viewer", host: ".stage .webgl" },
] as const;
type Area = RefObject<HTMLDivElement | null>;
type View = { x: number; y: number; width: number; height: number; offset: number };
function view(el: HTMLElement, node: HTMLElement, role: number): View {
  const r = node.getBoundingClientRect();
  const toolbar = role && el.querySelector<HTMLElement>(".view-toolbar")?.offsetHeight;
  return {
    x: r.x + r.width / 2,
    y: r.y + r.height / 2,
    width: r.width,
    height: r.height,
    offset: movingWindow(node)?.offset ?? (toolbar ? Math.min(20, r.height * 0.045) : 0),
  };
}
function remember(root: HTMLElement) {
  return lenses.map(({ window: selector, host }, i) => {
    const el = root.querySelector<HTMLElement>(selector);
    const node = el?.querySelector<HTMLElement>(host);
    return el && node ? view(el, node, i) : undefined;
  });
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function travel(root: HTMLElement, previous: ReturnType<typeof remember>) {
  // Measure both destinations before applying either transform. Also works
  // when interrupted: the origin is the last presented, transformed image.
  const frames = lenses.flatMap(({ window: selector, host }, i) => {
    const el = root.querySelector<HTMLElement>(selector);
    const node = el?.querySelector<HTMLElement>(host);
    const from = previous[i];
    if (!el || !node || !from?.width || !from.height) return [];
    const to = view(el, node, i);
    if (!to.width || !to.height) return [];
    const rect = el.getBoundingClientRect();
    const origin = to.x - rect.left + "px " + (to.y - rect.top) + "px";
    const source = from.width * from.height > to.width * to.height ? from : to;
    const gate = {
      width: from.width,
      height: from.height,
      offset: from.offset,
      bufferWidth: Math.round(source.width),
      bufferHeight: Math.round(source.height),
    };
    const head = i ? Math.max(0, to.y - to.height / 2 - rect.top) : 0;
    const foot = i ? Math.max(0, rect.bottom - to.y - to.height / 2) : 0;
    return [{ el, node, from, to, origin, gate, head, foot, release: followWindow(node, gate) }];
  });
  if (!frames.length) return;
  const distance = Math.max(
    ...frames.map(({ from, to }) =>
      Math.hypot(to.x - from.x, to.y - from.y, to.width - from.width, to.height - from.height),
    ),
  );
  const duration = 335 + Math.min(95, distance * 0.092);
  const start = performance.now();
  let stopped = false;
  root.dataset.travel = "true";
  for (const { el, origin } of frames) el.style.transformOrigin = origin;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.removeEventListener("resize", stop);
    root.removeEventListener("pointerdown", handle, true);
    delete root.dataset.travel;
    root.style.removeProperty("--travel-ink");
    for (const { el, release } of frames) {
      release();
      el.style.removeProperty("transform-origin");
      el.style.removeProperty("transform");
      el.style.removeProperty("--head-crop");
      el.style.removeProperty("--foot-crop");
    }
  };
  function handle(e: PointerEvent) {
    // A finger on a moving grip takes priority over the automatic motion.
    if (e.target instanceof Element && e.target.closest(".floating-rig")) stop();
  }
  const tick = (now: number) => {
    if (stopped) return false;
    const t = Math.max(0, (now - start) / duration);
    if (t >= 1) {
      stop();
      return false;
    }
    const p = springTravel(t);
    const alpha = Math.max(0, Math.min(1, (t - 0.35) / 0.54));
    const ink = alpha * alpha * (3 - 2 * alpha);
    for (const { el, from, to, gate, head, foot } of frames) {
      if (head) el.style.setProperty("--head-crop", head * (1 - ink) + "px");
      if (foot) el.style.setProperty("--foot-crop", foot * (1 - ink) + "px");
      const x = (from.x - to.x) * (1 - p),
        y = (from.y - to.y) * (1 - p);
      gate.width = mix(from.width, to.width, p);
      gate.height = mix(from.height, to.height, p);
      gate.offset = mix(from.offset, to.offset, p);
      // The camera projection uses gate.width / gate.height this same frame.
      // Scaling just the CSS rectangle would deform every circular feature.
      el.style.transform =
        "translate3d(" +
        x +
        "px," +
        y +
        "px,0) scale(" +
        gate.width / to.width +
        "," +
        gate.height / to.height +
        ")";
    }
    root.style.setProperty("--travel-ink", String(ink));
    return true;
  };
  window.addEventListener("resize", stop);
  root.addEventListener("pointerdown", handle, true);
  tick(start);
  return { tick, stop };
}

export function useStageTransition(workspace: Area, layout: StageLayout, enabled: boolean) {
  const last = useRef<ReturnType<typeof remember>>([]);
  const motion = useRef<ReturnType<typeof travel>>(undefined);
  useLayoutEffect(() => {
    const root = workspace.current;
    if (enabled && root && last.current.length && !quietMotion())
      motion.current = travel(root, last.current);
    last.current = [];
    return () => {
      motion.current?.stop();
      motion.current = undefined;
    };
  }, [workspace, layout, enabled]);
  return {
    remember: () => {
      last.current = workspace.current && !quietMotion() ? remember(workspace.current) : [];
    },
    advance: (now: number) => {
      if (motion.current && !motion.current.tick(now)) motion.current = undefined;
    },
  };
}
