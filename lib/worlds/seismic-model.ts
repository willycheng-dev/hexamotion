import { floorChannels, type WorldFrame } from "./types";

export const STORIES = floorChannels.length;
export const LEVEL = 3.32;
/** Exaggeration in world metres per measured metre. Only used in the renderer. */
export const SCENE_SCALE = 90;

export function structuralDrift(displacement: number, level: number) {
  return displacement * SCENE_SCALE * (1 - Math.cos((Math.PI * 0.5 * level) / STORIES));
}

// Independent shear-building experiment. These are illustrative assumptions,
// not a reconstruction of a particular structure. Each rigid floor has one X
// translation. The setback changes the lumped mass and actual brace angle.
// Two facades, each with two X bays. Pin-ended elastic 102 x 4 mm steel tubes.
// Compression is linear (no buckling, plasticity or failure criteria).
export const steelE = 200e9;
export const braceSize = 0.102;
export const braceBase = 0.23;
export const braceHead = 0.152;
export const tubeArea = braceSize ** 2 - (braceSize - 0.008) ** 2;
export const braceCount = 8;
export const members = floorChannels.map((_, i) => {
  const width = i >= 6 ? 14.96 : 17.97;
  const depth = i >= 6 ? 11.83 : 14.84;
  const span = (width - 0.34) / 4;
  const rise = LEVEL - braceBase - braceHead;
  const length = Math.hypot(span, rise);
  // A sheared storey moves the two anchor points by rise/LEVEL times
  // inter-storey displacement. Project onto the undeformed diagonal.
  const extension = ((rise / LEVEL) * span) / length;
  return {
    width,
    depth,
    span,
    rise,
    length,
    extension,
    mass: 1330 * width * depth + 42000,
    stiffness: (braceCount * steelE * tubeArea * extension ** 2) / length,
  };
});
const w1 = 2 * Math.PI * 0.65,
  w2 = 2 * Math.PI * 2.2,
  zeta = 0.046;
export const rayMass = (2 * zeta * w1 * w2) / (w1 + w2);
export const rayStiff = (2 * zeta) / (w1 + w2);

export const floorX = (f: WorldFrame, level: number) =>
  level === 0 ? 0 : f[floorChannels[level - 1]];
export function shownX(f: WorldFrame, level: number, stress: boolean) {
  return stress ? floorX(f, level) * SCENE_SCALE : structuralDrift(f.specimen, level);
}
/** Signed MPa in the bottom-left to top-right diagonal, seen from +Z.
 * The crossing member has equal and opposite nominal axial stress. */
export function braceStress(f: WorldFrame, level: number) {
  const { extension, length } = members[level - 1];
  return (steelE * 1e-6 * extension * (floorX(f, level) - floorX(f, level - 1))) / length;
}
export function criticalLevel(f: WorldFrame, camera: number) {
  if (camera === 1) return 5;
  if (camera === 2) return STORIES;
  let level = 1,
    peak = -1;
  for (let i = 1; i <= STORIES; i++) {
    const magnitude = Math.abs(braceStress(f, i));
    if (magnitude > peak) {
      peak = magnitude;
      level = i;
    }
  }
  return level;
}
const vector = () => new Float64Array(STORIES);

/** Newmark average acceleration (gamma=1/2, beta=1/4).
 * M*u'' + (alpha*M + beta_R*K)*u' + K*u = -M*ones*a_deck.
 * Positive-definite tridiagonal system, eliminated in place each tick.
 * SI throughout. This observer never writes a force back to the table. */
export class BracedTower {
  readonly u = vector();
  readonly v = vector();
  readonly a = vector();
  private elastic = vector();
  private upper = vector();
  private accel = vector();

  step(base: number, h: number) {
    const { u, v, a, elastic, upper, accel } = this;
    const half = h * 0.5,
      quarter = half * half;
    const inertia = 1 + half * rayMass,
      spring = quarter + half * rayStiff;
    for (let i = 0; i < STORIES; i++) {
      u[i] += h * v[i] + quarter * a[i];
      v[i] += half * a[i];
      elastic[i] = u[i] + rayStiff * v[i];
    }
    for (let i = 0; i < STORIES; i++) {
      const { mass, stiffness: lo } = members[i],
        hi = members[i + 1]?.stiffness ?? 0;
      const shear =
        lo * (elastic[i] - (elastic[i - 1] ?? 0)) + hi * (elastic[i] - (elastic[i + 1] ?? 0));
      const rhs = -mass * (base + rayMass * v[i]) - shear;
      const diagonal = mass * inertia + spring * (lo + hi) + spring * lo * (upper[i - 1] ?? 0);
      upper[i] = (-spring * hi) / diagonal;
      accel[i] = (rhs + spring * lo * (accel[i - 1] ?? 0)) / diagonal;
    }
    for (let i = STORIES - 1; i >= 0; i--) {
      a[i] = accel[i] - upper[i] * (a[i + 1] ?? 0);
      v[i] += half * a[i];
      u[i] += quarter * a[i];
    }
  }
  sample(f: WorldFrame) {
    for (let i = 0; i < STORIES; i++) f[floorChannels[i]] = this.u[i];
  }
}
