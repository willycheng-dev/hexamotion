// One-off conversion from the CC0 V7 source. Preserve the 12 embedded maps
// and the original UVs while removing the coplanar subdivision of every brick wall.
import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
import { MeshoptSimplifier as simplifier } from "three/addons/libs/meshopt_simplifier.module.js";

const asset = "public/worlds/seismic/architecture.glb";
const input = process.argv[2]
  ? await readFile(process.argv[2])
  : execFileSync("git", ["show", "2dee8fe:" + asset], { maxBuffer: 5 * 1024 * 1024 });
const headerLength = input.readUInt32LE(12),
  header = JSON.parse(input.toString("utf8", 20, 20 + headerLength));
const data = input.subarray(28 + headerLength);
const access = (i) => header.accessors[i];
const buffer = (i) => header.bufferViews[i];
const content = header.bufferViews.map(({ byteOffset = 0, byteLength }) =>
  data.subarray(byteOffset, byteOffset + byteLength),
);
await simplifier.ready;
const indices = [];
const words = buffer(12);
assert.equal(words.target, 34963);
let indexBytes = 0,
  sourceCount = 0,
  outputCount = 0;
for (const node of header.nodes)
  for (const primitive of header.meshes[node.mesh].primitives) {
    const {
      indices: i,
      attributes: { POSITION: id },
    } = primitive;
    const a = access(i),
      p = access(id),
      b = buffer(p.bufferView);
    assert.equal(a.bufferView, 12);
    assert.equal(a.componentType, 5123);
    assert.equal(b.byteStride, 32);
    const old = new Uint16Array(
      data.buffer,
      data.byteOffset + words.byteOffset + a.byteOffset,
      a.count,
    );
    const v = new Float32Array(data.buffer, data.byteOffset + b.byteOffset, p.count * 8);
    const values = new Float32Array(p.count * 5);
    for (let j = 0; j < p.count; j++) values.set(v.subarray(j * 8 + 3, j * 8 + 8), j * 5);
    const wall = node.name.startsWith("wall");
    const target = wall ? 26 : Math.max(60, Math.floor(a.count * 0.143));
    const [result, error] =
      a.count <= target * 3
        ? [old, 0]
        : simplifier.simplifyWithAttributes(
            old,
            v,
            8,
            values,
            5,
            [0.008, 0.008, 0.008, 0.044, 0.044],
            null,
            target * 3,
            wall ? 0.00029 : 0.00425,
            [],
          );
    assert(result.length >= 3);
    console.log(node.name, old.length / 3, "->", result.length / 3, error.toFixed(6));
    sourceCount += old.length / 3;
    outputCount += result.length / 3;
    const remap = new Map();
    for (let j = 0; j < result.length; j++) {
      if (!remap.has(result[j])) remap.set(result[j], remap.size);
      result[j] = remap.get(result[j]);
    }
    const vertices = new Float32Array(8 * remap.size);
    p.min = Array(3).fill(Infinity);
    p.max = Array(3).fill(-Infinity);
    for (const [k, l] of remap) {
      for (let c = 0; c < 3; c++) {
        p.min[c] = Math.min(p.min[c], v[k * 8 + c]);
        p.max[c] = Math.max(p.max[c], v[k * 8 + c]);
      }
      vertices.set(v.subarray(k * 8, k * 8 + 8), l * 8);
    }
    for (const attr of Object.values(primitive.attributes)) access(attr).count = remap.size;
    const compact = Buffer.from(new Uint16Array(result).buffer);
    content[p.bufferView] = Buffer.from(vertices.buffer);
    a.byteOffset = indexBytes;
    a.count = result.length;
    indices.push(compact);
    indexBytes += compact.length;
    if (indexBytes % 4) {
      indices.push(Buffer.alloc(2));
      indexBytes += 2;
    }
  }
content[12] = Buffer.concat(indices);
let offset = 0;
const chunks = [];
for (let i = 0; i < content.length; i++) {
  const bytes = content[i],
    b = buffer(i);
  b.byteLength = bytes.length;
  b.byteOffset = offset;
  chunks.push(bytes);
  offset += bytes.length;
  if (offset % 4) {
    chunks.push(Buffer.alloc(4 - (offset % 4)));
    offset += 4 - (offset % 4);
  }
}
header.buffers[0].byteLength = offset;
const head = Buffer.from(JSON.stringify(header));
const pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32);
const start = Buffer.from(input.subarray(0, 20)),
  bin = Buffer.alloc(8);
start.writeUInt32LE(28 + head.length + pad.length + offset, 8);
start.writeUInt32LE(head.length + pad.length, 12);
bin.writeUInt32LE(offset);
bin.writeUInt32LE(0x004e4942, 4);
console.log("Total", sourceCount, outputCount);
await writeFile(process.argv[3] || asset, Buffer.concat([start, head, pad, bin, ...chunks]));
