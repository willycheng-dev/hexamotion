// One distant electrical discharge on the simulation clock. Use an envelope
// instead of timers so pause, scrubbing and a new take agree with the picture.
const elapsed = (t: number) => (t % 16.8) - 6.3;
export const stormLight = (t: number) => Math.exp(-Math.pow(elapsed(t) / 0.474, 2));

export function stormRoll(t: number) {
  const age = elapsed(t) - 1.74;
  if (age <= 0 || age >= 7.36) return 0;
  const crest = (offset: number, body: number) => {
    const dt = age - offset;
    return dt < 0 ? 0 : (1 - Math.exp(-dt * 16)) * Math.exp(-dt / body);
  };
  return (
    (crest(0, 0.94) + 0.49 * crest(0.58, 1.38) + 0.29 * crest(1.93, 1.26)) * Math.min(1, 7.36 - age)
  );
}
