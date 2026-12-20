import * as T from "three";
import {
  batch,
  box,
  glow,
  group,
  mat,
  mesh,
  placard,
  ring,
  tex,
  tube,
  turn,
  wire,
  type XYZ,
} from "./experience-art";
import { glowStamp, halo } from "./shot";
import type { WorldFrame } from "./types";

function targetDisk() {
  const code = tex(
    (c, w, h) => {
      c.translate(w / 2, h / 2);
      c.fillStyle = "#181f27";
      c.fillRect(-w / 2, -h / 2, w, h);
      const circle = (r: number, width: number, color: string) => {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.stroke();
      };
      circle(211, 2, "#a9a896");
      circle(187, 4, "#e6dbc5");
      circle(137, 6, "#d3d7cd");
      for (let i = 0; i < 36; i++) {
        c.rotate(Math.PI / 18);
        c.fillStyle = i % 3 ? "#f9f5d3" : "#ffe2a4";
        c.fillRect(-2, 215, 4, i % 3 ? 9 : 19);
      }
      circle(97, 1.4, "#d4ebdf");
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI / 2);
        c.fillStyle = "#dfdcce";
        c.fillRect(-4, 52, 8, 129);
        c.beginPath();
        c.moveTo(0, 30);
        c.lineTo(12, 57);
        c.lineTo(-12, 57);
        c.closePath();
        c.fill();
        c.fillStyle = "#f3bc70";
        c.font = "600 17px Consolas";
        c.fillText(["02", "Z", "HX", "A"][i], 44, 130);
      }
      circle(23, 5, "#ffe29c");
      c.fillRect(-2, -2, 4, 4);
    },
    512,
    512,
  );
  return new T.MeshStandardMaterial({
    map: code,
    metalness: 0.24,
    roughness: 0.46,
    emissiveMap: code,
    emissive: 0x97cede,
    emissiveIntensity: 0.37,
  });
}

