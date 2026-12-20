import type { PerspectiveCamera, Scene } from "three";
export const worldIds = [
  "flight",
  "driving",
  "marine",
  "seismic",
  "optics",
  "docking",
  "rail",
  "cinema",
  "camera",
  "balance",
  "machining",
  "vibration",
  "photonics",
] as const;
export type WorldId = (typeof worldIds)[number];
export function isWorld(id: string): id is WorldId {
  return worldIds.some((v) => id === v);
}
export const floorChannels = [
  "floor1",
  "floor2",
  "floor3",
  "floor4",
  "floor5",
  "floor6",
  "floor7",
  "floor8",
  "floor9",
] as const;
/** Angles are radians, distances metres and time is the fixed-step simulation clock. */
export interface WorldFrame extends Record<(typeof floorChannels)[number], number> {
  /** A second pendulum follows the L05 ceiling in the shear-building view. */
  // Relative deflection of the crown and street fixtures, in metres.
  crownX: number;
  crownZ: number;
  postX: number;
  postZ: number;
  vanX: number;
  vanZ: number;
  wagonX: number;
  wagonZ: number;
  braceLamp: number;
  braceDepth: number;
  t: number;
  x: number;
  y: number;
  roll: number;
  pitch: number;
  yaw: number;
  baseRoll: number;
  basePitch: number;
  baseHeave: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  deckX: number;
  deckY: number;
  deckZ: number;
  deckRoll: number;
  deckPitch: number;
  deckYaw: number;
  specimen: number;
  /** Swing relative to a slab (lamp) or a carriage (handhold), radians. */
  pendant: number;
  pendantDepth: number;
  swayX: number;
  swayZ: number;
  copX: number;
  copZ: number;
  distance: number;
  speed: number;
  heading: number;
  steering: number;
  groundX: number;
  groundZ: number;
  altitude: number;
  aileron: number;
  elevator: number;
  course: number;
  longitudinal: number;
  lateral: number;
  suspensionRoll: number;
  suspensionPitch: number;
  suspensionHeave: number;
  axleTurn: number;
  waveHeight: number;
  waveDirection: number;
  /** Application metric in its displayed units. Planar channels retain their instrument units. */
  metric: number;
  planeX: number;
  planeY: number;
  planeSpan: number;
  phase: number;
  frequency: number;
  damping: number;
  feed: number;
  radius: number;
}
export const newWorldFrame = (): WorldFrame => ({
  t: 0,
  x: 0,
  y: 0,
  roll: 0,
  pitch: 0,
  yaw: 0,
  baseRoll: 0,
  basePitch: 0,
  baseHeave: 0,
  targetX: 0,
  targetY: 0,
  targetZ: 0,
  deckX: 0,
  deckY: 0,
  deckZ: 0,
  deckRoll: 0,
  deckPitch: 0,
  deckYaw: 0,
  specimen: 0,
  floor1: 0,
  floor2: 0,
  floor3: 0,
  floor4: 0,
  floor5: 0,
  floor6: 0,
  floor7: 0,
  floor8: 0,
  floor9: 0,
  braceLamp: 0,
  braceDepth: 0,
  crownX: 0,
  crownZ: 0,
  postX: 0,
  postZ: 0,
  vanX: 0,
  vanZ: 0,
  wagonX: 0,
  wagonZ: 0,
  pendant: 0,
  pendantDepth: 0,
  swayX: 0,
  swayZ: 0,
  copX: 0,
  copZ: 0,
  distance: 0,
  speed: 0,
  heading: 0,
  steering: 0,
  groundX: 3300,
  groundZ: 1000,
  altitude: 5500,
  aileron: 0,
  elevator: 0,
  course: 0,
  longitudinal: 0,
  lateral: 0,
  suspensionRoll: 0,
  suspensionPitch: 0,
  suspensionHeave: 0,
  axleTurn: 0,
  waveHeight: 0.6,
  waveDirection: 0.6,
  metric: 0,
  planeX: 0,
  planeY: 0,
  planeSpan: 0,
  phase: 0,
  frequency: 0,
  damping: 0,
  feed: 0,
  radius: 0,
});
export type ViewOptions = {
  camera: number;
  variant: number;
  tier: number;
  height?: number;
  instant?: boolean;
};
export const defaultView: ViewOptions = { camera: 0, variant: 0, tier: 2 };
export interface Optics {
  // Distances in scene coordinates. Glare is only emitted by HDR radiance.
  focus?: number;
  aperture?: number;
  motion?: number;
  bloom?: number;
  exposure?: number;
  saturation?: number;
  warmth?: number;
  contrast?: number;
  precipitation?: number;
  occlusion?: number;
  contact?: number;
  vignette?: number;
  light?: import("three").Vector3 | null;
  flare?: number;
  split?: number;
  wiper?: { glass: import("three").Object3D; phase: number; span: number; rate: number };
  heat?: Array<{ nozzle: import("three").Vector3; tail: import("three").Vector3; width: number }>;
}
export type WorldView = {
  sources?: import("./acoustics").Sources;
  optics?: Optics;
  projection?: () => { scene: Scene; camera: PerspectiveCamera } | null;
  beforeDraw?: (gl: import("three").WebGLRenderer, tier: number) => void;
  scene: Scene;
  camera: PerspectiveCamera;
  update: (state: WorldFrame, aspect: number, options?: ViewOptions) => void;
  dispose?: () => void;
};
