import assert from "node:assert/strict";
import { DEFAULT_GEOMETRY, DEG, limits, type Pose } from "../lib/kinematics";
import { levelEnvelope } from "../lib/reach";
let n = 0;
for (const g of [
  DEFAULT_GEOMETRY,
  { ...DEFAULT_GEOMETRY, maxLength: 0.59 },
  { ...DEFAULT_GEOMETRY, baseRadius: 0.37, topRadius: 0.32, jointLimit: 36 * DEG },
]) {
  const volume = levelEnvelope(g);
  assert(volume.center);
  for (let i = 0; i < 72; i++) {
    const rim = volume.rim((Math.PI * 2 * i) / 72);
    assert(rim.r > 0.001 && !volume.span(rim.x * 1.0001, rim.y * 1.0001));
    for (const q of [0, 0.25, 0.5, 0.75, 0.95]) {
      const x = rim.x * q,
        y = rim.y * q;
      const { lo, hi } = volume.span(x, y)!;
      for (const [z, expected] of [
        [lo - 0.00015, false],
        [lo + 0.00015, true],
        [(lo + hi) * 0.5, true],
        [hi - 0.00015, true],
        [hi + 0.00015, false],
      ] as const) {
        const pose: Pose = [x, y, z, 0, 0, 0];
        assert.equal(limits(pose, g).valid, expected);
        n++;
      }
    }
  }
}
console.log(n, "level reach checks against limits");
