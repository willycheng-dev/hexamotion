import * as T from "three";
import { mat, mesh, seeded, tex } from "./experience-art";
import { instrumentReader, type InstrumentPoint, type Restart } from "./measure-feed";
import type { WorldFrame } from "./types";

const halfWidth = 0.817,
  halfDepth = 0.623,
  top = 1.582,
  center = 0.15;
const cutter = 0.0475;
const subdiv = 240,
  rows = 184,
  stride = subdiv + 1,
  dx = (2 * halfWidth) / subdiv,
  dz = (2 * halfDepth) / rows;
const yDepth = (z: number) => Math.min(0.079, Math.max(0.022, 0.049 - z * 5.17));

/** Swept end mill in a 2.5-D height field. Tool coordinates come from the
 * measured tip. The removed volume is persistent across camera changes.
 * Render units are 15 per metre. The preview does not inject a cutting
 * reaction into the dry-run controller. */
export function millingStock(scene: T.Scene) {
  const geo = new T.PlaneGeometry(2 * halfWidth, 2 * halfDepth, subdiv, rows).rotateX(-Math.PI / 2);
  const positions = geo.getAttribute("position") as T.BufferAttribute;
  const normals = geo.getAttribute("normal") as T.BufferAttribute;
  for (const a of [positions, normals]) a.setUsage(T.DynamicDrawUsage);
  const color = new T.BufferAttribute(new Float32Array(3 * positions.count), 3).setUsage(
    T.DynamicDrawUsage,
  );
  geo.setAttribute("color", color);
  const random = seeded(514883);
  const brush = tex(
    (c, w, h) => {
      for (let j = 0; j < h; j++) {
        const q = Math.round(228 + random() * 27);
        c.fillStyle = "rgb(" + q + "," + q + "," + q + ")";
        c.fillRect(0, j, w, 1);
      }
      for (let j = 0; j < 2400; j++) {
        c.fillStyle = "rgba(97,106,112,.122)";
        c.fillRect(random() * w, random() * h, random() * 74, 0.7);
      }
    },
    1024,
    1024,
  );
  const cutmat = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.737,
    roughness: 0.271,
    map: brush,
    bumpMap: brush,
    bumpScale: 0.0003,
  });
  const rawmat = new T.MeshStandardMaterial({
    metalness: 0.757,
    roughness: 0.308,
    color: 0xc5cccf,
    map: brush,
    bumpMap: brush,
    bumpScale: 0.0003,
  });
  const stock = mesh(scene, geo, cutmat, 0, top, center);
  const blank = mesh(
    scene,
    new T.PlaneGeometry(2 * halfWidth, 2 * halfDepth).rotateX(-Math.PI / 2),
    rawmat,
    0,
    top,
    center,
  );
  stock.castShadow = blank.castShadow = false;
  const shavings = new T.InstancedMesh(
    new T.TorusGeometry(0.013, 0.0033, 4, 9, 4.897),
    mat(0xdce6e3, 0.874, 0.21),
    182,
  );
  shavings.name = "Milling swarf";
  shavings.frustumCulled = false;
  const pieces = Array.from({ length: shavings.count }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    birth: -17,
    life: 0.46,
    phase: random() * 6,
    settled: false,
  }));
  scene.add(shavings);
  const obj = new T.Object3D(),
    n = new T.Vector3();
  const base = new T.Color(0xc5cccf),
    core = new T.Color(0x53666c),
    rim = new T.Color(0xd0e6e9);
  let last = -1,
    previousX = 0,
    previousZ = 0,
    next = 0,
    removed = 0,
    spare = 0;
  // Keep the chip sequence independent of texture generation. Its state is
  // part of the cut, even when the close-up is not currently visible.
  const initialSeed = 9326199;
  let seed = initialSeed;
  const grain = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  function reset() {
    for (let i = 0; i < positions.count; i++) {
      positions.setY(i, 0);
      normals.setXYZ(i, 0, 1, 0);
      color.setXYZ(i, base.r, base.g, base.b);
    }
    for (const p of pieces) p.birth = -17;
    last = -1;
    removed = next = spare = 0;
    seed = initialSeed;
    positions.needsUpdate = normals.needsUpdate = color.needsUpdate = true;
  }
  const xp = (x: number) => (x + halfWidth) / dx,
    zp = (z: number) => (z + halfDepth) / dz;
  function sample(x: number, z: number) {
    if (Math.abs(x) > halfWidth || Math.abs(z) > halfDepth) return -0.299;
    return positions.getY(Math.round(zp(z)) * stride + Math.round(xp(x)));
  }
  function feed(t: number, x: number, z: number, depth: number, dt: number) {
    let fresh = 0;
    const j0 = Math.max(1, Math.floor(zp(Math.min(previousZ, z) - cutter)));
    const j1 = Math.min(rows - 1, Math.ceil(zp(Math.max(previousZ, z) + cutter)));
    const i0 = Math.max(1, Math.floor(xp(Math.min(previousX, x) - cutter)));
    const i1 = Math.min(subdiv - 1, Math.ceil(xp(Math.max(previousX, x) + cutter)));
    const vx = x - previousX,
      vz = z - previousZ,
      d2 = Math.max(1e-12, vx * vx + vz * vz);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const id = j * stride + i;
        const u = positions.getX(id) - previousX,
          w = positions.getZ(id) - previousZ;
        const fraction = T.MathUtils.clamp((u * vx + w * vz) / d2, 0, 1);
        const r = Math.hypot(u - vx * fraction, w - vz * fraction);
        if (r >= cutter) continue;
        const y = -depth * (1 - T.MathUtils.smoothstep(r, cutter * 0.7, cutter));
        const old = positions.getY(id);
        if (y >= old) continue;
        positions.setY(id, y);
        fresh += old - y;
        const tone = r >= cutter * 0.786 ? rim : core;
        const light = 0.908 + 0.092 * Math.sin(915 * r);
        color.setXYZ(id, tone.r * light, tone.g * light, tone.b * light);
      }
    if (fresh > 0) {
      for (let j = Math.max(1, j0 - 1); j <= Math.min(rows - 1, j1 + 1); j++)
        for (let i = Math.max(1, i0 - 1); i <= Math.min(subdiv - 1, i1 + 1); i++) {
          const id = j * stride + i;
          n.set(
            (positions.getY(id - 1) - positions.getY(id + 1)) / (2 * dx),
            1,
            (positions.getY(id - stride) - positions.getY(id + stride)) / (2 * dz),
          ).normalize();
          normals.setXYZ(id, n.x, n.y, n.z);
        }
      positions.needsUpdate = normals.needsUpdate = color.needsUpdate = true;
      // Statistical chip count; trajectories integrate gravity at scene scale.
      const mm3 = fresh * dx * dz * (1000 / 15) ** 3;
      removed += mm3;
      spare += mm3 * 0.328;
      const count = Math.floor(spare);
      spare -= count;
      const azimuth = Math.atan2(vz, vx);
      for (let i = 0; i < Math.min(count, Math.floor(536 * dt + 2)); i++) {
        const p = pieces[next++ % pieces.length];
        const a = azimuth + grain() * 2.6 + 0.37;
        p.birth = t;
        p.phase = grain() * 6;
        p.settled = false;
        p.life = 0.76 + grain() * 1.9;
        p.p.set(x + 0.051 * Math.cos(a), 0.004, z + 0.051 * Math.sin(a));
        p.v.set(
          Math.cos(a) * (1.41 + grain() * 5.62),
          2.63 + grain() * 5.15,
          Math.sin(a) * (1.38 + grain() * 4.86),
        );
      }
    }
  }
  function fly(t: number, dt: number, draw: boolean) {
    let count = 0;
    for (const chip of pieces) {
      const age = t - chip.birth;
      if (age < 0 || age > chip.life) continue;
      const { p, v, phase } = chip;
      if (!chip.settled) {
        for (let i = 0, steps = Math.ceil(dt / 0.004); i < steps; i++) {
          const step = dt / steps;
          v.y -= 147.15 * step;
          p.addScaledVector(v, step);
          if (Math.abs(p.z) > 0.591 && p.y < 0.036 && Math.abs(p.x) < 0.841 && p.z * v.z > 0)
            v.z *= -0.321;
          const y = sample(p.x, p.z) + 0.007;
          if (v.y < 0 && p.y < y) {
            p.y = y;
            v.multiplyScalar(0.351);
            v.y *= -1;
            if (Math.abs(v.y) < 0.297) {
              chip.settled = true;
              break;
            }
          }
        }
      } else if (sample(p.x, p.z) < -0.024) {
        chip.birth = -17;
        continue;
      }
      if (!draw) continue;
      obj.position.set(p.x, top + p.y, p.z + center);
      if (chip.settled) obj.rotation.set(1.57, 0, phase);
      else obj.rotation.set(phase + age * 191, age * 63, phase + age * 35);
      obj.scale
        .set(1.1, 0.61 + 0.35 * Math.cos(phase), 0.4 + phase * 0.097)
        .multiplyScalar(T.MathUtils.clamp((chip.life - age) * 6, 0, 1));
      obj.updateMatrix();
      shavings.setMatrixAt(count++, obj.matrix);
    }
    if (draw) {
      shavings.count = count;
      shavings.instanceMatrix.needsUpdate = true;
    }
  }
  stock.name = "Cut history";
  const read = instrumentReader();
  // A cutter leaves a permanent change. The measurement ring alone cannot
  // reconstruct a 45-second cut when seeking through the most recent 15 s.
  // Keep sparse height/finish checkpoints every three seconds. At most eight
  // survive in this scene. Rebuild smooth normals only when seeking backwards.
  function remember(sequence: number) {
    let length = 0;
    for (let i = 0; i < positions.count; i++) if (positions.getY(i) < 0) length += 5;
    const cells = new Float32Array(length);
    for (let i = 0, j = 0; i < positions.count; i++) {
      const y = positions.getY(i);
      if (y >= 0) continue;
      cells[j++] = i;
      cells[j++] = y;
      cells[j++] = color.getX(i);
      cells[j++] = color.getY(i);
      cells[j++] = color.getZ(i);
    }
    return {
      sequence,
      previousX,
      previousZ,
      last,
      next,
      removed,
      spare,
      seed,
      cells,
      chips: pieces.map((chip) => ({ ...chip, p: chip.p.clone(), v: chip.v.clone() })),
    };
  }
  const checkpoints: ReturnType<typeof remember>[] = [];
  function rewind({ fresh, oldest, end }: Restart) {
    if (fresh) checkpoints.length = 0;
    const state = checkpoints.findLast((item) => item.sequence <= end && item.sequence >= oldest);
    if (!state) {
      reset();
      return oldest;
    }
    reset();
    const { cells, chips } = state;
    for (let j = 0; j < cells.length; j += 5) {
      const i = cells[j];
      positions.setY(i, cells[j + 1]);
      color.setXYZ(i, cells[j + 2], cells[j + 3], cells[j + 4]);
    }
    for (let j = 1; j < rows; j++)
      for (let i = 1; i < subdiv; i++) {
        const id = j * stride + i;
        const gx = positions.getY(id - 1) - positions.getY(id + 1);
        const gz = positions.getY(id - stride) - positions.getY(id + stride);
        if (!gx && !gz) continue;
        n.set(gx / (2 * dx), 1, gz / (2 * dz)).normalize();
        normals.setXYZ(id, n.x, n.y, n.z);
      }
    last = state.last;
    next = state.next;
    removed = state.removed;
    seed = state.seed;
    spare = state.spare;
    previousX = state.previousX;
    previousZ = state.previousZ;
    for (let i = 0; i < chips.length; i++) {
      const a = pieces[i],
        b = chips[i];
      a.p.copy(b.p);
      a.v.copy(b.v);
      a.birth = b.birth;
      a.life = b.life;
      a.phase = b.phase;
      a.settled = b.settled;
    }
    return state.sequence;
  }
  function append(point: InstrumentPoint, sequence = 0) {
    const x = point.x * 15,
      z = -point.y * 15,
      t = point.t;
    if (last < 0 || t < last) {
      reset();
      previousX = x;
      previousZ = z;
    }
    if (t === last) return;
    const step = T.MathUtils.clamp(t - last, 0, 0.12);
    feed(t, x, z, yDepth(point.z), step);
    fly(t, step, false);
    previousX = x;
    previousZ = z;
    last = t;
    if (sequence % 360 === 0 && sequence > (checkpoints.at(-1)?.sequence ?? 0)) {
      checkpoints.push(remember(sequence));
      if (checkpoints.length > 8) checkpoints.shift();
    }
  }
  return {
    top,
    update(f: WorldFrame, x: number, z: number, preview: boolean) {
      if (!read(f, append, rewind)) append({ t: f.t, x: x / 15, y: -z / 15, z: f.deckZ });
      if (preview) fly(f.t, 0, true);
      const depth = yDepth(f.deckZ);
      stock.userData.volume = removed;
      blank.visible = !preview;
      stock.visible = shavings.visible = preview;
      return { y: top + (preview ? -depth : 0.128 + f.deckZ * 15), removed };
    },
    dispose() {
      checkpoints.length = 0;
      shavings.dispose();
    },
  };
}
