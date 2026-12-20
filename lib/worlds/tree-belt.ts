import * as T from "three";
import { seeded } from "./experience-art";

export type Planting = {
  x: number;
  z: number;
  size: number;
  angle: number;
  tint: T.ColorRepresentation;
  kind: number;
  y?: number;
};
/** Existing CC0 renders shared with the city and rail scenes. A drag that
 * passes the belt sees depth instead of a single horizon locked to the eye. */
export function treeBelt(parent: T.Object3D, items: Planting[], manager?: T.LoadingManager) {
  const load = new T.TextureLoader(manager);
  const obj = new T.Object3D();
  const random = seeded(319512);
  let disposed = false;
  const materials: T.MeshBasicMaterial[] = [];
  const trees: T.InstancedMesh[] = [];
  const sources = ["tree_small_02", "jacaranda_tree", "shrub_02"];
  for (const [idx, key] of sources.entries()) {
    const plants = items.filter((p) => p.kind === idx);
    if (!plants.length) continue;
    const map = load.load("/worlds/seismic/" + key + ".webp", (t) => {
      if (disposed) t.dispose();
    });
    map.colorSpace = T.SRGBColorSpace;
    const foliage = new T.MeshBasicMaterial({
      map,
      alphaTest: 0.37,
      side: T.DoubleSide,
      alphaToCoverage: true,
    });
    materials.push(foliage);
    const mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1), foliage, plants.length * 2);
    for (const [i, p] of plants.entries()) {
      const angle = p.angle + random() * 0.98;
      for (let j = 0; j < 2; j++) {
        const h = p.size * (j ? 0.96 : 1);
        obj.scale.set(h * (idx === 2 ? 1.4 : idx === 1 ? 1.19 : 0.89), h, 1);
        obj.rotation.set(0, angle + j * Math.PI * 0.516, 0);
        obj.position.set(p.x, (p.y ?? 0) + h * 0.464, p.z);
        obj.updateMatrix();
        mesh.setMatrixAt(i * 2 + j, obj.matrix);
        mesh.setColorAt(i * 2 + j, new T.Color(p.tint).multiplyScalar(0.63 + 0.43 * random()));
      }
    }
    mesh.computeBoundingSphere();
    parent.add(mesh);
    trees.push(mesh);
  }
  return {
    update(brightness: number) {
      for (const m of materials) m.color.setScalar(brightness);
    },
    dispose() {
      disposed = true;
      trees.forEach((tree) => tree.dispose());
    },
  };
}
