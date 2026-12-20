import { TorusGeometry, Euler } from "three";
import type { Batch } from "./machined-model";
import {
  Parts,
  type Pt,
  mm,
  dual,
  black,
  gun,
  chrome,
  steel,
  amber,
  ceramic,
  brass,
  ice,
  pedestal,
} from "./payload-parts";

const race = "#c63421",
  flight = "#21466a",
  claret = "#651b2b",
  charcoal = "#222931";
const level: Pt = [0, 0, 0];

// Twin slideways bridging the flange and the four different seat shells.
function seatPan(p: Parts) {
  p.disc([0, 0, 29], 91, 14, gun, "machined", 48);
  pedestal(p, 91, 36);
  for (const s of dual) {
    const x = s * 47;
    p.box([15, 114, 15], [x, -2, 42.5], steel, "machined", level, 1.8);
    if (p.contact) continue;
    p.box([15.6, 101, 3.5], [x, -4, 42], black);
    p.box([11, 2, 9], [x, -59, 42], gun);
    p.bar([x, -59.5, 42], [x, -61, 42], 2.7, chrome);
    for (const y of [-40, 30]) {
      p.box([3, 11, 9], [x + s * 7, y, 42], gun);
      p.bar([x + s * 8, y, 42], [x + s * 9.2, y, 42], 2.8, chrome);
    }
  }
  p.shell(
    [
      [49, 136, 122, 0, 0, 14],
      [52, 149, 136, 0, -2, 12],
      [64, 154, 137, 0, -1, 10],
      [70, 147, 132, 0, 0, 10],
    ],
    gun,
  );
  if (!p.contact) {
    p.box([100, 3, 7], [0, -69, 59], black, "rubber", level, 1);
    for (let i = 0; i < 9; i++)
      p.box([1.4, 1.6, 5], [-32 + i * 8, -70.6, 59], steel, "machined", [0, 0.22, 0]);
    p.box([33, 1.6, 7], [0, 66.4, 59], chrome);
  }
}

