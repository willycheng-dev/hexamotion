import * as T from "three";
import type { XYZ } from "./experience-art";
/** Fixed vertex buffer for a deformable instrument lead. Parallel transport
 * keeps the cross-section continuous at bends without rebuilding materials. */
export function flexWire(
  parent: T.Object3D,
  material: T.Material,
  points: XYZ[],
  radius: number,
  n = 36,
  gauge = 9,
) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const data = new T.BufferGeometry(),
    count = (n + 1) * gauge;
  const position = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const normals = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const idx: number[] = [];
  const radii = Array.from({ length: gauge }, (_, i) => [
    Math.sin((i * Math.PI * 2) / gauge),
    Math.cos((i * Math.PI * 2) / gauge),
  ]);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < gauge; j++) {
      const a = i * gauge + j,
        b = i * gauge + ((j + 1) % gauge);
      idx.push(a, b, a + gauge, b, b + gauge, a + gauge);
    }
  data.setIndex(idx);
  data.setAttribute("position", position);
  data.setAttribute("normal", normals);
  const m = new T.Mesh(data, material);
  parent.add(m);
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  const q = new T.Vector3(),
    dir = new T.Vector3(),
    orth = new T.Vector3(),
    side = new T.Vector3(),
    axis = new T.Vector3();
  function pose() {
    side.set(0, 0, 1);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      curve.getPoint(t, q);
      curve.getTangent(t, dir);
      if (Math.abs(dir.dot(side)) > 0.99999) side.set(1, 0, 0);
      orth.crossVectors(dir, side).normalize();
      side.crossVectors(orth, dir).normalize();
      for (const [j, [a, b]] of radii.entries()) {
        axis.copy(orth).multiplyScalar(a).addScaledVector(side, b);
        const k = i * gauge + j;
        normals.setXYZ(k, axis.x, axis.y, axis.z);
        position.setXYZ(k, q.x + radius * axis.x, q.y + radius * axis.y, q.z + radius * axis.z);
      }
    }
    position.needsUpdate = normals.needsUpdate = true;
  }
  pose();
  return { curve, pose, cable: m };
}
