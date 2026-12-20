import * as T from "three";
import { batch, box, group, mat, ring, tube } from "./experience-art";

/** A straight-line marine wiper. The track runs along the vessel's Z axis,
 * the blade is a child of the ship, so both heave and roll are inherited.
 * Its glass datum is shared with WorldLens, including in vertical formats. */
export function straightWiper(wheelhouse: T.Group) {
  const rubber = mat(0x11191f, 0.139, 0.46),
    arm = mat(0x28323c, 0.594, 0.333);
  const hardware = mat(0x99a7ae, 0.765, 0.273),
    black = mat(0x111d29, 0.338, 0.326);
  const rail = group(wheelhouse);
  const glass = group(wheelhouse, 1.309, 0, 0);
  glass.name = "Bridge · windshield datum";
  box(rail, black, [0.097, 0.074, 1.846], [1.305, 0.456, 0], 0.018);
  box(rail, arm, [0.035, 0.062, 1.763], [1.237, 0.457, 0], 0.008);
  tube(rail, hardware, [1.311, 0.421, -0.917], [1.311, 0.421, 0.917], 0.014, 16);
  for (const side of [-1, 1]) {
    box(rail, arm, [0.216, 0.122, 0.077], [1.282, 0.465, side * 0.884], 0.011);
    box(rail, rubber, [0.026, 0.714, 0.031], [1.308, 0.116, side * 0.906], 0.008);
    for (let n = 0; n < 4; n++) {
      const y = n * 0.187 - 0.127;
      tube(
        rail,
        arm,
        [1.154 + 0.111 * y, y, side * 0.938],
        [1.194 + 0.111 * y, y, side * 0.938],
        0.012,
        10,
      );
      tube(
        rail,
        hardware,
        [1.151 + 0.111 * y, y, side * 0.938],
        [1.156 + 0.111 * y, y, side * 0.938],
        0.007,
        6,
      );
    }
  }
  const slide = group(glass);
  slide.name = "Bridge · traveling blade";
  box(slide, arm, [0.071, 0.068, 0.108], [0.015, 0.421, 0], 0.009);
  tube(slide, hardware, [-0.027, 0.417, 0], [0.052, 0.417, 0], 0.019, 16);
  tube(slide, black, [0.056, 0.421, 0], [0.043, 0.102, 0], 0.012, 12);
  for (const s of [-1, 1]) {
    tube(slide, arm, [0.043, 0.102, 0], [0.026, 0.101 + s * 0.214, 0], 0.009, 10);
    tube(slide, arm, [0.026, 0.1 + s * 0.21, 0], [0.018, 0.101 + s * 0.284, 0], 0.008, 9);
    ring(slide, rubber, 0.009, 0.003, "z", [0.027, 0.101 + s * 0.214, 0]);
  }
  tube(slide, hardware, [0.043, 0.103, -0.019], [0.043, 0.103, 0.019], 0.014, 16);
  box(slide, rubber, [0.017, 0.634, 0.017], [0.009, 0.099, 0], 0.004);
  box(slide, arm, [0.008, 0.619, 0.011], [0.021, 0.101, 0], 0.002);
  batch(slide, true);
  batch(rail, true);
  wheelhouse.traverse((o) => {
    if (o instanceof T.Mesh) o.castShadow = false;
  });
  const blade = { glass, phase: 0, rate: 2.42, span: 0.789 };
  return (time: number, rain: boolean) => {
    blade.phase = rain ? (time * blade.rate + Math.PI / 2) % (2 * Math.PI) : Math.PI / 2;
    slide.position.z = blade.span * Math.sin(blade.phase);
    return rain ? blade : undefined;
  };
}

