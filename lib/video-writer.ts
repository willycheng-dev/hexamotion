import { finalizeWebM } from "./webm-index";
import { waitForDevice, type RecorderSetup } from "./film-ready";
import type { ActuatorAudio } from "./actuator-audio";
import { canEncodeImage, checkPictureSupport, FilmEncoder, productionProfile } from "./film-encode";

export type Clip = {
  blob: Blob;
  url: string;
  filename: string;
  duration: number;
  width: number;
  height: number;
  audio: boolean;
};
export function filmName(extension: string) {
  return (
    "HEXAMOTION-" + new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-") + "." + extension
  );
}
function canStream() {
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    !!HTMLCanvasElement.prototype.captureStream
  );
}
export function canFilm() {
  return canEncodeImage() || canStream();
}
const rate = (w: number, h: number) => (w * h > 1250000 ? 14_500_000 : 8_500_000);

function validate(url: string, width: number, height: number) {
  return new Promise<number>((ok, bad) => {
    const el = document.createElement("video");
    const stop = () => {
      el.onloadeddata = null;
      el.onerror = null;
      window.clearTimeout(timeout);
      el.removeAttribute("src");
      el.load();
    };
    const fail = () => {
      stop();
      bad(new Error("No video track"));
    };
    const timeout = window.setTimeout(fail, 6500);
    el.muted = el.playsInline = true;
    el.preload = "auto";
    el.onerror = fail;
    el.onloadeddata = () => {
      if (el.videoWidth !== width || el.videoHeight !== height) {
        fail();
        return;
      }
      const seconds = el.duration;
      stop();
      ok(seconds);
    };
    el.src = url;
  });
}
function streamFormats(include: boolean) {
  const opus = include ? ",opus" : "";
  return [
    "video/webm;codecs=vp8" + opus,
    "video/webm;codecs=vp9" + opus,
    "video/webm",
    "video/mp4;codecs=avc1.420028" + (include ? ",mp4a.40.2" : ""),
    "video/mp4",
    "",
  ].filter((s) => !s || MediaRecorder.isTypeSupported(s));
}
// The first compressed frame can lag behind audio on a cold recorder,
// particularly with hardware video encoders. Prime with a private colour
// slate before the live clock starts. No user image or audio is involved.
const hot = new Set<string>();
async function prepareStream(w: number, h: number, signal: AbortSignal) {
  const name = w + "x" + h;
  if (hot.has(name)) return true;
  const slate = document.createElement("canvas");
  slate.width = w;
  slate.height = h;
  const context = slate.getContext("2d", { alpha: false });
  if (!context) return false;
  let clock: number | undefined;
  const stream = slate.captureStream(30);
  try {
    const recorder = new MediaRecorder(stream, {
      mimeType: streamFormats(false)[0],
      videoBitsPerSecond: rate(w, h),
    });
    let ready = false,
      started = 0;
    const done = new Promise<void>((ok) => {
      recorder.onstart = () => {
        started = performance.now();
      };
      recorder.onstop = () => ok();
      recorder.onerror = () => ok();
      recorder.ondataavailable = (e) => {
        if (e.data.size > 650 && !signal.aborted) ready = true;
      };
    });
    recorder.start(200);
    const start = performance.now();
    for (let n = 0; n < 260 && !ready && !document.hidden && !signal.aborted; n++) {
      context.fillStyle = n % 2 ? "#d2e4ee" : "#0b2132";
      context.fillRect(0, 0, w, h);
      (stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack).requestFrame?.();
      const elapsed = performance.now() - start;
      await new Promise((ok) => window.setTimeout(ok, elapsed < 900 || started ? 43 : 134));
      if (
        recorder.state === "inactive" ||
        elapsed > 22500 ||
        (started && performance.now() - started > 1200)
      )
        break;
    }
    if (recorder.state !== "inactive") recorder.stop();
    if (!signal.aborted)
      await Promise.race([
        done,
        new Promise((ok) => {
          clock = window.setTimeout(ok, 820);
        }),
      ]);
    if (ready && !signal.aborted) hot.add(name);
    return ready;
  } catch {
    return false;
  } finally {
    window.clearTimeout(clock);
    for (const t of stream.getTracks()) t.stop();
    slate.width = slate.height = 1;
  }
}

type Take = {
  start: number;
  seconds: number;
  output: HTMLCanvasElement;
  include: boolean;
  finish: (clip: Clip) => void;
  error: (message: string) => void;
};
/** The video tap never acquires a device or display. The native path gets
 * completed frames directly. Platforms without AVC/AAC use a stream. */
