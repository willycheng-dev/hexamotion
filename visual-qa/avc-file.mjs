// Minimal, single-track, constant-frame-rate ISO BMFF writer for the offline preview renderer.
// WebCodecs supplies length-prefixed AVC samples without B frames. Nothing here runs on the site.
import assert from "node:assert/strict";
const join = (...parts) =>
  Buffer.concat(parts.map((p) => (typeof p === "string" ? Buffer.from(p, "ascii") : p)));
const zeros = (n) => Buffer.alloc(n);
const u32 = (...values) => {
  const b = zeros(values.length * 4);
  values.forEach((v, i) => b.writeUInt32BE(v, i * 4));
  return b;
};
const u16 = (...values) => {
  const b = zeros(values.length * 2);
  values.forEach((v, i) => b.writeUInt16BE(v, i * 2));
  return b;
};
function box(type, ...payload) {
  const bytes = join(...payload);
  return join(u32(bytes.length + 8), type, bytes);
}
const full = (type, flags, ...body) => box(type, u32(flags), ...body);
export function silentClip({ width, height, fps, config, frames }) {
  const hz = 90000,
    duration = (frames.length * hz) / fps,
    sizes = frames.map((f) => Buffer.from(f.bytes, "base64"));
  assert(config && frames[0].key && Number.isInteger(hz / fps));
  frames.forEach((f, i) =>
    assert.equal(f.ts, Math.round((i * 1e6) / fps), "Encoder must preserve frame order"),
  );
  const matrix = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
  const ftyp = box("ftyp", "isom", u32(512), "isomiso2avc1mp41");
  const mvhd = full(
    "mvhd",
    0,
    u32(0, 0, hz, duration, 65536),
    u16(256),
    zeros(10),
    matrix,
    zeros(24),
    u32(2),
  );
  const tkhd = full(
    "tkhd",
    7,
    u32(0, 0, 1, 0, duration),
    zeros(16),
    matrix,
    u32(width * 65536, height * 65536),
  );
  const mdhd = full("mdhd", 0, u32(0, 0, hz, duration), u16(0x55c4, 0));
  const hdlr = full("hdlr", 0, u32(0), "vide", zeros(12), "HEXAMOTION\0");
  const vmhd = full("vmhd", 1, zeros(8));
  const dinf = box("dinf", full("dref", 0, u32(1), full("url ", 1)));
  const avc1 = box(
    "avc1",
    zeros(6),
    u16(1),
    zeros(16),
    u16(width, height),
    u32(72 * 65536, 72 * 65536, 0),
    u16(1),
    zeros(32),
    u16(24, 65535),
    box("avcC", Buffer.from(config, "base64")),
  );
  const sync = frames.flatMap((f, i) => (f.key ? [i + 1] : []));
  const moov = (offset) => {
    const stbl = box(
      "stbl",
      full("stsd", 0, u32(1), avc1),
      full("stts", 0, u32(1, frames.length, hz / fps)),
      full("stss", 0, u32(sync.length, ...sync)),
      full("stsc", 0, u32(1, 1, frames.length, 1)),
      full("stsz", 0, u32(0, sizes.length, ...sizes.map((b) => b.length))),
      full("stco", 0, u32(1, offset)),
    );
    return box(
      "moov",
      mvhd,
      box("trak", tkhd, box("mdia", mdhd, hdlr, box("minf", vmhd, dinf, stbl))),
    );
  };
  return join(ftyp, moov(ftyp.length + moov(0).length + 8), box("mdat", ...sizes));
}
