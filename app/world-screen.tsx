/// <reference types="vite/client"/>
import { useImperativeHandle, useEffect, useRef, useState, type MutableRefObject } from "react";
import { movingWindow } from "../lib/moving-window";
import type { WorldDraw, TakeFrame } from "../lib/director";
import { FilmCompositor, filmGate } from "../lib/film-compositor";
import type { Simulation } from "../lib/simulation";
import { saveBlob } from "./save-blob";
import { CameraTransition } from "../lib/worlds/camera-transition";
import { WorldLens } from "../lib/worlds/world-lens";
import { lightMap, type LightMap, prepareLight } from "../lib/studio-light";
import { releaseSceneBuffers } from "../lib/graphics-resources";
import { quietMotion } from "../lib/render-profile";
import { WorldShot } from "./world-shot";
import { SeismicTrace } from "./seismic-trace";
import { Camera, Clapperboard, ExternalLink, RefreshCcw, Volume2, VolumeX } from "lucide-react";
import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GestureFeedback } from "./gesture-feedback";
import { WorldCue } from "./world-cue";
import { launchPhase, settleLaunchPreview } from "./launch-state";
import { useWorldGesture } from "./use-world-gesture";
import { worldDisplay, reading } from "../lib/worlds/display";
import { soundLabels } from "../lib/scene-sound";
import type { ApplicationSession } from "../lib/applications";
import type { LabScene } from "../lib/scene";
import type { WorldView, WorldId } from "../lib/worlds/types";
import { locale } from "../lib/locale";
import { ScopeWindow } from "../lib/worlds/telemetry";
import "./world-screen.css";

import { worldModule, worldManager } from "./world-source";
import { prepareReflections } from "../lib/worlds/reflection-program";
const pocketReadings: Record<WorldId, readonly [string, string]> = {
  flight: ["Aircraft bank", "Deck roll"],
  driving: ["Corner input", "Deck roll"],
  marine: ["Vessel tilt", "Deck tilt"],
  seismic: ["Table travel", "Drift"],
  optics: ["Focus offset", "Deck tilt"],
  docking: ["Offset", "Gap"],
  rail: ["Lateral acc.", "Deck tilt"],
  cinema: ["Heave input", "Deck heave"],
  camera: ["Raw shift", "Residual"],
  balance: ["Input", "Deck travel"],
  machining: ["Path radius", "Path error"],
  vibration: ["Frequency", "Gain"],
  photonics: ["Axis offset", "Power"],
};
const names: Partial<Record<WorldId, string>> = {
  flight: "createFlightWorld",
  driving: "createDrivingWorld",
  marine: "createMarineWorld",
  seismic: "createSeismicWorld",
};
function roomMap(gl: T.WebGLRenderer): LightMap {
  const cached = lightMap("room");
  if (cached) return cached;
  const pm = new T.PMREMGenerator(gl),
    room = new RoomEnvironment();
  try {
    return pm.fromScene(room, 0.035);
  } finally {
    room.dispose();
    pm.dispose();
  }
}
function release(world: WorldView) {
  const geometries = new Set<T.BufferGeometry>(),
    materials = new Set<T.Material>(),
    textures = new Set<T.Texture>();
  world.scene.traverse((o) => {
    if (o instanceof T.DirectionalLight || o instanceof T.SpotLight || o instanceof T.PointLight)
      o.shadow.dispose();
    const m = o as T.Mesh;
    if (!m.geometry || !m.material) return;
    geometries.add(m.geometry);
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      materials.add(mat);
      for (const prop of Object.values(mat)) if (prop instanceof T.Texture) textures.add(prop);
      if (mat instanceof T.ShaderMaterial)
        for (const u of Object.values(mat.uniforms))
          if (u?.value instanceof T.Texture) textures.add(u.value);
    }
  });
  world.dispose?.();
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
  world.scene.clear();
}
/** The number holds its column; the unit stands apart and quieter. */
function Reading({
  channel,
  frame,
}: {
  channel: Parameters<typeof reading>[0];
  frame: Parameters<typeof reading>[1];
}) {
  const text = reading(channel, frame);
  return (
    <b>
      {text.slice(0, -channel[1].length)}
      <em data-close={/^[°%×]/.test(channel[1])}>{channel[1]}</em>
    </b>
  );
}

