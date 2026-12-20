import { onTape } from "./measure-feed";
import * as T from "three";
import {
  batch,
  box,
  glow,
  group,
  mat,
  mesh,
  placard,
  ring,
  instrumentTexture,
  tube,
  turn,
  wire,
} from "./experience-art";
import { cabin, glowStamp, halo } from "./shot";
import { trainConsole } from "./rail-console";
import { panoramaCoach } from "./rail-salon";
import { repeated } from "./rail-section";
import type { WorldFrame } from "./types";

/** Full cross-section of one two-axle bogie. The wheelsets rotate separately
 * from the springs, brake calipers, dampers and the axlebox lids. */
export function runningGear(scene: T.Scene, count: number) {
  const frame = group(scene);
  const steel = mat(0x9ea6ac, 0.87, 0.296),
    disc = mat(0x858685, 0.77, 0.358),
    iron = mat(0x323943, 0.65, 0.438),
    rubber = mat(0x111822, 0.29, 0.63);
  const enamel = mat(0x5f6a70, 0.379, 0.423),
    signal = mat(0xdf9333, 0.33, 0.344);
  box(frame, iron, [1.88, 0.276, 2.065], [0, 1.134, 0], 0.074);
  for (const side of [-1, 1]) {
    const x = side * 1.047;
    box(frame, iron, [0.188, 0.234, 1.54], [x, 1.128, 0], 0.038);
    box(frame, enamel, [0.186, 0.035, 1.112], [x, 0.993, 0], 0.011);
    // Axle arms carry the lower spring pans and the centre brake yoke.
    box(frame, iron, [0.184, 0.242, 0.306], [x, 0.884, 0.014], 0.023);
    tube(frame, disc, [x, 0.825, -0.218], [x, 0.825, 0.218], 0.049, 13);
    box(frame, enamel, [0.029, 0.165, 0.249], [side * 1.144, 0.887, 0.014], 0.008);
    for (const sign of [-1, 1]) {
      for (const end of [-1, 1]) {
        tube(
          frame,
          steel,
          [side * 1.15, 0.89 + 0.055 * sign, 0.014 + 0.098 * end],
          [side * 1.172, 0.89 + 0.055 * sign, 0.014 + 0.098 * end],
          0.012,
          6,
        );
      }
    }
    box(frame, iron, [0.069, 0.105, 1.169], [x, 0.785, 0]);
    box(frame, rubber, [0.124, 0.022, 1.11], [x, 0.748, 0]);
    tube(frame, enamel, [side * 0.83, 0.827, 0], [side * 1.08, 0.827, 0], 0.034, 12);
    for (const s of [-1, 1]) {
      const z = s * 0.724;
      tube(frame, iron, [side * 0.956, 0.94, z], [side * 1.184, 0.94, z], 0.153, 24);
      tube(frame, enamel, [side * 1.181, 0.94, z], [side * 1.206, 0.94, z], 0.116, 21);
      tube(frame, rubber, [side * 1.2, 0.94, z], [side * 1.213, 0.94, z], 0.065, 18);
      for (let i = 0; i < 6; i++) {
        const y = 0.94 + 0.091 * Math.cos((Math.PI * i) / 3),
          a = z + 0.091 * Math.sin((Math.PI * i) / 3);
        tube(frame, steel, [side * 1.209, y, a], [side * 1.225, y, a], 0.018, 6);
      }
      const pin = side * 1.187;
      const at = (t: number): [number, number, number] => [
        pin,
        1.166 - t * 0.31,
        z * (0.32 + t * 0.49),
      ];
      tube(frame, steel, at(0.52), at(1), 0.022, 12);
      tube(frame, signal, at(0.083), at(0.547), 0.04, 14);
      tube(frame, rubber, at(0.515), at(0.565), 0.042, 14);
      tube(frame, steel, at(0.547), at(0.56), 0.043, 14);
      tube(frame, iron, at(0.067), at(0.119), 0.042, 14);
      for (const t of [0, 1]) {
        const [, height, offset] = at(t);
        tube(frame, iron, [x, height, offset], [side * 1.202, height, offset], 0.057, 13);
        tube(
          frame,
          enamel,
          [side * 1.199, height, offset],
          [side * 1.213, height, offset],
          0.039,
          12,
        );
        tube(
          frame,
          steel,
          [side * 1.207, height, offset],
          [side * 1.224, height, offset],
          0.023,
          6,
        );
      }
      tube(frame, iron, [x, 0.786, z * 0.474], [x, 1.112, z * 0.474], 0.043, 14);
      tube(frame, iron, [x, 0.785, z * 0.474], [x, 0.813, z * 0.474], 0.103, 16);
      tube(frame, iron, [x, 0.97, z * 0.474], [x, 0.996, z * 0.474], 0.103, 16);
      const coil = Array.from({ length: 59 }, (_, j): [number, number, number] => {
        const phase = (j / 58) * Math.PI * 10;
        return [
          x + 0.074 * Math.cos(phase),
          0.812 + (j * 0.16) / 58,
          z * 0.474 + 0.074 * Math.sin(phase),
        ];
      });
      wire(frame, enamel, coil, 0.013, 74);
      tube(frame, iron, [x, 0.795, z * 0.687], [x, 0.888, z * 0.92], 0.051, 12);
      // Two half calipers clamp the inside disc; only the disc turns.
      box(frame, iron, [0.241, 0.219, 0.14], [side * 0.499, 1.044, z - s * 0.337], 0.023);
      box(frame, enamel, [0.062, 0.144, 0.101], [side * 0.617, 1.036, z - s * 0.311]);
      tube(
        frame,
        rubber,
        [side * 0.52, 0.876, z - s * 0.266],
        [side * 0.52, 1.105, z - s * 0.292],
        0.036,
        9,
      );
      wire(
        frame,
        rubber,
        [
          [x * 1.09, 0.942, z],
          [x * 1.13, 1.21, z * 1.23],
          [x * 1.048, 1.29, z * 0.8],
          [side * 0.47, 1.212, z * 0.426],
        ],
        0.022,
        18,
      );
    }
  }
  batch(frame, true);
  const axle = group(scene);
  tube(axle, iron, [-0.937, 0, 0], [0.937, 0, 0], 0.071, 14);
  for (const d of [-1, 1]) {
    const m = group(axle);
    m.rotation.y = d < 0 ? Math.PI : 0;
    turn(
      m,
      disc,
      [
        [0.08, 0.661],
        [0.118, 0.674],
        [0.312, 0.647],
        [0.395, 0.642],
        [0.407, 0.653],
        [0.407, 0.681],
        [0.38, 0.699],
        [0.38, 0.862],
        [0.365, 0.883],
        [0.31, 0.887],
        [0.296, 0.84],
        [0.154, 0.813],
        [0.151, 0.906],
        [0.119, 0.973],
        [0.087, 0.974],
      ],
      "x",
      [0, 0, 0],
      45,
    );
    ring(m, steel, 0.377, 0.008, "x", [0.838, 0, 0]);
    for (const r of [0.327, 0.349]) ring(m, enamel, r, 0.0028, "x", [0.885, 0, 0]);
    ring(m, iron, 0.314, 0.009, "x", [0.883, 0, 0]);
    tube(m, iron, [0.435, 0, 0], [0.564, 0, 0], 0.3, 28);
    tube(m, disc, [0.546, 0, 0], [0.572, 0, 0], 0.28, 28);
    for (let i = 0; i < 10; i++) {
      const y = 0.21 * Math.sin((i * Math.PI) / 5),
        z = 0.21 * Math.cos((i * Math.PI) / 5);
      tube(m, iron, [0.837, y, z], [0.854, y, z], 0.04, 8);
    }
    box(m, signal, [0.013, 0.054, 0.033], [0.888, -0.001, 0.343]);
  }
  batch(axle, true);
  const supports = repeated(scene, frame, count);
  const wheels = repeated(scene, axle, count * 2);
  return {
    steer(i: number, x: number, s: number, angle: number, d: number) {
      supports.place(i, x, 0, s, angle);
      const a = 0.724 * Math.sin(angle),
        b = 0.724 * Math.cos(angle);
      wheels.place(i * 2, x - a, 0.94, s - b, angle, d / 0.38);
      wheels.place(i * 2 + 1, x + a, 0.94, s + b, angle, d / 0.38);
    },
    upload(shown: number) {
      supports.upload(shown);
      wheels.upload(shown * 2);
    },
    dispose() {
      supports.dispose();
      wheels.dispose();
    },
  };
}

