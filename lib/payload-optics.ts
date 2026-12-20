import * as T from "three";
import {
  Parts,
  type Pt,
  tau,
  dual,
  ring,
  black,
  gun,
  chrome,
  steel,
  amber,
  brass,
  ceramic,
  ice,
  pedestal,
} from "./payload-parts";

const up: Pt = [0, 0, 0],
  face: Pt = [Math.PI / 2, 0, 0],
  port: Pt = [0, Math.PI / 2, 0];

// Axial facing is to -Y (viewer side). A dark multilayer lens with two
// convex elements, iris and retaining rings preserves parallax off-centre.
function objective(p: Parts, x: number, z: number, y: number, r: number) {
  if (p.contact) return;
  const band = (depth: number, radius: number, c: string) => {
    p.bar([x, y - depth + 0.85, z], [x, y - depth, z], radius, c, "polished", 48);
  };
  band(0.15, r, black);
  p.loop([x, y, z], r, 0.8, gun, "machined", face);
  p.loop([x, y - 0.2, z], r * 0.92, 0.46, steel, "polished", face);
  band(0.43, r * 0.89, "#1e404c");
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10 + 0.25;
    const q = (u: number, w: number): Pt => [x + u * Math.cos(w), y - 0.6, z + u * Math.sin(w)];
    p.bar(q(r * 0.86, a), q(r * 0.52, a + 0.45), 0.29, "#679a9c", "polished", 6);
  }
  p.sphere([x, y - 0.45, z], [r * 0.67, 1.24, r * 0.67], "#214459", "lens");
  p.loop([x, y - 0.95, z], r * 0.64, 0.62, "#242839", "machined", face);
  p.loop([x, y - 1.2, z], r * 0.44, 0.6, "#4c716d", "polished", face);
  p.sphere([x, y - 1.3, z], [r * 0.42, 1.54, r * 0.42], "#0e212c", "lens");
  p.sphere([x - r * 0.25, y - 2.42, z + r * 0.17], [r * 0.098, 0.35, r * 0.069], "#84b4ce", "lens");
}
function focusRing(p: Parts, x: number, z: number, y: number, w: number, r: number, color: string) {
  if (p.contact) return;
  p.bar([x, y + w / 2, z], [x, y - w / 2, z], r, color, "rubber", 64);
  for (let i = 0; i < 64; i++) {
    const a = (i * tau) / 64;
    p.box([1.35, w * 0.93, 1], [x + r * Math.cos(a), y, z + r * Math.sin(a)], gun, "rubber", [
      0,
      -a,
      0,
    ]);
  }
}
export function marineScope(p: Parts) {
  p.disc([0, 0, 32], 74, 20, gun, "machined", 48);
  pedestal(p, 74, 42);
  p.disc([0, 0, 45], 59, 7, steel, "machined", 48);
  for (const s of dual) {
    const x = 52 * s;
    p.shell(
      [
        [42, 19, 56, x, 0, 8],
        [57, 16, 47, x, 0, 8],
        [98, 12, 44, x, 0, 5],
        [110, 12, 38, x, 0, 5],
        [118, 11, 24, x, 0, 5],
        [122, 10, 12, x, 0, 4],
      ],
      ceramic,
    );
    p.bar([42 * s, 0, 100], [62 * s, 0, 100], 16.7, steel);
    if (p.contact) continue;
    p.bar([58 * s, 0, 100], [62.5 * s, 0, 100], 14, gun);
    p.loop([62.6 * s, 0, 100], 14, 0.92, chrome, "machined", port);
    p.bar([62 * s, 0, 100], [63 * s, 0, 100], 9.8, black);
    p.bar([63 * s, 0, 100], [63.5 * s, 0, 100], 4.8, amber, "coated", 6);
    p.box([1, 16, 25], [s * 59.8, 0, 66], gun, "coated", up, 0.4);
    for (let i = 0; i < 4; i++) p.box([1.5, 12, 1], [s * 60.2, 0, 59 + 4 * i], steel, "machined");
    p.box([5, 3, 17], [x, -22.7, 72], amber, "coated", up, 0.9);
  }
  p.sphere([0, 0, 100], [47, 47, 47], ceramic, "coated");
  p.bar([0, -32, 100], [0, -63, 100], 30, gun, "machined", 48);
  p.bar([0, -62, 100], [0, -71, 100], 26, black, "rubber", 48);
  if (p.contact) return;
  for (const y of [-61.5, -53, -45, -39])
    p.loop([0, y, 100], 30, 0.7, y === -53 ? amber : steel, "machined", face);
  p.loop([0, 0, 100], 46.9, 1, gun, "coated", port);
  for (const s of dual) {
    p.loop([s * 10, 0, 100], 45.7, 0.45, steel, "machined", port);
    p.loop([s * 34, 0, 100], 32.2, 0.7, steel, "machined", port);
    p.wire(
      [
        [s * 41, 3, 48],
        [s * 45, 26, 50],
        [s * 47, 27, 71],
        [s * 52, 23, 92],
        [s * 54, 18, 99],
      ],
      1.8,
      black,
    );
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10;
    const x = 27.65 * Math.cos(a),
      z = 100 + 27.65 * Math.sin(a);
    p.bar([x, -62, z], [x, -63.6, z], 1.25, chrome, "machined", 8);
  }
  objective(p, 0, 100, -71, 22);
  p.markings(56, 48.5, 60, 5, gun);
  p.disc([0, 0, 49], 36, 2, black);
  p.loop([0, 0, 34], 73.9, 0.85, amber, "coated");
  p.wire(
    [
      [0, 42, 90],
      [0, 45, 104],
      [0, 39, 121],
      [0, 15, 143],
    ],
    1.9,
    gun,
    "coated",
  );
}

