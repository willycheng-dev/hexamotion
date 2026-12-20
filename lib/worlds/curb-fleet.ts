import * as T from "three";
import { batch, box, group, mat, mesh, tube, turn, type XYZ } from "./experience-art";
import { SCENE_SCALE } from "./seismic-model";
import type { WorldFrame } from "./types";

// +X forward, +Y up. All bays are outside the crossing and lamp foundations.
// Tyres, axles and survey equipment have rigid bases on the moving ground.
const groundY = -0.12;
const pivot = 0.5;
const wheel = 0.334;
const axle = 1.43;
const arch = 0.448;
const sites = [
  { x: 21.45, z: 1.23, heading: Math.PI / 2, paint: "#ebebe2", service: true },
  { x: -21.54, z: -7.84, heading: -Math.PI / 2, paint: "#3d626b", service: false },
  { x: 21.5, z: -10.12, heading: Math.PI / 2, paint: "#949698", service: false },
  { x: -28.25, z: 3.65, heading: Math.PI / 2, paint: "#b1906e", service: false },
] as const;
const rubber = mat("#171a1d", 0.067, 0.71),
  dark = mat("#292f33", 0.4, 0.455),
  glass = mat("#23353e", 0.626, 0.155);
const alloy = mat("#a9b1af", 0.732, 0.27),
  chrome = mat("#c3ced3", 0.873, 0.213);
const red = mat("#aa211a", 0.25, 0.301),
  amber = mat("#ed8328", 0.272, 0.264),
  white = mat("#f2f2da", 0.23, 0.221);
const signal = mat("#d56c28", 0.256, 0.354),
  slate = mat("#244055", 0.34, 0.329);

// The painted lower shell is a single extrusion through both wheel arches.
function sills(g: T.Group, paint: T.Material, van: boolean) {
  const h = van ? 1.055 : 0.869,
    w = van ? 0.944 : 0.902;
  const p = new T.Shape();
  p.moveTo(-2.352, 0.281);
  for (const x of [-axle, axle]) {
    p.lineTo(x - arch, 0.281);
    p.lineTo(x - arch, wheel);
    p.absarc(x, wheel, arch, Math.PI, 0, true);
    p.lineTo(x + arch, 0.281);
  }
  p.lineTo(2.305, 0.281);
  p.lineTo(2.412, 0.446);
  p.lineTo(2.38, h - 0.17);
  p.lineTo(2.278, h - 0.056);
  p.lineTo(1.452, h + 0.074);
  p.lineTo(-2.313, h + 0.074);
  p.lineTo(-2.383, h - 0.035);
  p.lineTo(-2.383, 0.385);
  p.closePath();
  const shell = new T.ExtrudeGeometry(p, {
    depth: w * 2 - 0.04,
    curveSegments: 9,
    bevelSegments: 1,
    bevelThickness: 0.02,
    bevelSize: 0.017,
  });
  mesh(g, shell, paint, 0, 0, -w + 0.02);
  box(g, dark, [2.02, 0.091, 2 * w + 0.03], [0, 0.279, 0]);
  box(g, dark, [0.015, 0.215, 1.01], [2.391, h - 0.288, 0]);
  box(g, chrome, [0.017, 0.026, 1.026], [2.403, h - 0.249, 0]);
  for (const sign of [-1, 1]) {
    box(g, dark, [0.137, 0.178, 2 * w + 0.019], [sign * 2.35, 0.401, 0]);
    box(g, alloy, [0.022, 0.134, 0.497], [sign * 2.413, 0.516, 0]);
    box(g, white, [0.061, 0.154, 0.346], [2.381, h - 0.204, sign * (w - 0.2)]);
    box(g, amber, [0.07, 0.075, 0.119], [2.389, h - 0.271, sign * (w - 0.069)]);
    box(g, red, [0.055, van ? 0.632 : 0.179, 0.158], [-2.393, h - 0.092, sign * (w - 0.11)]);
    box(g, white, [0.062, 0.065, 0.128], [-2.394, h - 0.114, sign * (w - 0.11)]);
    box(g, dark, [0.578, 0.038, 0.029], [0.061, h - 0.026, w * sign]);
    box(g, dark, [0.024, 0.412, 0.018], [0.262, h - 0.162, w * sign]);
    box(g, paint, [0.216, 0.132, 0.151], [1.281, h + 0.137, sign * (w + 0.134)]);
    tube(
      g,
      dark,
      [1.325, h + 0.108, sign * (w - 0.04)],
      [1.308, h + 0.092, sign * (w + 0.147)],
      0.032,
      6,
    );
  }
}

