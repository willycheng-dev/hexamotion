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
  tex,
  tube,
  turn,
  wire,
} from "./experience-art";
import type { WorldFrame } from "./types";
import { halo, glowStamp } from "./shot";

/** Rigid accessories stay in their own machine frames. Only the cartridge
 * and end mill turn. Carriage displacement follows the moving head. */
export function millFittings(
  scene: T.Scene,
  spindle: T.Group,
  shaft: T.Group,
  vise: T.Group,
  cabinet: T.Group,
  slider: T.Group,
) {
  const dark = mat(0x19252d, 0.542, 0.348),
    steel = mat(0xadbbbf, 0.839, 0.256),
    titanium = mat(0x66737b, 0.827, 0.291);
  const blade = mat(0xddaf59, 0.817, 0.214),
    warning = mat(0xf09733, 0.41, 0.329),
    ink = mat(0x0c1319, 0.41, 0.328);
  const shell = mat(0xdfdfd8, 0.29, 0.445),
    panel = mat(0x336073, 0.467, 0.416);
  const green = glow(0x50fab2, 2.57),
    haloStrip = glow(0xaddfff, 2.441);
  const housing = group(spindle),
    rotor = group(shaft),
    chuck = group(vise),
    boxBeam = group(slider),
    fixed = group(scene),
    consolePanel = group(cabinet);
  turn(
    rotor,
    steel,
    [
      [0.053, -0.01],
      [0.068, -0.009],
      [0.091, 0.01],
      [0.112, 0.02],
      [0.115, 0.037],
      [0.136, 0.058],
      [0.137, 0.093],
      [0.091, 0.119],
    ],
    "y",
    [0, 0, 0],
    54,
  );
  for (const y of [0.106, 0.147, 0.181, 0.257, 0.392, 0.447, 0.628]) {
    const r = y > 0.4 ? 0.298 : y > 0.246 ? 0.191 : y > 0.17 ? 0.176 : 0.14;
    ring(rotor, y === 0.447 ? warning : ink, r, 0.008, "y", [0, y, 0]);
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6;
    const n = group(rotor, 0.124 * Math.sin(a), 0.071, 0.124 * Math.cos(a));
    n.rotation.y = a;
    box(n, ink, [0.024, 0.057, 0.033], [0, 0.018, 0], 0.007);
    tube(n, titanium, [0, 0.018, 0.018], [0, 0.018, 0.022], 0.007, 8);
  }
  tube(rotor, blade, [0, -0.168, 0], [0, 0.04, 0], 0.034, 28);
  for (let i = 0; i < 4; i++) {
    const p = new T.CatmullRomCurve3(
      Array.from({ length: 19 }, (_, j) => {
        const a = (i * Math.PI) / 2 + j * 0.133;
        return new T.Vector3(0.0395 * Math.cos(a), -0.161 + j * 0.0084, 0.0395 * Math.sin(a));
      }),
    );
    mesh(rotor, new T.TubeGeometry(p, 21, 0.008, 6, false), i % 2 ? blade : steel);
    tube(
      rotor,
      steel,
      [0, -0.166, 0],
      [0.044 * Math.cos((i * Math.PI) / 2), -0.166, 0.044 * Math.sin((i * Math.PI) / 2)],
      0.004,
      8,
    );
  }
  const mark = group(shaft, 0, -0.17, 0);
  mark.name = "Tool tip";
  for (const sign of [-1, 1]) {
    for (let k = 0; k < 9; k++) {
      box(housing, dark, [0.039, 0.025, 0.294], [0.336 * sign, 0.755 + k * 0.051, -0.027], 0.008);
      box(housing, steel, [0.011, 0.012, 0.239], [0.357 * sign, 0.751 + k * 0.051, -0.024]);
    }
    for (let k = 0; k < 3; k++)
      tube(
        housing,
        steel,
        [0.254 * sign, 0.725 + k * 0.203, 0.274],
        [0.254 * sign, 0.725 + k * 0.203, 0.301],
        0.021,
        7,
      );
    for (let q = 0; q < 12; q++) {
      const z = sign * 0.756;
      tube(
        chuck,
        steel,
        [-0.746 + 0.135 * q, 0.518, z],
        [-0.746 + 0.135 * q, 0.518, z + 0.073 * sign],
        0.034,
        6,
      );
      tube(
        chuck,
        ink,
        [-0.746 + 0.135 * q, 0.518, z + 0.071 * sign],
        [-0.746 + 0.135 * q, 0.518, z + 0.078 * sign],
        0.016,
        6,
      );
    }
    box(chuck, steel, [1.754, 0.053, 0.069], [0, 0.665, 0.819 * sign]);
    box(chuck, dark, [1.713, 0.042, 0.074], [0, 0.607, 0.813 * sign]);
    for (let j = 0; j < 7; j++) {
      box(chuck, dark, [0.057, 0.049, 0.24], [sign * 1.131, 0.103, -0.84 + j * 0.266]);
      tube(
        chuck,
        steel,
        [sign * 0.87, 0.371, -0.511 + j * 0.164],
        [sign * 0.87, 0.444, -0.511 + j * 0.164],
        0.031,
        6,
      );
    }
    for (let i = 0; i < 9; i++) {
      box(fixed, steel, [0.023, 0.113, 0.34], [2.261 * sign, 1.392 + i * 0.174, -0.82], 0.009);
      box(fixed, dark, [0.041, 0.091, 0.286], [2.249 * sign, 1.392 + i * 0.174, -0.82]);
    }
    box(fixed, titanium, [0.094, 2.596, 0.26], [sign * 2.265, 2.186, 0.519], 0.041);
    box(fixed, haloStrip, [0.067, 1.963, 0.043], [sign * 2.251, 2.253, 0.656], 0.013);
    box(boxBeam, panel, [0.106, 0.973, 0.283], [sign * 0.359, 2.474, -1.032], 0.031);
    tube(boxBeam, steel, [sign * 0.297, 2.611, -0.58], [sign * 0.297, 2.611, 0.134], 0.081, 18);
    for (let i = 0; i < 8; i++) {
      const x = sign * (0.544 + 0.186 * i);
      box(fixed, titanium, [0.126, 0.081, 0.091], [x, 0.631, 1.427]);
      tube(fixed, dark, [x, 0.635, 1.462], [x, 0.635, 1.521], 0.027, 8);
    }
  }
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36;
    box(
      chuck,
      i % 6 ? titanium : warning,
      [0.014, 0.083, i % 6 ? 0.021 : 0.033],
      [Math.cos(a) * 1.21, 0.104, Math.sin(a) * 1.21],
    ).rotation.y = -a;
  }
  for (const x of [-1.894, -1.741, 1.617, 1.861]) {
    const g = group(fixed, x, 0, 0);
    tube(g, titanium, [0, 0.828, -1.291], [0, 0.828, 1.282], 0.042, 16);
    for (let i = 0; i < 8; i++) {
      tube(g, dark, [0, 0.814, -1.088 + i * 0.302], [0, 0.871, -1.088 + i * 0.302], 0.057, 12);
      tube(g, steel, [0, 0.86, -1.088 + i * 0.302], [0, 0.892, -1.088 + i * 0.302], 0.04, 6);
    }
  }
  const plate = tex(
    (c, w, h) => {
      c.fillStyle = "#e6e2d5";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#163341";
      c.fillRect(0, 0, w, 76);
      c.fillStyle = "#f4d299";
      c.font = "bold 44px Consolas";
      c.fillText("AX–5  /  HSK", 20, 53);
      c.fillStyle = "#1a3037";
      c.font = "bold 23px Consolas";
      c.fillText("SYNCHRONOUS AXES", 18, 116);
      c.fillText("TOOL   08   Ø6.3", 18, 151);
      for (let i = 0; i < 72; i++) c.fillRect(21 + i * 4.17, 178, (i % 3) + 1, 32);
    },
    352,
    238,
  );
  mesh(
    housing,
    new T.PlaneGeometry(0.329, 0.221),
    new T.MeshStandardMaterial({ map: plate, metalness: 0.242 }),
    0,
    0.93,
    0.289,
  );
  for (let i = 0; i < 8; i++)
    box(housing, i === 1 ? green : dark, [0.027, 0.027, 0.029], [-0.154 + 0.043 * i, 0.745, 0.283]);
  tube(fixed, dark, [-2.117, 3.697, -1.063], [-2.117, 4.146, -1.063], 0.038, 11);
  for (let j = 0; j < 3; j++)
    tube(
      fixed,
      [green, warning, dark][j],
      [-2.117, 4.141 + j * 0.123, -1.063],
      [-2.117, 4.261 + j * 0.123, -1.063],
      0.091,
      18,
    );
  box(fixed, dark, [24, 0.081, 23], [0, -1.889, 0]);
  for (const sign of [-1, 1])
    for (const z of [-1.449, 1.542]) {
      tube(fixed, dark, [sign * 2.656, -1.851, z], [sign * 2.656, -1.631, z], 0.159, 12);
      tube(fixed, steel, [sign * 2.656, -1.839, z], [sign * 2.656, -1.763, z], 0.166, 14);
    }
  box(fixed, dark, [6.174, 0.322, 4.128], [0, -0.228, 0], 0.131);
  box(fixed, panel, [5.983, 1.374, 3.812], [0, -1.039, -0.142], 0.105);
  for (const sign of [-1, 1]) {
    box(fixed, shell, [2.543, 1.067, 0.057], [sign * 1.339, -0.988, 1.793], 0.022);
    box(fixed, dark, [0.597, 0.072, 0.151], [sign * 1.29, -0.674, 1.941], 0.019);
  }
  const buttons = tex(
    (c, w, h) => {
      c.fillStyle = "#16232b";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#dbe9e6";
      c.textAlign = "center";
      c.font = "bold 37px Consolas";
      const labels = ["7", "8", "9", "X", "Y", "4", "5", "6", "Z", "A", "1", "2", "3", "B", "C"];
      for (let j = 0; j < 15; j++) {
        const x = (j % 5) * 114 + 56,
          y = Math.floor(j / 5) * 94 + 46;
        c.fillStyle = j % 5 >= 3 ? "#7b938f" : "#d5deda";
        c.fillRect(x - 41, y - 31, 82, 62);
        c.fillStyle = "#20343c";
        c.fillText(labels[j], x, y + 13);
      }
    },
    570,
    282,
  );
  const face = mesh(
    consolePanel,
    new T.PlaneGeometry(0.455, 0.226),
    new T.MeshStandardMaterial({ map: buttons, roughness: 0.541 }),
    -0.138,
    2.143,
    0.198,
  );
  face.castShadow = false;
  tube(consolePanel, dark, [0.244, 2.14, 0.142], [0.244, 2.14, 0.173], 0.12, 27);
  tube(consolePanel, warning, [0.244, 2.14, 0.173], [0.244, 2.14, 0.204], 0.105, 29);
  tube(
    consolePanel,
    mat(0xcd3c1d, 0.28, 0.346),
    [0.244, 2.14, 0.214],
    [0.244, 2.14, 0.229],
    0.074,
    31,
  );
  ring(consolePanel, steel, 0.074, 0.004, "z", [0.244, 2.14, 0.224]);
  box(consolePanel, steel, [0.514, 0.137, 0.127], [0, 1.724, 0.054], 0.032);
  const wheel = group(consolePanel, 0.271, 1.941, 0.181);
  tube(wheel, dark, [0, 0, -0.059], [0, 0, 0.017], 0.079, 21);
  ring(wheel, steel, 0.088, 0.012, "z", [0, 0, 0.013]);
  for (let j = 0; j < 17; j++) {
    const a = (j * Math.PI) / 8.5;
    box(
      wheel,
      titanium,
      [0.014, 0.019, 0.023],
      [Math.cos(a) * 0.084, Math.sin(a) * 0.084, 0.021],
    ).rotation.z = a;
  }
  for (let i = 0; i < 3; i++) {
    box(consolePanel, green, [0.079, 0.022, 0.034], [-0.308 + 0.136 * i, 1.978, 0.16]);
    box(consolePanel, ink, [0.043, 0.033, 0.029], [-0.308 + 0.136 * i, 1.925, 0.161]);
  }
  box(consolePanel, shell, [0.444, 0.091, 0.463], [0, 0.15, 0], 0.051);
  box(consolePanel, dark, [0.167, 0.117, 0.35], [0, 1.711, 0], 0.035);
  placard(consolePanel, "CNC   •   05", [0, 2.931, 0.129], 0.622, 0.066, "#20374a", "#e1e4da");
  wire(
    consolePanel,
    dark,
    [
      [0.371, 1.789, 0.045],
      [0.458, 1.442, 0.031],
      [0.312, 0.816, -0.141],
      [0.017, 0.729, -0.149],
    ],
    0.028,
  );
  for (const g of [housing, rotor, chuck, boxBeam, fixed, consolePanel]) batch(g);
  const fill = new T.PointLight(0xe3efe6, 2.595, 3.426, 1.68);
  fill.position.set(-0.724, 2.731, 0.837);
  scene.add(fill);
  const spot = new T.SpotLight(0xbce3ff, 4.751, 3, 0.527, 0.457, 2);
  spot.position.set(0.796, 2.793, 0.589);
  spot.target.position.set(0.051, 1.528, 0.149);
  scene.add(spot, spot.target);
  const stamp = glowStamp();
  halo(scene, stamp, 0x5fffc1, [-2.117, 4.197, -1.063], 0.984, 0.826);
  return {
    dispose() {
      stamp.dispose();
    },
  };
}

