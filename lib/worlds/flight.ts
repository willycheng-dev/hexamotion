import { photograph } from "./decode";
import { source as soundAt } from "./acoustics";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { defaultView, type Optics, type WorldFrame, type WorldView } from "./types";
import { frame, portrait, halo, glowStamp, cabin } from "./shot";
import { alpineAir } from "./alpine-air";
import { fitElevation, mapSide, fineSegments, farSegments, terrainDetail } from "./flight-terrain";
import { flightDeck } from "./flight-deck";
import { controlFoil, driveFoil, bend } from "./airfoil";
import { cone, fanVanes, hatch, spiral } from "./turbofan";
import { wingFinish, cabinGlass } from "./airframe-finish";
import { airframeShell, shellPoint, xUV } from "./airframe-shell";

const TAU = Math.PI * 2;
const ROOT = "/worlds/flight/";
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function meshGrid(points: THREE.Vector3[], uv: number[], rows: number, cols: number) {
  const geo = new THREE.BufferGeometry();
  const pos = points.flatMap((p) => [p.x, p.y, p.z]);
  const indices: number[] = [];
  for (let r = 0; r < rows - 1; r++)
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c,
        b = a + cols;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function paintAirframe() {
  const canvas = document.createElement("canvas");
  canvas.width = 3072;
  canvas.height = 768;
  const ctx = canvas.getContext("2d")!,
    w = canvas.width,
    h = canvas.height;
  ctx.fillStyle = "#d8dbdb";
  ctx.fillRect(0, 0, w, h);
  // The seam is under the fuselage. Mirror the two painted sides around the roof.
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.translate(0, h * 0.5);
    ctx.scale(1, sign);
    const lower = (u: number) => h * (0.338 - 0.21 * Math.pow(1 - u, 2.35));
    ctx.beginPath();
    ctx.moveTo(0, h * 0.51);
    for (let i = 0; i <= 100; i++) ctx.lineTo((w * i) / 100, lower(i / 100));
    ctx.lineTo(w, h * 0.51);
    ctx.closePath();
    ctx.fillStyle = "#244457";
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) ctx.lineTo((w * i) / 100, lower(i / 100) - 2);
    for (let i = 100; i >= 0; i--)
      ctx.lineTo((w * i) / 100, lower(i / 100) - h * (0.007 + 0.04 * Math.pow(1 - i / 100, 2)));
    ctx.closePath();
    ctx.fillStyle = "#ed7337";
    ctx.fill();
    // Circumferential skin joins, cargo access panels, static pressure ports.
    for (let x = -13.6; x < 16; x += 1.02) {
      const xx = xUV(x) * w;
      ctx.strokeStyle = "rgba(75,83,81,0.15)";
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(xx, 0);
      ctx.lineTo(xx, h * 0.48);
      ctx.stroke();
    }
    const px = (x: number) => xUV(x) * w;
    const round = (
      x: number,
      y: number,
      width: number,
      height: number,
      r: number,
      fill: string,
    ) => {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, r);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    for (const dx of [-11.55, -1.2, 1.3, 11.5]) {
      const xx = px(dx),
        yy = h * 0.159,
        bw = dx > 10 || dx < -10 ? 67 : 55,
        bh = 100;
      ctx.strokeStyle = "#838789";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(xx - bw / 2, yy, bw, bh, 8);
      ctx.stroke();
      round(xx - bw * 0.18, yy + bh * 0.48, 10, 3, 1.5, "#777b7c");
      round(xx - 6, yy + 10, 12, 13, 4, "#294255");
      ctx.fillStyle = "#b05238";
      ctx.fillRect(xx - 5, yy + bh - 11, 10, 2);
    }
    // Markings are applied to the curved skin rather than a floating text plane.
    ctx.save();
    ctx.translate(px(7.05), h * 0.145);
    ctx.scale(sign > 0 ? 1 : -1, sign);
    ctx.fillStyle = "#233c49";
    ctx.font = "italic 900 47px Arial";
    ctx.textAlign = "center";
    ctx.fillText("HEXA AIR", 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(px(-7.8), h * 0.262);
    ctx.scale(sign > 0 ? 1 : -1, sign);
    ctx.fillStyle = "#c9e1f4";
    ctx.font = "600 16px Arial";
    ctx.textAlign = "center";
    ctx.fillText("HX-306", 0, 0);
    ctx.restore();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function alloy(color: THREE.ColorRepresentation, metalness = 0.12, roughness = 0.38) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide });
}

