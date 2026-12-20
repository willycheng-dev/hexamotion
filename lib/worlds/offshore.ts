import { onTape } from "./measure-feed";
import * as T from "three";
import {
  box,
  tube,
  mat,
  group,
  batch,
  mesh,
  glow,
  ring,
  instrumentTexture,
  seeded,
  wire,
} from "./experience-art";
import { halo, glowStamp, cabin, portrait } from "./shot";
import { rainfall, spray } from "./weather";
import { bridgeConsole, straightWiper } from "./bridge-wiper";
import { VESSEL_HEAVE_SCALE, sampleVesselWave } from "./wave-field";
import type { WorldFrame, ViewOptions } from "./types";

/** Instruments at the forward bridge. Gauges read the carrier and payload
 * separately so the compensation can be seen even while sailing into the swell. */
function bridge(vessel: T.Group, camera: T.PerspectiveCamera) {
  const bridge = group(vessel, 7.318, 8.927, -0.307);
  bridge.name = "Fore bridge";
  const paint = mat("#39434a", 0.34, 0.57),
    frame = mat("#1b2a31", 0.21, 0.39),
    trim = mat("#879897", 0.62, 0.28),
    black = mat("#111719", 0.15, 0.61),
    lamp = glow("#9ef4c6", 1),
    amber = glow("#efa453", 0.69);
  const map = instrumentTexture(1024, 400),
    c = map.ink;
  box(bridge, frame, [0.78, 1.19, 5.79], [1.152, -1.24, 0.458], 0.043);
  box(bridge, paint, [0.62, 0.461, 5.736], [1.153, 0.697, 0.44], 0.031);
  box(bridge, black, [0.093, 0.059, 4.72], [0.825, 0.485, 0.241], 0.014);
  box(bridge, black, [0.039, 0.109, 4.064], [0.773, -0.881, 0.25], 0.009);
  for (const s of [-1, 1]) {
    box(bridge, frame, [1.94, 0.097, 0.077], [0.755, 0.363, 1.734 * s], 0.014).rotation.z = 0.11;
    box(bridge, paint, [0.329, 0.669, 0.21], [1.082, 0.029, 1.704 * s], 0.038);
    box(bridge, frame, [0.21, 0.67, 0.396], [1.086, -0.696, 1.485 * s], 0.035);
    for (let i = s > 0 ? 0 : 1; i < 7; i++) {
      const x = 0.272 * i * s;
      box(bridge, frame, [0.135, 0.062, 0.193], [0.761, 0.518, x], 0.009);
      box(bridge, trim, [0.041, 0.033, 0.149], [0.696, 0.51, x], 0.004);
      tube(bridge, black, [0.831, -0.678, x], [0.762, -0.678, x], 0.047, 22);
      tube(bridge, trim, [0.762, -0.678, x], [0.72, -0.678, x], 0.033, 12);
    }
  }
  box(bridge, frame, [0.59, 0.61, 3.12], [1.147, -0.624, 0.24], 0.047);
  box(bridge, paint, [0.17, 0.14, 3.2], [0.96, -0.349, 0.24], 0.02);
  // Seal both cutaway edges beyond the pillars. These return panels
  // can enter the frame in a landscape phone's full-width shot.
  for (const side of [-1, 1]) {
    box(bridge, frame, [0.441, 0.756, 1.981], [1.157, -0.622, side * 2.271], 0.029);
    box(bridge, paint, [0.462, 0.469, 1.943], [1.131, 0.696, side * 2.319], 0.023);
    box(bridge, paint, [0.153, 1.672, 2.644], [1.19, 0.106, side * 3.018], 0.026);
    box(bridge, black, [3.176, 2.9, 0.148], [0.205, 0, side * 2.463], 0.021);
    box(bridge, trim, [0.137, 0.037, 1.382], [0.932, -0.284, side * 2.142], 0.016);
  }
  box(bridge, black, [0.036, 0.308, 0.783], [0.871, -0.413, 0], 0.016);
  mesh(
    bridge,
    new T.PlaneGeometry(0.737, 0.272),
    new T.MeshBasicMaterial({ map }),
    0.851,
    -0.412,
    0,
  ).rotation.y = -Math.PI / 2;
  for (const sign of [-1, 1]) {
    const z = 0.557 * sign;
    box(bridge, frame, [0.044, 0.249, 0.256], [0.875, -0.401, z], 0.013);
    for (let j = 0; j < 4; j++) {
      for (let k = 0; k < 3; k++) {
        box(
          bridge,
          black,
          [0.032, 0.035, 0.048],
          [0.837, -0.316 - 0.058 * j, z + (k - 1) * 0.078],
          0.006,
        );
        box(
          bridge,
          (j + k) % 2 === 0 ? lamp : amber,
          [0.006, 0.007, 0.027],
          [0.819, -0.313 - 0.058 * j, z + (k - 1) * 0.078],
        );
      }
    }
    box(bridge, frame, [0.084, 1.287, 0.097], [1.246, 0.1, 0.948 * sign], 0.014).rotation.z =
      -0.116;
    tube(bridge, trim, [1.146, -0.295, 0.954 * sign], [1.287, 0.724, 0.954 * sign], 0.013);
    for (let j = 0; j < 3; j++) {
      const b = 0.814 * sign + j * 0.216 * sign;
      tube(bridge, paint, [0.847, -0.381, b], [0.819, -0.381, b], 0.078, 22);
      ring(bridge, trim, 0.062, 0.007, "x", [0.812, -0.381, b]);
      tube(bridge, black, [0.819, -0.381, b], [0.771, -0.381, b], 0.044, 14);
    }
  }
  box(bridge, paint, [0.472, 0.074, 3.35], [1.064, 0.492, 0.266], 0.017);
  box(bridge, frame, [0.465, 0.051, 3.268], [1.145, -0.265, 0], 0.01);
  bridgeConsole(bridge);
  batch(bridge, true);
  const wipe = straightWiper(bridge);
  const fill = new T.PointLight(0xffc786, 0.28, 2);
  fill.position.set(0.187, -0.099, 0.237);
  bridge.add(fill);
  const wash = new T.PointLight(0x83b9ea, 0.37, 1.229);
  wash.position.set(0.447, -0.239, -0.564);
  bridge.add(wash);
  let last = -1;
  function draw(f: WorldFrame) {
    const { baseRoll: r, deckRoll: d, basePitch: p, deckPitch: k } = f;
    c.fillStyle = "#05141d";
    c.fillRect(0, 0, 1024, 400);
    c.textAlign = "center";
    const label = (s: string, x: number, y: number, size: number, color = "#deebe6") => {
      c.fillStyle = color;
      c.font = "bold " + size + "px Consolas";
      c.fillText(s, x, y);
    };
    for (const [i, roll, pitch] of [
      [0, r, p],
      [1, d, k],
    ]) {
      const x = i === 0 ? 199 : 825,
        y = 191;
      const ink = i === 0 ? "#fba14f" : "#68d7c3";
      c.save();
      c.translate(x, y);
      c.strokeStyle = "#28414d";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, 119, 0, Math.PI * 2);
      c.stroke();
      for (let a = 0; a < 36; a++) {
        c.rotate(Math.PI / 18);
        c.fillStyle = "#7c8e95";
        c.fillRect(-1, -112, 2, a % 3 === 0 ? 17 : 8);
      }
      c.rotate(roll);
      c.translate(0, pitch * 114);
      c.fillStyle = ink;
      c.fillRect(-93, -2, 186, 5);
      c.fillRect(-4, -17, 8, 32);
      c.restore();
      label(i === 0 ? "DECK" : "STABILIZED", x, 38, 32, ink);
      label(((roll * 180) / Math.PI).toFixed(2) + "°", x, 371, 47);
    }
    c.fillStyle = "#2d4954";
    c.fillRect(362, 18, 3, 364);
    c.fillRect(658, 18, 3, 364);
    label("HEAVE", 512, 54, 30, "#a1bac6");
    label((f.baseHeave / VESSEL_HEAVE_SCALE).toFixed(2) + " M", 512, 137, 46);
    label("RESIDUAL", 512, 249, 30, "#79b9bf");
    label(((Math.hypot(k, d) * 180) / Math.PI).toFixed(2) + "°", 512, 328, 51, "#6df0c9");
    map.publish();
  }
  return {
    update(active: boolean, f: WorldFrame, aspect: number, storm: boolean, quiet: boolean) {
      bridge.visible = active;
      if (!active) return;
      if (onTape(f) || Math.abs(f.t - last) > 0.039) {
        last = onTape(f) ? -1 : f.t;
        draw(f);
      }
      fill.intensity = storm ? 1.409 : 0.796;
      cabin(camera, aspect, bridge, [-0.593 * portrait(aspect), 0, 0], [1, -0.163, 0.0], 57);
      return wipe(f.t, storm && !quiet);
    },
  };
}
function horizon(scene: T.Scene, stamp: T.Texture) {
  const land = group(scene);
  const ship = mat("#232d36"),
    rust = mat("#563630"),
    paint = mat("#a5aeaa"),
    gold = glow("#f99747", 2);
  const random = seeded(9251);
  const running = group(scene);
  const boxes = [mat("#985538"), mat("#35525d"), mat("#a2876f")];
  for (const [angle, distance, s] of [
    [-0.263, 729, 0.94],
    [1.906, 770, 0.75],
    [3.711, 842, 0.91],
    [-1.08, 698, 0.81],
  ]) {
    const g = group(land, Math.cos(angle) * distance, -2, Math.sin(angle) * distance);
    g.rotation.y = -angle + 1.73;
    g.scale.setScalar(s);
    for (const [x, y, c, r] of [
      [-39, 31, 0xffdd8c, 39],
      [-48, 18, 0xff7738, 22],
      [51, 12, 0xffd385, 31],
    ]) {
      const offset = new T.Vector3(x, y, 0)
        .applyQuaternion(g.quaternion)
        .multiplyScalar(s)
        .add(g.position);
      const glow = halo(running, stamp, c, [offset.x, offset.y, offset.z], r, 0.97);
      glow.material.fog = false;
    }
    box(g, ship, [115, 11.2, 16], [0, 1.5, 0]);
    box(g, rust, [118, 2, 16.2], [0, 6, 0]);
    box(g, paint, [14, 11, 14.7], [-41, 12, 0]);
    box(g, ship, [11, 4.58, 6], [-47, 18, 0]);
    box(g, paint, [15, 4.97, 17], [-39, 19, 0]);
    for (const side of [-1, 1]) {
      box(g, gold, [14, 1.4, 0.16], [-39, 19.6, side * 8.56]);
      for (let i = 0; i < 8; i++)
        box(g, boxes[i % 3], [9, 3.84 + random() * 4.8, 7.4], [-26 + i * 9.79, 9.3, side * 3.85]);
    }
    tube(g, paint, [-39, 20, 0], [-39, 33, 0], 0.47, 8);
    box(g, gold, [1, 0.8, 1], [-39, 33, 0]);
  }
  batch(land, true);
  land.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return { land, running };
}
export function offshore(
  scene: T.Scene,
  ship: T.Group,
  buoy: T.Group,
  camera: T.PerspectiveCamera,
) {
  const wheelhouse = bridge(ship, camera);
  const stamp = glowStamp();
  const { land: ships, running } = horizon(scene, stamp);
  const flood = glow("#ffdea1", 2.1),
    cool = glow("#95d1ec", 0.94),
    rubber = mat(0x20272a, 0.2, 0.55),
    chrome = mat("#97acac", 0.63, 0.27);
  const mist = rainfall(scene, 87, 7600);
  const beacon = halo(buoy, stamp, 0xff8a21, [0, 3.687, 0], 5);
  const mast = halo(ship, stamp, 0xff3110, [2.3, 18.134, 0], 4);
  const nightLights = group(ship),
    deck = group(ship);
  nightLights.name = "Running lights";
  const plumes = [-1, 1].map((side) => {
    const hue = side > 0 ? 0x49efa9 : 0xff3321;
    const bulb = mesh(
      nightLights,
      new T.SphereGeometry(0.149, 14, 9),
      new T.MeshBasicMaterial({ color: new T.Color(hue).multiplyScalar(3.6) }),
      2.3,
      14.5,
      side * 2.05,
    );
    bulb.scale.y = 1.258;
    bulb.castShadow = false;
    halo(nightLights, stamp, hue, [2.3, 14.571, side * 2.05], 3.6);
    for (const a of [-1.97, 4.11, 8.73]) {
      box(deck, rubber, [0.496, 0.13, 0.301], [a, 5.593, side * 3.801], 0.026);
      box(deck, flood, [0.327, 0.061, 0.179], [a, 5.51, side * 3.823], 0.019);
      halo(nightLights, stamp, 0xffb758, [a, 5.436, side * 3.935], 2.846, 0.84);
    }
    for (let i = 0; i < 7; i++) {
      const a = -2.51 + 1.746 * i;
      box(nightLights, flood, [0.726, 0.155, 0.045], [a, 4.762, side * 3.765]);
    }
    for (const x of [11.923, 17.66]) {
      box(deck, chrome, [0.213, 0.434, 0.213], [x, 3.688, side * (x > 15 ? 2.744 : 4.143)], 0.035);
      box(deck, cool, [0.141, 0.115, 0.194], [x, 3.904, side * (x > 15 ? 2.744 : 4.143)], 0.018);
      halo(nightLights, stamp, 0xb1e9ff, [x, 3.941, side * (x > 15 ? 2.744 : 4.143)], 1.72, 0.713);
    }
    if (side < 0)
      for (let i = 0; i < 4; i++) {
        const at = 13.34 + i * 0.102;
        wire(
          deck,
          rubber,
          [
            [at, 3.535, -0.57],
            [at, 3.66, -0.81],
            [at + 0.13, 3.751, -1.15],
            [at + 0.24, 3.71, -1.61],
            [at + 0.03, 3.561, -1.857],
          ],
          0.043,
          14,
        );
      }
    for (let i = 0; i < 5; i++) {
      const z = (1.44 + i * 0.128) * side;
      box(deck, mat("#dab85f", 0.33, 0.56), [0.36, 0.012, 0.056], [15.112, 3.575, z]).rotation.y =
        0.71;
    }
    const s = spray(scene, 1040, 2.44, 0xdaf5fc, 1911 + side);
    s.object.rotation.y = -1.14 - (side < 0 ? 0.766 : 0);
    return { s, side };
  });
  const work = new T.PointLight(0xffba76, 1, 17);
  work.position.set(11.8, 7.5, 1.83);
  ship.add(work);
  const aft = new T.PointLight(0xff9242, 1, 18);
  aft.position.set(-8.7, 7.2, 1.24);
  ship.add(aft);
  batch(deck, true);
  const impact = new T.Vector3();
  return {
    update(f: WorldFrame, p: ViewOptions, aspect: number, quiet: boolean) {
      const t = f.t,
        storm = p.variant === 1;
      const path = wheelhouse.update(p.camera === 1, f, aspect, storm, quiet);
      running.visible = storm;
      ships.position.y = running.position.y = 0.35 * Math.sin(t * 0.49);
      nightLights.visible = storm;
      work.intensity = storm ? 26 : 0;
      aft.intensity = storm ? 37 : 0;
      flood.emissiveIntensity = storm ? 3.17 : 0.21;
      cool.emissiveIntensity = storm ? 2.1 : 0.27;
      mist.update(t, storm ? 0.74 : 0, p.tier, 0, 0, 9.33, -3.3);
      beacon.material.opacity =
        0.08 + (storm ? 3.2 : 1.45) * (1 - T.MathUtils.smoothstep(t % 3.4, 0.13, 0.63));
      mast.material.opacity =
        0.034 + (storm ? 1.58 : 0.63) * (1 - T.MathUtils.smoothstep(t % 2.6, 0.11, 0.35));
      for (const { s, side } of plumes) {
        impact
          .set(19.22, 0.13, 2.14 * side)
          .applyQuaternion(ship.quaternion)
          .add(ship.position);
        const water = sampleVesselWave(t, f.waveHeight, f.waveDirection, impact.x, impact.z);
        const rising =
          sampleVesselWave(t + 0.06, f.waveHeight, f.waveDirection, impact.x, impact.z).height -
          water.height;
        const level = T.MathUtils.clamp(
          f.waveHeight * (0.27 + 4.4 * rising + Math.max(0, water.height - impact.y) * 0.44),
          0,
          1,
        );
        s.object.position.set(impact.x, Math.max(water.height, impact.y - 0.095), impact.z);
        s.update(
          t,
          level * (storm ? 1.34 : 1),
          (0.027 + 0.33 * level) * (storm ? 1.24 : 0.82),
          side * 0.47,
        );
      }
      return path;
    },
    dispose() {
      stamp.dispose();
    },
  };
}
