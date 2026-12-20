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
  mm,
} from "./payload-parts";

const level: Pt = [0, 0, 0],
  mint = "#258f8b",
  oxide = "#992d21";
export function footBoard(p: Parts) {
  p.box([230, 190, 11.5], [0, 0, 27.75], gun, "coated", level, 4.5);
  for (const s of dual) {
    const x = 52 * s;
    // Splay the feet by flaring the toe boxes out from the heels. Both
    // footprints have separate rubber contact surfaces above the rails.
    const sole = new T.Shape();
    sole.moveTo(s * 7, 64);
    sole.bezierCurveTo(s * 26, 63, s * 27, 45, s * 24, 26);
    sole.bezierCurveTo(s * 22, 8, s * 21, 0, s * 28, -27);
    sole.bezierCurveTo(s * 31, -48, s * 19, -67, -2 * s, -67);
    sole.bezierCurveTo(-s * 20, -67, -s * 32, -52, -s * 31, -34);
    sole.bezierCurveTo(-s * 30, -13, -s * 12, 6, -s * 15, 25);
    sole.bezierCurveTo(-s * 18, 45, -s * 16, 65, s * 7, 64);
    const pad = (z: number, h: number, scale: number, color: string) => {
      const g = new T.ExtrudeGeometry(sole, {
        bevelEnabled: false,
        depth: h,
        curveSegments: p.contact ? 5 : 10,
      });
      p.b.add(g.scale(0.001 * scale, 0.001 * scale, 0.001), color, "rubber", mm([x, 0, z]));
    };
    pad(33.45, 4.05, 1, black);
    if (p.contact) continue;
    pad(37.4, 0.56, 0.966, "#a4b9bb");
    pad(37.88, 0.47, 0.934, "#1c313b");
    for (const [u, y, r] of [
      [-14, -44, 10],
      [5, -45, 9],
      [19, -33, 5],
      [-19, -25, 7],
      [0, -23, 8],
      [13, -12, 5],
      [-4, -5, 5],
      [9, 9, 6],
      [7, 26, 8],
      [4, 45, 12],
    ]) {
      p.disc([x + s * u, y, 38.48], r, 0.5, mint, "coated", 24);
      p.loop([x + s * u, y, 38.75], r * 0.72, 0.58, ice, "rubber", level, 20);
      p.disc([x + s * u, y, 38.8], r * 0.4, 0.45, ice, "rubber", 14);
    }
    for (let k = -4; k <= 4; k++) {
      const y = k * 14;
      p.box([k % 2 === 0 ? 8 : 5, 0.8, 0.37], [s * 91, y, 33.56], steel, "machined");
    }
    p.box([88, 4, 0.46], [s * 56, 77, 33.63], black, "rubber");
    for (let k = 0; k < 9; k++)
      p.box([5.6, 2, 0.36], [s * (20 + 9 * k), 77, 33.94], k === 4 ? amber : ice);
    for (const t of dual) {
      p.screw([s * 105, t * 85, 33.5], 3.75);
      p.box([2.5, 23, 0.5], [s * 106, t * 57, 33.72], amber);
      p.box([66, 1.1, 0.3], [s * 48, t * 70, 33.53], chrome);
      p.box([12, 1.2, 0.4], [s * 85, t * 70, 33.62], amber);
    }
    p.wire(
      [
        [x + s * 4, 58, 37.8],
        [x + s * 6, 67, 35],
        [x + s * 34, 69, 34.3],
        [s * 98, 77, 34.2],
      ],
      0.65,
      black,
    );
  }
  if (p.contact) return;
  p.box([2, 172, 0.35], [0, 0, 33.61], chrome);
  for (let j = -12; j <= 12; j++) p.box([j % 4 ? 6 : 13, 0.8, 0.39], [0, j * 6, 33.65], ceramic);
  p.box([6, 6, 0.62], [0, 0, 33.94], amber, "coated", [0, 0, tau / 8]);
}

// Wedge clamps sit inside the hexagonal chuck's flats and below the
// reference track on the machined surface. The heads remain at z = 84.09.
export function chuck(p: Parts) {
  p.disc([0, 0, 28.5], 92, 13, gun, "machined", 6);
  p.disc([0, 0, 58.25], 58, 47.5, chrome, "machined", 56);
  p.disc([0, 0, 81.7], 33, 0.8, gun, "rubber");
  for (let i = 0; i < 8; i++) p.screw(ring(46, (tau * i) / 8, 82), 3.8);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    p.box([20, 23, 23], ring(67, a, 45.5), steel, "machined", [0, 0, a], 1.2);
    if (p.contact) continue;
    p.slot(70, a, 38, [18, 39, 5.8], black);
    p.slot(64, a, 56.9, [13, 23, 0.91], gun);
    p.screw(ring(70, a, 57.2), 3.9);
    p.slot(77.3, a, 49, [1.18, 20, 3.2], amber);
    p.slot(61, a, 55, [4.5, 25, 7], brass);
    for (const s of dual) p.slot(66, a + 0.4 * s, 35.3, [14, 2, 1.3], black);
    p.screw(ring(78, a + tau / 12, 35), 3.3);
  }
  if (p.contact) return;
  p.disc([0, 0, 65], 58.4, 5.3, gun, "machined", 72);
  p.loop([0, 0, 64.5], 58.52, 0.51, amber, "coated");
  p.loop([0, 0, 60], 58, 0.55, black);
  p.loop([0, 0, 75.5], 57.9, 0.41, black);
  p.loop([0, 0, 80.8], 57.8, 0.54, steel, "polished");
  p.loop([0, 0, 82.1], 56, 0.35, steel);
  p.loop([0, 0, 82.1], 37, 0.52, gun);
  p.loop([0, 0, 82.2], 32.5, 0.55, black);
  p.disc([0, 0, 82.3], 31, 0.4, "#203239", "machined", 56);
  for (const r of [12, 22, 30]) p.loop([0, 0, 82.5], r, 0.34, r === 22 ? amber : steel, "machined");
  for (let k = 0; k < 4; k++) p.slot(5, (tau * k) / 4, 82.65, [8, 0.68, 0.56], ceramic);
  p.markings(55, 82, 96, 6, gun);
}

