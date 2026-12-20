/**
 * Finalize a bounded, in-memory Chromium MediaRecorder stream. RFC 8794
 * (EBML sizing), RFC 9559 §§ 5.1.2, 5.1.5, 22 (duration and seek index).
 * Only accepts the live header and SimpleBlock layout produced by our own
 * canvas recorder. Keep original bytes for other formats and muxers.
 * We never search the compressed media for marker bytes or re-encode it.
 */
type Bytes = Uint8Array<ArrayBuffer>;
type Tag = { id: number; begin: number; at: number; end: number };
type Cue = { at: number; track: number; cluster: number; within: number };
const segmentID = 0x18538067,
  infoID = 0x1549a966,
  tracksID = 0x1654ae6b;
const cuesID = 0x1c53bb6b,
  clusterID = 0x1f43b675;
const readPage = async (data: Blob, at: number, n: number) =>
  new Uint8Array(await data.slice(at, at + n).arrayBuffer());

function integer(bytes: Bytes, i: number, end: number) {
  if (end > bytes.length || end - i > 6 || end <= i) throw RangeError("Invalid integer");
  let n = 0;
  for (; i < end; i++) n = n * 256 + bytes[i];
  return n;
}
function vint(bytes: Bytes, i: number, asID = false) {
  const n = Math.clz32(bytes[i]) - 23;
  if (n > 8 || n < 1 || (asID && n > 4) || i + n > bytes.length)
    throw RangeError("Invalid EBML integer");
  const mask = 255 >> n;
  let value = asID ? bytes[i] : bytes[i] & mask;
  let unknown = !asID && value === mask;
  for (let j = 1; j < n; j++) {
    value = value * 256 + bytes[i + j];
    unknown = unknown && bytes[i + j] === 255;
  }
  if (!unknown && !Number.isSafeInteger(value)) throw RangeError("Unsupported size");
  return { value: unknown ? Infinity : value, next: i + n };
}

function tag(bytes: Bytes, begin: number): Tag {
  const id = vint(bytes, begin, true);
  const len = vint(bytes, id.next);
  return { begin, id: id.value, at: len.next, end: len.next + len.value };
}
function list(data: Bytes, master: Tag) {
  const entries: Tag[] = [];
  if (master.end > data.length) throw RangeError("Missing metadata");
  for (let offset = master.at; offset < master.end;) {
    const item = tag(data, offset);
    if (item.end > master.end || entries.length >= 128) throw RangeError("Unsupported metadata");
    entries.push(item);
    offset = item.end;
  }
  return entries;
}
function metadata(data: Bytes) {
  const ebml = tag(data, 0);
  if (ebml.id !== 0x1a45dfa3) return;
  const segment = tag(data, ebml.end);
  if (segment.id !== segmentID || Number.isFinite(segment.end)) return;
  const info = tag(data, segment.at);
  if (info.id !== infoID) return;
  const attrs = list(data, info);
  if (attrs.some((t) => t.id === 0x4489 || t.id === 0xbf)) return;
  const scale = attrs.find((t) => t.id === 0x2ad7b1);
  const ns = scale ? integer(data, scale.at, scale.end) : 1e6;
  if (ns !== 1e6) return;
  const tracks = tag(data, info.end);
  if (tracks.id !== tracksID) return;
  let video = 0,
    audio = 0;
  for (const track of list(data, tracks)) {
    if (track.id !== 0xae) continue;
    const fields = list(data, track);
    function number(id: number) {
      const q = fields.find((x) => x.id === id);
      return q && integer(data, q.at, q.end);
    }
    const index = number(0xd7),
      kind = number(0x83);
    if (!index || index > 126 || (kind !== 1 && kind !== 2)) return;
    if (kind === 1) {
      if (video) return;
      video = index;
    } else {
      if (audio) return;
      audio = index;
    }
  }
  if (!video || video === audio) return;
  return { ebml, info, tracks, video, audio };
}

