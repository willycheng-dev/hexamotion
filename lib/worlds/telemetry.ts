import { worldDisplay } from "./display";
import type { WorldFrame, WorldId } from "./types";

type Sample = { t: number; a: number; b: number };
const windowSeconds = 4;

// Scope data is sampled on the simulation clock. Pausing cannot add duplicate points.
// Use a common vertical scale only where the units match.
export class ScopeWindow {
  private samples: Sample[] = [];
  constructor(private readonly id: WorldId) {}

  push(frame: WorldFrame) {
    const { left, right } = worldDisplay[this.id];
    const { t } = frame;
    const tail = this.samples.at(-1);
    if (tail && (t < tail.t || t - tail.t > 0.5)) this.samples.length = 0;
    else if (tail && t - tail.t < 1 / 24) return null;
    const a = left[2](frame),
      b = right[2](frame);
    if (![t, a, b].every(Number.isFinite)) return null;
    this.samples.push({ t, a, b });
    while (this.samples[0].t < t - windowSeconds) this.samples.shift();

    let peakA = 0.001,
      peakB = 0.001,
      energyA = 0,
      energyB = 0;
    let prev = this.samples[0];
    for (const s of this.samples) {
      const dt = s.t - prev.t;
      peakA = Math.max(peakA, Math.abs(s.a));
      peakB = Math.max(peakB, Math.abs(s.b));
      energyA += ((s.a * s.a + prev.a * prev.a) * dt) / 2;
      energyB += ((s.b * s.b + prev.b * prev.b) * dt) / 2;
      prev = s;
    }
    if (left[1] === right[1]) peakA = peakB = Math.max(peakA, peakB);
    const path = (field: "a" | "b", peak: number) =>
      this.samples
        .map((s, i) => {
          const x = 120 * (1 - (t - s.t) / windowSeconds);
          return (
            (i === 0 ? "M" : "L") + x.toFixed(1) + " " + (18 - (15 * s[field]) / peak).toFixed(1)
          );
        })
        .join("");
    const span = t - this.samples[0].t;
    // Require a full window, allowing one sample at the boundary. Suppress
    // ill-conditioned percentages for a stationary vessel. Negative = amplification.
    const reduction =
      this.id === "marine" && span >= 3.9 && energyA > span * 0.1 ** 2
        ? 100 * (1 - Math.sqrt(energyB / energyA))
        : null;
    return { first: path("a", peakA), second: path("b", peakB), reduction };
  }
}
