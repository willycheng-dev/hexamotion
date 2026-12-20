import type { RecorderSetup } from "./film-ready";
import type { Simulation } from "./simulation";
import type { LabScene } from "./scene";
import type { WorldFrame, WorldId } from "./worlds/types";
import type { ApplicationSession } from "./applications";
import type { ActuatorAudio } from "./actuator-audio";
import { cameraPose } from "./camera-move";
import { clamp } from "./kinematics";
import { cameraTour, type CameraKey, gateAngle, lensAt, nearestShot } from "./cine-camera";
import {
  cutSpan,
  takeSource,
  trackingLine,
  trimClip,
  type Trim,
  type Medium,
  type MotionSource,
  type MotionFrame,
} from "./cine-source";
import { FilmCompositor, filmGate, type Format, type FilmSample } from "./film-compositor";
import { VideoWriter, type Clip } from "./video-writer";
export interface TakeFrame {
  w: number;
  h: number;
  camera: number;
  variant: number;
  frame: WorldFrame;
  sampling: boolean;
  photo?: boolean;
  receive: (image: HTMLCanvasElement) => void;
}
export type WorldDraw = (force?: boolean | TakeFrame) => void;
export type Projection = { id: WorldId; apps: ApplicationSession; draw: WorldDraw };
export type ProgramPort = { current: Director | null };
export type FilmContext = {
  rig: LabScene;
  sim: Simulation;
  title: () => string;
  stage?: Projection;
  onError: (error: string) => void;
  onReady: (clip: Clip) => void;
};
export interface FilmPlan {
  format: Format;
  keys: CameraKey[];
  duration: number;
  audio: boolean;
}
export function firstPlan(projection?: Projection): FilmPlan {
  const shot = projection?.apps.shot;
  return {
    format: {
      ratio: "wide",
      layout: projection ? "pair" : "rig",
      quality: "hd",
      overlay: "instrument",
    },
    keys: cameraTour(projection ? "orbit" : "reveal", shot?.camera, shot?.variant),
    duration: 15,
    audio: true,
  };
}
export function copyPlan(p: FilmPlan): FilmPlan {
  return { ...p, format: { ...p.format }, keys: p.keys.map((k) => ({ ...k })) };
}

/** One production uses the same scene instances, lights, contacts and
 * audio bus as the workspace. Its clock is independent of the device
 * refresh rate. Scrubbing old samples never rewinds a physics solver. */
