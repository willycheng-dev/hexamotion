import type { ActuatorAudio } from "./actuator-audio";
import { mp4File, type Picture, type Sound } from "./iso-media";

type Profile = { visual: VideoEncoderConfig; audio?: AudioEncoderConfig };
const taps = new WeakMap<AudioContext, Promise<void>>();
function bus(context: AudioContext) {
  let module = taps.get(context);
  if (!module) {
    module = context.audioWorklet.addModule(new URL("./film-tap.js", import.meta.url));
    taps.set(context, module);
    module.catch(() => taps.delete(context));
  }
  return module;
}
export function canEncodeImage() {
  return typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";
}
function pictureConfig(width: number, height: number, bitrate: number): VideoEncoderConfig {
  // Baseline AVC disallows reordered B-frames. Level 4.0 covers 1080p
  // at 30 Hz in either orientation, as well as the 1440 square gate.
  return {
    codec: "avc1.420028",
    width,
    height,
    bitrate,
    framerate: 30,
    latencyMode: "realtime",
    avc: { format: "avc" },
  };
}

// Asking the driver for its available codecs may take several seconds
// the first time. Begin that read-only check when Director opens. No
// screen capture, new encoder, camera or sound is started at this point.
let preflight = false;
export function checkPictureSupport(width: number, height: number, bitrate: number) {
  if (preflight || !canEncodeImage()) return;
  preflight = true;
  try {
    void VideoEncoder.isConfigSupported(pictureConfig(width, height, bitrate)).catch(() => {});
  } catch {
    /* re-check when the user starts a take */
  }
}

