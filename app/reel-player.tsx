import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import {
  Hand,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Film,
  GripVertical,
  MoveHorizontal,
  ScanLine,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { APPLICATIONS } from "../lib/applications";
import { worldDisplay } from "../lib/worlds/display";
import type { WorldId } from "../lib/worlds/types";
import { DragSpeed, Release, minimalMotion } from "./direct-motion";
import { Roll } from "./v9/roll";
import { worldGuides } from "./world-cue";

type Recording = { samples: number[]; fps: number };
export const imageOf = (id: WorldId) => "/worlds/previews/" + id + ".poster.webp";
const pad = (n: number) => String(n).padStart(2, "0");
const clipBase = (id: WorldId) => "/worlds/previews/" + id;
const emptyChannel = "—";
const duration = 4.8;
const label = (v: number) => v.toFixed(1) + " s";
const clamp = (n: number, limit = 1) => Math.max(0, Math.min(limit, n));
type Mode = "play" | "paused" | "replay" | "unavailable";

function usePlayback(id: WorldId, enabled: boolean) {
  const area = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const inspect = useRef<HTMLSpanElement>(null);
  const trace = useRef<SVGPathElement>(null);
  const command = useRef<(seek?: number) => void>(() => {});
  const [mode, setMode] = useState<Mode>("paused");

  useLayoutEffect(() => {
    const box = area.current!,
      movie = video.current!,
      slider = range.current!,
      number = readout.current!,
      time = clock.current!,
      line = trace.current!;
    const channel = worldDisplay[id].right;
    const controller = new AbortController();
    const { signal } = controller;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const saveData = Boolean(
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
    );
    let data: Recording | null = null,
      handle = 0,
      frame = 0,
      lazy = 0;
    let visible = false,
      started = false,
      missing = false,
      pending: number | null = null;
    let source = "",
      primed = false,
      firstFrame = 0;
    let wanted = enabled && !motion.matches && !saveData;
    let position = 0;

    function update(t: number) {
      position = clamp(t, duration);
      const fraction = position / duration;
      slider.value = String(position);
      box.style.setProperty("--played", String(fraction * 100) + "%");
      time.textContent = label(position);
      let value = emptyChannel;
      if (data) {
        const index = Math.min(data.samples.length - 1, Math.floor(position * data.fps + 0.0001));
        const sample = data.samples[index];
        value =
          (Math.abs(sample) < 0.5 * 10 ** -channel[3] ? 0 : sample).toFixed(channel[3]) +
          channel[1];
      }
      number.textContent = value;
      if (box.dataset.inspect)
        inspect.current!.textContent = position.toFixed(2) + " s  ·  " + value;
      slider.setAttribute("aria-valuetext", time.textContent + " · " + channel[0] + " " + value);
    }
    function stopClock() {
      if (handle) movie.cancelVideoFrameCallback?.(handle);
      cancelAnimationFrame(frame);
      handle = frame = 0;
    }
    function watch() {
      if (movie.paused || signal.aborted) return;
      if (movie.requestVideoFrameCallback)
        handle = movie.requestVideoFrameCallback((_, meta) => {
          if (!movie.paused && !signal.aborted) {
            update(meta.mediaTime);
            watch();
          }
        });
      else
        frame = requestAnimationFrame(() => {
          if (!movie.paused && !signal.aborted) {
            update(movie.currentTime);
            watch();
          }
        });
    }
    function unavailable() {
      if (signal.aborted) return;
      missing = true;
      stopClock();
      delete movie.dataset.ready;
      delete box.dataset.inspect;
      setMode("unavailable");
    }
    async function start() {
      if (started || signal.aborted || !enabled) return;
      started = true;
      // Small silent clips must be seekable even on hosts serving only complete
      // responses (HTTP 200). The active reel owns a single revocable object URL.
      try {
        const response = await fetch(clipBase(id) + ".mp4", { signal });
        if (!response.ok) {
          unavailable();
          return;
        }
        const bytes = await response.blob();
        if (signal.aborted) return;
        source = URL.createObjectURL(
          bytes.type === "video/mp4" ? bytes : bytes.slice(0, bytes.size, "video/mp4"),
        );
        movie.muted = true;
        movie.preload = "auto";
        movie.src = source;
        movie.load();
      } catch {
        unavailable();
      }
    }
    function sync() {
      if (signal.aborted || missing) return;
      clearTimeout(lazy);
      if (!enabled || !visible || document.hidden || !wanted) {
        movie.pause();
        return;
      }
      if (!source) {
        void start();
        return;
      }
      if (!primed) return;
      movie.play().catch((e: DOMException) => {
        if (!signal.aborted && e.name !== "AbortError" && e.name !== "NotSupportedError") {
          wanted = false;
          setMode("paused");
        }
      });
    }
    command.current = (seek?: number) => {
      if (!enabled || missing) return;
      clearTimeout(lazy);
      visible = true;
      void start();
      if (seek !== undefined) {
        wanted = false;
        stopClock();
        box.dataset.inspect = "true";
        movie.pause();
        setMode("paused");
        update(seek);
        const point = Math.min(duration - 1 / 60, clamp(seek, duration));
        if (source && movie.readyState >= 1) movie.currentTime = point;
        else pending = point;
        return;
      }
      if (movie.ended || position >= duration - 0.02) {
        movie.currentTime = 0;
        update(0);
      }
      wanted = movie.paused;
      sync();
    };
    function onMotion() {
      if (motion.matches) {
        wanted = false;
        sync();
      }
    }
    motion.addEventListener("change", onMotion, { signal });
    document.addEventListener("visibilitychange", sync, { signal });
    movie.addEventListener(
      "loadedmetadata",
      () => {
        if (pending !== null) {
          movie.currentTime = pending;
          pending = null;
        }
      },
      { signal },
    );
    movie.addEventListener(
      "loadeddata",
      () => {
        movie.dataset.ready = "true";
        // Never advance the clock behind an undecoded first frame. Let the browser
        // paint it and settle the initial compositing cost before starting playback.
        const startAt = performance.now();
        let last = startAt,
          steady = 0;
        function ready(now: number) {
          if (signal.aborted || missing) return;
          steady = now - last < 35 ? steady + 1 : 0;
          last = now;
          if (steady >= 3 || now - startAt >= 420) {
            primed = true;
            sync();
          } else firstFrame = requestAnimationFrame(ready);
        }
        firstFrame = requestAnimationFrame(ready);
      },
      { signal, once: true },
    );
    movie.addEventListener(
      "playing",
      () => {
        delete box.dataset.inspect;
        setMode("play");
        stopClock();
        watch();
      },
      { signal },
    );
    movie.addEventListener(
      "pause",
      () => {
        stopClock();
        if (!missing) setMode(movie.ended ? "replay" : "paused");
      },
      { signal },
    );
    movie.addEventListener(
      "ended",
      () => {
        wanted = false;
        stopClock();
        update(duration);
        setMode("replay");
      },
      { signal },
    );
    movie.addEventListener(
      "error",
      () => {
        if (signal.aborted || !movie.error) return;
        // Some WebKit media backends accept the MP4 over HTTP but refuse a
        // blob URL. Retry that same clip natively once, without a second player.
        if (source.startsWith("blob:") && !movie.dataset.ready) {
          URL.revokeObjectURL(source);
          source = clipBase(id) + ".mp4";
          movie.src = source;
          movie.load();
        } else unavailable();
      },
      { signal },
    );
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0].isIntersecting && entries[0].intersectionRatio >= 0.32;
        clearTimeout(lazy);
        if (visible) {
          // Wait for the cursor to settle before starting a download.
          lazy = window.setTimeout(sync, 170);
        } else sync();
      },
      { threshold: [0, 0.32] },
    );
    setMode("paused");
    delete box.dataset.inspect;
    update(0);
    line.removeAttribute("d");
    if (enabled) {
      observer.observe(box);
      fetch(clipBase(id) + ".json", { signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((track: Recording | null) => {
          if (
            signal.aborted ||
            !track ||
            !Array.isArray(track.samples) ||
            track.fps !== 30 ||
            track.samples.length !== duration * track.fps ||
            !track.samples.every(Number.isFinite)
          )
            return;
          data = track;
          const lo = Math.min(...track.samples),
            span = Math.max(0.0001, Math.max(...track.samples) - lo);
          const path = track.samples
            .map(
              (n, i) =>
                (i ? "L" : "M") +
                ((i * 480) / (track.samples.length - 1)).toFixed(1) +
                " " +
                (26 - ((n - lo) / span) * 22).toFixed(1),
            )
            .join("");
          line.setAttribute("d", path);
          update(position);
        })
        .catch(() => {
          /* The player still works without the optional sample strip. */
        });
    }
    return () => {
      controller.abort();
      observer.disconnect();
      clearTimeout(lazy);
      cancelAnimationFrame(firstFrame);
      stopClock();
      movie.pause();
      movie.removeAttribute("src");
      movie.load();
      if (source.startsWith("blob:")) URL.revokeObjectURL(source);
      delete movie.dataset.ready;
    };
  }, [id, enabled]);
  return { area, video, range, readout, clock, inspect, trace, mode, command };
}