export function WorldScreen({
  id,
  notice,
  apps,
  rig,
  simulation,
  onCapture,
  drawRef,
  captureRef,
  stopped,
  onInput,
  stick,
  inputDisabled,
  sound,
  toggleSound,
  visibleWorld,
  listener,
  onFirstFrame,
}: {
  onFirstFrame: () => void;
  listener: import("../lib/worlds/acoustics").SoundField;
  sound: boolean;
  notice?: string;
  toggleSound: () => void;
  visibleWorld: MutableRefObject<WorldId | null>;
  stick: { x: number; y: number };
  onInput: (x: number, y: number) => void;
  inputDisabled: boolean;
  id: WorldId;
  apps: ApplicationSession;
  simulation: Simulation;
  onCapture: (s: string) => void;
  rig: LabScene;
  drawRef: MutableRefObject<WorldDraw | null>;
  captureRef: MutableRefObject<(() => void) | null>;
  stopped: boolean;
}) {
  const waitingForFrame = useRef<WorldId | null>(null);
  const host = useRef<HTMLDivElement>(null),
    renderer = useRef<T.WebGLRenderer | null>(null),
    optics = useRef<WorldLens | null>(null),
    live = useRef<WorldView | null>(null),
    env = useRef<LightMap | null>(null);
  const [assets, setAssets] = useState({ done: 0, total: 0 });
  const [problem, error] = useState(""),
    [rendered, setRendered] = useState<WorldId | null>(null),
    [retry, setRetry] = useState(0);
  // A new id arrives before the loader effect. Never expose the old world's
  // LIVE flag (or accept motion input) under the incoming scene's heading.
  const loading = rendered !== id && !problem;
  const unavailable = inputDisabled || loading || !!problem;
  const hasAudio = typeof AudioContext !== "undefined";
  const inputSurface = useWorldGesture(id, unavailable, stick, onInput);
  const scope = useRef<ScopeWindow | null>(null);
  const first = useRef<SVGPathElement>(null);
  const second = useRef<SVGPathElement>(null);
  const reduction = useRef<string>("—");
  useEffect(() => {
    const node = host.current!;
    let gl: T.WebGLRenderer;
    try {
      gl = new T.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      settleLaunchPreview("webgl-unavailable");
      error("此裝置無法建立情境視窗。");
      return;
    }
    renderer.current = gl;
    gl.outputColorSpace = T.SRGBColorSpace;
    gl.toneMapping = T.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.03;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = T.PCFShadowMap;
    // Most worlds already have their own HDR panorama. Delay the room
    // lighting until the model's textures have all finished loading.
    node.appendChild(gl.domElement);
    gl.domElement.setAttribute("aria-label", "即時情境三維畫面");
    const lens = (optics.current = new WorldLens(gl));
    let tier = -1,
      shot = -1,
      at = -1,
      lastWorld: WorldView | null = null;
    let width = 0,
      height = 0,
      ratioVersion = -1,
      nativeDpr = 0,
      lastAspect = 0;
    // Read layout once per resize. A per-frame clientWidth here forces
    // style/layout to run while both live surfaces are still updating.
    let viewportWidth = node.clientWidth,
      viewportHeight = node.clientHeight;
    let lastBackgroundFrame = 0;
    let onAir = false;
    let transfer: CameraTransition | undefined;
    function draw(force?: boolean | ResizeObserverEntry[] | TakeFrame) {
      if (Array.isArray(force)) {
        viewportWidth = node.clientWidth;
        viewportHeight = node.clientHeight;
      }
      const take = typeof force === "object" && !Array.isArray(force) ? force : undefined;
      const world = live.current;
      if (!world || !node.isConnected || document.hidden || gl.getContext().isContextLost()) return;
      const worldId = waitingForFrame.current ?? visibleWorld.current;
      if (!worldId || worldId !== apps.current.id) return;
      const gate = take ? undefined : movingWindow(node);
      const w = take?.w ?? gate?.bufferWidth ?? viewportWidth,
        h = take?.h ?? gate?.bufferHeight ?? viewportHeight;
      const aspect = gate ? gate.width / gate.height : w / h;
      if (!w || !h) return;
      const resized =
        w !== width ||
        h !== height ||
        tier !== rig.budget.tier ||
        onAir !== !!take ||
        (!take && (nativeDpr !== devicePixelRatio || ratioVersion !== rig.budget.revision));
      const wasOnAir = onAir;
      onAir = !!take;
      if (resized) {
        width = w;
        height = h;
        tier = rig.budget.tier;
        nativeDpr = devicePixelRatio;
        ratioVersion = rig.budget.revision;
        gl.setDrawingBufferSize(w, h, take ? 1 : rig.budget.screenRatio(w, h, "scene"));
        node.dataset.tier = String(tier);
      }
      const frame = take?.frame ?? apps.world;
      const prefs = take
        ? { tier, height: h, camera: take.camera, variant: take.variant, instant: take.sampling }
        : { tier, height: h, ...apps.shot };
      const code = prefs.camera + prefs.variant * 4;
      if (
        !force &&
        !resized &&
        !transfer &&
        lastAspect === aspect &&
        lastWorld === world &&
        shot === code &&
        at === frame.t &&
        !waitingForFrame.current
      )
        return;
      const trace = take ? null : scope.current?.push(frame);
      if (trace) {
        first.current?.setAttribute("d", trace.first);
        second.current?.setAttribute("d", trace.second);
        // Present the RMS reading at the same cadence as the two
        // adjacent readings. Replacing its text node at 24 Hz also
        // invalidates the ancestor :has() rules in Chromium.
        reduction.current = trace.reduction === null ? "—" : trace.reduction.toFixed(1) + "%";
      }
      if (!force && rig.backgroundFrameMs && !resized && !waitingForFrame.current) {
        const now = performance.now();
        if (now - lastBackgroundFrame < rig.backgroundFrameMs) return;
        lastBackgroundFrame = now;
      }
      const different = lastWorld !== world;
      if (transfer && (take || resized || different || quietMotion())) {
        lens.dissolve(0);
        transfer = undefined;
      }
      if (!take && !wasOnAir && lastWorld && (different || shot !== code) && !quietMotion()) {
        transfer = new CameraTransition(worldId, world, shot, code, lens, different, !!transfer);
      }
      world.update(frame, aspect, prefs);
      let image = gl.domElement;
      const expose = () => {
        if (take?.photo) image = lens.photo(world, frame, worldId, prefs);
        else lens.render(world, frame, worldId, prefs);
        // This must happen before the live cut restores the target camera.
        listener.sample(world);
      };
      if (transfer) {
        if (!transfer.expose(world, lens, expose)) transfer = undefined;
      } else expose();
      // The window is not preserved after presentation. Composite before
      // the browser can clear the just-rendered WebGL back buffer.
      take?.receive(image);
      shot = code;
      at = frame.t;
      lastWorld = world;
      lastAspect = aspect;
      if (waitingForFrame.current) {
        rig.budget.reset(performance.now());
        setRendered(waitingForFrame.current);
        visibleWorld.current = waitingForFrame.current;
        waitingForFrame.current = null;
        // The studio owns the launch hand-off. A quickly loaded world
        // cannot reveal a platform whose materials are still compiling.
        onFirstFrame();
      }
    }
    const unwatch = rig.recovery.watch(
      "world",
      gl.getContext(),
      () => {
        const old = env.current;
        if (old) {
          env.current = roomMap(gl);
          if (live.current?.scene.environment === old.texture)
            live.current.scene.environment = env.current.texture;
          old.dispose();
        }
        tier = -1;
        lastWorld = null;
        gl.shadowMap.needsUpdate = true;
        draw(true);
      },
      () => {
        lens.dispose();
        if (live.current) releaseSceneBuffers(live.current.scene);
        env.current?.dispose();
      },
    );
    drawRef.current = draw;
    const resize = new ResizeObserver(draw);
    resize.observe(node);
    return () => {
      drawRef.current = null;
      resize.disconnect();
      env.current?.dispose();
      env.current = null;
      unwatch();
      optics.current = null;
      lens.dispose();
      gl.dispose();
      gl.forceContextLoss();
      gl.domElement.remove();
      renderer.current = null;
    };
  }, [apps, drawRef, retry, visibleWorld, onFirstFrame, rig, listener]);
  useEffect(() => {
    if (!renderer.current) return;
    scope.current = new ScopeWindow(id);
    first.current?.removeAttribute("d");
    second.current?.removeAttribute("d");
    reduction.current = "—";
    let cancelled = false,
      created: WorldView | null = null;
    visibleWorld.current = null;
    waitingForFrame.current = null;
    setRendered(null);
    setAssets({ done: 0, total: 0 });
    error("");
    const manager = worldManager(id);
    const reflection = prepareReflections(renderer.current, id);
    const init = async () => {
      try {
        const mod = await worldModule(id);
        if (cancelled) return;
        let failed = false;
        manager.onProgress = (_, done, total) => {
          if (!cancelled && !failed) {
            setAssets({ done, total });
            launchPhase("scene", done, total);
          }
        };
        manager.onError = () => {
          if (!cancelled) {
            failed = true;
            reflection?.dispose();
            settleLaunchPreview("scene-error");
            error("情境素材載入失敗，請重新載入。");
          }
        };
        manager.onLoad = async () => {
          const scene = created?.scene;
          if (!created || !scene || cancelled || failed) return;
          try {
            if (!scene.environment) {
              if (!env.current) {
                await prepareLight("room");
                if (cancelled || failed || !renderer.current) return;
                env.current = roomMap(renderer.current);
              }
              scene.environment = env.current.texture;
            }
            launchPhase("frame");
            await reflection?.ready;
            if (cancelled || failed || !renderer.current) return;
            const surface = host.current;
            if (surface && created && surface.clientHeight > 0 && surface.clientWidth > 0) {
              created.update(apps.world, surface.clientWidth / surface.clientHeight, {
                tier: rig.budget.tier,
                height: surface.clientHeight,
                ...apps.shot,
                instant: true,
              });
              await optics.current?.prepare(created);
            }
            if (cancelled || failed) return;
            waitingForFrame.current = id;
            drawRef.current?.();
          } catch {
            if (cancelled) return;
            failed = true;
            waitingForFrame.current = null;
            settleLaunchPreview("scene-error");
            error("情境素材載入失敗，請重新載入。");
          } finally {
            reflection?.dispose();
          }
        };
        manager.itemStart("world-assembly");
        created = mod[names[id] ?? "createWorld"](manager);
        live.current = created;
        manager.itemEnd("world-assembly");
        drawRef.current?.();
      } catch (e) {
        reflection?.dispose();
        if (!cancelled) {
          settleLaunchPreview("scene-error");
          error(e instanceof Error ? e.message : "場景模型無法載入");
        }
      }
    };
    void init();
    return () => {
      cancelled = true;
      reflection?.dispose();
      visibleWorld.current = null;
      waitingForFrame.current = null;
      if (live.current === created) live.current = null;
      if (created) release(created);
      manager.release();
    };
  }, [id, retry, drawRef, visibleWorld, apps, rig]);
  const cap = worldDisplay[id],
    f = apps.world;
  const loadingAssets = assets.total > 0 && assets.done < assets.total;
  function capture() {
    if (!live.current || !drawRef.current) return;
    const ratio = innerHeight > innerWidth ? "tall" : "wide";
    const gate = filmGate({ ratio, layout: "pair", quality: "full", overlay: "instrument" });
    const now = apps.world,
      state = simulation.snapshot();
    const ready = { world: false, rig: false };
    const saved = "已匯出同步畫面";
    const failed = "無法儲存畫面，請稍後再試。";
    const canvas = document.createElement("canvas");
    try {
      const out = new FilmCompositor(canvas, gate);
      drawRef.current({
        w: gate.world!.w,
        h: gate.world!.h,
        frame: now,
        ...apps.shot,
        sampling: true,
        photo: true,
        receive: (pixels) => {
          out.scene(pixels);
          ready.world = true;
        },
      });
      rig.captureGate(gate.rig!.w, gate.rig!.h, (pixels) => {
        out.finish(pixels, {
          title: cap.name,
          id,
          state,
          world: now,
          overlay: "instrument",
          min: simulation.geometry.minLength,
          max: simulation.geometry.maxLength,
        });
        ready.rig = true;
      });
      if (!ready.world || !ready.rig) {
        onCapture(failed);
        return;
      }
      canvas.toBlob((b) => {
        if (!b) {
          onCapture(failed);
          return;
        }
        saveBlob("HEXAMOTION-" + id + ".png", b);
        onCapture(saved);
      }, "image/png");
    } catch {
      onCapture(failed);
    } finally {
      drawRef.current?.(true);
    }
  }
  useImperativeHandle<(() => void) | null, (() => void) | null>(captureRef, () =>
    loading || problem ? null : capture,
  );
  return (
    <section
      className="world-view"
      aria-label={locale === "en" ? cap.name + " · Synced with platform" : cap.name + "與平台同步"}
      data-world={id}
    >
      <header className="view-head">
        <div>
          <Clapperboard size={17} />
          <h2>{cap.name}</h2>
          <span className="label-en">{cap.label}</span>
        </div>
        <div className="view-actions">
          <button
            className={"world-sound" + (sound ? " is-on" : "")}
            data-sound-toggle
            disabled={!hasAudio}
            aria-pressed={sound}
            aria-label={
              !hasAudio
                ? "瀏覽器不支援音效"
                : locale === "en"
                  ? (sound ? "Mute: " : "Enable: ") + soundLabels[id]
                  : (sound ? "關閉" : "開啟") + soundLabels[id]
            }
            title={!hasAudio ? "瀏覽器不支援音效" : soundLabels[id]}
            onClick={toggleSound}
          >
            {sound ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>聲場</span>
          </button>
          <button
            className="icon-btn"
            data-snapshot="pair"
            onClick={capture}
            disabled={loading || !!problem}
            title="擷取場景與平台"
            aria-label="擷取場景與平台"
          >
            <Camera size={16} />
          </button>
        </div>
      </header>
      <div
        className="world-window"
        ref={inputSurface}
        role="group"
        aria-label={cap.name}
        aria-busy={loading}
        data-input-disabled={unavailable}
        aria-describedby="scene-gesture-tip"
        aria-keyshortcuts={unavailable ? undefined : "ArrowLeft ArrowRight ArrowUp ArrowDown Home"}
        tabIndex={unavailable ? -1 : 0}
      >
        <div className="world-webgl" ref={host} />
        {notice && (
          <div className="scene-notice" role="status">
            {notice}
          </div>
        )}
        <WorldCue id={id} unavailable={unavailable} />
        <GestureFeedback id={id} value={stick} />
        {id === "seismic" && <SeismicTrace apps={apps} />}
        {(id === "flight" || id === "rail" || id === "driving") && (
          <span
            className="mobile-readback"
            aria-label={
              (id === "flight" ? "地速" : "車速") + " " + Math.round(f.speed * 3.6) + " 公里每小時"
            }
          >
            <b>{Math.round(f.speed * 3.6)}</b> km/h
          </span>
        )}
        <WorldShot
          key={id}
          id={id}
          loading={loading}
          problem={problem}
          apps={apps}
          stopped={stopped}
          select={() => drawRef.current?.()}
        />
        {(loading || problem) && (
          <div
            className="world-loading"
            role="status"
            data-error={!!problem}
            style={{
              backgroundImage: "url(" + "/worlds/previews/" + id + ".webp)",
            }}
          >
            {problem ? (
              <div className="scene-retry">
                <span>場景暫時無法顯示</span>
                <button type="button" onClick={() => setRetry((v) => v + 1)}>
                  <RefreshCcw size={15} />
                  重新載入場景
                </button>
              </div>
            ) : (
              <div className="take-wait">
                <span>
                  {loadingAssets ? "讀取素材" : assets.total ? "準備即時畫面" : "載入情境模型…"}
                  {loadingAssets && (
                    <small>
                      {assets.done} / {assets.total}
                    </small>
                  )}
                </span>
                <progress
                  aria-label={loadingAssets ? "讀取素材" : "準備即時畫面"}
                  max={assets.total || 1}
                  value={loadingAssets ? assets.done : undefined}
                />
              </div>
            )}
          </div>
        )}
      </div>
      <footer className="world-data" aria-label="同步量測">
        <span className="measure raw">
          <span title={cap.left[0]} className="signal-label">
            {cap.left[0]}
          </span>
          {locale === "en" && (
            <span title={cap.left[0]} className="signal-pocket">
              {pocketReadings[id][0]}
            </span>
          )}
          <Reading channel={cap.left} frame={f} />
          <svg className="scope" viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true">
            <path ref={first} vectorEffect="non-scaling-stroke" />
          </svg>
        </span>
        <i />
        <span className="measure response">
          <span title={cap.right[0]} className="signal-label">
            {cap.right[0]}
          </span>
          {locale === "en" && (
            <span title={cap.right[0]} className="signal-pocket">
              {pocketReadings[id][1]}
            </span>
          )}
          <Reading channel={cap.right} frame={f} />
          <svg className="scope" viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true">
            <path ref={second} vectorEffect="non-scaling-stroke" />
          </svg>
        </span>
        {id === "marine" && (
          <>
            <i className="reduction-rule" />
            <span className="measure reduction" title="過去四秒的船身與台面傾角均方根減幅">
              <span>傾角減幅 · 4 s</span>
              <b>{reduction.current}</b>
            </span>
          </>
        )}
        <a aria-label="情境素材來源" title="情境素材來源" href={"/?reference=credits:" + id}>
          <ExternalLink size={13} />
        </a>
      </footer>
    </section>
  );
}
