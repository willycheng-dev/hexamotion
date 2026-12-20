import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { CircleStop, MonitorCheck, MonitorPause, Play, RefreshCw } from "lucide-react";
import type { GraphicsRecovery } from "../lib/graphics-recovery";
import { cancelLivePointers } from "../lib/touch-surface";

/** Keep this above any of the native lab, instructor or director windows.
 * Rapier, the editor and the camera stay mounted underneath while gated. */
export function GraphicsNotice({
  recovery,
  brake,
  stopped,
}: {
  recovery: GraphicsRecovery;
  brake: () => void;
  stopped: boolean;
}) {
  const fault = useSyncExternalStore(recovery.subscribe, recovery.getSnapshot);
  const modal = useRef<HTMLDialogElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const [fallback, show] = useState(false);
  const [retrying, retry] = useState(false);
  const active = !!fault;
  const ready = fault?.phase === "ready";
  useLayoutEffect(() => {
    if (!active) return;
    const el = modal.current!;
    cancelLivePointers();
    el.showModal();
    primary.current?.focus({ preventScroll: true });
    return () => el.close();
  }, [active]);
  useEffect(() => {
    if (!active || ready) {
      show(false);
      retry(false);
      return;
    }
    const t = setTimeout(() => show(true), 8500);
    return () => clearTimeout(t);
  }, [active, ready]);
  useEffect(() => {
    if (!retrying) return;
    const t = setTimeout(() => retry(false), 2500);
    return () => clearTimeout(t);
  }, [retrying]);
  if (!fault) return null;
  const failed = fault.phase === "failed";
  const what = fault.platform ? (fault.world ? "平台與場景" : "六軸平台") : "應用場景";
  const state = ready ? "畫面已恢復" : failed ? "尚未恢復畫面" : "正在恢復畫面";
  return createPortal(
    <dialog
      ref={modal}
      className="gx-recovery"
      data-status={fault.phase}
      aria-labelledby="gx-title"
      aria-describedby="gx-detail"
      onCancel={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (
          e.key.toLowerCase() === "e" &&
          !e.metaKey &&
          !e.ctrlKey &&
          !e.altKey &&
          !e.repeat &&
          !stopped
        ) {
          e.preventDefault();
          brake();
        }
      }}
    >
      <div className="gx-status">
        {ready ? <MonitorCheck /> : <MonitorPause />}
        <span>{what}</span>
        <button className="gx-stop" aria-pressed={stopped} disabled={stopped} onClick={brake}>
          <CircleStop />
          {stopped ? "已制動" : "緊急停止"}
        </button>
      </div>
      <h2 id="gx-title" role="status">
        {state}
      </h2>
      <p id="gx-detail">
        {ready
          ? stopped
            ? "制動仍然有效，回到控制臺後可以手動解除。"
            : "進度已保留。繼續後，模擬將回到中斷前的狀態。"
          : "裝置中斷了 3D 顯示，模擬已暫停。請保留這個分頁，等待畫面恢復。"}
      </p>
      <button
        type="button"
        className="gx-primary"
        ref={primary}
        aria-disabled={retrying && !ready}
        onClick={() => {
          if (ready) recovery.resume();
          else if (!retrying) {
            retry(true);
            recovery.retry();
          }
        }}
      >
        {ready ? <Play /> : <RefreshCw />}
        {ready ? "回到控制臺" : retrying ? "等待裝置回應" : "重試顯示"}
      </button>
      {!ready && (fallback || failed) && (
        <button className="gx-reload" onClick={() => window.location.reload()}>
          重新載入網頁，放棄未儲存的進度
        </button>
      )}
    </dialog>,
    document.body,
  );
}
