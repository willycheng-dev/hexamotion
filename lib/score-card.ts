import { emblem } from "./emblem";
import { CHALLENGES, type PlayResult } from "./play-session";
import { MAZES, MAZE_BOUNDARY, type Wall } from "./mazes";
import type { Point2 } from "./drawn-path";

/** Draw a real device-local run. No name, device ID or analytics are embedded.
 * The course and trace use the same millimetre transform as the 3D deck. */
export async function scoreCard(result: PlayResult): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 1000;
  const ctx = canvas.getContext("2d")!;
  const m = MAZES.find((maze) => maze.id === result.key);
  const c = CHALLENGES.find((challenge) => challenge.id === result.key);
  const sans = 'system-ui,"Microsoft JhengHei",sans-serif',
    mono = "HexaMono,Consolas,monospace";
  const paper = "#edf6fa",
    dull = "#a2b5c8",
    amber = "#ff9259",
    aqua = "#79f1d4";
  const tone = result.success ? aqua : amber;
  await Promise.allSettled([
    document.fonts.load("italic 700 80px StudioCond"),
    document.fonts.load("500 36px HexaMono"),
  ]);
  function label(
    value: string,
    x: number,
    y: number,
    font: string,
    ink: string | CanvasGradient,
    width: number,
    align: CanvasTextAlign = "left",
  ) {
    ctx.font = font;
    ctx.fillStyle = ink;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, width);
  }
  function stroke(x: number, y: number, a: number, b: number, color: string, width = 2) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(a, b);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function circle(x: number, y: number, r: number, color: string, line: number, fill?: string) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (line) {
      ctx.strokeStyle = color;
      ctx.lineWidth = line;
      ctx.stroke();
    }
  }
  const bg = ctx.createLinearGradient(0, 0, 1360, 870);
  bg.addColorStop(0, "#182430");
  bg.addColorStop(0.46, "#0c131c");
  bg.addColorStop(1, "#111d26");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1600, 1000);
  const top = ctx.createRadialGradient(1470, 74, 3, 1470, 74, 920);
  top.addColorStop(0, result.success ? "#44f3d31f" : "#fd9a551c");
  top.addColorStop(1, "#131f2700");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, 1600, 1000);
  ctx.fillStyle = amber;
  ctx.fillRect(0, 0, 1600, 7);
  stroke(76, 144, 1524, 144, "#486072", 1.5);
  stroke(76, 896, 1524, 896, "#354958");
  emblem(ctx, 105, 83, 69);
  label("HEXA", 153, 105, "italic 700 59px StudioCond,sans-serif", paper, 118);
  label(
    "MOTION",
    153 + Math.min(ctx.measureText("HEXA").width, 118),
    105,
    "italic 700 59px StudioCond,sans-serif",
    amber,
    190,
  );
  label(
    "HX–06   /   " + (m ? "MAZE" : "CHALLENGE") + "     •     240 Hz",
    1520,
    94,
    "500 25px " + mono,
    dull,
    770,
    "right",
  );
  label(result.title, 78, 269, "700 61px " + sans, paper, 685);
  const accent = ctx.createLinearGradient(115, 335, 285, 541);
  accent.addColorStop(0, "#ffffff");
  accent.addColorStop(1, tone);
  label(String(result.score), 72, 533, "italic 700 287px StudioCond,sans-serif", accent, 573);
  const end = 72 + Math.min(ctx.measureText(String(result.score)).width, 573);
  label("PTS", end + 26, 528, "600 32px " + mono, tone, 92);
  // Machined medal with engraved centre and graduated bezel.
  const rank = result.success
    ? result.score >= 850
      ? "I"
      : result.score >= 650
        ? "II"
        : "III"
    : "–";
  const ink = result.success
    ? result.score >= 850
      ? "#ffd78f"
      : result.score >= 650
        ? "#dde6f3"
        : "#ff9969"
    : dull;
  const cx = 128,
    cy = 631;
  circle(cx, cy, 46, ink, 2, "#0c141d");
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18;
    stroke(
      cx + Math.cos(a) * 40,
      cy + Math.sin(a) * 40,
      cx + Math.cos(a) * 34,
      cy + Math.sin(a) * 34,
      ink,
      1.7,
    );
  }
  circle(cx, cy, 31, ink, 1, ink + "23");
  label(rank, cx, cy + 11, "700 31px " + mono, ink, 48, "center");
  label(result.medal, 202, 624, "700 31px " + sans, ink, 498);
  label(result.reason, 202, 666, "500 24px " + sans, dull, 514);
  const metrics = [
    ["完成時間", result.elapsed.toFixed(2), "s"],
    ["碰撞", result.collisions.toString(), "×"],
    result.workJ !== undefined
      ? ["六腿機械功", result.workJ.toFixed(1), "J"]
      : ["均方根誤差", (result.rms * 1000).toFixed(1), "mm"],
  ];
  stroke(78, 724, 736, 724, "#394a57");
  for (const [j, [name, value, unit]] of metrics.entries()) {
    const x = [81, 323, 509][j];
    label(name, x, 778, "500 23px " + sans, dull, j === 1 ? 145 : 220);
    label(value, x, 844, "600 43px " + mono, paper, 157);
    label(
      unit,
      x + Math.min(ctx.measureText(value).width, 157) + 10,
      844,
      "500 23px " + mono,
      dull,
      56,
    );
  }
  // A plotted clearance map. Sliding gates show their measured final offsets.
  ctx.save();
  ctx.translate(1168, 520);
  if (!m) {
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 326);
    gradient.addColorStop(0, "#162938");
    gradient.addColorStop(1, "#060c13");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, 327, 0, 2 * Math.PI);
    ctx.fill();
    circle(0, 0, 327, "#506778", 2);
    for (let j = 0; j < 120; j++) {
      ctx.save();
      ctx.rotate((j * Math.PI) / 60);
      stroke(0, 334, 0, j % 10 ? 341 : 355, j % 10 ? "#506677" : amber, j % 10 ? 2 : 4);
      ctx.restore();
    }
  } else {
    ctx.fillStyle = "#09131c";
    ctx.beginPath();
    ctx.roundRect(-344, -344, 688, 688, 36);
    ctx.fill();
    ctx.strokeStyle = "#354858";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const k = m ? 1610 : 1400;
  ctx.save();
  ctx.beginPath();
  if (m) ctx.rect(-310, -310, 620, 620);
  else ctx.arc(0, 0, 324, 0, Math.PI * 2);
  ctx.clip();
  const mm = k / 1000;
  for (let i = -260; i <= 260; i += 20) {
    const ink = i === 0 ? "#3f5867" : "#223542";
    stroke(i * mm, -340, i * mm, 340, ink, 1.15);
    stroke(-340, i * mm, 340, i * mm, ink, 1.15);
  }
  const map = (a: Point2): [number, number] => [k * a.x, -k * a.y];
  if (m) {
    const bar = (q: Wall, color: string) => {
      const [x, y] = map(q);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x - (q.w * k) / 2, y - (q.d * k) / 2, q.w * k, q.d * k, 5);
      ctx.fill();
    };
    for (const h of m.holes) {
      bar(h, "#ff7759");
      bar({ ...h, w: h.w - 0.007, d: h.d - 0.007 }, "#01050a");
    }
    for (const q of [...MAZE_BOUNDARY, ...m.walls]) bar(q, "#849aac");
    for (const [j, q] of (m.gates ?? []).entries())
      bar({ ...q, x: q.x + (result.gateOffsets?.[j] ?? 0) }, amber);
    for (const p of m.checkpoints) circle(...map(p), k * 0.026, "#536e7e", 2);
    circle(...map(m.goal), k * 0.027, "#ffb97c", 4, "#ff7b3619");
  } else if (c) {
    for (const r of [0.05, 0.1, 0.15, 0.2]) circle(0, 0, k * r, "#3d5361", 1.5);
    if (c.id === "sea") circle(0, 0, k * 0.18, amber, 3);
    else circle(...map(c.target), k * 0.015, amber, 3, "#ff873427");
  }
  if (result.trace.length) {
    ctx.beginPath();
    ctx.moveTo(...map(result.trace[0]));
    for (const p of result.trace.slice(1)) ctx.lineTo(...map(p));
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = 15;
    ctx.strokeStyle = "#050b12ca";
    ctx.stroke();
    ctx.shadowBlur = 18;
    ctx.shadowColor = tone;
    ctx.lineWidth = 6;
    ctx.strokeStyle = tone;
    ctx.stroke();
    ctx.shadowBlur = 0;
    const from = map(result.trace[0]),
      to = map(result.trace.at(-1)!);
    circle(...from, 10, tone, 4, "#0b151a");
    circle(...to, 15, "#ffffff", 3, tone);
    circle(...to, 24, tone, 2);
  }
  ctx.restore();
  ctx.restore();
  label("我的實際滾球軌跡", 1168, 956, "600 23px " + sans, dull, 675, "center");
  label("一起來挑戰六軸平台！", 78, 956, "600 24px " + sans, paper, 628);
  return new Promise((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(new Error("成績卡無法建立"))), "image/png"),
  );
}
