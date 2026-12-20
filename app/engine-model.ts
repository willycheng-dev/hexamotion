import type { Bench } from "./bench";
import type { LaunchSettings } from "../lib/launch";
import type { ObjectKind } from "../lib/simulation";

export type Instrument = "overview" | "ball" | "physics" | "inspector";
export type Drive = "pose" | "actuators" | "tasks" | "launch";
export type Dock = "inputs" | "readings" | "signal";
export interface Engine extends Bench {
  dialog: string;
  driveRequest: number;
  drive: Drive;
  setDrive: (d: Drive) => void;
  instrument: Instrument;
  setInstrument: (d: Instrument) => void;
  dock: Dock;
  setDock: (d: Dock) => void;
  index: number;
  launch: LaunchSettings;
  putLaunch: (x: LaunchSettings) => void;
  kind: ObjectKind;
  pick: (x: ObjectKind) => void;
  casting: boolean;
  cast: () => void;
  release: { x: number; y: number; speed: number } | null;
  terminal: () => void;
  commandOpen: boolean;
}
export function handsOff(b: Bench) {
  return b.sim.estop || b.sim.replaying || b.toggles.exploded || b.session.active;
}
export function selectMotor(b: Bench, i: number) {
  b.onSelect(i);
  if (b.rig.inspectingMount) b.rig.inspectMount(i);
}
export function releaseBody(b: Engine) {
  if (handsOff(b)) return;
  if (b.sim.launch(b.launch, b.kind) !== undefined) b.sim.paused = false;
  b.refresh();
}
