import { dataBounds, numberAt, usefulStep, type Signal, type TraceRow } from "./signals";

export type Cursor = { a: number; b: number; active: "a" | "b" };
export type GraphScale = {
  start: number;
  end: number;
  low: number;
  high: number;
  left: number;
  right: number;
};
export type PlotOptions = {
  signal: Signal;
  hidden: number[];
  cursor: Cursor | null;
  window?: { rows: TraceRow[]; first: number };
  hover?: number;
  period?: number;
  empty: string;
};

const paper = "#f3f4f6",
  dim = "#9a9ea6",
  guide = "#25282d",
  mint = "#62e7ce",
  tangerine = "#ffaa73";
const mono = "HexaMono, ui-monospace, monospace";
const num = (v: number, step: number) => {
  const d =
    step >= 1 && step % 1 === 0
      ? 0
      : step >= 0.1 && Math.abs(step * 10 - Math.round(step * 10)) < 1e-6
        ? 1
        : step >= 0.01
          ? 2
          : 3;
  return Math.abs(v) > 9999 ? v.toExponential(1) : numberAt(v, d);
};
export function layoutScale(opts: PlotOptions, w: number, h: number) {
  const count = opts.signal.samples.length;
  const renderLeft = w >= 550 ? 60 : w > 290 ? 48 : 40,
    renderRight = w > 550 ? 22 : 12;
  const left = renderLeft,
    right = Math.max(renderLeft + 8, w - renderRight);
  const top = h < 105 ? 8 : 14,
    bottom = Math.max(top + 4, h - (h < 105 ? 21 : 25));
  const bounds = dataBounds(opts.signal, opts.hidden, bottom - top);
  const start = opts.signal.samples[0]?.t ?? 0;
  const last = opts.signal.samples.at(-1)?.t ?? 0;
  const end = Math.max(start + (opts.period ?? 0.001), last);
  return { left, right, top, bottom, ...bounds, start, end, count };
}
export function drawPlot(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: PlotOptions,
): GraphScale {
  const { signal: s, hidden, cursor, hover } = opts;
  const { left, right, top, bottom, low, high, has, step, start, end } = layoutScale(opts, w, h);
  const plotW = right - left,
    plotH = bottom - top;
  const x = (t: number) => left + (plotW * (t - start)) / (end - start);
  const y = (v: number) => bottom - (plotH * (v - low)) / (high - low);
  const size = w > 640 && h > 135 ? 12 : w > 300 ? 11 : 10;
  const font = "500 " + size + "px " + mono;
  function stroke(x1: number, y1: number, x2: number, y2: number, c: string, b = 1) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = c;
    ctx.lineWidth = b;
    ctx.stroke();
  }
  function text(
    label: string,
    c: string,
    at: number,
    z: number,
    align: CanvasTextAlign = "center",
    max?: number,
  ) {
    ctx.font = font;
    ctx.fillStyle = c;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(label, at, z, max ?? w);
  }
  function dot(x: number, y: number, r: number, fill: string, edge: string) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#111215");
  bg.addColorStop(1, "#0c0d0f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const xstep = usefulStep(end - start, Math.floor(plotW / (w < 420 ? 61 : 78)));
  const initial = Math.ceil(start / xstep - 1e-8);
  for (let n = 0; n < 65; n++) {
    const t = (initial + n) * xstep;
    if (t > end + 1e-9) break;
    const p = Math.round(x(t)) + 0.5;
    stroke(p, top, p, bottom, guide);
    const label = num(t, xstep) + s.xUnit;
    ctx.font = font;
    const radius = ctx.measureText(label).width * 0.5 + 2;
    const px = Math.max(radius, Math.min(p, w - radius));
    if (p < right - radius * 0.5 || n === 0 || (xstep * plotW) / (end - start) > radius * 2.8)
      text(label, dim, px, bottom + 13);
  }
  const nY = Math.round((high - low) / step);
  let lastY = Infinity;
  for (let k = 0; k <= Math.min(24, nY); k++) {
    const f = low + k * step,
      py = Math.round(y(f)) + 0.5;
    const main = Math.abs(f) < step / 1000;
    stroke(left, py, right, py, main ? "#565b63" : guide, main ? 1.2 : 1);
    if (lastY - py > size + 3) {
      text(num(f, step), main ? paper : dim, left - 8, py, "right", left - 11);
      lastY = py;
    }
  }
  const all = opts.window?.rows ?? s.samples;
  const clipped = (t: number) => Math.min(right, Math.max(left, x(t)));
  if (cursor && all[cursor.a] && all[cursor.b]) {
    const a = clipped(all[cursor.a].t),
      b = clipped(all[cursor.b].t);
    ctx.fillStyle = "#ffffff0a";
    ctx.fillRect(a, top, b - a, plotH);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(left - 2, top - 2, plotW + 4, plotH + 4);
  ctx.clip();
  if (has)
    for (let j = s.names.length - 1; j >= 0; j--) {
      if (hidden.includes(j)) continue;
      const color = s.color[j],
        line = new Path2D();
      let drawing = false;
      const short = s.samples.length < 35 && s.xUnit !== "s";
      let last: { p: number; q: number } | null = null;
      for (const row of s.samples) {
        const value = row.values[j];
        if (!Number.isFinite(value)) {
          drawing = false;
          last = null;
          continue;
        }
        const p = x(row.t),
          q = y(value);
        if (drawing) line.lineTo(p, q);
        else line.moveTo(p, q);
        if (short) dot(p, q, 2.5, "#0f1012", color);
        drawing = true;
        last = { p, q };
      }
      ctx.lineWidth = w > 580 ? 1.75 : 1.53;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = color;
      if (s.names.length === 3 && s.key !== "BODE")
        ctx.setLineDash(j === 2 ? [2, 4] : j === 1 ? [6, 4] : []);
      if (!short && s.samples.length < 990 && j === 0) {
        ctx.shadowBlur = 4;
        ctx.shadowColor = color + "4a";
      }
      ctx.stroke(line);
      ctx.shadowBlur = 0;
      ctx.setLineDash([]);
      if (last && !cursor && !short) dot(last.p, last.q, 2.8, color, "#121316");
    }
  ctx.restore();
  if (!has) text(opts.empty, dim, (left + right) / 2, (top + bottom) / 2, "center", plotW - 10);
  function marker(
    row: TraceRow | undefined,
    col: string,
    id: string,
    active: boolean,
    under = false,
  ) {
    if (!row) return;
    const px = x(row.t);
    if (px < left - 0.01 || px > right + 0.01) {
      // Show direction only. Never place a false sample on the visible edge.
      const before = px < left,
        cx = before ? left + 14 : right - 14,
        cy = under ? bottom - 7 : top + 8;
      ctx.beginPath();
      ctx.roundRect(cx - 14, cy - 8, 28, 16, 4);
      ctx.fillStyle = col;
      ctx.fill();
      text(before ? "‹ " + id : id + " ›", "#0f1012", cx, cy);
      return;
    }
    stroke(px, top, px, bottom, col, active ? 1.6 : 1);
    for (let j = 0; j < s.names.length; j++) {
      const v = row.values[j];
      if (hidden.includes(j) || !Number.isFinite(v)) continue;
      dot(px, y(v), 3.5, s.color[j], "#0f1012");
    }
    const cy = under ? bottom - 7 : top + 8;
    const bx = Math.max(left + 6, Math.min(px, right - 5));
    ctx.beginPath();
    ctx.roundRect(bx - 9, cy - 9, 18, 18, 4);
    ctx.fillStyle = col;
    ctx.fill();
    text(id, "#0f1012", bx, cy + 0.5);
  }
  if (cursor) {
    const a = all[cursor.a],
      b = all[cursor.b];
    if (opts.window && all.length > s.samples.length) {
      const unit = plotW / Math.max(1, all.length - 1);
      ctx.fillStyle = "#3a3e45";
      ctx.fillRect(left, 1, plotW, 2);
      ctx.fillStyle = "#bbbec5";
      const span = Math.max(3, (s.samples.length - 1) * unit);
      ctx.fillRect(Math.min(right - span, left + opts.window.first * unit), 1, span, 2);
    }
    marker(a, mint, "A", cursor.active === "a");
    marker(
      b,
      tangerine,
      "B",
      cursor.active === "b",
      !!(a && b && Math.abs(clipped(a.t) - clipped(b.t)) < 33),
    );
  } else if (hover != null && s.samples[hover]) {
    const row = s.samples[hover],
      px = x(row.t);
    stroke(px, top, px, bottom, "#9ebdcd");
    for (const [j, v] of row.values.entries())
      if (!hidden.includes(j) && Number.isFinite(v)) dot(px, y(v), 3.5, s.color[j], "#0f1012");
    const id = numberAt(row.t, 3) + " " + s.xUnit;
    ctx.font = font;
    const tag = ctx.measureText(id).width + 14;
    const lx = Math.min(right - tag, Math.max(left, px - tag / 2));
    ctx.fillStyle = "#3a3e45";
    ctx.beginPath();
    ctx.roundRect(lx, top - 4, tag, 19, 4);
    ctx.fill();
    text(id, paper, lx + tag / 2, top + 6);
  }
  ctx.restore();
  return { start, end, low, high, left, right };
}
// Export the exact viewport. Leave dedicated space for the wordmark even
// in the lightweight studio, where the engineering font alias is not loaded.
export async function saveScope(o: PlotOptions) {
  const c = document.createElement("canvas");
  c.width = 1800;
  c.height = 920;
  const ctx = c.getContext("2d")!;
  const { signal: s } = o;
  const full = o.window?.rows ?? s.samples;
  const a = o.cursor && full[o.cursor.a],
    b = o.cursor && full[o.cursor.b];
  const first = s.samples[0],
    end = s.samples.at(-1);
  const visible = s.names.map((_, i) => i).filter((i) => !o.hidden.includes(i));
  const split = 950 / Math.max(1, visible.length);
  await Promise.allSettled([
    document.fonts.load("italic 700 28px BarlowCond"),
    document.fonts.load("500 14px HexaMono"),
    document.fonts.load("600 14px HexaSans"),
  ]);
  ctx.scale(1.8, 1.8);
  ctx.fillStyle = "#111215";
  ctx.fillRect(0, 0, 1000, 512);
  ctx.fillStyle = tangerine;
  ctx.fillRect(0, 0, 1000, 4);
  ctx.textBaseline = "middle";
  const ink = (
    text: string,
    x: number,
    y: number,
    font: string,
    tone: string,
    width: number,
    right = false,
  ) => {
    ctx.textAlign = right ? "right" : "left";
    ctx.fillStyle = tone;
    ctx.font = font;
    ctx.fillText(text, x, y, width);
  };
  const numbers = "500 14px " + mono;
  const brand = "italic 700 28px BarlowCond, Impact, sans-serif";
  ink("HEXA", 25, 34, brand, paper, 58);
  ink("MOTION", 25 + Math.min(ctx.measureText("HEXA").width, 58), 34, brand, tangerine, 92);
  ctx.fillStyle = "#3a3e45";
  ctx.fillRect(191, 22, 1, 26);
  ink(
    s.key + (s.unit ? "  /  " + s.unit : ""),
    211,
    36,
    "600 18px HexaSans, system-ui, sans-serif",
    paper,
    339,
  );
  if (a && b) {
    const rightLabel = (tag: string, t: number, x: number, tone: string, span: number) => {
      ink(tag + " " + numberAt(t, 3) + " " + s.xUnit, x, 36, numbers, tone, span, true);
    };
    rightLabel("A", a.t, 692, mint, 128);
    rightLabel("B", b.t, 831, tangerine, 128);
    rightLabel("Δ", b.t - a.t, 975, paper, 133);
  } else if (first && end) {
    ink(
      numberAt(first.t, 3) + " – " + numberAt(end.t, 3) + " " + s.xUnit,
      974,
      36,
      numbers,
      dim,
      410,
      true,
    );
  }
  ctx.save();
  ctx.translate(9, 66);
  drawPlot(ctx, 982, 341, { ...o, hover: undefined });
  ctx.restore();
  for (const [i, j] of visible.entries()) {
    const x = 25 + split * i;
    const tone = s.color[j];
    if (i > 0) {
      ctx.fillStyle = guide;
      ctx.fillRect(x - 12, 421, 1, 75);
    }
    ctx.fillStyle = tone;
    ctx.fillRect(x, 427, 14, 2);
    ink(s.names[j], x + 21, 428, "600 14px HexaSans, system-ui, sans-serif", tone, split - 44);
    if (a && b) {
      const row = (tag: string, value: number, y: number, color: string) => {
        ink(tag, x, y, numbers, color, 15);
        ink(numberAt(value, 3), x + 20, y, numbers, paper, split - 43);
      };
      row("A", a.values[j], 451, mint);
      row("B", b.values[j], 470, tangerine);
      row("Δ", b.values[j] - a.values[j], 489, dim);
    } else
      ink(
        numberAt(end?.values[j], 3) + " " + s.unit,
        x,
        467,
        "500 19px " + mono,
        paper,
        split - 24,
      );
  }
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((image) => (image ? resolve(image) : reject(new Error("PNG"))), "image/png"),
  );
}