// The page can end inside a frame. Skip payloads using element lengths, never
// retaining a second complete movie in memory next to the Blob and the GPU.
async function timing(file: Blob, meta: NonNullable<ReturnType<typeof metadata>>) {
  let page = new Uint8Array(0),
    base = 0,
    offset = meta.tracks.end;
  let cluster = -1,
    clusterData = 0,
    stamp = -1;
  let last = -1,
    prior = -1,
    voice = -1,
    lastVoice = -1,
    frames = 0,
    blocks = 0;
  const cues: Cue[] = [];
  while (offset < file.size) {
    if (++blocks > 12500) return;
    if (offset + 24 > base + page.length) {
      base = offset;
      page = await readPage(file, base, 1 << 20);
    }
    const item = tag(page, offset - base);
    if (item.id === clusterID) {
      if (Number.isFinite(item.end)) return;
      cluster = offset;
      clusterData = offset = base + item.at;
      stamp = -1;
      continue;
    }
    if (cluster < 0 || base + item.end > file.size) return;
    if (item.id === 0xe7) {
      stamp = integer(page, item.at, item.end);
    } else if (item.id === 0xa3) {
      if (stamp < 0 || item.end - item.at < 5) return;
      const track = vint(page, item.at);
      const index = track.next,
        flags = page[index + 2];
      if (index + 3 >= item.end || flags & 6) return; // No lacing in this stream.
      const tick = stamp + new DataView(page.buffer, index, 2).getInt16(0);
      if (tick < 0 || tick > 90000) return;
      if (track.value === meta.video) {
        if (tick < last) return;
        frames++;
        prior = last;
        last = tick;
        if ((flags & 0x80) !== 0 && cues.at(-1)?.at !== tick) {
          cues.push({
            at: tick,
            track: meta.video,
            cluster: cluster - meta.tracks.end,
            within: offset - clusterData,
          });
        }
      } else if (meta.audio && track.value === meta.audio) {
        if (tick < voice) return;
        lastVoice = voice;
        voice = tick;
      } else return;
    } else return;
    offset = base + item.end;
  }
  if (!cues.length || !frames || frames > 4000) return;
  // No BlockDuration in live SimpleBlocks. Hold the last picture and audio
  // packet for one measured interval, bounded against a stalled event loop.
  const tail = prior < 0 ? 1000 / 30 : Math.max(1, Math.min(100, last - prior));
  const voiceTail = lastVoice < 0 ? 20 : Math.max(1, Math.min(120, voice - lastVoice));
  const duration = Math.max(last + tail, voice < 0 ? 0 : voice + voiceTail);
  return { frames, voice, last, duration, cues };
}

function join(parts: Bytes[]) {
  const out = new Uint8Array(parts.reduce((sum, x) => sum + x.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}
function numberBytes(n: number, len: number) {
  const out = new Uint8Array(len);
  for (let i = len - 1; i >= 0; i--) {
    out[i] = n & 255;
    n = Math.floor(n / 256);
  }
  if (n !== 0) throw RangeError("Index too large");
  return out;
}
const idBytes = (id: number) => numberBytes(id, Math.ceil((32 - Math.clz32(id)) / 8));
function elementHead(id: number, length: number) {
  let size = 1;
  while (length >= 2 ** (size * 7) - 1) size++;
  return join([idBytes(id), numberBytes(2 ** (size * 7) + length, size)]);
}
function element(id: number, ...contents: Bytes[]) {
  const body = join(contents);
  return join([elementHead(id, body.length), body]);
}
function index(cues: Cue[], start: number) {
  return element(
    cuesID,
    ...cues.map((k) =>
      element(
        0xbb,
        element(0xb3, numberBytes(k.at, 4)),
        element(
          0xb7,
          element(0xf7, numberBytes(k.track, 1)),
          element(0xf1, numberBytes(start + k.cluster, 4)),
          element(0xf0, numberBytes(k.within, 4)),
        ),
      ),
    ),
  );
}
function seek(info: number, tracks: number, cues: number) {
  const entry = (id: number, position: number) =>
    element(0x4dbb, element(0x53ab, idBytes(id)), element(0x53ac, numberBytes(position, 4)));
  return element(0x114d9b74, entry(infoID, info), entry(tracksID, tracks), entry(cuesID, cues));
}

export async function finalizeWebM(file: Blob) {
  if (!/^video\/webm(?:;|$)/i.test(file.type) || file.size < 32 || file.size > 144 * 1024 ** 2)
    return;
  try {
    const head = await readPage(file, 0, 65536);
    const meta = metadata(head);
    if (!meta) return;
    const points = await timing(file, meta);
    if (!points) return;
    const { ebml, info, tracks } = meta;
    const stamp = new Uint8Array(8);
    new DataView(stamp.buffer).setFloat64(0, points.duration);
    const fullInfo = element(infoID, head.subarray(info.at, info.end), element(0x4489, stamp));
    const table = head.subarray(tracks.begin, tracks.end);
    // Fixed-width Segment Positions make these lengths independent of offsets.
    const infoAt = seek(0, 0, 0).length;
    const tracksAt = infoAt + fullInfo.length;
    const cuesAt = tracksAt + table.length;
    const first = cuesAt + index(points.cues, 0).length;
    const descriptor = join([
      head.subarray(0, ebml.end),
      elementHead(segmentID, first + file.size - tracks.end),
      seek(infoAt, tracksAt, cuesAt),
      fullInfo,
      table,
      index(points.cues, first),
    ]);
    const blob = new Blob([descriptor, file.slice(tracks.end)], { type: file.type });
    return {
      blob,
      frames: points.frames,
      keys: points.cues.length,
      hasAudio: points.voice >= 0,
      duration: points.duration * 0.001,
      lastVideo: points.last * 0.001,
    };
  } catch {
    // Different muxer or unsupported EBML profile. The original file still
    // goes through browser decoding and dimensions checks before it is used.
    return;
  }
}
