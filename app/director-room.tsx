import { createPortal } from "react-dom";
import {
  Camera,
  Clapperboard,
  CircleStop,
  Download,
  Pause,
  Play,
  Square,
  Maximize2,
  Minimize2,
  Share2,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { pulse } from "../lib/render-profile";
import { FilmMonitor } from "./film-monitor";
import { useDirector, type Movie, type RoomProps } from "./director-model";
import { Controls } from "./director-controls";
import { saveBlob } from "./save-blob";
import "./director.css";
import "./v9/director.css";

function Transport({ m }: { m: Movie }) {
  const { props, room, plan, locked, busy, print, running } = m;
  const { sim } = props;
  const flag = busy ? "取消準備錄影" : running ? "停止錄影" : "開始錄影";
  const audio = plan.audio ? "錄製聲音" : "靜音錄製";
  const freeze = props.paused ? "繼續模擬" : "暫停模擬";
  if (print) {
    const c = print.clip;
    const shareLabel = print.still ? "分享圖片" : "分享影片";
    const saveLabel = print.still ? "儲存 PNG" : "下載影片";
    const payload =
      typeof navigator.share === "function" && typeof File !== "undefined"
        ? {
            files: [new File([c.blob], c.filename, { type: c.blob.type.split(";")[0] })],
            title: "HEXAMOTION · " + print.label,
          }
        : null;
    const share = payload && navigator.canShare?.(payload);
    return (
      <div className="film-capture">
        <time>{(c.blob.size / 1048576).toFixed(1)} MiB</time>
        {share && (
          <button
            data-action="share"
            title={shareLabel}
            aria-label={shareLabel}
            onClick={() =>
              void navigator.share(payload).catch((e) => {
                if (e.name !== "AbortError") m.tell("可以先下載檔案，再從裝置分享。");
              })
            }
          >
            <Share2 />
          </button>
        )}
        <button className="ct-save" data-save="latest" onClick={() => saveBlob(c.filename, c.blob)}>
          <Download />
          {saveLabel}
        </button>
      </div>
    );
  }
  return (
    <div className="film-capture">
      {!room.source ? (
        <button
          data-shutter="hold"
          aria-label={freeze}
          title={freeze}
          onClick={props.pause}
          disabled={props.expanded || sim.estop || props.scoring}
        >
          {props.paused ? <Play /> : <Pause />}
          <span>{props.paused ? "繼續模擬" : "暫停模擬"}</span>
        </button>
      ) : (
        <button
          className="ct-rate"
          data-shutter="rate"
          disabled={locked}
          onClick={() => m.select("source")}
          aria-label="回放速度"
        >
          {room.trim.speed}×
        </button>
      )}
      {m.video ? (
        <button
          data-shutter="audio"
          aria-pressed={plan.audio}
          aria-label={audio}
          title={audio}
          disabled={locked || typeof AudioContext === "undefined"}
          onClick={() => {
            plan.audio = !plan.audio;
            pulse();
            m.refresh();
          }}
        >
          {plan.audio ? <Volume2 /> : <VolumeX />}
          <span>{audio}</span>
        </button>
      ) : (
        <span className="ct-limit" title="瀏覽器不支援影片編碼，仍可匯出 PNG。" role="status">
          <VideoOff size={16} />
          <span>無法錄影</span>
        </span>
      )}
      <button
        className={m.video ? undefined : "ct-still"}
        data-shutter="photo"
        title="匯出 PNG"
        aria-label="匯出 PNG"
        onClick={() => void m.camera()}
        disabled={busy}
      >
        <Camera />
        {m.video ? <span>PNG</span> : <b>PNG</b>}
      </button>
      {m.video && (
        <button
          className="ct-live"
          data-shutter="record"
          aria-busy={busy}
          aria-pressed={room.recording}
          onClick={() => void m.record()}
          title={flag}
          aria-label={flag}
          disabled={sim.estop || room.duration < 0.3}
        >
          <i>{running && !busy ? <Square size={12} fill="currentColor" /> : null}</i>
          <span>{busy ? "取消" : running ? "停止" : "錄影"}</span>
          <time>
            {(running ? Math.max(0, room.duration - room.elapsed) : room.duration).toFixed(
              room.source || running ? 1 : 0,
            )}{" "}
            s
          </time>
        </button>
      )}
    </div>
  );
}
export default function DirectorRoom(props: RoomProps) {
  const m = useDirector(props);
  const { sim } = props;
  const emergency = sim.estop ? "解除制動" : "緊急停止";
  const monitor = m.solo ? "顯示工具" : "放大監看";
  const message =
    m.error ||
    m.note ||
    (m.video && !m.print && m.room.duration < 0.3 ? "片段太短，請調整剪輯範圍或速度。" : "");
  return createPortal(
    <dialog
      ref={m.root}
      className="director-portal"
      data-solo={m.solo}
      data-location={props.location}
      data-film={m.tab}
      data-format={m.format.ratio}
      data-composition={m.format.layout}
      data-overlay={m.format.overlay}
      data-setup={m.stageWait || "idle"}
      data-writing={m.room.recording}
      data-viewing={!!m.print}
      aria-labelledby="film-title"
      onPointerDownCapture={(e) => {
        if ((e.target as Element).closest(".film-aim,[data-node],[data-film-slider]"))
          m.beginEdit(e.pointerId);
      }}
      onPointerUp={(e) => m.endEdit(e.pointerId)}
      onPointerCancel={(e) => m.endEdit(e.pointerId)}
      onLostPointerCapture={(e) => m.endEdit(e.pointerId)}
      onCancel={(e) => {
        e.preventDefault();
        if (m.solo && !m.running) m.toggleMonitor();
        else m.leave();
      }}
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing)
          return;
        if (e.key.toLowerCase() === "e" && !sim.estop) {
          e.preventDefault();
          m.brake();
          return;
        }
        if (
          e.key.toLowerCase() === "f" &&
          !e.repeat &&
          !(e.target as HTMLElement).closest("video")
        ) {
          e.preventDefault();
          m.toggleMonitor();
          return;
        }
        if ((e.target as HTMLElement).closest("input,button,a,video,select,.console-fly")) return;
        if (e.code === "Space" && !m.locked) {
          e.preventDefault();
          m.room.play();
          m.refresh();
        }
      }}
    >
      <header className="film-bar">
        <div className="film-identity">
          <Clapperboard />
          <h1 id="film-title">導播台</h1>
          <i />
          <b>{props.title}</b>
        </div>
        <div className="film-bar-tools">
          <button
            className="film-expand"
            aria-pressed={m.solo}
            title={monitor}
            aria-label={monitor}
            aria-keyshortcuts="F"
            onClick={m.toggleMonitor}
          >
            {m.solo ? <Minimize2 /> : <Maximize2 />}
            <span>{monitor}</span>
          </button>
          <button
            className="estop"
            aria-keyshortcuts="E"
            aria-pressed={sim.estop}
            title={emergency}
            aria-label={emergency}
            onClick={m.brake}
          >
            <CircleStop />
            <span>{emergency}</span>
          </button>
          <button
            className="film-close"
            data-film-close=""
            aria-label={
              m.busy ? "取消準備錄影" : m.running ? "停止錄影" : m.print ? "回到拍攝" : "關閉導播台"
            }
            title={
              m.busy ? "取消準備錄影" : m.running ? "停止錄影" : m.print ? "回到拍攝" : "關閉導播台"
            }
            onClick={m.leave}
          >
            {m.running ? <Square fill="currentColor" /> : <X />}
          </button>
        </div>
      </header>
      <div className="film-grid">
        <FilmMonitor m={m} />
        <Controls m={m} />
        <Transport m={m} />
      </div>
      {!!message && (
        <div className="film-toast" role="status" data-error={!!m.error}>
          {message}
          {m.error && (
            <button aria-label="關閉" onClick={() => m.fail("")}>
              <X size={16} />
            </button>
          )}
        </div>
      )}
    </dialog>,
    document.fullscreenElement ?? document.body,
  );
}
