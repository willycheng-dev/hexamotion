/** Continuous S bend. Integrate curvature in travelled metres so a speed
 * change cannot move the sleepers or reverse the bend under an axle.
 * x is the antiderivative of the small-angle slope in the lead frame. */
const peak = 0.0022,
  k = 0.024;
export function trackCurve(d: number) {
  return peak * Math.sin(k * d);
}
export function trackPhase(d: number) {
  return k * d;
}
export function trackOffset(s: number, phase: number) {
  return peak * ((s * Math.cos(phase)) / k - (Math.sin(phase + k * s) - Math.sin(phase)) / (k * k));
}
export function trackAngle(s: number, phase: number) {
  return Math.atan((peak * (Math.cos(phase) - Math.cos(phase + k * s))) / k);
}

/** Handhold centreline, metres from the rail to the centre of the grip. */
export const strapLength = 0.36;

/** A damped physical pendulum in the plane transverse to the train.
 * Integrate the absolute angle so changing the body cant doesn't instantly
 * rotate the bob in the world. The damper is attached to the car, so it
 * responds to the angular rate relative to the car. */
export class Handhold {
  private angle = 0;
  private rate = 0;
  private lastCant: number | undefined;
  step(centripetal: number, cant: number, g: number, dt: number) {
    const cantRate = (cant - (this.lastCant ?? cant)) / dt;
    this.lastCant = cant;
    const acceleration =
      -(g * Math.sin(this.angle) + centripetal * Math.cos(this.angle)) / strapLength;
    this.rate += dt * (acceleration - 2.76 * (this.rate + cantRate));
    this.angle += this.rate * dt;
    const local = this.angle + cant,
      stop = 0.56;
    // Pivot travel is finite even in low-gravity experiments.
    if (Math.abs(local) > stop) {
      this.angle = Math.sign(local) * stop - cant;
      this.rate = -cantRate - 0.11 * (this.rate + cantRate);
    }
    return this.angle + cant;
  }
}
