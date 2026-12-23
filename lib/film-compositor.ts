import { distanceLabel, targetDistance } from "./ball-reference";
import { emblem } from "./emblem";
import { clamp, DEG, HOME } from "./kinematics";
import type { RecordedFrame } from "./simulation";
import { worldDisplay, reading } from "./worlds/display";
import type { WorldFrame, WorldId } from "./worlds/types";

export type Ratio = "wide" | "tall" | "square";
export type Corner = "nw" | "ne" | "sw" | "se";
export type Arrangement = "pair" | "inset" | "world" | "rig";
export type Print = "instrument" | "signature" | "clean";
export type Quality = "hd" | "full";
export type Rect = { x: number; y: number; w: number; h: number };
export interface Gate {
  w: number;
  h: number;
  world?: Rect;
  rig?: Rect;
  inset: boolean;
}
export interface Format {
  ratio: Ratio;
  layout: Arrangement;
  quality: Quality;
  overlay: Print;
  corner?: Corner;
  insetSize?: number;
}
export interface FilmSample {
  /** Director transport time in seconds. A standalone capture uses simulation time. */
  timeline?: number;
  state: RecordedFrame;
  id?: WorldId;
  world?: WorldFrame;
  title: string;
  overlay: Print;
  min: number;
  max: number;
  tracking?: number[];
}
export function filmGate(
  { ratio, layout, quality, corner = "ne", insetSize, overlay }: Format,
  previewScale = 1,
): Gate {
  const scale = previewScale * (quality === "hd" ? 1 : 1.5);
  const tall = ratio === "tall",
    square = ratio === "square";
  const dim = (d: number) => Math.max(2, Math.round(d * scale * 0.5) * 2);
  const w = dim(square ? 960 : tall ? 720 : 1280),
    h = dim(square ? 960 : tall ? 1280 : 720);
  const all = { x: 0, y: 0, w, h },
    inset = layout === "inset";
  if (layout === "rig") return { w, h, rig: all, inset };
  if (layout === "world") return { w, h, world: all, inset };
  if (inset) {
    const gap = Math.round(Math.min(w, h) * 0.034);
    const basis = Math.min(w, h);
    const size = Math.round(
      (basis * clamp(insetSize ?? (tall ? 36 : square ? 32 : 40), 24, 48)) / 100,
    );
    const foot = overlay === "instrument" ? Math.round(basis * 0.146) : gap;
    const x = corner.endsWith("w") ? gap : w - size - gap;
    const y = corner.startsWith("s") ? h - foot - size : gap;
    return { w, h, world: all, inset, rig: { x, y, w: size, h: size } };
  }
  const edge = Math.round((tall || square ? h * 0.54 : w * 0.582) * 0.5) * 2;
  return tall || square
    ? { w, h, world: { ...all, h: edge }, rig: { ...all, y: edge, h: h - edge }, inset }
    : { w, h, world: { ...all, w: edge }, rig: { ...all, x: edge, w: w - edge }, inset };
}

