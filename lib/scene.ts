import * as T from "three";
import { exposeStill } from "./print-lens";
import type { BallAim } from "./ball-reference";
import { GuideRibbon, TargetReticle } from "./deck-guides";
import { pointerCast, estimateFlight, launchVelocity, type LaunchSettings } from "./launch";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { releaseSceneBuffers } from "./graphics-resources";
import { GraphicsRecovery } from "./graphics-recovery";
import { InstrumentLens } from "./instrument-lens";
import { PhotoStage } from "./photostage";
import { mountPanel } from "./payload-panel";
import { localTarget, payloadView, trackingEye } from "./payload-camera";
import { CameraMove } from "./camera-move";
import { movingWindow, type MovingWindow } from "./moving-window";
import { measureManualFrame } from "./manual-framing";
import { MeasurementLayer, reachWire, readMount } from "./measurement-layer";
import { FrameBudget, type Stage } from "./render-profile";
import {
  makePlates,
  actuatorPattern,
  type makeLeg,
  positionActuator,
  makeFixture,
} from "./machined-model";
import { ServiceCable } from "./service-cable";
import { harnessLength } from "./cable-rod";
import { actuatorMount, motorOutlet } from "./actuator-mount";
import { SpecimenArt } from "./specimen-art";
import { isTestBody } from "./test-bodies";
import { DeckFeedback } from "./deck-feedback";
import type { BodyTrail, Hit } from "./body-trail";
import type { Maze } from "./mazes";
import { MazeDeck } from "./maze-deck";
import {
  HOME,
  DEFAULT_GEOMETRY,
  actuatorDimensions,
  endpoints,
  quaternion,
  type Pose,
  type Geometry,
} from "./kinematics";
export type VisualState = {
  time?: number;
  fixtureId?: string;
  specimenDisplacement?: number;
  legFrames?: {
    base: { x: number; y: number; z: number };
    top: { x: number; y: number; z: number };
    rotation: { x: number; y: number; z: number; w: number };
  }[];
  pose: Pose;
  target: Pose;
  basePose: Pose;
  geometry: Geometry;
  actuators: { force: number; length: number }[];
  objects: {
    id: number;
    type: string;
    position: { x: number; y: number; z: number };
    rotation: { x: number; y: number; z: number; w: number };
  }[];
  tracks?: Map<number, BodyTrail>;
  impacts?: Hit[];
  gravity?: number;
  ballTrail?: { x: number; y: number; z: number }[];
  circle?: { radius: number; target: { x: number; y: number } };
  path?: {
    points: { x: number; y: number }[];
    target: { x: number; y: number };
  };
  maze?: Maze | null;
  checkpoint?: number;
  gateOffsets?: number[];
  gameTarget?: { x: number; y: number; radius: number; safeRadius?: number; dwell?: number };
  playback?: boolean;
  recordedDeck?: {
    frames: readonly { time: number; pose: Pose; fixtureId?: string }[];
    index: number;
  };
  ballAim?: BallAim;
  ballState?: { targetId?: number | null };
  ballVector?: {
    targetId?: number | null;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    ax: number;
    ay: number;
    lost: boolean;
    reference: { x: number; y: number };
  };
};
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const geomKey = (g: Geometry) =>
  [g.baseRadius, g.topRadius, g.maxLength, g.minLength, g.jointLimit].join("/");
export class LabScene {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(32, 1, 0.01, 50);
  controls: OrbitControls;
  base = new T.Group();
  top = new T.Group();
  ghost = new T.Group();
  legs: ReturnType<typeof makeLeg>[] = [];
  private cables: ServiceCable[] = [];
  private mounts: ReturnType<typeof actuatorMount>[] = [];
  balls = new Map<number, T.Mesh>();
  forceArrows: T.ArrowHelper[] = [];
  grid: T.Object3D;
  application = "manual";
  fixture?: T.Group;
  private fixtureHeight = 0;
  private paintPanel: ReturnType<typeof mountPanel>;
  get payloadHeight() {
    return this.fixtureHeight;
  }
  private productionGate = false;
  private viewportDpr = 0;
  private viewport = new T.Vector2();
  private cameraPreset = "orbit";
  private readonly payloadAnchor = v();
  private readonly payloadDelta = v();
  readonly stage: PhotoStage;
  readonly lens: InstrumentLens;
  readonly budget = new FrameBudget();
  readonly recovery = new GraphicsRecovery();
  private defaultAngle = 36.6;
  private viewportScale = 1;
  private trackingWindow?: MovingWindow;
  readonly workspace = new T.Group();
  readonly measure = new MeasurementLayer();
  readonly cameraMove: CameraMove;
  showWorkspace = false;
  private tint = new T.Color();
  private signedAxis = v();
  readonly trail = new DeckFeedback();
  private pieces = new SpecimenArt();
  axes = new T.AxesHelper(0.16);
  resize: ResizeObserver;
  transform: TransformControls;
  selected = -1;
  private separated = false;
  private readonly key = new T.DirectionalLight();
  private readonly rim = new T.DirectionalLight();
  private readonly bounce = new T.HemisphereLight();
  private readonly edge = new T.DirectionalLight(0xff9455, 1.85);

