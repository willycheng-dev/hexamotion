import * as T from "three";
import { batch, box, glow, group, mat, ring, tube, turn, wire } from "./experience-art";
import type { WorldFrame } from "./types";

const deg = Math.PI / 180;

/** Split the mounted lever from the fixed detents. All coordinates of the
 * panel are in its tilted frame. The driver is on the negative Z side. */
export function trainConsole(fascia: T.Group, cab: T.Group, moving: T.Group) {
  const ink = mat(0x12191e, 0.192, 0.476),
    paint = mat(0x2c3941, 0.196, 0.548);
  const steel = mat(0x8c9aa3, 0.765, 0.372),
    rim = mat(0x475464, 0.68, 0.35),
    alum = mat(0xb4bcbf, 0.61, 0.44);
  const rubber = mat(0x1c1f21, 0.05, 0.58),
    signal = glow(0xffaf61, 0.716),
    pale = glow(0x94dbcd, 0.524);
  const brass = mat(0xaf7235, 0.784, 0.34);
  const keys: T.Group[] = [];
  // Machined escutcheon and two rotary reference indicators.
  for (const s of [-1, 1]) {
    const x = 1.139 * s;
    const knob = group(fascia, x, 0, -0.05);
    turn(
      knob,
      steel,
      [
        [0.076, -0.031],
        [0.101, -0.031],
        [0.104, -0.024],
        [0.104, -0.003],
        [0.082, 0.008],
      ],
      "z",
      [0, 0, 0],
    );
    ring(knob, rubber, 0.099, 0.005, "z", [0, 0, -0.029]);
    const key = group(moving);
    key.quaternion.copy(fascia.quaternion);
    key.position.set(x, 0, -0.079).applyQuaternion(key.quaternion).add(fascia.position);
    const indicator = group(key);
    turn(
      indicator,
      ink,
      [
        [0, -0.068],
        [0.064, -0.068],
        [0.078, -0.059],
        [0.078, -0.007],
        [0.071, 0],
        [0, 0],
      ],
      "z",
      [0, 0, 0],
    );
    ring(indicator, steel, 0.071, 0.003, "z", [0, 0, -0.061]);
    box(indicator, rubber, [0.031, 0.126, 0.046], [0, 0, -0.077], 0.012);
    box(indicator, signal, [0.009, 0.042, 0.003], [0, 0.034, -0.102], 0.0014);
    for (let i = 0; i < 18; i++) {
      const a = (i * Math.PI) / 9;
      box(
        indicator,
        paint,
        [0.012, 0.009, 0.041],
        [0.077 * Math.sin(a), 0.077 * Math.cos(a), -0.032],
        0.003,
      ).rotation.z = -a;
    }
    batch(indicator, true);
    keys.push(indicator);
    for (let i = 0; i < 11; i++) {
      const a = (i - 5) * 13 * deg;
      // The inner ticks fit in the 0.19 m face between the screen and the edge.
      box(
        knob,
        i === 5 ? pale : alum,
        [0.004, i % 5 ? 0.011 : 0.019, 0.006],
        [0.085 * Math.sin(a), 0.095 * Math.cos(a), -0.034],
      ).rotation.z = -a;
    }
    for (const y of [-0.287, 0.287]) {
      for (const dx of [0.023, 0.211, 0.435, 1.054, 1.196]) {
        if (y < 0 && dx < 1) continue;
        tube(fascia, steel, [dx * s, y, -0.053], [dx * s, y, -0.062], 0.008, 12);
        tube(fascia, ink, [dx * s, y, -0.059], [dx * s, y, -0.064], 0.004, 6);
      }
    }
    box(fascia, paint, [0.151, 0.095, 0.02], [x, 0.201, -0.057], 0.008);
    for (let n = 0; n < 4; n++)
      box(fascia, ink, [0.12, 0.009, 0.009], [x, 0.17 + n * 0.02, -0.069]);
    for (let i = 0; i < 3; i++) {
      box(fascia, paint, [0.042, 0.048, 0.019], [x - 0.053 + i * 0.053, -0.199, -0.064], 0.009);
      box(
        fascia,
        i === 1 ? pale : signal,
        [0.022, 0.009, 0.008],
        [x - 0.053 + i * 0.053, -0.193, -0.076],
      );
    }
  }
  box(fascia, paint, [2.162, 0.583, 0.024], [0, 0, -0.043], 0.012);
  box(fascia, ink, [2.13, 0.551, 0.016], [0, 0, -0.052], 0.007);
  // The sill follows the slope of the glass. Connector under the heads
  // joins each blade to the pantograph rather than exposing loose ends.
  box(cab, ink, [2.643, 0.024, 0.472], [0, 1.188, 6.51], 0.011);
  box(cab, paint, [2.632, 0.026, 0.476], [0, 1.207, 6.512], 0.011);
  for (const s of [-1, 1]) {
    const p = group(cab, s * 0.643, 1.219, 6.526);
    box(p, ink, [0.967, 0.017, 0.27], [0, 0, 0], 0.008);
    for (let i = 0; i < 13; i++) box(p, paint, [0.037, 0.01, 0.247], [(i - 6) * 0.07, 0.011, 0]);
    for (const z of [-0.129, 0.129]) box(p, rim, [0.959, 0.011, 0.01], [0, 0.01, z]);
    const bladeEnd: [number, number, number] = [s * 1.238, 1.684, 6.978];
    const base: [number, number, number] = [s * 0.439, 1.224, 7.085];
    const fulcrum: [number, number, number] = [s * 0.98, 1.569, 7.027];
    const toe: [number, number, number] = [s * 0.549, 1.381, 7.085];
    tube(cab, ink, [s * 0.439, 1.156, 7.085], base, 0.043, 12);
    tube(cab, rim, base, fulcrum, 0.013, 10);
    tube(cab, ink, [s * 0.458, 1.203, 7.085], [s * 0.961, 1.532, 7.027], 0.009);
    tube(cab, ink, fulcrum, [s * 0.961, 1.532, 7.027], 0.018);
    tube(cab, ink, toe, bladeEnd, 0.014);
    tube(cab, rubber, [s * 0.565, 1.4, 7.102], [s * 1.231, 1.701, 6.995], 0.007);
    tube(cab, ink, [s * 0.98, 1.569, 7.003], [s * 0.98, 1.569, 7.048], 0.024, 12);
    // Lined safety partition and side access harness.
    const door = group(cab, s * 1.462, 1.702, 5.743);
    box(door, paint, [0.069, 2.022, 1.36], [0, 0, 0], 0.031);
    box(door, rim, [0.072, 1.889, 1.238], [-0.014 * s, 0.014, 0], 0.034);
    box(door, ink, [0.063, 1.823, 1.172], [-0.03 * s, 0.014, 0], 0.03);
    box(door, paint, [0.054, 1.774, 1.131], [-0.046 * s, 0.014, 0], 0.023);
    for (let n = 0; n < 7; n++)
      box(door, ink, [0.019, 0.018, 0.327], [-0.077 * s, 0.342 + 0.046 * n, 0.155]);
    for (const k of [-1, 1]) {
      box(door, steel, [0.053, 0.073, 0.173], [-0.089 * s, 0.371 * k, 0.393], 0.018);
      tube(door, ink, [-s * 0.099, 0.371 * k, 0.395], [-s * 0.122, 0.371 * k, 0.395], 0.039, 18);
      box(door, brass, [0.019, 0.021, 0.043], [-0.099 * s, 0.046 * k, -0.361]);
    }
    wire(
      door,
      rim,
      [
        [-s * 0.106, -0.37, 0.393],
        [-s * 0.181, -0.327, 0.393],
        [-s * 0.18, 0, 0.393],
        [-s * 0.181, 0.327, 0.393],
        [-s * 0.106, 0.37, 0.393],
      ],
      0.026,
      24,
    );
    tube(door, rubber, [-s * 0.182, -0.214, 0.393], [-s * 0.182, 0.214, 0.393], 0.031, 18);
    for (let i = 0; i < 5; i++) {
      box(
        door,
        i === 0 ? signal : ink,
        [0.016, 0.028, 0.13],
        [-0.087 * s, -0.29 + i * 0.084, -0.027],
        0.005,
      );
    }
  }
  return (f: WorldFrame) => {
    keys[0].rotation.z = (f.speed - 15) * 0.214;
    keys[1].rotation.z = -f.deckRoll * 9.61;
  };
}
