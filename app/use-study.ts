import { useEffect, useRef, useState } from "react";
import { runStudy, type Study, type Trial, type Tone, type Update } from "../lib/studies";

type Channel = "worker" | "cooperative";
type Task = {
  status: "idle" | "running" | "ready" | "interrupted" | "error";
  via: Channel;
  source?: Study;
  trials: Trial[];
  tones: Tone[];
  progress: number;
  error?: string;
};
const fresh = (): Task => ({ status: "idle", via: "worker", progress: 0, trials: [], tones: [] });
export type Runner = ReturnType<typeof useStudy>;

/**
 * A study owns a separate physics world. Teardown invalidates every queued
 * result, including a worker already replaced by the cooperative path.
 */
export function useStudy(visible: boolean) {
  const [state, put] = useState(fresh);
  const job = useRef<AbortController | null>(null);
  function cancel() {
    if (!job.current) return;
    job.current.abort();
    job.current = null;
    put((v) => ({ ...v, status: "interrupted" }));
  }
  useEffect(() => {
    if (!visible) cancel();
  }, [visible]);
  useEffect(
    () => () => {
      job.current?.abort();
      job.current = null;
    },
    [],
  );
  function start(source: Study) {
    if (!visible) return;
    job.current?.abort();
    const op = new AbortController(),
      { signal } = op;
    job.current = op;
    let worker: Worker | undefined,
      mode: Channel = "worker";
    let last = -1;
    const stop = () => {
      worker?.terminate();
      worker = undefined;
    };
    signal.addEventListener("abort", stop, { once: true });
    const send = (data: Update) => {
      if (signal.aborted || job.current !== op) return;
      if (data.type === "done" || data.type === "error") {
        stop();
        job.current = null;
      }
      if (data.type === "progress") {
        const next = Math.floor(data.progress * 100);
        if (next === last) return;
        last = next;
      }
      put((prev) => {
        if (data.type === "trial") return { ...prev, trials: [...prev.trials, data.value] };
        if (data.type === "tone") return { ...prev, tones: [...prev.tones, data.value] };
        if (data.type === "progress") return { ...prev, progress: data.progress };
        if (data.type === "error") return { ...prev, status: "error", error: data.message };
        return { ...prev, status: "ready", progress: 1 };
      });
    };
    const begin = (via: Channel) => put({ ...fresh(), source, status: "running", via });
    const retry = () => {
      if (signal.aborted || job.current !== op || mode === "cooperative") return;
      stop();
      mode = "cooperative";
      last = -1;
      begin(mode);
      void runStudy(source, send, signal, true).catch((err: unknown) => {
        if (!signal.aborted) send({ type: "error", message: String(err) });
      });
    };
    begin(mode);
    try {
      worker = new Worker(new URL("../lib/study-worker.ts", import.meta.url), {
        type: "module",
        name: "HEXAMOTION / " + source.type,
      });
      worker.onmessage = (e: MessageEvent<Update>) => {
        if (mode === "worker") send(e.data);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        retry();
      };
      worker.onmessageerror = retry;
      worker.postMessage(source);
    } catch {
      retry();
    }
  }
  return { ...state, running: state.status === "running", start, cancel };
}
