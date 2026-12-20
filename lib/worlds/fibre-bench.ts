import * as T from "three";
import {
  group,
  mesh,
  batch,
  box,
  ring,
  turn,
  tube,
  wire,
  mat,
  tex,
  glow,
  placard,
} from "./experience-art";
import { flexWire } from "./live-wire";
import { opticalMeter } from "./optical-meter";
import { glowStamp, halo } from "./shot";
import { detectorPlane, ferruleGain, ferruleOrigin } from "./coupling";
import type { WorldFrame, ViewOptions } from "./types";

export function fibreBench(
  base: T.Group,
  deck: T.Group,
  slide: T.Group,
  stage: T.Group,
  ferrule: T.Group,
  substrate: T.Group,
) {
  const ink = mat(0x0c1b25, 0.39, 0.488),
    ceramic = mat(0xd9d6bf, 0.248, 0.374),
    teal = mat(0x1a4f60, 0.623, 0.368);
  const rubber = mat(0x1e2025, 0.12, 0.568),
    aluminum = mat(0x869da3, 0.822, 0.28),
    copper = mat(0xc99342, 0.78, 0.315);
  const satin = mat(0xc8d1d7, 0.918, 0.173),
    black = mat(0x141a22, 0.592, 0.23),
    warning = mat(0xcb4819, 0.38, 0.273);
  const bright = glow(0x54ffe2, 1.702),
    amber = glow(0xff7723, 1.88),
    dielectric = mat(0x1d2d3f, 0.43, 0.232);
  const grip = group(ferrule),
    bed = group(base),
    lift = group(slide),
    head = group(stage),
    chip = group(substrate);
  for (const i of [-1, 1]) {
    // Lab jack and transverse leadscrew. The ferrule moves on two nested frames.
    const x = i * 0.446 - 0.239;
    tube(bed, satin, [x - 1.04, 0.298, -0.846], [x - 1.04, 0.298, 0.846], 0.064, 22);
    for (const j of [-1, 1]) {
      const z = j * 0.765;
      box(bed, aluminum, [0.215, 0.157, 0.156], [x - 1.04, 0.271, z], 0.016);
      tube(bed, ink, [x - 1.04, 0.299, z], [x - 1.04, 0.299, j * 0.869], 0.083, 13);
      tube(bed, satin, [x - 1.04, 0.367, z], [x - 1.04, 0.397, z], 0.049, 6);
      box(lift, ink, [0.221, 0.139, 0.259], [x, 0.229, j * 0.415], 0.022);
      tube(lift, aluminum, [x, 0.266, j * 0.416], [x, 0.453, j * 0.416], 0.082, 19);
      tube(head, satin, [x, 0.318, j * 0.416], [x, 0.632, j * 0.416], 0.059, 22);
      box(head, black, [0.196, 0.065, 0.213], [x, 0.532, j * 0.416], 0.022);
      // Plate support pad
      box(bed, rubber, [0.37, 0.109, 0.426], [0.67 + i * 0.921, 0.089, j * 0.675], 0.024);
    }
    for (let k = 0; k < 17; k++) {
      box(bed, aluminum, [0.036, 0.011, 0.034], [-1.795 + k * 0.065, 0.241, 0.741 * i]);
    }
    for (let k = 0; k < 15; k++) {
      box(chip, copper, [0.04, 0.032, 0.186], [-0.52 + k * 0.069, 0.008, i * 0.604], 0.004);
      box(chip, ceramic, [0.028, 0.012, 0.076], [-0.52 + k * 0.069, 0.024, i * 0.606], 0.002);
    }
    box(chip, dielectric, [1.104, 0.031, 0.116], [-0.039, 0.015, i * 0.421], 0.009);
    for (let j = 0; j < 6; j++) {
      box(chip, copper, [0.115, 0.017, 0.03], [-0.457 + j * 0.18, 0.034, i * 0.424]);
      box(chip, black, [0.068, 0.029, 0.034], [-0.457 + j * 0.18, 0.046, i * 0.424]);
    }
  }
  placard(
    lift,
    "YZ   /   FLEXURE   STAGE",
    [-0.25, 0.37, 0.62],
    0.729,
    0.105,
    "#d8e3e3",
    "#203b48",
  );
  for (const t of [0.07, 0.127, 0.273, 0.335, 0.551, 0.657, 0.768]) {
    const r = t < 0.32 ? 0.144 : t < 0.65 ? 0.097 : 0.047;
    ring(grip, t === 0.127 || t === 0.657 ? warning : black, r, 0.006, "x", [t, 0, 0]);
  }
  turn(
    grip,
    black,
    [
      [0.093, -0.787],
      [0.123, -0.755],
      [0.125, -0.616],
      [0.164, -0.581],
      [0.163, -0.439],
    ],
    "x",
    [0, 0, 0],
  );
  for (let i = 0; i < 7; i++) ring(grip, rubber, 0.127, 0.012, "x", [-0.732 + 0.021 * i, 0, 0]);
  turn(
    grip,
    copper,
    [
      [0.11, -0.61],
      [0.167, -0.592],
      [0.168, -0.512],
      [0.199, -0.495],
      [0.199, -0.46],
    ],
    "x",
    [0, 0, 0],
  );
  turn(
    grip,
    copper,
    [
      [0.043, 0.788],
      [0.049, 0.799],
      [0.048, 0.832],
      [0.038, 0.842],
    ],
    "x",
    [0, 0, 0],
  );
  tube(grip, black, [1.026, 0, 0], [1.029, 0, 0], 0.015, 24);
  tube(grip, amber, [1.029, 0, 0], [1.031, 0, 0], 0.0085, 18);
  const dial = group(slide, -0.221, 0.33, 1.097);
  tube(lift, satin, [-0.221, 0.33, 0.462], [-0.221, 0.33, 1.023], 0.092, 28);
  tube(bed, black, [-1.261, 0.4, 0.61], [-1.261, 0.4, 0.916], 0.143, 42);
  box(bed, teal, [0.39, 0.186, 0.149], [-1.261, 0.278, 0.79], 0.017);
  tube(dial, satin, [0, 0, -0.237], [0, 0, 0.066], 0.121, 52);
  tube(dial, black, [0, 0, 0.032], [0, 0, 0.191], 0.132, 52);
  tube(dial, aluminum, [0, 0, 0.18], [0, 0, 0.204], 0.102, 8);
  for (let j = 0; j < 50; j++) {
    const a = (j * Math.PI) / 25;
    const part = box(
      dial,
      ink,
      [0.005, 0.005, j % 5 ? 0.062 : 0.121],
      [0.121 * Math.sin(a), 0.121 * Math.cos(a), -0.068],
    );
    part.rotation.z = -a;
    box(
      dial,
      satin,
      [0.005, 0.008, 0.142],
      [0.131 * Math.sin(a), 0.131 * Math.cos(a), 0.1],
    ).rotation.z = -a;
  }
  ring(dial, warning, 0.123, 0.009, "z", [0, 0, 0.024]);
  const consoleBox = group(base, -3.183, 0.042, -1.653);
  consoleBox.rotation.y = -0.186;
  const rx = group(consoleBox),
    meter = opticalMeter();
  box(rx, teal, [2.496, 1.731, 1.124], [0, 0.945, 0], 0.109);
  box(rx, ceramic, [2.364, 1.574, 0.117], [0, 0.931, 0.531], 0.068);
  box(rx, black, [1.623, 1.207, 0.064], [-0.241, 0.963, 0.607], 0.046);
  mesh(
    rx,
    new T.PlaneGeometry(1.51, 1.047),
    new T.MeshBasicMaterial({ map: meter.front }),
    -0.241,
    0.963,
    0.645,
  );
  placard(
    rx,
    "OPTICAL POWER    /    RX  24",
    [-0.116, 1.659, 0.597],
    1.208,
    0.086,
    "#273643",
    "#c8c6b6",
  );
  for (let j = 0; j < 6; j++)
    box(rx, j ? ink : teal, [0.172, 0.088, 0.072], [-0.777 + 0.223 * j, 0.259, 0.601], 0.023);
  for (let j = 0; j < 19; j++)
    box(rx, ink, [0.043, 0.367, 0.033], [-0.563 + 0.06 * j, 1.409, -0.546]);
  for (let j = 0; j < 14; j++)
    box(rx, ink, [0.048, 0.424, 0.024], [1.224, 1.066, -0.394 + j * 0.052], 0.009);
  for (let i = 0; i < 3; i++) {
    const y = 1.452 - i * 0.414;
    tube(rx, black, [0.847, y, 0.603], [0.847, y, 0.685], 0.16, 26);
    tube(rx, aluminum, [0.847, y, 0.666], [0.847, y, 0.753], 0.133, 22);
    ring(rx, black, 0.137, 0.009, "z", [0.847, y, 0.716]);
    box(rx, ink, [0.018, 0.067, 0.021], [0.847, y + 0.072, 0.754]);
    box(rx, i === 0 ? bright : amber, [0.044, 0.031, 0.027], [0.661, y, 0.599]);
  }
  for (const sx of [-1, 1])
    for (const z of [-1, 1])
      box(rx, rubber, [0.271, 0.141, 0.249], [sx * 0.901, 0.069, z * 0.376], 0.037);
  tube(rx, aluminum, [-0.996, 0.252, 0.572], [-0.996, 0.252, 0.701], 0.083, 14);
  tube(rx, black, [-0.996, 0.252, 0.68], [-0.996, 0.252, 0.816], 0.062, 19);
  box(rx, black, [0.307, 0.101, 0.086], [0.847, 0.256, 0.589], 0.028);
  const end = consoleBox.localToWorld(new T.Vector3(-0.996, 0.252, 0.792));
  const lead = flexWire(
    base,
    warning,
    [
      [-1.79, 0.88, 0],
      [-1.998, 0.881, 0],
      [-2.367, 1.002, 0.113],
      [-2.841, 0.691, 0.347],
      [-3.364, 0.23, 0.489],
      [-4.466, 0.151, 0.169],
      [-4.474, 0.182, -0.253],
      [end.x - 0.024, 0.28, -0.429],
      end.toArray(),
    ],
    0.054,
    72,
    14,
  );
  lead.cable.userData.moving = true;
  const socket = group(deck, -0.569, 0.8, 0);
  const interfaceSkin = group(socket);
  box(interfaceSkin, ink, [0.095, 0.28, 0.372], [0, 0, 0], 0.019);
  box(interfaceSkin, copper, [0.014, 0.262, 0.335], [-0.04, 0, 0], 0.016);
  const face = mesh(
    interfaceSkin,
    new T.PlaneGeometry(0.346, 0.264),
    new T.MeshStandardMaterial({
      map: tex(
        (c, w, h) => {
          c.fillStyle = "#0e2129";
          c.fillRect(0, 0, w, h);
          c.translate(w / 2, h / 2);
          for (let i = -10; i <= 10; i++)
            for (const a of [-1, 1]) {
              c.fillStyle = i % 5 ? "#b7bcc1" : "#d4ac67";
              c.fillRect(i * 48, 312 * a, 3, -a * (i % 5 ? 29 : 51));
              c.fillRect(412 * a, i * 48, -a * (i % 5 ? 29 : 51), 3);
            }
          for (let i = 1; i <= 3; i++) {
            c.beginPath();
            c.lineWidth = 3;
            c.strokeStyle = "#659ea1";
            c.ellipse(0, 0, i * 76, i * 57, 0, 0, Math.PI * 2);
            c.stroke();
          }
          c.fillStyle = "#dffbfa";
          c.fillRect(-343, -1, 686, 2);
          c.fillRect(-1, -281, 2, 562);
        },
        864,
        660,
      ),
      roughness: 0.24,
      metalness: 0.54,
    }),
    -0.048,
    0,
    0,
  );
  face.rotation.y = -Math.PI / 2;
  const stripe = glow(0x5dfadb, 0.69);
  for (let j = 0; j < 5; j++)
    box(interfaceSkin, stripe, [0.006, 0.098, 0.015], [0.048, 0, -0.057 + j * 0.028]);
  const guide = glow(0x3bffe3, 1.52);
  guide.color.set(0x0e4844);
  tube(interfaceSkin, ceramic, [-0.0483, 0, 0], [-0.05, 0, 0], 0.04, 37);
  tube(interfaceSkin, black, [-0.0499, 0, 0], [-0.0506, 0, 0], 0.036, 37);
  ring(interfaceSkin, guide, 0.019, 0.0022, "x", [-0.05078, 0, 0]);
  tube(interfaceSkin, guide, [-0.051, 0, 0], [-0.0504, 0, 0], 0.009, 23);
  const wave = group(base),
    photons = group(base),
    stamp = glowStamp();
  // The coupling efficiency controls the transmitted path only. Launch power stays fixed.
  const route = new T.CatmullRomCurve3(
    [
      [0.134, 0.898, 0],
      [0.232, 0.898, 0],
      [0.363, 0.898, -0.102],
      [0.537, 0.898, -0.139],
      [0.707, 0.898, -0.139],
      [0.84, 0.898, 0.038],
      [0.949, 0.898, 0.127],
      [1.068, 0.898, 0.127],
      [1.282, 0.898, 0.127],
    ].map((p) => new T.Vector3(...p)),
  );
  for (const [r, m] of [
    [0.014, ink],
    [0.008, guide],
  ] as const)
    mesh(wave, new T.TubeGeometry(route, 84, r, 9, false), m, 0, m === guide ? 0.012 : 0, 0);
  for (let i = 0; i < 3; i++) {
    const x = 0.54 + i * 0.157;
    ring(wave, copper, 0.062, 0.009, "y", [x, 0.896, -0.214]);
    ring(wave, guide, 0.061, 0.004, "y", [x, 0.905, -0.214]);
    wire(
      wave,
      guide,
      [
        [x - 0.05, 0.903, -0.27],
        [x - 0.052, 0.903, -0.32],
        [x + 0.025, 0.903, -0.378],
      ],
      0.005,
    );
    wire(
      wave,
      copper,
      [
        [x + 0.017, 0.901, -0.374],
        [x + 0.038, 0.9, -0.397],
        [x + 0.06, 0.9, -0.429],
      ],
      0.005,
    );
  }
  for (const z of [-0.028, 0.014])
    wire(
      wave,
      copper,
      [
        [0.28, 0.893, 0.225 + z],
        [0.44, 0.893, 0.235 + z],
        [0.6, 0.893, 0.319 + z],
        [1.016, 0.893, 0.322 + z],
        [1.32, 0.893, 0.319 + z],
      ],
      0.003,
    );
  box(wave, ink, [0.118, 0.023, 0.148], [1.288, 0.901, 0.126], 0.014);
  for (let k = 0; k < 11; k++)
    box(wave, copper, [0.004, 0.009, 0.099], [1.241 + k * 0.009, 0.917, 0.126]);
  const pulses = Array.from({ length: 5 }, () => halo(photons, stamp, 0x59fff5, [0, 0, 0], 0.146));
  const glowPort = halo(base, stamp, 0x60fff0, [1.288, 0.927, 0.126], 0.244, 1);
  const beam = group(base, ferruleOrigin.x, ferruleOrigin.y, 0),
    gap = detectorPlane - ferruleOrigin.x;
  beam.name = "Coupler launch gap";
  const emitter = glow(0xff3920, 3.53);
  tube(beam, emitter, [0, 0, 0], [gap - 0.0003, 0, 0], 0.0024, 17, 0.0043);
  tube(
    beam,
    new T.MeshBasicMaterial({
      color: 0xff663a,
      transparent: true,
      opacity: 0.151,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    [0, 0, 0],
    [gap, 0, 0],
    0.006,
    21,
    0.011,
  );
  halo(beam, stamp, 0xff4323, [gap - 0.005, 0, 0], 0.194);
  halo(beam, stamp, 0xffaa26, [0.001, 0, 0], 0.079);
  const point = new T.PointLight(0xff3615, 0.003, 0.139, 1.88);
  beam.add(point);
  point.position.x = gap - 0.02;
  ferrule.name = "Optical ferrule";
  stage.name = "Fibre micropositioner";
  socket.name = "SiPIC edge receiver";
  for (const g of [grip, bed, lift, head, chip, dial, rx, interfaceSkin, wave]) batch(g);
  return {
    consoleBox,
    update(f: WorldFrame, p: ViewOptions) {
      const dz = f.planeX * ferruleGain,
        dy = f.planeY * ferruleGain,
        t = f.t;
      const r = f.metric * 0.01;
      slide.position.z = dz;
      stage.position.y = dy;
      dial.rotation.z = -dz * 22;
      beam.position.set(ferruleOrigin.x, ferruleOrigin.y + dy, dz);
      meter.update(f, p.variant === 1, p.camera === 3);
      const a = lead.curve.points;
      for (let j = 0; j < 2; j++) a[j].setY(0.88 + dy).setZ(dz);
      a[2].setY(1.002 + dy * 0.57).setZ(0.113 + dz * 0.56);
      lead.pose();
      stripe.emissiveIntensity = 0.059 + 1.764 * r;
      guide.emissiveIntensity = 0.006 + r * (p.variant ? 4.07 : 1.847);
      glowPort.material.opacity = r * (p.variant ? 1.41 : 0.784);
      photons.visible = p.variant === 1;
      if (photons.visible)
        for (const [j, pt] of pulses.entries()) {
          pt.material.opacity = r * 1.38;
          route.getPointAt((0.545 * t + j * 0.2) % 1, pt.position);
          pt.position.y += 0.025;
        }
    },
  };
}