// Stitched seat and contoured headrest with a self-supporting tapered shell.
function bucket(p: Parts, aviation: boolean) {
  const edge = aviation ? flight : race;
  const liner = aviation ? "#31506b" : "#25292c";
  p.shell(
    [
      [64, 124, 97, 0, -6, 13],
      [76, 121, 107, 0, -9, 16],
      [88, 108, 105, 0, -10, 12],
      [91, 93, 90, 0, -11, 9],
    ],
    charcoal,
    "fabric",
  );
  p.shell(
    [
      [60, 122, 28, 0, 43, 11],
      [105, 145, 33, 0, 48, 10],
      [154, 137, 35, 0, 54, 15],
      [164, 142, 36, 0, 56, 13],
      [182, 115, 36, 0, 60, 11],
      [189, 84, 29, 0, 64, 10],
      [201, 76, 26, 0, 66, 11],
      [205, 63, 22, 0, 66, 10],
    ],
    black,
    "coated",
    5,
    [
      [0.77, edge, 1.35],
      [Math.PI - 0.77, edge, 1.35],
    ],
  );
  p.shell(
    [
      [80, 86, 27, 0, 37, 9],
      [117, 95, 26, 0, 37, 10],
      [153, 104, 28, 0, 43, 10],
      [171, 82, 26, 0, 49, 10],
      [178, 76, 23, 0, 51, 8],
    ],
    liner,
    "fabric",
  );
  p.shell(
    [
      [174, 62, 20, 0, 52, 8],
      [184, 80, 28, 0, 55, 11],
      [201, 75, 29, 0, 58, 12],
      [206, 69, 27, 0, 59, 11],
    ],
    liner,
    "fabric",
  );
  p.box([72, 35, 15], [0, 61, 209.5], liner, "fabric", level, 6.5);
  for (const s of dual) {
    // Raised side panels, curved lumbar blocks and shoulder wings.
    p.shell(
      [
        [66, 21, 96, s * 60, -11, 10],
        [80, 26, 112, s * 62, -10, 11],
        [92, 23, 110, s * 61, -8, 10],
        [101, 16, 80, s * 60, 2, 8],
        [110, 10, 43, s * 62, 19, 5],
      ],
      liner,
      "fabric",
      5,
      [[s > 0 ? -0.95 : Math.PI + 0.95, edge, 1.05]],
    );
    p.shell(
      [
        [83, 19, 44, s * 60, 27, 7],
        [104, 28, 64, s * 57, 22, 11],
        [135, 26, 43, s * 57, 33, 10],
        [161, 34, 46, s * 58, 40, 13],
        [174, 26, 36, s * 58, 42, 11],
        [179, 15, 27, s * 55, 45, 7],
      ],
      edge,
      "fabric",
      5,
      [
        [s > 0 ? -2.19 : -0.95, aviation ? "#6e9ab0" : "#ffc288", 0.72],
        [s > 0 ? -0.96 : -2.2, liner, 1.04],
      ],
    );
    if (p.contact) continue;
    p.bar([s * 72, 35, 78], [s * 77, 35, 78], 8, steel);
    p.bar([s * 77, 35, 78], [s * 78, 35, 78], 6, black);
    p.bar([s * 78, 35, 78], [s * 79, 35, 78], 3.5, chrome, "machined", 6);
    // Shoulder belt around its metal guide, parked flat on the cushion.
    const belt = aviation ? "#9eaaa7" : "#d5331b",
      stitch = aviation ? "#636b6a" : "#ffb372";
    p.box([21, 5, 12], [s * 24, 34, 163], steel, "machined", [-0.14, 0, 0], 2.2);
    p.box([16, 6, 6], [s * 24, 33, 163], black, "rubber");
    p.strap(
      [
        [s * 24, 33, 163],
        [s * 23, 26, 156],
        [s * 20, 23.4, 132],
        [s * 17, 21.7, 104],
        [s * 16, 18, 95],
        [s * 15, 12, 92.25],
        [s * 10, -10, 92.8],
        [s * 5.8, -21, 94.7],
      ],
      12,
      [-1, 0, 0],
      belt,
      stitch,
    );
    p.box([15.8, 5.6, 14], [s * 21, 24.8, 142], steel, "machined", [-0.145, s * 0.108, 0], 1.35);
    p.box([11, 2, 8], [s * 21, 21.9, 142], black, "rubber", [-0.145, s * 0.108, 0]);
    p.box([12, 1.25, 3.2], [s * 21, 20.96, 142], belt, "fabric", [-0.145, s * 0.108, 0]);
    p.box(
      [15.2, 4.2, 1.95],
      [s * 21, 21.95, 146.6],
      chrome,
      "machined",
      [-0.145, s * 0.108, 0],
      0.58,
    );
    p.box([18, 3, 9], [s * 20, 77, 170], steel, "machined", [-0.19, 0, 0], 1);
    p.box([13, 1.8, 5], [s * 20, 79, 170], black, "rubber", [-0.19, 0, 0]);
    p.strap(
      [
        [s * 46, -16, 90],
        [s * 38, -17, 93],
        [s * 18, -22, 92.6],
        [s * 7, -24, 95],
      ],
      11,
      [0, s, 0],
      belt,
      stitch,
    );
    p.box([10.5, 9.8, 1.5], [s * 11, -24, 94.6], steel, "machined", [0, 0, s * 0.13], 0.44);
    p.box([30, 1.8, 1.8], [s * 24, -36, 91.26], gun, "fabric");
    for (let j = 0; j < 3; j++)
      p.box([32, 1.6, 1.15], [s * 20, -39 - 5 * j, 91.14 - 0.23 * j], charcoal, "rubber");
    p.box([7, 3, 4.5], [s * 29, 22.7, 113], black, "rubber", [0, 0, 0], 1.1);
    for (let j = 0; j < 2; j++) p.box([7, 0.6, 1.1], [s * 29, 21.4, 112 + j * 2], edge, "fabric");
  }
  if (p.contact) return;
  p.disc([0, -24, 93.5], 11, 5.5, black);
  p.disc([0, -24, 96.5], 9.2, 2, chrome);
  p.disc([0, -24, 98], 7.7, 2, race, "coated", 24);
  p.box([10, 3, 1.5], [0, -24, 99.5], ceramic);
  p.wire(
    [
      [-33, 50, 205],
      [-31, 44, 206],
      [-25, 43.42, 207],
      [0, 43.5, 207],
      [25, 43.42, 207],
      [31, 44, 206],
      [33, 50, 205],
    ],
    0.62,
    edge,
    "fabric",
    28,
  );
  p.strap(
    [
      [0, -60, 87],
      [0, -48, 91],
      [0, -35, 92.3],
      [0, -29, 94.6],
    ],
    12,
    [1, 0, 0],
    black,
    steel,
  );
  for (let k = 0; k < 4; k++)
    p.disc(
      [5.45 * Math.cos(k * 1.57 + 0.55), -24 + 5.45 * Math.sin(k * 1.57 + 0.55), 99],
      0.63,
      0.62,
      chrome,
      "machined",
      6,
    );
  for (let i = -1; i <= 1; i++)
    p.box([3, 2, 8], [6 * i, 43.5, 198], ceramic, "fabric", [-0.11, 0.39, 0]);
  for (const s of dual) {
    // Outer ribs in the back of the shell, visible in a rear orbit.
    p.wire(
      [
        [s * 41, 62, 67],
        [s * 45, 64, 103],
        [s * 41, 68, 125],
        [s * 34, 72, 153],
        [s * 39, 74, 167],
      ],
      2.8,
      gun,
      "coated",
      17,
    );
    p.wire(
      [
        [s * 13, 61, 69],
        [s * 14, 64, 107],
        [s * 15, 70, 147],
        [s * 11, 73, 161],
      ],
      2.2,
      gun,
      "coated",
      14,
    );
  }
}