type PlayerProps = {
  id: WorldId;
  ids: WorldId[];
  enabled: boolean;
  stopped: boolean;
  select: (id: WorldId) => void;
  choose: (id: WorldId) => void;
};
type HandState = {
  id: number;
  start: number;
  width: number;
  origin: number;
  speed: DragSpeed;
  moved: boolean;
};
export function ReelPlayer({ id, ids, enabled, stopped, select, choose }: PlayerProps) {
  const { area, video, range, readout, clock, inspect, trace, mode, command } = usePlayback(
    id,
    enabled,
  );
  const track = useRef<HTMLDivElement>(null);
  const hand = useRef<HandState | null>(null);
  const suppress = useRef(false);
  const widthAtStart = useRef(0);
  const [slide] = useState(
    () =>
      new Release((x) => {
        const strip = track.current;
        if (!strip) return;
        strip.style.transform = "translate3d(" + x + "px,0,0)";
        if (!x || Math.abs(x) < widthAtStart.current * 0.18) {
          if (strip.dataset.skip) delete strip.dataset.skip;
        } else {
          const side = x < 0 ? "next" : "prev";
          if (strip.dataset.skip !== side) strip.dataset.skip = side;
        }
      }),
  );
  const ghost = useRef<HTMLImageElement>(null);
  const shown = useRef(id);
  const swiped = useRef(false);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = id;
    const arrived = swiped.current;
    swiped.current = false;
    // A swipe has already carried the next picture in. Any other route
    // dissolves from the frame that was on screen.
    if (before === id || arrived || minimalMotion() || !ghost.current) return;
    ghost.current.src = imageOf(before);
    const fade = ghost.current.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 320,
      easing: "cubic-bezier(.32,.72,0,1)",
    });
    return () => fade.cancel();
  }, [id]);
  const index = ids.indexOf(id);
  const single = ids.length < 2;
  const neighbour = (step: number) => ids[(index + step + ids.length) % ids.length];
  const scene = APPLICATIONS.find((a) => a.id === id)!;
  const playing = mode === "play",
    unavailable = mode === "unavailable";
  const playLabel = unavailable
    ? "預覽無法播放"
    : playing
      ? "暫停預覽"
      : mode === "replay"
        ? "重播預覽"
        : "播放預覽";
  const VideoAction = playing ? Pause : mode === "replay" ? RotateCcw : Play;
  const channel = worldDisplay[id].right;
  const pick = (step: number, velocity = 0) => {
    if (single) return;
    const width = track.current!.clientWidth;
    widthAtStart.current = width;
    slide.to(
      -step * width,
      velocity,
      () => {
        swiped.current = true;
        select(neighbour(step));
      },
      38,
    );
  };
  const stop = () => {
    hand.current = null;
    slide.stop();
    slide.set(0);
  };
  useLayoutEffect(() => {
    stop();
    return () => slide.stop();
  }, [id, ids, slide]);
  useEffect(() => {
    window.addEventListener("resize", stop);
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("resize", stop);
      window.removeEventListener("blur", stop);
    };
  }, [slide]);
  function down(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || hand.current) return;
    suppress.current = false;
    if (single) return;
    slide.stop();
    hand.current = {
      id: e.pointerId,
      start: e.clientX,
      width: e.currentTarget.offsetWidth,
      origin: slide.position,
      speed: new DragSpeed(),
      moved: false,
    };
    widthAtStart.current = hand.current.width;
    hand.current.speed.add(e.timeStamp, slide.position);
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const grip = hand.current;
    if (!grip || grip.id !== e.pointerId) return 0;
    const dx = e.clientX - grip.start;
    if (!grip.moved && Math.abs(dx) < 4) return 0;
    grip.moved = true;
    const x = Math.max(-grip.width, Math.min(grip.width, grip.origin + dx));
    slide.set(x);
    return grip.speed.add(e.timeStamp, x);
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    const grip = hand.current;
    if (!grip || grip.id !== e.pointerId) return;
    const cancelled = e.type !== "pointerup";
    const v = cancelled ? 0 : move(e);
    hand.current = null;
    suppress.current = grip.moved || cancelled;
    const x = slide.position;
    if (
      !cancelled &&
      grip.moved &&
      Math.abs(x) > 12 &&
      (Math.abs(x) > 0.23 * grip.width || Math.abs(v) > 480) &&
      x * v >= -Math.abs(x) * 420
    )
      pick(x < 0 ? 1 : -1, v);
    else slide.to(0, v);
  }
  return (
    <div className="reel" data-id={id} ref={area}>
      <div className="reel-scene">
        <div className="reel-track" ref={track} aria-hidden="true">
          {!single && (
            <img className="previous-shot" draggable={false} src={imageOf(neighbour(-1))} alt="" />
          )}
          <img className="current-shot" draggable={false} src={imageOf(id)} alt="" />
          <video
            ref={video}
            muted
            playsInline
            preload="none"
            disablePictureInPicture
            tabIndex={-1}
          />
          <img ref={ghost} className="ghost-shot" draggable={false} alt="" />
          {!single && (
            <img className="next-shot" draggable={false} src={imageOf(neighbour(1))} alt="" />
          )}
        </div>
        <button
          type="button"
          className="reel-surface"
          aria-label={playLabel}
          aria-description={single ? undefined : "在預覽左右滑動切換場景"}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              pick(e.key === "ArrowLeft" ? -1 : 1);
            }
          }}
          onClick={(e) => {
            if (!suppress.current || e.detail === 0) command.current();
            suppress.current = false;
          }}
        />
        <div className="reel-corner">
          <Film size={15} />
          <span>{unavailable ? "靜態預覽" : "動態預覽"}</span>
          <b>
            <Roll value={pad(index + 1)} />
          </b>
          <i>/</i>
          {pad(ids.length)}
          {!single && (
            <em>
              <MoveHorizontal size={15} />
              左右滑動換景
            </em>
          )}
        </div>
        <div className="reel-inspect reel-corner" aria-hidden="true">
          <ScanLine size={17} />
          <b ref={inspect} />
        </div>
        {!single &&
          [-1, 1].map((step) => {
            const target = neighbour(step),
              Icon = step === 1 ? ArrowRight : ArrowLeft;
            return (
              <div
                key={step}
                className={"reel-target " + (step === 1 ? "next" : "prev")}
                aria-hidden="true"
              >
                <Icon size={18} />
                <b>{pad(ids.indexOf(target) + 1)}</b>
                <strong>{APPLICATIONS.find((a) => a.id === target)!.title}</strong>
              </div>
            );
          })}
        {!single && (
          <div className="reel-steps">
            <button type="button" onClick={() => pick(-1)} aria-label="上一個預覽">
              <SkipBack />
            </button>
            <button type="button" onClick={() => pick(1)} aria-label="下一個預覽">
              <SkipForward />
            </button>
          </div>
        )}
        <div className="reel-caption">
          <div key={id} aria-live="polite">
            <small>{worldDisplay[id].label}</small>
            <strong>{scene.title}</strong>
          </div>
          <button
            className="reel-enter"
            type="button"
            disabled={stopped}
            onClick={() => choose(id)}
          >
            <Play size={15} fill="currentColor" />
            <span>進入場景</span>
          </button>
        </div>
      </div>
      <div className="reel-transport">
        <button
          type="button"
          disabled={unavailable}
          aria-label={playLabel}
          title={playLabel}
          className="reel-play"
          onClick={() => command.current()}
        >
          <VideoAction size={17} fill={mode === "replay" ? "none" : "currentColor"} />
        </button>
        <div className="reel-scrub">
          <svg viewBox="0 0 480 30" preserveAspectRatio="none" aria-hidden="true">
            <path ref={trace} fill="none" vectorEffect="non-scaling-stroke" />
          </svg>
          <i>
            <GripVertical size={12} />
          </i>
          <input
            type="range"
            min="0"
            max={duration}
            defaultValue="0"
            step={1 / 30}
            disabled={unavailable}
            ref={range}
            aria-label="拖曳時間軸檢視預覽數據"
            onInput={(e) => command.current(e.currentTarget.valueAsNumber)}
          />
        </div>
        <span className="reel-clock" ref={clock} />
        <div className="reel-channel" title={channel[0]}>
          <small>{channel[0]}</small>
          <span ref={readout} />
        </div>
      </div>
      <div className="reel-hint">
        <Hand size={17} />
        <span>
          <b>進入後</b>
          {worldGuides[id].single}
        </span>
      </div>
    </div>
  );
}
