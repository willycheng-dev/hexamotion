import test from "node:test";
import assert from "node:assert/strict";
import { finalizeWebM } from "../lib/webm-index";

const hex = (s: string) => Buffer.from(s, "hex");
const pad = (n: number) => Buffer.alloc(n, 0x7b);
const pack = (...parts: Buffer[]) => Buffer.concat(parts);
const track = (n: number, kind: number) =>
  Buffer.from([0xae, 0x86, 0xd7, 0x81, n, 0x83, 0x81, kind]);
const video = track(5, 1),
  sound = track(7, 2);
const scale = hex("2ad7b1830f4240"); // 1 ms timebase
const frame = (
  id: number,
  time: number,
  key = true,
  payload = hex("1f43b675ff1c53bb6b"),
  lace = 0,
) => {
  const size = 4 + payload.length;
  const len =
    size < 127 ? Buffer.from([size | 128]) : Buffer.from([32 | (size >> 16), size >> 8, size]);
  return pack(
    hex("a3"),
    len,
    Buffer.from([128 | id, time >> 8, time, (key ? 128 : 0) | lace]),
    payload,
  );
};
const cluster = (ms: number, ...children: Buffer[]) =>
  pack(hex("1f43b675ffe782"), Buffer.from([ms >> 8, ms]), ...children);
const boxed = (id: string, body: Buffer) => pack(hex(id), Buffer.from([128 | body.length]), body);
function live(
  media: Buffer,
  tracks = pack(sound, video),
  properties = scale,
  type = "video/webm;codecs=vp8,opus",
) {
  const bytes = pack(
    hex("1a45dfa3801853806701ffffffffffffff"),
    boxed("1549a966", properties),
    boxed("1654ae6b", tracks),
    media,
  );
  return new Blob([new Uint8Array(bytes)], { type });
}

// Parse the resulting finite tags without using the writer's size logic.
function box(data: Buffer, start: number, id: string) {
  assert.deepEqual(data.subarray(start, start + id.length / 2), hex(id));
  let mark = 128,
    size = 0;
  const length = start + id.length / 2;
  while (mark && !(data[length] & mark)) {
    mark >>= 1;
    size++;
  }
  assert.ok(mark, "missing size bit");
  const tagSize = size + 1;
  const body = length + tagSize;
  const stop = body + data.readUIntBE(length, tagSize) - mark * 256 ** size;
  assert.ok(stop <= data.length);
  return { body, stop, n: () => data.readUIntBE(body, stop - body) };
}

test("WebM seek table points to exact cluster and keyframe offsets without rewriting packets", async () => {
  const first = cluster(
    0,
    frame(7, 0),
    frame(5, 0),
    frame(5, 33, false, pad(1060100)),
    frame(5, 66),
  );
  const second = cluster(
    130,
    frame(5, -30),
    frame(7, -10),
    frame(5, 3, false),
    frame(7, 10),
    frame(7, 30),
  );
  const source = live(pack(first, second));
  const film = await finalizeWebM(source);
  assert.ok(film);
  assert.equal(film.blob.type, source.type);
  assert.deepEqual(
    [film.duration, film.lastVideo, film.frames, film.keys, film.hasAudio],
    [0.18, 0.133, 5, 3, true],
  );
  const data = Buffer.from(await film.blob.arrayBuffer());
  const part = box(data, box(data, 0, "1a45dfa3").stop, "18538067");
  assert.equal(part.stop, data.length);
  const table = box(data, part.body, "114d9b74");
  const info = box(data, table.stop, "1549a966");
  const desc = box(data, info.stop, "1654ae6b");
  const cues = box(data, desc.stop, "1c53bb6b");
  let i = table.body;
  for (const [id, pos] of [
    ["1549a966", table.stop],
    ["1654ae6b", info.stop],
    ["1c53bb6b", desc.stop],
  ] as const) {
    const item = box(data, i, "4dbb");
    const kind = box(data, item.body, "53ab");
    assert.deepEqual(data.subarray(kind.body, kind.stop), hex(id));
    assert.equal(part.body + box(data, kind.stop, "53ac").n(), pos);
    i = item.stop;
  }
  assert.equal(i, table.stop);
  assert.equal(data.readDoubleBE(box(data, info.body + scale.length, "4489").body), 180);
  assert.deepEqual(data.subarray(desc.body, desc.stop), pack(sound, video));
  // A mock keyframe marker embedded inside the compressed frames is not a real cue.
  i = cues.body;
  for (const [ms, clusterStart, offset] of [
    [0, 0, 4 + frame(7, 0).length],
    [66, 0, first.length - 5 - frame(5, 66).length],
    [100, first.length, 4],
  ]) {
    const item = box(data, i, "bb");
    const time = box(data, item.body, "b3");
    assert.equal(time.n(), ms);
    const tags = box(data, time.stop, "b7");
    const channel = box(data, tags.body, "f7");
    const group = box(data, channel.stop, "f1");
    const local = box(data, group.stop, "f0");
    assert.equal(channel.n(), 5);
    assert.equal(part.body + group.n(), cues.stop + clusterStart);
    assert.equal(local.n(), offset);
    assert.equal(data[part.body + group.n() + 5 + local.n()], 0xa3);
    i = item.stop;
  }
  assert.equal(i, cues.stop);
  assert.deepEqual(data.subarray(cues.stop), pack(first, second));
  assert.equal(await finalizeWebM(film.blob), undefined);
});

test("Live recordings without sound use the video cadence and skip duplicate cue times", async () => {
  const film = await finalizeWebM(
    live(cluster(0, frame(5, 0), frame(5, 0), frame(5, 50, false)), video, Buffer.alloc(0)),
  );
  assert.ok(film);
  assert.deepEqual([film.duration, film.frames, film.keys, film.hasAudio], [0.1, 3, 1, false]);
});

test("Unsupported and incomplete muxers leave the original Blob unchanged", async () => {
  const data = cluster(0, frame(5, 0));
  const bad = [
    live(data, video, scale, "video/mp4"),
    live(data.subarray(0, -1)),
    live(data, video, hex("2ad7b183000001")),
    live(data, video, hex("4489880000000000000000")),
    live(data, sound),
    live(data, pack(video, track(5, 2))),
    live(data, pack(video, video)),
    live(cluster(0, frame(5, 0, false))),
    live(cluster(0, frame(5, -1))),
    live(cluster(0, frame(5, 20), frame(5, 12))),
    live(cluster(0, frame(5, 0), frame(7, 50), frame(7, 10))),
    live(cluster(0, frame(5, 0), frame(0, 50)), video),
    live(cluster(0, frame(5, 0, true, hex("ff"), 2))),
    live(cluster(0, frame(5, 0), hex("a3ff"))),
    live(pack(data, Buffer.alloc(12))),
  ];
  for (const blob of bad) {
    const before = await blob.arrayBuffer();
    assert.equal(await finalizeWebM(blob), undefined);
    assert.deepEqual(await blob.arrayBuffer(), before);
  }
});