function flightControls(p: Parts) {
  for (const s of dual) {
    const x = s * 83;
    p.shell(
      [
        [53, 18, 87, s * 78, -9, 7],
        [69, 26, 101, x, -14, 7],
        [83, 26, 92, x, -17, 7],
        [94, 25, 90, x, -15, 7],
      ],
      gun,
    );
    p.box([22, 34, 7], [x, 11, 95], charcoal, "fabric", level, 3);
    if (p.contact) continue;
    p.box([22, 48, 2], [x, -34, 94], black, "rubber", level, 0.8);
    for (let i = 0; i < 4; i++) {
      p.disc([x + s * 8, -50 + 9 * i, 95], 1.5, 2, i === 1 ? amber : chrome);
      p.box([2, 4, 1.4], [x - s * 8, -50 + 9 * i, 95.2], i === 0 ? ice : steel);
    }
    p.box([2, 49, 3], [s * 95.8, -24, 76], edgeColor(s), "coated");
    p.box([2, 24, 4], [s * 95.9, 12, 76], steel);
    for (const y of [-53, 21])
      p.bar([s * 95, y, 86], [s * 96.8, y, 86], 2.4, chrome, "machined", 6);
  }
  // Right-hand side stick with trigger, left-hand twin throttle quadrants.
  p.bar([83, -35, 92], [80, -38, 127], 5, black, "rubber");
  p.shell(
    [
      [119, 9, 11, 80, -38, 5],
      [132, 14, 17, 80, -40, 5],
      [138, 16, 15, 80, -40, 4],
      [141, 10, 10, 80, -39, 4],
    ],
    gun,
  );
  for (const dx of [-4, 4]) {
    p.bar([-83 + dx, -33, 92], [-83 + dx, -42, 110], 2.8, chrome);
    p.box([7.5, 11, 11], [-83 + dx, -42, 111], black, "rubber", [0.32, 0, 0], 2.4);
  }
  if (p.contact) return;
  for (let j = 0; j < 4; j++)
    p.disc([83 - 0.2 * j, -35, 96 + j * 2.8], 8.5 - j, 3, black, "rubber", 20, 8 - j);
  p.sphere([80, -46, 133], [4.3, 2.6, 3.2], "#ee3322");
  p.disc([80, -40, 141], 3, 2, amber);
  for (const dx of [-4, 4]) {
    p.box([6.8, 3.3, 1.4], [-83 + dx, -43, 116.5], amber, "coated", [0.32, 0, 0]);
    p.box([4, 22, 1], [-83 + dx, -34, 95.5], steel);
  }
}
function edgeColor(s: number) {
  return s < 0 ? amber : "#409bcc";
}

