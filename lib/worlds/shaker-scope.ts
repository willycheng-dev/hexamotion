import { instrumentTexture } from "./experience-art";
import { instrumentReader, onTape, type InstrumentPoint } from "./measure-feed";
import type { WorldFrame } from "./types";

/** Absolute displacement transmissibility of the linear SDOF reference.
 * The measured EW-RMS ratio includes transients and servo limitations. */
export function steadyState(f: number, damping: number) {
  const r = f / 1.02,
    c = 2 * damping * r;
  return Math.hypot(1, c) / Math.hypot(1 - r * r, c);
}
/** Maximum of absolute transmissibility. The damped peak is below 1.02 Hz. */
export function resonantPeak(damping: number) {
  return 1.02 * Math.sqrt(2 / (1 + Math.sqrt(1 + 8 * damping * damping)));
}
export function vibrationScope() {
  const read = instrumentReader(),
    window: InstrumentPoint[] = [];
  const pulse = instrumentTexture(1040, 741);
  const c = pulse.ink;
  let last = -1,
    study = false,
    tracking = false;
  const gold = "#ffb564",
    ice = "#67f1de",
    pale = "#e7f3f5",
    muted = "#8faebd",
    blue = "#305362";
  function line(a: number, b: number, x: number, y: number, stroke = blue, width = 2) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(a, b);
    c.lineTo(x, y);
    c.stroke();
  }
  function text(x: number, y: number, v: string, tone = muted, size = 31, right = false) {
    c.fillStyle = tone;
    c.font = "bold " + size + "px Consolas";
    c.textAlign = right ? "right" : "left";
    c.fillText(v, x, y);
  }
  function meter(f: WorldFrame, plot: boolean) {
    c.fillStyle = "#0b1a21";
    c.fillRect(0, 0, 1040, 741);
    c.fillStyle = "#132f3e";
    c.fillRect(0, 0, 1040, 93);
    text(38, 62, plot ? "FREQUENCY RESPONSE" : "X  /  DISPLACEMENT", pale, 41);
    text(994, 62, f.frequency.toFixed(2) + " Hz", ice, 43, true);
    const gridX = 87,
      gridY = 168,
      w = 869,
      h = 386;
    c.fillStyle = "#0a141d";
    c.fillRect(gridX, gridY, w, h);
    for (let i = 0; i <= 10; i++)
      line(gridX + (w * i) / 10, gridY, gridX + (w * i) / 10, gridY + h);
    for (let j = 0; j <= 6; j++) line(gridX, gridY + (h * j) / 6, gridX + w, gridY + (h * j) / 6);
    const circle = (x: number, y: number, r: number, color: string) => {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    };
    if (plot) {
      const bluegreen = "#66d7cf",
        amber = "#ffb471";
      const px = (hz: number) => gridX + (w * (hz - 0.4)) / 1.2;
      const ymax = Math.max(
        13.5,
        1.5 * Math.ceil(Math.max(f.metric, ...window.map((p) => p.w ?? 0)) / 1.5),
      );
      const py = (r: number) => gridY + h * (1 - Math.min(ymax, r) / ymax);
      const natural = 1.02,
        steady = steadyState(f.frequency, f.damping);
      text(87, 142, tracking ? "MODEL" : "MODEL   /   STEADY", bluegreen);
      text(949, 142, tracking ? "RMS  /  4 s TRACE" : "MEASURED RMS", amber, 31, true);
      for (let i = 0; i <= 4; i++)
        text(gridX + (w * i) / 4, 598, (0.4 + 0.3 * i).toFixed(1), muted, 28);
      for (let i = 0; i < 5; i++) text(69, py(i * 3) + 8, (i * 3).toFixed(0), muted, 28, true);
      c.setLineDash([11, 7]);
      line(px(natural), gridY, px(natural), gridY + h, "#abd3d7", 2.6);
      c.setLineDash([]);
      text(px(natural) + 16, gridY + 43, "1.02 Hz", muted, 28);
      const resonant = resonantPeak(f.damping),
        top = steadyState(resonant, f.damping);
      if (tracking) {
        const gradient = c.createLinearGradient(0, py(top), 0, py(0));
        gradient.addColorStop(0, "#32979383");
        gradient.addColorStop(1, "#34708013");
        c.beginPath();
        c.moveTo(gridX, py(0));
        for (let i = 0; i <= 260; i++) {
          const x = 0.4 + (1.2 * i) / 260;
          c.lineTo(px(x), py(steadyState(x, f.damping)));
        }
        c.lineTo(gridX + w, py(0));
        c.closePath();
        c.fillStyle = gradient;
        c.fill();
        // The history pairs each time-local measured ratio with its command
        // frequency. It is a sweep history, not a fitted transfer function.
        c.beginPath();
        c.lineWidth = 4.3;
        c.strokeStyle = "#d28c4f";
        for (const p of window) c.lineTo(px(p.z), py(p.w ?? 0));
        c.stroke();
        line(gridX, py(top), px(resonant), py(top), "#68c4c991", 2);
        circle(px(resonant), py(top), 12, ice);
        circle(px(resonant), py(top), 5, blue);
        text(292, 142, "PEAK  " + resonant.toFixed(3) + " Hz", ice, 31);
      }
      c.beginPath();
      c.strokeStyle = bluegreen;
      c.lineWidth = 5;
      for (let i = 0; i <= 260; i++) {
        const x = 0.4 + (1.2 * i) / 260;
        c.lineTo(px(x), py(steadyState(x, f.damping)));
      }
      c.stroke();
      line(px(f.frequency), py(steady), px(f.frequency), py(f.metric), gold, 3.67);
      circle(px(f.frequency), py(steady), 9, ice);
      circle(px(f.frequency), py(f.metric), 11, gold);
      text(76, 686, "ζ  " + f.damping.toFixed(3), pale, 37);
      text(379, 686, steady.toFixed(2) + "×", ice, 42);
      text(951, 686, f.metric.toFixed(2) + "×", gold, 54, true);
    } else {
      text(85, 144, "CH1  /  DRIVE", ice);
      text(932, 144, "CH2  /  MASS", gold, 31, true);
      let peak = 0.009;
      for (const { x, y } of window) peak = Math.max(peak, Math.abs(x), Math.abs(y));
      const range = Math.ceil(peak / 0.005) * 5;
      for (let i = -1; i <= 1; i++)
        text(66, gridY + h * (1 - i) * 0.5 + 10, (i * range).toFixed(0), muted, 26, true);
      text(gridX, 597, "mm", muted, 27);
      text(gridX + w, 597, "4.0 s", muted, 27, true);
      line(gridX, gridY + h * 0.5, gridX + w, gridY + h * 0.5, "#5a7b84");
      const xpos = (p: InstrumentPoint) => gridX + w * (1 - (f.t - p.t) * 0.25);
      const ypos = (m: number) => gridY + h * (0.5 - (0.5 * m * 1000) / range);
      if (tracking && window.length) {
        const high = window.reduce((a, b) => (a.y >= b.y ? a : b));
        const low = window.reduce((a, b) => (a.y <= b.y ? a : b));
        if (high.y - low.y > 0.0001) {
          const x1 = xpos(high),
            x2 = xpos(low),
            y1 = ypos(high.y),
            y2 = ypos(low.y);
          c.fillStyle = "#ffb5640e";
          c.fillRect(gridX, y1, w, y2 - y1);
          c.setLineDash([11, 7]);
          line(gridX, y1, gridX + w, y1, "#db9f67b8", 2.3);
          line(gridX, y2, gridX + w, y2, "#db9f67b8", 2.3);
          c.setLineDash([]);
          for (const [x, y] of [
            [x1, y1],
            [x2, y2],
          ]) {
            circle(x, y, 13, gold);
            circle(x, y, 8, "#281c19");
          }
          text(334, 597, "CH2  p-p   " + ((high.y - low.y) * 1000).toFixed(2) + " mm", gold, 31);
        }
      }
      c.save();
      c.beginPath();
      c.rect(gridX - 11, gridY - 9, w + 22, h + 18);
      c.clip();
      for (const channel of ["x", "y"] as const) {
        let j = 0,
          k = 0;
        c.beginPath();
        c.lineWidth = 5;
        c.strokeStyle = channel === "x" ? ice : gold;
        for (const p of window) {
          j = xpos(p);
          k = ypos(p[channel]);
          c.lineTo(j, k);
        }
        c.stroke();
        if (window.length) circle(j, k, 8, c.strokeStyle);
      }
      c.restore();
      text(86, 688, "ζ " + f.damping.toFixed(3), pale, 39);
      text(418, 688, "RMS  GAIN", muted, 33);
      text(950, 688, f.metric.toFixed(2) + "×", gold, 56, true);
    }
    pulse.publish();
  }
  return {
    map: pulse,
    update(f: WorldFrame, response: boolean, scale: number, tracer = true) {
      if (!onTape(f) && f.t < last) {
        window.length = 0;
        last = -1;
      }
      const append = (p: InstrumentPoint) => {
        window.push({ ...p });
        while (window.length && window[0].t < p.t - 4) window.shift();
      };
      if (
        !read(f, append, ({ oldest, end }) => {
          window.length = 0;
          last = -1;
          return Math.max(oldest, end - 492);
        })
      )
        append({ t: f.t, x: f.deckX, y: f.deckX + f.specimen, z: f.frequency, w: f.metric });
      if (
        !pulse.fit(scale) &&
        !onTape(f) &&
        f.t - last < 0.037 &&
        response === study &&
        tracking === tracer
      )
        return;
      tracking = tracer;
      last = onTape(f) ? -1 : f.t;
      study = response;
      meter(f, response);
    },
    previous(index: number) {
      return window.at(-1 - index * 7);
    },
  };
}