export function trackBase(p: Parts) {
  if (p.contact) return;
  p.box([189, 28, 1], [0, 0, 35.9], black);
  for (let i = -20; i <= 20; i++) {
    const x = 4 * i;
    p.box([0.7, i % 5 ? 6 : 12, 0.6], [x, 0, 36.6], i === 0 ? amber : chrome);
  }
  for (const s of dual) {
    p.box([192, 1.2, 2.1], [0, 71 * s, 29], amber);
    for (const y of [-50, 50]) {
      p.screw([105 * s, y, 47.5], 2.8);
      p.bar([99 * s, y, 42], [96 * s, y, 42], 5.5, black);
      p.bar([96 * s, y, 42], [94 * s, y, 42], 5.1, brass);
      p.bar([111 * s, y, 42], [111.6 * s, y, 42], 3.5, chrome, "machined", 8);
      p.box([111, 3, 1], [0, y * 0.65, 36], steel);
    }
    for (const t of dual) p.screw([105 * s, t * 64, 35.5], 2.35);
  }
}
export function carriages(p: Parts) {
  if (p.contact) return;
  for (const y of [-50, 50]) {
    for (const s of dual) {
      p.bar([24 * s, y, 43.5], [27 * s, y, 43.5], 5.7, steel);
      p.bar([27 * s, y, 43.5], [28 * s, y, 43.5], 5, black);
      p.box([5, 14, 2.3], [s * 17, y, 46], amber);
    }
  }
}

// Alternating diagonal braces connect the deck levels of the test frame.
// All braces participate in contact and move with the prismatic specimen.
export function braceStory(p: Parts, index: number) {
  const z = 55 + 52 * index,
    dir = index % 2 === 0 ? 1 : -1;
  for (const s of dual) {
    const x = 54 * s,
      y = 45 * s;
    p.bar(
      [-53 * dir, y, z + 4],
      [53 * dir, y, z + 48],
      2.45,
      index === 1 ? steel : amber,
      "coated",
      10,
    );
    p.bar(
      [x, -45 * dir, z + 48],
      [x, 45 * dir, z + 4],
      2.45,
      index === 1 ? amber : steel,
      "coated",
      10,
    );
    if (p.contact) continue;
    for (const t of dual) {
      for (const dz of [7, 45]) {
        p.box([11, 12, 7], [x, 45 * t, z + dz], gun, "coated", level, 0.8);
        p.bar([x, 50 * t, z + dz], [x, 52 * t, z + dz], 2.5, chrome, "machined", 6);
      }
      p.box([15, 1.25, 3], [s * 52, 55 * t, z], oxide);
      p.box([9, 1.2, 3.8], [s * 30, 55 * t, z], black);
    }
    p.box([1.2, 62, 2], [s * 64, 0, z], gun);
    p.box([10, 6, 3.5], [0, s * 47, z + 6], amber);
    p.wire(
      [
        [0, s * 47, z + 7],
        [8, s * 47, z + 9],
        [40, s * 47, z + 8],
        [51, s * 46, z + 12],
        [51, s * 48, z + 42],
        [49, s * 47, z + 48],
      ],
      1.02,
      black,
    );
  }
}
export function roofPlate(p: Parts) {
  if (p.contact) return;
  for (const s of dual) {
    p.box([114, 3, 0.6], [0, s * 49, 215.2], gun);
    p.box([3, 94, 0.6], [s * 57, 0, 215.2], gun);
    for (const t of dual) p.screw([54 * s, 45 * t, 215], 3.2);
  }
  for (let k = 0; k < 4; k++) p.slot(23, (tau * k) / 4, 215.25, [28, 2, 0.7], gun);
  p.loop([0, 0, 215.3], 18, 0.81, amber, "coated");
  p.disc([0, 0, 215.5], 6, 1.6, gun);
}

// No off-centre masses on this moving shaker: the copper heat spreader,
// identification stripe and witness paint all live within its rigid case.
export function shaker(p: Parts) {
  if (p.contact) return;
  for (const s of dual) {
    p.box([113, 73.6, 5], [0, 0, 101 + s * 23], gun, "rubber", level, 0.9);
    p.box([113.3, 74, 1.4], [0, 0, 101 + s * 23], amber, "coated", level, 0.65);
    p.box([2, 45, 31], [56 * s, 0, 101], steel, "machined", level, 0.72);
    for (let i = -3; i <= 3; i++) p.box([2, 2, 24], [56.66 * s, i * 5, 101], black);
    p.box([86, 2, 24], [0, s * 36.45, 101], gun, "coated", level, 0.86);
    p.box([81, 1, 2], [0, s * 37.36, 94], amber);

    for (const t of dual) {
      p.screw([s * 60, 49 * t, 61], 4.1);
      p.box([8, 6, 71], [s * 52, 33.8 * t, 101], steel, "machined", level, 1);
      p.box([13, 9, 5], [s * 51, 37 * t, 64], gun);
      p.bar([s * 51, t * 41, 64], [s * 51, t * 42, 64], 2.3, brass, "machined", 6);
    }
  }
  p.box([82, 61, 1.5], [0, 0, 141], brass, "machined", level, 0.54);
  for (let i = 0; i < 6; i++) p.box([5.9, 55, 0.58], [-35 + i * 14, 0, 153.47], steel, "polished");
}