class Assembly {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geometry: THREE.BufferGeometry, material: THREE.Material, at?: THREE.Matrix4) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    if (at) g.applyMatrix4(at);
    for (const name of Object.keys(g.attributes))
      if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    if (!g.getAttribute("uv"))
      g.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(new Float32Array(2 * g.getAttribute("position").count), 2),
      );
    const set = this.parts.get(material) ?? [];
    set.push(g);
    this.parts.set(material, set);
  }
  finish() {
    const group = new THREE.Group();
    for (const [mat, parts] of this.parts) {
      const g = mergeGeometries(parts)!;
      const mesh = new THREE.Mesh(g, mat);
      group.add(mesh);
      parts.forEach((p) => p.dispose());
    }
    return group;
  }
}

// Chordwise camber and thickness create a real leading edge and a thin trailing edge.
type AirfoilStation = [number, number, number, number, number]; // span, lead X, trail X, rise, thickness fraction
function foil(stations: AirfoilStation[], side: number, vertical = false) {
  const pts: THREE.Vector3[] = [],
    uv: number[] = [];
  for (const [span, lead, trail, rise, thick] of stations) {
    for (let j = 0; j <= 44; j++) {
      const theta = (TAU * j) / 44,
        u = (1 - Math.cos(theta)) / 2,
        c = lead - trail;
      const t =
        5 *
        thick *
        c *
        (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
      const h = vertical ? 0 : 0.012 * c * 4 * u * (1 - u);
      const a = THREE.MathUtils.lerp(lead, trail, u),
        b = rise + h + Math.sign(Math.sin(theta)) * t;
      pts.push(vertical ? V(a, span, b) : V(a, b, side * span));
      uv.push(u, span / 18);
    }
  }
  const g = meshGrid(pts, uv, stations.length, 45);
  if ((side > 0 && !vertical) || vertical) {
    const ix = g.index!;
    for (let i = 0; i < ix.count; i += 3) {
      const t = ix.getX(i + 1);
      ix.setX(i + 1, ix.getX(i + 2));
      ix.setX(i + 2, t);
    }
    g.computeVertexNormals();
  }
  return g;
}

function tube(points: THREE.Vector3[], r: number, sides = 6) {
  return new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points),
    Math.max(5, points.length * 2),
    r,
    sides,
    false,
  );
}
function oval(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  return new THREE.SphereGeometry(1, 22, 12).scale(rx, ry, rz).translate(x, y, z);
}
function latheX(profile: number[][], x: number, y: number, z: number) {
  return new THREE.LatheGeometry(
    profile.map(([localX, r]) => new THREE.Vector2(r, localX)),
    72,
  )
    .rotateZ(-Math.PI / 2)
    .translate(x, y, z);
}
function patch(corners: THREE.Vector3[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      corners.flatMap((p) => [p.x, p.y, p.z]),
      3,
    ),
  );
  const ix: number[] = [];
  for (let i = 1; i < corners.length - 1; i++) ix.push(0, i, i + 1);
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

