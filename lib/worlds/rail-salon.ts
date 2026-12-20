import { onTape } from "./measure-feed";
import * as T from "three";
import {
  batch,
  box,
  glow,
  group,
  instrumentTexture,
  mat,
  mesh,
  ring,
  seeded,
  tex,
  tube,
  turn,
  wire,
} from "./experience-art";
import { strapLength } from "./track-route";
import type { WorldFrame } from "./types";

const tau = 2 * Math.PI;
const face = -Math.PI / 2;

/** The transverse view has a soft lip around the glass. Keep the laminated
 * window, its gasket, the frit and the sunblind at distinct depths. */
function trim(
  parent: T.Object3D,
  m: T.Material,
  x: number,
  w: number,
  h: number,
  r: number,
  t: number,
) {
  const shape = (ex: number) => {
    const a = w * 0.5 + ex,
      b = h * 0.5 + ex,
      u = r + ex;
    const s = new T.Shape();
    s.moveTo(a - u, b);
    s.lineTo(-a + u, b);
    s.absarc(-a + u, b - u, u, Math.PI / 2, Math.PI, false);
    s.lineTo(-a, -b + u);
    s.absarc(-a + u, -b + u, u, Math.PI, Math.PI * 1.5, false);
    s.lineTo(a - u, -b);
    s.absarc(a - u, -b + u, u, Math.PI * 1.5, tau, false);
    s.lineTo(a, b - u);
    s.absarc(a - u, b - u, u, 0, Math.PI / 2, false);
    return s;
  };
  const rim = shape(t);
  rim.holes.push(shape(0));
  const g = new T.ExtrudeGeometry(rim, {
    curveSegments: 10,
    depth: 0.024,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    bevelSegments: 2,
  });
  const obj = mesh(parent, g, m, x, 1.528, 0);
  obj.rotation.y = face;
}

function walnut() {
  const rng = seeded(4901);
  const wood = tex(
    (ctx, w, h) => {
      const d = ctx.createImageData(w, h),
        a = d.data;
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const u = i / w,
            v = j / h,
            o = (i + j * w) * 4;
          const b =
            v * 43 +
            0.81 * Math.sin(u * 4 + v * 5) +
            0.3 * Math.cos(u * 2.1 - v * 18) +
            0.053 * Math.sin(u * 13.3 + 0.52 * v);
          const ring =
            Math.sin(b * 5 + v * v * 17) + Math.sin(b * 21 - 0.4 * Math.sin(3 * b + u * 2));
          const n =
            (rng() - 0.5) * 9 +
            ring * 3 +
            5 * Math.sin(4 * b) +
            4 * Math.sin(b * 0.83 - u) +
            2 * Math.sin(v * 1401) +
            3 * Math.sin(9 * v + 0.81);
          a[o] = 117 + 1.39 * n;
          a[o + 1] = 73 + 1.04 * n;
          a[o + 2] = 47 + 0.83 * n;
          a[o + 3] = 255;
        }
      ctx.putImageData(d, 0, 0);
    },
    640,
    512,
  );
  return new T.MeshStandardMaterial({
    map: wood,
    bumpMap: wood,
    bumpScale: 0.00052,
    metalness: 0.044,
    roughness: 0.44,
  });
}

function textile() {
  const grain = tex(
    (c, w, h) => {
      const rng = seeded(438);
      for (let i = 0; i < 128; i++)
        for (let j = 0; j < 128; j++) {
          const n = Math.floor(rng() * 21),
            even = (i + j) % 2;
          c.fillStyle = "rgb(" + (23 + n * 0.55) + " " + (40 + n * 0.83) + " " + (57 + n) + ")";
          c.fillRect((i * w) / 128, (j * h) / 128, 2 + 2 * even, 4 - 2 * even);
        }
    },
    512,
    512,
  );
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.repeat.set(4.6, 1.44);
  return new T.MeshStandardMaterial({
    map: grain,
    color: 0xeeeeee,
    bumpMap: grain,
    bumpScale: 0.00087,
    roughness: 0.889,
  });
}