export function cameraHead(p: Parts) {
  p.box([124, 89, 14], [0, 0, 29], gun, "machined", up, 3);
  p.box([104, 55, 67], [0, 0, 68], charcoal, "coated", up, 4);
  p.box([27, 67, 65], [54, 0, 67], black, "rubber", up, 6);
  p.shell(
    [
      [98, 44, 34, -18, 1, 6],
      [104, 39, 33, -18, 1, 4],
      [113, 30, 27, -18, 1, 5],
      [115, 27, 25, -18, 1, 4],
    ],
    gun,
  );
  p.box([32, 15, 17], [-18, 17, 105], black, "rubber", up, 3);
  p.bar([-17, -25, 69], [-17, -63, 69], 26, gun, "machined", 48);
  p.bar([-17, -59, 69], [-17, -77, 69], 29, black, "rubber", 48);
  p.disc([24, 4, 103], 11, 8, gun, "coated");
  p.box([11, 9, 11], [-56, 0, 62], black, "rubber", up, 1.5);
  if (p.contact) return;
  for (const s of dual) {
    p.box([113, 4, 1], [0, s * 37, 36.1], chrome, "machined");
    for (const x of [-53, 53]) p.screw([x, s * 37, 36.8], 2.55);
    p.box([3, 68, 2], [59 * s, 0, 30], black, "rubber");
  }
  p.box([33, 4, 1], [0, -41, 36.2], amber);
  p.bar([-17, -27.5, 69], [-17, -32, 69], 29.3, chrome, "machined", 48);
  p.loop([-17, -32, 69], 27.5, 0.9, amber, "coated", face);
  focusRing(p, -17, 69, -45, 13, 27, black);
  focusRing(p, -17, 69, -65, 11, 29.4, charcoal);
  for (const y of [-36, -53.5, -57]) p.loop([-17, y, 69], 26, 0.45, steel, "machined", face);
  p.loop([-17, -73, 69], 28.9, 0.76, amber, "coated", face);
  p.loop([-17, -76.8, 69], 28.4, 0.75, gun, "machined", face);
  objective(p, -17, 69, -77, 23.7);
  for (let i = 0; i < 28; i++) {
    const angle = (i * tau) / 28;
    p.box(
      [0.75, i % 4 ? 1.5 : 2.75, 0.64],
      [-17 + 26 * Math.cos(angle), -56, 69 + 26 * Math.sin(angle)],
      ceramic,
      "coated",
      [0, -angle, 0],
    );
  }
  p.box([15, 16, 1.8], [-18, -2, 115.4], black, "rubber");
  for (const s of dual) p.box([2.1, 16, 2.1], [-18 + 6 * s, -2, 116.5], steel, "machined");
  p.box([21, 2.6, 10], [-18, 24.4, 105], "#1b3c47", "polished");
  p.box([64, 4, 43], [-11, 28.5, 66], gun, "coated", up, 1.9);
  p.box([60, 1, 40], [-11, 30.8, 66], "#192e38", "polished");
  p.box([35, 3, 4], [0, 28, 43], steel);
  p.bar([34, 27, 71], [34, 30.7, 71], 8, black);
  p.loop([34, 30.7, 71], 6.7, 0.65, steel, "machined", face);
  p.bar([34, 30, 71], [34, 31.2, 71], 3.8, gun);
  for (let i = 0; i < 4; i++)
    p.bar([26 + i * 6.5, 27, 88], [26 + i * 6.5, 29, 88], 2.5, i === 0 ? amber : steel);
  for (let i = 0; i < 5; i++) p.box([1.1, 5, 17], [51 + i * 3.1, -31, 68], gun, "rubber");
  p.disc([53, -15, 101.5], 9, 6, gun);
  p.disc([53, -15, 104.7], 6, 3, chrome);
  p.disc([54, 9, 101], 4.2, 4, steel);
  p.disc([54, 9, 103.3], 3.7, 1.8, "#ef4522", "coated");
  p.disc([24, 4, 107.25], 9, 0.6, charcoal, "rubber");
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24;
    p.box([1, 0.91, 6.4], [24 + 11 * Math.cos(a), 4 + 11 * Math.sin(a), 103.3], steel, "machined", [
      0,
      0,
      a,
    ]);
    if (i % 2 === 0)
      p.box(
        [2.6, 0.9, 0.45],
        [24 + 7 * Math.cos(a), 4 + 7 * Math.sin(a), 107.68],
        i ? ceramic : amber,
        "coated",
        [0, 0, a],
      );
  }
  p.bar([23, -27, 89], [23, -28.25, 89], 4.5, gun);
  p.bar([23, -28, 89], [23, -28.7, 89], 3, ice, "polished");
  p.box([2, 6, 34], [-51.6, 0, 70], gun);
  for (let i = 0; i < 3; i++) p.box([1, 4, 6], [-52.65, 0, 79 - i * 9], black);
  p.wire(
    [
      [-51, 0, 62],
      [-59, 0, 61],
      [-61, 5, 51],
      [-61, 16, 37],
      [-46, 21, 31],
    ],
    2,
    black,
    "rubber",
    19,
  );
}
const charcoal = "#262d33";

