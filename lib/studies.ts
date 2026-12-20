import { DEG, HOME, type Geometry } from "./kinematics";
import type { ControllerSettings, ControllerKind } from "./controllers";
import { Simulation, DT } from "./simulation";
import type { Signal } from "./signals";

export const families: ControllerKind[] = ["PID", "Cascaded PID", "LQR", "MPC", "Adaptive"];
export const studyColors = ["#68e8cf", "#ff9e65", "#88b8ff", "#f3d578", "#d7a2f9"];
export const frequencies = [0.1, 0.2, 0.4, 0.7, 1, 1.5, 2] as const;
export interface StudySetup {
  geometry: Geometry;
  control: ControllerSettings;
  dynamic: boolean;
  friction: number;
  restitution: number;
  offset: number;
  gravity: number;
  ballMass: number;
  drag: number;
  rolling: number;
}
export function studySetup(s: Simulation): StudySetup {
  return {
    geometry: { ...s.geometry },
    dynamic: s.dynamic,
    control: { ...s.control },
    friction: s.friction,
    restitution: s.restitution,
    gravity: s.gravity,
    offset: s.payloadOffset,
    ballMass: s.ballMass,
    drag: s.airDrag,
    rolling: s.rollingDamping,
  };
}
export type PerformanceStudy = {
  type: "family" | "pair";
  setup: StudySetup;
  reference?: ControllerSettings;
};
export type SweepStudy = { type: "sweep"; setup: StudySetup };
export type Study = PerformanceStudy | SweepStudy;
export type Trial = {
  label: string;
  settings: ControllerSettings;
  settled: number | null;
  residual: number;
  rms: number;
  peakError: number;
  tilt: number;
  energy: number;
  lost: boolean;
  finished: boolean;
  duration: number;
  series: {
    t: number;
    x: number;
    y: number;
    error: number;
    tilt: number;
    work: number;
    speed: number;
  }[];
};
export type Tone = {
  frequency: number;
  gain: number;
  phase: number;
  duration: number;
  valid: boolean;
};
export type Update =
  | { type: "progress"; progress: number }
  | { type: "trial"; value: Trial }
  | { type: "tone"; value: Tone }
  | { type: "error"; message: string }
  | { type: "done" };
export const sampleDuration = 14;
export function plans(study: PerformanceStudy): { label: string; settings: ControllerSettings }[] {
  const c = study.setup.control;
  if (study.type === "pair" && study.reference)
    return [
      { label: "A · " + study.reference.kind, settings: { ...study.reference } },
      { label: "B · " + c.kind, settings: { ...c } },
    ];
  return families.map((kind) => ({ label: kind, settings: { ...c, kind } }));
}
async function model(setup: StudySetup, settings: ControllerSettings) {
  const sim = await Simulation.create();
  Object.assign(sim, {
    geometry: { ...setup.geometry },
    dynamic: setup.dynamic,
    control: { ...settings },
    friction: setup.friction,
    restitution: setup.restitution,
    gravity: setup.gravity,
    payloadOffset: setup.offset,
    airDrag: setup.drag,
    rollingDamping: setup.rolling,
    ballMass: setup.ballMass,
    seed: 137,
  });
  sim.initialize();
  return sim;
}

/** Each candidate uses the same measured release, source of noise, body,
 * payload, servo model and fixed dt. The live experiment is not touched. */
