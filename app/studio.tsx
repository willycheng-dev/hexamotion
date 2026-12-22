import { RigCallouts } from "./rig-callouts";
import { BeforeSimulation } from "./use-world-gesture";
import { GraphicsNotice } from "./graphics-notice";
import { useLayoutEffect, useEffect, useRef, useState, useCallback } from "react";
import {
  Activity,
  BookOpen,
  Box,
  Camera,
  ClipboardCheck,
  CodeXml,
  CircleHelp,
  CircleStop,
  Crosshair,
  Expand,
  Hand,
  Layers3,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Scan,
  SlidersHorizontal,
  Target,
  Volume2,
  VolumeX,
  Waypoints,
  X,
  Menu,
} from "lucide-react";
import { saveBlob } from "./save-blob";
import { LabScene } from "../lib/scene";
import { allowLaunchPaint, prepareLight } from "../lib/studio-light";
import { Simulation, DT } from "../lib/simulation";
import { HOME, DEG, clamp, type Pose } from "../lib/kinematics";
import { SoundField } from "../lib/worlds/acoustics";
import { SceneSoundstage } from "../lib/scene-sound";
import { ActuatorAudio } from "../lib/actuator-audio";
import { APPLICATIONS, ApplicationSession, type ApplicationId } from "../lib/applications";
import { Flyout } from "./console-elements";
import { FocusBar, FloatingRig, LayoutSelector, LiveAxes, type StageLayout } from "./stage-focus";
import { useStageTransition } from "./stage-travel";
import { RigTools } from "./rig-tools";
import { StudioToolkit, type StudioAction } from "./studio-toolkit";
import { pulse } from "../lib/render-profile";
import { ViewMenu } from "./rig-cameras";
import { StudioRod, StudioTelemetry, Transport } from "./studio-readings";
import type { Channel } from "../lib/signals";
import type { WorldDraw, Director } from "../lib/director";
import { pairScene } from "../lib/cine-source";
import { DirectorRoom, FilmLoader, type FilmSlot } from "./film-slot";
import { WorldScreen } from "./world-screen";
import { prepareSelectedWorld } from "./world-source";
import { LoaderPlate } from "./workspace-loader";
import { launchFailure, launchPhase, revealAfterDraw, settleLaunchPreview } from "./launch-state";
import { isWorld, type WorldId } from "../lib/worlds/types";
import { ApplicationInstrument, SceneBrief } from "./application-instrument";
import { axisLabels } from "./coach-example";
import { useRigExpansion } from "./rig-expansion";
import { bindDeckPush } from "../lib/deck-gesture";
import type { Rehearsal } from "../lib/rehearsal";
import { SceneInputPanel } from "./scene-input-panel";
import { RigBar, type BarContext } from "./v9/rig-bar";
import { SwapIcon } from "./v9/swap-icon";
import { Glide } from "./v9/glide";
import { StudioGuide } from "./studio-guide";
import { GestureDisc, type Stick } from "./gesture-disc";
import { Catalog, icons, Modal, ScenarioCards } from "./scenario-panels";

import { MobileDock, useCompactViewport, type StudioDialog as Dialog } from "./mobile-navigation";
import { compactViewport } from "../lib/compact-screen";
import { locale } from "../lib/locale";
import {
  AxisScrub,
  BootMeter,
  DirectPad,
  FeedSelector,
  driveTypes,
  normalizePose,
  poseAt,
  twistAt,
  type Drive,
} from "./motion-pad";
type Engine = { sim: Simulation; scene: LabScene; apps: ApplicationSession };
const drives = driveTypes;
const openPanel = "dialog[open],.console-fly:not([data-leaving])";
const mobileTitles: Record<ApplicationId, string> = {
  manual: "Free control",
  flight: "Flight deck",
  driving: "Racing",
  marine: "Wave control",
  seismic: "Shake table",
  optics: "Telescope",
  docking: "Docking",
  rail: "Rail tilt",
  cinema: "4D cinema",
  camera: "Stabilizer",
  balance: "Balance",
  machining: "Machining",
  vibration: "Sweep test",
  photonics: "Fiber optics",
};
const nice = (v: number, n = 1) =>
  Math.abs(v) < 0.5 * Math.pow(0.1, n) ? (0).toFixed(n) : v.toFixed(n);