function panel(g: T.Group, m: T.Material, a: XYZ, b: XYZ, c: XYZ, d: XYZ) {
  const geom = new T.BufferGeometry();
  geom.setAttribute("position", new T.Float32BufferAttribute([...a, ...b, ...c, ...d], 3));
  geom.setIndex([0, 1, 2, 0, 2, 3]);
  geom.computeVertexNormals();
  mesh(g, geom, m);
}
function cabin(g: T.Group, paint: T.Material, van: boolean) {
  const base = van ? 1.108 : 0.928,
    h = van ? 2.119 : 1.467;
  const nose = van ? 0.776 : 0.593,
    rear = van ? -2.276 : -1.784,
    half = van ? 0.87 : 0.742;
  const w = van ? 0.944 : 0.904;
  // Front and rear glazing share an edge with the roof rails and pillars.
  panel(g, glass, [1.528, base, -w], [nose, h, -half], [nose, h, half], [1.528, base, w]);
  panel(
    g,
    van ? paint : glass,
    [-2.343, base, w],
    [rear, h, half],
    [rear, h, -half],
    [-2.343, base, -w],
  );
  box(g, paint, [nose - rear + 0.083, 0.083, 2 * half + 0.045], [(rear + nose) / 2, h, 0]);
  for (const s of [-1, 1]) {
    const a: XYZ = [-2.343, base, s * w],
      b: XYZ = [1.528, base, s * w],
      c: XYZ = [nose, h, s * half],
      d: XYZ = [rear, h, s * half];
    if (s > 0) panel(g, glass, a, b, c, d);
    else panel(g, glass, b, a, d, c);
    tube(g, paint, b, c, 0.056, 7);
    tube(g, paint, a, d, 0.078, 7);
    tube(g, alloy, a, b, 0.025, 6);
    for (const x of van ? [0.087] : [-1.282, -0.344, 0.201])
      tube(g, dark, [x, base, s * w], [x - 0.052, h, s * half], 0.046, 6);
    if (van) {
      if (s > 0) box(g, paint, [2.434, 1.057, 1.906], [-1.14, 1.611, 0]);
      box(g, slate, [3.64, 0.205, 0.018], [-0.551, 0.892, s * 0.952]);
      box(g, signal, [3.64, 0.058, 0.018], [-0.551, 1.044, s * 0.952]);
      box(g, slate, [1.756, 0.284, 0.021], [-1.219, 1.64, s * 0.954]);
      // The three parallel fins are the van's depot mark.
      for (let i = 0; i < 3; i++)
        box(g, signal, [0.091, 0.35, 0.028], [-1.82 + i * 0.178, 1.636, s * 0.963]).rotation.z =
          -0.304;
      for (const x of [-1.763, -0.521]) {
        box(g, alloy, [0.073, 0.085, 1.899], [x, 2.214, 0]);
        box(g, dark, [0.117, 0.055, 0.148], [x, 2.176, s * 0.721]);
      }
      box(g, alloy, [2.17, 0.056, 0.081], [-1.142, 2.286, 0.857 * s]);
      for (let k = 0; k < 5; k++)
        box(g, signal, [0.065, 0.251, 0.081], [-2.377, 0.749, s * (0.117 + 0.152 * k)]).rotation.x =
          0.56 * s;
    } else {
      tube(
        g,
        alloy,
        [rear + 0.22, h + 0.073, s * 0.636],
        [nose - 0.268, h + 0.073, s * 0.636],
        0.027,
        6,
      );
      for (const x of [rear + 0.29, nose - 0.36])
        box(g, alloy, [0.1, 0.047, 0.07], [x, h + 0.057, s * 0.636]);
    }
  }
  if (van) {
    // Antenna base, nested mast sections, four-element sensor and cases.
    box(g, slate, [1.64, 0.119, 1.46], [-1.127, 2.306, 0]);
    box(g, dark, [0.814, 0.286, 0.617], [-0.832, 2.506, -0.284]);
    box(g, alloy, [0.858, 0.067, 0.672], [-0.832, 2.671, -0.284]);
    tube(g, dark, [-1.47, 2.322, 0.221], [-1.47, 2.492, 0.221], 0.184, 12, 0.112);
    tube(g, alloy, [-1.47, 2.448, 0.221], [-1.47, 3.357, 0.221], 0.046, 9, 0.027);
    tube(g, white, [-1.47, 3.328, 0.221], [-1.47, 3.511, 0.221], 0.111, 12, 0.155);
    for (let i = 0; i < 4; i++) {
      const t = i * Math.PI * 0.5;
      tube(
        g,
        slate,
        [-1.47, 3.035, 0.221],
        [-1.47 + Math.cos(t) * 0.482, 3.182, 0.221 + Math.sin(t) * 0.482],
        0.022,
        6,
      );
    }
    box(g, dark, [0.163, 0.087, 1.23], [0.491, 2.191, 0]);
    box(g, amber, [0.154, 0.112, 1.174], [0.491, 2.292, 0]);
    for (const s of [-1, 1]) box(g, glass, [0.055, 0.552, 0.641], [-2.349, 1.597, s * 0.426]);
  }
}

