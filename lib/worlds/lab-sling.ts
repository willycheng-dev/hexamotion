import * as T from "three";
import { batch, box, group, mat, ring, tube, v } from "./experience-art";

/** Two outboard anchor points leave a clear volume for the participant's
 * head. The reels turn by the change in webbing length in plate motion. */
export function overheadSupport(scene: T.Scene, harness: T.Group) {
  const fixed = group(scene),
    alloy = mat(0xa1b1b8, 0.831, 0.289),
    rubber = mat(0x273842, 0.19, 0.75);
  const coat = mat(0x425a67, 0.513, 0.391),
    cord = mat(0xe6a458, 0.19, 0.641);
  const yarn = mat(0x604b38, 0.125, 0.732),
    signal = mat(0xf38d47, 0.26, 0.598);
  const z = -0.298,
    radius = 0.054;
  box(fixed, coat, [0.873, 0.068, 0.104], [0, 2.324, z], 0.012);
  tube(fixed, alloy, [-0.407, 2.295, z + 0.042], [0.407, 2.295, z + 0.042], 0.016, 18);
  const items = [-1, 1].map((s) => {
    const x = s * 0.336;
    box(fixed, rubber, [0.06, 0.077, 0.116], [0.418 * s, 2.325, z], 0.011);
    for (const j of [-1, 1]) {
      box(fixed, coat, [0.028, 0.101, 0.128], [x + 0.061 * j, 2.271, z], 0.009);
      tube(fixed, alloy, [x + 0.05 * j, 2.242, z], [x + 0.086 * j, 2.242, z], 0.02, 12);
      box(fixed, alloy, [0.015, 0.021, 0.037], [x + 0.061 * j, 2.298, z + 0.061], 0.004);
    }
    const reel = group(scene, x, 2.242, z);
    tube(reel, rubber, [-0.05, 0, 0], [0.05, 0, 0], radius, 32);
    for (const j of [-1, 1]) {
      ring(reel, alloy, 0.052, 0.009, "x", [0.042 * j, 0, 0]);
      ring(reel, signal, 0.052, 0.003, "x", [0.029 * j, 0, 0]);
    }
    box(reel, yarn, [0.042, 0.008, 0.009], [0, 0.053, 0]);
    batch(reel, true);
    const brace = group(harness, 0.147 * s, 1.247, -0.164);
    tube(brace, rubber, [0, -0.04, 0.037], [0, 0.02, 0.008], 0.024, 13);
    ring(brace, alloy, 0.029, 0.006, "z", [0, 0.023, 0]);
    box(brace, signal, [0.051, 0.008, 0.039], [0, 0, 0.014]);
    batch(brace, true);
    const from = v(x, 2.242, z + radius);
    const webbing = group(scene);
    box(webbing, cord, [0.033, 1, 0.004]);
    for (const d of [-0.012, 0.012]) box(webbing, yarn, [0.0017, 1, 0.0048], [d, 0, 0]);
    batch(webbing, true);
    webbing.name = "HX · tether " + s;
    return { s, from, reel, webbing };
  });
  batch(fixed, true);
  const to = v(),
    up = v(0, 1, 0),
    dir = v();
  return () => {
    harness.updateWorldMatrix(true, false);
    for (const { s, from, reel, webbing } of items) {
      to.set(s * 0.147, 1.291, -0.164).applyMatrix4(harness.matrixWorld);
      const l = dir.subVectors(from, to).length();
      webbing.position.copy(from).lerp(to, 0.5);
      webbing.scale.y = l;
      webbing.quaternion.setFromUnitVectors(up, dir.normalize());
      reel.rotation.x = (l - 0.722) / radius;
    }
  };
}