function makePlane() {
  const batch = new Assembly(),
    texture = paintAirframe();
  const fanAssemblies: THREE.Group[] = [];
  const liftingSurfaces: { side: number; wing: THREE.Mesh; tail: THREE.Mesh }[] = [];
  const wingPaint = wingFinish("aileron"),
    tailPaint = wingFinish("elevator");
  const skin = alloy("#ffffff", 0.24, 0.28);
  skin.map = texture;
  const white = alloy("#d9dcda", 0.23, 0.3),
    silver = alloy("#aab5b7", 0.78, 0.23);
  const navy = alloy("#183d52", 0.38, 0.29),
    orange = alloy("#f37337", 0.27, 0.32);
  const black = alloy("#1e272b", 0.42, 0.38),
    lines = alloy("#7c898e", 0.37, 0.42),
    glass = alloy("#314957", 0.38, 0.145);
  glass.envMapIntensity = 1.25;
  const blade = alloy("#6f8288", 0.8, 0.24);
  const body = airframeShell();
  const glazing = cabinGlass();
  batch.add(body.shell, skin);
  batch.add(body.rims, alloy("#b4bdbf", 0.59, 0.32));
  batch.add(body.seals, black);
  batch.add(body.panes, glazing);
  for (const sign of [-1, 1]) {
    // Three windshield panes per side wrap around the narrowing cockpit.
    const glassPanels = [
      [
        [17.55, 0.036],
        [16.1, 1.04],
        [15.52, 0.76],
        [16.62, 0.028],
      ],
      [
        [16.05, 1.052],
        [14.7, 1.29],
        [14.31, 0.91],
        [15.47, 0.772],
      ],
      [
        [14.64, 1.29],
        [13.62, 1.26],
        [13.53, 0.94],
        [14.25, 0.92],
      ],
    ];
    for (const panel of glassPanels) {
      // Values are measured away from the crown of the nose.
      const skinPane: THREE.Vector3[] = [];
      const tex: number[] = [];
      for (let i = 0; i <= 7; i++)
        for (let j = 0; j <= 9; j++) {
          const u = i / 7,
            v = j / 9;
          const a = THREE.MathUtils.lerp(panel[0][0], panel[3][0], u);
          const b = THREE.MathUtils.lerp(panel[1][0], panel[2][0], u);
          const c0 = THREE.MathUtils.lerp(panel[0][1], panel[3][1], u);
          const c1 = THREE.MathUtils.lerp(panel[1][1], panel[2][1], u);
          skinPane.push(
            shellPoint(
              THREE.MathUtils.lerp(a, b, v),
              Math.PI - sign * THREE.MathUtils.lerp(c0, c1, v),
              0.025,
            ),
          );
          tex.push(u, v);
        }
      batch.add(meshGrid(skinPane, tex, 8, 10), glass);
      for (let i = 0; i < 4; i++) {
        const start = panel[i],
          end = panel[(i + 1) % 4];
        const edge = Array.from({ length: 6 }, (_, k) =>
          shellPoint(
            THREE.MathUtils.lerp(start[0], end[0], k / 5),
            Math.PI - sign * THREE.MathUtils.lerp(start[1], end[1], k / 5),
            0.039,
          ),
        );
        batch.add(tube(edge, 0.026), silver);
      }
    }
    const wing = new THREE.Mesh(controlFoil("aileron", sign), wingPaint);
    const tail = new THREE.Mesh(controlFoil("elevator", sign), tailPaint);
    wing.name = "HX-306 · wing " + sign;
    tail.name = "HX-306 · stabilizer " + sign;
    liftingSurfaces.push({ side: sign, wing, tail });
    for (const z of [4.5, 7.7, 10.8])
      batch.add(oval(-5.66, -0.55 + z * 0.037, z * sign, 2.17, 0.25, 0.22), white);
    // Blended winglet, vertical navigation lamp and horizontal stabilizer.
    const winglet: AirfoilStation[] = [
      [16.77, -3.98, -6.11, 0.76, 0.06],
      [17.18, -4.41, -5.98, 1.06, 0.06],
      [17.48, -4.88, -6.03, 2.04, 0.065],
      [17.68, -5.75, -6.24, 3.21, 0.04],
    ];
    batch.add(foil(winglet, sign), navy);
    const lamp = alloy(sign > 0 ? "#52b888" : "#f04d3f", 0.06, 0.2);
    lamp.emissive.set(sign > 0 ? "#167750" : "#c02a1e");
    batch.add(oval(-5.94, 3.13, sign * 17.68, 0.21, 0.08, 0.055), lamp);
    // Nacelle, open intake with separate fan stage, spinner, hot core nozzle and pylon.
    const x = 3.52,
      y = -2.11,
      z = sign * 5.47;
    batch.add(
      latheX(
        [
          [-2.34, 0.69],
          [-2.2, 0.9],
          [-1.6, 1.09],
          [-0.45, 1.23],
          [1.4, 1.24],
          [1.8, 1.19],
          [1.94, 1.14],
        ],
        x,
        y,
        z,
      ),
      navy,
    );
    batch.add(
      latheX(
        [
          [1.7, 1.204],
          [1.87, 1.19],
          [2.01, 1.14],
          [2.035, 1.08],
          [1.99, 1.01],
          [1.82, 0.986],
        ],
        x,
        y,
        z,
      ),
      silver,
    );
    batch.add(
      latheX(
        [
          [1.83, 0.991],
          [1.39, 0.998],
          [1.23, 0.98],
        ],
        x,
        y,
        z,
      ),
      black,
    );
    batch.add(
      latheX(
        [
          [-2.36, 0.65],
          [-2.75, 0.6],
          [-2.8, 0.55],
          [-2.39, 0.49],
        ],
        x,
        y,
        z,
      ),
      silver,
    );
    batch.add(
      latheX(
        [
          [-3.03, 0.03],
          [-2.58, 0.32],
          [-2.15, 0.39],
        ],
        x,
        y,
        z,
      ),
      black,
    );
    batch.add(
      latheX(
        [
          [1.35, 0.01],
          [1.35, 1.0],
        ],
        x,
        y,
        z,
      ),
      black,
    );
    const fan = new Assembly();
    fan.add(latheX(cone, 0, 0, 0), black);
    fan.add(fanVanes(28), blade);
    fan.add(spiral(), white);
    // Flush service hatches and strake strips on the cowling
    for (const [offset, r] of [
      [0.94, 1.229],
      [1.65, 1.213],
    ]) {
      batch.add(
        new THREE.TorusGeometry(r, 0.009, 6, 72).rotateY(Math.PI * 0.5).translate(x + offset, y, z),
        lines,
      );
    }
    for (const az of [-0.74, 0.74]) {
      const co = Math.cos(az),
        si = Math.sin(az);
      batch.add(
        tube(
          [
            V(x - 0.61, y + 1.229 * co, z + 1.229 * si),
            V(x + 0.72, y + 1.227 * co, z + 1.227 * si),
            V(x + 1.644, y + 1.207 * co, z + 1.207 * si),
          ],
          0.01,
        ),
        lines,
      );
    }
    for (const a of [-1.11, 1.11, -1.67, 1.67]) {
      for (const delta of [-0.324, 0.591]) batch.add(hatch(a, delta, V(x, y, z)), silver);
    }
    for (const [dx, r, depth] of [
      [1.687, 1.209, 0.021],
      [1.794, 1.197, 0.012],
      [-0.473, 1.229, 0.014],
    ]) {
      batch.add(
        new THREE.TorusGeometry(r, depth, 6, 72).rotateY(Math.PI / 2).translate(x + dx, y, z),
        silver,
      );
    }
    // A diffuse annulus integrates the fast blade reflections between exposures.
    const blur = alloy("#3b4751", 0.61, 0.279);
    blur.transparent = true;
    blur.opacity = 0.54;
    blur.depthWrite = false;
    batch.add(
      latheX(
        [
          [1.64, 0.272],
          [1.624, 0.725],
          [1.56, 0.986],
        ],
        x,
        y,
        z,
      ),
      blur,
    );
    const rotor = fan.finish();
    rotor.position.set(x, y, z);
    fanAssemblies.push(rotor);
    batch.add(
      foil(
        [
          [0.04, 1.0, -1.55, 0, 0.115],
          [0.37, 0.51, -2.36, 0, 0.135],
          [0.72, -0.73, -3.04, 0, 0.094],
        ],
        1,
        true,
      ).translate(x, y + 1.018, z),
      white,
    );
    batch.add(
      latheX(
        [
          [-0.64, 1.22],
          [-0.61, 1.225],
        ],
        x,
        y,
        z,
      ),
      silver,
    );
  }
  batch.add(
    foil(
      [
        [0.6, -8.6, -18.4, 0, 0.13],
        [2.15, -10.75, -18.3, 0, 0.11],
        [3.26, -12.26, -18.35, 0, 0.105],
        [7.46, -15.85, -19.12, 0, 0.08],
        [8.26, -16.83, -19.1, 0, 0.055],
      ],
      1,
      true,
    ),
    navy,
  );
  for (const sign of [-1, 1]) {
    const points = [
      [-10.75, 2.17, 0.11],
      [-13.78, 2.17, 0.47],
      [-18.3, 7.9, 0.12],
      [-17.78, 7.9, 0.13],
      [-13.55, 3.24, 0.43],
    ];
    batch.add(patch(points.map(([x, y, z]) => V(x, y, z * sign))), orange);
    batch.add(
      tube(
        [V(-16.4, 3.02, sign * 0.34), V(-17.8, 6.22, sign * 0.19), V(-18.6, 7.95, sign * 0.09)],
        0.017,
      ),
      lines,
    );
  }
  batch.add(oval(-2.3, 2.13, 0, 0.56, 0.19, 0.24), white);
  const group = batch.finish();
  group.add(...fanAssemblies);
  group.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  group.name = "HEXA AIR · twin-engine transport";
  // Registered wing parts share a root-to-tip deformation basis. The nearest
  // station to the engine mounts stays fixed and both lamp housings follow the skin.
  const flexing: THREE.Mesh[] = [];
  for (const obj of group.children) {
    if (!(obj instanceof THREE.Mesh)) continue;
    const g = obj.geometry as THREE.BufferGeometry;
    const p = g.attributes.position;
    const offsets = new Float32Array(3 * p.count);
    let active = false;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i);
      if (Math.abs(z) < 6.7 || x < -10) continue;
      offsets[i * 3 + 1] = bend(z);
      active = true;
    }
    if (!active) continue;
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [new THREE.BufferAttribute(offsets, 3)];
    obj.updateMorphTargets();
    flexing.push(obj);
  }
  for (const { wing, tail } of liftingSurfaces)
    for (const m of [wing, tail]) {
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
  const stamp = glowStamp();
  const red = halo(group, stamp, 0xff3a0d, [-1.9, 2.29, 0], 1.84);
  const wingtips = [-1, 1].map((sign) =>
    halo(group, stamp, sign > 0 ? 0x46ebaf : 0xff2611, [-5.96, 3.135, 17.71 * sign], 1.2),
  );
  const wingtipLights = wingtips.map((l) =>
    halo(group, stamp, 0xd7faff, [l.position.x - 0.09, 3.15, l.position.z], 2.47),
  );
  function flex(f: WorldFrame, dusk: boolean) {
    const t = f.t;
    glazing.emissiveIntensity = dusk ? 0.81 : 0.038;
    glass.emissive.set(dusk ? 0x231a14 : 0x081017);
    const amount =
      0.32 +
      Math.abs(f.roll) * 0.38 +
      f.pitch * 1.82 +
      0.054 * Math.sin(t * 3.84) +
      0.032 * Math.sin(t * 5.61 + 0.71);
    for (const { wing, tail, side } of liftingSurfaces) {
      driveFoil(wing, amount, -side * f.aileron);
      driveFoil(tail, 0, -f.elevator);
    }
    for (const mesh of flexing) mesh.morphTargetInfluences![0] = amount;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    red.material.opacity = reduced ? 0.56 : Math.max(0, 1 - 14 * Math.abs((t % 1.28) - 0.84)) * 2.4;
    for (let i = 0; i < 2; i++) {
      const l = wingtips[i],
        strobe = wingtipLights[i];
      l.position.y = 3.134 + amount * bend(17.68);
      l.material.opacity = dusk ? 1.6 : 0.64;
      strobe.position.y = l.position.y + 0.063;
      strobe.material.opacity = reduced
        ? 0
        : Math.max(0, 1 - 28 * Math.min(Math.abs((t % 1.28) - 0.27), Math.abs((t % 1.28) - 0.43))) *
          2.65;
    }
  }
  return { group, fans: fanAssemblies, flex };
}