// Stiff three-point mirror cell. The face of this bench article is a
// continuous convex surface. It has no optical bore, so do not partition
// it like the hollow rings used by the docking adaptor.
export function secondaryMirror(p: Parts) {
  p.disc([0, 0, 31], 77, 18, gun);
  pedestal(p, 77, 40);
  p.disc([0, 0, 90], 104, 10, black, "coated", 64, 111);
  p.disc([0, 0, 97], 120, 6, steel, "machined", 72);
  // A single support cloud is enough for the closed blank, even when
  // the visual surface uses a much finer radial cut.
  const steps = p.contact ? 8 : 22;
  const profile = [
    [0, 99],
    [116, 99],
    [116, 103],
  ];
  for (let i = steps - 1; i >= 0; i--) {
    const u = i / steps;
    profile.push([116 * u, 119 - 16 * u * u]);
  }
  const g = new T.LatheGeometry(
    profile.map(([r, z]) => new T.Vector2(r * 0.001, z * 0.001)),
    p.contact ? 48 : 96,
  ).rotateX(Math.PI / 2);
  const blank = new T.BufferGeometry().copy(g);
  g.dispose();
  p.b.add(blank, "#a1bdca", "mirror");
  for (let i = 0; i < 3; i++) {
    const a = (tau * (i + 0.35)) / 3;
    const foot = ring(57, a, 39),
      head = ring(91, a, 89);
    p.bar(foot, head, 9, chrome);
    p.bar(foot, ring(72, a, 61), 12.6, gun);
    if (p.contact) continue;
    p.bar(ring(71, a, 59), ring(73, a, 62), 13, brass);
    p.bar(ring(88, a, 84), ring(92, a, 89), 12, black);
    p.disc(ring(57, a, 42), 14, 6, steel);
    p.disc(ring(91, a, 84), 13, 4, steel);
    p.slot(117.7, a, 101, [5.1, 25, 3.8], gun);
    for (const s of dual) {
      const f = ring(57, a + 0.12 * s, 42);
      const h = ring(95, a + 0.84 * s, 86);
      p.bar(f, h, 2.8, steel);
      p.disc(h, 6, 4, chrome);
      p.disc(ring(117.8, a + 0.07 * s, 103), 1.6, 1.2, chrome, "machined", 6);
    }
    p.wire(
      [
        ring(51, a + 0.2, 40),
        ring(62, a + 0.22, 54),
        ring(81, a + 0.22, 65),
        ring(87, a + 0.1, 78),
        ring(92, a + 0.08, 86),
      ],
      1.55,
      "#a24c20",
    );
  }
  if (p.contact) return;
  p.disc([0, 0, 41], 40, 3, steel);
  p.disc([0, 0, 44], 27, 5, black);
  p.disc([0, 0, 82], 67, 7, gun);
  for (let i = 0; i < 24; i++) p.slot(84, (i * tau) / 24, 84, [37, 2.9, 3], steel);
  p.loop([0, 0, 98], 119.8, 0.81, black, "rubber");
  p.loop([0, 0, 100.3], 116.8, 1.2, brass, "polished");
  p.loop([0, 0, 91], 108, 1.5, gun);
  p.markings(75, 40, 90, 5, chrome);
}

