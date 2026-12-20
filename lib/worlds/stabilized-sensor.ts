import * as T from "three";
import { actuatorMount, motorOutlet } from "../actuator-mount";
import { ServiceCable } from "../service-cable";
import { harnessLength } from "../cable-rod";
import { anchors, actuatorDimensions, DEFAULT_GEOMETRY, HOME, quaternion } from "../kinematics";
import { makeLeg, makePlates, positionActuator } from "../machined-model";
import { batch, box, mat, glow, group, mesh, ring, tube, turn, placard } from "./experience-art";
import type { WorldFrame } from "./types";

const data = DEFAULT_GEOMETRY;
const { barrel, rod } = actuatorDimensions(data.maxLength);
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const up = v(0, 0, 1);
/** Inspection LOD reuses the same sockets, machined parts, anti-twist mounts
 * and cable strain reliefs as the lab. Keep this assembly in Z-up coordinates.
 * The foredeck conversion is a rigid change of basis, separate from heave scale. */
export function sensorRig(ship: T.Group) {
  const mount = group(ship, 14.55, 3.75, 0.2);
  mount.rotation.x = -Math.PI / 2;
  mount.scale.setScalar(3.55);
  const { lower, upper } = makePlates(data);
  mount.add(lower, upper);
  const { base, top } = anchors(data);
  const neutral = base.map(actuatorMount);
  const legs = base.map((_, i) => makeLeg(i, data));
  const cables = base.map((_, i) => new ServiceCable(harnessLength(data), i, "sensor"));
  mount.add(...legs, ...cables);
  const sensor = group(upper, 0, 0, 0.024);
  const graphite = mat("#202933", 0.64, 0.271),
    iron = mat("#778991", 0.73, 0.33),
    ceramic = mat("#e4e2d9", 0.184, 0.412);
  const bronze = mat("#ba7337", 0.861, 0.284),
    rubber = mat("#15191d", 0.063, 0.784),
    signal = glow("#3bffd0", 2.36);
  const glass = new T.MeshPhysicalMaterial({
    color: 0x174560,
    roughness: 0.064,
    metalness: 0.61,
    clearcoat: 1,
    clearcoatRoughness: 0.033,
  });
  turn(
    sensor,
    graphite,
    [
      [0, 0],
      [0.154, 0],
      [0.158, 0.004],
      [0.158, 0.016],
      [0.143, 0.022],
      [0.137, 0.037],
      [0.13, 0.045],
      [0, 0.045],
    ],
    "z",
    [0, 0, 0],
    54,
  );
  for (const z of [0.006, 0.013, 0.024, 0.038])
    ring(
      sensor,
      z < 0.02 ? iron : bronze,
      z < 0.02 ? 0.154 : z < 0.03 ? 0.139 : 0.132,
      0.002,
      "z",
      [0, 0, z],
    );
  turn(
    sensor,
    ceramic,
    [
      [0, 0.046],
      [0.124, 0.046],
      [0.131, 0.053],
      [0.132, 0.116],
      [0.128, 0.135],
      [0.116, 0.152],
      [0.098, 0.156],
      [0, 0.156],
    ],
    "z",
    [0, 0, 0],
    54,
  );
  ring(sensor, rubber, 0.13, 0.002, "z", [0, 0, 0.071]);
  for (let i = 0; i < 16; i++) {
    const a = (i / 8) * Math.PI;
    const x = 0.147 * Math.cos(a),
      y = 0.147 * Math.sin(a);
    tube(sensor, iron, [x, y, 0.018], [x, y, 0.024], 0.0045, 6);
  }
  for (const s of [-1, 1]) {
    box(sensor, graphite, [0.031, 0.12, 0.149], [0.125 * s, 0, 0.164], 0.015);
    tube(sensor, iron, [0.111 * s, 0, 0.213], [0.145 * s, 0, 0.213], 0.054, 36);
    tube(sensor, graphite, [0.145 * s, 0, 0.213], [0.146 * s, 0, 0.213], 0.047, 36);
    ring(sensor, bronze, 0.043, 0.0023, "x", [0.148 * s, 0, 0.213]);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const y = 0.036 * Math.cos(a),
        z = 0.213 + 0.036 * Math.sin(a);
      tube(sensor, iron, [0.145 * s, y, z], [0.151 * s, y, z], 0.003, 6);
    }
    for (let i = 0; i < 6; i++)
      box(
        sensor,
        rubber,
        [0.052, 0.002, 0.0023],
        [0.067 * s, -0.111, 0.089 + 0.005 * i],
      ).rotation.z = s * 0.515;
  }
  mesh(sensor, new T.SphereGeometry(0.121, 60, 41), ceramic, 0, 0, 0.219);
  ring(sensor, iron, 0.121, 0.0021, "x", [0, 0, 0.219]);
  for (const s of [-1, 1]) {
    const x = 0.042 * s;
    tube(sensor, graphite, [x, -0.083, 0.22], [x, -0.128, 0.22], 0.041, 32);
    tube(sensor, rubber, [x, -0.128, 0.22], [x, -0.133, 0.22], 0.036, 32);
    tube(sensor, glass, [x, -0.133, 0.22], [x, -0.136, 0.22], 0.029, 36);
    ring(sensor, iron, 0.032, 0.0015, "y", [x, -0.134, 0.22]);
    ring(sensor, graphite, 0.022, 0.0024, "y", [x, -0.137, 0.22]);
    ring(sensor, bronze, 0.014, 0.0012, "y", [x, -0.137, 0.22]);
    tube(sensor, glass, [x, -0.137, 0.22], [x, -0.139, 0.22], 0.012, 36);
  }
  tube(sensor, signal, [0, -0.116, 0.269], [0, -0.119, 0.269], 0.005, 18);
  box(sensor, graphite, [0.099, 0.009, 0.031], [0, -0.131, 0.096], 0.002);
  placard(
    sensor,
    "HX  /  EO-6",
    [0, -0.137, 0.096],
    0.088,
    0.019,
    "#eef2ea",
    "#1e2426",
    Math.PI,
  ).rotation.set(Math.PI * 0.5, 0, 0);
  batch(sensor, true);
  // Both lens housings look over the starboard bow.
  sensor.rotation.z = -0.467;
  const fixed = new T.Quaternion(),
    inverse = new T.Quaternion();
  const point = v(),
    exit = v(),
    face = v();
  return {
    mount,
    update(f: WorldFrame) {
      inverse.copy(quaternion([0, 0, 0, f.baseRoll, f.basePitch, 0])).invert();
      upper.position
        .set(f.deckX, f.deckY, HOME[2] + f.deckZ - f.baseHeave)
        .applyQuaternion(inverse);
      upper.quaternion
        .copy(quaternion([0, 0, 0, f.deckRoll, f.deckPitch, f.deckYaw]))
        .premultiply(inverse);
      for (let i = 0; i < 6; i++) {
        const leg = legs[i],
          seat = neutral[i];
        point.copy(top[i]).applyQuaternion(upper.quaternion).add(upper.position);
        positionActuator(leg, base[i], point, seat.neutral, fixed, rod);
        motorOutlet(leg, barrel, exit);
        cables[i].updateAnchors(
          exit,
          seat.cableSocket,
          face.copy(up).applyQuaternion(leg.quaternion),
          up,
        );
      }
    },
  };
}