function runningGear(g: T.Group, van: boolean) {
  const track = van ? 0.821 : 0.786;
  for (const x of [-axle, axle]) {
    tube(g, dark, [x, wheel, -track], [x, wheel, track], 0.066, 6);
    for (const sign of [-1, 1]) {
      turn(
        g,
        rubber,
        [
          [0.202, -0.105],
          [0.267, -0.11],
          [0.322, -0.079],
          [wheel, -0.048],
          [wheel, 0.048],
          [0.322, 0.079],
          [0.267, 0.11],
          [0.202, 0.105],
        ],
        "z",
        [x, wheel, sign * track],
        16,
      );
      const face = (amount: number): XYZ => [x, wheel, sign * (track + amount)];
      tube(g, alloy, face(-0.105), face(0.111), 0.211, 16);
      tube(g, dark, face(0.109), face(0.113), 0.173, 16);
      tube(g, chrome, face(0.113), face(0.136), 0.061, 8);
      for (let i = 0; i < 3; i++) {
        box(g, alloy, [0.355, 0.049, 0.018], face(0.119)).rotation.z = (i * Math.PI) / 3 + 0.2;
      }
    }
  }
}

function groundShade() {
  const w = 96,
    h = 48,
    bytes = new Uint8Array(4 * w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = Math.abs((i + 0.5) / w - 0.5) * 6,
        z = Math.abs((j + 0.5) / h - 0.5) * 3;
      const under = Math.exp(-((x / 2.32) ** 6 + (z / 1.008) ** 6));
      const tyre = Math.exp(-(((x - axle) / 0.297) ** 2 + ((z - 0.797) / 0.188) ** 2));
      const k = (j * w + i) * 4;
      bytes[k] = bytes[k + 1] = bytes[k + 2] = 255;
      bytes[k + 3] = 255 * Math.min(0.92, 0.518 * under + 0.47 * tyre);
    }
  const map = new T.DataTexture(bytes, w, h);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshBasicMaterial({ map, color: "#151620", transparent: true, depthWrite: false });
}

function bay(g: T.Group, service: boolean) {
  const paint = mat("#c0b39b", 0, 0.847);
  for (const sign of [-1, 1]) {
    box(g, paint, [0.721, 0.012, 0.093], [sign * 2.637, 0.018, 1.109]);
    box(g, paint, [0.086, 0.012, 0.771], [sign * 2.97, 0.018, 0.748]);
  }
  if (!service) return;
  for (const x of [3.45, -3.45]) {
    box(g, dark, [0.432, 0.053, 0.432], [x, 0.039, 0.55]);
    tube(g, signal, [x, 0.066, 0.55], [x, 0.724, 0.55], 0.187, 9, 0.037);
    for (const y of [0.33, 0.51])
      tube(g, white, [x, y, 0.55], [x, y + 0.085, 0.55], 0.209 - 0.224 * y, 9, 0.19 - 0.224 * y);
  }
}

export function curbFleet(ground: T.Group) {
  const assembly = group(ground);
  assembly.name = "Street survey";
  const fixed = group(assembly);
  const shade = groundShade();
  const cars = sites.map((site, i) => {
    const { heading, x, z, service } = site;
    const parked = group(fixed, x, groundY, z);
    parked.rotation.y = heading;
    runningGear(parked, service);
    bay(parked, service);
    const patch = mesh(parked, new T.PlaneGeometry(6, 3), shade, 0, 0.008, 0);
    patch.rotation.x = -Math.PI / 2;
    const station = group(assembly, x, groundY, z);
    station.rotation.y = heading;
    const suspended = group(station, 0, pivot, 0);
    suspended.name = "Street suspension " + (i + 1);
    const panels = group(suspended, 0, -pivot, 0);
    const paint = mat(site.paint, 0.401, 0.279);
    sills(panels, paint, service);
    cabin(panels, paint, service);
    batch(suspended, true);
    return { suspended, site, cs: Math.cos(heading), sn: Math.sin(heading) };
  });
  batch(fixed, true);
  for (const m of fixed.children)
    if (m instanceof T.Mesh && m.material === shade) m.castShadow = m.receiveShadow = false;
  return {
    assembly,
    cars,
    update(f: WorldFrame) {
      for (const { suspended, site, cs, sn } of cars) {
        const dx = (site.service ? f.vanX : f.wagonX) ?? 0;
        const dz = (site.service ? f.vanZ : f.wagonZ) ?? 0;
        const gain = SCENE_SCALE / 0.17;
        // Limit the visual stroke to the available space above the tyres.
        const reach = Math.hypot(dx, dz);
        const w = reach > 1e-12 ? Math.tanh(reach * gain) / reach : gain;
        const lean = (sn * dx + cs * dz) * w;
        const fore = (cs * dx - sn * dz) * w;
        suspended.rotation.set(lean * 0.036, 0, -fore * 0.024, "ZXY");
        suspended.position.set(fore * 0.009, pivot, lean * 0.014);
      }
    },
  };
}
