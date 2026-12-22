import { useDragCapture } from "./drag-capture";
import {
  useEffect,
  useRef,
  useState,
  type RefObject,
  type PointerEvent,
  type CSSProperties,
} from "react";
import {
  AudioLines,
  Clapperboard,
  X,
  Move,
  Focus,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { maxShots, type CameraKey } from "../lib/cine-camera";
import { DEG, clamp } from "../lib/kinematics";
import type { WorldId } from "../lib/worlds/types";
import { timecode, type Rect, type Corner, filmGate } from "../lib/film-compositor";
import { GestureFeedback } from "./gesture-feedback";
import { useWorldGesture } from "./use-world-gesture";
import type { Movie } from "./director-model";

type Pair = [number, number];
type RectStyle = CSSProperties;
function space(m: Movie, r: Rect): RectStyle {
  return {
    left: (r.x / m.gate.w) * 100 + "%",
    top: (r.y / m.gate.h) * 100 + "%",
    width: (r.w / m.gate.w) * 100 + "%",
    height: (r.h / m.gate.h) * 100 + "%",
  };
}
function WorldTouch({ m, id, r }: { m: Movie; id: WorldId; r: Rect }) {
  const { props, room } = m;
  const stick = props.stick ?? { x: 0, y: 0 };
  const disable = room.locked || props.paused || props.sim.estop || props.expanded;
  const node = useWorldGesture(id, disable, stick, (x, y) => props.onInput?.(x, y));
  return (
    <div
      ref={node}
      data-world={id}
      data-disabled={disable}
      className="film-world"
      role="group"
      tabIndex={disable ? -1 : 0}
      aria-label="直接控制場景"
      style={space(m, r)}
    >
      <GestureFeedback id={id} value={stick} />
    </div>
  );
}
function ArrangeInset({ m, r }: { m: Movie; r: Rect }) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const [place, set] = useState<Corner | null>(null);
  const moved = useRef(false);
  const order: Corner[] = ["nw", "ne", "se", "sw"];
  const corner = m.format.corner ?? "ne";
  const hint = "拖動小窗可換角落";
  function drag(e: PointerEvent<HTMLButtonElement>) {
    const p = start.current;
    if (!p || p.id !== e.pointerId) return;
    if (!moved.current && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 5) return;
    moved.current = true;
    const box = e.currentTarget.parentElement!.getBoundingClientRect();
    const right = e.clientX > box.left + 0.5 * box.width;
    const high = e.clientY < box.top + 0.5 * box.height;
    const to = high ? (right ? "ne" : "nw") : right ? "se" : "sw";
    set(to);
    return to;
  }
  const stop = () => {
    start.current = null;
    set(null);
  };
  return (
    <>
      {place && (
        <span
          aria-hidden
          className="film-drop"
          style={space(m, filmGate({ ...m.format, corner: place }).rig!)}
        >
          <Move size={18} />
        </span>
      )}
      <button
        type="button"
        className="film-place"
        data-corner={corner}
        style={space(m, r)}
        title={hint}
        aria-label={hint}
        data-flying={!!place}
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
        onPointerDown={(e) => {
          if (e.button || start.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          moved.current = false;
          start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        }}
        onPointerMove={drag}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onPointerUp={(e) => {
          if (e.pointerId !== start.current?.id) return;
          const to = drag(e);
          stop();
          if (to && to !== corner) m.change({ corner: to });
        }}
        onClick={(e) => {
          if (!moved.current || !e.detail)
            m.change({ corner: order[(order.indexOf(corner) + 1) % 4] });
        }}
        onKeyDown={(e) => {
          const right = corner[1] === "e",
            high = corner[0] === "n";
          let to: Corner;
          if (e.key === "ArrowUp") to = right ? "ne" : "nw";
          else if (e.key === "ArrowDown") to = right ? "se" : "sw";
          else if (e.key === "ArrowLeft") to = high ? "nw" : "sw";
          else if (e.key === "ArrowRight") to = high ? "ne" : "se";
          else return;
          e.preventDefault();
          m.change({ corner: to });
        }}
      >
        <Move size={15} />
      </button>
    </>
  );
}
function CameraTouch({ m, r }: { m: Movie; r: Rect }) {
  const points = useRef(new Map<number, Pair>());
  const trace = useRef<{ a: Pair; b?: Pair; key: CameraKey } | null>(null);
  const node = useRef<HTMLDivElement>(null);
  const latest = useRef(m);
  latest.current = m;
  const interactive = !m.locked;
  const drag = useDragCapture(() => {
    for (const id of points.current.keys()) m.endEdit(id);
    points.current.clear();
    trace.current = null;
  }, interactive);
  function save() {
    const [a, b] = points.current.values(),
      room = m.room;
    trace.current = a ? { a, b, key: room.plan.keys[room.index] } : null;
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button || !interactive || points.current.size === 2) return;
    e.preventDefault();
    drag.start(e);
    e.currentTarget.focus({ preventScroll: true });
    points.current.set(e.pointerId, [e.clientX, e.clientY]);
    m.jump(m.room.index);
    save();
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const p = trace.current,
      contacts = points.current;
    if (!p || !interactive || !contacts.has(e.pointerId)) return;
    contacts.set(e.pointerId, [e.clientX, e.clientY]);
    const [a, b] = contacts.values(),
      k = p.key;
    const box = e.currentTarget.getBoundingClientRect();
    if (b && p.b) {
      const gap = (a: Pair, b: Pair) => Math.max(8, Math.hypot(a[0] - b[0], a[1] - b[1]));
      const x = ((a[0] + b[0] - p.a[0] - p.b[0]) * 0.5) / box.width;
      const y = ((a[1] + b[1] - p.a[1] - p.b[1]) * 0.5) / box.height;
      m.patch(
        {
          distance: (k.distance * gap(p.a, p.b)) / gap(a, b),
          height: k.height + y * 0.65,
          x: k.x + x * 0.66 * Math.sin(k.yaw * DEG),
          y: k.y - x * 0.66 * Math.cos(k.yaw * DEG),
        },
        "pan",
      );
    } else {
      const dx = (a[0] - p.a[0]) / box.width,
        dy = (a[1] - p.a[1]) / box.height;
      m.patch({ yaw: k.yaw - dx * 154, pitch: k.pitch + dy * 86 }, "camera");
    }
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (drag.finish(e)) move(e);
    if (points.current.delete(e.pointerId)) save();
  }
  useEffect(() => {
    const el = node.current;
    if (!el) return;
    function wheel(e: WheelEvent) {
      const m = latest.current;
      if (m.locked) return;
      e.preventDefault();
      m.patch(
        { distance: m.key.distance * Math.exp(clamp(e.deltaY * 0.0014, -0.19, 0.19)) },
        "zoom",
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  return (
    <div
      ref={node}
      className="film-aim"
      role="group"
      aria-label="拖曳環視，雙指平移與縮放"
      tabIndex={interactive ? 0 : -1}
      data-ready={interactive}
      style={space(m, r)}
      onPointerDown={down}
      onPointerMove={drag.track(move)}
      onPointerCancel={end}
      onPointerUp={end}
      onLostPointerCapture={end}
      onKeyDown={(e) => {
        if (!interactive) return;
        const x = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
        const y = Number(e.key === "ArrowUp") - Number(e.key === "ArrowDown");
        if (x || y) {
          e.preventDefault();
          m.patch({ yaw: m.key.yaw + 5 * x, pitch: m.key.pitch + 5 * y }, "keyboard");
        }
      }}
    >
      <Focus className="aim-mark" size={34} />
    </div>
  );
}
type Player = RefObject<HTMLVideoElement | null>;
async function playVideo(video: HTMLVideoElement, m: Movie) {
  try {
    if (!video.paused) {
      video.pause();
      return;
    }
    if (video.ended) video.currentTime = 0;
    await video.play();
  } catch {
    m.fail("無法播放影片，請先下載到裝置。");
  }
}
function Playback({ m, player }: { m: Movie; player: Player }) {
  const clip = m.print!.clip;
  useEffect(() => {
    const el = player.current!;
    const quiet = () => {
      if (document.hidden) el.pause();
    };
    document.addEventListener("visibilitychange", quiet);
    return () => {
      el.pause();
      document.removeEventListener("visibilitychange", quiet);
    };
  }, [player]);
  return (
    <video
      playsInline
      src={clip.url}
      ref={player}
      preload="auto"
      aria-label="成片預覽"
      onClick={(e) => void playVideo(e.currentTarget, m)}
      onLoadedMetadata={(e) => {
        const video = e.currentTarget;
        if (video.duration === Infinity) {
          // Resolve the final timestamp on WebM implementations without an index.
          video.addEventListener(
            "durationchange",
            () => {
              if (isFinite(video.duration)) video.currentTime = 0;
            },
            { once: true },
          );
          video.currentTime = 1e8;
        }
      }}
    />
  );
}
function ViewerKeys({ m, player }: { m: Movie; player: Player }) {
  const [playing, setPlaying] = useState(false);
  const [mute, setMute] = useState(false);
  const counter = useRef<HTMLTimeElement>(null);
  const scrub = useRef<HTMLInputElement>(null);
  const clip = m.print!.clip;
  const toggle = playing ? "暫停影片" : "播放影片";
  const speaker = mute ? "開啟影片聲音" : "將影片靜音";
  useEffect(() => {
    const bar = scrub.current!,
      time = counter.current!,
      v = player.current!;
    let raf = 0;
    function draw() {
      const duration = isFinite(v.duration) && v.duration > 0 ? v.duration : clip.duration;
      const done = clamp(v.currentTime / duration, 0, 1);
      const value = timecode(done * duration);
      time.textContent = value;
      bar.value = String(done);
      bar.setAttribute("aria-valuetext", value);
      bar.style.setProperty("--view", done * 100 + "%");
    }
    function tick() {
      draw();
      if (!v.paused && !v.ended) raf = requestAnimationFrame(tick);
    }
    function change() {
      cancelAnimationFrame(raf);
      setPlaying(!v.paused && !v.ended);
      setMute(v.muted);
      tick();
    }
    const events = [
      "play",
      "pause",
      "ended",
      "volumechange",
      "loadeddata",
      "seeked",
      "durationchange",
    ];
    for (const name of events) v.addEventListener(name, change);
    change();
    return () => {
      cancelAnimationFrame(raf);
      for (const name of events) v.removeEventListener(name, change);
    };
  }, [clip, player]);
  return (
    <div className="film-player" data-running={playing}>
      <button
        data-player="play"
        title={toggle}
        aria-label={toggle}
        onClick={() => void playVideo(player.current!, m)}
      >
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </button>
      <input
        ref={scrub}
        type="range"
        data-player="seek"
        min={0}
        max={1}
        step={0.0001}
        defaultValue={0}
        aria-label="影片進度"
        onChange={(e) => {
          const v = player.current!;
          if (isFinite(v.duration)) v.currentTime = v.duration * Number(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const v = player.current!;
            v.pause();
            v.currentTime = Math.max(0, v.currentTime + (e.key === "ArrowRight" ? 1 : -1) / 30);
          }
        }}
      />
      <time ref={counter}>00:00:00</time>
      {clip.audio && (
        <button
          data-player="mute"
          title={speaker}
          aria-label={speaker}
          aria-pressed={mute}
          onClick={() => {
            const v = player.current!;
            v.muted = !v.muted;
          }}
        >
          {mute ? <VolumeX /> : <Volume2 />}
        </button>
      )}
      <div className="film-back">
        <button title="回到拍攝" aria-label="回到拍攝" onClick={() => m.review(null)}>
          <RotateCcw size={16} />
          <span>回到拍攝</span>
        </button>
      </div>
    </div>
  );
}
/** Whole-second labels, as many as the lane can carry without crowding. */
const marks = (duration: number) => {
  const step = duration > 20 ? 10 : duration > 8 ? 5 : duration > 3 ? 2 : 1;
  const out: number[] = [];
  for (let t = 0; t <= duration + 1e-6; t += step) out.push(t);
  return out;
};

export function FilmMonitor({ m }: { m: Movie }) {
  const { room, gate, props, print, format } = m;
  const player = useRef<HTMLVideoElement>(null);
  const dim = print?.clip;
  const aspect = dim ? dim.width / dim.height : gate.w / gate.h;
  const id = props.stage?.id;
  const [trigger, active] = [room.recording, !!gate.world && room.medium === "live"];
  const arrange = gate.inset && m.tab === "frame" && !m.locked && !m.solo;
  const help = print
    ? print.label
    : props.sim.estop
      ? "制動中"
      : !room.subject
        ? "找不到可追蹤的球，暫時取景台面。"
        : arrange
          ? "拖動小窗可換角落"
          : active && gate.rig && !trigger
            ? "拖動場景操控，拖動平台換角度"
            : active
              ? "直接拖動場景操作"
              : !gate.rig
                ? "回看場景動作"
                : trigger
                  ? "拍攝中"
                  : "拖曳環視，雙指平移與縮放";
  return (
    <section
      className="film-left"
      data-stage={print ? "file" : room.medium}
      data-rate={room.trim.speed}
    >
      <div className="film-monitor">
        <div className="film-aperture" style={{ "--aspect": aspect } as CSSProperties}>
          <canvas ref={m.canvas} aria-label="導播畫面" hidden={!!print} />
          {print?.still ? (
            <img className="film-still" alt={print.label} src={print.clip.url} draggable={false} />
          ) : print ? (
            <Playback key={print.clip.url} player={player} m={m} />
          ) : (
            <>
              {gate.world && id && <WorldTouch m={m} id={id} r={gate.world} />}
              {gate.rig &&
                (arrange ? (
                  <ArrangeInset m={m} r={gate.rig} />
                ) : (
                  <CameraTouch m={m} r={gate.rig} />
                ))}
            </>
          )}
        </div>
        {m.busy && (
          <div className="film-arm">
            {m.stageWait === "audio" ? <AudioLines size={18} /> : <Clapperboard size={18} />}
            <span role="status">
              {m.stageWait === "audio"
                ? "啟動聲音…"
                : m.stageWait === "stream"
                  ? "等待第一格畫面…"
                  : "準備編碼器…"}
            </span>
            <button type="button" onClick={m.leave} aria-label="取消準備錄影" title="取消準備錄影">
              <X size={17} />
            </button>
          </div>
        )}
      </div>
      <div className="film-monitor-foot">
        <b>
          {print
            ? dim!.width + " × " + dim!.height
            : trigger
              ? "REC"
              : room.source
                ? "REPLAY"
                : "LIVE"}
        </b>
        <span>{help}</span>
        <small>
          {print?.still
            ? "PNG"
            : dim
              ? dim.duration.toFixed(1) + " s"
              : format.quality === "full"
                ? "FHD"
                : "HD"}
        </small>
      </div>
      {print?.still ? (
        <div className="film-back">
          <button onClick={() => m.review(null)}>
            <RotateCcw />
            回到拍攝
          </button>
        </div>
      ) : print ? (
        <ViewerKeys key={print.clip.url} player={player} m={m} />
      ) : (
        <EditTrack m={m} />
      )}
    </section>
  );
}
function EditTrack({ m }: { m: Movie }) {
  const { plan, room, index, count, locked } = m;
  const line = useRef<HTMLDivElement>(null);
  const timer = useRef<HTMLElement>(null);
  useEffect(() => {
    let handle = 0;
    const lane = line.current?.parentElement,
      bar = line.current?.querySelector("input");
    if (!room.playing || !bar || !lane) return;
    const tick = () => {
      if (timer.current) timer.current.textContent = timecode(room.elapsed);
      lane.style.setProperty("--pos", room.u * 100 + "%");
      bar.value = String(room.u);
      if (room.playing) handle = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(handle);
  }, [room, room.playing]);
  const grip = useRef<{ id: number; x: number; at: number; i: number } | null>(null);
  const keys = useDragCapture(() => {
    if (grip.current) m.endEdit(grip.current.id);
    grip.current = null;
  }, locked);
  function reposition(e: PointerEvent<HTMLButtonElement>) {
    const drag = grip.current;
    if (drag?.id !== e.pointerId) return;
    const dx = (e.clientX - drag.x) / line.current!.clientWidth;
    if (Math.abs(e.clientX - drag.x) > 2) m.reframe(drag.i, drag.at + dx);
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerId !== grip.current?.id) return;
    if (keys.finish(e)) reposition(e);
    grip.current = null;
  }
  const label = room.playing ? "暫停運鏡" : "預覽運鏡";
  return (
    <div
      className="film-cut"
      data-count={count}
      data-position={index}
      data-play={room.playing}
      data-clock={room.elapsed.toFixed(3)}
    >
      <div className="film-cut-row">
        <button
          className="film-step"
          data-go="prev"
          disabled={locked}
          aria-label="上一個鏡位"
          title="上一個鏡位"
          onClick={() => m.jump(index - 1)}
        >
          <SkipBack />
        </button>
        <button
          className="film-roll"
          data-go="play"
          disabled={locked || m.props.sim.estop}
          aria-label={label}
          title={label}
          onClick={() => {
            room.play();
            m.refresh();
          }}
        >
          {room.playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <button
          className="film-step"
          data-go="next"
          disabled={locked}
          aria-label="下一個鏡位"
          title="下一個鏡位"
          onClick={() => m.jump(index + 1)}
        >
          <SkipForward />
        </button>
        <time>
          <b ref={timer}>{timecode(room.elapsed)}</b>
          <span> / {timecode(room.duration)}</span>
        </time>
        <button
          className="film-add"
          data-go="add"
          disabled={locked || count >= maxShots}
          onClick={m.add}
          title="在時間軸加入鏡位"
          aria-label="在時間軸加入鏡位"
        >
          <Plus />
          <span>加入鏡位</span>
        </button>
      </div>
      <div className="film-lane" style={{ "--pos": room.u * 100 + "%" } as CSSProperties}>
        <div ref={line} className="film-ruler">
          <input
            type="range"
            data-seek="camera"
            aria-label="運鏡時間"
            aria-valuetext={timecode(room.elapsed)}
            min={0}
            max={1}
            step={0.0001}
            value={room.u}
            disabled={locked}
            onChange={(e) => m.seek(+e.target.value)}
          />
          <i />
          <span className="film-spans" aria-hidden="true">
            {plan.keys.slice(1).map((k, i) => {
              const from = plan.keys[i].u;
              return (
                <span
                  key={i}
                  data-now={room.u >= from && room.u <= k.u}
                  style={{ left: from * 100 + "%", width: (k.u - from) * 100 + "%" }}
                >
                  <small>
                    K{i + 1}–{i + 2}
                    <b>{((k.u - from) * room.duration).toFixed(1)} s</b>
                  </small>
                </span>
              );
            })}
          </span>
          <span className="film-scale" aria-hidden="true">
            {marks(room.duration).map((t) => (
              <small key={t} style={{ left: (t / room.duration) * 100 + "%" }}>
                {t}s
              </small>
            ))}
          </span>
          <span className="film-head" aria-hidden="true" />
          <b className="film-time" aria-hidden="true">
            {timecode(room.elapsed)}
          </b>
          {plan.keys.map((k, i) => (
            <button
              key={i}
              data-node={i}
              aria-pressed={index === i}
              disabled={locked}
              style={{ left: k.u * 100 + "%" }}
              title={"K" + (i + 1) + " · " + timecode(k.u * room.duration)}
              aria-label={"K" + (i + 1) + " · " + timecode(k.u * room.duration)}
              onPointerDown={(e) => {
                if (grip.current || e.button || !e.isPrimary) return;
                keys.start(e);
                grip.current = { id: e.pointerId, x: e.clientX, at: k.u, i };
                m.jump(i);
              }}
              onPointerMove={keys.track(reposition)}
              onPointerCancel={release}
              onPointerUp={release}
              onLostPointerCapture={release}
              onClick={() => m.jump(i)}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  m.reframe(i, k.u + (e.key === "ArrowLeft" ? -1 : 1) / (30 * room.duration));
                }
              }}
            >
              <b />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
