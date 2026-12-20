import { source as soundAt } from "./acoustics";
import * as T from "three";
import {
  group,
  mesh,
  box,
  cyl,
  rod,
  cable,
  ring,
  bolt,
  shadow,
  metal,
  studio,
  texture,
  placard,
  compact,
} from "./precision-art";
import { defaultView, type Optics, type WorldView } from "./types";
import { gimbalPlot } from "./gimbal-plot";
import { sensors, studioRig } from "./camera-sensors";
import { frame, cabin, portrait } from "./shot";

export function createWorld(manager?: T.LoadingManager): WorldView {
  const ws = studio(manager, "/worlds/camera/stage-environment.webp", {
    eye: [2.17, 2.78, 6.68],
    target: [0.01, 1.52, -0.22],
    fov: 34,
    rot: 2.02,
    bg: 0.72,
    blur: 0.052,
    key: 3.25,
  });
  const { scene } = ws,
    base = group(scene),
    black = metal("#242527", 0.53, 0.35),
    rubber = metal("#232426", 0.1, 0.53),
    silver = metal("#b9bfbb", 0.86, 0.23),
    red = metal("#b14e39", 0.53, 0.3),
    gold = metal("#ba9a61", 0.8, 0.31),
    wood = metal("#755643", 0.24, 0.55),
    cream = metal("#d7ccba", 0.32, 0.51);
  let deckMap: T.Texture | undefined;
  if (typeof document !== "undefined") {
    deckMap = new T.TextureLoader(manager).load("/worlds/camera/deck.webp");
    deckMap.wrapS = deckMap.wrapT = T.RepeatWrapping;
    deckMap.repeat.set(4, 3);
    deckMap.colorSpace = T.SRGBColorSpace;
    deckMap.anisotropy = 4;
  }
  box(base, [13.6, 0.18, 9.8], [0, -0.13, -0.5], wood, 0.09);
  for (const z of [-4.813, 3.937]) {
    box(base, [13.382, 0.282, 0.183], [0, -0.339, z], wood, 0.016);
    for (const s of [-1, 1]) {
      box(base, [0.191, 3.607, 0.225], [s * 5.313, -1.951, z], black, 0.017);
      box(base, [0.143, 3.605, 0.241], [s * 2.646, -1.944, z], black, 0.015);
    }
  }
  box(base, [13.415, 0.036, 0.068], [0, -0.281, 4.286], gold);
  box(base, [21.174, 0.127, 18.193], [0, -3.798, 0], rubber);
  const deck = mesh(
    base,
    new T.PlaneGeometry(13.48, 9.66),
    new T.MeshStandardMaterial({ map: deckMap, color: 0xa9a598, metalness: 0.16, roughness: 0.6 }),
    [0, -0.035, -0.5],
  );
  deck.rotation.x = -Math.PI / 2;
  shadow(base, -1.45, 0.57, 2.5, 1.85, -0.009, 0.68);
  const center = new T.Vector3(1.16, 2.06, -1.36),
    origin = new T.Vector3(-1.3, 1.57, 0.49);
  const handle = group(base, [origin.x, 0, origin.z]);
  rod(handle, [0, 0.2, 0], [0, 0.94, 0], 0.105, rubber, 32);
  for (let i = 0; i < 16; i++) ring(handle, 0.105, 0.008, [0, 0.26 + i * 0.037, 0], black);
  for (const a of [0.2, 2.3, 4.5]) {
    const x = Math.cos(a) * 0.57,
      z = Math.sin(a) * 0.57;
    rod(handle, [0, 0.23, 0], [x, 0.025, z], 0.05, black);
    box(handle, [0.14, 0.046, 0.12], [x, 0.009, z], rubber, 0.014);
  }
  const rig = group(base, [origin.x, 0.91, origin.z]);
  rig.scale.setScalar(1.24);
  const yaw = Math.atan2(center.x - origin.x, center.z - origin.z);
  const crane = group(rig);
  crane.rotation.y = yaw;
  cyl(crane, 0.19, 0.165, 0.27, [0, 0.105, 0], black, 40);
  ring(crane, 0.174, 0.012, [0, 0.19, 0], red);
  rod(crane, [0, 0.2, 0], [-0.63, 0.43, -0.2], 0.077, black, 20);
  rod(crane, [-0.63, 0.43, -0.2], [-0.63, 0.7, 0.02], 0.082, black, 20);
  const bearing = cyl(crane, 0.149, 0.15, 0.23, [-0.61, 0.7, 0.06], black, 40);
  bearing.rotation.z = Math.PI / 2;
  const metalCap = cyl(crane, 0.107, 0.107, 0.24, [-0.62, 0.7, 0.06], silver, 40);
  metalCap.rotation.z = Math.PI / 2;
  const gimbal = group(rig, [0, 0.61, 0]);
  gimbal.rotation.y = yaw;
  box(gimbal, [1.34, 0.109, 0.35], [0, -0.1, 0], black, 0.036);
  rod(gimbal, [0.59, -0.09, 0], [0.65, 0.16, -0.06], 0.05, black);
  cyl(gimbal, 0.13, 0.13, 0.08, [0.62, 0.13, -0.06], red);
  const camera = group(gimbal, [0, -0.02, 0]);
  ws.model("/worlds/camera/Camera_01.glb", camera, 0.78, 0, (g) => {
    const strap = g.getObjectByName("Camera_01_strap");
    if (strap) {
      strap.removeFromParent();
      strap.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
    }
  });
  for (const x of [-0.48, 0.48]) {
    rod(gimbal, [x, -0.075, -0.25], [x, -0.075, 0.43], 0.025, silver);
    bolt(gimbal, [x, -0.046, 0.44], 0.045, black, gold);
  }
  cable(
    crane,
    [
      [-0.6, 0.65, 0.04],
      [-0.76, 0.63, -0.34],
      [-0.38, 0.39, -0.49],
      [-0.18, 0.28, -0.22],
    ],
    0.021,
    rubber,
  );
  // The subject sits on a sweep with a real sculptural silhouette and colour calibration chart.
  const set = group(base, [center.x, 0, center.z]);
  box(set, [1.91, 0.17, 1.68], [0, 0.071, 0], wood, 0.045);
  box(set, [1.66, 0.82, 1.43], [0, 0.55, 0], cream, 0.026);
  box(set, [1.78, 0.094, 1.53], [0, 1.01, 0], black, 0.024);
  ws.model("/worlds/camera/marble_bust_01.glb", group(set, [0, 1.06, 0]), 1.59, -0.53);
  const chart = group(set, [0.92, 0.49, 0.66]);
  chart.rotation.y = -0.34;
  box(chart, [0.83, 0.62, 0.05], [0, 0, 0], black, 0.014);
  const swatches = [
    "#795d4c",
    "#c28970",
    "#647d9e",
    "#627959",
    "#8373a4",
    "#69a6ae",
    "#d99145",
    "#5c6b9e",
    "#bf6a68",
    "#795a80",
    "#98ab56",
    "#d7a94a",
    "#506398",
    "#58855e",
    "#aa4e52",
    "#f1d49a",
    "#a87b9a",
    "#609ba0",
    "#e9e6d9",
    "#bfbdb3",
    "#93938b",
    "#71736a",
    "#484c46",
    "#282c28",
  ];
  swatches.forEach((color, i) =>
    box(
      chart,
      [0.112, 0.113, 0.009],
      [-0.328 + (i % 6) * 0.133, 0.2 - Math.floor(i / 6) * 0.136, 0.032],
      metal(color, 0, 0.9),
    ),
  );
  // A large softbox, C-stand and film slate give an immediate sense of the actual studio.
  function lightstand(x: number, z: number) {
    const std = group(base, [x, 0, z]);
    for (const [y1, y2, r] of [
      [0.08, 1.15, 0.039],
      [1.14, 1.99, 0.029],
      [1.97, 2.72, 0.022],
    ]) {
      rod(std, [0, y1, 0], [0, y2, 0], r, silver, 18);
      cyl(std, 0.058, 0.057, 0.093, [0, y2 - 0.035, 0], rubber, 16);
      rod(std, [0, y2 - 0.036, 0], [0.121, y2 - 0.036, 0], 0.019, silver, 10);
      box(std, [0.038, 0.098, 0.048], [0.119, y2 - 0.049, 0], black, 0.01);
    }
    for (const a of [0.25, 2.34, 4.44]) {
      const x = Math.cos(a),
        z = Math.sin(a);
      rod(std, [0, 0.53, 0], [0.56 * x, 0.041, 0.56 * z], 0.03, black);
      rod(std, [0, 0.127, 0], [0.334 * x, 0.238, 0.334 * z], 0.017, silver);
      rod(std, [0.503 * x, 0.083, 0.503 * z], [0.577 * x, 0.019, 0.577 * z], 0.039, rubber);
    }
    for (const y of [0.13, 0.52]) cyl(std, 0.079, 0.074, 0.06, [0, y, 0], black, 12);
    return std;
  }
  const light = lightstand(-3.51, -1.91);
  const hood = group(light, [0, 2.74, 0]);
  hood.rotation.z = -0.21;
  hood.rotation.y = 1.02;
  const cone = cyl(hood, 0.53, 0.16, 0.51, [0, 0, 0], black, 8);
  cone.rotation.x = Math.PI / 2;
  // Eight real tension ribs, a rolled edge and the broad centre hot spot
  // of a diffused source. Position the mains lead behind the luminous face.
  const face = cyl(hood, 0.523, 0.53, 0.052, [0, 0, 0.258], black, 8);
  face.rotation.x = Math.PI / 2;
  const lining = texture(512, 512, (c) => {
    const back = c.createRadialGradient(256, 260, 4, 256, 256, 250);
    back.addColorStop(0, "#fffdf6");
    back.addColorStop(0.49, "#fff1d6");
    back.addColorStop(0.87, "#e9d7bd");
    back.addColorStop(1, "#978d82");
    c.fillStyle = back;
    c.fillRect(0, 0, 512, 512);
    c.translate(256, 256);
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4);
      c.beginPath();
      c.moveTo(92, 0);
      c.lineTo(252, 0);
      c.lineWidth = 3;
      c.strokeStyle = "#835e3c38";
      c.stroke();
      c.beginPath();
      c.moveTo(195, 0);
      c.lineTo(247, 4);
      c.lineTo(242, -3);
      c.fillStyle = "#fffef962";
      c.fill();
    }
  });
  const cloth = new T.MeshStandardMaterial({
    color: 0x695e57,
    map: lining,
    roughness: 1,
    emissiveMap: lining,
    emissive: 0xfff5ea,
    emissiveIntensity: 1.4,
  });
  const front = mesh(hood, new T.CircleGeometry(0.483, 8), cloth, [0, 0, 0.286]);
  front.receiveShadow = false;
  for (let j = 0; j < 8; j++) {
    const u = (j * Math.PI) / 4,
      v = u + Math.PI / 4,
      x = Math.cos(u),
      y = Math.sin(u);
    rod(hood, [0.156 * x, 0.156 * y, -0.25], [0.532 * x, 0.532 * y, 0.26], 0.013, rubber);
    rod(
      hood,
      [0.499 * x, 0.499 * y, 0.289],
      [0.499 * Math.cos(v), 0.499 * Math.sin(v), 0.289],
      0.009,
      black,
    );
    box(hood, [0.039, 0.04, 0.057], [0.507 * x, 0.507 * y, 0.267], silver, 0.006).rotation.z = u;
  }
  for (const z of [-0.306, -0.326, -0.346, -0.366, -0.386])
    rod(hood, [0, 0, z], [0, 0, z - 0.008], 0.127, black, 24);
  rod(hood, [0, 0, -0.24], [0, 0, -0.438], 0.11, rubber, 22);
  const power = new T.Vector3(0, 0, -0.43).applyQuaternion(hood.quaternion).add(hood.position);
  cable(
    light,
    [
      power.toArray(),
      [-0.289, 2.484, -0.17],
      [-0.122, 1.69, 0.06],
      [0.052, 0.97, 0.026],
      [0.049, 0.232, 0.061],
      [0.43, 0.011, 0.014],
      [0.68, 0.01, -0.21],
      [1.729, 0.013, -1.515],
      [1.892, 0.012, -2.225],
      [1.926, 0.012, -3.348],
      [1.962, 0.009, -3.494],
      [1.982, -0.106, -3.534],
      [2.065, -0.619, -3.554],
    ],
    0.012,
    black,
    76,
  );
  const slate = group(base, [-0.02, 0.39, -1.24]);
  slate.rotation.y = 0.06;
  box(slate, [0.95, 0.66, 0.047], [0, 0, 0], black, 0.012);
  placard(slate, [0, 0, 0.032], 0.86, 0.3, "TAKE 04", "OPTICAL STABILISATION");
  box(slate, [0.96, 0.102, 0.055], [0, 0.393, 0], cream, 0.006);
  for (let i = 0; i < 5; i++) {
    const stripe = box(slate, [0.095, 0.11, 0.012], [-0.405 + i * 0.196, 0.393, 0.035], black);
    stripe.rotation.z = -0.45;
  }
  // Render the actual sculptural subject through the stabilised lens onto a practical monitor.
  const monitor = group(base, [0.82, 0, 1.06]);
  monitor.rotation.y = 0.28;
  box(monitor, [1.36, 0.068, 0.58], [0, 0.052, 0], black, 0.025);
  rod(monitor, [0, 0.08, 0], [0, 0.39, 0], 0.058, silver);
  box(monitor, [1.9, 1.01, 0.14], [0, 0.86, 0], black, 0.057);
  box(monitor, [1.77, 0.9, 0.039], [0, 0.85, 0.081], rubber, 0.019);
  const dual = sensors(
    scene,
    handle,
    monitor,
    rig,
    origin.clone().add(new T.Vector3(0, 0.48, 0)),
    center,
  );
  const additions = studioRig(scene, crane, gimbal, monitor, handle);
  compact(base, true);
  const plot = gimbalPlot(camera, dual.readings);
  const baseBearing = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw);
  const residual = new T.Quaternion(),
    angles = new T.Euler();
  const optics: Optics = {};
  const view = ws.camera;
  return {
    scene,
    camera: view,
    optics,
    sources: [soundAt(gimbal, 5.3, 0, 0.09, 0), soundAt(monitor, 5, 0, 0.86, 0.068)],
    projection: dual.projection,
    beforeDraw: dual.draw,
    dispose() {
      ws.dispose();
      dual.dispose();
      additions.dispose();
    },
    update(s, aspect, prefs = defaultView) {
      rig.rotation.x = s.deckRoll;
      rig.rotation.z = -s.deckPitch;
      const p = Math.atan(s.planeY / 780),
        q = Math.atan(s.planeX / 780);
      residual.setFromEuler(angles.set(p, -q, 0, "YXZ"));
      gimbal.quaternion.copy(rig.quaternion).invert().multiply(baseBearing).multiply(residual);
      dual.update(s, aspect, prefs.camera, prefs.variant === 1, prefs.tier);
      const qn = portrait(aspect),
        overhead = 1 - T.MathUtils.smoothstep(aspect, 0.588, 1.28);
      optics.exposure = 1.013;
      optics.aperture = 0.19;
      optics.bloom = 0.095;
      optics.vignette = 0.212;
      switch (prefs.camera) {
        case 1:
          cabin(
            view,
            aspect,
            monitor,
            [0.032, 0.937, 1.978 + qn * 3.381],
            [-0.02, -0.035 + 0.024 * qn, -1],
            36,
          );
          optics.focus = 1.892 + qn * 3.38;
          optics.aperture = 0.519;
          break;
        case 2:
          // The two sensors share a microphone at the comparison monitor.
          cabin(view, aspect, monitor, [0.034, 0.895, 1.36], [0, 0, -1], 36);
          optics.exposure = 1;
          optics.focus = 1;
          optics.aperture = 0;
          optics.vignette = 0;
          optics.bloom = 0.023;
          break;
        case 3:
          if (prefs.variant === 1) {
            optics.focus = frame(
              view,
              aspect,
              [1.655 + overhead * 0.664, 2.687 + overhead * 1.15, 1.017 - overhead * 1.455],
              [-0.971 - overhead * 0.102, 1.952 - overhead * 0.204, 0.072 - overhead * 0.07],
              41,
              1.557 - overhead * 0.464,
            );
            optics.aperture = 0.131;
          } else {
            optics.focus = frame(
              view,
              aspect,
              [1.07, 2.661, 1.36],
              [-1.361, 1.858, 0.424],
              38,
              1.269,
            );
            optics.aperture = 0.533;
          }
          break;
        default:
          optics.focus = frame(
            view,
            aspect,
            [2.172 + Math.cos(s.t * 0.142) * 0.218, 2.737, 6.832],
            [0.079, 1.512, -0.181],
            34.74,
            1.246,
          );
          break;
      }
      plot(s, view, prefs.camera === 3 && prefs.variant === 1, overhead);
    },
  };
}