  get exploded() {
    return this.separated;
  }
  set exploded(next: boolean) {
    if (next === this.separated) return;
    // The upper plate is displaced 220 mm. Keep the optical centre half-way
    // between the two assemblies without discarding the user's orbit or zoom.
    if (this.cameraPreset !== "payload") {
      const shift = next ? 0.11 : -0.11;
      this.cameraMove.cancel();
      this.controls.target.z += shift;
      this.camera.position.z += shift;
    }
    this.separated = next;
    this.fitSensor();
  }
  xray = false;
  showForces = false;
  heat = false;
  cinematic = false;
  showBallVectors = true;
  onAfterRender?: (canvas: HTMLCanvasElement) => void;
  onBeforeRender?: () => void;
  onThrowPreview?: (value: { x: number; y: number; speed: number } | null) => void;
  mazeGroup = new T.Group();
  pathGroup = new T.Group();
  vectorGroup = new T.Group();
  mazeId = "";
  private mazeDeck?: MazeDeck;
  previewPath: { x: number; y: number }[] | null = null;
  draftPath: { x: number; y: number }[] | null = null;
  private guide = new GuideRibbon();
  launchClearance = 0.02;
  landingEstimate: { x: number; y: number; duration: number } | null = null;
  velocityArrow = new T.ArrowHelper(v(1, 0, 0), v(), 0.1, 0x79efd2, 0.014, 0.007);
  accelerationArrow = new T.ArrowHelper(v(1, 0, 0), v(), 0.1, 0xf3bb71, 0.014, 0.007);
  targetArrow = new T.ArrowHelper(v(1, 0, 0), v(), 0.1, 0xb59bff, 0.012, 0.006);
  gameGroup = new T.Group();
  private reticle = new TargetReticle();
  pathMarker = new T.Mesh(
    new T.RingGeometry(0.007, 0.011, 24),
    new T.MeshBasicMaterial({
      color: 0xc6afff,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  landingMarker = new T.Mesh(
    new T.RingGeometry(0.02, 0.023, 32),
    new T.MeshBasicMaterial({
      color: 0xf3bd76,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  private throwPoint: T.Vector3 | null = null;
  private throwPointer: number | null = null;
  geometry = { ...DEFAULT_GEOMETRY };
  onSelect?: (i: number) => void;
  onPayloadPick?: (key: "orbit" | "payload") => void;
  onPose?: (p: Pose) => void;
  launchConfig: LaunchSettings | null = null;
  launchGroup = new T.Group();
  circleGroup = new T.Group();
  circleGuide = new T.Line(
    new T.BufferGeometry().setFromPoints(
      Array.from({ length: 97 }, (_, i) =>
        v(Math.cos((i / 96) * Math.PI * 2), Math.sin((i / 96) * Math.PI * 2), 0),
      ),
    ),
    new T.LineDashedMaterial({
      color: 0xe3bc79,
      dashSize: 0.012,
      gapSize: 0.007,
      transparent: true,
      opacity: 0.8,
    }),
  );
  circleMarker = new T.Mesh(
    new T.RingGeometry(0.007, 0.011, 24),
    new T.MeshBasicMaterial({
      color: 0x8cf0d4,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  launchLine = new T.Line(
    new T.BufferGeometry().setAttribute(
      "position",
      new T.BufferAttribute(new Float32Array(240), 3),
    ),
    new T.LineDashedMaterial({
      color: 0x79d9ca,
      dashSize: 0.02,
      gapSize: 0.012,
      transparent: true,
      opacity: 0.9,
    }),
  );
  launchMarker = new T.Mesh(
    new T.SphereGeometry(0.02, 14, 9),
    new T.MeshBasicMaterial({
      color: 0x55ffd3,
      toneMapped: false,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
    }),
  );
  lastState?: VisualState;
  frame = 0;
  private renderingActive = true;
  // A covering modal can reduce redraws of the two live WebGL canvases.
  // Keep the physics and audio clocks independent of this presentation limit.
  backgroundFrameMs = 0;
  private lastBackdropFrame = 0;
  disposed = false;
  geometryKey = "";
  materials: T.Material[] = [];
  dragging = false;
  onThrow?: (x: number, y: number, vx: number, vy: number) => void;
  throwing = false;
  throwStart: { x: number; y: number } | null = null;
  private activePointers = new Set<number>();
  private pickStart: { id: number; x: number; y: number } | null = null;
  constructor(
    public container: HTMLElement,
    { deferSizing = false }: { deferSizing?: boolean } = {},
  ) {
    this.scene.add(this.mazeGroup, this.pathGroup, this.vectorGroup, this.landingMarker);
    this.scene.add(this.gameGroup);
    this.gameGroup.add(this.reticle);
    this.landingMarker.visible = false;
    this.vectorGroup.add(this.velocityArrow, this.accelerationArrow, this.targetArrow);
    this.pathGroup.add(this.pathMarker, this.guide);
    this.circleGroup.add(this.circleGuide, this.circleMarker);
    this.circleGroup.visible = false;
    this.scene.add(this.circleGroup);
    this.renderer = new T.WebGLRenderer({
      powerPreference: "high-performance",
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    container.appendChild(this.renderer.domElement);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(0.94, -1.35, 0.93);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0, 0.157);
    this.controls.enableDamping = true;
    this.controls.minDistance = 0.28;
    this.cameraMove = new CameraMove({ eye: this.camera.position, aim: this.controls.target });
    this.controls.addEventListener("start", () => {
      this.cinematic = false;
      this.cameraMove.cancel();
    });
    this.controls.maxDistance = 3.8;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.lens = new InstrumentLens(this.renderer);
    this.stage = new PhotoStage(this.scene, this.renderer);
    const key = this.key;
    key.position.set(-1.4, -1.8, 3.4);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(this.budget.limits.shadow);
    Object.assign(key.shadow.camera, {
      left: -0.85,
      right: 0.85,
      top: 0.85,
      bottom: -0.85,
      near: 0.2,
      far: 7,
    });
    key.shadow.normalBias = 0.001;
    key.shadow.bias = -0.00016;
    key.shadow.radius = 5;
    this.scene.add(key);
    this.edge.position.set(1.75, 1.48, 0.82);
    this.scene.add(this.rim, this.edge, this.bounce);

    this.setInspection(false);
    this.grid = new T.Object3D();
    this.scene.add(this.base, this.top, this.ghost, this.measure, this.workspace, this.launchGroup);
    this.launchGroup.add(this.launchLine, this.launchMarker);
    this.launchGroup.visible = false;
    this.top.add(this.axes);
    this.axes.position.z = 0.023;
    this.scene.add(this.trail);
    this.transform = new TransformControls(this.camera, this.renderer.domElement);
    this.transform.setSize(0.65);
    this.transform.setSpace("world");
    this.transform.enabled = false;
    this.scene.add(this.transform.getHelper());
    this.transform.addEventListener("dragging-changed", (e) => {
      this.controls.enabled = !e.value;
      this.dragging = Boolean(e.value);
      if (this.dragging) this.pickStart = null;
    });
    this.transform.addEventListener("objectChange", () => {
      const e = new T.Euler().setFromQuaternion(this.ghost.quaternion, "ZYX");
      this.onPose?.([
        this.ghost.position.x,
        this.ghost.position.y,
        this.ghost.position.z,
        e.x,
        e.y,
        e.z,
      ]);
    });
    this.renderer.domElement.addEventListener("pointerdown", this.pointerDown);
    this.renderer.domElement.addEventListener("pointerup", this.pointerUp);
    this.renderer.domElement.addEventListener("pointermove", this.pointerMove);
    this.renderer.domElement.addEventListener("pointercancel", this.pointerCancel);
    this.renderer.domElement.style.touchAction = "none";
    this.resize = new ResizeObserver(() => {
      if (this.productionGate || this.disposed || this.recovery.blocked) return;
      if (deferSizing && !this.viewportDpr) return;
      this.fitViewport();
      // Resizing a drawing buffer clears it immediately, after rAF. Refill
      // it before the compositor presents a transparent mechanical pane.
      if (
        this.frame > 0 &&
        this.renderingActive &&
        !document.hidden &&
        container.clientWidth &&
        container.clientHeight
      )
        this.renderStill();
    });
    this.resize.observe(container);
    this.rebuild(DEFAULT_GEOMETRY);
    this.update({
      pose: HOME,
      target: HOME,
      basePose: [0, 0, 0, 0, 0, 0],
      geometry: DEFAULT_GEOMETRY,
      actuators: [],
      objects: [],
    });
    this.recovery.watch(
      "platform",
      this.renderer.getContext(),
      () => {
        this.stage.restore();
        this.budget.reset(performance.now());
        if (!this.productionGate) this.fitViewport();
        this.renderStill();
      },
      () => {
        this.lens.dropBuffers();
        this.stage.release();
        releaseSceneBuffers(this.scene);
      },
    );
    // A deep link replaces the manual panel with the paired composition.
    // Don't allocate a large temporary framebuffer behind the loading plate.
    if (!deferSizing) this.fitViewport();
  }
  private fitViewport() {
    const { container } = this;
    const w = container.clientWidth,
      h = container.clientHeight;
    if (!w || !h) return;
    this.viewportDpr = devicePixelRatio;
    const moving = movingWindow(container);
    const bw = moving?.bufferWidth ?? w,
      bh = moving?.bufferHeight ?? h;
    const ratio = this.budget.screenRatio(bw, bh, "rig");
    const size = this.renderer.getSize(this.viewport);
    if (size.x !== bw || size.y !== bh || ratio !== this.renderer.getPixelRatio())
      this.renderer.setDrawingBufferSize(bw, bh, ratio);
    const canvas = this.renderer.domElement;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    this.frameControls();
  }
  private frameWindow(gate: MovingWindow) {
    const { width, height, offset } = gate;
    this.viewportScale = 1;
    this.camera.setViewOffset(width, height, 0, offset, width, height);
    this.fitSensor();
  }
  frameControls() {
    if (this.productionGate || this.disposed) return;
    const w = this.container.clientWidth,
      h = this.container.clientHeight;
    if (!w || !h) return;
    this.trackingWindow = movingWindow(this.container);
    if (this.trackingWindow) return this.frameWindow(this.trackingWindow);
    const stage = this.container.closest<HTMLElement>(".studio .stage");
    const manual =
      stage && this.application === "manual" ? measureManualFrame(stage, w, h) : undefined;
    this.viewportScale = manual?.scale ?? 1;
    const toolbar = stage?.querySelector<HTMLElement>(".view-toolbar");
    const offset = manual?.shift ?? (toolbar?.offsetHeight ? Math.min(20, h * 0.045) : 0);
    this.camera.setViewOffset(w, h, 0, offset, w, h);
    this.fitSensor();
  }
  /** Borrow the renderer at a film gate's exact pixel dimensions. Changing
   * the viewport CSS (or the phone rotating) cannot change the aspect. */
  outputGate(w?: number, h?: number) {
    if (this.disposed) return;
    this.productionGate = !!w && !!h;
    if (!w || !h) {
      this.fitViewport();
      return;
    }
    if (
      this.renderer.getPixelRatio() !== 1 ||
      this.renderer.domElement.width !== w ||
      this.renderer.domElement.height !== h
    )
      this.renderer.setDrawingBufferSize(w, h, 1);
    if (this.camera.view?.enabled) this.camera.clearViewOffset();
    this.camera.aspect = w / h;
  }
  /** Use the interactive camera and inspected layers at a print resolution,
   * including the user's zoom. Do not disturb the following display frame. */
  captureGate(w: number, h: number, receive: (pixels: HTMLCanvasElement) => void) {
    if (this.disposed || this.productionGate) return;
    const fov = this.camera.fov;
    try {
      this.outputGate(w, h);
      this.fitSensor();
      receive(this.printStill());
    } finally {
      this.outputGate();
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
  private fitSensor() {
    const scale =
      Math.max(this.productionGate ? 1 : this.viewportScale, 1.12 / this.camera.aspect) *
      (this.exploded ? 1.26 : 1);
    this.camera.fov = T.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(T.MathUtils.degToRad(this.defaultAngle) / 2) * scale),
    );
    this.camera.updateProjectionMatrix();
  }
  setInspection(light: boolean) {
    this.setStage(light ? "inspection" : "midnight");
  }
  setStage(style: Stage) {
    this.stage.set(style);
    const light = style === "inspection",
      bay = style === "hangar";
    this.key.color.setHex(light ? 0xfff8ec : bay ? 0xffeed4 : 0xe8f3ff);
    this.key.position.set(-1.4, -1.8, light ? 3.4 : 2.65);
    this.key.intensity = light ? 1.98 : bay ? 1.75 : 2.44;
    this.rim.color.setHex(light ? 0xc9e2ff : 0xaed7ff);
    this.rim.position.set(light ? 1.6 : -1.75, 0.9, light ? 1.8 : 1.02);
    this.rim.intensity = light ? 1.18 : bay ? 1.05 : 2.18;
    this.edge.intensity = light ? 0.18 : bay ? 1.12 : 2.27;
    this.bounce.color.setHex(light ? 0xf3f8ff : 0xb7d7ff);
    this.bounce.groundColor.setHex(light ? 0x8c918a : 0x555b65);
    this.bounce.intensity = light ? 0.57 : 0.32;
  }
  cylinder(radius: number, height: number, material: T.Material, segments = 32) {
    const m = new T.Mesh(
      new T.CylinderGeometry(radius, radius, height, segments).rotateX(Math.PI / 2),
      material,
    );
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  label(text: string, color = "#9db7c0", size = 0.045) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    ctx.font = "500 29px monospace";
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.fillText(text, 128, 41);
    const map = new T.CanvasTexture(c),
      s = new T.Sprite(new T.SpriteMaterial({ map, depthTest: false, transparent: true }));
    s.scale.set(size * 4, size, 1);
    return s;
  }
  private releaseParts(root: T.Object3D, buffers = new Set<T.BufferGeometry>()) {
    root.traverse((o) => {
      if (!(o instanceof T.Mesh || o instanceof T.Line)) return;
      if (!buffers.has(o.geometry)) {
        buffers.add(o.geometry);
        o.geometry.dispose();
      }
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        (m as T.MeshStandardMaterial).map?.dispose();
        m.dispose();
      }
    });
  }
  clear(group: T.Group) {
    this.releaseParts(group);
    group.clear();
  }
  rebuild(g: Geometry) {
    this.geometry = { ...g };
    this.geometryKey = geomKey(g);
    this.clear(this.base);
    this.clear(this.top);
    this.clear(this.ghost);
    this.clear(this.workspace);
    const stock = new Set<T.BufferGeometry>();
    this.legs.forEach((l) => {
      this.releaseParts(l, stock);
      l.clear();
      this.scene.remove(l);
    });
    this.legs = [];
    this.cables.forEach((c) => {
      this.scene.remove(c);
      c.geometry.dispose();
      c.material.map?.dispose();
      c.material.dispose();
    });
    this.cables = [];
    this.forceArrows.forEach((a) => {
      this.scene.remove(a);
      a.dispose();
    });
    this.forceArrows = [];
    const { lower, upper } = makePlates(g);
    this.base.add(lower);
    this.top.add(upper);
    this.axes = new T.AxesHelper(0.14);
    this.axes.position.z = 0.025;
    this.axes.visible = false;
    this.top.add(this.axes);
    this.fixture = makeFixture(this.application);
    this.top.add(this.fixture);
    this.paintPanel = mountPanel(this.application, this.fixture);
    const ghostPlate = this.cylinder(
      g.topRadius + 0.043,
      0.004,
      new T.MeshBasicMaterial({
        color: 0xff6a27,
        wireframe: true,
        transparent: true,
        opacity: 0.27,
      }),
      6,
    );
    this.ghost.add(ghostPlate);
    const e = endpoints(HOME, g);
    this.mounts = e.base.map(actuatorMount);
    const makeHousing = actuatorPattern(g);
    for (let i = 0; i < 6; i++) {
      const leg = makeHousing(i);
      this.legs.push(leg);
      this.scene.add(leg);
      const cable = new ServiceCable(harnessLength(g), i);
      this.cables.push(cable);
      this.scene.add(cable);
      const arrow = new T.ArrowHelper(v(0, 0, 1), e.base[i], 0.18, 0xda6924, 0.035, 0.015);
      for (const part of [arrow.line, arrow.cone]) {
        part.renderOrder = 8;
        Object.assign(part.material, {
          depthTest: false,
          depthWrite: false,
          transparent: true,
          opacity: 0.96,
          toneMapped: false,
        });
      }
      this.forceArrows.push(arrow);
      this.scene.add(arrow);
    }
    this.measure.clearTrace();
    this.workspace.visible = false;
    this.setXray(this.xray);
  }
  update(s: VisualState) {
    this.lastState = s;
    if ((s.fixtureId ?? "manual") !== this.application)
      this.setApplication(s.fixtureId ?? "manual");
    if (this.launchConfig) this.updateLaunchPreview();
    if (this.geometryKey !== geomKey(s.geometry)) this.rebuild(s.geometry);
    const movingSpecimen = this.fixture?.getObjectByName("moving-specimen");
    if (movingSpecimen) movingSpecimen.position.x = s.specimenDisplacement ?? 0;
    this.base.position.set(s.basePose[0], s.basePose[1], s.basePose[2]);
    this.base.quaternion.copy(quaternion(s.basePose));
    this.stage.root.position.copy(this.base.position);
    this.stage.root.quaternion.copy(this.base.quaternion);
    this.workspace.visible =
      (this.showWorkspace || this.measure.mode === "reach") && !this.exploded;
    if (this.workspace.visible) {
      if (!this.workspace.children.length) this.workspace.add(reachWire(s.geometry));
      this.workspace.position.copy(this.base.position);
      this.workspace.quaternion.copy(this.base.quaternion);
    }
    this.measure.update(s, this.exploded);
    this.top.position.set(s.pose[0], s.pose[1], s.pose[2] + (this.exploded ? 0.22 : 0));
    this.top.quaternion.copy(quaternion(s.pose));
    if (!this.dragging) {
      this.ghost.position.set(s.target[0], s.target[1], s.target[2]);
      this.ghost.quaternion.copy(quaternion(s.target));
    }
    this.ghost.visible = this.transform.enabled;
    const e = endpoints(s.pose, s.geometry, s.basePose);
    const dimensions = actuatorDimensions(s.geometry.maxLength);
    this.legs.forEach((leg, i) => {
      const frame = s.legFrames?.[i],
        base = frame ? v(frame.base.x, frame.base.y, frame.base.z) : e.base[i];
      const top = frame ? v(frame.top.x, frame.top.y, frame.top.z) : e.top[i];
      const mount = this.mounts[i];
      const dir = positionActuator(
        leg,
        base,
        top,
        mount.neutral,
        this.base.quaternion,
        dimensions.rod,
      );
      if (this.exploded) leg.position.addScaledVector(base, 0.22);
      const plug = mount.cableSocket.clone();
      const exit = motorOutlet(leg, dimensions.barrel);
      this.cables[i].updateAnchors(
        exit,
        plug.applyQuaternion(this.base.quaternion).add(this.base.position),
        v(0, 0, 1).applyQuaternion(leg.quaternion),
        v(0, 0, 1).applyQuaternion(this.base.quaternion),
      );
      this.cables[i].visible = !this.exploded;
      const force = s.actuators[i]?.force || 0;
      const ratio = T.MathUtils.clamp(Math.abs(force) / s.geometry.maxForce, 0, 1);
      const heat = (this.heat || this.measure.mode === "stress") && !this.exploded;
      const glow = this.tint;
      if (heat) {
        // Logarithmic scale gives the small forces near rest a readable range.
        const u = Math.log1p(99 * ratio) / Math.log(100);
        if (u < 0.54) glow.setRGB(0.01 + 0.14 * u, 0.12 + 0.86 * u, 0.48 - 0.45 * u);
        else if (u < 0.8)
          glow.setRGB(0.09 + (u - 0.54) * 3.8, 0.58 - (u - 0.54) * 0.87, 0.23 - (u - 0.54) * 0.8);
        else glow.setRGB(1.08, 0.36 - (u - 0.8) * 1.65, 0.017);
      } else if (
        i === this.selected ||
        (i === this.measure.index && ["joint", "solve", "force"].includes(this.measure.mode))
      )
        glow.setHex(0xa4450e);
      else glow.setHex(0);
      const sleeve = leg.sleeve.getObjectByName("alloys") as T.Mesh<
        T.BufferGeometry,
        T.MeshStandardMaterial
      >;
      sleeve.material.emissive.copy(glow);
      const arrow = this.forceArrows[i];
      arrow.visible =
        (this.showForces || this.measure.mode === "force") &&
        !this.exploded &&
        Math.abs(force) > 0.01;
      if (arrow.visible) {
        const size = 0.053 + 0.24 * Math.sqrt(ratio);
        const signed = this.signedAxis.copy(dir).multiplyScalar(Math.sign(force));
        arrow.setColor(this.tint.setHex(force > 0 ? 0x5affd2 : 0xff9251));
        arrow.position
          .copy(base)
          .lerp(top, 0.53)
          .addScaledVector(signed, -0.5 * size);
        arrow.position.addScaledVector(v().subVectors(base, this.base.position).normalize(), 0.058);
        arrow.setDirection(signed);
        arrow.setLength(size, 0.024, 0.019);
      }
    });
    const ids = new Set(s.objects.map((o) => o.id));
    for (const [id, m] of this.balls)
      if (!ids.has(id)) {
        this.scene.remove(m);
        this.balls.delete(id);
      }
    for (const o of s.objects) {
      let mesh = this.balls.get(o.id);
      if (!mesh || mesh.userData.kind !== o.type) {
        if (mesh) this.scene.remove(mesh);
        mesh = this.pieces.piece(isTestBody(o.type) ? o.type : "ball");
        mesh.userData.bodyId = o.id;
        this.balls.set(o.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(o.position.x, o.position.y, o.position.z);
      mesh.quaternion.set(o.rotation.x, o.rotation.y, o.rotation.z, o.rotation.w);
    }
    this.trail.plot(s.time ?? 0, s.tracks, s.impacts);
    const circle =
      s.circle ??
      (s.ballAim?.kind === "circle" ? { radius: s.ballAim.radius, target: s.ballAim } : undefined);
    this.circleGroup.visible = !!circle && !this.exploded;
    if (circle) {
      this.circleGroup.position.set(s.pose[0], s.pose[1], s.pose[2]);
      this.circleGroup.quaternion.copy(quaternion(s.pose));
      this.circleGuide.scale.setScalar(circle.radius);
      this.circleGuide.position.z = 0.025;
      this.circleGuide.computeLineDistances();
      this.circleMarker.position.set(circle.target.x, circle.target.y, 0.026);
    }
    this.updatePlayScene(s);
  }
  updatePlayScene(s: VisualState) {
    this.gameGroup.visible = !!s.gameTarget && !s.maze && !this.exploded;
    this.gameGroup.position.set(s.pose[0], s.pose[1], s.pose[2]);
    this.gameGroup.quaternion.copy(quaternion(s.pose));
    if (s.gameTarget) this.reticle.sync(s.gameTarget, s.time ?? 0, s.gameTarget.dwell ?? 0);
    this.top.visible = !s.maze || this.exploded;
    this.mazeGroup.visible = !!s.maze && !this.exploded;
    this.mazeGroup.position.set(s.pose[0], s.pose[1], s.pose[2]);
    this.mazeGroup.quaternion.copy(quaternion(s.pose));
    if ((s.maze?.id ?? "") !== this.mazeId) {
      this.mazeId = s.maze?.id ?? "";
      this.clear(this.mazeGroup);
      this.mazeDeck = s.maze ? new MazeDeck(s.maze, s.geometry, this.mazeGroup) : undefined;
    }
    this.mazeDeck?.update(s.checkpoint ?? 0, s.time ?? 0, s.gateOffsets ?? []);
    const recorded = s.ballAim?.kind === "path" ? s.ballAim : undefined;
    const line =
      this.draftPath ??
      s.path?.points ??
      recorded?.points ??
      (s.playback || s.ballAim ? null : this.previewPath);
    this.pathGroup.visible = !!line && !this.exploded && !s.maze;
    this.pathGroup.position.set(s.pose[0], s.pose[1], s.pose[2]);
    this.pathGroup.quaternion.copy(quaternion(s.pose));
    if (line) this.guide.plot(line, !!this.draftPath, s.time ?? 0);
    const target = this.draftPath?.at(-1) ?? s.path?.target ?? recorded;
    this.pathMarker.visible = !!target;
    if (target) this.pathMarker.position.set(target.x, target.y, 0.027);
    const b = s.ballVector;
    this.vectorGroup.visible = !!b && !b.lost && this.showBallVectors && !this.exploded;
    this.vectorGroup.position.set(s.pose[0], s.pose[1], s.pose[2]);
    this.vectorGroup.quaternion.copy(quaternion(s.pose));
    if (b) {
      const arrows: [
        [T.ArrowHelper, number, number, number],
        [T.ArrowHelper, number, number, number],
        [T.ArrowHelper, number, number, number],
      ] = [
        [this.velocityArrow, b.vx, b.vy, 0.7],
        [this.accelerationArrow, b.ax, b.ay, 0.14],
        [this.targetArrow, b.reference.x - b.x, b.reference.y - b.y, 1],
      ];
      arrows.forEach(([arrow, x, y, scale]) => {
        const length = Math.hypot(x, y);
        arrow.visible = length > 0.003;
        arrow.position.set(b.x, b.y, b.z + 0.012);
        if (length) {
          arrow.setDirection(v(x / length, y / length, 0));
          arrow.setLength(Math.min(0.16, Math.max(0.012, length * scale)), 0.012, 0.006);
        }
      });
    }
  }
  projectAnchor(part: "plate" | "actuator" | "base") {
    let point: T.Vector3;
    if (part === "plate") {
      // The +30° threaded inspection port in makePlates.
      const radius = (this.geometry.topRadius + 0.043) * 0.82;
      point = this.top.localToWorld(v(radius * Math.cos(Math.PI / 6), radius * 0.5, 0.0225));
    } else if (part === "base")
      point = this.base.localToWorld(v(this.geometry.baseRadius * 0.79, 0, 0.028));
    else point = this.legs[3].localToWorld(v(0, 0.21, 0));
    point.project(this.camera);
    return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
  }
  setApplication(id: string) {
    if (id === this.application) return;
    this.application = id;
    this.budget.reset(performance.now());
    if (this.fixture) {
      this.clear(this.fixture);
      this.top.remove(this.fixture);
    }
    this.fixture = makeFixture(id);
    const bounds = new T.Box3().setFromObject(this.fixture);
    const newHeight = bounds.isEmpty() ? 0 : Math.max(0, bounds.max.z - 0.055);
    this.adjustFraming(this.fixtureHeight, newHeight);
    this.fixtureHeight = newHeight;
    this.top.add(this.fixture);
    this.paintPanel = mountPanel(this.application, this.fixture);
    this.setXray(this.xray);
    if (this.cameraPreset === "payload" && !this.productionGate)
      this.preset(id === "manual" ? "orbit" : "payload");
  }
  setLaunchPreview(config: LaunchSettings | null, clearance = 0.02) {
    this.launchConfig = config;
    this.launchClearance = clearance;
    this.landingEstimate = null;
    this.launchMarker.scale.setScalar(clearance / 0.02);
    this.launchGroup.visible = !!config;
    if (!config) this.landingMarker.visible = false;
    if (config) this.updateLaunchPreview();
  }
  updateLaunchPreview() {
    if (!this.launchConfig || !this.lastState) return;
    const state = this.lastState,
      pose = state.pose,
      c = this.launchConfig;
    const q = quaternion(pose),
      origin = v(pose[0], pose[1], pose[2]);
    const flight = estimateFlight(
      c,
      v(0, 0, -(state.gravity ?? 9.81)).applyQuaternion(q.clone().invert()),
      this.launchClearance,
    );
    const end = Math.min(flight.hit, 2),
      p = v();
    const attr = this.launchLine.geometry.getAttribute("position") as T.BufferAttribute;
    for (let i = 0; i < 80; i++) {
      p.copy(flight.at((end * i) / 79))
        .applyQuaternion(q)
        .add(origin);
      if (i === 0) this.launchMarker.position.copy(p);
      attr.setXYZ(i, p.x, p.y, p.z);
    }
    attr.needsUpdate = true;
    this.launchLine.frustumCulled = false;
    this.launchLine.computeLineDistances();
    const spot = flight.spot;
    this.landingEstimate =
      spot && flight.hit <= 2 ? { x: spot.x, y: spot.y, duration: flight.hit } : null;
    this.landingMarker.visible = !!this.landingEstimate && this.launchGroup.visible;
    if (this.landingEstimate) {
      const { x, y } = this.landingEstimate;
      this.landingMarker.position.copy(v(x, y, 0.025).applyQuaternion(q).add(origin));
      this.landingMarker.quaternion.copy(q);
      this.landingMarker.scale.setScalar(this.launchClearance / 0.02);
      this.landingMarker.material.color.setHex(
        Math.hypot(x, y) < this.geometry.topRadius * 0.88 ? 0xffb455 : 0xff574c,
      );
    }
  }
  setXray(on: boolean) {
    this.xray = on;
    for (const g of [this.base, this.top, ...this.legs.map((leg) => leg.sleeve)])
      g.traverse((o) => {
        if (o instanceof T.Mesh) {
          const m = o.material as T.MeshStandardMaterial;
          m.transparent = on;
          m.opacity = on ? 0.25 : 1;
          m.depthWrite = !on;
        }
      });
  }
  setManipulator(mode: string) {
    this.transform.detach();
    this.transform.enabled = mode !== "off";
    if (mode !== "off") {
      this.transform.attach(this.ghost);
      this.transform.setMode(mode === "rotate" ? "rotate" : "translate");
    }
    this.ghost.visible = mode !== "off";
  }
  get inspectingMount() {
    return this.cameraPreset === "joint";
  }
  inspectMount(index: number) {
    if (!this.lastState || this.exploded) return;
    this.cinematic = false;
    this.cameraPreset = "joint";
    this.measure.index = index;
    const { a, b } = readMount(this.lastState, index);
    const along = a.clone().lerp(b, 0.46);
    const away = a.clone().sub(this.base.position);
    away.z = 0;
    away.normalize().applyAxisAngle(v(0, 0, 1), index % 2 === 0 ? -0.34 : 0.34);
    const eye = along
      .clone()
      .addScaledVector(away, 0.997)
      .add(v(0, 0, 0.145));
    this.cameraMove.start({ eye, aim: along });
  }
  private payloadTarget(out: T.Vector3) {
    return localTarget(this.application, this.lastState?.specimenDisplacement ?? 0, out)
      .applyQuaternion(this.top.quaternion)
      .add(this.top.position);
  }
  preset(name: string) {
    if (name === "payload" && !payloadView(this.application)) name = "orbit";
    this.cameraPreset = name;
    if (name === "payload") {
      this.cinematic = false;
      const aim = this.payloadTarget(this.payloadAnchor).clone();
      this.cameraMove.start({ aim, eye: trackingEye(this.application, aim) }, 720);
      return;
    }
    this.cinematic = name === "cinematic";
    const presets: Record<string, number[]> = {
      orbit: [0.94, -1.35, 0.93],
      front: [0, -1.9, 0.45],
      side: [1.9, 0, 0.45],
      top: [0, -0.001, 2.1],
      board: [0, -0.0005, 1.32],
      track: [0, -0.0005, 1.603],
      iso: [1.2, -1.2, 1.3],
      actuator: [0.58, -0.63, 0.4],
      ball: [0, -0.4, 1.15],
      cinematic: [1.2, -1.4, 0.8],
    };
    const p = presets[name] || presets.orbit;
    const aim = v(
      0,
      0,
      (["ball", "board", "track"].includes(name) ? 0.48 : 0.157) + (this.exploded ? 0.11 : 0),
    );
    const eye = v(p[0], p[1], p[2] + (this.exploded ? 0.11 : 0));
    if (["orbit", "front", "side", "iso", "cinematic"].includes(name)) {
      eye.sub(aim).multiplyScalar(1 + this.fixtureHeight);
      aim.z += 0.4 * this.fixtureHeight;
      eye.add(aim);
    }
    this.cameraMove.start({ aim, eye });
  }
  private adjustFraming(previous: number, current: number) {
    this.cameraMove.cancel();
    if (!["orbit", "front", "side", "iso", "cinematic"].includes(this.cameraPreset)) return;
    const target = this.controls.target;
    this.camera.position.sub(target).multiplyScalar((1 + current) / (1 + previous));
    target.z += (current - previous) * 0.4;
    this.camera.position.add(target);
  }
  pointerDown = (e: PointerEvent) => {
    this.activePointers.add(e.pointerId);
    this.pickStart =
      this.activePointers.size === 1 &&
      e.isPrimary &&
      e.button === 0 &&
      !this.throwing &&
      !this.dragging
        ? { id: e.pointerId, x: e.clientX, y: e.clientY }
        : null;
    if (this.throwing) {
      if (!e.isPrimary || e.button !== 0 || this.throwPointer !== null) return;
      const point = this.localPointer(e);
      if (!point || Math.hypot(point.x, point.y) > 0.23) return;
      e.preventDefault();
      this.throwPoint = point;
      this.throwPointer = e.pointerId;
      this.renderer.domElement.setPointerCapture(e.pointerId);
      this.throwStart = { x: e.clientX, y: e.clientY };
      this.controls.enabled = false;
      this.pointerMove(e);
    }
  };
  localPointer(
    e: { clientX: number; clientY: number },
    surface: Element = this.renderer.domElement,
  ) {
    if (!this.lastState) return null;
    const r = surface.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        (-(e.clientY - r.top) / r.height) * 2 + 1,
      ),
      this.camera,
    );
    const pose = this.lastState.pose,
      q = quaternion(pose),
      origin = v(pose[0], pose[1], pose[2]),
      plane = new T.Plane().setFromNormalAndCoplanarPoint(
        v(0, 0, 1).applyQuaternion(q),
        v(0, 0, 0.022).applyQuaternion(q).add(origin),
      );
    const hit = ray.ray.intersectPlane(plane, v());
    return hit ? hit.sub(origin).applyQuaternion(q.invert()) : null;
  }
  castAt(
    origin: { x: number; y: number },
    start: { x: number; y: number },
    e: { clientX: number; clientY: number },
    surface: Element = this.renderer.domElement,
    playHeight?: number,
  ) {
    const first = this.localPointer({ clientX: start.x, clientY: start.y }, surface);
    const last = this.localPointer(e, surface);
    if (!first || !last) return;
    return pointerCast(
      origin,
      first,
      last,
      Math.hypot(e.clientX - start.x, e.clientY - start.y),
      playHeight,
    );
  }
  pointerMove = (e: PointerEvent) => {
    const pick = this.pickStart;
    if (pick && pick.id === e.pointerId && Math.hypot(e.clientX - pick.x, e.clientY - pick.y) > 5)
      this.pickStart = null;
    if (!this.throwPoint || this.throwPointer !== e.pointerId) return;
    if (!this.throwStart) return;
    const shot = this.castAt(this.throwPoint, this.throwStart, e);
    if (!shot) return;
    const { speed } = shot;
    this.setLaunchPreview(shot);
    this.onThrowPreview?.({
      x: this.throwPoint.x,
      y: this.throwPoint.y,
      speed,
    });
  };
  cancelThrow = () => {
    this.throwStart = null;
    this.throwPoint = null;
    this.throwPointer = null;
    this.throwing = false;
    this.controls.enabled = true;
    this.setLaunchPreview(null);
    this.landingMarker.visible = false;
    this.onThrowPreview?.(null);
  };
  pointerCancel = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    this.pickStart = null;
    if (e.pointerId === this.throwPointer) this.cancelThrow();
  };
  pointerUp = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    const pick = this.pickStart;
    this.pickStart = null;
    if (this.throwStart) {
      if (e.pointerId !== this.throwPointer) return;
      const config = this.throwPoint && this.castAt(this.throwPoint, this.throwStart, e);
      if (config) {
        const velocity = launchVelocity(config);
        this.onThrow?.(config.x, config.y, velocity.x, velocity.y);
      }
      if (this.renderer.domElement.hasPointerCapture(e.pointerId))
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      this.cancelThrow();
      return;
    }
    if (
      this.dragging ||
      !pick ||
      pick.id !== e.pointerId ||
      Math.hypot(e.clientX - pick.x, e.clientY - pick.y) > 5
    )
      return;
    const r = this.container.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        (-(e.clientY - r.top) / r.height) * 2 + 1,
      ),
      this.camera,
    );
    if (!this.controls.enabled || this.productionGate) return;
    const hit = ray.intersectObjects(this.legs, true)[0];
    if (this.fixture && this.onPayloadPick && this.application !== "manual") {
      const objectHit = ray.intersectObject(this.fixture, true)[0];
      if (objectHit && (!hit || objectHit.distance < hit.distance)) {
        this.onPayloadPick(this.cameraPreset === "payload" ? "orbit" : "payload");
        return;
      }
    }
    if (hit) {
      let o: T.Object3D | null = hit.object;
      while (o && o.userData.actuator === undefined) o = o.parent;
      if (o) this.onSelect?.(o.userData.actuator);
    }
  };
  setRenderingActive(active: boolean) {
    if (this.disposed || this.renderingActive === active) return;
    this.renderingActive = active;
    if (active) this.budget.reset(performance.now());
  }
  /** Present in the simulation owner's animation callback. The rig and
   * world now consume the very same tick, including direct manipulation.
   * An independent rAF here used to present the preceding rig state. */
  present(t: number) {
    if (
      this.disposed ||
      !this.renderingActive ||
      this.recovery.blocked ||
      this.renderer.getContext().isContextLost()
    )
      return;
    if (!this.viewportDpr && !this.productionGate) {
      this.fitViewport();
      if (!this.viewportDpr) return;
    }
    if (this.backgroundFrameMs && this.frame > 0) {
      if (t - this.lastBackdropFrame < this.backgroundFrameMs) return;
      this.lastBackdropFrame = t;
    }
    if (!this.productionGate) {
      const moving = movingWindow(this.container);
      if (moving !== this.trackingWindow) this.fitViewport();
      else if (moving) this.frameWindow(moving);
    }
    if (this.cameraPreset === "payload" && !this.productionGate) {
      this.payloadTarget(this.payloadDelta).sub(this.payloadAnchor);
      this.payloadAnchor.add(this.payloadDelta);
      this.cameraMove.follow(this.payloadDelta);
    }
    this.cameraMove.update(t, this.cinematic);
    this.onBeforeRender?.();
    this.controls.update();
    this.measure.face(this.camera);
    const adjusted = this.budget.update(t, !this.backgroundFrameMs);
    if (!this.productionGate && (adjusted || this.viewportDpr !== devicePixelRatio)) {
      const { x: w, y: h } = this.renderer.getSize(this.viewport);
      this.viewportDpr = devicePixelRatio;
      if (w && h) this.renderer.setDrawingBufferSize(w, h, this.budget.screenRatio(w, h, "rig"));
    }
    if (adjusted && this.key.shadow.mapSize.x !== this.budget.limits.shadow) {
      const shadow = this.key.shadow;
      shadow.mapSize.setScalar(this.budget.limits.shadow);
      shadow.map?.dispose();
      shadow.map = null;
      shadow.needsUpdate = true;
    }
    this.renderStill(t);
    this.onAfterRender?.(this.renderer.domElement);
    this.frame++;
  }
  /** Same color pipeline for the viewport and exported stills. */
  renderStill(t = performance.now()) {
    this.prepareLight(t);
    this.drawSensor();
  }
  printStill() {
    this.prepareLight(performance.now());
    return exposeStill(this.camera, this.renderer.domElement, this.budget.tier, () =>
      this.drawSensor(),
    );
  }
  private prepareLight(t: number) {
    const state = this.lastState;
    if (this.paintPanel && state)
      this.paintPanel(state, this.camera.position.distanceToSquared(this.top.position) < 1.21);
    // A reflection can precede the main camera. Ensure its PCF sampler
    // already has a depth texture, including after a resolution change.
    if (!this.key.shadow.map) this.renderer.shadowMap.needsUpdate = true;
    this.stage.render(
      t,
      this.camera,
      this.grid.visible,
      this.geometry.baseRadius,
      this.budget.limits.reflection,
      this.lens.available,
      this.productionGate,
    );
  }
  private drawSensor() {
    this.lens.render(
      this.scene,
      this.camera,
      this.camera.position.distanceTo(this.controls.target),
      this.budget.tier,
      this.xray,
    );
  }
  /** Print the interactive camera, including any user's orbit and view
   * offset. Snapshot pixels are copied before restoring the screen buffer,
   * so PNG compression doesn't block control or need a second WebGL scene. */
  async screenshot(): Promise<Blob | null> {
    const renderer = this.renderer;
    if (
      this.disposed ||
      this.productionGate ||
      this.recovery.blocked ||
      renderer.getContext().isContextLost()
    )
      return null;
    const w = this.container.clientWidth,
      h = this.container.clientHeight;
    if (!w || !h) return null;
    const lightweight = this.budget.tier === 0;
    const scale = Math.min(
      (lightweight ? 1280 : 1920) / Math.max(w, h),
      Math.sqrt((lightweight ? 1152000 : 2457600) / (w * h)),
    );
    const grow = scale > renderer.getPixelRatio() + 0.01;
    const buffer = renderer.getSize(new T.Vector2()),
      ratio = renderer.getPixelRatio();
    try {
      if (grow) renderer.setDrawingBufferSize(Math.round(w * scale), Math.round(h * scale), 1);
      const canvas = this.printStill();
      return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    } finally {
      if (grow) {
        renderer.setDrawingBufferSize(buffer.x, buffer.y, ratio);
        this.renderStill();
      }
    }
  }
  dispose() {
    this.disposed = true;
    this.recovery.dispose();
    this.resize.disconnect();
    this.controls.dispose();
    this.transform.dispose();
    this.renderer.domElement.removeEventListener("pointerdown", this.pointerDown);
    this.renderer.domElement.removeEventListener("pointerup", this.pointerUp);
    this.renderer.domElement.removeEventListener("pointermove", this.pointerMove);
    this.renderer.domElement.removeEventListener("pointercancel", this.pointerCancel);
    this.releaseParts(this.scene);
    this.pieces.dispose();
    this.stage.dispose();
    this.lens.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