export function dockCollar(p: Parts) {
  p.disc([0, 0, 30.5], 115, 17, gun, "machined", 64);
  if (!p.contact) {
    p.disc([0, 0, 40], 65, 2.4, steel, "machined", 48);
    p.disc([0, 0, 41.7], 59, 1.7, black, "rubber", 48);
    p.loop([0, 0, 42.6], 57, 1.4, chrome);
    p.loop([0, 0, 42.6], 43, 0.54, steel);
    for (const s of dual) {
      p.box([38, 1.4, 0.4], [0, 0, 42.8], ceramic, "coated", [0, 0, (s * Math.PI) / 4]);
      p.box([5.6, 5.6, 0.6], [0, 29 * s, 42.8], amber);
    }
    p.loop([0, 0, 42.9], 10, 0.66, amber, "coated");
    p.loop([0, 0, 33], 114.8, 0.97, steel);
    p.loop([0, 0, 102], 102.1, 0.96, black, "rubber");
    p.loop([0, 0, 100], 77.9, 0.89, black, "rubber");
    p.loop([0, 0, 113], 90, 1.74, black, "rubber");
    p.loop([0, 0, 112.8], 96, 0.76, brass);
    p.loop([0, 0, 113.2], 85, 0.82, chrome);
    p.markings(109, 39, 90, 5, chrome);
  }
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6,
      hi = i % 2 === 0,
      h = hi ? 38 : 25;
    const foot = ring(95, a, 38),
      joint = ring(93, a + 0.2, 104);
    p.bar(foot, joint, 7.65, chrome);
    p.bar(foot, ring(93, a + 0.097, 69), 11, steel);
    p.box(
      [18, hi ? 35 : 24, h],
      ring(88, a, 99 + h / 2),
      hi ? amber : gun,
      "coated",
      [0, -0.18, a],
      1.8,
    );
    if (p.contact) continue;
    p.disc(foot, 13, 8, black);
    p.disc(ring(95, a, 42), 12, 4, gun);
    p.bar(ring(93, a + 0.09, 67), ring(93, a + 0.11, 71), 11.6, black);
    p.bar(ring(93, a + 0.11, 71), ring(93, a + 0.122, 74.6), 10, brass);
    p.bar(ring(93, a + 0.16, 86), ring(93, a + 0.177, 91), 10.75, gun);
    p.screw(ring(103, a + 0.44, 39), 3.9);
    p.screw(ring(77, a + 0.21, 39), 3.7);
    p.wire(
      [
        ring(84, a + 0.32, 39),
        ring(84, a + 0.32, 48),
        ring(75, a + 0.39, 58),
        ring(76, a + 0.42, 75),
        ring(87, a + 0.3, 89),
        ring(88, a + 0.3, 94),
      ],
      1.8,
      black,
      "rubber",
      22,
    );
    p.disc(ring(84, a + 0.32, 41), 4.4, 4, steel, "machined", 6);
    p.disc(ring(84, a + 0.32, 44), 3, 4, black);
    p.disc(ring(88, a + 0.3, 90), 4.4, 5, brass, "machined", 8);
    p.box([2.2, hi ? 27 : 16, h - 9], ring(97, a, 99 + h / 2), hi ? black : steel, "machined", [
      0,
      -0.18,
      a,
    ]);
    for (const s of dual) {
      const z0 = hi ? 131 : 120;
      const x = hi ? 95 : 96;
      p.bar(
        ring(x - 1, a + s * 0.067, z0),
        ring(x + 1.2, a + s * 0.067, z0),
        1.95,
        chrome,
        "machined",
        6,
      );
    }
    p.box(
      [15, hi ? 29 : 18, 1.6],
      ring(88 - Math.sin(0.18) * h * 0.5, a, 99 + h - 0.4),
      chrome,
      "machined",
      [0, -0.18, a],
    );
  }
  p.loop([0, 0, 102], 90, 12, chrome, "machined", up, 80);
}

