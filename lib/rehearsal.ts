import { ApplicationSession, type ApplicationId } from "./applications";
import { Simulation, DT } from "./simulation";
import type { LabScene } from "./scene";
import type { WorldDraw } from "./director";

/**
 * An independent Rapier world and the real scenario driver. Borrow the active
 * optical pipeline so practicing doesn't allocate a third WebGL context.
 * No state, sound, clock or recent frames are fed back to the main session.
 */
export class Rehearsal {
  readonly sim = new Simulation();
  readonly apps = new ApplicationSession(this.sim);
  private seconds = 0;
  private elapsed = 0;
  private stale = true;
  private lastTime = -1;
  private restore: () => void = () => {};
  private readonly ink: CanvasRenderingContext2D;
  private readonly surface: HTMLCanvasElement;
  private readonly resize: ResizeObserver;
  private readonly view: LabScene;
  private readonly original: Simulation;
  private readonly draw: WorldDraw;
  playing = false;
  overhead = false;

  constructor(
    id: ApplicationId,
    source: Simulation,
    rig: LabScene,
    draw: WorldDraw,
    canvas: HTMLCanvasElement,
  ) {
    this.surface = canvas;
    this.ink = canvas.getContext("2d", { alpha: false })!;
    this.original = source;
    this.view = rig;
    this.draw = draw;
    this.sim.geometry = { ...source.geometry };
    this.sim.initialize();
    this.apps.select(id);
    this.resize = new ResizeObserver(() => this.invalidate());
    this.resize.observe(canvas);
    if (id !== "manual") {
      this.restore = () => {
        if (!rig.disposed) draw(true);
      };
      return;
    }
    const c = rig.controls;
    const saved = {
      eye: rig.camera.position.clone(),
      target: c.target.clone(),
      enabled: c.enabled,
      damping: c.enableDamping,
      mode: rig.measure.mode,
      selection: rig.selected,
      xray: rig.xray,
      separated: rig.exploded,
      orbit: rig.cinematic,
    };
    rig.cameraMove.cancel();
    c.enabled = false;
    c.enableDamping = false;
    c.update();
    rig.measure.mode = "off";
    rig.selected = -1;
    rig.cinematic = false;
    rig.exploded = false;
    if (rig.xray) rig.setXray(false);
    this.restore = () => {
      if (rig.disposed) return;
      rig.setLaunchPreview(null);
      rig.selected = saved.selection;
      rig.measure.mode = saved.mode;
      rig.exploded = saved.separated;
      if (rig.xray !== saved.xray) rig.setXray(saved.xray);
      rig.cinematic = saved.orbit;
      rig.camera.position.copy(saved.eye);
      c.target.copy(saved.target);
      c.enabled = saved.enabled;
      c.enableDamping = saved.damping;
      rig.update(source.view());
      rig.outputGate();
      c.update();
    };
  }
  reset() {
    this.seconds = 0;
    const id = this.apps.current.id;
    this.sim.initialize();
    this.apps.select(id);
    if (id === "manual") this.view.setLaunchPreview(null);
    this.invalidate();
  }
  // Settle the held pose once when the user requests reduced motion.
  still() {
    if (this.original.estop) return;
    for (let i = 0; i < 115; i++) {
      this.apps.tick();
      this.sim.tick();
    }
    this.invalidate();
  }
  invalidate() {
    this.stale = true;
  }
  frame(seconds: number) {
    const live = this.playing && !this.original.estop;
    if (live) {
      this.seconds += seconds;
      while (this.seconds >= DT) {
        this.apps.tick();
        this.sim.tick();
        this.seconds -= DT;
      }
    }
    this.elapsed += seconds;
    if (!this.stale && (this.elapsed < 1 / 45 - 0.0001 || this.lastTime === this.sim.time)) return;
    const screen = this.surface;
    const width = screen.clientWidth,
      height = screen.clientHeight;
    if (!width || !height) return;
    this.elapsed = 0;
    const rig = this.view;
    const budget = [220000, 460000, 740000][rig.budget.tier];
    const scale = Math.min(
      2,
      Math.max(devicePixelRatio, 1.25),
      Math.sqrt(budget / (width * height)),
    );
    const w = Math.round(width * scale),
      h = Math.round(height * scale);
    if (screen.width !== w || screen.height !== h) {
      screen.width = w;
      screen.height = h;
    }
    const receive = (image: HTMLCanvasElement) => {
      this.ink.drawImage(image, 0, 0, w, h);
      this.stale = false;
      this.lastTime = this.sim.time;
      screen.dataset.ready = "true";
    };
    if (this.apps.current.id !== "manual") {
      this.draw({ w, h, camera: 0, variant: 0, frame: this.apps.world, sampling: true, receive });
    } else {
      rig.update(this.sim.view());
      rig.outputGate(w, h);
      const { camera, controls } = rig;
      const top = this.overhead;
      controls.target.set(0, 0, top ? 0.46 : 0.24);
      if (top) camera.position.set(0, -0.62, 1.62);
      else camera.position.set(0.74, -1.23, 0.92);
      camera.fov =
        (Math.atan(
          Math.tan(((top ? 30 : 38) * Math.PI) / 360) * Math.max(1, ((top ? 1.04 : 1.09) * h) / w),
        ) *
          360) /
        Math.PI;
      camera.updateProjectionMatrix();
      controls.update();
      rig.renderStill();
      receive(rig.renderer.domElement);
    }
  }
  dispose() {
    this.resize.disconnect();
    this.restore();
    this.sim.dispose();
  }
}