export function bridgeConsole(bridge: T.Group) {
  const brass = mat(0xb6945e, 0.73, 0.313),
    knurled = mat(0x253543, 0.573, 0.439);
  const bezel = mat(0x455c64, 0.444, 0.318),
    nickel = mat(0xa5afb2, 0.806, 0.247),
    boot = mat(0x101419, 0.085, 0.645);
  const warm = new T.MeshStandardMaterial({
    color: 0xea984a,
    emissive: 0xfd823b,
    emissiveIntensity: 1.316,
  });
  // Glare hood, gasket, bezel and quarter-turn screws on the display.
  box(bridge, bezel, [0.026, 0.325, 0.795], [0.874, -0.413, 0], 0.009);
  box(bridge, boot, [0.091, 0.018, 0.843], [0.837, -0.26, 0], 0.007);
  box(bridge, nickel, [0.006, 0.004, 0.789], [0.793, -0.257, 0], 0.0018);
  for (const s of [-1, 1]) {
    box(bridge, boot, [0.014, 0.009, 1.3], [0.902, -0.241, 0.769 * s], 0.004);
    for (let j = 0; j < 3; j++) {
      const z = s * (0.814 + 0.216 * j);
      tube(bridge, knurled, [0.802, -0.381, z], [0.751, -0.381, z], 0.046, 32);
      ring(bridge, brass, 0.042, 0.0036, "x", [0.752, -0.381, z]);
      tube(bridge, boot, [0.758, -0.381, z], [0.748, -0.381, z], 0.037, 27);
      const index = (j - 1) * 0.46 + s * 0.371;
      box(
        bridge,
        warm,
        [0.004, 0.021, 0.006],
        [0.745, -0.381 + 0.02 * Math.cos(index), z + 0.02 * Math.sin(index)],
        0.001,
      ).rotation.x = index;
      for (let i = 0; i < 13; i++) {
        const a = (i - 6) * 0.26;
        box(
          bridge,
          i === 6 ? brass : nickel,
          [0.009, 0.012, 0.004],
          [0.81, -0.381 + 0.089 * Math.cos(a), z + 0.089 * Math.sin(a)],
          0.0015,
        ).rotation.x = a;
      }
    }
    for (const y of [-0.269, -0.56])
      for (const z of [0.378, 0.21, 0.059]) {
        tube(bridge, nickel, [0.856, y, z * s], [0.848, y, z * s], 0.004, 8);
        tube(bridge, boot, [0.85, y, z * s], [0.846, y, z * s], 0.0024, 6);
      }
    for (const z of [0.15, 0.41, 0.67, 0.93, 1.19]) {
      box(bridge, boot, [0.215, 0.006, 0.216], [1.083, -0.236, z * s], 0.003);
      for (let j = 0; j < 7; j++) {
        box(bridge, knurled, [0.012, 0.009, 0.201], [0.992 + 0.029 * j, -0.232, z * s]);
      }
    }
    box(bridge, bezel, [0.029, 0.109, 0.823], [0.869, -0.635, s * 0.416], 0.008);
    for (let i = 0; i < 6; i++) {
      const z = (0.076 + 0.136 * i) * s;
      box(bridge, knurled, [0.013, 0.061, 0.092], [0.849, -0.638, z], 0.005);
      box(bridge, i % 3 === 0 ? warm : nickel, [0.005, 0.006, 0.041], [0.842, -0.625, z]);
    }
    box(bridge, boot, [0.058, 0.646, 0.069], [1.259, 0.081, s * 1.641], 0.006);
    tube(bridge, nickel, [1.189, 0.398, s * 1.632], [1.198, -0.206, s * 1.632], 0.011);
    for (let i = 0; i < 6; i++) {
      const z = (0.136 + 0.248 * i) * s;
      box(bridge, knurled, [0.113, 0.065, 0.207], [0.776, 0.592, z], 0.013);
      box(bridge, boot, [0.058, 0.04, 0.173], [0.715, 0.589, z], 0.005);
      box(bridge, i % 3 === 2 ? warm : nickel, [0.009, 0.012, 0.086], [0.684, 0.59, z]);
    }
  }
}
