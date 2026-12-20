import * as T from "three";

/** A camera can hide an entire cockpit, including its local lights. Three
 * specialises every lit material to the number and type of active lights.
 * Keep that shader signature constant across the cut. An unlit substitute
 * occupies the same slot only while its parent assembly is out of view.
 * No changes to visible lights, shadows, maps or the real scene hierarchy. */
type LocalLight = T.SpotLight | T.PointLight;
interface Slot {
  source: LocalLight;
  dark: LocalLight;
}
const lighting = new WeakMap<T.Scene, Slot[]>();
export function prepareShotLights(scene: T.Scene) {
  let slots = lighting.get(scene);
  if (!slots) {
    const collected: Slot[] = [];
    scene.traverse((object) => {
      if (
        object.parent === scene ||
        !(object instanceof T.PointLight || object instanceof T.SpotLight) ||
        object.castShadow ||
        (object instanceof T.SpotLight && object.map)
      )
        return;
      const dark =
        object instanceof T.SpotLight ? new T.SpotLight(0, 0, 0.01) : new T.PointLight(0, 0, 0.01);
      dark.name = "Inactive local light";
      dark.layers.mask = object.layers.mask;
      collected.push({ source: object, dark });
    });
    for (const slot of collected) scene.add(slot.dark);
    lighting.set(scene, (slots = collected));
  }
  for (const { source, dark } of slots) {
    let parent: T.Object3D | null = source;
    while (parent && parent !== scene && parent.visible) parent = parent.parent;
    dark.visible = parent !== scene;
  }
}