export function ncScreen() {
  const board = instrumentTexture(768, 512);

  const c = board.ink;
  let t = -99,
    prior = false;
  return {
    map: board,
    paint(
      s: WorldFrame,
      positions: Float32Array,
      count: number,
      cut: boolean,
      volume: number,
      scale: number,
    ) {
      if (!board.fit(scale) && !onTape(s) && Math.abs(t - s.t) < 0.039 && cut === prior) return;
      t = onTape(s) ? -1 : s.t;
      prior = cut;
      c.fillStyle = "#0a1c25";
      c.fillRect(0, 0, 768, 512);
      c.fillStyle = "#154254";
      c.fillRect(0, 0, 768, 72);
      c.fillStyle = "#f0f9f4";
      c.font = "bold 34px Consolas";
      c.fillText("G17   /   XY", 25, 48);
      c.fillStyle = cut ? "#ffb567" : "#71f1cc";
      c.textAlign = "right";
      c.fillText(cut ? "CUT PREVIEW" : "DRY RUN", 738, 48);
      c.textAlign = "left";
      const a = 222,
        b = 291;
      c.fillStyle = "#143947";
      for (let i = -4; i <= 4; i++) {
        c.fillRect(a + 44 * i, 103, 1.5, 376);
        c.fillRect(34, b + 44 * i, 376, 1.5);
      }
      c.fillStyle = "#316470";
      c.fillRect(a, 103, 2, 376);
      c.fillRect(34, b, 376, 2);
      c.strokeStyle = "#ffb754";
      c.lineWidth = 3.8;
      c.beginPath();
      c.arc(a, b, 4400 * s.radius, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.lineWidth = 3.8;
      c.strokeStyle = "#62ffe0";
      for (let j = 0; j < count; j++)
        c.lineTo(a + (positions[j * 3] * 4.4) / 0.015, b + (positions[j * 3 + 2] * 4.4) / 0.015);
      c.stroke();
      c.fillStyle = "#effaff";
      c.beginPath();
      c.arc(a + s.planeX * 4.4, b - s.planeY * 4.4, 8.1, 0, Math.PI * 2);
      c.fill();
      const info = [
        ["RADIUS   /  mm", (s.radius * 1e3).toFixed(2)],
        ["FEED     /  mm/s", s.feed.toFixed(2)],
        ["ERROR    /  mm", s.metric.toFixed(3)],
        [
          cut ? "VOLUME   /  mm³" : "Z        /  mm",
          cut ? volume.toFixed(1) : (s.deckZ * 1000).toFixed(2),
        ],
      ];
      for (const [j, [label, value]] of info.entries()) {
        c.fillStyle = "#93bdc8";
        c.font = "27px Consolas";
        c.fillText(label, 462, 124 + j * 97);
        c.fillStyle = j === 2 ? "#ffd089" : "#d5f7ef";
        c.font = "bold 47px Consolas";
        c.fillText(value, 461, 176 + j * 97);
      }
      board.publish();
    },
  };
}
