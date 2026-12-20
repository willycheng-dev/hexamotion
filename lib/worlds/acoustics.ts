import { Vector3, type Object3D } from "three";
import type { WorldView } from "./types";

/**
 * Local speaker coordinates follow even an invisible airframe or a hinged
 * component. 'reference' is a mix distance in the units of this world,
 * not a universal mapping between a microscope and a kilometre of terrain.
 */
export function source(parent: Object3D, reference: number, x = 0, y = 0, z = 0) {
  return { parent, reference, position: new Vector3(x, y, z) };
}
export type Emitter = ReturnType<typeof source>;
export type Sources = readonly [Emitter, Emitter, Emitter?];

export class Path {
  pan = 0;
  gain = 1;
  tone = 17500;
  distance = 0;
  private local = new Vector3();

  read({ parent, position, reference }: Emitter, view: WorldView["camera"]) {
    parent.updateWorldMatrix(true, false);
    const ray = this.local
      .copy(position)
      .applyMatrix4(parent.matrixWorld)
      .applyMatrix4(view.matrixWorldInverse);
    this.distance = ray.length();
    // A finite source prevents an unstable jump at the microphone. Preserve
    // a diffuse floor, even when a vehicle is just a few pixels across.
    const radius = reference * 0.071;
    const inv = 1 / Math.sqrt(ray.lengthSq() + radius * radius);
    const ratio = this.distance / reference;
    const back = Math.max(0, ray.z * inv);
    this.pan = 0.92 * ray.x * inv;
    this.gain = (0.42 + 0.73 / Math.sqrt(1 + 0.58 * ratio * ratio)) * (1 - 0.18 * back);
    this.tone = 18100 / (1 + 1.39 * back + 0.39 * Math.max(0, ratio - 1));
  }
}

/** Value snapshot only. No link to the previous world after it has been released. */
export class SoundField {
  readonly paths = [new Path(), new Path(), new Path()] as const;
  count = 0;
  sample(world: WorldView) {
    const { sources, camera } = world;
    this.count = sources?.length ?? 0;
    if (!sources) return;
    camera.updateWorldMatrix(true, false);
    for (let i = 0; i < this.count; i++) this.paths[i].read(sources[i]!, camera);
  }
}