function raceControls(p: Parts) {
  const tilt = 1.145,
    t: Pt = [tilt, 0, 0];
  const q = (x: number, y: number, z = 0): Pt => [
    x,
    -96 + y * Math.cos(tilt) - z * Math.sin(tilt),
    142 + y * Math.sin(tilt) + z * Math.cos(tilt),
  ];
  p.bar([0, -62, 60], [0, -109, 129], 8, gun);
  p.bar([0, -110, 131], q(0, 0, -5), 8.5, steel);
  p.loop(q(0, 0), 36, 5.65, black, "rubber", t, 64);
  p.box([66, 14, 7], q(0, 0), black, "coated", t, 3);
  p.box([12, 36, 6], q(0, -17), gun, "coated", t, 2.6);
  p.bar(q(0, 0, -6), q(0, 0, 7), 11, steel);
  if (p.contact) return;
  p.bar(q(0, 0, 6.8), q(0, 0, 8), 8.8, black, "rubber");
  p.bar(q(0, 0, 8), q(0, 0, 8.8), 4.2, amber, "machined", 6);
  for (let i = 0; i < 6; i++) {
    const x = 7 * Math.cos((i * Math.PI) / 3),
      y = 7 * Math.sin((i * Math.PI) / 3);
    p.bar(q(x, y, 7.8), q(x, y, 8.7), 0.96, chrome, "machined", 6);
  }
  p.box([6, 11.8, 11.9], q(0, 36), amber, "fabric", t, 1.8);
  for (const s of dual) {
    const mid = s > 0 ? 0 : Math.PI;
    const wrap = (start: number, width: number, tube: number, color: string) => {
      // Turn both edges of each cover back into the wheel so the trim
      // is closed onto the core even at a grazing angle.
      const steps = width > 0.1 ? 28 : 6;
      const g = new TorusGeometry(0.036, tube * 0.001, 12, steps, width);
      const v = g.getAttribute("position");
      for (let j = 0; j <= 12; j++)
        for (const i of [0, steps]) {
          const k = j * (steps + 1) + i,
            angle = i ? width : 0;
          const r = 0.036 + 0.00495 * Math.cos((j * Math.PI) / 6);
          v.setXYZ(
            k,
            r * Math.cos(angle),
            r * Math.sin(angle),
            0.00495 * Math.sin((j * Math.PI) / 6),
          );
        }
      g.computeVertexNormals();
      g.rotateZ(start + mid);
      p.b.add(g, color, "fabric", mm(q(0, 0)), new Euler(...t));
    };
    wrap(-0.45, 0.9, 6.04, race);
    for (const a of [-0.482, 0.45]) wrap(a, 0.032, 6.12, black);
    for (let i = -4; i <= 4; i++) wrap(0.089 * i, 0.0095, 6.13, "#851d1b");
    p.box([7, 32, 4], q(23 * s, 3, 6), gun, "machined", t, 1.6);
    p.box([3.2, 23.4, 1.6], q(23 * s, 3, 8), steel, "machined", t, 0.5);
    p.box([11, 10, 2], q(18 * s, 0.4, 4), gun, "coated", t, 1.1);
    for (const a of [-1, 1])
      p.bar(q(18 * s, 3 * a, 5), q(18 * s, 3 * a, 6), 2.15, a * s < 0 ? amber : ice, "coated", 10);
    p.bar(q(21 * s, -2, 6), q(14 * s, -2, 6), 0.7, black);
    if (s > 0) p.bar(q(17.5, -5, 6), q(17.5, 1, 6), 0.7, black);
    p.wire(
      [
        [42 * s, -63, 60],
        [29 * s, -74, 57],
        [14 * s, -84, 69],
        [4 * s, -88, 88],
      ],
      3.7,
      gun,
      "coated",
    );
  }
  p.wire(
    [
      [0, -66, 56],
      [0, -77, 55],
      [0, -86, 63],
      [0, -110, 98],
      [0, -114, 122],
    ],
    2.3,
    black,
  );
}

