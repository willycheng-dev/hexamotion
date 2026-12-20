import { flightCombiner, pilot } from "./combiner";
import * as T from "three";
import {
  mat,
  instrumentTexture,
  tex,
  batch,
  box,
  wire,
  tube,
  group,
  glow,
  mesh,
  ring,
  type XYZ,
} from "./experience-art";
import type { WorldFrame } from "./types";
import { cabin } from "./shot";

const deg = 180 / Math.PI;
const white = "#e5f5ed",
  cyan = "#5ee6fe",
  green = "#89fdb2",
  amber = "#ffcf60";
const digits = (n: number, places = 3) => Math.round(n).toString().padStart(places, "0");

function display(c: CanvasRenderingContext2D, f: WorldFrame, altitude: number) {
  const rect = (x: number, y: number, w: number, h: number, color = white) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const text = (s: string, x: number, y: number, size = 13, color = white) => {
    c.fillStyle = color;
    c.font = "600 " + size + "px Consolas,monospace";
    c.textAlign = "center";
    c.fillText(s, x, y);
  };
  const segment = (a: number, b: number, x: number, y: number, color = white, l = 1.8) => {
    c.strokeStyle = color;
    c.lineWidth = l;
    c.beginPath();
    c.moveTo(a, b);
    c.lineTo(x, y);
    c.stroke();
  };
  const heading = (f.heading * deg + 3600 + 52.2) % 360;
  const feet = altitude / 0.3048;
  const speed = f.speed / 0.514444;
  const vertical = (f.speed * Math.sin(f.pitch) * 60) / 0.3048;
  rect(0, 0, 1024, 512, "#070d13");
  // Primary flight display
  c.save();
  c.beginPath();
  c.roundRect(83, 62, 338, 319, 40);
  c.clip();
  c.translate(249, 226);
  c.rotate(-f.roll);
  c.translate(0, f.pitch * deg * 6.1);
  const grad = c.createLinearGradient(0, -232, 0, 226);
  grad.addColorStop(0, "#0e4f9a");
  grad.addColorStop(0.498, "#41a3d0");
  grad.addColorStop(0.502, "#b97642");
  grad.addColorStop(1, "#734631");
  c.fillStyle = grad;
  c.fillRect(-320, -310, 640, 640);
  rect(-310, -1.2, 620, 2.4);
  for (let i = -14; i <= 14; i++) {
    if (i === 0) continue;
    const len = i % 4 === 0 ? 48 : i % 2 === 0 ? 26 : 13;
    rect(-len, i * 15.25 - 1, 2 * len, 1.7);
    if (i % 4 === 0)
      for (const k of [-1, 1]) text(String(Math.abs(i * 2.5)), k * 69, i * 15.25 + 5, 16);
  }
  c.restore();
  c.save();
  c.translate(249, 225);
  c.rotate(-f.roll);
  for (let a = -60; a <= 60; a += 10) {
    c.save();
    c.rotate(a / deg);
    rect(-1, -162, 2, a % 30 === 0 ? 19 : 9);
    c.restore();
  }
  c.restore();
  rect(239, 81, 20, 4, amber);
  rect(246, 80, 6, 9, amber);
  for (const k of [-1, 1]) {
    rect(249 + 105 * k, 222, -61 * k, 7, "#13202b");
    rect(249 + 105 * k, 223, -61 * k, 4, amber);
    rect(249 + 44 * k, 223, 4 * k, 18, amber);
  }
  rect(246, 221, 7, 7, amber);
  rect(161, 225 + f.y * 12, 177, 3, "#52ff8d");
  rect(248 + f.x * 13, 154, 3, 147, "#52ff8d");
  for (const j of [0, 1]) {
    const b = j ? 401 : 10,
      v = j ? feet : speed,
      step = j ? 100 : 10;
    rect(b, 66, 82, 319, "#364554");
    c.save();
    c.beginPath();
    c.rect(b, 66, 82, 319);
    c.clip();
    for (let i = -5; i <= 5; i++) {
      const val = (Math.floor(v / step) + i) * step,
        y = 225 - ((val - v) * 45) / step;
      text(digits(val), b + 41, y + 5, 16);
      rect(b + (j ? 0 : 69), y - 1, 13, 2);
      rect(b + (j ? 0 : 74), y + 21, 8, 2);
    }
    c.restore();
    rect(b - 3, 204, 88, 41, "#f3c659");
    rect(b, 207, 82, 35, "#080f14");
    text(digits(v), b + 41, 233, 24, green);
  }
  text("THR CLB", 69, 25, 17, green);
  text("HDG", 204, 25, 17, green);
  text("OP CLB", 321, 25, 17, green);
  text("1 FD 2", 439, 25, 17, green);
  text("QNH 1013", 425, 411, 15, cyan);
  text("M .42", 60, 409, 15, cyan);
  rect(60, 436, 382, 73, "#263440");
  for (let k = -4; k <= 4; k++) {
    const val = (Math.floor(heading / 10) + k) * 10,
      x = 249 + (val - heading) * 4.35;
    rect(x, 436, 2, 16);
    text(digits((val + 360) % 360), x, 473, 15);
  }
  rect(223, 429, 53, 44, "#0c1821");
  text(digits(heading), 249, 459, 22, green);
  text("V/S " + (vertical > 0 ? "+" : "") + digits(vertical, 1), 347, 407, 13, cyan);
  // Navigation display with rotating heading scale and range arcs.
  c.save();
  c.translate(768, 421);
  for (let i = 1; i <= 4; i++) {
    c.beginPath();
    c.arc(0, 0, 92 * i, Math.PI * 1.095, Math.PI * 1.905);
    c.lineWidth = i === 4 ? 2 : 1.65;
    c.strokeStyle = i === 4 ? white : "#477487";
    c.stroke();
    if (i < 4) text(i * 10 + "", 25, -i * 92 - 5, 15, cyan);
  }
  for (let a = -35; a < 39; a += 5) {
    c.save();
    const h = Math.floor(heading / 5) * 5 + a;
    c.rotate((h - heading) / deg);
    rect(-1, -368, 2, h % 10 === 0 ? 16 : 8);
    if (h % 10 === 0) text(digits((h + 360) % 360), 0, -377, 18);
    c.restore();
  }
  c.rotate(0.047 - f.heading * 0.21);
  segment(0, 0, -22, -213, green, 3.6);
  segment(-22, -213, 135, -330, green, 3.6);
  rect(-29, -220, 14, 14, green);
  text("ALP01", 15, -225, 16, cyan);
  c.restore();
  text("GS   " + digits(speed), 583, 24, 20, green);
  text("TRK   " + digits(heading), 952, 24, 19, cyan);
  text("40 NM", 583, 472, 16, cyan);
  text("HX 306", 944, 472, 16, green);
  rect(766, 376, 5, 68, amber);
  rect(735, 405, 67, 4, amber);
  rect(753, 432, 32, 4, amber);
}
function flightReadout() {
  const panel = instrumentTexture(512, 94);
  const c = panel.ink;
  const fields = ["GS    KT", "HDG     TRK", "ALT     FT", "V/S      FPM"];
  return {
    material: new T.MeshBasicMaterial({ map: panel }),
    update(f: WorldFrame) {
      const climb = (f.speed * Math.sin(f.pitch) * 60) / 0.3048;
      const data = [
        digits(f.speed / 0.514444),
        digits((360 + (Math.round(f.heading * deg + 52.2) % 360)) % 360),
        Math.round(f.altitude / 0.3048).toString(),
        (Math.round(climb) < 0 ? "-" : "+") + digits(Math.abs(climb), 4),
      ];
      c.fillStyle = "#111820";
      c.fillRect(0, 0, 512, 94);
      c.textAlign = "center";
      for (let i = 0; i < 4; i++) {
        const x = 66 + i * 125;
        c.fillStyle = "#e7deb3";
        c.font = "bold 14px Arial";
        c.fillText(fields[i], x, 18);
        c.fillStyle = "#040605";
        c.fillRect(x - 50, 25, 100, 42);
        c.font = "bold 32px Consolas";
        c.fillStyle = "#ffb955";
        c.fillText(data[i], x, 58, 96);
        c.font = "11px Arial";
        c.fillText(["A/THR", "NAV", "ALT", "FD"][i], x, 84);
      }
      panel.publish();
    },
  };
}

