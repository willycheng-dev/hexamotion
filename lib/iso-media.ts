/** A small, seekable ISO BMFF writer for one low-delay AVC stream and an
 * optional AAC-LC programme bus. Only the bounded, in-memory recording
 * from this browser is accepted. Offsets are calculated after interleaving;
 * the seek table precedes media data, including on iOS. */
type Bytes = Uint8Array<ArrayBuffer>;
export interface Packet {
  us: number;
  key: boolean;
  data: Bytes;
}
interface Stream {
  config: Bytes;
  samples: Packet[];
}
export type Picture = Stream & { width: number; height: number };
export type Sound = Stream & { sampleRate: number; channels: number };

function join(...bytes: Bytes[]) {
  const result = new Uint8Array(bytes.reduce((total, x) => total + x.length, 0));
  let at = 0;
  for (const src of bytes) {
    result.set(src, at);
    at += src.length;
  }
  return result;
}
const zero = (n: number) => new Uint8Array(n);
const u8 = (...x: number[]) => new Uint8Array(x);
const u16 = (...x: number[]) => u8(...x.flatMap((n) => [n >>> 8, n]));
function words(ns: number[]) {
  const b = zero(ns.length * 4),
    v = new DataView(b.buffer);
  for (let i = 0; i < ns.length; i++) v.setUint32(i * 4, ns[i]);
  return b;
}
const u32 = (...x: number[]) => words(x);
const ascii = (s: string) => u8(...Array.from(s, (c) => c.charCodeAt(0)));
const head = (name: string, size: number) => join(u32(size + 8), ascii(name));
const box = (type: string, ...fields: Bytes[]) =>
  join(
    head(
      type,
      fields.reduce((n, x) => n + x.length, 0),
    ),
    ...fields,
  );
const full = (type: string, flags: number, ...fields: Bytes[]) => box(type, u32(flags), ...fields);
const matrix = u32(65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000);
const dataRef = box("dinf", full("dref", 0, u32(1), full("url ", 1)));
const compressor = ascii("HEXAMOTION AVC");
function avc(v: Picture) {
  return box(
    "avc1",
    zero(6),
    u16(1),
    zero(16),
    u16(v.width, v.height),
    u32(72 << 16, 72 << 16, 0),
    u16(1),
    u8(compressor.length),
    compressor,
    zero(31 - compressor.length),
    u16(24, 65535),
    box("avcC", v.config),
  );
}
function descriptor(id: number, ...data: Bytes[]) {
  const b = join(...data);
  if (b.length >= 128) throw new RangeError("AAC descriptor");
  return join(u8(id, b.length), b);
}
function aac(a: Sound) {
  const specific = descriptor(5, a.config);
  const decoder = descriptor(4, u8(0x40, 0x15, 0, 0x20, 0), u32(320000, 160000), specific);
  const es = descriptor(3, u16(2), u8(0), decoder, descriptor(6, u8(2)));
  return box(
    "mp4a",
    zero(6),
    u16(1),
    zero(8),
    u16(a.channels, 16, 0, 0),
    u32(a.sampleRate * 65536),
    full("esds", 0, es),
  );
}
/** The encoded streams use no reordered pictures. Variable render rate is
 * represented by sample durations, so a late frame never speeds up audio. */
function runs(duration: number[]) {
  const values: number[] = [];
  for (const entry of duration) {
    if (values.at(-1) === entry) values[values.length - 2]++;
    else values.push(1, entry);
  }
  return full("stts", 0, u32(values.length / 2), words(values));
}
function track(spec: Picture | Sound, locations: number[], spans: number[], timescale: number) {
  const visual = "width" in spec;
  const length = spans.reduce((n, x) => n + x, 0),
    seconds = length / timescale;
  const stamp = Math.round(seconds * 1000);
  const header = full(
    "tkhd",
    7,
    u32(0, 0, visual ? 1 : 2, 0, stamp),
    zero(8),
    u16(0, 0, visual ? 0 : 256, 0),
    matrix,
    visual ? u32(spec.width << 16, spec.height << 16) : zero(8),
  );
  const time = full("mdhd", 0, u32(0, 0, timescale, length), u16(0x55c4, 0));
  const handler = full(
    "hdlr",
    0,
    zero(4),
    ascii(visual ? "vide" : "soun"),
    zero(12),
    ascii(visual ? "VideoHandler" : "SoundHandler"),
    u8(0),
  );
  const sync = spec.samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const table = box(
    "stbl",
    full("stsd", 0, u32(1), visual ? avc(spec) : aac(spec)),
    runs(spans),
    ...(visual ? [full("stss", 0, u32(sync.length), words(sync))] : []),
    full("stsc", 0, u32(1, 1, 1, 1)),
    full("stsz", 0, u32(0, spec.samples.length), words(spec.samples.map((s) => s.data.length))),
    full("stco", 0, u32(locations.length), words(locations)),
  );
  const stream = box(
    "minf",
    visual ? full("vmhd", 1, zero(8)) : full("smhd", 0, zero(4)),
    dataRef,
    table,
  );
  return box("trak", header, box("mdia", time, handler, stream));
}
export function mp4File(video: Picture, audio: Sound | undefined, seconds: number) {
  if (video.samples.length < 2 || !video.samples[0].key || !video.config.length)
    throw new RangeError("Incomplete AVC");
  if (audio && (!audio.samples.length || !audio.config.length))
    throw new RangeError("Incomplete AAC");
  const scale = 90000;
  const at = (us: number) => Math.round(((us - video.samples[0].us) * scale) / 1e6);
  const end = Math.max(Math.round(seconds * scale), at(video.samples.at(-1)!.us) + 1);
  const spans = video.samples.map(
    (s, i) => (i + 1 < video.samples.length ? at(video.samples[i + 1].us) : end) - at(s.us),
  );
  if (spans.some((s) => s <= 0)) throw new RangeError("Out-of-order AVC");
  const audioSpans = audio?.samples.map(() => 1024) ?? [];
  const duration = Math.max(end / scale, audio ? (audioSpans.length * 1024) / audio.sampleRate : 0);
  const header = full(
    "mvhd",
    0,
    u32(0, 0, 1000, Math.round(duration * 1000), 65536),
    u16(256),
    zero(10),
    matrix,
    zero(24),
    u32(audio ? 3 : 2),
  );
  const ftyp = box("ftyp", ascii("isom"), u32(512), ascii("isomiso2avc1mp41"));
  const pic = video.samples.map(() => 0),
    sound = audioSpans.map(() => 0);
  const index = () =>
    box(
      "moov",
      header,
      track(video, pic, spans, scale),
      ...(audio ? [track(audio, sound, audioSpans, audio.sampleRate)] : []),
    );
  const pre = ftyp.length + index().length + 8;
  const payload: Bytes[] = [];
  let offset = pre;
  const plan = [
    ...video.samples.map((s, i) => ({ s, i, list: pic })),
    ...(audio ? audio.samples.map((s, i) => ({ s, i, list: sound })) : []),
  ];
  plan.sort((a, b) => a.s.us - b.s.us);
  for (const { s, i, list } of plan) {
    list[i] = offset;
    payload.push(s.data);
    offset += s.data.length;
  }
  if (offset > 0xffffffff) throw new RangeError("Media too large");
  return new Blob([ftyp, index(), head("mdat", offset - pre), ...payload], { type: "video/mp4" });
}