// Operator's seat is narrower, supported on two stanchions. The rear of
// the instrument hood faces outward. The control face is aimed at the seat.
function rail(p: Parts) {
  const cover = "#1b4552",
    lining = "#3a5b60";
  p.shell(
    [
      [67, 106, 82, 0, 0, 17],
      [72, 117, 99, 0, -3, 17],
      [86, 115, 94, 0, -5, 20],
      [90, 98, 83, 0, -4, 20],
    ],
    cover,
    "fabric",
  );
  p.shell(
    [
      [72, 96, 18, 0, 48, 8],
      [86, 111, 26, 0, 48, 10],
      [154, 111, 33, 0, 55, 13],
      [166, 104, 32, 0, 56, 13],
      [172, 79, 29, 0, 57, 12],
    ],
    black,
  );
  p.shell(
    [
      [85, 91, 15, 0, 35, 7],
      [99, 98, 21, 0, 33, 8],
      [142, 98, 22, 0, 39, 9],
      [163, 91, 18, 0, 44, 8],
      [166, 79, 14, 0, 45, 6],
    ],
    lining,
    "fabric",
    5,
    [
      [-0.94, "#a2aaa0", 0.81],
      [-2.19, "#a2aaa0", 0.81],
    ],
  );
  for (const s of dual) {
    p.bar([s * 24, 58, 165], [s * 24, 58, 186], 3.6, chrome);
    p.box([8, 15, 46], [s * 62, 21, 91], steel, "machined", level, 1.8);
    p.box([19, 71, 14], [s * 62, 0, 115], charcoal, "rubber", [0.06, 0, 0], 4);
    p.box([13, 103, 9], [s * 43, -76, 53], steel, "machined", level, 1.5);
    p.box([18, 38, 22], [s * 43, -103, 67], gun, "coated", level, 2);
    if (p.contact) continue;
    p.box([5, 60, 2], [s * 62, 0, 121.4], gun, "rubber", [0.06, 0, 0], 0.87);
    for (let k = 0; k < 3; k++)
      p.box([5, 3.1, 10], [s * (25 + k * 9), 68.95, 131], black, "rubber", [-0.154, 0, 0]);
    p.bar([s * 65, 24, 87], [s * 68, 24, 87], 5.2, chrome);
    p.box([13, 2.4, 54], [s * 31, 66.8, 121], gun, "coated", [-0.154, 0, 0]);
  }
  p.box([81, 27, 26], [0, 58, 192], cover, "fabric", [-0.08, 0, 0], 6);
  // Rounded cab panel and a separately canted display face.
  p.shell(
    [
      [72, 144, 44, 0, -106, 10],
      [82, 164, 58, 0, -106, 9],
      [90, 176, 63, 0, -106, 10],
      [97, 176, 62, 0, -107, 10],
    ],
    cover,
  );
  p.box([150, 39, 18], [-2, -121, 107], gun, "coated", [-0.59, 0, 0], 3);
  p.bar([58, -88, 94], [58, -84, 116], 3.4, steel);
  p.bar([46, -84, 116], [69, -84, 116], 4.6, amber, "coated", 20);
  if (p.contact) return;
  const angle = -0.59;
  const face: Pt = [angle, 0, 0];
  const q = (x: number, y: number, z: number): Pt => [
    x,
    -121 + y * Math.cos(angle) - z * Math.sin(angle),
    107 + y * Math.sin(angle) + z * Math.cos(angle),
  ];
  for (let j = 0; j < 3; j++) {
    const x = -48 + j * 46;
    p.box([42, 30, 3], q(x, 0, 9), black, "rubber", face, 1.4);
    p.box([38, 26, 1], q(x, 0, 10.6), "#0d2733", "polished", face);
    for (const s of dual) p.box([1.6, 7, 0.81], q(x + 20 * s, 0, 10.5), steel, "machined", face);
  }
  p.disc([58, -88, 98], 7, 4, black);
  p.disc([-56, -88, 99], 6, 5, chrome);
  p.disc([-56, -88, 102], 5.1, 4, race, "coated");
  for (let i = 0; i < 8; i++)
    p.box(
      [6, 6, 3.5],
      [-35 + i * 10, -85, 98],
      i > 5 ? amber : i === 4 ? ice : black,
      "rubber",
      level,
      0.9,
    );
  for (let i = 0; i < 22; i++) p.box([2.7, 2, 9], [-54.5 + i * 5, -137.7, 92.5], black);
  for (const s of dual) {
    p.box([9, 15, 2], [s * 80, -111, 97], steel);
    p.screw([s * 80, -111, 98], 2);
  }
}