export function finishCar(body: T.Group, i: number) {
  const roof = mat(0xbec4c0, 0.51, 0.38),
    ink = mat(0x172333, 0.37, 0.327),
    rubber = mat(0x0a0f19, 0.15, 0.598),
    white = mat(0xe9e7dc, 0.46, 0.294);
  const silver = mat(0xbdbec2, 0.87, 0.219),
    red = mat(0xc74b28, 0.417, 0.331),
    blue = mat(0x345468, 0.63, 0.286);
  const length = i ? 13.43 : 11.016;
  for (const s of [-1, 1]) {
    const x = s * 1.449;
    for (const z of [-3.79, 3.32]) {
      box(body, silver, [0.104, 0.074, 0.846], [x, -0.041, z]);
      box(body, ink, [0.068, 0.051, 0.895], [x * 1.026, -0.115, z]);
      for (const sign of [-1, 1]) {
        box(body, ink, [0.045, 2.105, 0.038], [x * 1.039, 1.123, z + sign * 0.403]);
        box(body, white, [0.034, 0.032, 0.114], [x * 1.059, 1.021, z + sign * 0.283]);
      }
      box(body, rubber, [0.035, 0.033, 0.867], [x * 1.032, 2.211, z]);
      tube(body, silver, [x * 1.073, 0.963, z + 0.354], [x * 1.073, 1.341, z + 0.354], 0.017, 8);
      tube(body, red, [x * 1.074, 0.973, z - 0.261], [x * 1.08, 0.973, z - 0.261], 0.039, 8);
      for (let j = 0; j < 4; j++)
        box(body, blue, [0.036, 0.02, 0.361], [x * 1.042, 0.29 - j * 0.057, z]);
    }
    box(body, ink, [0.038, 0.194, length], [x * 0.905, 0.001, i ? 0 : -1.069]);
    box(body, roof, [0.061, 0.058, length], [x * 0.997, 2.281, i ? 0 : -1.092]);
    box(body, roof, [0.031, 0.026, length], [x * 0.983, 0.248, i ? 0 : -1.081]);
    for (const z of [-6.563, -2.881, 2.016, 4.286, ...(i ? [6.451] : [])]) {
      box(body, roof, [0.009, 1.485, 0.016], [x * 1.011, 1.459, z]);
    }
    for (let n = 0; n < 5; n++) {
      box(body, ink, [0.044, 0.027, 0.851], [x * 1.021, 0.628 - 0.044 * n, -2.67]);
      box(body, ink, [0.048, 0.026, 0.359], [x * 0.85, -0.143 - 0.041 * n, 0.063]);
    }
    for (let n = 0; n < 29; n++) {
      box(body, silver, [0.038, 0.029, 0.033], [x * 0.973, 0.187, n * 0.369 - 6.33]);
    }
  }
  if (i === 0) {
    for (const s of [-1, 1]) {
      const fascia = group(body, s * 1.439, 1.401, 4.893);
      fascia.rotation.y = -0.051 * s;
      box(fascia, ink, [0.076, 1.155, 1.27], [0, 0.274, 0], 0.041);
      box(fascia, blue, [0.096, 0.963, 1.094], [s * 0.012, 0.278, -0.062], 0.041);
      box(fascia, white, [0.095, 0.082, 0.43], [s * 0.015, -0.562, -0.38]);
      box(fascia, ink, [0.095, 0.038, 0.533], [s * 0.012, -0.386, -0.367]);
      const mirror = group(body, s * 1.286, 1.815, 5.993);
      tube(mirror, ink, [0, 0, 0], [s * 0.383, 0.109, 0.231], 0.029);
      box(mirror, ink, [0.206, 0.356, 0.142], [s * 0.388, 0.153, 0.217], 0.07);
      box(mirror, red, [0.209, 0.06, 0.149], [s * 0.388, 0.166, 0.219], 0.026);
      for (let j = 0; j < 5; j++) {
        box(body, ink, [0.054, 0.027, 0.376], [s * (1.455 - 0.006 * j), 0.594 - j * 0.058, 4.477]);
      }
      box(body, ink, [0.037, 0.61, 0.038], [s * 1.437, 1.035, 5.256]);
      box(body, rubber, [0.142, 0.107, 0.137], [s * 0.752, 0.021, 7.624], 0.039);
      tube(body, silver, [s * 0.587, -0.067, 7.082], [s * 0.587, -0.073, 7.361], 0.052);
    }
    const display = group(body, 0, 2.668, 6.153);
    display.rotation.x = -0.763;
    box(display, ink, [1.235, 0.257, 0.071], [0, 0, 0], 0.031);
    placard(display, "R 06    HOCHTAL", [0, 0, 0.042], 1.156, 0.211, "#ffd78b", "#192023");
    placard(body, "N   /   06", [0, 0.473, 7.971], 0.371, 0.119, "#333b4a", "#dfdfd8");
    box(body, ink, [0.57, 0.218, 0.311], [0, 0.116, 7.837], 0.069);
    box(body, silver, [0.293, 0.138, 0.148], [0, 0.109, 7.989], 0.033);
    box(body, rubber, [0.167, 0.079, 0.031], [0, 0.109, 8.07], 0.017);
  }
}
export function railCab(scene: T.Scene) {
  const cab = group(scene),
    panel = group(cab),
    fittings = group(cab),
    boxcar = group(scene),
    coach = panoramaCoach(boxcar);
  const shell = mat(0x2d3b49, 0.32, 0.584),
    ink = mat(0x121b23, 0.22, 0.314);
  const ruby = glow(0xd44226, 1.3),
    mint = glow(0x28e6bc, 1.401),
    light = glow(0xffd893, 0.93);
  box(fittings, shell, [3.286, 1.312, 1.16], [0, 0.526, 6.675], 0.19);
  box(fittings, ink, [3.512, 0.184, 0.422], [0, 1.174, 7.115], 0.061);
  box(fittings, shell, [3.064, 0.719, 0.164], [0, 2.949, 6.368], 0.047);
  box(fittings, light, [1.296, 0.04, 0.063], [0, 2.581, 6.327], 0.016);
  const stamp = glowStamp();
  let slim = false;
  for (const s of [-1, 1]) {
    const post = group(fittings, s * 1.496, 1.93, 6.867);
    post.rotation.x = -0.56;
    box(post, shell, [0.294, 2.41, 0.284], [0, 0, 0], 0.051);
    box(post, ink, [0.054, 2.439, 0.289], [s * -0.165, 0, 0], 0.013);
    box(fittings, shell, [0.216, 3.6, 3.74], [s * 1.574, 1.456, 5.107]);
    box(fittings, ink, [0.096, 0.062, 3.211], [s * 1.439, 1.245, 5.217]);
  }
  function rDir(s: number) {
    return s === 1 ? ink : shell;
  }
  box(fittings, shell, [3.127, 0.126, 3.938], [0, 2.822, 4.683]);
  panel.position.set(0, 1.043, 5.969);
  panel.rotation.x = 0.521;
  box(panel, ink, [2.49, 0.695, 0.19], [0, 0, 0.038], 0.064);
  const dial = instrumentTexture(1280, 320);
  const c = dial.ink;
  const display = mesh(
    panel,
    new T.PlaneGeometry(2.092, 0.523),
    new T.MeshBasicMaterial({ map: dial }),
    0,
    0,
    -0.064,
  );
  display.rotation.y = Math.PI;
  for (let n = 0; n < 20; n++) {
    const x = (n - 9.5) * 0.103;
    box(panel, n % 7 ? rDir(1) : ruby, [0.075, 0.055, 0.027], [x, -0.309, -0.048], 0.012);
    box(panel, n % 4 ? light : mint, [0.032, 0.011, 0.011], [x, -0.309, -0.065]);
  }
  for (let j = 0; j < 3; j++)
    box(panel, ink, [0.194, 0.269, 0.147], [-0.731 + 0.731 * j, -0.462, 0]);
  const rotate = trainConsole(panel, fittings, cab);
  batch(panel, true);
  batch(fittings, true);
  const cabinLight = new T.PointLight(0xffd8a7, 2.71, 3.321);
  scene.add(cabinLight);
  const lights = [-1, 1].map((s) =>
    halo(scene, stamp, 0xffffd1, [s * 0.667, 2.04, 7.783], 1.859, 1.989),
  );
  let last = -1;
  function surface(f: WorldFrame) {
    if (!onTape(f) && Math.abs(f.t - last) < 0.034) return;
    last = onTape(f) ? -1 : f.t;
    c.fillStyle = "#0c1921";
    c.fillRect(0, 0, 1280, 320);
    c.fillStyle = "#86c8d6";
    c.font = "bold 28px Consolas";
    c.textAlign = "center";
    c.fillText("TILT  /  DEG", 160, 63);
    c.fillText("LAT  /  M/S²", 1100, 63);
    const speed = f.speed * 3.6;
    for (let i = 0; i <= 20; i++) {
      const x = 390 + i * 25;
      c.fillStyle = i * 4 < speed ? "#92e9c4" : "#223545";
      c.fillRect(x, 232, 20, 42);
    }
    c.fillStyle = "#fff7d3";
    c.font = "bold 103px Consolas";
    c.fillText(speed.toFixed(0), 576, 172);
    c.font = "31px Consolas";
    c.fillText("km/h", 718, 161);
    c.fillStyle = "#7295a2";
    c.font = "bold 27px Consolas";
    c.fillText("R 06      HOCHTAL", 640, 49);
    for (const [x, n, p] of [
      [160, (f.deckRoll * 180) / Math.PI, 1],
      [1100, f.metric, 2],
    ]) {
      c.fillStyle = Math.abs(n) > (p === 2 ? 0.21 : 4) ? "#ffac69" : "#95efc6";
      c.font = "bold 69px Consolas";
      c.fillText(n.toFixed(p), x, 166);
      c.fillStyle = "#85b0be";
      c.fillRect(x - 115, 245, 230, 4);
      c.fillStyle = "#dfdfcd";
      c.fillRect(x - 2, 221, 4, 45);
      c.fillStyle = "#fad09a";
      c.fillRect(x + T.MathUtils.clamp(n * (p === 2 ? 108 : 22), -112, 112) - 6, 221, 12, 45);
    }
    if (slim) {
      c.fillStyle = "#0c1921";
      c.fillRect(0, 0, 1280, 320);
      c.fillStyle = "#8fced5";
      c.font = "bold 26px Consolas";
      c.fillText("CANT °", 513, 176);
      c.fillText("LAT m/s²", 764, 176);
      c.fillStyle = "#fff6cf";
      c.font = "81px Consolas";
      c.fillText(speed.toFixed(0), 583, 108);
      c.font = "bold 36px Consolas";
      c.fillText("km/h", 716, 101);
      c.font = "bold 60px Consolas";
      c.fillStyle = "#b5ffe1";
      c.fillText(((f.deckRoll * 180) / Math.PI).toFixed(1), 513, 259);
      c.fillText(f.metric.toFixed(2), 764, 259);
    }
    dial.publish();
  }
  return {
    shot(
      camera: T.PerspectiveCamera,
      f: WorldFrame,
      aspect: number,
      angle: number,
      x: number,
      mode: number,
      dark: boolean,
    ) {
      cab.visible = mode === 1;
      boxcar.visible = mode === 3;
      cabinLight.visible = cab.visible || boxcar.visible;
      for (const [i, spot] of lights.entries()) {
        spot.visible = mode === 0 || mode === 2;
        spot.material.opacity = dark ? 0.948 : 0.265;
        spot.position.set(
          (i * 2 - 1) * 0.669 + 0.77 * Math.sin(f.deckRoll),
          2.312 - f.deckRoll * (i * 2 - 1) * 0.63,
          7.797,
        );
      }
      cab.position.set(0, 1.34 + f.deckZ * 0.9, 0);
      cab.rotation.z = -f.deckRoll;
      boxcar.position.set(x, 1.34 + f.deckZ * 0.9, -14.49);
      boxcar.rotation.set(0, angle, -f.deckRoll, "YXZ");
      if (cab.visible) {
        if (slim !== aspect < 1.325) {
          slim = !slim;
          last = -1;
        }
        surface(f);
        rotate(f);
        cabinLight.position.set(0, 3.973, 5.21);
        cabin(camera, aspect, cab, [0.01, 1.925, 4.556], [0, -0.247, 1], 57.2);
      } else if (boxcar.visible) {
        coach.show(f, dark);
        cabinLight.position.set(x, 3.962, -14.76);
        const tight = 1 - T.MathUtils.smoothstep(aspect, 0.405, 0.656);
        cabin(
          camera,
          aspect,
          boxcar,
          [-0.693 - 0.314 * tight, 1.55, -0.628],
          [1, -0.048, 0.39 - 0.05 * tight],
          64.5,
        );
      }
    },
    dispose() {
      stamp.dispose();
      coach.dispose();
    },
  };
}