function windowGlaze(night: boolean) {
  const layer = tex(
    (c, w, h) => {
      const haze = c.createLinearGradient(0, 0, 0, h);
      haze.addColorStop(0, night ? "#aeebff21" : "#b9dcff32");
      haze.addColorStop(0.17, "#b6d6ec0a");
      haze.addColorStop(0.6, "#4991c608");
      haze.addColorStop(0.92, night ? "#161d2b32" : "#3e574919");
      haze.addColorStop(1, "#121b23c5");
      c.fillStyle = haze;
      c.fillRect(0, 0, w, h);
      // Ceramic dots around the perimeter are a single texture, not 1000 planes.
      c.fillStyle = "#0a141c";
      for (let c0 = 0; c0 < 6; c0++) {
        const r = (6 - c0) * 0.524;
        for (let i = 0; i <= w; i += 6) {
          for (const edge of [c0 * 6, h - c0 * 6]) {
            c.beginPath();
            c.arc(i, edge, r, 0, tau);
            c.fill();
          }
          if (i > h) continue;
          for (const edge of [c0 * 6, w - c0 * 6]) {
            c.beginPath();
            c.arc(edge, i, r, 0, tau);
            c.fill();
          }
        }
      }
      c.save();
      c.translate(0, 21);
      c.rotate(-0.034);
      c.filter = "blur(4px)";
      c.fillStyle = night ? "#fff3c53b" : "#fff6e325";
      c.fillRect(46, 61, 873, 9);
      c.fillRect(47, 76, 881, 2);
      c.fillRect(949, 61, 180, 9);
      c.restore();
    },
    1152,
    512,
  );
  return layer;
}

function routeCard() {
  const label = tex(
    (c, w, h) => {
      c.fillStyle = "#111d24";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#ff9552";
      c.fillRect(0, 0, 109, h);
      c.textAlign = "center";
      c.fillStyle = "#0f1c22";
      c.font = "bold 64px Arial";
      c.fillText("02", 54, 82);
      c.textAlign = "left";
      c.fillStyle = "#f6edda";
      c.font = "bold 48px Arial";
      c.fillText("PANORAMA", 135, 58);
      c.font = "bold 27px Consolas";
      c.fillStyle = "#9eb6c4";
      c.fillText("R06   /   HOCHTAL", 136, 97);
      c.fillStyle = "#fa9c4a";
      c.fillRect(455, 61, w - 498, 5);
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.arc(460 + i * 53, 63, i === 3 ? 13 : 7, 0, tau);
        c.fillStyle = i === 3 ? "#ff9c42" : "#f1e5d2";
        c.fill();
      }
    },
    770,
    128,
  );
  return new T.MeshBasicMaterial({ map: label });
}

function suspension(pivot: T.Group) {
  const strap = group(pivot, 0.813, 2.333, 0.216);
  strap.name = "R06 · suspended handhold";
  const leather = mat(0x4d3026, 0.041, 0.718),
    ink = mat(0x141c24, 0.191, 0.363),
    steel = mat(0xacbabf, 0.857, 0.213);
  const grip = mat(0xf47b2c, 0.23, 0.375),
    rubber = mat(0x242a32, 0.08, 0.73);
  ring(strap, leather, 0.051, 0.015, "z", [0, 0, 0]);
  for (const s of [-1, 1]) {
    ring(strap, steel, 0.049, 0.006, "z", [0, 0, s * 0.031]);
    box(strap, leather, [0.016, 0.156, 0.066], [s * 0.026, -0.078, 0], 0.006).rotation.z =
      s * 0.189;
    tube(strap, grip, [0, -0.154, 0], [0, -strapLength, s * 0.129], 0.024, 18);
    tube(strap, ink, [0, -0.15, 0], [0, -0.21, s * 0.038], 0.027, 18);
    ring(strap, grip, 0.026, 0.004, "z", [0, -strapLength, 0.117 * s]);
    ring(strap, ink, 0.029, 0.005, "z", [0, -strapLength, 0.107 * s]);
  }
  tube(strap, steel, [-0.052, -0.146, 0], [0.052, -0.146, 0], 0.017, 20);
  tube(strap, rubber, [0, -strapLength, 0.131], [0, -strapLength, -0.131], 0.032, 22);
  for (let i = -7; i <= 7; i++) ring(strap, ink, 0.032, 0.0016, "z", [0, -strapLength, i * 0.013]);
  batch(strap, true);
  return strap;
}

