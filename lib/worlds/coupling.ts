/** Pedagogical Gaussian edge coupler. The bench magnifies the relative
 * displacements to tabletop millimetres; all instruments use this one law. */
export const sigmaX = 12,
  sigmaY = 9;
export const couplingPower = (x: number, y: number) =>
  100 * Math.exp(-((x / sigmaX) ** 2 + (y / sigmaY) ** 2));
export const ferruleGain = 0.00455;
export const ferruleOrigin = { x: -0.009, y: 0.88, z: 0 };
export const detectorPlane = 0.05;