function secondary() {
  return tex(
    (c, w, h) => {
      c.fillStyle = "#091016";
      c.fillRect(0, 0, w, h);
      c.textAlign = "center";
      c.font = "14px Consolas";
      c.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const x = 71 + i * 110;
        c.fillStyle = white;
        c.fillText(i ? "EGT   °C" : "N1   %", x, 22);
        for (let j = 0; j < 2; j++) {
          const y = 83 + j * 101;
          c.strokeStyle = "#a2bec4";
          c.beginPath();
          c.arc(x, y, 40, -2.99, 0.6);
          c.stroke();
          c.strokeStyle = "#ff7446";
          c.beginPath();
          c.arc(x, y, 40, 0.41, 0.6);
          c.stroke();
          c.strokeStyle = green;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + 21 + j * 2, y - 32);
          c.stroke();
          c.fillStyle = green;
          c.fillText(i ? "622" : (72.8 + j * 0.1).toFixed(1), x, y + 23);
        }
      }
      c.fillStyle = cyan;
      c.fillText("CRZ     •     ENG", 128, 237);
    },
    256,
    256,
  );
}
function radio() {
  return tex(
    (c, w, h) => {
      c.fillStyle = "#27313a";
      c.fillRect(0, 0, w, h);
      c.textAlign = "center";
      c.font = "20px Arial";
      for (let i = 0; i < 2; i++) {
        const x = 128 + i * 256;
        c.fillStyle = "#f0debc";
        c.fillText(i ? "STBY" : "VHF • ACTIVE", x, 27);
        c.fillStyle = "#04090c";
        c.fillRect(x - 110, 44, 220, 71);
        c.font = "36px Consolas";
        c.fillStyle = amber;
        c.fillText(i ? "121.700" : "123.450", x, 90);
        c.font = "20px Arial";
      }
      for (let i = 0; i < 5; i++) {
        c.fillStyle = "#101c23";
        c.fillRect(20 + i * 98, 139, 81, 44);
        c.fillStyle = i === 0 ? green : white;
        c.fillText(["VHF1", "VHF2", "HF", "NAV", "ILS"][i], 61 + i * 98, 169);
      }
    },
    512,
    202,
  );
}

