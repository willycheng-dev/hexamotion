/** All comparison spheres use the same 40 mm diameter. Masses and contact
 * coefficients are illustrative settings for this simulator. They are not
 * published material constants or calibration data from a specific ball. */
export const specimens = {
  ball: { name: "乒乓球", mass: 0.0027, friction: 1, rebound: 1, damping: 1, ink: 0x9ff9df },
  rubber: {
    name: "彈力球",
    mass: 0.039,
    friction: 1.48,
    rebound: 2.02,
    damping: 3.8,
    ink: 0xff915d,
  },
  wood: { name: "木球", mass: 0.022, friction: 0.93, rebound: 0.69, damping: 1.61, ink: 0xf5ba77 },
  glass: {
    name: "玻璃彈珠",
    mass: 0.083,
    friction: 0.78,
    rebound: 1.26,
    damping: 0.78,
    ink: 0x40deee,
  },
  steel: { name: "鋼球", mass: 0.26, friction: 0.68, rebound: 0.38, damping: 0.53, ink: 0xb2c3fa },
};
export type SphereKind = keyof typeof specimens;
// a = g·sin(tilt) / (1 + I/(m·r²)) for pure rolling. The deck
// controller uses a small-angle prediction. Rapier still solves slip.
export const rollingFactor = (type: TestBody) => (type === "ball" ? 3 / 5 : 5 / 7);
export type TestBody = SphereKind | "cube" | "cylinder" | "weight";
export const spheres = Object.keys(specimens) as SphereKind[];
export const isSphere = (type: unknown): type is SphereKind =>
  typeof type === "string" && Object.hasOwn(specimens, type);
export const isTestBody = (type: unknown): type is TestBody =>
  isSphere(type) || type === "cube" || type === "weight" || type === "cylinder";
export function properties(
  type: TestBody,
  ballMass: number,
  friction: number,
  restitution: number,
  rollingDamping: number,
) {
  const spec = isSphere(type) ? specimens[type] : null;
  return {
    mass:
      type === "ball"
        ? ballMass
        : (spec?.mass ?? (type === "weight" ? 10 : type === "cube" ? 0.12 : 0.35)),
    friction: Math.min(1.5, friction * (spec?.friction ?? 1)),
    restitution: Math.min(1, restitution * (spec?.rebound ?? 1)),
    damping: rollingDamping * (spec?.damping ?? 1),
  };
}
export const grams = (mass: number) => (Math.round(mass * 10000) / 10).toString();

/** Explicitly separated launches. Each rigid body is driven only by
 * gravity, contacts and the tilt of the plate after release. */
export function formation(n: number, azimuth = 0.43) {
  const count = Math.max(1, Math.min(8, Math.round(n)));
  return Array.from({ length: count }, (_, i) => {
    const a = azimuth + (Math.PI * 2 * i) / count;
    return {
      x: 0.111 * Math.cos(a),
      y: 0.111 * Math.sin(a),
      height: 0.107 + 0.017 * (i % 3),
      vx: -0.037 * Math.cos(a) - 0.014 * Math.sin(a),
      vy: -0.037 * Math.sin(a) + 0.014 * Math.cos(a),
    };
  });
}
