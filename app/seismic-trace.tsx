import { useEffect, useRef } from "react";
import { braceStress, criticalLevel } from "../lib/worlds/seismic-model";
import type { ApplicationSession } from "../lib/applications";

/** Two measured displacements share a zero and vertical scale, sampled on simulation time. */
export function SeismicTrace({ apps }: { apps: ApplicationSession }) {
  const tag = useRef<HTMLDivElement>(null);
  const story = useRef<HTMLElement>(null);
  const rising = useRef<HTMLElement>(null);
  const falling = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!,
      ctx = c.getContext("2d");
    if (!ctx) return;
    let raf = 0,
      last = -1,
      lastMode = -1,
      lastLens = -1;
    const panel = tag.current!;
    const show = (node: HTMLElement, n: number) => {
      const sign = Math.abs(n) < 0.05 ? "0" : n > 0 ? "+" : "-";
      node.dataset.axial = sign;
      node.textContent = sign === "0" ? "0.0" : sign + Math.abs(n).toFixed(1);
    };
    const points: { t: number; ground: number; roof: number }[] = [];
    function tick() {
      raf = requestAnimationFrame(tick);
      const f = apps.world;
      if (document.hidden || !ctx) return;
      const { variant, camera } = apps.shot;
      const switched = lastMode !== variant || lastLens !== camera;
      if (!switched && f.t === last) return;
      if (f.t < last) points.length = 0;
      if (!switched && f.t >= last && f.t - last < 1 / 36) return;
      if (switched) {
        lastMode = variant;
        lastLens = camera;
        panel.dataset.trace = variant === 2 ? "stress" : "history";
      }
      last = f.t;
      if (points.at(-1)?.t !== f.t) points.push({ t: f.t, ground: f.deckX, roof: f.specimen });
      while (points.length && f.t - points[0].t > 4) points.shift();
      if (variant === 2) {
        const floor = criticalLevel(f, camera);
        const sigma = braceStress(f, floor);
        const level = "L0" + floor;
        if (story.current!.textContent !== level) story.current!.textContent = level;
        show(rising.current!, sigma);
        show(falling.current!, -sigma);
        return;
      }
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#ffffff35";
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.lineTo(250, 22);
      ctx.stroke();
      for (const [id, color] of [
        ["ground", "#e6ece7"],
        ["roof", "#ff975e"],
      ] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        points.forEach((pt, i) => {
          const x = 248 - (f.t - pt.t) * 61,
            y = 22 - Math.max(-20, Math.min(20, pt[id] * 1050));
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.stroke();
      }
    }
    tick();
    return () => cancelAnimationFrame(raf);
  }, [apps]);
  return (
    <div
      className="seismic-trace"
      ref={tag}
      data-trace={apps.shot.variant === 2 ? "stress" : "history"}
    >
      <div
        className="trace-scale"
        role="img"
        aria-label="近四秒位移紀錄，白線為台面 X 向，橙線為試體相對位移"
      >
        <span>台面 X</span>
        <span>試體</span>
        <small>4 s</small>
      </div>
      <canvas width="250" height="44" ref={canvas} aria-hidden />
      <section className="trace-braces" aria-label="斜撐軸向應力，正值受拉，負值受壓">
        <header>
          <b ref={story}>L01</b>
          <i>＋拉</i>
          <i>−壓</i>
          <em>MPa</em>
        </header>
        <div>
          <b ref={rising}>0.0</b>
          <b ref={falling}>0.0</b>
        </div>
      </section>
    </div>
  );
}