export class Director {
  playing = false;
  private reviewing = false;
  get review() {
    return this.reviewing;
  }
  set review(enabled: boolean) {
    this.reviewing = enabled;
    if (this.active) this.context.rig.backgroundFrameMs = enabled ? Infinity : 0;
  }
  elapsed = 0;
  medium: Medium = "live";
  source?: MotionSource;
  trim: Trim = { start: 0, end: 0, speed: 1 };
  private begin = 0;
  private last = 0;
  private writer = new VideoWriter();
  private attempt?: AbortController;
  arm() {
    this.attempt?.abort();
    this.attempt = new AbortController();
    return this.attempt.signal;
  }
  private output?: FilmCompositor;
  private sample?: FilmSample;
  private restore?: () => void;
  private worldReceived = false;
  private failure = false;
  private precise = false;
  private frame?: MotionFrame;
  private active = true;
  private dropped = false;
  subject = true;
  readonly shot = { camera: 0, variant: 0 };
  constructor(
    private context: FilmContext,
    public plan: FilmPlan,
  ) {}
  get recording() {
    return this.writer.busy;
  }
  get duration() {
    return this.source ? cutSpan(this.trim) : this.plan.duration;
  }
  get u() {
    return clamp(this.elapsed / Math.max(0.0001, this.duration), 0, 1);
  }
  get index() {
    return nearestShot(this.plan.keys, this.u);
  }
  get locked() {
    return this.review || !!this.source;
  }
  get audioFrame() {
    return this.source ? this.frame : undefined;
  }
  get muted() {
    const sim = this.context.sim;
    return this.review || sim.estop || (this.source ? !this.playing : sim.paused);
  }
  use(medium: Medium) {
    if (this.recording) return false;
    const { stage, sim } = this.context;
    const source = (this.source = takeSource(sim, medium, stage?.id));
    this.medium = source ? medium : "live";
    if (source) {
      const end = source.duration;
      const window = {
        start: medium === "record" ? 0 : Math.max(0, end - 15),
        end,
        speed: sim.replaying ? sim.speed : 1,
      };
      this.trim = trimClip(end, window, { end });
    }
    this.seek(0);
    this.clear();
    return this.medium === medium;
  }
  private clear() {
    this.frame = undefined;
    this.context.rig.measure.clearTrace();
    this.context.rig.update(this.context.sim.view());
  }
  trimTo(delta: Partial<Trim>) {
    if (!this.source || this.recording) return;
    this.trim = trimClip(this.source.duration, this.trim, delta);
    this.seek(0);
  }
  seek(seconds: number) {
    if (this.recording) return;
    this.playing = false;
    this.elapsed = clamp(seconds, 0, this.duration);
  }
  play() {
    if (this.recording || this.context.sim.estop) return;
    if (this.playing) {
      this.playing = false;
      return;
    }
    if (this.u >= 0.9999) this.elapsed = 0;
    this.last = performance.now();
    this.playing = true;
  }
  brake() {
    this.attempt?.abort();
    this.playing = false;
    if (this.recording) this.writer.stop();
  }
  private tick(t: number) {
    if (this.context.sim.estop) {
      this.brake();
      return;
    }
    if (!this.playing) return;
    const target = this.recording
      ? (t - this.begin) / 1000
      : this.elapsed + Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    this.elapsed = clamp(target, 0, this.duration);
    if (this.elapsed >= this.duration) this.playing = false;
  }
  attach(canvas: HTMLCanvasElement) {
    this.active = true;
    const { rig, stage, sim } = this.context;
    if (sim.replaying) this.use(sim.reviewingRecent ? "recent" : "record");
    const c = rig.controls;
    const saved = {
      camera: cameraPose(rig.camera.position, c.target),
      enable: c.enabled,
      damping: c.enableDamping,
      orbit: rig.cinematic,
      mode: rig.measure.mode,
      selection: rig.selected,
      before: rig.onBeforeRender,
      after: rig.onAfterRender,
      iris: rig.lens.aperture,
      focus: rig.lens.focus,
      vignette: rig.lens.vignette,
      slow: rig.backgroundFrameMs,
      drag: rig.transform.enabled ? rig.transform.mode : "off",
    };
    const gate = filmGate(this.plan.format);
    this.writer.probe(gate.w, gate.h);
    this.output = new FilmCompositor(canvas, gate);
    rig.cameraMove.cancel();
    rig.cancelThrow();
    rig.cinematic = false;
    rig.selected = -1;
    rig.measure.mode = "off";
    rig.measure.clearTrace();
    rig.setManipulator("off");
    rig.backgroundFrameMs = 0;
    c.enabled = false;
    c.enableDamping = false;
    c.update();
    rig.onBeforeRender = () => {
      saved.before?.();
      if (!this.active || this.review) return;
      this.tick(performance.now());
      this.before();
    };
    rig.onAfterRender = (image) => {
      saved.after?.(image);
      if (this.active && !this.review) this.after(image);
    };
    const pause = () => {
      if (document.hidden) this.brake();
    };
    document.addEventListener("visibilitychange", pause);
    this.restore = () => {
      document.removeEventListener("visibilitychange", pause);
      if (rig.disposed) return;
      rig.onBeforeRender = saved.before;
      rig.onAfterRender = saved.after;
      rig.selected = saved.selection;
      rig.measure.mode = saved.mode;
      rig.measure.clearTrace();
      rig.setManipulator(sim.estop || sim.replaying ? "off" : saved.drag);
      rig.backgroundFrameMs = saved.slow;
      rig.cinematic = saved.orbit;
      rig.lens.aperture = saved.iris;
      rig.lens.focus = saved.focus;
      rig.lens.vignette = saved.vignette;
      rig.update(sim.view());
      rig.camera.position.copy(saved.camera.eye);
      c.target.copy(saved.camera.aim);
      c.enabled = saved.enable;
      c.enableDamping = saved.damping;
      rig.outputGate();
      c.update();
      stage?.draw(true);
    };
  }
  private before(photo = false) {
    const out = this.output;
    if (!out) return;
    const { sim, rig, stage } = this.context;
    const { format, keys } = this.plan;
    const exact = this.recording || this.precise;
    // Preserve the HUD's native stroke and text weights even when the
    // adaptive budget lowers the two WebGL preview buffers.
    const gate = filmGate(format, exact || format.quality === "hd" ? 1 : 2 / 3);
    const g =
      !exact && rig.budget.tier < 1
        ? filmGate(format, format.quality === "full" ? 0.5 : 0.75)
        : gate;
    out.resize(gate);
    const take = (this.frame = this.source?.at(this.trim.start + this.elapsed * this.trim.speed));
    const live = take ? undefined : sim.view();
    const view = take?.view ?? live!;
    rig.update(view);
    const state = take?.state ?? live!;
    const lens = lensAt(keys, this.u, view, rig.payloadHeight, rig.exploded);
    this.subject = lens.subject;
    this.shot.camera = lens.camera;
    this.shot.variant = lens.variant;
    const world = stage && (take?.world ?? stage.apps.world);
    this.sample = {
      state,
      world,
      timeline: this.elapsed,
      id: stage?.id,
      title: this.context.title(),
      overlay: format.overlay,
      tracking:
        !world && state.ballState && format.overlay === "instrument"
          ? trackingLine(this.source?.frames ?? sim.recent.read(), take?.index)
          : undefined,
      min: view.geometry.minLength,
      max: view.geometry.maxLength,
    };
    this.worldReceived = !g.world;
    if (g.world && stage && world) {
      stage.draw({
        w: g.world.w,
        h: g.world.h,
        frame: world,
        camera: lens.camera,
        variant: lens.variant,
        sampling: !!take || this.precise,
        photo,
        receive: (video) => {
          out.scene(video);
          this.worldReceived = true;
        },
      });
    }
    const rect = g.rig;
    const w = rect?.w ?? 224,
      h = rect?.h ?? 168;
    rig.outputGate(w, h);
    rig.camera.position.copy(lens.eye);
    rig.controls.target.copy(lens.aim);
    rig.camera.fov = gateAngle(lens.mm, w / h);
    rig.camera.updateProjectionMatrix();
    rig.lens.aperture = rect ? lens.iris : 0;
    rig.lens.focus = lens.focus;
    rig.lens.vignette = 0.22;
  }
  private after(image: HTMLCanvasElement) {
    if (!this.output || !this.sample) return;
    if (!this.worldReceived) {
      if (this.recording) {
        this.dropped = true;
        this.brake();
      }
      return;
    }
    try {
      this.output.finish(image, this.sample);
      if (this.recording) {
        if (!this.playing) this.writer.stop();
        else this.writer.frame(this.elapsed);
      }
    } catch {
      this.dropped = true;
      this.brake();
      if (!this.failure) this.context.onError("錄影畫面無法擷取，請重新整理後再試。");
      this.failure = true;
    }
  }
  private exact(photo = false) {
    if (!this.output) throw new Error("瀏覽器無法建立影片畫布");
    const { rig } = this.context;
    this.precise = true;
    try {
      this.before(photo);
      if (!this.worldReceived) throw new Error("情境載入中，請稍後再拍攝。");
      rig.controls.update();
      rig.measure.face(rig.camera);
      let pixels = rig.renderer.domElement;
      if (this.output.gate.rig) {
        if (photo) pixels = rig.printStill();
        else rig.renderStill();
      }
      this.after(pixels);
      return this.output.canvas;
    } finally {
      this.precise = false;
    }
  }
  async photo() {
    const output = this.exact(!this.recording);
    return new Promise<Blob>((ok, bad) =>
      output.toBlob((b) => (b ? ok(b) : bad(new Error("瀏覽器無法儲存截圖"))), "image/png"),
    );
  }
  async record(
    signal: AbortSignal,
    audio?: ActuatorAudio,
    status?: (stage: RecorderSetup) => void,
  ) {
    if (this.recording || !this.active || signal.aborted) return;
    if (this.context.sim.estop) throw new Error("請先解除制動");
    const { w, h } = filmGate(this.plan.format);
    const capable = await this.writer.prepare(w, h, signal, audio, status);
    if (!this.active || document.hidden || signal.aborted) return;
    if (this.context.sim.estop) throw new Error("請先解除制動");
    if (!capable) throw new Error("此瀏覽器不支援影片錄製，請使用新版 Chrome 或 Edge。");
    this.seek(0);
    this.dropped = false;
    const canvas = this.exact();
    this.begin = this.last = this.writer.start(
      canvas,
      this.duration,
      audio,
      (c) => {
        this.playing = false;
        if (this.dropped) {
          URL.revokeObjectURL(c.url);
          this.context.onError("錄影中斷，請重新拍攝。");
        } else this.context.onReady(c);
      },
      (m) => {
        this.playing = false;
        this.context.onError(m);
      },
    );
    this.playing = true;
  }
  dispose() {
    this.active = false;
    this.attempt?.abort();
    this.writer.dispose();
    this.restore?.();
    this.restore = undefined;
    this.output = undefined;
  }
}