async function supported(config: VideoEncoderConfig) {
  try {
    return (await VideoEncoder.isConfigSupported(config)).supported ? config : undefined;
  } catch {
    return;
  }
}
async function chooseEncoder(visual: VideoEncoderConfig) {
  // AVC can be encoded in software while a cold hardware driver is still
  // starting. Do not choose a fallback if the default is already ready.
  let timer: number | undefined;
  const ordinary = supported(visual);
  try {
    const first = await Promise.race([
      ordinary,
      new Promise<false>((ok) => {
        timer = window.setTimeout(() => ok(false), 300);
      }),
    ]);
    if (first !== false) return first;
    return await Promise.race([
      ordinary,
      supported({
        ...visual,
        hardwareAcceleration: "prefer-software",
        latencyMode: "quality",
      }).then((v) => v || ordinary),
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}
export async function productionProfile(
  width: number,
  height: number,
  bitrate: number,
  source?: ActuatorAudio,
) {
  if (!canEncodeImage()) return;
  try {
    const visual = await chooseEncoder(pictureConfig(width, height, bitrate));
    if (!visual) return;
    if (!source) return { visual };
    const { sampleRate } = source.context;
    if (
      typeof AudioEncoder === "undefined" ||
      typeof AudioData === "undefined" ||
      typeof AudioWorkletNode === "undefined" ||
      !source.context.audioWorklet ||
      ![48000, 44100].includes(sampleRate)
    )
      return;
    const audio: AudioEncoderConfig = {
      codec: "mp4a.40.2",
      numberOfChannels: 2,
      sampleRate,
      bitrate: 160000,
    };
    if (!(await AudioEncoder.isConfigSupported(audio)).supported) return;
    await bus(source.context);
    return { visual, audio };
  } catch {
    return;
  }
}
function copy(config: AllowSharedBufferSource) {
  if (ArrayBuffer.isView(config))
    return new Uint8Array(new Uint8Array(config.buffer, config.byteOffset, config.byteLength));
  return new Uint8Array(new Uint8Array(config));
}
function sample(chunk: EncodedAudioChunk | EncodedVideoChunk) {
  const data = new Uint8Array(chunk.byteLength);
  chunk.copyTo(data);
  return { us: chunk.timestamp, key: chunk.type === "key", data };
}

/** Drive encoding directly from finished compositions, with a shared
 * time origin for the two encoders. A held frame extends to the next
 * timestamp instead of compressing time on a slower display. */
export class FilmEncoder {
  private bus?: AudioWorkletNode;
  private source?: ActuatorAudio;
  private picture: Picture;
  private sound?: Sound;
  private video: VideoEncoder;
  private alternate?: VideoEncoder;
  private audio?: AudioEncoder;
  private index = -1;
  private total = 0;
  private failed = false;
  private closed = false;
  private finishing = false;
  constructor(profile: Profile, source: ActuatorAudio | undefined, abort: () => void) {
    const { visual, audio } = profile;
    this.source = source;
    const fault = () => {
      if (this.failed || this.closed) return;
      this.failed = true;
      if (!this.finishing) abort();
    };
    const pict: Picture = {
      width: visual.width,
      height: visual.height,
      samples: [],
      config: new Uint8Array(),
    };
    this.picture = pict;
    const create = () =>
      new VideoEncoder({
        error: fault,
        output: (chunk, meta) => {
          if (this.closed || this.failed) return;
          const config = meta?.decoderConfig?.description;
          if (config) {
            const next = copy(config);
            if (
              pict.config.length &&
              (pict.config.length !== next.length || next.some((v, i) => v !== pict.config[i]))
            ) {
              fault();
              return;
            }
            pict.config = next;
          }
          pict.samples.push(sample(chunk));
          this.total += chunk.byteLength;
          if (this.total > 136 * 1024 * 1024) fault();
        },
      });
    this.video = create();
    try {
      this.video.configure(visual);
      // On a cold driver the 1080p software encoder can take >33 ms per
      // sample. Distribute closed groups of pictures across two CPU lanes
      // on machines with ample threads. Neither lane needs frames from the
      // other and both must advertise the very same AVC configuration.
      if (
        visual.hardwareAcceleration === "prefer-software" &&
        visual.width * visual.height > 1550000 &&
        navigator.hardwareConcurrency >= 12
      ) {
        const second = create();
        try {
          second.configure(visual);
          this.alternate = second;
        } catch {
          if (second.state !== "closed") second.close();
        }
      }
      if (audio && source) {
        const rate = audio.sampleRate;
        const sound: Sound = {
          sampleRate: rate,
          channels: 2,
          samples: [],
          // AAC-LC, 44.1 or 48 kHz, stereo, 1024 samples per packet.
          config: new Uint8Array(rate === 48000 ? [0x11, 0x90] : [0x12, 0x10]),
        };
        this.sound = sound;
        this.audio = new AudioEncoder({
          error: fault,
          output: (chunk, meta) => {
            if (this.closed || this.failed) return;
            const config = meta?.decoderConfig?.description;
            if (config && config.byteLength <= 8) sound.config = copy(config);
            sound.samples.push(sample(chunk));
          },
        });
        this.audio.configure(audio);
        const port = (this.bus = new AudioWorkletNode(source.context, "hexamotion-programme", {
          numberOfInputs: 1,
          numberOfOutputs: 0,
          channelCount: 2,
          channelCountMode: "explicit",
        }));
        let at = 0;
        port.port.onmessage = ({ data }: { data: Float32Array<ArrayBuffer> }) => {
          const encoder = this.audio;
          if (this.closed || this.finishing || !encoder || encoder.state !== "configured") return;
          try {
            const block = new AudioData({
              format: "f32-planar",
              sampleRate: rate,
              timestamp: Math.round((at * 1e6) / rate),
              numberOfChannels: 2,
              numberOfFrames: 1024,
              data,
              transfer: [data.buffer],
            });
            at += 1024;
            try {
              encoder.encode(block);
            } finally {
              block.close();
            }
          } catch {
            fault();
          }
        };
        port.onprocessorerror = fault;
        source.compressor.connect(port);
      }
    } catch (e) {
      this.close();
      throw e;
    }
  }
  frame(output: HTMLCanvasElement, t: number) {
    if (this.closed || this.finishing || this.failed) return;
    const n = Math.max(0, Math.round(t * 30));
    // Limit the combined queue, including on a multi-core desktop.
    if (n <= this.index || this.video.encodeQueueSize + (this.alternate?.encodeQueueSize ?? 0) >= 8)
      return;
    const span = this.alternate ? 15 : 60;
    const group = Math.floor(n / span);
    const encoder = this.alternate && group % 2 ? this.alternate : this.video;
    const f = new VideoFrame(output, { timestamp: Math.round((n * 1e6) / 30), alpha: "discard" });
    try {
      encoder.encode(f, { keyFrame: Math.floor(this.index / span) !== group });
      this.index = n;
    } finally {
      f.close();
    }
  }
  private disconnect() {
    if (!this.bus) return;
    this.bus.port.onmessage = null;
    this.bus.port.postMessage("end");
    this.bus.port.close();
    this.bus.onprocessorerror = null;
    try {
      this.source?.compressor.disconnect(this.bus);
    } catch {
      /* audio already disposed */
    }
    this.bus.disconnect();
    this.bus = undefined;
  }
  async finish(duration: number) {
    this.finishing = true;
    this.disconnect();
    let timeout: number | undefined;
    try {
      await Promise.race([
        Promise.all([this.video.flush(), this.alternate?.flush(), this.audio?.flush()]),
        new Promise<never>((_, bad) => {
          timeout = window.setTimeout(() => bad(new Error("Timeout")), 8500);
        }),
      ]);
      if (this.failed || this.closed) throw new Error("Encoder closed");
      if (this.sound) {
        const end = (this.sound.samples.length * 1024) / this.sound.sampleRate;
        if (Math.abs(end - duration) > 0.35) throw new Error("Incomplete audio");
      }
      if (this.alternate) this.picture.samples.sort((a, b) => a.us - b.us);
      return mp4File(this.picture, this.sound, duration);
    } finally {
      window.clearTimeout(timeout);
      this.close();
    }
  }
  close() {
    this.closed = true;
    this.disconnect();
    if (this.video.state !== "closed") this.video.close();
    if (this.alternate && this.alternate.state !== "closed") this.alternate.close();
    if (this.audio && this.audio.state !== "closed") this.audio.close();
  }
}
