import type { WorldFrame } from "./types";

// Relative motion of one light, damped mode under the measured base
// acceleration. Solve over a held input so doubling frame rate does not
// change the frequency or rescale the energy.
export class StreetMode {
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  private w: number;
  private decay: number;
  private rate: number;
  constructor(hz: number, loss: number) {
    this.w = hz * 2 * Math.PI;
    this.decay = this.w * loss;
    this.rate = Math.sqrt(this.w ** 2 - this.decay ** 2);
  }
  step(ax: number, az: number, dt: number) {
    const k = this.w * this.w,
      a = this.decay,
      b = this.rate;
    const e = Math.exp(-a * dt),
      c = e * Math.cos(b * dt),
      s = (e * Math.sin(b * dt)) / b;
    const ux = this.x + ax / k,
      uz = this.z + az / k;
    this.x = (c + a * s) * ux + s * this.vx - ax / k;
    this.z = (c + a * s) * uz + s * this.vz - az / k;
    this.vx = (c - a * s) * this.vx - k * s * ux;
    this.vz = (c - a * s) * this.vz - k * s * uz;
  }
}

export class StreetMotion {
  // Illustrative modes for vegetation, utility poles and sprung vehicle bodies.
  private foliage = new StreetMode(0.83, 0.252);
  private poles = new StreetMode(1.72, 0.139);
  private van = new StreetMode(1.31, 0.318);
  private wagon = new StreetMode(1.61, 0.354);
  private lastZ = 0;
  constructor(velocity = 0) {
    this.lastZ = velocity;
  }
  step(f: WorldFrame, ax: number, velocityZ: number, dt: number) {
    const az = (velocityZ - this.lastZ) / dt;
    this.lastZ = velocityZ;
    this.foliage.step(ax, az, dt);
    this.poles.step(ax, az, dt);
    this.van.step(ax, az, dt);
    this.wagon.step(ax, az, dt);
    f.vanX = this.van.x;
    f.vanZ = this.van.z;
    f.wagonX = this.wagon.x;
    f.wagonZ = this.wagon.z;
    f.crownX = this.foliage.x;
    f.crownZ = this.foliage.z;
    f.postX = this.poles.x;
    f.postZ = this.poles.z;
  }
}