function cinema(p: Parts) {
  p.shell(
    [
      [60, 121, 113, 0, -4, 18],
      [78, 130, 127, 0, -6, 19],
      [89, 128, 119, 0, -9, 20],
      [93, 108, 110, 0, -10, 20],
      [94, 80, 82, 0, -11, 19],
    ],
    claret,
    "fabric",
  );
  p.shell(
    [
      [60, 139, 23, 0, 47, 10],
      [128, 143, 34, 0, 59, 13],
      [193, 144, 34, 0, 75, 15],
      [198, 118, 31, 0, 77, 15],
      [202, 96, 26, 0, 77, 12],
    ],
    "#341921",
    "coated",
    5,
    [
      [0.95, brass, 1.1],
      [2.19, brass, 1.1],
    ],
  );
  p.shell(
    [
      [84, 118, 38, 0, 35, 18],
      [121, 125, 41, 0, 41, 17],
      [159, 130, 39, 0, 52, 17],
      [186, 124, 43, 0, 62, 18],
      [200, 108, 38, 0, 68, 17],
    ],
    claret,
    "fabric",
    5,
    [
      [-0.64, "#d38e68", 0.94],
      [-2.51, "#d38e68", 0.94],
    ],
  );
  p.shell(
    [
      [155, 84, 24, 0, 43, 10],
      [168, 103, 33, 0, 46, 15],
      [190, 108, 42, 0, 54, 18],
      [199, 105, 39, 0, 60, 16],
      [202, 95, 32, 0, 68, 13],
    ],
    "#81263a",
    "fabric",
    5,
    [
      [-0.93, "#b05a69", 0.9],
      [-2.2, "#b05a69", 0.9],
    ],
  );
  p.box([109, 45, 17], [0, 66, 202.5], "#81263a", "fabric", level, 8.2);
  for (const s of dual) {
    p.shell(
      [
        [57, 16, 91, s * 67, -2, 7],
        [72, 26, 118, s * 74, 0, 10],
        [101, 29, 128, s * 76, -6, 13],
        [117, 31, 130, s * 76, -5, 13],
      ],
      "#421d26",
    );
    p.box([33, 129, 15], [s * 76, -5, 118], claret, "fabric", level, 5);
    if (p.contact) continue;
    // Recessed cup well and two-stage lip.
    p.disc([s * 76, -46, 125.35], 13.3, 1.8, black, "rubber");
    p.disc([s * 76, -46, 126.3], 10.5, 0.25, "#08090b", "fabric");
    p.loop([s * 76, -46, 126.3], 12.8, 1.4, brass, "polished");
    p.loop([s * 76, -46, 126.4], 10.6, 0.48, gun);
    p.wire(
      [
        [s * 87, -66, 115],
        [s * 92, -55, 115],
        [s * 92, 39, 115],
        [s * 87, 56, 115],
      ],
      1.2,
      brass,
      "machined",
      25,
    );
    p.box([13.5, 32, 2], [s * 76, -5, 125.4], brass, "machined", level, 0.86);
    p.box([11.5, 30, 2], [s * 76, -5, 126.1], black, "rubber", level, 0.87);
    for (let i = 0; i < 2; i++) {
      const v: Pt = [s * 76, 13 * i - 11, 127];
      p.disc(v, 4.3, 1.2, gun, "machined", 18);
      p.box([4.8, 0.9, 0.4], [v[0], v[1], 127.7], i ? amber : ice, "coated");
      if (i) p.box([0.9, 4.8, 0.4], [v[0], v[1], 127.7], amber, "coated");
    }
  }
  if (p.contact) return;
  for (let i = -3; i <= 3; i++) {
    p.box(
      [14.3, 11, 66],
      [15.7 * i, 23.4, 123],
      i % 2 ? "#752337" : "#742033",
      "fabric",
      [-0.24, 0, 0],
      5.4,
    );
    p.box([14.3, 81, 6.5], [15.7 * i, -14, 92.7], "#701e31", "fabric", level, 2.9);
  }
  // Stitched folds in the front lumbar pad.
  for (let j = -3; j <= 3; j++) {
    for (let k = 0; k < 9; k++) {
      const z = 106 + k * 5.45;
      const y = 23.4 - (123 - z) * 0.245 - 5.32;
      p.bar([15.7 * j + 2, y, z], [15.7 * j + 2, y + 0.67, z + 2.7], 0.35, "#bc6e75", "fabric", 6);
    }
  }
  p.wire(
    [
      [-50, 46, 199],
      [-44, 44.2, 199],
      [0, 44.2, 199],
      [44, 44.2, 199],
      [50, 46, 199],
    ],
    0.71,
    "#b35a61",
    "fabric",
    25,
  );
  p.box([95, 3, 6], [0, 86.6, 169], brass, "coated", [-0.24, 0, 0], 1.1);
}

export function seatAssembly(id: string, b: Batch) {
  const p = new Parts(b);
  seatPan(p);
  switch (id) {
    case "rail":
      rail(p);
      break;
    case "cinema":
      cinema(p);
      break;
    case "flight":
      bucket(p, true);
      flightControls(p);
      break;
    case "driving":
      bucket(p, false);
      raceControls(p);
      break;
  }
}
