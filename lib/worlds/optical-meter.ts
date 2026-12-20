import { instrumentTexture } from "./experience-art";
import { couplingPower, sigmaX, sigmaY } from "./coupling";
import { instrumentReader, onTape, type InstrumentPoint } from "./measure-feed";
import type { WorldFrame } from "./types";
const mint = "#6cf5dc",
  sand = "#ffc175",
  paper = "#e4fbff",
  ash = "#94b8c6";
const extent = 34,
  plot = 624,
  scale = plot / (extent * 2),
  left = 70,
  top = 100;
const cx = left + plot / 2,
  cy = top + plot / 2;
const fieldX = (x: number) => cx + x * scale,
  fieldY = (y: number) => cy - y * scale;
const density = (v: number) => {
  const stops = [
    [0, 5, 17, 33],
    [0.018, 12, 38, 68],
    [0.08, 35, 78, 127],
    [0.26, 61, 139, 157],
    [0.52, 67, 222, 197],
    [0.68, 200, 235, 160],
    [0.85, 254, 184, 74],
    [0.97, 255, 103, 51],
    [1.01, 255, 239, 190],
  ];
  const i = stops.findIndex((a) => v < a[0]);
  const a = stops[i - 1],
    b = stops[i];
  const mix = (v - a[0]) / (b[0] - a[0]);
  return "rgb(" + [1, 2, 3].map((j) => Math.round(a[j] + mix * (b[j] - a[j]))).join(",") + ")";
};
export function opticalMeter() {
  const read = instrumentReader(),
    points: InstrumentPoint[] = [];
  const front = instrumentTexture(1164, 808);
  const c = front.ink;
  const grid = document.createElement("canvas");
  grid.width = plot;
  grid.height = plot;
  const ctx = grid.getContext("2d")!;
  ctx.fillStyle = "#081827";
  ctx.fillRect(0, 0, plot, plot);
  ctx.setTransform(sigmaX * scale, 0, 0, sigmaY * scale, plot / 2, plot / 2);
  const spectrum = ctx.createRadialGradient(0, 0, 0, 0, 0, 3.1);
  for (let i = 0; i <= 200; i++)
    spectrum.addColorStop(i / 200, density(Math.exp(-(((3.1 * i) / 200) ** 2))));
  ctx.fillStyle = spectrum;
  ctx.fillRect(-4, -4, 8, 8);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  function label(x: number, y: number, value: string, color = paper, size = 30, right = false) {
    c.fillStyle = color;
    c.font = "bold " + size + "px Consolas,monospace";
    c.textAlign = right ? "right" : "left";
    c.fillText(value, x, y);
  }
  function line(x: number, y: number, x2: number, y2: number, color: string, width = 2) {
    c.beginPath();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.stroke();
  }
  const offset = (u: number) => (u >= 0 ? "+" : "") + u.toFixed(2) + " mm";
  let last = -1,
    prev = false;
  return {
    front,
    update(f: WorldFrame, diagram: boolean, selected: boolean) {
      if (!onTape(f) && f.t < last) {
        points.length = 0;
        last = -1;
      }
      const add = (p: InstrumentPoint) => {
        points.push({ ...p });
        while (points.length && (points.length > 640 || points[0].t < p.t - 4)) points.shift();
      };
      if (
        !read(f, add, ({ oldest, end }) => {
          points.length = 0;
          last = -1;
          return Math.max(oldest, end - 640);
        })
      )
        add({ t: f.t, x: f.planeX, y: f.planeY, z: f.metric });
      if (
        !front.fit(selected ? 1 : 0.5) &&
        !onTape(f) &&
        f.t - last < (selected ? 0.03 : 0.087) &&
        prev === diagram
      )
        return;
      last = onTape(f) ? -1 : f.t;
      prev = diagram;
      c.fillStyle = "#08171f";
      c.fillRect(0, 0, 1164, 808);
      c.fillStyle = "#132b38";
      c.fillRect(0, 0, 1164, 79);
      label(42, 54, diagram ? "XY  /  COUPLING MAP" : "XY  /  MODE OVERLAP", paper, 38);
      label(1120, 54, "RX  /  RELATIVE", mint, 32, true);
      c.lineWidth = 1.5;
      c.drawImage(grid, left, top);
      const u = fieldX(f.planeX),
        v = fieldY(f.planeY);
      for (let i = -30; i <= 30; i += 10) {
        const x = fieldX(i),
          y = fieldY(i),
          ink = i ? "#88b7bf44" : "#bbfff5a6";
        line(left, y, left + plot, y, ink);
        line(x, top, x, top + plot, ink);
        label(left - 9, y + 9, i.toString(), ash, 24, true);
        label(x + 12, top + plot + 35, i.toString(), ash, 24, true);
      }
      c.save();
      c.beginPath();
      c.rect(left, top, plot, plot);
      c.clip();
      for (const r of [0.1, 0.5, 0.9]) {
        const x = Math.sqrt(-Math.log(r)) * scale;
        c.beginPath();
        c.ellipse(cx, cy, x * sigmaX, x * sigmaY, 0, 0, Math.PI * 2);
        c.strokeStyle = "#c8ffefbb";
        c.lineWidth = 2;
        c.stroke();
      }
      if (diagram) {
        c.beginPath();
        for (const p of points) c.lineTo(fieldX(p.x), fieldY(p.y));
        c.strokeStyle = "#fff8e6";
        c.lineWidth = 4;
        c.stroke();
        line(u, top, u, top + plot, "#fdfdfba8");
        line(left, v, left + plot, v, "#fdfdfba8");
      } else {
        c.beginPath();
        c.ellipse(u, v, sigmaX * scale * 0.5, sigmaY * scale * 0.5, 0, 0, Math.PI * 2);
        c.fillStyle = "#ff8a4f83";
        c.fill();
        c.strokeStyle = sand;
        c.lineWidth = 3;
        c.stroke();
      }
      for (const [r, stroke, width] of [
        [18, "#06151b", 10],
        [18, "#fff6de", 5],
        [3, "#ffffff", 5],
      ] as const) {
        c.beginPath();
        c.arc(u, v, r, 0, Math.PI * 2);
        c.strokeStyle = stroke;
        c.lineWidth = width;
        c.stroke();
      }
      c.restore();
      label(694, 789, "X, Y   /   mm", ash, 23, true);
      label(744, 153, "POWER", ash);
      label(1126, 238, f.metric.toFixed(2) + "%", f.metric > 87 ? mint : sand, 77, true);
      for (let j = 0; j < 36; j++) {
        c.fillStyle = f.metric > (100 * j) / 36 ? (j > 30 ? mint : sand) : "#224253";
        c.fillRect(746 + j * 10.29, 266, 8, 29);
      }
      for (const [i, value] of [f.planeX, f.planeY].entries()) {
        label(744, 378 + i * 65, i ? "Y" : "X", mint, 37);
        label(1122, 378 + i * 65, offset(value), paper, 42, true);
      }
      label(744, 537, diagram ? "P  /  4.0 s" : "P  /  X   (mm)", ash, 31);
      const x = 743,
        y = 574,
        width = 375,
        height = 147;
      for (let j = 0; j < 5; j++)
        line(x + (width * j) / 4, y, x + (width * j) / 4, y + height, "#254858");
      for (let j = 0; j < 3; j++)
        line(x, y + (height * j) / 2, x + width, y + (height * j) / 2, "#254858");
      c.strokeStyle = mint;
      c.lineWidth = 5;
      c.beginPath();
      if (diagram) {
        for (const p of points)
          c.lineTo(x + width * (1 - (f.t - p.t) / 4), y + height * (1 - p.z / 100));
      } else {
        for (let j = 0; j <= 120; j++)
          c.lineTo(
            x + (width * j) / 120,
            y + height * (1 - couplingPower((j / 60 - 1) * extent, f.planeY) / 100),
          );
      }
      c.stroke();
      const pos = x + width * (diagram ? 1 : 0.5 + (0.5 * f.planeX) / extent);
      line(pos, y, pos, y + height, "#ffc577aa", 2);
      c.beginPath();
      c.arc(pos, y + height * (1 - 0.01 * f.metric), 9, 0, Math.PI * 2);
      c.fillStyle = sand;
      c.fill();
      label(x, 765, diagram ? "-4 s" : "-34", ash, 27);
      label(x + width, 765, diagram ? "NOW" : "+34", ash, 27, true);
      front.publish();
    },
  };
}