type C = CanvasRenderingContext2D;
function fade(ctx: C, w: number, h: number, depth: number, top: boolean) {
  const grad = ctx.createLinearGradient(0, top ? 0 : h, 0, top ? depth : h - depth);
  grad.addColorStop(0, "#030910d9");
  grad.addColorStop(0.58, "#03091063");
  grad.addColorStop(1, "#03091000");
  ctx.fillStyle = grad;
  ctx.fillRect(0, top ? 0 : h - depth, w, depth);
}
export function timecode(seconds: number) {
  const frames = Math.max(0, Math.floor(seconds * 30 + 1e-4));
  return [Math.floor(frames / 1800), Math.floor(frames / 30) % 60, frames % 30]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
}
function signature(ctx: C, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  emblem(ctx, 0, 0, 33);
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f8fcfb";
  ctx.font = "italic 700 30px BarlowCond,Arial";
  ctx.fillText("HEXAMOTION", 24, -1);
  ctx.restore();
}
function strokes(c: C, x: number, y: number, k: FilmSample) {
  c.save();
  c.translate(x, y);
  c.fillStyle = "#e5f3f7";
  c.font = "500 13px HexaMono,monospace";
  c.textAlign = "right";
  c.fillText("HX-06", 82, 12);
  for (let i = 0; i < 6; i++) {
    const leg = k.state.actuators[i];
    if (!leg) continue;
    const n = clamp((leg.length - k.min) / (k.max - k.min), 0, 1);
    c.fillStyle = "#cfedff59";
    c.fillRect(i * 15, 22, 7, 32);
    c.fillStyle = leg.failed ? "#ff504e" : n > 0.91 || n < 0.09 ? "#ff965c" : "#80eee0";
    c.fillRect(i * 15, 54 - 32 * n, 7, n * 32);
    c.fillStyle = "#fff";
    c.fillRect(i * 15, 52 - 32 * n, 7, 2);
  }
  c.restore();
}
function plot(c: C, values: number[], x: number, y: number, w: number, label: string) {
  if (!values.length) return;
  c.save();
  c.translate(x, y);
  const limit = Math.max(50, Math.ceil(Math.max(...values) / 50) * 50);
  c.fillStyle = "#08121bb3";
  c.beginPath();
  c.roundRect(-10, -17, w + 20, 74, 6);
  c.fill();
  c.fillStyle = "#bed6e3";
  c.font = '500 14px "Segoe UI","Microsoft JhengHei",sans-serif';
  c.fillText(label, 0, 0, w * 0.4);
  c.fillStyle = "#a4c7d9";
  c.font = "500 13px HexaMono,monospace";
  c.textAlign = "right";
  c.fillText("0–" + limit + " mm  ·  5 s", w, 0, w * 0.5);
  c.strokeStyle = "#4563769c";
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 0; i <= 5; i++) {
    c.moveTo((w * i) / 5, 8);
    c.lineTo((w * i) / 5, 49);
  }
  for (const yy of [9, 29, 49]) {
    c.moveTo(0, yy);
    c.lineTo(w, yy);
  }
  c.stroke();
  c.strokeStyle = "#7cf3db";
  c.lineJoin = "round";
  c.lineWidth = 2.4;
  c.beginPath();
  let yLast = 0;
  for (let i = 0; i < values.length; i++) {
    yLast = 49 - 40 * clamp(values[i] / limit, 0, 1);
    c.lineTo(w - ((values.length - 1 - i) * w) / 149, yLast);
  }
  c.stroke();
  c.fillStyle = "#a4ffed";
  c.beginPath();
  c.arc(w, yLast, 3.5, 0, Math.PI * 2);
  c.fill();
  c.restore();
}
function artwork(c: C, gate: Gate, k: FilmSample) {
  if (k.overlay === "clean") return;
  const scale = Math.min(gate.w, gate.h) / 720;
  const w = gate.w / scale,
    h = gate.h / scale;
  const tall = h > w,
    square = h === w,
    margin = tall || square ? 27 : 32;
  c.save();
  c.scale(scale, scale);
  c.textAlign = "left";
  const full = k.overlay === "instrument";
  // In a two-view shot reserve the scene's corners for its own equipment
  // readouts. Put the slate over the typically empty studio background.
  const g = gate.rig;
  const pair = !!(gate.world && g && !gate.inset);
  const mirror = gate.inset && g && g.y < gate.h * 0.12 && g.x < gate.w * 0.12;
  const lead = pair ? g!.x / scale : 0;
  const top = pair ? g!.y / scale : 0;
  const headerX = mirror ? w - margin - 189 : lead + margin;
  const headerY = top + margin;
  c.save();
  c.translate(lead, top);
  fade(c, w - lead, h - top, full ? 128 : 89, true);
  c.restore();
  signature(c, headerX + 14, headerY + 11);
  if (!full) {
    c.restore();
    return;
  }
  fade(c, w, h, 154, false);
  const f = k.world,
    d = k.id && worldDisplay[k.id];
  const mode = d && f;
  const frame = k.state;
  let title = k.title;
  // A level deck reads 0.00, never -0.00.
  const fixed = (n: number, digits: number) => n.toFixed(digits).replace(/^-(0(?:\.0+)?)$/, "$1");
  const ball = frame.ballState;
  const data: Array<[string, string]> =
    mode && d
      ? [
          [d.left[0], reading(d.left, mode)],
          [d.right[0], reading(d.right, mode)],
        ]
      : ball
        ? [
            ["球速", (ball.speed * 1000).toFixed(1) + " mm/s"],
            [
              distanceLabel(frame),
              (targetDistance(ball, frame.gameTarget ?? frame.ballAim) * 1000).toFixed(1) + " mm",
            ],
          ]
        : [
            ["台面橫滾", fixed(frame.pose[3] / DEG, 2) + "°"],
            ["台面俯仰", fixed(frame.pose[4] / DEG, 2) + "°"],
          ];
  if (!mode && !ball && w > 850)
    data.push(["升降", fixed((frame.pose[2] - HOME[2]) * 1000, 1) + " mm"]);
  if (d && mode) title = d.name;
  c.textBaseline = "alphabetic";
  c.font = '600 20px "Segoe UI","Microsoft JhengHei",sans-serif';
  c.fillStyle = "#f2f9fa";
  c.fillText(title, headerX, headerY + 54, mirror ? 189 : Math.min(345, w - lead - 2 * margin));
  c.font = "500 16px HexaMono,monospace";
  if (!gate.inset) {
    c.textAlign = "right";
    c.fillStyle = "#eaf6fa";
    c.fillText(timecode(k.timeline ?? frame.time), w - margin, headerY + 17);
    c.textAlign = "left";
  } else if (!tall && !square && !mirror) {
    c.fillStyle = "#eaf6fa";
    c.fillText(timecode(k.timeline ?? frame.time), margin + 204, margin + 17);
  }
  const cell = Math.max(100, Math.min(306, (w - 2 * margin - 118) / data.length));
  data.forEach(([label, value], i) => {
    const x = margin + i * cell;
    c.fillStyle = i === 0 ? "#ff955c" : "#76edd9";
    c.fillRect(x, h - margin - 48, 3, 46);
    c.fillStyle = "#f0f8fb";
    c.font = '500 16px "Segoe UI","Microsoft JhengHei",sans-serif';
    c.fillText(label, x + 15, h - margin - 36, cell - 30);
    c.font = "500 26px HexaMono,monospace";
    c.fillText(value, x + 14, h - margin - 2, cell - 28);
  });
  if (k.tracking?.length) {
    if (tall || square)
      plot(c, k.tracking, margin + 10, h - margin - 130, w - 2 * margin - 20, distanceLabel(frame));
    else plot(c, k.tracking, w - margin - 483, h - margin - 49, 340, distanceLabel(frame));
  }
  strokes(c, w - margin - 82, h - margin - 55, k);
  c.restore();
}
/** Composite directly from the current WebGL color buffers. Each camera is
 * rendered for its own gate; none of the three formats stretches the UI. */