function addLandscape(world: THREE.Group, signal: AbortSignal, manager?: THREE.LoadingManager) {
  const side = mapSide;
  const map = photograph(new THREE.TextureLoader(manager), ROOT + "oberland.webp");
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const geometry = new THREE.PlaneGeometry(side, side, fineSegments, fineSegments).rotateX(
    -Math.PI / 2,
  );
  const distant = new THREE.PlaneGeometry(side, side, farSegments, farSegments).rotateX(
    -Math.PI / 2,
  );
  // The orthophoto includes real terrain illumination. Soft atmospherics restore distance.
  const material = new THREE.MeshBasicMaterial({
    map,
    color: 0xe8ede6,
    fog: true,
    side: THREE.DoubleSide,
  });
  const tiles: THREE.Mesh[] = [];
  for (let row = -1; row <= 1; row++)
    for (let col = -1; col <= 1; col++) {
      const mesh = new THREE.Mesh(row === 0 && col === 0 ? geometry : distant, material);
      mesh.visible = false;
      world.add(mesh);
      tiles.push(mesh);
    }
  const elevationUrl = ROOT + "oberland.elev";
  manager?.itemStart(elevationUrl);
  void fetch(elevationUrl, { signal })
    .then((r) => {
      if (!r.ok) throw new Error("Unable to load flight elevation field");
      return r.arrayBuffer();
    })
    .then((buffer) => {
      if (signal.aborted) return;
      fitElevation(new Uint16Array(buffer), geometry, distant);
      tiles.forEach((tile) => (tile.visible = true));
    })
    .catch((error) => {
      if (!signal.aborted) {
        manager?.itemError(elevationUrl);
        console.error(error);
      }
    })
    .finally(() => manager?.itemEnd(elevationUrl));

  const cloudMaterials: THREE.SpriteMaterial[] = [];
  const clouds: THREE.Sprite[] = [];
  // Several independent cloud banks drift below the aircraft in front of the terrain.
  for (let i = 0; i < 4; i++) {
    const cm = new THREE.SpriteMaterial({
      visible: false,
      color: 0xf5f6f2,
      opacity: 0.91,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    cloudMaterials.push(cm);
    for (let j = 0; j < 5; j++) {
      const cloud = new THREE.Sprite(cm),
        n = i * 5 + j;
      cloud.userData.x = (((n * 2939 + 6573) % 15983) / 15983 - 0.5) * 48000;
      cloud.userData.z = (((n * 9323 + 3199) % 18647) / 18647 - 0.5) * 48000;
      cloud.position.y = 2700 + 730 * Math.sin(n * 2.43);
      const width = 2050 + 1200 * Math.cos(n * 1.75);
      cloud.scale.set(width, width * 0.4, 1);
      if (n < 2) {
        cloud.userData.x = n === 0 ? -7300 : -6500;
        cloud.userData.z = n === 0 ? 1300 : -7100;
        cloud.position.y = n === 0 ? 3650 : 3340;
        cloud.scale.set(n === 0 ? 3450 : 4200, n === 0 ? 1250 : 1650, 1);
      }
      world.add(cloud);
      clouds.push(cloud);
    }
  }
  const atlas = new THREE.TextureLoader(manager).load(ROOT + "cloudbanks.webp", (loaded) => {
    if (signal.aborted) return;
    loaded.colorSpace = THREE.SRGBColorSpace;
    cloudMaterials.forEach((material, i) => {
      const map = loaded.clone();
      map.repeat.set(0.5, 0.5);
      map.offset.set((i % 2) * 0.5, Math.floor(i / 2) * 0.5);
      material.map = map;
      material.visible = true;
      material.needsUpdate = true;
    });
  });
  const wrap = (n: number, range: number) => n - range * Math.floor(n / range + 0.5);
  return {
    material,
    place(x: number, z: number, t: number, dusk: boolean, tier: number) {
      for (const m of cloudMaterials) {
        m.color.set(dusk ? 0xf6b59c : 0xf5f6f2);
        m.opacity = tier === 0 ? 0.9 : 0.055;
      }
      const ix = Math.floor(x / side + 0.5),
        iz = Math.floor(z / side + 0.5);
      for (let i = 0; i < tiles.length; i++) {
        const tx = ix + (i % 3) - 1,
          tz = iz + Math.floor(i / 3) - 1;
        tiles[i].scale.set(tx % 2 === 0 ? 1 : -1, 1, tz % 2 === 0 ? 1 : -1);
        const cx = tx * side - x,
          cz = tz * side - z;
        tiles[i].geometry = terrainDetail(cx, cz) ? geometry : distant;
        tiles[i].position.set(cx, 0, cz);
      }
      for (const cloud of clouds) {
        cloud.position.x = wrap(cloud.userData.x - x + 3 * t, 48000);
        cloud.position.z = wrap(cloud.userData.z - z, 48000);
      }
    },
    dispose() {
      atlas.dispose();
    },
  };
}

export function createFlightWorld(manager?: THREE.LoadingManager): WorldView {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(39, 1.75, 0.6, 72000);
  const sky = new THREE.TextureLoader(manager).load(ROOT + "alpine-sky.webp");
  sky.colorSpace = THREE.SRGBColorSpace;
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = sky;
  const mist = new THREE.FogExp2(0xacc6da, 0.000028);
  scene.fog = mist;
  const abort = new AbortController(),
    landGroup = new THREE.Group();
  landGroup.name = "HX-306 · terrain";
  scene.add(landGroup);
  const landscape = addLandscape(landGroup, abort.signal, manager);
  const { group: plane, fans, flex } = makePlane();
  const air = alpineAir(scene, sky, landscape.material);
  const deck = flightDeck(scene, camera);
  const optics: Optics = { contrast: 1.115, exposure: 0.93, bloom: 0.13 };
  const heat = [-1, 1].map(() => ({
    nozzle: new THREE.Vector3(),
    tail: new THREE.Vector3(),
    width: 0.875,
  }));
  scene.add(plane);
  const bounce = new THREE.HemisphereLight(0xc1d8ff, 0x4d626c, 0.78);
  scene.add(bounce);
  const light = new THREE.DirectionalLight(0xffedca, 2.15);
  light.position.set(-12, 23, 13);
  optics.light = light.position;
  const yAxis = V(0, 1, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, {
    left: -25,
    right: 25,
    top: 24,
    bottom: -24,
    near: 1,
    far: 65,
  });
  light.shadow.bias = -0.00023;
  light.shadow.normalBias = 0.024;
  scene.add(light);
  const rim = new THREE.DirectionalLight(0xc5e0ff, 0.53);
  rim.position.set(-7, 5, -9);
  scene.add(rim);
  return {
    scene,
    camera,
    optics,
    sources: [soundAt(plane, 38, 3.52, -2.11, -5.47), soundAt(plane, 38, 3.52, -2.11, 5.47)],
    update(f: WorldFrame, aspect: number, prefs = defaultView) {
      const { groundX, groundZ, altitude } = f;
      const heading = 0.66 - f.heading;
      const dusk = prefs.variant === 1;
      const view = prefs.camera;
      const narrow = portrait(aspect);
      const cockpit = view === 1;
      landscape.place(groundX, groundZ, f.t, dusk, prefs.tier);
      landGroup.rotation.y = -heading;
      landGroup.position.y = -altitude;
      scene.environmentRotation.y = -heading + 0.37;
      scene.environmentIntensity = dusk ? 0.49 : 0.85;
      mist.color.set(dusk ? 0xe2a887 : 0xb0ccdf);
      mist.density = dusk ? 0.000032 : 0.000026;
      light.position
        .set(dusk ? -19 : -9, dusk ? 4.6 : 18, dusk ? -19 : 20)
        .applyAxisAngle(yAxis, 0.66 - heading);
      light.color.set(dusk ? 0xffac69 : 0xffeed6);
      light.intensity = dusk ? 3.35 : 2.0;
      bounce.intensity = dusk ? 0.56 : 0.82;
      rim.color.set(dusk ? 0xf28c52 : 0xcce5ff);
      rim.intensity = dusk ? 0.66 : 0.55;
      air.update(groundX, groundZ, altitude, f.t, heading, light.position, dusk, prefs.tier);
      plane.rotation.set(f.roll, -f.yaw, f.pitch, "YZX");
      plane.position.y = f.deckZ * 18;
      plane.visible = !cockpit;
      for (const fan of fans) fan.rotation.x = f.t * (105 + f.speed * 0.29);
      flex(f, dusk);
      plane.updateMatrixWorld();
      optics.heat = cockpit ? undefined : heat;
      for (let i = 0; i < 2; i++) {
        const z = i === 0 ? 5.47 : -5.47;
        heat[i].nozzle.set(0.42, -2.11, z).applyMatrix4(plane.matrixWorld);
        heat[i].tail.set(-12, -2.3, z).applyMatrix4(plane.matrixWorld);
      }
      optics.flare = dusk ? 0.68 : 0.27;
      optics.aperture = cockpit ? 0.042 : 0.172;
      optics.warmth = dusk ? 0.033 : 0.006;
      optics.focus = cockpit ? 0.893 : 40;
      if (camera.near < 0.2 !== cockpit) {
        camera.near = cockpit ? 0.114 : 0.6;
        camera.updateProjectionMatrix();
      }
      deck.update(
        cockpit,
        aspect,
        f,
        plane,
        altitude,
        dusk,
        (prefs.height ?? 520) < 337,
        !!prefs.instant,
      );
      if (!cockpit) {
        const clock = f.t;
        if (view === 2) {
          cabin(
            camera,
            aspect,
            plane,
            [8.9, 1.4, 2.56],
            [-0.95 - 0.09 * narrow, -0.489 - 0.012 * narrow, 1],
            59,
          );
          optics.focus = 7.8;
          optics.aperture = 0.125;
        } else if (view === 3) {
          optics.focus = frame(
            camera,
            aspect,
            [-48, 11.7 + 1.65 * Math.sin(0.22 * clock), -9 + 0.86 * Math.sin(0.14 * clock)],
            [-3, 1.4, 0],
            36,
            1.44,
            -0.065 * narrow,
          );
        } else {
          optics.focus = frame(
            camera,
            aspect,
            [
              25.5 + 2.1 * Math.sin(0.136 * clock),
              10.5 + 1.22 * Math.cos(0.164 * clock) + narrow * 10,
              29.4 - 1.34 * Math.sin(0.13 * clock),
            ],
            [1.6, 1.35, 1],
            37.6,
            1.56,
            -0.09 * narrow,
          );
        }
      }
    },
    dispose() {
      abort.abort();
      air.dispose();
      landscape.dispose();
      light.shadow.dispose();
      sky.dispose();
    },
  };
}