export async function runStudy(
  study: Study,
  send: (u: Update) => void,
  signal?: AbortSignal,
  cooperative = false,
) {
  const progress = async (v: number) => {
    signal?.throwIfAborted();
    send({ type: "progress", progress: v });
    if (cooperative) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    signal?.throwIfAborted();
  };
  if (study.type !== "sweep") {
    const candidates = plans(study);
    for (const [j, e] of candidates.entries()) {
      const s = await model(study.setup, e.settings);
      try {
        const series: Trial["series"] = [];
        s.spawn("ball", 0.1, -0.065, 0.08, 0.025, 0.015);
        s.setAuto(true);
        let lost = false;
        const total = sampleDuration / DT;
        for (let i = 0; i < total; i++) {
          if (i % 96 === 0) await progress((j + i / total) / candidates.length);
          s.tick();
          const b = s.ball;
          if (i % 8 === 7)
            series.push({
              t: s.time,
              x: (b?.x ?? NaN) * 1000,
              y: (b?.y ?? NaN) * 1000,
              error: (b?.error ?? 0) * 1000,
              tilt: Math.hypot(s.pose[3], s.pose[4]) / DEG,
              work: s.energy,
              speed: b?.speed ?? 0,
            });
          lost = !!b?.lost;
          if (lost || s.paused || s.estop) break;
        }
        send({
          type: "trial",
          value: {
            ...e,
            series,
            settled: s.settled,
            residual: (s.ball?.error ?? 0) * 1000,
            rms: Math.sqrt(s.rmsSum / Math.max(1, s.rmsCount)) * 1000,
            peakError: s.maxError * 1000,
            tilt: s.peakTilt / DEG,
            energy: s.energy,
            lost,
            duration: s.time,
            finished: s.count === total && !lost,
          },
        });
      } finally {
        s.dispose();
      }
    }
  } else {
    // Pitch command, not a ball-feedback test. Compute the complex ratio
    // from a full number of periods, using only the settled end of each run.
    for (const [j, frequency] of frequencies.entries()) {
      const s = await model(study.setup, study.setup.control);
      try {
        const amplitude = Math.min(2 * DEG, s.geometry.tiltLimit),
          omega = 2 * Math.PI * frequency;
        const warm = Math.max(4, 2 / frequency);
        const periods = Math.max(1, Math.ceil(4 * frequency));
        const total = Math.round((warm + periods / frequency) / DT);
        let sr = 0,
          cr = 0,
          si = 0,
          ci = 0,
          n = 0;
        for (let i = 0; i < total; i++) {
          if (i % 144 === 0) await progress((j + i / total) / frequencies.length);
          const t = i * DT,
            sn = Math.sin(omega * t),
            cs = Math.cos(omega * t);
          s.target = [...HOME];
          s.target[4] = amplitude * sn;
          s.tick();
          if (s.paused || s.estop) break;
          if (t >= warm) {
            sr += s.pose[4] * sn;
            cr += s.pose[4] * cs;
            si += amplitude * sn * sn;
            ci += amplitude * sn * cs;
            n++;
          }
        }
        const valid = n > 0 && s.count === total;
        const gain = valid
          ? 20 * Math.log10(Math.max(1e-9, Math.hypot(sr, cr) / Math.hypot(si, ci)))
          : NaN;
        const phase = valid ? Math.atan2(cr * si - sr * ci, sr * si + cr * ci) / DEG : NaN;
        send({ type: "tone", value: { frequency, gain, phase, valid, duration: s.time } });
      } finally {
        s.dispose();
      }
    }
  }
  send({ type: "done" });
}
export type ComparisonMetric = "error" | "tilt" | "work" | "speed";
export function trialSignal(trials: Trial[], m: ComparisonMetric): Signal {
  const [name, unit] = {
    error: ["距離誤差", "mm"],
    tilt: ["傾角", "°"],
    work: ["機械功", "J"],
    speed: ["球速", "m/s"],
  }[m];
  const longest = trials.reduce<Trial["series"]>(
    (a, t) => (t.series.length > a.length ? t.series : a),
    [],
  );
  return {
    key: name,
    unit,
    xUnit: "s",
    color: studyColors,
    names: trials.map((t) => t.label),
    samples: longest.map((r, i) => ({
      t: r.t,
      values: trials.map((v) => v.series[i]?.[m] ?? NaN),
    })),
    minimumSpan: 0.01,
    zero: true,
  };
}
export function sweepSignal(rows: Tone[], m: "gain" | "phase"): Signal {
  const title = m === "gain" ? "增益" : "相位";
  return {
    key: title,
    unit: m === "gain" ? "dB" : "°",
    xUnit: "Hz",
    color: [m === "gain" ? studyColors[0] : studyColors[1]],
    names: [title],
    samples: rows.map((row) => ({ t: row.frequency, values: [row[m]] })),
    minimumSpan: 0.1,
  };
}