/** Field recorder. The screen reports the residual in the same car axes as the on-screen meter. */
function fieldRecorder(car: T.Group) {
  const recorder = group(car, 0.745, 0.95, 0.283);
  recorder.rotation.order = "YXZ";
  recorder.rotation.y = face - 0.434;
  recorder.rotation.x = -0.258;
  const body = mat(0x122030, 0.21, 0.391),
    rim = mat(0x606d72, 0.74, 0.312),
    bronze = mat(0xce713c, 0.72, 0.34);
  box(recorder, body, [0.51, 0.247, 0.077], [0, 0, -0.024], 0.023);
  box(recorder, rim, [0.497, 0.233, 0.022], [0, 0, 0.011], 0.011);
  box(recorder, body, [0.481, 0.219, 0.011], [0, 0, 0.023], 0.004);
  for (const s of [-1, 1]) {
    tube(recorder, bronze, [0.241 * s, -0.058, -0.022], [0.265 * s, -0.058, -0.022], 0.03, 22);
    tube(recorder, rim, [0.261 * s, -0.058, -0.022], [0.269 * s, -0.058, -0.022], 0.023, 22);
    for (const t of [-1, 1])
      tube(recorder, rim, [0.232 * s, 0.098 * t, 0.028], [0.232 * s, 0.098 * t, 0.031], 0.004, 6);
  }
  const dial = instrumentTexture(720, 288),
    c = dial.ink;
  const lcd = new T.MeshBasicMaterial({ map: dial });
  lcd.name = "R06 · accelerometer";
  mesh(recorder, new T.PlaneGeometry(0.451, 0.18), lcd, 0, 0, 0.029);
  const sole = group(car, 0.767, 0.806, 0.292);
  sole.rotation.y = face - 0.434;
  box(sole, body, [0.565, 0.024, 0.21], [0, 0, 0], 0.011);
  for (const s of [-1, 1]) {
    box(sole, rim, [0.011, 0.081, 0.073], [s * 0.261, 0.059, 0.021], 0.005);
  }
  let previous = Number.NaN;
  return (f: WorldFrame) => {
    if (!onTape(f) && Math.abs(f.t - previous) < 1 / 30 - 0.0001) return;
    previous = onTape(f) ? NaN : f.t;
    const error = f.metric,
      bright = Math.abs(error) < 0.1 ? "#73f6d9" : "#ff9954";
    c.fillStyle = "#06121c";
    c.fillRect(0, 0, 720, 288);
    c.fillStyle = "#c1d1de";
    c.textAlign = "left";
    c.font = "bold 35px Consolas";
    c.fillText("LAT", 28, 54);
    c.textAlign = "right";
    c.fillText("m/s²", 688, 54);
    c.font = "bold 121px Consolas";
    c.fillStyle = bright;
    c.textAlign = "center";
    c.fillText((error > -0.005 ? "+" : "−") + Math.abs(error).toFixed(2), 360, 153);
    c.fillStyle = "#8094a6";
    c.fillRect(49, 216, 622, 3);
    for (let j = -12; j <= 12; j++) {
      c.fillStyle = j === 0 ? "#ffffff" : j % 4 === 0 ? "#98afbe" : "#4c6373";
      c.fillRect(358 + j * 25, 211, 4, j === 0 ? 42 : j % 4 === 0 ? 29 : 14);
    }
    const x = 360 + Math.min(300, Math.max(-300, error * 330));
    c.fillStyle = bright;
    c.fillRect(360, 190, x - 360, 7);
    c.beginPath();
    c.moveTo(x - 13, 182);
    c.lineTo(x + 13, 182);
    c.lineTo(x, 214);
    c.fill();
    dial.publish();
  };
}

function flask(car: T.Group) {
  const cup = group(car, 0.777, 0.795, -0.257),
    ceramic = mat(0xe4decf, 0.16, 0.346),
    ink = mat(0x202830, 0.265, 0.31),
    steel = mat(0xa7b2bb, 0.82, 0.278);
  const grip = mat(0xc86636, 0.183, 0.669);
  turn(
    cup,
    ink,
    [
      [0.001, 0.001],
      [0.093, 0.001],
      [0.101, 0.006],
      [0.104, 0.021],
      [0.102, 0.028],
      [0.094, 0.029],
      [0.001, 0.029],
    ],
    "y",
    [0, 0, 0],
  );
  ring(cup, steel, 0.099, 0.002, "y", [0, 0.008, 0]);
  turn(
    cup,
    ceramic,
    [
      [0.093, 0.017],
      [0.096, 0.024],
      [0.107, 0.251],
      [0.104, 0.281],
      [0.093, 0.292],
      [0.053, 0.293],
    ],
    "y",
    [0, 0, 0],
  );
  turn(
    cup,
    grip,
    [
      [0.1, 0.087],
      [0.105, 0.089],
      [0.106, 0.097],
      [0.111, 0.207],
      [0.109, 0.213],
      [0.104, 0.214],
    ],
    "y",
    [0, 0, 0],
  );
  for (let i = 0; i < 4; i++)
    ring(cup, grip, 0.103 + i * 0.0019, 0.003, "y", [0, 0.105 + i * 0.03, 0]);
  ring(cup, steel, 0.106, 0.005, "y", [0, 0.258, 0]);
  turn(
    cup,
    ink,
    [
      [0.101, 0.258],
      [0.109, 0.268],
      [0.109, 0.298],
      [0.105, 0.303],
      [0.09, 0.306],
      [0.087, 0.301],
      [0.001, 0.301],
    ],
    "y",
    [0, 0, 0],
  );
  ring(cup, steel, 0.108, 0.002, "y", [0, 0.273, 0]);
  box(cup, grip, [0.071, 0.014, 0.032], [-0.047, 0.309, 0.019], 0.007).rotation.y = 0.413;
  // The carrying loop meets both studs on the ceramic sleeve.
  wire(
    cup,
    ink,
    [
      [0.018, 0.231, -0.091],
      [0.015, 0.24, -0.172],
      [0.005, 0.193, -0.202],
      [0, 0.127, -0.192],
      [0.017, 0.068, -0.094],
    ],
    0.014,
    21,
  );
  for (const y of [0.229, 0.067])
    tube(cup, steel, [0.017, y, -0.089], [0.017, y, -0.126], 0.019, 18);
}

