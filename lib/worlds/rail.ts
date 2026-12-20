import { source as soundAt } from "./acoustics";
import * as T from "three";
import { defaultView, type WorldView, type Optics } from "./types";
import { trackPhase, trackOffset, trackAngle } from "./track-route";
import { repeated, trackSections } from "./rail-section";
import { railCab, finishCar, runningGear } from "./rail-cab";
import { railLine } from "./rail-line";
import { currentCollector } from "./rail-current";
import { frame, portrait } from "./shot";
import {
  batch,
  box,
  finishTexture,
  glow,
  group,
  mat,
  mesh,
  oval,
  placard,
  ring,
  seeded,
  sun,
  tex,
  tube,
  wire,
} from "./experience-art";

const SEGMENTS = 112,
  near = -152,
  far = 100;
export function createWorld(manager?: T.LoadingManager): WorldView {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(40, 2, 0.12, 660),
    loader = new T.TextureLoader(manager);
  const sky = finishTexture(loader.load("/worlds/flight/alpine-sky.webp"));
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.backgroundIntensity = 0.88;
  scene.fog = new T.FogExp2("#c7c2a6", 0.0082);
  scene.environmentIntensity = 0.74;
  const fill = new T.HemisphereLight("#d7e5f0", "#77734e", 1.15);
  scene.add(fill);
  const key = sun(scene, [-12, 17, 11], 2.8, "#ffe1aa", 25);
  key.shadow.normalBias = 0.014;
  key.shadow.bias = -0.000094;
  const grass = finishTexture(loader.load("/worlds/driving/grass.jpg"));
  grass.wrapS = grass.wrapT = T.RepeatWrapping;
  grass.repeat.set(52, 62);
  const ground = mesh(
    scene,
    new T.PlaneGeometry(360, 320),
    new T.MeshStandardMaterial({ map: grass, color: "#a1ae78", roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  const grit = finishTexture(loader.load("/worlds/rail/ballast.jpg"));
  grit.wrapS = grit.wrapT = T.RepeatWrapping;
  grit.repeat.set(1, 1);
  const iron = mat("#53565b", 0.75, 0.52),
    dark = mat("#32323b", 0.7, 0.48),
    chrome = mat("#b6bdc3", 0.88, 0.27),
    bodyWhite = mat("#e1e1d9", 0.41, 0.32),
    roof = mat("#7d8483", 0.62, 0.47),
    navy = mat("#192d40", 0.63, 0.38),
    orange = mat("#d84c1e", 0.39, 0.34),
    black = mat("#192328", 0.47, 0.43),
    glass = mat("#283e49", 0.66, 0.18),
    red = glow("#bf421f", 0.45),
    lamps = glow("#fff2bd", 2.6);
  // Weathered concrete, a pale chamfer and a contact edge under each pad.
  const grain = tex(
    (c, w, h) => {
      const noise = seeded(1079);
      c.fillStyle = "#8d8476";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 11560; i++) {
        c.fillStyle = noise() > 0.48 ? "rgba(218,211,192,.16)" : "rgba(45,39,35,.19)";
        c.fillRect(noise() * w, noise() * h, 0.68 + noise() ** 4 * 6, 0.77 + noise() ** 3 * 2.45);
      }
      for (const d of [0, 1]) {
        const g = c.createLinearGradient(0, h * d - 4, 0, h * d + 4);
        g.addColorStop(0, "rgba(71,57,53,0)");
        g.addColorStop(0.5, "rgba(48,40,37,.273)");
        g.addColorStop(1, "rgba(222,208,193,0)");
        c.fillStyle = g;
        c.fillRect(0, h * d - 4, w, 8);
      }
      const ends = c.createLinearGradient(0, 0, w, 0);
      for (const f of [0, 1]) ends.addColorStop(f, "rgba(49,42,34,.317)");
      for (const f of [0.073, 0.927]) ends.addColorStop(f, "rgba(49,42,34,0)");
      for (const d of [0.186, 0.814]) {
        ends.addColorStop(d - 0.105, "rgba(39,33,26,0)");
        ends.addColorStop(d, "rgba(39,33,26,.776)");
        ends.addColorStop(d + 0.105, "rgba(39,33,26,0)");
      }
      c.fillStyle = ends;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(234,228,214,.224)";
      c.fillRect(0, 2, w, 2);
    },
    768,
    96,
  );
  const sleeper = new T.MeshStandardMaterial({
      map: grain,
      bumpMap: grain,
      bumpScale: 0.0012,
      roughness: 0.931,
    }),
    masts = mat("#929793", 0.69, 0.56);
  const track = trackSections(scene, near, far, SEGMENTS);
  const strip = track.add;
  const ballast = new T.MeshStandardMaterial({ color: "#98938e", map: grit, roughness: 0.99 });
  strip(-2.38, -1.48, 0, 0.289, ballast);
  strip(-1.48, 1.48, 0.289, 0.289, ballast);
  strip(1.48, 2.38, 0.289, 0, ballast);
  // Flat-bottom rail profile. The polished running surface remains
  // tangent to the 380 mm tyre; the inside flange clears the web.
  const scale = mat("#674538", 0.532, 0.701);
  for (const x of [-0.76, 0.76]) {
    strip(x - 0.029, x + 0.029, 0.56, 0.56, chrome);
    for (const side of [-1, 1]) {
      const edge = (a: number, b: number, y1: number, y2: number, surface: T.Material) => {
        if (side > 0) strip(x + a, x + b, y1, y2, surface);
        else strip(x - b, x - a, y2, y1, surface);
      };
      edge(0.029, 0.035, 0.56, 0.554, chrome);
      edge(0.035, 0.036, 0.554, 0.523, iron);
      edge(0.036, 0.012, 0.523, 0.516, scale);
      edge(0.012, 0.009, 0.516, 0.438, scale);
      edge(0.009, 0.019, 0.438, 0.425, scale);
      edge(0.019, 0.075, 0.425, 0.412, scale);
      edge(0.075, 0.075, 0.412, 0.4, iron);
      edge(0.075, 0, 0.4, 0.4, iron);
    }
  }
  const timber = new T.BoxGeometry(2.42, 0.096, 0.235);
  const texcoords = timber.getAttribute("uv"),
    normal = timber.getAttribute("normal");
  for (let i = 0; i < texcoords.count; i++) {
    if (Math.abs(normal.getX(i)) > 0.9) texcoords.setX(i, 0.445 + texcoords.getX(i) * 0.11);
  }
  const ties = new T.InstancedMesh(timber, sleeper, 351);
  const wear = seeded(1288);
  for (let i = 0; i < ties.count; i++)
    ties.setColorAt(i, new T.Color().setScalar(0.786 + 0.258 * wear()));
  ties.castShadow = false;
  ties.receiveShadow = true;
  ties.frustumCulled = false;
  scene.add(ties);
  const dummy = new T.Object3D();
  const scenery = group(scene);
  const catenary = group(scenery);
  box(catenary, masts, [0.2, 6.85, 0.25], [0, 3.45, 0]);
  box(catenary, iron, [0.39, 0.35, 0.4], [0, 0.23, 0]);
  tube(catenary, masts, [0.04, 6.23, 0], [3.95, 6.4, 0], 0.085);
  tube(catenary, iron, [0.04, 5.21, 0], [3.68, 6.37, 0], 0.047);
  tube(catenary, iron, [3.5, 6.4, 0], [3.5, 5.58, 0], 0.022);
  for (let j = 0; j < 5; j++) ring(catenary, dark, 0.1, 0.03, "y", [3.5, 5.96 + j * 0.063, 0]);

  batch(catenary, true);
  const poles = repeated(scenery, catenary, 11);
  const overhead = mat("#3f413f", 0.52, 0.63);
  strip(-0.012, 0.012, 5.65, 5.65, overhead);
  strip(-0.013, 0.013, 6.31, 6.31, overhead);
  overhead.side = T.DoubleSide;
  strip(-0.014, 0.014, 5.629, 5.667, overhead);
  const road = railLine(scene, loader, strip, key, fill, grit);
  track.build();
  const random = seeded(42),
    treeMaps = ["/worlds/seismic/jacaranda_tree.webp", "/worlds/seismic/tree_small_02.webp"].map(
      (url) => finishTexture(loader.load(url)),
    );
  const trees = treeMaps.map((map, k) => {
    const m = new T.MeshBasicMaterial({
      map,
      color: k ? "#e2dfb1" : "#d5d9ba",
      alphaTest: 0.423,
      alphaToCoverage: true,
      side: T.DoubleSide,
    });
    const tr = new T.InstancedMesh(new T.PlaneGeometry(1, 1), m, 309);
    for (let i = 0; i < tr.count; i++) {
      tr.setColorAt(
        i,
        new T.Color().setHSL(
          0.126 + ((i * 91) % 67) * 0.00169,
          0.164,
          0.646 + ((i * 281) % 103) * 0.003,
        ),
      );
    }
    tr.frustumCulled = false;
    tr.castShadow = true;
    scene.add(tr);
    return tr;
  });
  const grove = trees.map((_, k) =>
    Array.from({ length: 309 }, (_, i) => ({
      start: near + random() * (far - near),
      x: (i % 3 === 0 ? 1 : -1) * (i % 3 === 0 ? 23 + random() * 53 : 9 + random() * 53),
      height: (k ? 6 : 7) + random() * 7,
      angle: random() * Math.PI,
    })),
  );
  const habitat = group(scene);
  const bark = mat("#8d7762", 0.08, 0.85),
    wall = mat("#d5c5a1", 0.1, 0.85),
    tile = mat("#866c59", 0.18, 0.83);
  for (const [j, z] of [-30, -3, 35].entries()) {
    const x = -29 - (j % 2) * 6;
    box(habitat, wall, [6.2, 2.8, 7.3], [x, 1.37, z]);
    for (const side of [-1, 1]) {
      const slab = box(habitat, tile, [3.9, 0.22, 7.75], [x + side * 1.63, 3.3, z]);
      slab.rotation.z = side * -0.32;
      for (let w = -1; w <= 1; w++) {
        box(habitat, glass, [0.08, 0.89, 0.77], [x + side * 3.12, 1.69, z + w * 2.15]);
        box(habitat, chrome, [0.12, 0.06, 0.91], [x + side * 3.13, 1.22, z + w * 2.15]);
      }
    }
    box(habitat, bark, [0.73, 1.4, 0.62], [x - 1, 3.65, z - 1]);
  }
  batch(habitat, true);
  const paint = tex(
    (c, w, h) => {
      c.fillStyle = "#e5e6de";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#293c4e";
      c.fillRect(0, h * 0.73, w, h * 0.27);
      c.fillStyle = "#ce481d";
      c.fillRect(0, h * 0.65, w, h * 0.07);
      c.fillStyle = "#1b2b3a";
      c.fillRect(0, h * 0.224, w, h * 0.358);
      c.fillStyle = "#abb6b6";
      c.fillRect(0, h * 0.06, w, h * 0.028);
    },
    128,
    256,
  );
  const painted = new T.MeshStandardMaterial({ map: paint, metalness: 0.43, roughness: 0.31 });
  const windowTexture = tex(
    (c, w, h) => {
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#293c49");
      bg.addColorStop(0.37, "#6b8183");
      bg.addColorStop(0.58, "#a8b5aa");
      bg.addColorStop(0.61, "#4e6056");
      bg.addColorStop(1, "#243238");
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#354146";
      for (let i = 0; i < 6; i++) {
        c.fillRect((i * w) / 5 - 4, h * 0.44, 5, h * 0.62);
        c.beginPath();
        c.ellipse((i * w) / 5 + 17, h * 0.56, 9, 11, 0.1, 0, Math.PI * 2);
        c.fill();
        c.fillRect((i * w) / 5 + 7, h * 0.62, 23, h * 0.35);
      }
      c.fillStyle = "#dbeaf119";
      c.beginPath();
      c.moveTo(w * 0.25, 0);
      c.lineTo(w * 0.4, 0);
      c.lineTo(w * 0.15, h);
      c.lineTo(0, h);
      c.fill();
    },
    384,
    140,
  );
  const passengerWindow = new T.MeshStandardMaterial({
    map: windowTexture,
    roughness: 0.198,
    metalness: 0.264,
  });
  function surface(main: T.Group, nose: boolean) {
    const section = [
      [-1.22, 0],
      [-1.43, 0.28],
      [-1.47, 0.73],
      [-1.47, 2.13],
      [-1.33, 2.58],
      [-0.88, 2.8],
      [0, 2.87],
      [0.88, 2.8],
      [1.33, 2.58],
      [1.47, 2.13],
      [1.47, 0.73],
      [1.43, 0.28],
      [1.22, 0],
      [-1.22, 0],
    ];
    const sections = nose
      ? [
          [-7, 0.98, 0.98, 0],
          [-6.7, 1, 1, 0],
          [4.5, 1, 1, 0],
          [5.45, 0.97, 0.98, 0],
          [6.3, 0.9, 0.88, 0],
          [7.04, 0.789, 0.653, 0.02],
          [7.393, 0.684, 0.486, 0.048],
          [7.57, 0.611, 0.4, 0.05],
          [7.88, 0.387, 0.233, 0.087],
          [7.97, 0.035, 0.17, 0.17],
        ]
      : [
          [-7, 0.94, 0.95, 0.03],
          [-6.78, 1, 1, 0],
          [6.78, 1, 1, 0],
          [7, 0.94, 0.95, 0.03],
        ];
    const rings = sections.flatMap((row, j) => {
      if (!nose || j < 2 || j >= sections.length - 2) return [row];
      const next = sections[j + 1];
      return Array.from({ length: 6 }, (_, m) =>
        row.map((r, i) => {
          const u = m / 6;
          if (i === 0) return T.MathUtils.lerp(r, next[i], u);
          const prev = sections[j - 1],
            after = sections[j + 2];
          const tangent0 = ((next[i] - prev[i]) / (next[0] - prev[0])) * (next[0] - row[0]);
          const tangent1 = ((after[i] - row[i]) / (after[0] - row[0])) * (next[0] - row[0]);
          return (
            r +
            (next[i] - r) * u * u * (3 - 2 * u) +
            u * (1 - u) * ((1 - u) * tangent0 - u * tangent1)
          );
        }),
      );
    });
    const positions: number[] = [],
      uv: number[] = [],
      idx: number[] = [],
      wind: number[] = [];
    for (let j = 0; j < rings.length; j++) {
      const [z, a, b, h] = rings[j];
      for (let i = 0; i < section.length; i++) {
        const [xx, yy] = section[i];
        positions.push(xx * a, yy * b + h, z);
        uv.push(j / (rings.length - 1), Math.min(1, (yy * b + h) / 2.87));
        if (j + 1 < rings.length && i + 1 < section.length) {
          const n = j * section.length + i,
            m = n + section.length;
          const frontGlass = nose && z >= 5.45 && z < 7.393 && i >= 3 && i <= 8;
          (frontGlass ? wind : idx).push(n, m, n + 1, n + 1, m, m + 1);
        }
      }
    }
    const shell = new T.BufferGeometry();
    shell.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    shell.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    shell.setIndex([...idx, ...wind]);
    shell.computeVertexNormals();
    const windowGeom = shell.clone();
    windowGeom.setIndex(wind);
    shell.setIndex(idx);
    painted.side = T.DoubleSide;
    mesh(main, shell, painted);
    if (wind.length) {
      glass.side = T.DoubleSide;
      mesh(main, windowGeom, glass);
    } else windowGeom.dispose();
    box(main, navy, [2.13, 0.3, 5.25], [0, -0.17, -0.23], 0.085);
    box(main, black, [1.43, 0.26, 3.46], [0, -0.31, -0.17], 0.08);
    for (const side of [-1, 1]) {
      for (const z of [-4.98, 4.86]) {
        box(main, roof, [0.055, 0.11, 2.62], [side * 1.22, 0.01, z], 0.025);
        for (let i = 0; i < 8; i++)
          box(main, chrome, [0.028, 0.023, 0.13], [side * 1.26, 0.045, z - 1.05 + i * 0.3]);
      }
      for (let i = 0; i < 11; i++)
        box(main, iron, [0.036, 0.035, 0.27], [side * 1.081, -0.22, -1.9 + i * 0.33]);
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < (nose ? 6 : 7); j++) {
        const z = -5.85 + j * 1.77;
        box(main, black, [0.045, 0.99, 1.61], [side * 1.472, 1.68, z], 0.1);
        const pane = mesh(
          main,
          new T.PlaneGeometry(1.45, 0.79),
          passengerWindow,
          side * 1.501,
          1.69,
          z,
        );
        pane.rotation.y = (side * Math.PI) / 2;
        box(main, chrome, [0.023, 0.029, 1.47], [side * 1.51, 1.22, z]);
      }
      for (const z of [-3.79, 3.32]) {
        const dr = box(main, bodyWhite, [0.08, 2.08, 0.77], [side * 1.475, 1.14, z], 0.035);
        dr.rotation.z = side * 0.007;
        box(main, navy, [0.09, 0.61, 0.51], [side * 1.499, 1.64, z], 0.06);
        box(main, orange, [0.09, 0.11, 0.77], [side * 1.499, 0.81, z]);
        box(main, black, [0.09, 0.045, 0.13], [side * 1.508, 1.03, z + 0.2]);
      }
      placard(
        main,
        "RHEIN  /  REGIO",
        [side * 1.487, 0.99, -0.6],
        1.33,
        0.19,
        "#354c54",
        "#dedfd6",
        (side * Math.PI) / 2,
      );
    }
    if (nose) {
      for (const s of [-1, 1]) {
        const pane = rings.filter((r) => r[0] >= 5.45 && r[0] <= 7.393);
        const at = (row: number[], x: number, lift: number): [number, number, number] => [
          x * s * row[1],
          row[2] * (2.872 - 0.07955 * x) + row[3] + lift,
          row[0],
        ];
        const edge = (row: number[]): [number, number, number] => [
          1.475 * s * row[1],
          2.13 * row[2] + row[3],
          row[0],
        ];
        wire(main, black, pane.map(edge), 0.033, 28);
        const blade = pane.slice(6, -1);
        wire(
          main,
          black,
          blade.map((r, i) => at(r, 0.719 - i * 0.052, 0.03)),
          0.024,
          18,
        );
        wire(
          main,
          black,
          pane.slice(12).map((r, i) => at(r, 0.395 + i * 0.052, 0.048)),
          0.019,
          13,
        );
        for (const r of [pane[0], pane.at(-1)!]) {
          const outline: [number, number, number][] = [];
          for (let n = 3; n <= 6; n++)
            outline.push([Math.abs(section[n][0]) * s * r[1], section[n][1] * r[2] + r[3], r[0]]);
          wire(main, black, outline, 0.027, 15);
        }
      }
      for (const side of [-1, 1]) {
        const eye = group(main, side * 0.63, 0.957, 7.704);
        eye.rotation.y = side * 0.39;
        box(eye, navy, [0.52, 0.19, 0.1], [0, 0, 0], 0.05);
        box(eye, lamps, [0.41, 0.088, 0.12], [0, 0, 0.03], 0.035);
        oval(eye, red, [0.043, 0.043, 0.05], [side * 0.23, 0.02, -0.03]);
      }
      box(main, navy, [0.76, 0.2, 0.14], [0, 0.283, 7.942], 0.06);
      // The stripe is painted into the body UVs. Mount the tow gear
      // through a recessed plate, not a second band floating in front.
      box(main, black, [0.487, 0.297, 0.151], [0, 0.115, 7.788], 0.062);
      for (const s of [-1, 1]) {
        const fairing = group(main, s * 0.463, -0.092, 7.204);
        fairing.rotation.y = s * 0.276;
        box(fairing, navy, [0.898, 0.385, 0.297], [0, 0, 0], 0.11);
        box(fairing, black, [0.871, 0.059, 0.159], [0, -0.183, 0.055], 0.027);
        box(fairing, iron, [0.143, 0.261, 0.405], [0, 0.029, -0.253], 0.029);
        box(fairing, chrome, [0.659, 0.033, 0.038], [0, -0.096, 0.146]);
        for (const z of [-0.112, 0.156]) {
          tube(fairing, black, [s * z, 0.016, 0.109], [s * z, 0.016, 0.162], 0.035, 9);
        }
        box(main, black, [0.28, 0.083, 0.052], [s * 0.34, 0.37, 7.94], 0.02);
      }
    } else {
      for (let i = 0; i < 6; i++)
        box(main, black, [2.63, 2.39, 0.11], [0, 1.16, 6.99 + i * 0.09], 0.13);
    }
    for (const z of [-3.9, 1.0]) {
      box(main, roof, [1.58, 0.25, 2.37], [0, 2.91, z], 0.11);
      for (let k = 0; k < 9; k++)
        box(main, black, [1.13, 0.025, 0.045], [0, 3.044, z - 0.78 + k * 0.18]);
    }
  }
  const contact = tex(
    (c, w, h) => {
      const grad = c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, w * 0.5);
      grad.addColorStop(0, "rgba(21,20,17,.82)");
      grad.addColorStop(0.55, "rgba(23,21,17,.53)");
      grad.addColorStop(1, "rgba(28,26,23,0)");
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);
    },
    128,
    128,
  );
  const contactMat = new T.MeshBasicMaterial({
    map: contact,
    transparent: true,
    depthWrite: false,
  });
  const interior = railCab(scene);
  const trucks = runningGear(scene, 6);
  const cars: Array<{ body: T.Group; vehicle: T.Group; s: number; follow?: () => void }> = [];
  for (let i = 0; i < 3; i++) {
    const vehicle = group(scene),
      body = group(vehicle, 0, 1.34, 0);
    body.name = i === 0 ? "Driving carriage" : "Passenger carriage " + i;
    surface(body, i === 0);
    finishCar(body, i);
    const follow = i === 1 ? currentCollector(vehicle, body) : undefined;
    batch(body, true);
    const shadow = mesh(vehicle, new T.PlaneGeometry(5.31, 20.8), contactMat, 0, 0.386, 0);
    shadow.rotation.x = -Math.PI / 2;
    shadow.castShadow = false;
    cars.push({ body, vehicle, s: -i * 14.49, follow });
  }
  const sources = [
    soundAt(cars[0].vehicle, 16, 0, 0.48, -4.93),
    soundAt(cars[0].vehicle, 16, 0.604, 0.4, 4.9),
  ] as const;
  const optics: Optics = {};
  return {
    scene,
    camera,
    optics,
    sources: sources,
    dispose() {
      trucks.dispose();
      poles.dispose();
      sky.dispose();
      ties.dispose();
      trees.forEach((t) => t.dispose());
      interior.dispose();
      road.dispose();
    },
    update(f, aspect, prefs = defaultView) {
      const phase = trackPhase(f.distance),
        d = f.distance;
      const loc = (s: number) => trackOffset(s, phase),
        angle = (s: number) => trackAngle(s, phase);
      const tunnel = prefs.variant === 1;
      road.update(f, loc, angle, tunnel, prefs.tier, prefs.camera === 2);
      for (const p of [...trees, habitat]) p.visible = !tunnel;
      trees.forEach((tr) => (tr.castShadow = prefs.tier > 0));
      glass.envMap = tunnel ? null : sky;
      passengerWindow.envMap = tunnel ? null : sky;
      passengerWindow.envMapIntensity = 0.742;
      glass.envMapIntensity = 0.776;
      track.update(loc, angle);
      grit.offset.y = d / 2.65;
      grass.offset.y = (-d / 320) * 62;
      const step = 0.72;
      for (let i = 0; i < ties.count; i++) {
        const s = near + i * step - T.MathUtils.euclideanModulo(d, step);
        dummy.position.set(loc(s), 0.328, s);
        dummy.rotation.set(0, angle(s), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ties.setMatrixAt(i, dummy.matrix);
      }
      ties.instanceMatrix.needsUpdate = true;
      for (let j = 0; j < poles.count; j++) {
        const s = (j - 6) * 21 - (d % 21);
        const a = angle(s);
        poles.place(j, loc(s) - 3.5, 0.02, s + 3.5 * Math.sin(a), a);
      }
      poles.upload();
      for (let k = 0; !tunnel && k < trees.length; k++) {
        for (let j = 0; j < grove[k].length; j++) {
          const t = grove[k][j],
            s = near + T.MathUtils.euclideanModulo(t.start - near - d, far - near);
          const x = t.x + loc(s) * 0.63;
          dummy.position.set(x, t.height * 0.478, s);
          dummy.rotation.set(0, Math.atan2(-x, -s) + (t.angle - 1.57) * 0.53, 0);
          dummy.scale.set(t.height * (k ? 0.73 : 1.15), t.height, 1);
          dummy.updateMatrix();
          trees[k].setMatrixAt(j, dummy.matrix);
        }
        trees[k].instanceMatrix.needsUpdate = true;
      }
      habitat.position.z = 22 - T.MathUtils.euclideanModulo(d, 67);
      // The interior cameras see only the dedicated cab / passenger
      // shell. Omit the entire exterior train (including cast shadows).
      const exterior = prefs.camera !== 1 && prefs.camera !== 3;
      // Listen to the bogies of the carriage being filmed, even with its shell hidden.
      const carriage = prefs.camera === 3 ? 1 : 0;
      for (const emitter of sources) emitter.parent = cars[carriage].vehicle;
      const visible = exterior ? (prefs.camera === 2 ? 1 : cars.length) : 0;
      for (const [i, { vehicle, body, s, follow }] of cars.entries()) {
        vehicle.visible = i < visible;
        if (!vehicle.visible && i !== carriage) continue;
        const z1 = s - 4.93,
          z2 = s + 4.9;
        const x1 = loc(z1),
          x2 = loc(z2);
        vehicle.position.set((x1 + x2) * 0.5, 0, s);
        vehicle.rotation.y = Math.atan2(x2 - x1, z2 - z1);
        if (!vehicle.visible) continue;
        trucks.steer(i * 2, x1, z1, angle(z1), d);
        trucks.steer(i * 2 + 1, x2, z2, angle(z2), d);
        // Carbody tilts above the two independent steering bogies.
        body.rotation.z = -f.deckRoll;
        body.position.y = 1.34 + f.deckZ * 0.9;
        follow?.();
      }
      trucks.upload(2 * visible);
      scene.backgroundRotation.y = 0.79 - f.heading;
      interior.shot(camera, f, aspect, angle(-14.49), loc(-14.49), prefs.camera, tunnel);
      const q = portrait(aspect);
      optics.exposure = tunnel ? 1.16 : 0.946;
      optics.bloom = tunnel ? 0.19 : 0.081;
      optics.contrast = tunnel ? 1.094 : 1.141;
      optics.aperture = 0.117;
      optics.motion = (f.speed / 15) * (tunnel ? 0.654 : 0.227);
      optics.flare = tunnel ? 0 : 0.085;
      optics.light = key.position;
      switch (prefs.camera) {
        case 1:
          optics.focus = 16;
          optics.aperture = 0.023;
          break;
        case 2:
          optics.focus = frame(
            camera,
            aspect,
            [3.056, 1.101, 6.214],
            [0.882, 1.076, 4.857],
            38,
            1.286,
          );
          optics.aperture = 0.385;
          optics.motion = f.speed * 0.025;
          break;
        case 3:
          optics.focus = 7;
          optics.aperture = 0.035;
          optics.motion = 0.237;
          break;
        default:
          optics.focus = tunnel
            ? frame(
                camera,
                aspect,
                [3.497, 2.487, 15.642 + q * 2.33],
                [0.255, 2.347, 5.156],
                42,
                Math.min(aspect, 1.068),
              )
            : frame(
                camera,
                aspect,
                [10.71 - 4.78 * q, 4.731 + q * 0.51, 17.757 - q * 0.361],
                [-0.54, 2.246, 1.624 + q * 2.66],
                28.726,
                1.582 - 0.654 * q,
              );
          break;
      }
      if (!tunnel) road.face(camera.position);
    },
  };
}
