import * as T from "three";
import { mesh } from "./experience-art";

/** Repeated rigid parts (e.g. wheel assemblies) retain a full transform
 * per copy. One shared instance buffer drives every metal / paint group.
 * The prototype has been flattened into local coordinates by batch(). */
export function repeated(parent: T.Object3D, prototype: T.Group, count: number) {
  const matrices = new T.InstancedBufferAttribute(new Float32Array(count * 16), 16);
  matrices.setUsage(T.DynamicDrawUsage);
  const hardware: T.InstancedMesh[] = [];
  for (const m of prototype.children) {
    if (!(m instanceof T.Mesh)) throw new Error("Static rail kit expected");
    const copies = new T.InstancedMesh(m.geometry, m.material, count);
    copies.instanceMatrix = matrices;
    copies.frustumCulled = false;
    copies.castShadow = m.castShadow;
    copies.receiveShadow = m.receiveShadow;
    hardware.push(copies);
    parent.add(copies);
  }
  prototype.removeFromParent();
  const pose = new T.Object3D();
  return {
    count,
    place(i: number, x: number, y: number, z: number, heading: number, roll = 0) {
      pose.position.set(x, y, z);
      pose.rotation.set(roll, heading, 0, "YXZ");
      pose.updateMatrix();
      pose.matrix.toArray(matrices.array, i * 16);
    },
    upload(shown = count) {
      for (const mesh of hardware) {
        mesh.visible = shown > 0;
        mesh.count = shown;
      }
      if (shown > 0) matrices.needsUpdate = true;
    },
    dispose() {
      for (const m of hardware) m.dispose();
    },
  };
}

type Section = [number, number, number, number];
type Station = (z: number) => number;

/** Swept sections use the same samples of the centreline. Compute the
 * bend and tangent once per station for *all* rails and tunnel segments.
 * The normal is the cross product of the tangent and the local section. */
export function trackSections(scene: T.Scene, near: number, far: number, steps: number) {
  const strips = new Map<T.Material, Section[]>();
  const distance = Float64Array.from(
    { length: steps + 1 },
    (_, j) => near + ((far - near) * j) / steps,
  );
  const offsets = new Float64Array(steps + 1),
    slopes = new Float64Array(steps + 1);
  const buffers: {
    material: T.Material;
    items: Section[];
    positions: T.BufferAttribute;
    normals: T.BufferAttribute;
  }[] = [];
  const stride = (steps + 1) * 2;
  return {
    add(left: number, right: number, y1: number, y2: number, m: T.Material) {
      const group = strips.get(m) ?? [];
      group.push([left, right, y1, y2]);
      strips.set(m, group);
    },
    build() {
      for (const [material, items] of strips) {
        const n = items.length * stride;
        const positions = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(
          T.DynamicDrawUsage,
        );
        const normals = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(
          T.DynamicDrawUsage,
        );
        const uv = new T.BufferAttribute(new Float32Array(n * 2), 2);
        const idx: number[] = [];
        for (const [i, [l, r, b, t]] of items.entries()) {
          for (let j = 0; j <= steps; j++) {
            const a = i * stride + 2 * j;
            uv.setXY(a, (l + b) / 2.65, distance[j] / 2.65);
            uv.setXY(a + 1, (r + t) / 2.65, distance[j] / 2.65);
            if (j < steps) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
          }
        }
        const g = new T.BufferGeometry()
          .setAttribute("position", positions)
          .setAttribute("normal", normals)
          .setAttribute("uv", uv)
          .setIndex(idx);
        const part = mesh(scene, g, material);
        part.castShadow = false;
        part.frustumCulled = false;
        buffers.push({ material, items, positions, normals });
      }
    },
    update(loc: Station, angle: Station) {
      for (let j = 0; j <= steps; j++) {
        offsets[j] = loc(distance[j]);
        slopes[j] = Math.tan(angle(distance[j]));
      }
      for (const { material, items, positions, normals } of buffers) {
        if (!material.visible) continue;
        for (let i = 0; i < items.length; i++) {
          const [l, r, b, t] = items[i];
          const nx = b - t,
            ny = r - l,
            plane = nx * nx + ny * ny;
          for (let j = 0; j <= steps; j++) {
            const k = i * stride + 2 * j,
              nz = -slopes[j] * nx;
            const inv = 1 / Math.sqrt(plane + nz * nz);
            normals.setXYZ(k, nx * inv, ny * inv, nz * inv);
            normals.setXYZ(k + 1, nx * inv, ny * inv, nz * inv);
            positions.setXYZ(k, offsets[j] + l, b, distance[j]);
            positions.setXYZ(k + 1, offsets[j] + r, t, distance[j]);
          }
        }
        positions.needsUpdate = normals.needsUpdate = true;
      }
    },
  };
}