function table(car: T.Group, wood: T.Material, steel: T.Material, ink: T.Material) {
  const desk = group(car, 0.596, 0.746, 0.031);
  box(desk, ink, [1.289, 0.082, 1.691], [0, 0, 0], 0.038);
  box(desk, wood, [1.265, 0.029, 1.665], [0, 0.034, 0], 0.017);
  tube(desk, steel, [0.11, -0.739, 0], [0.11, -0.013, 0], 0.077, 18);
  const shade = tex(
    (c, w, h) => {
      // PlaneGeometry X is the table's transverse X, +V faces -Z.
      for (const [x, z, a, b] of [
        [0.181, -0.288, 0.134, 0.134],
        [0.171, 0.261, 0.178, 0.29],
      ]) {
        c.save();
        c.translate(w * (0.5 + x / 1.25), h * (0.5 + z / 1.65));
        c.rotate(z > 0 ? -0.434 : 0);
        c.scale((w * a) / 1.25, (h * b) / 1.65);
        const g = c.createRadialGradient(0, 0, 0.419, 0.071, 0, 1.57);
        g.addColorStop(0, "#130f0ae4");
        g.addColorStop(0.37, "#140b0766");
        g.addColorStop(1, "#140a0800");
        c.fillStyle = g;
        c.fillRect(-2, -2, 4, 4);
        c.restore();
      }
    },
    320,
    416,
  );
  const contact = mesh(
    desk,
    new T.PlaneGeometry(1.25, 1.65),
    new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }),
    0,
    0.049,
    0,
  );
  contact.rotation.x = face;
  flask(car);
  return fieldRecorder(car);
}

