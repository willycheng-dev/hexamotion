// Count samples in our AVC/AAC muxer independently of playback. A browser's
// video frame callback count can be lower if its compositor skips a display.
const assert = require("node:assert/strict");

function streamTable(bytes) {
  function children(start, end) {
    const boxes = [];
    for (let at = start; at < end;) {
      const length = bytes.readUInt32BE(at);
      assert(length >= 8 && at + length <= end, "Invalid movie box");
      const id = bytes.toString("ascii", at + 4, at + 8);
      boxes.push({ id, start: at + 8, end: at + length });
      at += length;
    }
    return boxes;
  }
  const child = (box, id) => {
    const part = children(box.start, box.end).find((box) => box.id === id);
    assert(part, "Missing movie box " + id);
    return part;
  };
  const top = { start: 0, end: bytes.length };
  const moov = child(top, "moov");
  assert(moov.end <= child(top, "mdat").start, "Movie cannot start before download");
  const tracks = {};
  for (const track of children(moov.start, moov.end).filter((part) => part.id === "trak")) {
    const media = child(track, "mdia");
    const hdlr = child(media, "hdlr").start;
    const key = bytes.toString("ascii", hdlr + 8, hdlr + 12);
    const header = child(media, "mdhd").start;
    assert.equal(bytes[header], 0, "Unknown track version");
    const scale = bytes.readUInt32BE(header + 12);
    const duration = bytes.readUInt32BE(header + 16);
    const table = child(child(media, "minf"), "stbl");
    const sizes = child(table, "stsz").start;
    const timing = child(table, "stts").start;
    const runs = bytes.readUInt32BE(timing + 4);
    let at = 0,
      count = 0,
      longest = 0;
    const holds = [];
    for (let i = 0; i < runs; i++) {
      const length = bytes.readUInt32BE(timing + 8 + 8 * i);
      const tick = bytes.readUInt32BE(timing + 12 + 8 * i);
      assert(length > 0 && tick > 0);
      if (key === "vide" && tick * 30 > scale + 1) {
        holds.push({ time: at / scale, samples: length, span: tick / scale });
      }
      longest = Math.max(longest, tick);
      at += length * tick;
      count += length;
    }
    assert.equal(count, bytes.readUInt32BE(sizes + 8));
    assert.equal(at, duration);
    assert(!tracks[key]);
    tracks[key] = {
      count,
      duration: duration / scale,
      rate: (count * scale) / duration,
      longest: longest / scale,
      holds,
    };
  }
  assert(tracks.vide, "No video track");
  return tracks;
}
module.exports = { streamTable };