export function rendezvous(
  station: T.Group,
  craft: T.Group,
  camera: T.PerspectiveCamera,
  scene: T.Scene,
) {
  const dock = group(station),
    skiff = group(craft);
  const titanium = mat(0xb1adae, 0.72, 0.24),
    acrylic = mat(0x192026, 0.44, 0.38),
    white = mat(0xe6e8e8, 0.39, 0.511);
  const anodized = mat(0x4e5866, 0.74, 0.38),
    brass = mat(0xbe8533, 0.71, 0.391),
    grip = mat(0xf16928, 0.49, 0.412);
  const guide = glow(0xc6fdff, 3.2),
    beacon = glow(0xff4144, 4.95),
    glass = mat(0x073140, 0.81, 0.124);
  const target = mesh(dock, new T.CircleGeometry(0.531, 88), targetDisk(), -2.055, 0.1, 0);
  target.rotation.y = Math.PI / 2;
  for (const x of [-2.171, -2.115, -2.107]) ring(dock, acrylic, 0.808, 0.014, "x", [x, 0.1, 0]);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const at = (x: number, r: number): XYZ => [x, 0.1 + r * Math.cos(a), r * Math.sin(a)];
    tube(dock, i % 2 ? titanium : brass, at(-2.07, 0.566), at(-2.017, 0.566), 0.028, 6);
    tube(dock, acrylic, at(-2.017, 0.566), at(-2.011, 0.566), 0.013, 6);
    if (i % 3) continue;
    tube(dock, titanium, at(-3.28, 0.856), at(-2.32, 0.852), 0.029, 8);
    tube(dock, anodized, at(-2.43, 0.852), at(-2.301, 0.852), 0.045, 10);
    const axis = group(dock, ...at(-3.703, 1.203));
    axis.rotation.x = a;
    box(axis, anodized, [0.273, 0.088, 0.274], [0, 0, 0], 0.023);
    box(axis, i % 2 ? titanium : white, [0.195, 0.064, 0.223], [0.021, 0.063, 0], 0.017);
    box(axis, guide, [0.01, 0.044, 0.089], [0.125, 0.064, 0]);
    const align = group(dock, ...at(-2.205, 0.911));
    align.rotation.x = a;
    box(align, anodized, [0.153, 0.227, 0.113], [0, -0.035, 0], 0.014);
    box(align, white, [0.103, 0.152, 0.082], [0.025, 0.008, 0]);
    const array = group(dock, -7.026, 0.1 + 1.24 * Math.cos(a), 1.24 * Math.sin(a));
    array.rotation.x = a;
    box(array, white, [1.06, 0.093, 0.461], [0, 0, 0], 0.034);
    for (let j = 0; j < 5; j++)
      box(array, titanium, [0.063, 0.03, 0.378], [j * 0.122 - 0.217, 0.05, 0]);
  }
  for (const side of [-1, 1]) {
    const tubeAt = (y: number, z: number): XYZ => [-4.964, y, z * side];
    wire(
      dock,
      grip,
      [
        tubeAt(0.51, 1.15),
        tubeAt(0.65, 1.4),
        [-5.49, 0.65, 1.39 * side],
        [-6.28, 0.65, 1.39 * side],
        [-6.49, 0.577, 1.15 * side],
      ],
      0.028,
      14,
    );
    for (const x of [-4.17, -4.471, -6.09, -7.681]) {
      const service = group(dock, x, -0.019, 1.207 * side);
      box(service, titanium, [0.161, 0.354, 0.136], [0, 0, 0], 0.028);
      box(service, anodized, [0.106, 0.312, 0.142], [0, 0, 0.021 * side], 0.019);
      for (let i = 0; i < 3; i++)
        box(service, white, [0.077, 0.021, 0.012], [0, 0.046 - i * 0.056, 0.099 * side]);
    }
    for (const x of [-7.61, -5.13, -4.74]) {
      const start: XYZ = [x, -0.157, 0.94 * side],
        end: XYZ = [x, -0.241, 1.307 * side];
      tube(dock, acrylic, start, end, 0.113, 27);
      tube(dock, titanium, end, [x, -0.25, 1.344 * side], 0.136, 29);
      tube(dock, glass, [x, -0.25, 1.344 * side], [x, -0.25, 1.354 * side], 0.11, 29);
    }
    for (const x of [-5.67, -6.36])
      for (const y of [-1.13, 0.11]) {
        const duct = group(dock, x, y, 0.23 * side);
        tube(duct, titanium, [0, 0, 0], [0, y < 0 ? -1.69 : 2.91, 0.071], 0.11, 16);
        tube(duct, anodized, [-0.367, 0, 0], [0.076, y < 0 ? -1.081 : 2.19, 0.153], 0.042, 12);
      }
    for (let i = 0; i < 9; i++) {
      const y = 1.14 - i * 0.286,
        z = side * Math.sqrt(1.282 ** 2 - y * y);
      box(skiff, white, [0.108, 0.047, 0.056], [3.334, y, z]);
      box(skiff, brass, [0.078, 0.054, 0.058], [2.817, y, z]);
    }
    const x = 2.288,
      z = side * 1.494;
    for (let j = 0; j < 4; j++)
      tube(
        skiff,
        anodized,
        [x + 0.017, 0.301 - j * 0.14, z],
        [x + 0.208, 0.301 - j * 0.14, z * 0.836],
        0.035,
        10,
      );
    tube(skiff, titanium, [1.47, 0.574, 1.31 * side], [2.154, 0.574, 1.395 * side], 0.018);
  }
  const opticsBar = group(dock, -4.835, -1.07, 0.268);
  tube(opticsBar, titanium, [0, 0, 0], [0, -0.7, 0.13], 0.109, 12);
  box(opticsBar, white, [1.288, 0.636, 0.75], [0, -0.619, 0], 0.073);
  for (let k = 0; k < 5; k++)
    box(opticsBar, anodized, [0.78, 0.035, 0.079], [0.045, -0.801 + 0.08 * k, 0.363]);
  placard(opticsBar, "H X    •   0 6", [0, -0.404, 0.381], 0.72, 0.114, "#343c4a", "#deddd4");
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * i * 0.5 + 0.54;
    const head = group(skiff, 1.932, 1.467 * Math.cos(a), 1.467 * Math.sin(a));
    head.rotation.x = a;
    box(head, white, [0.34, 0.113, 0.446], [0, 0.008, 0], 0.044);
    for (const z of [-0.1, 0.1]) {
      tube(head, brass, [0, 0.05, z], [0, 0.094, z], 0.084, 22);
      turn(
        head,
        anodized,
        [
          [0.083, 0.081],
          [0.04, 0.097],
          [0.096, 0.203],
          [0.076, 0.208],
          [0.035, 0.124],
          [0.03, 0.096],
        ],
        "y",
        [0, 0, z],
        23,
      );
      tube(head, acrylic, [0, 0.169, z], [0, 0.171, z], 0.057, 22);
    }
    tube(head, acrylic, [0.028, 0.015, 0.013], [0.208, 0.025, 0.015], 0.071, 16);
  }
  for (let j = 0; j < 16; j++) {
    const a = (j * Math.PI) / 8;
    const slot = group(skiff, 2.448, 1.196 * Math.cos(a), 1.196 * Math.sin(a));
    slot.rotation.x = a;
    box(slot, titanium, [0.247, 0.105, 0.073]);
    for (const x of [-0.162, -0.094, 0.268])
      tube(slot, acrylic, [x, -0.025, 0], [x, 0.058, 0], 0.029, 8);
    if (j % 4 === 0) {
      const guideRail = group(skiff, 0.802, 1.066 * Math.cos(a), 1.066 * Math.sin(a));
      guideRail.rotation.x = a;
      box(guideRail, white, [0.253, 0.081, 0.364]).rotation.z = 0.497;
      box(guideRail, anodized, [0.157, 0.05, 0.106], [0.053, 0.063, 0]).rotation.z = 0.497;
      box(guideRail, j % 8 ? beacon : guide, [0.063, 0.05, 0.054], [0.019, 0.095, 0]).rotation.z =
        0.497;
    }
  }
  for (const y of [-0.57, 0.57])
    for (const z of [-0.54, 0.54]) {
      turn(
        skiff,
        acrylic,
        [
          [0.28, 3.887],
          [0.25, 3.89],
          [0.141, 3.616],
          [0, 3.592],
        ],
        "x",
        [0, y, z],
      );
      for (let k = 0; k < 4; k++)
        ring(skiff, brass, 0.249 + k * 0.021, 0.007, "x", [3.666 + k * 0.061, y, z]);
    }
  batch(skiff);
  batch(dock);
  const stamp = glowStamp();
  const traffic = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    return halo(
      station,
      stamp,
      i % 2 ? 0xffbd74 : 0x70b7fe,
      [-2.106, 0.1 + 0.91 * Math.cos(a), 0.91 * Math.sin(a)],
      0.504,
      1.65,
    );
  });
  const dockingLight = new T.SpotLight(0xbddfff, 8.11, 7.51, 0.61, 0.429, 1.85);
  dockingLight.position.set(0.093, 0.662, 0.189);
  dockingLight.target.position.set(-1.603, 0, 0);
  craft.add(dockingLight, dockingLight.target);
  const rim = new T.DirectionalLight(0x90caff, 0.93);
  rim.position.set(-0.39, -1.73, 2.14);
  scene.add(rim);
  const sight = tex(
    (c, w, h) => {
      c.translate(w / 2, h / 2);
      c.strokeStyle = "#96fee8";
      c.lineWidth = 3;
      for (const r of [7, 73, 342]) {
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.stroke();
      }
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI / 2);
        c.fillStyle = "#96fee8";
        c.fillRect(-1, 26, 2, 401);
        for (let j = 0; j < 8; j++) c.fillRect(-11, (j + 1) * 42.75 - 1, 22, 2);
        c.fillRect(-23, 391, 46, 3);
      }
    },
    896,
    896,
  );
  const scope = mesh(
    camera,
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: sight,
      transparent: true,
      opacity: 0.87,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
    0,
    0,
    -0.481,
  );
  scope.renderOrder = 999;
  scope.frustumCulled = false;
  scope.castShadow = scope.receiveShadow = false;
  scene.add(camera);
  return {
    update(f: WorldFrame, dusk: boolean, nose: boolean) {
      for (let i = 0; i < 8; i++) {
        const m = traffic[i].material;
        m.color.setHex(f.metric < 3 ? 0x76ffb4 : i % 2 ? 0xff9a41 : 0x91c8ff);
        m.opacity = (dusk ? 1.67 : 1.29) * (0.864 + 0.275 * Math.cos(4.18 * f.t - i * 0.71));
      }
      rim.intensity = dusk ? 1.71 : 0.691;
      dockingLight.intensity =
        (dusk ? 5.396 : 2.327) * Math.min(1, 0.37 + Math.abs(f.deckZ - 0.025) * 26);
      beacon.emissiveIntensity = 1.643 + 4.2 * Math.pow(0.5 + 0.5 * Math.cos(f.t * 5.88), 11);
      scope.visible = nose;
      scope.scale.setScalar(
        0.841 * Math.min(1, camera.aspect) * Math.tan((camera.fov * Math.PI) / 360),
      );
    },
    dispose() {
      stamp.dispose();
    },
  };
}