export class FilmCompositor {
  readonly ctx: C;
  gate: Gate;
  constructor(
    public canvas: HTMLCanvasElement,
    g: Gate,
  ) {
    const ctx = canvas.getContext("2d", { alpha: false, desynchronized: false });
    if (!ctx) throw new Error("瀏覽器無法建立影片畫布");
    this.ctx = ctx;
    this.gate = g;
    this.resize(g);
  }
  resize(g: Gate) {
    this.gate = g;
    if (this.canvas.width !== g.w) this.canvas.width = g.w;
    if (this.canvas.height !== g.h) this.canvas.height = g.h;
  }
  scene(video: HTMLCanvasElement) {
    const world = this.gate.world;
    if (world) this.ctx.drawImage(video, world.x, world.y, world.w, world.h);
  }
  finish(platform: HTMLCanvasElement, sample: FilmSample) {
    const { gate: g, ctx: c } = this;
    const r = g.rig;
    if (r) {
      if (g.inset) {
        c.save();
        c.fillStyle = "#0a141b";
        c.shadowBlur = r.w * 0.082;
        c.shadowColor = "#000b";
        c.shadowOffsetY = r.w * 0.017;
        c.beginPath();
        c.roundRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2, r.w * 0.046);
        c.fill();
        c.shadowBlur = c.shadowOffsetY = 0;
        c.clip();
      }
      c.drawImage(platform, r.x, r.y, r.w, r.h);
      if (g.inset) {
        c.lineWidth = Math.max(2, r.w * 0.012);
        c.strokeStyle = "#e8faffb8";
        c.stroke();
        c.restore();
      } else if (g.world) {
        c.fillStyle = "#0a151c";
        const line = Math.max(2, Math.round(Math.min(g.w, g.h) / 190));
        if (r.x) c.fillRect(r.x - line / 2, 0, line, g.h);
        else c.fillRect(0, r.y - line / 2, g.w, line);
      }
    }
    artwork(c, g, sample);
  }
}
