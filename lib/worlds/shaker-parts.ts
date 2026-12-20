import * as T from "three";
import {
  batch,
  box,
  glow,
  group,
  mat,
  placard,
  ring,
  tube,
  wire,
  type XYZ,
} from "./experience-art";
import { flexWire } from "./live-wire";
import type { WorldFrame } from "./types";
import type { vibrationScope } from "./shaker-scope";

export function shakerParts(
  scene: T.Scene,
  stand: T.Group,
  article: T.Group,
  moving: T.Group,
  motor: T.Group,
  osc: T.Group,
  dial: T.Mesh,
) {
  const hard = group(stand),
    carriage = group(moving),
    mass = group(article),
    stator = group(motor),
    meter = group(osc);
  const steel = mat(0xb6c3c3, 0.876, 0.236),
    shell = mat(0x273647, 0.647, 0.311),
    navy = mat(0x172127, 0.516, 0.373);
  const dark = mat(0x151c21, 0.359, 0.471),
    orange = mat(0xd96321, 0.391, 0.415),
    brass = mat(0xd9af68, 0.859, 0.278),
    mint = glow(0x51fbc3, 1.479);
  const blackLead = mat(0x1c252a, 0.283, 0.419);
  const green = glow(0x65f6de, 1.38),
    vermillion = glow(0xff9956, 1.69);
  const stem = group(hard);
  box(stem, shell, [16, 0.141, 16], [0.416, -1.912, -0.521]);
  for (const s of [-1, 1]) {
    const side = s * 0.44;
    for (const x of [-2.34, -1.317, 1.29, 0.285]) {
      box(hard, navy, [0.491, 0.107, 0.44], [x, 0.211, s * 0.71], 0.033);
    }
    box(hard, shell, [2.014, 0.082, 0.174], [0.572, 0.546, side], 0.019);
    tube(hard, steel, [-0.41, 0.602, side], [1.61, 0.602, side], 0.038, 23);
    for (const x of [0.154, 1.263]) {
      box(carriage, steel, [0.364, 0.158, 0.239], [x, -0.466, side], 0.022);
      box(carriage, shell, [0.331, 0.065, 0.249], [x, -0.499, side], 0.016);
      tube(carriage, navy, [x - 0.184, -0.519, side], [x + 0.183, -0.519, side], 0.052, 22);
    }
    for (const x of [0.147, 1.504]) {
      box(carriage, navy, [0.126, 0.214, 0.187], [x, -0.248, s * 0.39], 0.015);
      tube(
        carriage,
        steel,
        [x - 0.075, -0.214, s * 0.39],
        [x + 0.066, -0.214, s * 0.39],
        0.077,
        24,
      );
      tube(carriage, navy, [x - 0.079, -0.214, s * 0.39], [x + 0.073, -0.214, s * 0.39], 0.048, 17);
    }
    tube(carriage, navy, [0.08, -0.023, 0.29 * s], [0.15, -0.023, 0.29 * s], 0.117, 23);
    tube(carriage, steel, [0.112, -0.029, 0.29 * s], [0.144, -0.029, 0.29 * s], 0.091, 18);
    tube(mass, navy, [-0.352, 0, 0.29 * s], [-0.282, 0, 0.29 * s], 0.106, 22);
    tube(mass, steel, [-0.348, 0, 0.29 * s], [-0.325, 0, 0.29 * s], 0.089, 14);
    for (const x of [-0.197, 0.197]) {
      tube(mass, navy, [x - 0.07, -0.179, s * 0.39], [x + 0.07, -0.179, s * 0.39], 0.091, 21);
      ring(mass, brass, 0.078, 0.008, "x", [x, -0.179, s * 0.39]);
    }
    box(mass, shell, [0.039, 0.375, 0.879], [s * 0.306, 0.006, 0], 0.013);
    if (s > 0) ring(stator, navy, 0.575, 0.016, "x", [0.893, 0, 0]);
    box(hard, shell, [0.621, 0.073, 1.344], [-1.755 + s * 0.528, 0.516, 0]);
    for (const z of [-0.615, 0.615]) {
      tube(hard, steel, [-1.755 + s * 0.53, 0.518, z], [-1.755 + s * 0.53, 0.608, z], 0.059, 6);
    }
    for (let i = 0; i < 9; i++)
      box(meter, navy, [0.071, 0.694, 0.03], [s * 0.684, 1.067, -0.283 + i * 0.074], 0.011);
    box(meter, navy, [0.217, 0.187, 0.701], [s * 0.485, -0.016, 0.022], 0.049);
    box(meter, steel, [0.219, 0.061, 0.621], [s * 0.485, -0.084, 0.011], 0.026);
  }
  tube(carriage, steel, [-0.333, 0, 0], [-0.035, 0, 0], 0.109, 30);
  tube(carriage, navy, [-0.177, 0, 0], [-0.047, 0, 0], 0.168, 30);
  for (const x of [-0.453, -0.426, -0.201, -0.132])
    ring(carriage, x < -0.2 ? navy : brass, x < -0.2 ? 0.124 : 0.167, 0.011, "x", [x, 0, 0]);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    tube(
      stator,
      steel,
      [1.033, 0.325 * Math.cos(a), 0.325 * Math.sin(a)],
      [1.1, 0.325 * Math.cos(a), 0.325 * Math.sin(a)],
      0.022,
      6,
    );
  }
  for (const x of [-0.662, -0.6, 0.604, 0.644]) ring(stator, navy, 0.671, 0.014, "x", [x, 0, 0]);
  box(stator, navy, [0.843, 0.077, 0.38], [0, 0.676, 0], 0.03);
  for (let i = 0; i < 10; i++)
    box(stator, steel, [0.021, 0.026, 0.298], [i * 0.074 - 0.327, 0.72, 0]);
  box(stator, navy, [0.423, 0.17, 0.389], [-0.217, 0.636, -0.329], 0.039);
  tube(stator, steel, [-0.217, 0.674, -0.39], [-0.217, 0.678, -0.614], 0.084, 14);
  const sensor = group(mass, 0.019, 0.383, 0);
  tube(sensor, navy, [0, -0.024, 0], [0, 0.031, 0], 0.052, 15);
  tube(sensor, brass, [0, 0.021, 0], [0, 0.063, 0], 0.042, 6);
  tube(sensor, steel, [0, 0.046, 0], [0, 0.096, 0], 0.033, 12);
  box(mass, steel, [0.493, 0.043, 0.014], [0, 0.119, 0.429]);
  placard(mass, "M  /  01", [0, 0.118, 0.44], 0.24, 0.047, "#2b3a44", "#c4cacf");
  for (let i = 0; i < 12; i++)
    box(mass, dark, [0.024, 0.023, 0.012], [-0.257 + i * 0.046, 0.042, 0.431]);
  for (const x of [0.166, 1.518])
    for (const z of [-0.512, 0.519]) tube(carriage, navy, [x, -0.323, z], [x, -0.233, z], 0.046, 8);
  for (const x of [-0.487, -0.254, -0.025, 0.204, 0.433]) {
    ring(meter, steel, 0.085, 0.008, "z", [x, 0.58, 0.481]);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      box(
        meter,
        steel,
        [0.009, 0.024, 0.012],
        [x + 0.067 * Math.sin(a), 0.58 + 0.067 * Math.cos(a), 0.491],
      ).rotation.z = -a;
    }
    box(meter, mint, [0.014, 0.033, 0.016], [x, 0.61, 0.503]);
  }
  for (let j = 0; j < 18; j++) {
    const a = (j * Math.PI) / 9;
    box(
      meter,
      steel,
      [0.016, 0.031, 0.021],
      [0.461 + 0.16 * Math.sin(a), 1.149 + 0.16 * Math.cos(a), 0.445],
    ).rotation.z = -a;
  }
  ring(meter, navy, 0.135, 0.012, "z", [0.46, 1.15, 0.473]);
  const mark = box(dial, orange, [0.014, 0.015, 0.099], [0, 0.033, 0.056]);
  mark.castShadow = false;
  dial.userData.moving = true;
  for (const s of [0, 1]) {
    const x = 0.24 * s + 0.22;
    tube(meter, steel, [x, 0.188, 0.414], [x, 0.188, 0.513], 0.067, 18);
    tube(meter, dark, [x, 0.188, 0.503], [x, 0.188, 0.586], 0.052, 16);
    ring(meter, s ? vermillion : green, 0.051, 0.007, "z", [x, 0.189, 0.555]);
    wire(
      meter,
      blackLead,
      [
        [x, 0.188, 0.587],
        [x + 0.084, 0.151, 0.712],
        [0.951, 0.071, 0.764 - s * 0.19],
        [1.217, 0.136, 0.074],
        [0.627 - 0.165 * s, 0.147, -0.579],
        [0.451 - 0.165 * s, 0.151, -0.37],
      ],
      0.021,
    );
  }
  for (let i = 0; i < 7; i++)
    box(
      meter,
      i % 4 ? green : vermillion,
      [0.038, 0.066, 0.021],
      [0.298 + i * 0.051, 0.847, 0.454],
    );
  tube(meter, steel, [-0.53, 0.682, -0.346], [-0.53, 0.682, -0.474], 0.067, 13);
  tube(meter, navy, [-0.53, 0.682, -0.472], [-0.53, 0.682, -0.534], 0.044, 16);
  const cable = flexWire(
    stand,
    blackLead,
    [
      [0.825, 1.563, 0],
      [1.052, 1.79, -0.089],
      [1.422, 1.654, -0.389],
      [1.616, 1.134, -0.883],
      [2.037, 0.962, -0.901],
    ],
    0.019,
    39,
    10,
  );
  const coil = Array.from({ length: 87 }, (_, i) => {
    const phase = (i * Math.PI * 8) / 86;
    return [i / 86, 0.089 * Math.cos(phase), 0.089 * Math.sin(phase)] as XYZ;
  });
  const springs = [-1, 1].map((s) => {
    const lead = flexWire(moving, steel, coil, 0.0101, 97, 8);
    lead.cable.name = s < 0 ? "Rear spring" : "Front spring";
    lead.cable.userData.moving = true;
    lead.cable.position.set(0.144, -0.029, s * 0.29);
    return lead;
  });
  for (const g of [hard, carriage, mass, stator, meter]) batch(g);
  article.name = "Proof mass";
  moving.name = "Shaker carriage";
  const marker = group(stand);
  const tracks = [0, 1].map((j) => {
    const p = new T.BufferGeometry();
    const sample = new T.BufferAttribute(new Float32Array(3 * 37), 3);
    p.setAttribute("position", sample);
    sample.setUsage(T.DynamicDrawUsage);
    const line = new T.Line(
      p,
      new T.LineBasicMaterial({
        color: j ? 0xff8d44 : 0x3ff1bf,
        transparent: true,
        opacity: 0.91,
        depthWrite: false,
      }),
    );
    line.frustumCulled = false;
    marker.add(line);
    return { sample, p };
  });
  const stations = [0, 1].map((i) => {
    const g = group(marker);
    const material = i ? vermillion : green;
    tube(g, material, [0, 0, -0.245], [0, 0, 0.247], 0.008, 9);
    ring(g, material, 0.038, 0.008, "z", [0, 0, 0.25]);
    tube(g, material, [0, 0, 0.25], [0, i ? -0.413 : -0.8, 0.25], 0.003, 6);
    return g;
  });
  const tracer = Array.from({ length: 7 }, (_, j) => {
    const shape = new T.EdgesGeometry(new T.BoxGeometry(0.615, 0.398, 0.886));
    const line = new T.LineSegments(
      shape,
      new T.LineBasicMaterial({
        color: 0x47ffdb,
        transparent: true,
        depthWrite: false,
        opacity: 0.42 - 0.052 * j,
      }),
    );
    marker.add(line);
    return line;
  });
  const light = new T.DirectionalLight(0xb8dcff, 1.088);
  light.position.set(-2.16, 2.6, -3.3);
  scene.add(light);
  return (f: WorldFrame, scope: ReturnType<typeof vibrationScope>, show: boolean) => {
    const a = article.position.x + moving.position.x,
      tip = cable.curve.points;
    tip[0].x = a + 0.019;
    tip[1].x = a + 0.211;
    tip[2].x = 1.398 + 0.28 * (a - 0.804);
    cable.pose();
    for (const spring of springs) {
      const l = article.position.x - 0.49;
      for (let i = 0; i <= 86; i++) spring.curve.points[i].x = (i / 86) * l;
      spring.pose();
    }
    dial.rotation.y = -(f.damping - 0.12) * 24;
    marker.visible = show;
    if (!show) return;
    for (let j = 0; j < 2; j++) {
      const { p, sample } = tracks[j];
      const h = j ? 1.692 : 1.619;
      let count = 0;
      for (let k = 0; k <= 36; k++) {
        const pos = scope.previous(k);
        if (!pos) break;
        const x = (j ? pos.y : pos.x) * 6.4 + 0.81;
        sample.setXYZ(k, x, h, 0.51 - k * 0.033);
        if (k === 0) stations[j].position.set(x, h, 0.26);
        count++;
      }
      sample.needsUpdate = true;
      p.setDrawRange(0, count);
    }
    for (const [j, o] of tracer.entries()) {
      const pos = scope.previous(j + 1);
      o.visible = !!pos;
      if (pos) o.position.set(0.81 + pos.y * 6.4, 1.093, 0);
    }
  };
}
