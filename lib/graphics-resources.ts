import * as T from "three";

/**
 * Release GPU listeners without discarding CPU data. While a context is
 * lost WebGL ignores deletes. After it returns, deletes of the old handles
 * are invalid. Unhook them in the loss event, before Three swaps caches.
 * The same traversal is useful when permanently switching world models.
 */
export function releaseSceneBuffers(scene: T.Scene) {
  const geometries = new Set<T.BufferGeometry>();
  const materials = new Set<T.Material>();
  const textures = new Set<T.Texture>();
  if (scene.background instanceof T.Texture) textures.add(scene.background);
  if (scene.environment) textures.add(scene.environment);
  scene.traverse((o) => {
    if (o instanceof T.DirectionalLight || o instanceof T.PointLight || o instanceof T.SpotLight) {
      o.shadow.dispose();
      o.shadow.map = null;
      o.shadow.mapPass = null;
      o.shadow.needsUpdate = true;
    }
    if (o instanceof T.InstancedMesh) o.dispose();
    if (!("geometry" in o && o.geometry instanceof T.BufferGeometry && "material" in o)) return;
    geometries.add(o.geometry);
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of list) {
      if (!(mat instanceof T.Material) || materials.has(mat)) continue;
      materials.add(mat);
      for (const prop of Object.values(mat)) if (prop instanceof T.Texture) textures.add(prop);
      if (mat instanceof T.ShaderMaterial)
        for (const u of Object.values(mat.uniforms))
          if (u?.value instanceof T.Texture) textures.add(u.value);
    }
  });
  for (const g of geometries) g.dispose();
  for (const mat of materials) mat.dispose();
  for (const t of textures) {
    if (t.renderTarget) t.renderTarget.dispose();
    else t.dispose();
  }
}
