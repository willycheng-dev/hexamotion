import { clamp } from "./kinematics";

/** Modal partials for a small body striking the platform, synthesized locally.
 * Hz, relative amplitude, decay seconds, ratio at the end of the transient. */
type Mode = [number, number, number, number];
type Contact = { reference: number; noise: number; roll: number; pitch: number; modes: Mode[] };
const voices: Record<string, Contact> = {
  ball: {
    reference: 1.25,
    noise: 0.12,
    roll: 0.52,
    pitch: 840,
    modes: [
      [916, 0.77, 0.081, 0.76],
      [1458, 0.5, 0.074, 0.86],
      [2920, 0.35, 0.039, 0.98],
      [372, 0.16, 0.04, 0.63],
    ],
  },
  steel: {
    reference: 92,
    noise: 0.3,
    roll: 1.4,
    pitch: 1350,
    modes: [
      [521, 0.4, 0.154, 0.97],
      [1713, 0.68, 0.174, 1],
      [2748, 0.42, 0.11, 0.994],
      [5866, 0.4, 0.077, 1],
    ],
  },
  wood: {
    reference: 7.5,
    noise: 0.25,
    roll: 0.84,
    pitch: 565,
    modes: [
      [420, 0.84, 0.083, 0.91],
      [878, 0.46, 0.067, 0.92],
      [2217, 0.23, 0.032, 0.9],
    ],
  },
  rubber: {
    reference: 10,
    noise: 0.12,
    roll: 1.24,
    pitch: 300,
    modes: [
      [196, 0.95, 0.116, 0.45],
      [625, 0.3, 0.039, 0.7],
      [871, 0.2, 0.026, 0.72],
    ],
  },
  glass: {
    reference: 29,
    noise: 0.19,
    roll: 0.74,
    pitch: 1680,
    modes: [
      [1274, 0.33, 0.176, 0.998],
      [2406, 0.57, 0.292, 0.999],
      [4042, 0.36, 0.185, 1],
      [5651, 0.11, 0.134, 0.992],
    ],
  },
  weight: {
    reference: 1350,
    noise: 0.31,
    roll: 1,
    pitch: 118,
    modes: [
      [94, 0.9, 0.25, 0.5],
      [178, 0.45, 0.17, 0.8],
      [662, 0.24, 0.111, 0.82],
      [1391, 0.1, 0.058, 0.87],
    ],
  },
  cube: {
    reference: 31,
    noise: 0.39,
    roll: 0.7,
    pitch: 275,
    modes: [
      [221, 0.68, 0.12, 0.68],
      [647, 0.43, 0.066, 0.89],
      [1653, 0.3, 0.04, 0.87],
    ],
  },
};
export const contactVoice = (kind: string) => voices[kind] ?? voices.cube;
/** Contact speed and local material shape rolling noise independently of impact peaks. */
export class ContactSound {
  private impacts = new Map<string, number>();
  private roll: GainNode;
  private filter: BiquadFilterNode;
  private position: StereoPannerNode;
  private current = new Set<OscillatorNode>();
  constructor(
    private ctx: AudioContext,
    private output: AudioNode,
    private noise: AudioBufferSourceNode,
  ) {
    this.roll = ctx.createGain();
    this.roll.gain.value = 0;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "bandpass";
    this.filter.Q.value = 1.1;
    this.position = ctx.createStereoPanner();
    noise.connect(this.filter).connect(this.roll).connect(this.position).connect(output);
  }
  update(kind: string, speed: number, pan: number) {
    const t = this.ctx.currentTime;
    const v = contactVoice(kind);
    this.filter.frequency.setTargetAtTime(v.pitch * (0.4 + Math.min(speed, 1.5)), t, 0.044);
    this.roll.gain.setTargetAtTime(0.215 * v.roll * Math.min(1, speed * 1.85), t, 0.029);
    this.position.pan.setTargetAtTime(clamp(pan, -0.93, 0.93), t, 0.04);
  }
  strike(kind: string, force: number, offset: number) {
    const c = this.ctx,
      t = c.currentTime;
    const key = kind + (offset < 0 ? "L" : "R");
    if (t - (this.impacts.get(key) ?? -1) < 0.034 || this.current.size > 34) return;
    this.impacts.set(key, t);
    const v = contactVoice(kind);
    const level = 0.22 * clamp(Math.sqrt(force / v.reference), 0.045, 1.45);
    const p = c.createStereoPanner();
    p.pan.value = clamp(offset, -0.96, 0.96);
    p.connect(this.output);
    const noiseVolume = c.createGain();
    noiseVolume.gain.value = 0;
    noiseVolume.gain.linearRampToValueAtTime(level * v.noise * 3, t + 0.0014);
    noiseVolume.gain.exponentialRampToValueAtTime(0.00001, t + 0.022);
    this.noise.connect(noiseVolume).connect(p);
    let playing = v.modes.length;
    for (const [pitch, amplitude, seconds, bend] of v.modes) {
      const osc = c.createOscillator(),
        envelope = c.createGain();
      this.current.add(osc);
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(pitch * bend, t + seconds * 0.46);
      envelope.gain.setValueAtTime(0, t);
      envelope.gain.linearRampToValueAtTime(amplitude * level, t + 0.0015);
      envelope.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      osc.connect(envelope).connect(p);
      osc.onended = () => {
        this.current.delete(osc);
        osc.disconnect();
        envelope.disconnect();
        if (--playing === 0) {
          this.noise.disconnect(noiseVolume);
          noiseVolume.disconnect();
          p.disconnect();
        }
      };
      osc.start(t);
      osc.stop(t + seconds + 0.008);
    }
  }
}