export function opticalTable(p: Parts) {
  p.box([202, 137, 14], [0, 0, 29], gun, "machined", up, 3);
  if (!p.contact) {
    for (let y = -3; y <= 3; y++)
      for (let x = -5; x <= 5; x++) {
        if (Math.abs(y) < 2 && (Math.abs(x) === 3 || Math.abs(x) === 4 || Math.abs(x) === 2))
          continue;
        p.disc([x * 17, y * 17, 36], 2.4, 0.5, black, "rubber", 12);
        p.disc([x * 17, y * 17, 36.1], 1, 0.47, steel, "machined", 6);
      }
    for (const s of dual) for (const t of dual) p.screw([s * 94, t * 60, 36], 2.85);
    for (const s of dual) p.box([157, 1.5, 0.56], [0, s * 59, 36.15], steel);
    // A light beam has no contact surface or mass.
    p.bar([-14, 0, 78], [14, 0, 78], 1.18, "#ff7c21", "rubber", 10);
  }
  for (const s of dual) {
    const x = 53 * s;
    p.box([61, 66, 9], [x, 0, 40.5], steel, "machined", up, 1.5);
    p.box([52, 56, 39], [x, 0, 63.5], s < 0 ? gun : "#768394", "coated", up, 1.4);
    p.bar([s * 51, 0, 78], [s * 11.8, 0, 78], 11, chrome);
    p.disc([x, 17, 87], 12, 12, black);
    p.bar([x, -27, 60], [x, -45, 60], 9, gun);
    if (p.contact) continue;
    p.bar([s * 33, 0, 78], [s * 23, 0, 78], 13.5, gun);
    p.bar([s * 24, 0, 78], [s * 21, 0, 78], 12.7, brass);
    p.bar([s * 12, 0, 78], [s * 11.65, 0, 78], 9, black);
    p.bar([s * 11.7, 0, 78], [s * 11.3, 0, 78], 6.5, "#176773", "polished");
    p.box([50, 58, 4.8], [x, 0, 49], black, "rubber", up, 0.85);
    p.box([53, 57, 2], [x, 0, 76], black, "rubber");
    p.box([17, 11, 1.8], [x, -16, 83], black);
    for (let i = 0; i < 4; i++)
      p.box([2.4, 6, 1.1], [x - 6 + 4 * i, -16, 84], i === 0 ? amber : ice, "coated");
    p.disc([x, 17, 93], 10.5, 2, chrome);
    p.disc([x, 17, 94.3], 8.7, 1.2, black);
    p.box([1.75, 9, 0.4], [x, 14, 95], ice);
    for (let i = 0; i < 28; i++) {
      const a = (tau * i) / 28;
      p.box([1.1, 1.3, 9], [x + 12 * Math.cos(a), 17 + 12 * Math.sin(a), 87], steel, "machined", [
        0,
        0,
        a,
      ]);
    }
    focusRing(p, x, 60, -39, 10, 9.4, black);
    p.loop([x, -32, 60], 9.2, 0.65, brass, "machined", face);
    p.bar([x, -44, 60], [x, -45.6, 60], 6, chrome);
    p.bar([x, -45.1, 60], [x, -46, 60], 4, gun, "coated", 6);
    for (const side of dual) for (const y of [-28, 28]) p.screw([x + side * 26, y, 45], 2);
    for (let i = 0; i < 6; i++) p.box([1, 18, 1.8], [79 * s, -10, 55 + i * 3.5], black);
    p.wire(
      [
        [x + 23 * s, 9, 66],
        [s * 89, 9, 65],
        [s * 95, -2, 52],
        [s * 93, -33, 40],
        [s * 76, -41, 38],
        [s * 73, -30, 38],
        [x + 18 * s, -26, 50],
      ],
      1.6,
      s === 1 ? "#cb6a31" : ice,
      "rubber",
      26,
    );
  }
}
