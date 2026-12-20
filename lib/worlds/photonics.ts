import { source as soundAt } from "./acoustics";
import * as T from "three";
import {
  group,
  mesh,
  box,
  cyl,
  rod,
  ring,
  bolt,
  cable,
  metal,
  studio,
  placard,
  shadow,
  compact,
  texture,
  panelTexture,
} from "./precision-art";
import { defaultView, type Optics, type WorldView } from "./types";
import { frame, cabin, portrait } from "./shot";
import { fibreBench } from "./fibre-bench";

export function createWorld(manager?: T.LoadingManager): WorldView {
  const ws = studio(manager, "/worlds/camera/environment.webp", {
    eye: [2.57, 2.53, 3.19],
    target: [-0.12, 0.7, 0],
    fov: 35,
    rot: 1.16,
    bg: 0.5,
    blur: 0.063,
    key: 2.37,
  });
  const { scene } = ws,
    base = group(scene),
    iron = metal("#242d34", 0.66, 0.3),
    teal = metal("#285768", 0.63, 0.42),
    nickel = metal("#cfcbc1", 0.83, 0.357),
    black = metal("#161d1f", 0.38, 0.4),
    brass = metal("#d0a14e", 0.83, 0.23),
    ceramic = metal("#d6cec4", 0.2, 0.38),
    orange = metal("#dd7839", 0.35, 0.35);
  const boardMap = panelTexture("#466064", "#1f2729", 32);
  boardMap.repeat.set(5, 4);
  box(base, [10.3, 0.32, 7.3], [0, -0.13, 0], iron, 0.11);
  const surface = mesh(
    base,
    new T.PlaneGeometry(10.1, 7.1),
    new T.MeshStandardMaterial({ map: boardMap, roughness: 0.52, metalness: 0.52 }),
    [0, 0.038, 0],
  );
  surface.rotation.x = -Math.PI / 2;
  surface.castShadow = false;
  shadow(base, -0.05, -0.1, 5.5, 3.2, 0.047, 0.84);
  const fixed = group(base, [0.67, 0.08, 0.0]);
  box(fixed, [2.41, 0.32, 1.88], [0, 0.2, 0], teal, 0.065);
  box(fixed, [2.23, 0.12, 1.73], [0, 0.43, 0], nickel, 0.035);
  for (const x of [-0.96, 0.96])
    for (const z of [-0.7, 0.7]) bolt(fixed, [x, 0.51, z], 0.096, brass, black);
  box(fixed, [1.59, 0.21, 1.37], [0, 0.58, 0], black, 0.045);
  box(fixed, [1.33, 0.085, 1.423], [0.102, 0.718, 0], ceramic, 0.022);
  const substrate = group(fixed, [0.1, 0.776, 0]);
  box(substrate, [1.3, 0.052, 1.08], [0, 0, 0], brass, 0.02);
  const die = texture(768, 640, (c) => {
    c.fillStyle = "#264852";
    c.fillRect(0, 0, 768, 640);
    c.lineCap = "round";
    for (let j = 0; j < 32; j++) {
      const x = (j % 8) * 87 + 28,
        y = Math.floor(j / 8) * 140 + 27;
      c.fillStyle = ["#325963", "#334f60", "#3c645c"][j % 3];
      c.fillRect(x, y, 71, 115);
      c.strokeStyle = "#928448";
      c.lineWidth = 2;
      c.strokeRect(x + 3, y + 3, 66, 109);
      for (let k = 0; k < 9; k++) {
        c.fillStyle = (k + j) % 3 === 1 ? "#bbaa70" : "#678d91";
        c.fillRect(x + 9, y + 11 + 11 * k, 48 - ((j + k) % 4) * 7, 2.5);
      }
    }
    c.strokeStyle = "#f4cc72";
    c.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.moveTo(0, 280 + i * 7);
      c.lineTo(140 + i * 10, 280 + i * 7);
      c.lineTo(216 + i * 10, 195 + i * 7);
      c.bezierCurveTo(332, 150 + i * 6, 432, 360 + i * 5, 528, 320 + i * 7);
      c.lineTo(764, 320 + i * 7);
      c.stroke();
    }
  });
  const silicon = mesh(
    substrate,
    new T.PlaneGeometry(1.19, 0.97),
    new T.MeshPhysicalMaterial({ map: die, roughness: 0.22, metalness: 0.68, clearcoat: 1 }),
    [0, 0.031, 0],
  );
  silicon.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 15; i++) {
    const x = -0.52 + i * 0.069;
    for (const sign of [-1, 1]) {
      box(substrate, [0.04, 0.018, 0.085], [x, 0.044, sign * 0.515], brass);
      cable(
        substrate,
        [
          [x, 0.041, sign * 0.49],
          [x, 0.121, sign * 0.555],
          [x, 0.088, sign * 0.584],
          [x, 0.02, sign * 0.646],
        ],
        0.0064,
        brass,
        8,
      );
    }
  }
  const source = group(base, [-1.04, 0.07, 0]);
  box(source, [1.381, 0.131, 1.769], [-0.243, 0.1, 0], black, 0.032);
  const slide = group(source);
  box(slide, [1.306, 0.17, 1.224], [-0.252, 0.371, 0], teal, 0.034);
  const stage = group(slide);
  box(stage, [1.17, 0.18, 1.12], [-0.246, 0.64, 0], iron, 0.03);
  box(stage, [0.54, 0.33, 0.57], [-0.14, 0.88, 0], orange, 0.05);
  for (const z of [-0.42, 0.42])
    for (const x of [-0.681, 0.203]) bolt(stage, [x, 0.754, z], 0.057, nickel, black);
  const ferrule = group(stage, [0, 0.81, 0]);
  for (const [r, len, x] of [
    [0.197, 0.53, -0.21],
    [0.144, 0.28, 0.19],
    [0.097, 0.37, 0.48],
    [0.047, 0.15, 0.74],
  ])
    rod(ferrule, [x - len / 2, 0, 0], [x + len / 2, 0, 0], r, nickel, 40);
  const taper = cyl(ferrule, 0.014, 0.044, 0.23, [0.916, 0, 0], ceramic, 28);
  taper.rotation.z = -Math.PI / 2;
  for (let i = 0; i < 11; i++) ring(ferrule, 0.194, 0.006, [-0.47 + i * 0.029, 0, 0], black, "x");
  const unit = fibreBench(base, fixed, slide, stage, ferrule, substrate);
  const probe = group(base, [2.9, 0.045, -2.02]);
  ws.model("/worlds/photonics/industrial_microscope.glb", probe, 2.8, -1.04);
  placard(fixed, [0, 0.198, 0.955], 1.44, 0.2, "Si–PIC  /  FIBRE", "ACTIVE EDGE COUPLING");
  compact(base);
  const camera = ws.camera,
    optics: Optics = { exposure: 0.93, bloom: 0.137, contrast: 1.118 };
  camera.near = 0.009;
  const fill = new T.DirectionalLight(0x91ceff, 1.268);
  fill.position.set(-2.6, 1.72, -3.38);
  scene.add(fill);
  return {
    scene,
    camera,
    optics,
    sources: [soundAt(ferrule, 4.88), soundAt(fixed, 4.88, 0, 0.86, 0)],
    dispose: ws.dispose,
    update(f, aspect, prefs = defaultView) {
      unit.update(f, prefs);
      const q = portrait(aspect);
      optics.aperture = 0.301;
      optics.contact = 0.017;
      optics.exposure = prefs.variant ? 0.774 : 0.936;
      switch (prefs.camera) {
        case 1:
          optics.focus = frame(
            camera,
            aspect,
            [-0.455, 1.048, 0.509],
            [0.003, 0.884, 0],
            33.37,
            1.211,
          );
          optics.aperture = 0.532;
          optics.contact = 0.0047;
          break;
        case 2:
          optics.focus = frame(
            camera,
            aspect,
            [1.704, 2.344, 1.212],
            [0.662, 0.902, 0],
            39.438,
            1.178,
          );
          optics.aperture = 0.316;
          break;
        case 3:
          cabin(
            camera,
            aspect,
            unit.consoleBox,
            [-0.222, 0.966, 2.361 + q * 2.613],
            [0, -0.002, -1],
            35.927,
          );
          optics.aperture = 0.619;
          optics.focus = 1.719 + q * 2.613;
          optics.exposure = 0.98;
          break;
        default:
          optics.focus = frame(
            camera,
            aspect,
            [2.024 - q * 2.311, 2.289 + q * 1.453, 3.951],
            [-0.042, 0.702, 0.019],
            34.134,
            1.68,
          );
      }
    },
  };
}
