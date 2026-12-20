import { ContactSound } from "./contact-sound";
import { displaySettings } from "./render-profile";
import type { LabScene } from "./scene";
import { clamp } from "./kinematics";

export type MotorState = {
  velocity: number;
  acceleration: number;
  force: number;
  failed: boolean;
};
type Voice = {
  motor: OscillatorNode;
  gear: OscillatorNode;
  motorGain: GainNode;
  gearGain: GainNode;
  friction: GainNode;
  filter: BiquadFilterNode;
  pan: StereoPannerNode;
};

// Six separately modulated motor/ballscrew voices. No audio assets or network access.
export class ActuatorAudio {
  context: AudioContext;
  master: GainNode;
  compressor: DynamicsCompressorNode;
  noise: AudioBufferSourceNode;
  voices: Voice[] = [];
  enabled = false;
  volume = 0.35;
  lastUpdate = -1;
  disposed = false;
  private contacts: ContactSound;
  private dry: GainNode;
  private reflections: GainNode;
  private color: BiquadFilterNode;
  private panX = 2;
  private panY = 0;
  private muted = false;
  constructor(ctx = new AudioContext()) {
    this.context = ctx;
    this.master = ctx.createGain();
    this.compressor = ctx.createDynamicsCompressor();
    this.noise = ctx.createBufferSource();
    this.master.gain.value = 0;
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 8;
    this.compressor.ratio.value = 8;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.15;
    this.master.connect(this.compressor).connect(ctx.destination);
    this.dry = ctx.createGain();
    this.reflections = ctx.createGain();
    this.color = ctx.createBiquadFilter();
    this.color.type = "lowpass";
    this.color.frequency.value = 16500;
    this.dry.connect(this.color).connect(this.master);
    // Two short asymmetric early reflections. Both taps are fed by the rig,
    // never the whole application bus, so a camera cut does not echo the sky.
    for (const [offset, pan] of [
      [0.018, -0.65],
      [0.033, 0.72],
    ]) {
      const bounce = ctx.createDelay(0.1),
        wall = ctx.createStereoPanner();
      bounce.delayTime.value = offset;
      wall.pan.value = pan;
      this.color.connect(bounce).connect(wall).connect(this.reflections);
    }
    this.reflections.gain.value = 0.06;
    this.reflections.connect(this.master);
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate),
      data = buffer.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < data.length; i++) {
      previous = 0.75 * previous + 0.25 * (Math.random() * 2 - 1);
      data[i] = previous;
    }
    this.noise.buffer = buffer;
    this.noise.loop = true;
    this.contacts = new ContactSound(ctx, this.dry, this.noise);
    const motorWave = ctx.createPeriodicWave(
      new Float32Array(8),
      new Float32Array([0, 1, 0.055, 0.116, 0.05, 0.068, 0.021, 0.031]),
    );
    for (let i = 0; i < 6; i++) {
      const motor = ctx.createOscillator(),
        gear = ctx.createOscillator(),
        motorGain = ctx.createGain(),
        gearGain = ctx.createGain(),
        friction = ctx.createGain(),
        filter = ctx.createBiquadFilter(),
        pan = ctx.createStereoPanner();
      motor.setPeriodicWave(motorWave);
      gear.type = "sine";
      motor.frequency.value = 100 + i * 7;
      gear.frequency.value = 300 + i * 11;
      motorGain.gain.value = 0;
      gearGain.gain.value = 0;
      friction.gain.value = 0;
      filter.type = "bandpass";
      filter.frequency.value = 700;
      filter.Q.value = 0.6;
      pan.pan.value = 0.7 * Math.cos((i * Math.PI) / 3);
      motor.connect(motorGain).connect(pan);
      gear.connect(gearGain).connect(pan);
      this.noise.connect(filter).connect(friction).connect(pan);
      pan.connect(this.dry);
      motor.start();
      gear.start();
      this.voices.push({
        motor,
        gear,
        motorGain,
        gearGain,
        friction,
        filter,
        pan,
      });
    }
    this.noise.start();
  }
  async setEnabled(on: boolean) {
    this.enabled = on;
    const now = this.context.currentTime;
    const level = this.master.gain;
    if (typeof level.cancelAndHoldAtTime === "function") level.cancelAndHoldAtTime(now);
    else {
      const g = level.value;
      level.cancelScheduledValues(now);
      level.setValueAtTime(g, now);
    }
    if (on) {
      await this.context.resume();
      if (!this.enabled || this.disposed) return;
      this.master.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.08);
    } else {
      // Ramp to an actual zero and drain the limiter before freezing the
      // context. Suspending an exponential tail can make it leak on resume.
      level.linearRampToValueAtTime(0, now + 0.018);
      await new Promise((resolve) => setTimeout(resolve, 164));
      if (!this.enabled && !this.disposed) await this.context.suspend();
    }
  }
  setVolume(value: number) {
    this.volume = clamp(value, 0, 1);
    this.master.gain.setTargetAtTime(
      this.enabled ? this.volume : 0,
      this.context.currentTime,
      0.05,
    );
  }
  update(actuators: MotorState[], silent: boolean, rig?: LabScene, focus = 1) {
    if (this.disposed || !this.enabled) return;
    const t = this.context.currentTime;
    if (t - this.lastUpdate < 1 / 30 && this.muted === silent) return;
    this.lastUpdate = t;
    this.muted = silent;
    const distance = rig?.camera.position.distanceTo(rig.controls.target) ?? 1.8;
    const room = displaySettings().stage;
    this.reflections.gain.setTargetAtTime(
      room === "hangar" ? 0.22 : room === "inspection" ? 0.11 : 0.056,
      t,
      0.12,
    );
    this.dry.gain.setTargetAtTime(
      silent ? 0 : focus * clamp(2 / Math.max(0.5, distance), 0.42, 1.75),
      t,
      silent ? 0.009 : 0.05,
    );
    this.color.frequency.setTargetAtTime(clamp(15000 - distance * 2400, 4600, 15000), t, 0.14);
    if (rig) {
      const world = rig.camera.matrixWorld.elements;
      this.panX = world[0] * 2.27;
      this.panY = world[1] * 2.27;
    }
    const ball = rig?.lastState?.ballVector;
    if (ball && !ball.lost && !silent && Math.abs(ball.z - 0.042) < 0.009) {
      const kind = rig?.lastState?.objects.find((o) => o.id === ball.targetId)?.type ?? "ball";
      this.contacts.update(
        kind,
        Math.hypot(ball.vx, ball.vy),
        ball.x * this.panX + ball.y * this.panY,
      );
    } else this.contacts.update("ball", 0, 0);
    this.voices.forEach((voice, i) => {
      const a = actuators[i],
        speed = a ? Math.abs(a.velocity) : 0;
      const seat = rig?.legs[i]?.position;
      if (seat)
        voice.pan.pan.setTargetAtTime(
          clamp(seat.x * this.panX + seat.y * this.panY, -0.92, 0.92),
          t,
          0.047,
        );
      const motion = silent || !a || a.failed ? 0 : clamp((speed - 0.0005) / 0.12, 0, 1);
      const load = a
          ? clamp(Math.sqrt(Math.abs(a.force) / (rig?.lastState?.geometry.maxForce ?? 1800)), 0, 1)
          : 0,
        transient = motion ? clamp(Math.abs(a.acceleration) / 1.4, 0, 1) : 0;
      voice.motor.frequency.setTargetAtTime(86 + i * 4.2 + speed * 1950 - load * 8, t, 0.055);
      voice.gear.frequency.setTargetAtTime(
        270 + i * 8 + speed * 6900 + (a?.velocity < 0 ? -7 : 7),
        t,
        0.045,
      );
      voice.filter.frequency.setTargetAtTime(425 + motion * 1610 + transient * 180, t, 0.08);
      voice.motorGain.gain.setTargetAtTime(0.075 * Math.sqrt(motion) * (1 + 0.35 * load), t, 0.06);
      voice.gearGain.gain.setTargetAtTime(0.022 * motion * (0.6 + load), t, 0.045);
      voice.friction.gain.setTargetAtTime(0.035 * motion + 0.018 * transient, t, 0.045);
    });
  }
  guide(kind: "point" | "won" | "lost" | "start", at = 0) {
    if (!this.enabled || this.disposed || this.context.state !== "running") return;
    const now = this.context.currentTime;
    const notes =
      kind === "point"
        ? [587 * Math.pow(2, at / 12), 880 * Math.pow(2, at / 12)]
        : kind === "won"
          ? [392, 493.88, 587.33, 783.99]
          : kind === "start"
            ? [523.25, 783.99]
            : [369.99, 277.18];
    notes.forEach((pitch, j) => {
      const note = this.context.createOscillator(),
        gain = this.context.createGain();
      const start = now + (kind === "point" ? 0.06 : 0.106) * j;
      note.type = "sine";
      note.frequency.value = pitch;
      gain.gain.setValueAtTime(0.00001, start);
      gain.gain.exponentialRampToValueAtTime(kind === "won" ? 0.14 : 0.088, start + 0.007);
      gain.gain.exponentialRampToValueAtTime(0.00001, start + 0.35);
      note.connect(gain).connect(this.master);
      note.onended = () => {
        note.disconnect();
        gain.disconnect();
      };
      note.start(start);
      note.stop(start + 0.366);
    });
  }
  impact(kind: string, force: number, x: number, y = 0) {
    if (!this.enabled || this.disposed || this.muted) return;
    this.contacts.strike(kind, force, x * this.panX + y * this.panY);
  }
  async dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.noise.stop();
    this.voices.forEach((v) => {
      v.motor.stop();
      v.gear.stop();
    });
    if (this.context.state !== "closed") await this.context.close();
  }
}
