import { useEffect, useState } from "react";
import {
  Activity,
  Archive as Files,
  FlaskConical,
  PanelsTopLeft,
  SquareTerminal,
  Waypoints,
} from "lucide-react";
import type { Bench } from "./bench";
import { ControllerWindow, useControlLab } from "./control-lab";
import { GeometryWindow } from "./geometry";
import { LabTabs, LabWindow } from "./lab-chrome";
import { Trials } from "./lab-trials";
import { MotionCuts } from "./motion-cuts";
import { Program, startingScript } from "./lab-program";
import { Archive } from "./lab-records";
import { LabGuide } from "./lab-guide";
import { Sweep } from "./study-panels";
import { useStudy } from "./use-study";

const sections = [
  ["scenarios", "試驗", PanelsTopLeft],
  ["trajectory", "編排", Waypoints],
  ["frequency", "掃頻", Activity],
  ["script", "腳本", SquareTerminal],
  ["records", "紀錄", Files],
] as const;
type Section = (typeof sections)[number][0];
export function LabDialogs({ b, dialog, close }: { b: Bench; dialog: string; close: () => void }) {
  const [source, edit] = useState(startingScript);
  const [section, choose] = useState<Section>("scenarios");
  const open = dialog === "experiments";
  const tuning = useControlLab(dialog === "controller" && !b.sim.estop);
  const response = useStudy(open && !b.sim.estop);
  const live = open && section !== "frequency";
  const rig = b.rig;
  useEffect(() => {
    rig.backgroundFrameMs = dialog && !live && !b.filmActive ? 80 : 0;
    return () => {
      rig.backgroundFrameMs = 0;
    };
  }, [dialog, live, rig, b.filmActive]);
  if (!dialog) return null;
  if (dialog === "controller") return <ControllerWindow b={b} model={tuning} close={close} />;
  if (dialog === "geometry") return <GeometryWindow b={b} close={close} />;
  if (dialog === "help") return <LabGuide b={b} close={close} />;
  if (!open) return null;
  return (
    <LabWindow
      name="experiments"
      b={b}
      code="HX–06  /  TEST RIG"
      title="實驗室"
      icon={FlaskConical}
      close={close}
      nav={<LabTabs name="實驗室" items={sections} value={section} change={choose} />}
    >
      {section === "scenarios" ? (
        <Trials b={b} close={close} />
      ) : section === "trajectory" ? (
        <MotionCuts b={b} close={close} />
      ) : section === "frequency" ? (
        <Sweep b={b} run={response} />
      ) : section === "script" ? (
        <Program b={b} source={source} edit={edit} />
      ) : (
        <Archive b={b} />
      )}
    </LabWindow>
  );
}