export function panoramaCoach(shell: T.Group) {
  const car = group(shell);
  const wood = walnut(),
    fabric = textile(),
    cream = mat(0xd8ccba, 0.052, 0.735),
    ink = mat(0x16222b, 0.187, 0.424),
    slate = mat(0x405163, 0.243, 0.424);
  const steel = mat(0xa8b1b6, 0.762, 0.27),
    brass = mat(0xc28a4a, 0.762, 0.324),
    light = glow(0xffda9a, 2.25);
  const day = windowGlaze(false),
    tunnel = windowGlaze(true);
  const glass = new T.MeshBasicMaterial({ map: day, transparent: true, depthWrite: false });
  mesh(car, new T.PlaneGeometry(2.496, 1.096), glass, 1.421, 1.528, 0).rotation.y = face;
  trim(car, ink, 1.412, 2.431, 1.041, 0.119, 0.076);
  trim(car, steel, 1.373, 2.492, 1.109, 0.129, 0.052);
  trim(car, slate, 1.318, 2.502, 1.109, 0.129, 0.083);
  trim(car, ink, 1.297, 2.567, 1.177, 0.165, 0.029);
  for (const s of [-1, 1]) {
    box(car, cream, [0.228, 2.857, 3.22], [1.433, 1.347, 2.904 * s], 0.061);
    box(car, slate, [3.06, 2.816, 0.082], [0, 1.358, 3.365 * s]);
    box(car, cream, [3.047, 2.795, 0.091], [0, 1.358, 3.355 * s]);
    box(car, wood, [3.047, 0.532, 0.106], [0, 1.039, 3.352 * s]);
    box(car, ink, [0.079, 1.786, 0.103], [0.877, 1.694, 3.338 * s], 0.043);
    box(car, slate, [3.069, 0.082, 0.306], [0, 2.594, 3.248 * s], 0.034);
    box(car, wood, [0.245, 2.614, 0.539], [1.296, 1.347, 1.612 * s], 0.046);
    box(car, ink, [0.049, 1.29, 0.065], [1.227, 1.533, 1.339 * s], 0.021);
    box(car, steel, [0.036, 1.285, 0.023], [1.191, 1.533, 1.349 * s], 0.009);
    for (let i = 0; i < 6; i++)
      box(car, ink, [0.033, 1.189, 0.022], [1.167, 1.536, s * (1.446 + i * 0.047)], 0.005);
    for (const y of [0.949, 2.117])
      tube(car, brass, [1.141, y, s * 1.344], [1.184, y, s * 1.344], 0.009, 8);
    const seat = group(car, 0.376, 0, s * 1.566);
    seat.rotation.y = s > 0 ? Math.PI : 0;
    box(seat, slate, [1.118, 1.226, 0.242], [0, 1.098, -0.289], 0.121);
    box(seat, fabric, [1.074, 1.181, 0.207], [0, 1.044, -0.211], 0.124);
    box(seat, fabric, [1.083, 0.202, 0.887], [0, 0.478, 0.018], 0.096);
    box(seat, cream, [0.954, 0.362, 0.245], [0, 1.53, -0.17], 0.108);
    box(seat, fabric, [0.591, 0.056, 0.275], [0, 1.452, -0.163], 0.024);
    for (const side of [-1, 1]) {
      box(seat, slate, [0.134, 0.143, 0.726], [side * 0.537, 0.804, -0.024], 0.056);
      box(seat, wood, [0.135, 0.058, 0.668], [side * 0.534, 0.889, -0.021], 0.028);
    }
  }
  box(car, fabric, [0.264, 0.898, 7.432], [1.414, 0.46, 0], 0.026);
  box(car, wood, [0.445, 0.081, 3.249], [1.249, 0.933, 0], 0.034);
  box(car, brass, [0.02, 0.009, 3.257], [1.026, 0.923, 0]);
  box(car, light, [0.015, 0.018, 2.952], [1.212, 0.881, 0]);
  box(car, cream, [0.326, 0.733, 6.742], [1.432, 2.498, 0], 0.057);
  box(car, ink, [0.242, 0.116, 2.736], [1.329, 2.132, 0], 0.039);
  box(car, slate, [0.217, 0.104, 2.781], [1.232, 2.149, 0], 0.029);
  box(car, brass, [0.022, 0.011, 2.731], [1.123, 2.16, 0], 0.004);
  box(car, wood, [0.176, 0.291, 2.857], [1.296, 2.332, 0], 0.042);
  box(car, ink, [0.09, 0.209, 0.969], [1.205, 2.328, -0.501], 0.031);
  mesh(car, new T.PlaneGeometry(0.891, 0.148), routeCard(), 1.158, 2.328, -0.501).rotation.y = face;
  box(car, cream, [2.949, 0.318, 7.335], [0, 2.783, 0]);
  box(car, ink, [3.014, 0.159, 7.392], [0, -0.086, 0]);
  box(car, steel, [0.423, 0.101, 4.646], [0.923, 2.511, 0], 0.032);
  box(car, light, [0.124, 0.033, 4.634], [0.93, 2.454, 0], 0.014);
  tube(car, steel, [0.813, 2.333, -3.714], [0.813, 2.333, 3.714], 0.034, 19);
  for (const z of [-1.151, 1.151]) {
    tube(car, steel, [0.813, 2.333, z], [0.813, 2.478, z], 0.033, 16);
    tube(car, brass, [0.813, 2.333, z - 0.059], [0.813, 2.333, z + 0.059], 0.047, 18);
  }
  const handle = suspension(shell),
    sense = table(car, wood, steel, ink);
  batch(car, true);
  for (const m of car.children) {
    if (m instanceof T.Mesh && (m.material.transparent || m.material.isMeshBasicMaterial)) {
      m.castShadow = false;
      m.receiveShadow = false;
    }
  }
  return {
    show(f: WorldFrame, dark: boolean) {
      handle.rotation.z = f.pendant;
      glass.map = dark ? tunnel : day;
      sense(f);
    },
    dispose() {
      day.dispose();
      tunnel.dispose();
    },
  };
}
