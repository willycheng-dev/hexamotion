import type { WorldId } from "../../lib/worlds/types";
import { quietMotion } from "../../lib/render-profile";
import { bezier, tween } from "./motion";

const poster = (id: WorldId) => "/worlds/previews/" + id + ".webp";
let active: { stop: () => void } | null = null;

/** Carry the chosen picture from the library into the live scene's own window.
 * It lands on the poster the scene already shows while it loads, so the flight
 * adds continuity and never adds waiting. Purely visual: no pointer target. */
export function flyScene(id: WorldId, source: Element | null) {
  active?.stop();
  if (!source || quietMotion()) return;
  const from = source.getBoundingClientRect();
  if (from.width < 24 || from.height < 24) return;
  const radius = getComputedStyle(source).borderRadius;
  // The library closes in the same commit. Measure once its layout is final.
  requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>(
      '.world-view[data-world="' + id + '"] .world-window',
    );
    const to = target?.getBoundingClientRect();
    if (!target || !to || !to.width || to.bottom < 60 || to.top > innerHeight) return;
    const pane = document.createElement("div");
    pane.className = "scene-flight";
    pane.setAttribute("aria-hidden", "true");
    pane.style.cssText =
      "left:" + to.x + "px;top:" + to.y + "px;width:" + to.width + "px;height:" + to.height + "px";
    pane.style.backgroundImage = 'url("' + poster(id) + '")';
    document.body.append(pane);
    // Uniform scale with a moving crop: the photograph is never stretched.
    const scale = Math.max(from.width / to.width, from.height / to.height);
    const cropX = Math.max(0, (to.width - from.width / scale) / 2),
      cropY = Math.max(0, (to.height - from.height / scale) / 2);
    const dx = from.x + from.width / 2 - to.x - to.width / 2,
      dy = from.y + from.height / 2 - to.y - to.height / 2;
    const run = pane.animate(
      [
        {
          transform: "translate(" + dx + "px," + dy + "px) scale(" + scale + ")",
          clipPath: "inset(" + cropY + "px " + cropX + "px round " + radius + ")",
        },
        {
          transform: "none",
          clipPath: "inset(0 round " + getComputedStyle(target).borderRadius + ")",
        },
      ],
      {
        duration: tween.cinematic.duration * 1000,
        easing: bezier(tween.cinematic.ease),
        fill: "both",
      },
    );
    const fade = pane.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 180,
      delay: 380,
      easing: "ease-out",
      fill: "both",
    });
    const stop = () => {
      run.cancel();
      fade.cancel();
      pane.remove();
      removeEventListener("pointerdown", stop, true);
      removeEventListener("resize", stop);
      if (active === flight) active = null;
    };
    const flight = { stop };
    active = flight;
    fade.onfinish = stop;
    // A hand on the scene always outranks the decoration above it.
    addEventListener("pointerdown", stop, true);
    addEventListener("resize", stop);
  });
}