const statusText: Record<string, string> = {
  NOMINAL: "運作正常",
  "LIMIT APPROACH": "接近限制",
  "EMERGENCY STOP": "緊急制動",
  "E-STOP": "緊急制動",
};
function AxisMap({ scene }: { scene?: LabScene }) {
  const az = scene?.controls.getAzimuthalAngle() ?? 0.62,
    el = scene?.controls.getPolarAngle() ?? 1.15;
  const end = (a: number) => [
    30 + 20 * Math.cos(a - az),
    29 + 15 * Math.sin(a - az) * Math.cos(el),
  ];
  const tips = [end(0), end(Math.PI / 2), [30, 29 - 19 * Math.sin(el)]];
  return (
    <svg viewBox="0 0 64 54" className="axis-map" aria-label="相機座標軸">
      {tips.map(([x, y], i) => (
        <g key={i} stroke={["#ae5932", "#638065", "#447b92"][i]}>
          <path d={"M30 29L" + x + " " + y} strokeWidth="1.7" />
          <circle cx={x} cy={y} r="2" />
          <text x={x + (i === 1 ? -7 : 3)} y={y - 2} stroke="none" fill="currentColor" fontSize="8">
            {["X", "Y", "Z"][i]}
          </text>
        </g>
      ))}
    </svg>
  );
}
type StudioProps = {
  production: FilmSlot;
  stage?: import("../lib/render-profile").Stage;
  running: boolean;
  requestedScene: ApplicationId;
  dialog: Dialog;
  setDialog: (next: Dialog) => void;
  onSceneChange: (scene: ApplicationId, replace?: boolean) => void;
};
export default function Studio({
  production,
  stage: lighting = "midnight",
  running,
  requestedScene,
  dialog,
  setDialog,
  onSceneChange,
}: StudioProps) {
  const [listener] = useState(() => new SoundField());
  const [beforeSimulation] = useState(() => new Set<() => void>());
  const [showMarineIntro] = useState(
    () => locale === "en" && new URLSearchParams(window.location.search).get("intro") === "en",
  );
  const activeWorkspace = useRef(running);
  const sessionVisibility = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    activeWorkspace.current = running;
    sessionVisibility.current?.();
  }, [running]);
  const mount = useRef<HTMLDivElement>(null),
    stage = useRef<HTMLDivElement>(null),
    workspace = useRef<HTMLDivElement>(null),
    captureWorld = useRef<(() => void) | null>(null),
    drawWorld = useRef<WorldDraw | null>(null),
    callouts = useRef<(() => void) | null>(null),
    film = useRef<Director | null>(null),
    practice = useRef<Rehearsal | null>(null),
    engine = useRef<Engine | null>(null),
    visibleWorld = useRef<WorldId | null>(null),
    firstPresented = useRef(0),
    prepared = useRef<AudioContext | null>(null),
    audio = useRef<ActuatorAudio | null>(null),
    soundstage = useRef<SceneSoundstage | null>(null),
    muted = useRef(false);
  useEffect(() => {
    try {
      muted.current = localStorage.getItem("hexamotion-sound") === "muted";
    } catch {}
  }, []);
  const demo = useRef(0);
  const [libraryReady, showLibrary] = useState(() => !isWorld(requestedScene));
  const [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [, refresh] = useState(0),
    [fps, setFps] = useState(0);
  useEffect(() => {
    if (!running) return;
    if (error) {
      settleLaunchPreview(launchFailure(error), true);
      return;
    }
    if (!ready) return;
    return revealAfterDraw(
      () =>
        !!engine.current?.scene.frame &&
        (!isWorld(requestedScene) || visibleWorld.current === requestedScene),
      // The world often finishes before the rig. Wait for both surfaces
      // before spending bandwidth on other scenes and their timeline.
      () => showLibrary(true),
    );
  }, [ready, running, requestedScene, error]);
  const onFirstFrame = useCallback(() => {
    // Never charge the scene clock for texture or GPU preparation, even
    // when the loading work blocked the last animation frame.
    firstPresented.current = performance.now();
    refresh((r) => r + 1);
  }, []);
  const compact = useCompactViewport();
  const hasAudio = typeof AudioContext !== "undefined";
  const [direct, setDirect] = useState(false);
  const [drive, setDrive] = useState<Drive>("tilt"),
    [worldStick, setStick] = useState<Stick>({ x: 0, y: 0 }),
    [active, setActive] = useState<ApplicationId>("manual");
  const [sound, setSound] = useState(false),
    [camera, setCamera] = useState("orbit"),
    [xray, setXray] = useState(false),
    [exploded, setExploded] = useState(false),
    [throwing, setThrowing] = useState(false),
    [leg, setLeg] = useState(0),
    [channel, tune] = useState<Channel>("pitch"),
    [toast, setToast] = useState(""),
    [mobileNav, setMobileNav] = useState(false);
  const [bar, setBar] = useState<BarContext>("tools");
  const [layoutMode, setLayout] = useState<StageLayout>("split");
  const layout = isWorld(active) ? layoutMode : "split";
  const liveLayout = useRef(layout);
  liveLayout.current = layout;
  const [expanded, setExpanded] = useState(false);
  const { remember, advance } = useStageTransition(
    workspace,
    layout,
    running && isWorld(active) && !production.active && !expanded,
  );
  function switchLayout(next: StageLayout) {
    if (next === layout) return;
    remember();
    // The floating preview is for observation and orbiting. Never leave
    // an invisible push/throw tool or a disassembled rig capturing input.
    if (next === "immerse") {
      if (exploded) tool("explode");
      if (throwing || pushing) tool("orbit");
    }
    setExpanded(false);
    setLayout(next);
    if (next === "split") {
      requestAnimationFrame(() => {
        const btn = Array.from(
          workspace.current
            ?.closest(".studio")
            ?.querySelectorAll<HTMLElement>(".stage-choice button") ?? [],
        ).find((v) => v.offsetWidth);
        btn?.focus({ preventScroll: true });
      });
    }
  }
  const priorPause = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useRigExpansion(expanded, stage, running);
  const [pushing, setPushing] = useState(false),
    [pushLine, setPushLine] = useState<{
      x: number;
      y: number;
      ex: number;
      ey: number;
    } | null>(null);
  const tell = (m: string) => {
    setToast(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 2700);
  };
  useEffect(() => {
    let cancelled = false,
      raf = 0,
      sc: LabScene | undefined,
      s: Simulation | undefined;
    let startClock: (() => void) | undefined;
    async function init() {
      try {
        const lighting = prepareLight("softboxes");
        if (isWorld(requestedScene)) prepareSelectedWorld(requestedScene);
        launchPhase("physics");
        const painted = allowLaunchPaint();
        s = await Simulation.create();
        await Promise.all([lighting, painted]);
        if (cancelled) {
          s.dispose();
          return;
        }
        launchPhase("rig");
        sc = new LabScene(mount.current!, { deferSizing: isWorld(requestedScene) });
        const sim = s,
          scene = sc,
          apps = new ApplicationSession(s);
        engine.current = { sim, scene, apps };
        pairScene(sim, apps);
        scene.recovery.subscribe(() => {
          if (scene.recovery.blocked) {
            film.current?.brake();
            scene.cancelThrow();
            setThrowing(false);
            setPushing(false);
          }
          visibility();
          refresh((r) => r + 1);
        });
        scene.setApplication("manual");
        scene.onPayloadPick = (key) => {
          scene.preset(key);
          setCamera(key);
          pulse(8);
        };
        scene.onSelect = (i) => {
          setLeg(i);
          scene.selected = i;
          setDialog("leg");
        };
        scene.onThrow = (x, y, vx, vy) => {
          setThrowing(false);
          if (sim.estop || sim.replaying) return;
          const launched = sim.launch({
            x,
            y,
            height: 0.12,
            azimuth: Math.atan2(vy, vx) / DEG,
            elevation: 0,
            speed: Math.hypot(vx, vy),
          });
          tell(launched === undefined ? sim.message : "已投球");
        };
        scene.onPose = (p) => sim.setPose(p);
        const requested = new URLSearchParams(location.search).get("scene");
        if (requested && isWorld(requested) && apps.select(requested)) {
          scene.setApplication(requested);
          setActive(requested);
          // A deep link can make a drag the very first interaction. Prepare an
          // empty, suspended context during scene loading, before that drag.
          // No oscillators, output graph or resume until a user action.
          if (
            typeof AudioContext !== "undefined" &&
            !muted.current &&
            !audio.current &&
            activeWorkspace.current &&
            !document.hidden
          ) {
            try {
              const ctx = new AudioContext();
              prepared.current = ctx;
              void ctx.suspend().catch(() => {});
            } catch {
              /* Some browsers require construction inside the gesture. */
            }
          }
        } else if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
          try {
            if (!sessionStorage.getItem("hexamotion-inspected")) {
              sessionStorage.setItem("hexamotion-inspected", "1");
              demo.current = 1;
              sim.setPose([0, 0, 0.501, 3.5 * DEG, -3 * DEG, 3 * DEG], false, 1.05);
            }
          } catch {}
        }
        scene.update(sim.view());
        await scene.lens.prepare(scene.scene, scene.camera);
        if (cancelled) return;
        launchPhase(isWorld(requestedScene) ? "scene" : "frame");
        setReady(true);
        let last = performance.now(),
          ui = last,
          clock = last,
          frames = 0,
          acc = 0,
          lastImpact = 0;
        const loop = (now: number) => {
          raf = 0;
          if (cancelled || !activeWorkspace.current || document.hidden || scene.recovery.blocked)
            return;
          const elapsed = Math.max(
            0,
            Math.min(0.1, (now - Math.max(last, firstPresented.current)) / 1000),
          );
          last = now;
          advance(now);
          // During a drag the studio frame usually precedes the gesture's
          // scheduled callback. Sample it here to avoid drawing stale input.
          if (beforeSimulation.size) for (const sample of beforeSimulation) sample();
          const desk = film.current,
            trial = practice.current;
          const waiting = apps.current.id !== "manual" && visibleWorld.current !== apps.current.id;
          if (!waiting && !sim.paused && !desk?.locked && !trial) {
            acc += elapsed;
            while (acc >= DT) {
              apps.tick();
              sim.tick();
              acc -= DT;
            }
          } else acc = 0;
          if (!trial && demo.current === 1 && sim.time > 1.2) {
            sim.setPose([...HOME], false, 1);
            demo.current = 2;
          }
          if (demo.current === 2 && sim.time > 2.4) demo.current = 0;
          if (trial) trial.frame(elapsed);
          else {
            if (!desk) scene.update(sim.view());
            scene.present(now);
            if (!desk) {
              callouts.current?.();
              drawWorld.current?.();
            }
          }
          const sync = desk?.audioFrame;
          const quiet =
            waiting || !!trial || (desk?.muted ?? (sim.paused || sim.estop)) || document.hidden;
          const focus = desk ? "split" : liveLayout.current;
          audio.current?.update(
            sync?.state.actuators ?? sim.actuators,
            quiet,
            scene,
            focus === "immerse" ? 0.39 : focus === "study" ? 1.23 : 1,
          );
          if (audio.current?.enabled)
            soundstage.current?.update(
              apps.current.id,
              sync?.world ?? apps.world,
              quiet || visibleWorld.current !== apps.current.id,
              focus === "study" ? 0.53 : focus === "immerse" ? 1.11 : 1,
              desk?.shot ?? apps.shot,
              listener,
            );
          for (const hit of sim.impacts)
            if (hit.id > lastImpact) {
              lastImpact = hit.id;
              if (!quiet) audio.current?.impact(hit.type, hit.force, hit.x, hit.y);
            }
          frames++;
          if (now - clock >= 1000) {
            setFps(Math.round((frames * 1000) / (now - clock)));
            clock = now;
            frames = 0;
          }
          if (now - ui > 105) {
            refresh((r) => r + 1);
            ui = now;
          }
          if (!cancelled && !scene.recovery.blocked) raf = requestAnimationFrame(loop);
        };
        startClock = () => {
          last = performance.now();
          clock = last;
          frames = 0;
          acc = 0;
          raf = requestAnimationFrame(loop);
        };
        visibility();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    }
    function visibility() {
      const visible = activeWorkspace.current && !document.hidden && !sc?.recovery.blocked;
      sc?.setRenderingActive(visible);
      if (!visible) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) startClock?.();
      const a = audio.current;
      if (!a || !a.enabled || a.disposed) return;
      if (!visible) {
        soundstage.current?.quiet();
        void a.context.suspend().catch(() => {});
      } else void a.context.resume().catch(() => {});
    }
    sessionVisibility.current = visibility;
    document.addEventListener("visibilitychange", visibility);
    void init();
    return () => {
      cancelled = true;
      sessionVisibility.current = null;
      cancelAnimationFrame(raf);
      sc?.dispose();
      s?.dispose();
      document.removeEventListener("visibilitychange", visibility);
      soundstage.current?.dispose();
      soundstage.current = null;
      void audio.current?.dispose();
      audio.current = null;
      void prepared.current?.close().catch(() => {});
      prepared.current = null;
      clearTimeout(timer.current);
      engine.current = null;
    };
  }, [beforeSimulation]);
  const e = engine.current,
    s = e?.sim,
    sc = e?.scene;
  useLayoutEffect(() => {
    sc?.setStage(lighting);
  }, [sc, lighting]);
  useLayoutEffect(() => {
    if (sc) sc.backgroundFrameMs = dialog === "help" ? Infinity : dialog === "catalog" ? 40 : 0;
  }, [sc, dialog]);
  const cancelDemo = () => {
    if (!demo.current || !s) return;
    demo.current = 0;
    s.setPose([...HOME], false, 0.32);
  };
  const info = APPLICATIONS.find((a) => a.id === active)!,
    manual = active === "manual";
  useLayoutEffect(() => {
    // Controls appear after the first WebGL preparation pass. Their footprint
    // can also change without resizing the underlying canvas.
    if (ready && running && !production.active) sc?.frameControls();
  }, [sc, ready, manual, compact, expanded, running, production.active]);
  const pending = !manual && visibleWorld.current !== active;
  const busy = !ready || !!s?.estop || exploded || pending,
    stopped = !!s?.paused || !!s?.estop,
    pose = s?.pose ?? HOME;
  useEffect(() => {
    if (!sc || !s || !pushing || busy || production.active) return;
    sc.controls.enabled = false;
    const clean = bindDeckPush(sc, s, setPushLine, (j) =>
      tell("已施加 " + j.toFixed(2) + " N·s 衝量"),
    );
    return () => {
      clean();
      if (!sc.throwing) sc.controls.enabled = true;
    };
  }, [sc, s, pushing, busy, production.active]);
  useEffect(() => {
    if (
      (toast === "在台面拖出施力向量，放開即可推動平台" && !pushing) ||
      (toast === "按住台面選位置，拖曳後放開投球" && !throwing)
    )
      setToast("");
  }, [toast, pushing, throwing]);
  useLayoutEffect(() => {
    if (production.active && running && sc) {
      sc.cancelThrow();
      setPushing(false);
      setThrowing(false);
    }
  }, [production.active, running, sc]);
  const axes = drives.find((d) => d.id === drive)!.axes;
  const measured = normalizePose(pose, drive);
  // The controller can change the target without a pointer event (a stop,
  // a leg command, the startup test or automatic ball balancing). Drive the
  // manual indicators from the accepted target, never the previous gesture.
  const command = normalizePose(s?.target ?? HOME, drive);
  const stick = manual ? { x: clamp(command.x, -1, 1), y: clamp(command.y, -1, 1) } : worldStick;
  const setPose = (p: Pose) => {
    if (!s || busy) return false;
    const ok = s.followHand(p);
    if (!ok) tell("已達機構限制，請縮小手勢");
    else refresh((r) => r + 1);
    return ok;
  };
  const input = (x: number, y: number) => {
    if (!e || busy || (isWorld(active) && stopped)) return;
    if (toast === "場景輸入已置中" || toast === "六軸指令已回原點") setToast("");
    if (!manual) {
      e.apps.setInput(x, y);
      setStick({ x, y });
      return;
    }
    setPose(poseAt(e.sim.target, drive, { x, y }));
  };
  const twist = (height: number, yaw: number) => {
    if (!manual || !s || busy) return;
    const p = twistAt(s.target, height, yaw);
    setPose(p);
  };
  const home = () => {
    if (!e || busy || (isWorld(active) && stopped)) return;
    if (!manual) e.apps.setInput(0, 0);
    else e.sim.home();
    setStick({ x: 0, y: 0 });
    tell(manual ? "六軸指令已回原點" : "場景輸入已置中");
  };
  const changeDrive = (next: Drive) => {
    setDrive(next);
  };
  const select = (id: ApplicationId, userAction = true) => {
    if (!e) return;
    if (s?.estop) {
      if (!userAction) onSceneChange(active, true);
      tell("請先解除制動再切換場景");
      return;
    }
    if (exploded) {
      e.scene.exploded = false;
      e.sim.paused = priorPause.current;
      setExploded(false);
    }
    e.scene.cancelThrow();
    setPushing(false);
    setDirect(false);
    setThrowing(false);
    demo.current = 0;
    if (!e.apps.select(id)) return;
    if (isWorld(id)) prepareSelectedWorld(id);
    clearTimeout(timer.current);
    setToast("");
    e.scene.setApplication(id);
    if (id === "manual" && camera === "payload") setCamera("orbit");
    if (id !== "manual" && userAction) enableSceneSound();
    setActive(id);
    setStick({ x: 0, y: 0 });
    setDrive("tilt");
    if (userAction) onSceneChange(id);
    setMobileNav(false);
    if (id === "manual") {
      e.sim.home();
      setLayout("split");
    }
    if (layout !== "split" && id !== "manual") return;
    if (!userAction || matchMedia(compactViewport).matches) return;
    requestAnimationFrame(() => {
      const b = workspace.current?.getBoundingClientRect();
      if (b && (b.top < 80 || b.top > innerHeight))
        window.scrollTo({
          top: 0,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
    });
  };
  useEffect(() => {
    if (running && ready && engine.current && requestedScene !== engine.current.apps.current.id)
      select(requestedScene, false);
  }, [requestedScene, ready, running]);
  // Keep the library out of the live telemetry render loop.
  const sceneActions = useRef({ select, setDialog });
  useLayoutEffect(() => {
    sceneActions.current = { select, setDialog };
  });
  const openScene = useCallback((id: ApplicationId) => sceneActions.current.select(id), []);
  const browseScenes = useCallback(() => sceneActions.current.setDialog("catalog"), []);
  const stop = () => {
    if (!s || !e) return;
    if (s.estop) {
      s.release();
      if (!manual) {
        e.apps.select(active);
        setStick({ x: 0, y: 0 });
      }
      tell(manual ? "制動已解除" : "制動已解除，場景重新開始");
    } else {
      demo.current = 0;
      s.stop();
      sc?.cancelThrow();
      setThrowing(false);
      setPushing(false);
      tell("致動器已制動");
    }
    refresh((r) => r + 1);
  };
  const pause = () => {
    if (!s || exploded) return;
    s.paused = !s.paused;
    refresh((r) => r + 1);
  };
  async function audioMode(on: boolean) {
    try {
      const a = (audio.current ??= new ActuatorAudio(prepared.current ?? undefined));
      prepared.current = null;
      soundstage.current ??= new SceneSoundstage(a.context, a.master);
      if (!on) soundstage.current.quiet();
      await a.setEnabled(on);
      if (a.enabled && (!activeWorkspace.current || document.hidden)) {
        soundstage.current.quiet();
        await a.context.suspend();
      }
      setSound(a.enabled);
    } catch {
      if (audio.current) audio.current.enabled = false;
      setSound(false);
      tell("瀏覽器未能啟動音訊，請再次點選喇叭");
    }
  }
  function enableSceneSound() {
    if (muted.current || !hasAudio) return;
    if (!audio.current?.enabled) void audioMode(true);
    else if (audio.current.context.state === "suspended")
      void audio.current.context.resume().catch(() => {});
  }
  async function audioTap() {
    if (!audio.current?.enabled) await audioMode(true);
    else if (audio.current.context.state !== "running") await audio.current.context.resume();
    return audio.current?.enabled ? audio.current : undefined;
  }
  function audioSwitch() {
    const on = !audio.current?.enabled;
    muted.current = !on;
    try {
      localStorage.setItem("hexamotion-sound", on ? "enabled" : "muted");
    } catch {}
    void audioMode(on);
  }
  function engage(event: React.SyntheticEvent) {
    if ((event.target as Element)?.closest?.('[data-sheet="help"]')) return;
    if (!(event.target as Element)?.closest?.(".boot-step")) cancelDemo();
    if (
      !manual &&
      !stopped &&
      (event.target as Element)?.closest?.(".world-window,.scene-controls") &&
      !(event.target as Element)?.closest?.("[data-sound-toggle]")
    )
      enableSceneSound();
  }
  const tool = (id: string) => {
    if (!e) return;
    const sc = e.scene;
    setBar("tools");
    if (id !== "xray") setDirect(false);
    if (id !== "xray") setPushing(id === "push" && !pushing);
    if (id === "push") {
      sc.cancelThrow();
      setThrowing(false);
      if (!pushing) tell("在台面拖出施力向量，放開即可推動平台");
    }
    if (id === "orbit") {
      sc.cancelThrow();
      setThrowing(false);
      sc.preset("orbit");
      setCamera("orbit");
    }
    if (id === "throw") {
      if (busy) return;
      if (throwing) {
        sc.cancelThrow();
        setThrowing(false);
      } else {
        sc.throwing = true;
        sc.controls.enabled = false;
        setThrowing(true);
        tell("按住台面選位置，拖曳後放開投球");
      }
    }
    if (id === "xray") {
      sc.setXray(!xray);
      setXray(!xray);
    }
    if (id === "explode") {
      sc.cancelThrow();
      setThrowing(false);
      if (!exploded) priorPause.current = e.sim.paused;
      sc.exploded = !exploded;
      e.sim.paused = !exploded || priorPause.current;
      setExploded(!exploded);
    }
  };
  useEffect(() => {
    function key(k: KeyboardEvent) {
      if (!activeWorkspace.current || film.current || sc?.recovery.blocked) return;
      if (
        k.code === "KeyE" &&
        !k.shiftKey &&
        !k.metaKey &&
        !k.ctrlKey &&
        !k.altKey &&
        !(k.target as HTMLElement)?.closest(
          "input:not([type=range]),textarea,select,[contenteditable]",
        )
      ) {
        k.preventDefault();
        if (!k.repeat && !s?.estop) stop();
        return;
      }
      const context = ({ KeyM: "measure", KeyV: "camera", KeyC: "capture" } as const)[
        k.code as "KeyM" | "KeyV" | "KeyC"
      ];
      if (
        context &&
        !dialog &&
        !compact &&
        !exploded &&
        !throwing &&
        !pushing &&
        !(k.shiftKey || k.metaKey || k.ctrlKey || k.altKey) &&
        !(k.target as HTMLElement)?.closest(
          "input:not([type=range]),textarea,select,dialog,.console-fly,[contenteditable]",
        )
      ) {
        k.preventDefault();
        if (!k.repeat) setBar((v) => (v === context ? "tools" : context));
        return;
      }
      if (k.key === "Escape" && !dialog && bar !== "tools" && !document.querySelector(openPanel)) {
        k.preventDefault();
        setBar("tools");
        return;
      }
      if (
        k.key === "Escape" &&
        !dialog &&
        layout !== "split" &&
        !document.querySelector(openPanel)
      ) {
        switchLayout("split");
        return;
      }
      if (k.key === "Escape" && !dialog && expanded) {
        setExpanded(false);
        k.preventDefault();
        return;
      }
      if (
        (k.target as HTMLElement)?.closest(
          'input,button,a,select,dialog,[tabindex="0"]:not(.world-window)',
        )
      )
        return;
      if (dialog) return;
      if (k.code === "Space") {
        k.preventDefault();
        pause();
      } else if (k.key === "Home") {
        k.preventDefault();
        home();
      } else if (k.key === "Escape") {
        setExpanded(false);
        setMobileNav(false);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const screen = () => {
    setExpanded((v) => !v);
  };
  const snap = async () => {
    if (!sc) return;
    try {
      const file = await sc.screenshot();
      if (file) {
        saveBlob("HEXAMOTION-HX06.png", file);
        tell("已匯出 3D 畫面");
        return;
      }
    } catch {
      /* recovery below, including unavailable or tainted canvases */
    }
    tell("無法儲存畫面，請稍後再試。");
  };
  const navDialog = (d: Dialog) => {
    setMobileNav(false);
    setDialog(d);
  };
  const actValues = s?.actuators ?? [];
  useLayoutEffect(() => {
    if (!sc || dialog !== "leg") return;
    sc.selected = leg;
    sc.measure.index = leg;
    if (sc.inspectingMount) sc.inspectMount(leg);
    return () => {
      sc.selected = -1;
    };
  }, [sc, dialog, leg]);
  const sheetStop = (
    <button
      className="sheet-stop"
      disabled={!ready}
      onClick={stop}
      aria-label={s?.estop ? "解除制動" : "緊急停止"}
      aria-pressed={!!s?.estop}
    >
      <CircleStop size={17} />
      {s?.estop ? "解鎖" : "急停"}
    </button>
  );
  const sensorKeys =
    s && sc ? (
      <>
        <Transport sim={s} rig={sc} pause={pause} />
        {sheetStop}
      </>
    ) : (
      sheetStop
    );
  const navigation = compact ? (
    <MobileDock
      current={dialog}
      choose={(panel) => {
        if (dialog === "leg" && sc) sc.selected = -1;
        setDialog(panel);
      }}
    />
  ) : undefined;
  function mobileTool(action: () => void) {
    action();
    setDialog(null);
  }
  function inspectLeg(index: number) {
    setLeg(index);
    if (sc) sc.selected = index;
    setDialog("leg");
  }
  const chooseCamera = (key: string) => {
    if (key === "payload" && sc) {
      sc.cancelThrow();
      setPushing(false);
      setThrowing(false);
    }
    sc?.preset(key);
    setCamera(key);
  };
  const handleTool = (key: StudioAction) => {
    if (key === "telemetry" || key === "guide") {
      setDialog(key === "guide" ? "help" : "telemetry");
      return;
    }
    if (!s || !sc) return;
    if (key === "manual") {
      select("manual");
      return;
    }
    mobileTool(() => {
      switch (key) {
        case "film":
          production.open();
          break;
        case "capture":
          if (manual) snap();
          else captureWorld.current?.();
          break;
        case "size":
          screen();
          break;
        case "auto":
          s.setAuto(!s.auto);
          break;
        case "clear":
          s.clearObjects();
          tell("已清空球體");
          break;
        default:
          tool(key);
      }
    });
  };
  const describeTool = throwing ? "投球" : pushing ? "推台" : exploded ? "分解" : "";
  const SceneIcon = icons[active];
  const mobileHeaderState = s?.estop ? "制動中" : s?.paused ? "已暫停" : describeTool;
  const subtitle = mobileHeaderState || info.en.toUpperCase();
  const mobileTitle = locale === "en" ? mobileTitles[active] : info.title;
  const selfCheck =
    manual && ready && demo.current && s && !expanded ? (
      <BootMeter
        time={s.time}
        clear={() => {
          cancelDemo();
          home();
        }}
      />
    ) : null;
  const content = (
    <div
      className="studio"
      data-compact={compact}
      data-layout={layout}
      data-focused={layout !== "split"}
      data-large={expanded}
      data-intro={!compact && showMarineIntro && requestedScene === "marine"}
      data-manual={manual}
      data-direct={direct}
      onPointerDownCapture={engage}
      onClickCapture={engage}
      onKeyDownCapture={engage}
    >
      <header className="mobile-head">
        <div className="mobile-identity">
          {compact && selfCheck ? (
            <h1 className="boot-heading">{selfCheck}</h1>
          ) : e && compact && !manual ? (
            <h1 className="mobile-brief">
              <SceneBrief
                mobile={{ title: mobileTitle, subtitle, icon: <SceneIcon aria-hidden="true" /> }}
                apps={e.apps}
                sim={e.sim}
                leave={() => select("manual")}
                blocked={!ready || !!s?.estop || exploded}
              />
            </h1>
          ) : (
            <>
              <SceneIcon aria-hidden="true" />
              <div>
                <small>{subtitle}</small>
                <h1 title={info.title}>{mobileTitle}</h1>
              </div>
            </>
          )}
        </div>
        {compact && showMarineIntro && requestedScene === "marine" && (
          <nav className="mobile-references" aria-label="Project links">
            <a
              href="https://github.com/willycheng-dev/hexamotion"
              target="_blank"
              rel="noopener"
              aria-label="Source on GitHub"
              title="Source on GitHub"
            >
              <CodeXml size={17} />
            </a>
            <a href="/?reference=verification" aria-label="Test results" title="Test results">
              <ClipboardCheck size={17} />
            </a>
          </nav>
        )}
        <div className="mobile-actions">
          {layout === "split" && compact && !manual && (
            <LayoutSelector layout={layout} choose={switchLayout} />
          )}
          <button
            type="button"
            data-sound-toggle
            disabled={!hasAudio}
            aria-label={!hasAudio ? "瀏覽器不支援音效" : sound ? "關閉音效" : "開啟音效"}
            aria-pressed={sound}
            onClick={audioSwitch}
          >
            <SwapIcon on={sound} yes={Volume2} no={VolumeX} />
          </button>
          <button
            type="button"
            disabled={!ready || exploded || !!s?.estop}
            aria-label={s?.paused ? "繼續模擬" : "暫停模擬"}
            onClick={pause}
          >
            <SwapIcon on={!!s?.paused} yes={Play} no={Pause} />
          </button>
          <button
            type="button"
            className={"m-stop" + (s?.estop ? " engaged" : "")}
            aria-label={s?.estop ? "解除制動" : "緊急停止"}
            aria-pressed={!!s?.estop}
            disabled={!ready}
            onClick={stop}
          >
            <CircleStop />
            <span>{s?.estop ? "解鎖" : "急停"}</span>
          </button>
        </div>
      </header>
      <header className="mast">
        <div className="mast-inner">
          <div className="deck-heading">
            <SceneIcon size={25} />
            <div>
              <span>{info.en}</span>
              <h1>{info.title}</h1>
            </div>
          </div>
          <nav aria-label="控制艙工具" className={mobileNav ? "mast-nav open" : "mast-nav"}>
            <button
              className={dialog === "catalog" ? "nav-active" : ""}
              onClick={() => navDialog("catalog")}
            >
              <Layers3 size={16} />
              場景庫
            </button>
            <button
              className={dialog === "tools" ? "nav-active" : ""}
              onClick={() => navDialog("tools")}
            >
              <SlidersHorizontal size={16} />
              實驗工具
            </button>
          </nav>
          {layout === "split" && !compact && !manual && (
            <LayoutSelector layout={layout} choose={switchLayout} />
          )}
          <div className="mast-right">
            <button className="engine-status" onClick={() => setDialog("telemetry")}>
              <span className={"signal " + (!ready || pending || stopped ? "off" : "")} />
              <span>
                {!ready
                  ? "引擎啟動中"
                  : s?.estop
                    ? "致動器制動"
                    : s?.paused
                      ? "模擬已暫停"
                      : pending
                        ? "等待場景就緒"
                        : "物理引擎運行中"}
              </span>
              <b>240 Hz</b>
            </button>
            <button
              data-sound-toggle
              disabled={!hasAudio}
              aria-pressed={sound}
              onClick={audioSwitch}
              className={"icon-btn" + (sound ? " lit" : "")}
              aria-label={!hasAudio ? "瀏覽器不支援音效" : sound ? "關閉音效" : "開啟音效"}
              title={!hasAudio ? "瀏覽器不支援音效" : sound ? "關閉音效" : "開啟音效"}
            >
              <SwapIcon on={sound} yes={Volume2} no={VolumeX} />
            </button>
            <button
              onClick={() => navDialog("help")}
              className="icon-btn"
              aria-label="手勢指南"
              title="手勢指南"
            >
              <CircleHelp />
            </button>
            <i />
            <button
              className={"estop" + (s?.estop ? " engaged" : "")}
              type="button"
              aria-pressed={!!s?.estop}
              aria-keyshortcuts={s?.estop ? undefined : "E"}
              onClick={stop}
              disabled={!ready}
            >
              <CircleStop size={16} />
              {s?.estop ? "解除制動" : "緊急停止"}
            </button>
            <button
              onClick={() => setMobileNav((v) => !v)}
              className="mobile-menu icon-btn"
              aria-label="導覽選單"
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <main className="studio-main">
        {!compact && showMarineIntro && requestedScene === "marine" && (
          <aside className="marine-intro" lang="en" aria-label="Marine demo quick start">
            <div>
              <strong className="marine-intro-wide">
                Can a platform stay level on a rolling ship?
              </strong>
            </div>
            <nav aria-label="Project links">
              <a href="https://github.com/willycheng-dev/hexamotion" target="_blank" rel="noopener">
                Source on GitHub
              </a>
              <a href="/?reference=verification">Test results</a>
            </nav>
          </aside>
        )}
        <div className={isWorld(active) ? "workspace has-world" : "workspace"} ref={workspace}>
          {running && layout !== "split" && (
            <FocusBar
              workspace={workspace}
              layout={layout}
              choose={switchLayout}
              paused={!!s?.paused}
              braked={!!s?.estop}
              locked={exploded}
              waiting={pending}
              onPause={pause}
              onStop={stop}
              title={info.title}
              sound={sound}
              onMute={audioSwitch}
              onCenter={home}
              onLibrary={browseScenes}
            >
              {layout === "study" && sc && (
                <Flyout
                  title="姿態與行程"
                  className="axes-select"
                  name="axes-menu"
                  trigger={<Activity size={18} />}
                >
                  {(close) => (
                    <LiveAxes
                      rig={sc}
                      inspect={(i) => {
                        close();
                        inspectLeg(i);
                      }}
                    />
                  )}
                </Flyout>
              )}
            </FocusBar>
          )}
          {layout === "study" && sc && <LiveAxes rig={sc} inspect={inspectLeg} />}
          {e && isWorld(active) && (
            <WorldScreen
              id={active}
              notice={compact || layout !== "split" ? toast : ""}
              apps={e.apps}
              rig={e.scene}
              simulation={e.sim}
              onCapture={tell}
              sound={sound}
              toggleSound={audioSwitch}
              visibleWorld={visibleWorld}
              listener={listener}
              onFirstFrame={onFirstFrame}
              drawRef={drawWorld}
              captureRef={captureWorld}
              stopped={stopped}
              onInput={input}
              stick={stick}
              inputDisabled={busy || stopped || !running || !!dialog || expanded}
            />
          )}
          <div
            className={"viewer" + (expanded ? " expanded" : "")}
            ref={stage}
            role={expanded ? "dialog" : undefined}
            aria-modal={expanded || undefined}
            aria-label={expanded ? "放大機構視窗" : undefined}
          >
            {running && layout === "immerse" && (
              <FloatingRig
                key={active}
                viewer={stage}
                workspace={workspace}
                inspect={() => switchLayout("study")}
              />
            )}
            <div className="view-head">
              <div>
                {!compact && selfCheck ? (
                  selfCheck
                ) : (
                  <>
                    <Box size={17} />
                    <h2>{isWorld(active) ? "同步平台" : "機構視窗"}</h2>
                    {isWorld(active) && (
                      <span className="rig-interaction">
                        {pushing
                          ? "拖曳推台"
                          : throwing
                            ? "拖曳投球"
                            : camera === "payload"
                              ? "點模型返回"
                              : "點搭載物近拍"}
                      </span>
                    )}
                    <span className="label-en">3D VIEWPORT</span>
                  </>
                )}
              </div>
              <div className="view-actions">
                {expanded && (
                  <button
                    type="button"
                    className={"focus-stop rig-stop" + (s?.estop ? " engaged" : "")}
                    disabled={!ready}
                    onClick={stop}
                    aria-pressed={!!s?.estop}
                    aria-label={s?.estop ? "解除制動" : "緊急停止"}
                  >
                    <CircleStop size={17} />
                    <span>{s?.estop ? "解鎖" : "急停"}</span>
                  </button>
                )}
                {layout === "split" && (
                  <ViewMenu scene={active} selected={camera} choose={chooseCamera} />
                )}
                <i />
                <button
                  className="icon-btn"
                  onClick={snap}
                  data-capture-rig
                  title="擷取畫面"
                  aria-label="擷取畫面"
                  disabled={!ready}
                >
                  <Camera />
                </button>
                <button
                  className="icon-btn"
                  onClick={screen}
                  data-zoom-rig
                  title={expanded ? "縮小視窗" : "放大視窗"}
                  aria-label={expanded ? "縮小視窗" : "放大視窗"}
                >
                  <SwapIcon on={expanded} yes={X} no={Expand} />
                </button>
              </div>
            </div>
            <div className={"stage" + (throwing ? " throw" : "")}>
              <div className="webgl" ref={mount} />
              {ready && manual && (
                <>
                  {direct && !exploded && !throwing && !pushing && (
                    <DirectPad
                      group={drive}
                      value={stick}
                      disabled={!running || busy || !!dialog}
                      onMove={input}
                      onTwist={twist}
                      onCenter={home}
                    />
                  )}
                  <FeedSelector
                    direct={direct}
                    disabled={busy}
                    pick={(v) => {
                      if (v) {
                        sc?.cancelThrow();
                        setPushing(false);
                        setThrowing(false);
                      }
                      setDirect(v);
                    }}
                  />
                </>
              )}
              {sc && (
                <RigTools
                  rig={sc}
                  onSelect={setLeg}
                  resetCamera={() => {
                    sc.preset("orbit");
                    setCamera("orbit");
                  }}
                >
                  {layout === "study" && (
                    <ViewMenu scene={active} selected={camera} choose={chooseCamera} />
                  )}
                </RigTools>
              )}
              <div className="model-id">
                <span>
                  <i /> HEXAPOD SYSTEM
                </span>
                <strong>HX–06</strong>
                <small>STEWART PLATFORM</small>
              </div>
              <div className={"live" + (stopped || pending ? " idle" : "")}>
                <i />
                {s?.estop ? "BRAKE" : s?.paused ? "PAUSED" : ready && !pending ? "LIVE" : "LOAD"}
              </div>
              <div className="axis">
                <AxisMap scene={sc} />
              </div>
              {!ready && <LoaderPlate screen="studio" problem={!!error} />}
              {e && !manual && expanded && <ApplicationInstrument sim={e.sim} apps={e.apps} />}
              {sc &&
                manual &&
                !pushing &&
                !direct &&
                !throwing &&
                camera === "orbit" &&
                !exploded && (
                  <RigCallouts
                    rig={sc}
                    publish={callouts}
                    height={nice(pose[2] * 1000)}
                    length={nice((actValues[3]?.length ?? 0) * 1000)}
                    inspect={(plate) => {
                      if (plate) setDialog("telemetry");
                      else {
                        setLeg(3);
                        sc.selected = 3;
                        setDialog("leg");
                      }
                    }}
                  />
                )}
              {pushLine && (
                <svg className="push-preview" width="100%" height="100%">
                  <line
                    x1={pushLine.x}
                    y1={pushLine.y}
                    x2={pushLine.ex}
                    y2={pushLine.ey}
                    stroke="#cf4e00"
                    strokeWidth="3"
                    strokeDasharray="6 2"
                  />
                  <circle cx={pushLine.x} cy={pushLine.y} r="5" fill="#ff7c34" />
                  <circle
                    cx={pushLine.ex}
                    cy={pushLine.ey}
                    r="9"
                    fill="none"
                    stroke="#ae3d00"
                    strokeWidth="2"
                  />
                </svg>
              )}
              <RigBar
                rig={sc}
                context={bar}
                setContext={setBar}
                manual={manual}
                scene={active}
                busy={busy}
                direct={direct}
                throwing={throwing}
                pushing={pushing}
                xray={xray}
                exploded={exploded}
                auto={!!s?.auto}
                count={s?.objects.length ?? 0}
                camera={camera}
                tool={tool}
                chooseCamera={chooseCamera}
                resetCamera={() => chooseCamera("orbit")}
                selectLeg={setLeg}
                toggleAuto={() => {
                  s?.setAuto(!s.auto);
                  refresh((r) => r + 1);
                }}
                clear={() => {
                  s?.clearObjects();
                  refresh((r) => r + 1);
                  tell("已清空球體");
                }}
                snapshot={snap}
                pair={captureWorld.current ?? undefined}
                film={production.open}
              />
            </div>
            <div className="view-foot">
              <span>
                <Hand size={15} />
                {exploded
                  ? "分解檢視 · 模擬已暫停"
                  : throwing
                    ? "拖曳台面並放開投球"
                    : pushing
                      ? "輕點敲擊 · 拖曳台面施加偏心衝量"
                      : direct
                        ? "拖曳調整台面，雙指開合升降，雙指旋轉偏航"
                        : "拖曳環視 · 滾輪或雙指縮放"}
              </span>
              <div>
                {expanded &&
                  isWorld(active) &&
                  (throwing || pushing || exploded ? (
                    <span className="rig-mode-label">
                      {throwing ? "拖曳投球" : pushing ? "拖曳推台" : "分解檢視"}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="rig-closeup"
                      data-rig-switch={camera === "payload" ? "orbit" : "payload"}
                      onClick={() => {
                        chooseCamera(camera === "payload" ? "orbit" : "payload");
                        pulse(7);
                      }}
                    >
                      {camera === "payload" ? <Orbit size={16} /> : <Scan size={16} />}
                      {camera === "payload" ? "返回全景" : "近拍設備"}
                    </button>
                  ))}
                {manual && (
                  <button
                    className={"center-btn" + (s?.auto ? " on" : "")}
                    disabled={busy}
                    aria-pressed={!!s?.auto}
                    onClick={() => {
                      s?.setAuto(!s.auto);
                      refresh((r) => r + 1);
                    }}
                  >
                    <Crosshair size={13} />
                    {s?.auto ? "置中控制中" : "自動置中"}
                  </button>
                )}
                <button
                  className="tiny-btn"
                  onClick={pause}
                  disabled={exploded || !s}
                  aria-label={s?.paused ? "繼續模擬" : "暫停模擬"}
                >
                  <SwapIcon on={!!s?.paused} yes={Play} no={Pause} size={13} />
                </button>
                <span className="simtime" data-time={(s?.time ?? 0).toFixed(4)}>
                  {String(Math.floor((s?.time ?? 0) / 60)).padStart(2, "0")}:
                  {String(Math.floor((s?.time ?? 0) % 60)).padStart(2, "0")}
                </span>
              </div>
            </div>
          </div>
          <aside className="right-panel">
            <button
              className="mobile-guide"
              onClick={() => setDialog("help")}
              aria-label="操作提示"
            >
              <CircleHelp size={18} />
              <span>操作提示</span>
            </button>
            {manual && (
              <div className="panel-title">
                <div>
                  <Crosshair size={18} />
                  <h2>手勢控制</h2>
                </div>
                <button
                  className="icon-btn"
                  onClick={() => setDialog("help")}
                  aria-label="控制盤操作說明"
                  title="控制盤操作說明"
                >
                  <CircleHelp />
                </button>
              </div>
            )}
            {manual ? (
              <div className="drive-tabs" data-group={drive} aria-label="控制軸組">
                {drives.map((d) => (
                  <button
                    key={d.id}
                    aria-pressed={drive === d.id}
                    className={drive === d.id ? "on" : ""}
                    onClick={() => changeDrive(d.id)}
                  >
                    {d.id === "tilt" ? (
                      <Orbit size={15} />
                    ) : d.id === "translate" ? (
                      <Waypoints size={15} />
                    ) : (
                      <RotateCcw size={15} />
                    )}
                    <span>{d.label}</span>
                  </button>
                ))}
                <Glide />
              </div>
            ) : e && !compact ? (
              <SceneBrief
                apps={e.apps}
                sim={e.sim}
                leave={() => select("manual")}
                blocked={!!s?.estop}
              />
            ) : null}
            {e && isWorld(active) ? (
              <SceneInputPanel
                key={active}
                axes={axisLabels(active)}
                help={() => setDialog("help")}
                id={active}
                value={stick}
                onMove={input}
                onCenter={home}
                disabled={busy || stopped || !running || !!dialog}
                frame={e.apps.world}
              />
            ) : (
              <>
                <div className="disc-area" data-group={drive}>
                  <AxisScrub
                    key={drive + "x"}
                    axis={0}
                    measured={measured}
                    group={drive}
                    value={stick}
                    disabled={!running || busy || !!dialog}
                    onMove={input}
                  />
                  <GestureDisc
                    value={stick}
                    measured={measured}
                    disabled={!running || busy || !!dialog}
                    onMove={input}
                    onTwist={twist}
                    onCenter={home}
                    axes={axes}
                  />
                  <AxisScrub
                    key={drive + "y"}
                    axis={1}
                    measured={measured}
                    group={drive}
                    value={stick}
                    disabled={!running || busy || !!dialog}
                    onMove={input}
                  />
                </div>
                <div className="disc-caption">
                  <span>
                    <Hand size={14} />
                    拖曳圓盤或數值 · 雙點歸零
                  </span>
                  <button title="控制歸零" aria-label="控制歸零" onClick={home}>
                    <RotateCcw size={14} />
                  </button>
                </div>
              </>
            )}
            <div className="act-section">
              <div className="act-head">
                <div>
                  <Activity size={16} />
                  <h2>致動器行程</h2>
                </div>
                <span className="stroke-key">
                  <i />
                  目標
                </span>
                <span>mm</span>
              </div>
              <div className="act-rows">
                {Array.from({ length: 6 }, (_, i) => {
                  const a = actValues[i],
                    pct =
                      a && s
                        ? clamp(
                            ((a.length - s.geometry.minLength) /
                              (s.geometry.maxLength - s.geometry.minLength)) *
                              100,
                            0,
                            100,
                          )
                        : 0;
                  const target =
                    a && s
                      ? clamp(
                          ((a.target - s.geometry.minLength) /
                            (s.geometry.maxLength - s.geometry.minLength)) *
                            100,
                          0,
                          100,
                        )
                      : 0;
                  return (
                    <button
                      key={i}
                      data-rod={i}
                      data-limit={!!a && (pct < 5 || pct > 95)}
                      title={"檢視 A0" + (i + 1)}
                      onClick={() => inspectLeg(i)}
                    >
                      <span>A0{i + 1}</span>
                      <span className="track">
                        <i style={{ width: pct + "%" }} />
                        <em style={{ left: target + "%" }} />
                      </span>
                      <b>{a ? nice(a.length * 1000, 1) : "—"}</b>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
        {s && (s.objects.length > 0 || s.auto) && (
          <div className="ball-strip">
            <span>
              <Target size={16} />
              球體追蹤 <b>{s.objects.length}</b>
            </span>
            <span>
              {!s.ball
                ? "等待投球"
                : s.ball.lost
                  ? "已離開可控範圍"
                  : !s.ball.contact
                    ? "未接觸台面"
                    : s.auto
                      ? "正在置中"
                      : "量測中"}
            </span>
            {s.ball && (
              <span>
                中心距離 <b>{nice(s.ball.error * 1000)} mm</b> · 球速{" "}
                <b>{nice(s.ball.speed * 1000)} mm/s</b>
              </span>
            )}
            <button
              disabled={!s.objects.length}
              onClick={() => {
                s.clearObjects();
                refresh((r) => r + 1);
                tell("已清空球體");
              }}
            >
              清空球體
            </button>
          </div>
        )}
        {/* Don't compete with a deep link's first frame for the whole thumbnail strip. */}
        {(libraryReady || error) && (
          <ScenarioCards
            selected={active}
            choose={openScene}
            showAll={browseScenes}
            enabled={running && !dialog}
            stopped={!!s?.estop}
            compact={compact}
          />
        )}
        <footer className="bottom">
          <span>
            <span className="signal" />{" "}
            {ready ? (statusText[s?.status ?? ""] ?? s?.status) : "連線中"}
            <i />
            Rapier 3D
            <i />
            IK · 6 DOF
          </span>
          <nav className="footer-links">
            <a href="/?reference=verification">
              <Activity size={14} />
              驗證紀錄
            </a>
            <a href="/?reference=manual">
              <BookOpen size={14} />
              系統手冊
            </a>
          </nav>
        </footer>
      </main>
      {navigation}
      {running && s && sc && (
        <GraphicsNotice
          recovery={sc.recovery}
          stopped={s.estop}
          brake={() => {
            if (!s.estop) stop();
          }}
        />
      )}
      {running && production.active && pending && e && !dialog && (
        <LoaderPlate screen="director" back={production.close} />
      )}
      {running && ready && !pending && production.active && e && !dialog && (
        <FilmLoader back={production.close}>
          <DirectorRoom
            key={active}
            shelf={production}
            port={film}
            location={active}
            sim={e.sim}
            rig={e.scene}
            title={manual ? "六軸平台" : info.title}
            audio={audioTap}
            audioDefault={!muted.current && hasAudio}
            brake={stop}
            pause={pause}
            paused={e.sim.paused}
            expanded={exploded}
            stage={
              isWorld(active)
                ? { apps: e.apps, id: active, draw: (arg) => drawWorld.current?.(arg) }
                : undefined
            }
            stick={stick}
            onInput={input}
          />
        </FilmLoader>
      )}
      {toast && !((compact || layout !== "split") && e && isWorld(active)) && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {dialog === "catalog" && ready && (
        <Modal
          quickStop={sheetStop}
          navigation={navigation}
          title="場景庫"
          kicker="SCENARIO LIBRARY"
          close={() => setDialog(null)}
          wide
        >
          <Catalog
            compact={compact}
            selected={active}
            choose={openScene}
            enabled={running}
            stopped={!!s?.estop}
          />
        </Modal>
      )}
      {dialog === "help" && ready && s && sc && (
        <Modal
          key="workbench"
          panel="help"
          quickStop={sheetStop}
          navigation={navigation}
          title="手勢指南"
          kicker="GESTURE STUDIO"
          close={() => setDialog(null)}
        >
          <StudioGuide
            key={active}
            id={active}
            sim={s}
            rig={sc}
            drive={drive}
            draw={drawWorld}
            practice={practice}
            braked={s.estop}
            close={() => setDialog(null)}
          />
        </Modal>
      )}
      {dialog === "tools" && ready && s && (
        <Modal
          key="workbench"
          panel="tools"
          quickStop={sheetStop}
          navigation={navigation}
          title="實驗工具"
          kicker="EXPERIMENT TOOLKIT"
          close={() => setDialog(null)}
        >
          <StudioToolkit
            scene={active}
            camera={camera}
            choose={(name) => mobileTool(() => chooseCamera(name))}
            act={handleTool}
            busy={busy}
            braked={s.estop}
            direct={direct}
            expanded={expanded}
            exploded={exploded}
            xray={xray}
            throwing={throwing}
            pushing={pushing}
            auto={s.auto}
            count={s.objects.length}
            canCapture={manual || !!captureWorld.current}
          />
        </Modal>
      )}
      {dialog === "leg" && sc && s && (
        <Modal
          key="workbench"
          panel="leg"
          quickStop={sensorKeys}
          navigation={navigation}
          title={"致動器 A0" + (leg + 1)}
          kicker="ACTUATOR INSPECTOR"
          close={() => setDialog(null)}
        >
          <StudioRod
            rig={sc}
            sim={s}
            index={leg}
            select={setLeg}
            manual={manual}
            sync={() => refresh((r) => r + 1)}
            chart={() => {
              tune("length");
              setDialog("telemetry");
            }}
            back={() => setDialog("telemetry")}
            free={() => select("manual")}
            focus={() => {
              sc.measure.mode = "joint";
              sc.inspectMount(leg);
              setCamera("actuator");
              setDialog(null);
            }}
          />
        </Modal>
      )}
      {dialog === "telemetry" && sc && s && (
        <Modal
          key="workbench"
          panel="telemetry"
          quickStop={sensorKeys}
          navigation={navigation}
          title="即時遙測"
          kicker="LIVE TELEMETRY"
          close={() => setDialog(null)}
        >
          <StudioTelemetry
            sim={s}
            rig={sc}
            index={leg}
            select={setLeg}
            inspect={inspectLeg}
            fps={fps}
            channel={channel}
            tune={tune}
          />
        </Modal>
      )}
    </div>
  );
  return <BeforeSimulation.Provider value={beforeSimulation}>{content}</BeforeSimulation.Provider>;
}