export class VideoWriter {
  private recorder?: MediaRecorder;
  private core?: FilmEncoder;
  private profile?: Awaited<ReturnType<typeof productionProfile>>;
  private take?: Take;
  private release?: () => void;
  private timeout = 0;
  private sealing = false;
  private fallback = false;
  get busy() {
    return !!this.take;
  }
  probe(width: number, height: number) {
    checkPictureSupport(width, height, rate(width, height));
  }
  async prepare(
    width: number,
    height: number,
    signal: AbortSignal,
    audio?: ActuatorAudio,
    status?: (stage: RecorderSetup) => void,
  ) {
    // Probe WebCodecs first. If a driver stalls, the slower MediaRecorder
    // path can still capture synchronized video without a page reload.
    const profile = this.fallback
      ? undefined
      : await waitForDevice(
          productionProfile(width, height, rate(width, height), audio),
          signal,
          1800,
        );
    if (signal.aborted) return false;
    if (!profile && canStream()) {
      status?.("stream");
      const active = await waitForDevice(prepareStream(width, height, signal), signal, 24000);
      if (signal.aborted) return false;
      if (!active) throw new Error("未收到影格。請重試錄影或改用截圖。");
    }
    if (signal.aborted) return false;
    this.profile = profile;
    return !!profile || canStream();
  }
  start(
    output: HTMLCanvasElement,
    seconds: number,
    audio: ActuatorAudio | undefined,
    done: (clip: Clip) => void,
    error: (s: string) => void,
  ) {
    if (this.busy) throw new Error("目前已有影片正在錄製。");
    const take = (this.take = {
      start: performance.now(),
      seconds,
      output,
      include: !!audio?.enabled,
      finish: done,
      error,
    });
    this.sealing = false;
    if (this.profile) {
      try {
        this.core = new FilmEncoder(this.profile, audio, () => this.reject(take));
        this.core.frame(output, 0);
      } catch {
        this.core?.close();
        this.core = undefined;
      }
    }
    if (!this.core) {
      if (!canStream()) {
        this.releaseAll();
        throw new Error("此瀏覽器不支援影片錄製，請使用新版 Chrome 或 Edge。");
      }
      try {
        this.stream(take, audio);
      } catch {
        this.releaseAll();
        throw new Error("影片編碼器未能啟動，請稍後再試。");
      }
    }
    this.timeout = window.setTimeout(
      () => this.stop(),
      Math.min(60.2, Math.max(0.6, seconds + 0.18)) * 1000,
    );
    return take.start;
  }
  frame(seconds: number) {
    if (
      !this.core ||
      !this.take ||
      this.sealing ||
      Math.round(seconds * 30) >= this.take.seconds * 30 - 1e-7
    )
      return;
    try {
      this.core.frame(this.take.output, seconds);
    } catch {
      this.reject(this.take);
    }
  }
  private stream(take: Take, audio?: ActuatorAudio) {
    const { include, output } = take;
    const chunks: Blob[] = [];
    const stream = output.captureStream(30);
    let cleanupAudio = () => {};
    let bytes = 0;
    this.release = () => {
      for (const track of stream.getTracks()) track.stop();
      cleanupAudio();
    };
    if (include && audio) {
      const dst = audio.context.createMediaStreamDestination();
      audio.compressor.connect(dst);
      cleanupAudio = () => {
        try {
          audio.compressor.disconnect(dst);
        } catch {
          /* context disposed */
        }
      };
      for (const track of dst.stream.getAudioTracks()) stream.addTrack(track);
    }
    // Prefer VP+Opus on the compatibility path. Some AVC MediaRecorder
    // implementations advertise both tracks but deliver only audio when
    // the first keyframe arrives after the audio initializer.
    for (const mimeType of streamFormats(include)) {
      try {
        this.recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: rate(output.width, output.height),
          ...(include ? { audioBitsPerSecond: 160000 } : {}),
        });
        break;
      } catch {
        /* advertised encoder unavailable */
      }
    }
    const r = this.recorder;
    if (!r) throw new Error("No encoder");
    r.ondataavailable = (e) => {
      if (e.data.size && this.take === take) {
        chunks.push(e.data);
        bytes += e.data.size;
        if (bytes > 136 * 1024 * 1024) this.stop();
      }
    };
    r.onerror = () => this.reject(take);
    r.onstop = () => {
      if (this.take !== take) return;
      if (!chunks.length) {
        this.reject(take);
        return;
      }
      const type = r.mimeType || chunks[0].type || "video/webm";
      void this.publish(take, new Blob(chunks, { type }));
    };
    r.start(2500);
    (stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack).requestFrame?.();
  }
  private reject(take: Take) {
    if (this.take !== take) return;
    if (this.core) this.fallback = canStream();
    this.releaseAll();
    take.error("影片錄製中斷，請縮短片長或關閉其他分頁後再試。");
  }
  private async publish(take: Take, blob: Blob) {
    if (this.take !== take) return;
    const {
      output: { width, height },
      include: audio,
    } = take;
    const elapsed = (performance.now() - take.start) * 0.001;
    const indexed = await finalizeWebM(blob);
    if (this.take !== take) return;
    if (indexed) {
      if ((audio && !indexed.hasAudio) || (elapsed > 0.75 && indexed.frames < 2)) {
        this.reject(take);
        return;
      }
      blob = indexed.blob;
    }
    const url = URL.createObjectURL(blob);
    let duration: number;
    try {
      const seconds = await validate(url, width, height);
      duration = Number.isFinite(seconds) && seconds > 0 ? seconds : elapsed;
    } catch {
      URL.revokeObjectURL(url);
      this.reject(take);
      return;
    }
    if (this.take !== take) {
      URL.revokeObjectURL(url);
      return;
    }
    const filename = filmName(blob.type.includes("mp4") ? "mp4" : "webm");
    this.releaseAll();
    take.finish({ blob, url, filename, duration, width, height, audio });
  }
  stop() {
    const take = this.take;
    if (!take || this.sealing) return;
    this.sealing = true;
    window.clearTimeout(this.timeout);
    if (this.core) {
      const t = Math.max(0, Math.min(take.seconds, (performance.now() - take.start) / 1000));
      void this.core
        .finish(t)
        .then((blob) => this.publish(take, blob))
        .catch(() => this.reject(take));
    } else if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop();
  }
  private releaseAll() {
    this.take = undefined;
    window.clearTimeout(this.timeout);
    this.core?.close();
    this.core = undefined;
    if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop();
    this.recorder = undefined;
    this.release?.();
    this.release = undefined;
    this.sealing = false;
  }
  dispose() {
    this.releaseAll();
  }
}