/** The cockpit is built in its own station at the pilot's eye. X points out of
 * the windscreen, Y up, Z starboard. The HUD and horizon read the same frame. */
export function flightDeck(scene: T.Scene, camera: T.PerspectiveCamera) {
  const g = group(scene);
  g.name = "HX-306 • Flight deck";
  g.visible = false;
  const shell = mat("#394753", 0.21, 0.61),
    trim = mat("#637385", 0.31, 0.53),
    black = mat("#121c24", 0.16, 0.49),
    resin = mat("#202930", 0.17, 0.72),
    metal = mat("#bdc7ce", 0.83, 0.25),
    lamp = glow("#69e199", 1.7),
    cream = mat("#e2e2d7", 0.33, 0.51);
  const screen = instrumentTexture(1024, 512);
  const c = screen.ink;
  const active = new T.MeshBasicMaterial({ map: screen, color: new T.Color(1.45, 1.45, 1.45) });
  const unit = flightReadout();
  const comm = new T.MeshBasicMaterial({ map: radio() });
  const engine = new T.MeshBasicMaterial({ map: secondary() });
  function lcd(m: T.Material, at: XYZ, width: number, height: number) {
    const panel = mesh(g, new T.PlaneGeometry(width, height), m, ...at);
    panel.rotation.y = -Math.PI / 2;
  }
  box(g, resin, [1.12, 0.755, 3.63], [1.224, -0.95, 0.4], 0.05);
  box(g, black, [0.56, 0.864, 5.26], [0.91, -0.958, 0.42], 0.034);
  box(g, resin, [0.88, 0.673, 2.5], [1.123, -0.83, -0.94], 0.041);
  box(g, shell, [0.85, 0.56, 3.15], [1.18, -0.476, 0.49], 0.037);
  box(g, resin, [0.57, 0.043, 3.34], [1.01, -0.154, 0.52], 0.016);
  box(g, black, [0.13, 0.053, 3.2], [0.761, -0.158, 0.48], 0.021);
  box(g, trim, [0.04, 0.087, 2.76], [0.75, -0.212, 0.43], 0.009);
  box(g, black, [0.033, 0.015, 2.73], [0.723, -0.254, 0.43], 0.007);
  box(g, shell, [0.125, 0.325, 2.98], [0.757, -0.417, 0.502], 0.018);
  box(g, resin, [0.04, 0.28, 0.563], [0.694, -0.42, 0.065], 0.011);
  lcd(active, [0.671, -0.422, 0.065], 0.514, 0.247);
  for (let i = 0; i < 3; i++) {
    box(g, black, [0.04, 0.274, 0.016], [0.663, -0.42, -0.191 + i * 0.256], 0.006);
    box(g, black, [0.061, 0.139, 0.151], [0.566, -0.338, 0.486 + 0.173 * i], 0.012);
    if (i === 0) lcd(comm, [0.533, -0.339, 0.485], 0.137, 0.061);
    else if (i === 1) lcd(engine, [0.533, -0.339, 0.66], 0.124, 0.114);
    else
      for (let k = -1; k <= 1; k++) {
        box(g, resin, [0.021, 0.098, 0.033], [0.526, -0.337, 0.831 + k * 0.047], 0.004);
        box(g, cream, [0.022, 0.023, 0.027], [0.511, -0.358, 0.831 + k * 0.047], 0.007);
      }
  }
  for (let i = 0; i < 4; i++) {
    box(g, black, [0.045, 0.175, 0.253], [0.694, -0.385, -0.333 - i * 0.249], 0.01);
    const z = -0.331 - i * 0.249;
    if (i === 0) {
      tube(g, resin, [0.668, -0.383, z], [0.646, -0.383, z], 0.081, 48);
      ring(g, metal, 0.069, 0.004, "x", [0.641, -0.383, z]);
      tube(g, black, [0.645, -0.383, z], [0.636, -0.383, z], 0.0655, 48);
      for (let j = 0; j < 12; j++) {
        const a = (Math.PI * j) / 6;
        box(
          g,
          cream,
          [0.002, 0.009, 0.002],
          [0.631, -0.383 + Math.cos(a) * 0.054, z + Math.sin(a) * 0.054],
        ).rotation.x = a;
      }
      tube(g, cream, [0.627, -0.383, z], [0.627, -0.358, z + 0.035], 0.002);
      tube(g, cream, [0.628, -0.383, z], [0.628, -0.34, z - 0.013], 0.0014);
    } else if (i === 1) lcd(comm, [0.665, -0.344, z], 0.204, 0.076);
    else
      for (let j = 0; j < 3; j++) {
        box(g, trim, [0.04, 0.118, 0.044], [0.655, -0.374, z - 0.086 + 0.079 * j], 0.006);
        box(g, resin, [0.04, 0.054, 0.032], [0.632, -0.381, z - 0.086 + 0.079 * j], 0.009);
      }
  }
  for (let i = 0; i < 3; i++) {
    box(g, resin, [0.062, 0.086, 0.4], [0.71, -0.204, 0.094 + 0.423 * i], 0.01);
    if (i === 0) lcd(unit.material, [0.677, -0.199, 0.094], 0.383, 0.067);
    else if (i === 1) lcd(comm, [0.677, -0.199, 0.517], 0.322, 0.068);
    else
      for (let j = 0; j < 4; j++) {
        box(g, black, [0.018, 0.064, 0.069], [0.675, -0.204, 0.785 + 0.084 * j], 0.004);
        box(g, trim, [0.018, 0.043, 0.054], [0.66, -0.204, 0.785 + 0.084 * j], 0.009);
      }
  }
  // Textured encoder edges, recessed toggles and paired annunciators.
  for (let i = 0; i < 28; i++) {
    const z = (i - 8) * 0.086,
      x = z < -0.1 ? 0.72 : 0.673;
    if (i >= 7 && i <= 21) {
      tube(g, black, [x, -0.248, z], [x - 0.029, -0.248, z], 0.019, 28);
      tube(g, trim, [x - 0.03, -0.248, z], [x - 0.05, -0.248, z], 0.016, 16, 0.014);
      ring(g, metal, 0.015, 0.0017, "x", [x - 0.042, -0.248, z]);
      box(g, cream, [0.002, 0.009, 0.0025], [x - 0.051, -0.24, z]);
    } else {
      box(g, black, [0.042, 0.037, 0.059], [x, -0.208, z], 0.004);
      for (const a of [-1, 1]) {
        box(g, trim, [0.021, 0.028, 0.022], [x - 0.019, -0.208, z + a * 0.013], 0.004);
        box(g, lamp, [0.003, 0.003, 0.014], [x - 0.032, -0.203, z + a * 0.013]);
      }
    }
  }
  for (let i = 0; i < 9; i++)
    tube(
      g,
      metal,
      [0.673, -0.147, -0.84 + i * 0.312],
      [0.673, -0.14, -0.84 + i * 0.312],
      0.0045,
      8,
    );
  // Windshield frame curves toward the side panes and the front intercept.
  for (const z of [-0.766, 0.67, 1.95]) {
    wire(
      g,
      black,
      [
        [1.23, -0.16, z],
        [1.14, 0.055, z],
        [0.868, 0.376, z],
        [0.512, 0.491, z],
      ],
      0.056,
    );
    wire(
      g,
      shell,
      [
        [1.197, -0.16, z],
        [1.106, 0.055, z],
        [0.842, 0.376, z],
        [0.491, 0.491, z],
      ],
      0.052,
    );
    wire(
      g,
      trim,
      [
        [1.146, -0.145, z],
        [1.056, 0.049, z],
        [0.804, 0.364, z],
        [0.491, 0.464, z],
      ],
      0.01,
    );
    for (let j = 0; j < 4; j++)
      tube(
        g,
        metal,
        [1.04 - 0.061 * j, 0.044 + j * 0.076, z],
        [1.054 - 0.061 * j, 0.044 + j * 0.076, z],
        0.0048,
        8,
      );
  }
  box(g, resin, [0.88, 0.09, 3.46], [0.45, 0.45, 0.5], 0.04);
  box(g, shell, [0.58, 0.115, 3.45], [0.485, 0.471, 0.5], 0.033);
  box(g, shell, [0.284, 0.062, 1.95], [0.495, 0.425, 0.347], 0.02);
  for (let i = 0; i < 18; i++) {
    const z = -0.482 + 0.096 * i;
    box(g, black, [0.142, 0.01, 0.073], [0.517, 0.391, z], 0.004);
    for (let j = 0; j < 2; j++) {
      const x = 0.466 + j * 0.086;
      box(g, trim, [0.054, 0.011, 0.056], [x, 0.384, z], 0.002);
      box(g, resin, [0.042, 0.011, 0.042], [x, 0.375, z], 0.004);
      if ((i + j) % 3 === 0) box(g, lamp, [0.004, 0.002, 0.028], [x - 0.012, 0.368, z]);
    }
  }
  box(g, shell, [1.62, 0.855, 0.103], [0.54, -0.534, -0.839], 0.02);
  box(g, resin, [1.53, 0.057, 0.157], [0.564, -0.147, -0.849], 0.015);
  box(g, shell, [1.78, 0.43, 0.25], [0.486, -0.341, -0.914], 0.022);
  box(g, black, [0.164, 0.029, 0.33], [0.916, -0.116, -0.411], 0.016);
  box(g, resin, [0.156, 0.017, 0.326], [0.916, -0.097, -0.411], 0.012);
  for (let i = 0; i < 12; i++)
    box(g, black, [0.12, 0.005, 0.012], [0.917, -0.088, -0.541 + i * 0.024]);
  tube(g, black, [1.244, -0.146, -0.622], [1.28, -0.105, -0.113], 0.008);
  tube(g, black, [1.28, -0.105, -0.113], [1.297, -0.08, 0.29], 0.006);
  tube(g, metal, [1.246, -0.139, -0.621], [1.263, -0.089, 0.15], 0.002);
  tube(g, black, [1.282, -0.098, -0.051], [1.297, -0.069, -0.051], 0.009);
  tube(g, black, [1.244, -0.144, -0.619], [1.268, -0.151, -0.621], 0.017);
  tube(g, black, [1.279, -0.076, -0.342], [1.31, -0.053, 0.268], 0.006);
  box(g, shell, [0.37, 0.473, 0.33], [0.406, -0.631, 0.525], 0.028);
  box(g, resin, [0.472, 0.025, 0.278], [0.418, -0.389, 0.528], 0.012);
  for (const z of [0.48, 0.571]) {
    box(g, trim, [0.28, 0.022, 0.062], [0.382, -0.379, z], 0.008);
    box(g, black, [0.24, 0.026, 0.023], [0.382, -0.374, z], 0.006);
    tube(g, metal, [0.447, -0.375, z], [0.505, -0.304, z], 0.011);
    tube(g, black, [0.512, -0.304, z - 0.034], [0.512, -0.304, z + 0.034], 0.029, 22);
  }
  // The wide camera sees the second seat and the fascia return.
  box(g, resin, [1.294, 1.056, 0.991], [0.85, -0.683, 2.26], 0.036);
  box(g, black, [1.708, 0.183, 0.152], [0.61, -0.217, 1.792], 0.031);
  box(g, black, [0.054, 0.302, 0.618], [0.685, -0.425, 1.231], 0.012);
  for (const z of [1.09, 1.376]) {
    box(g, trim, [0.017, 0.269, 0.278], [0.657, -0.42, z], 0.006);
    lcd(z === 1.09 ? engine : comm, [0.646, -0.42, z], 0.257, z === 1.09 ? 0.246 : 0.126);
  }
  box(g, resin, [0.115, 0.34, 0.788], [0.715, -0.418, -1.27], 0.018);
  batch(g);
  const collimate = flightCombiner(g);
  g.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  const fill = new T.PointLight(0xfdddac, 0.17, 1.5);
  fill.position.set(0.31, -0.06, 0.1);
  g.add(fill);
  let updated = -1,
    compact = false;
  return {
    update(
      visible: boolean,
      aspect: number,
      f: WorldFrame,
      seat: T.Object3D,
      alt: number,
      dusk: boolean,
      tiny: boolean,
      instant: boolean,
    ) {
      g.visible = visible;
      if (!visible) return;
      g.position.copy(seat.position);
      g.quaternion.copy(seat.quaternion);
      // Keep both outboard readouts inside the pilot frame down to a 1:3
      // viewport. Re-centre on the glass before widening the vertical view.
      const bias = T.MathUtils.smoothstep(aspect, 0.53, 1.14);
      const minFov = 2 * T.MathUtils.radToDeg(Math.atan(0.322 / aspect));
      cabin(camera, aspect, g, pilot, [1, -0.243, 0.057 * bias], Math.max(59, minFov - 7.85));
      if (instant || tiny !== compact || Math.abs(updated - f.t) > 1 / 32) {
        compact = tiny;
        collimate(f, alt, dusk, tiny);
        unit.update(f);
        display(c, f, alt);
        screen.publish();
        updated = f.t;
      }
      fill.intensity = dusk ? 0.108 : 0.176;
    },
  };
}
