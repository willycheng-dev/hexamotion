import { parcels } from "./urban-parcels";
import * as T from "three";
import {
  batch,
  group,
  mat,
  glow,
  tex,
  tube,
  box,
  mesh,
  wire,
  placard,
  seeded,
  ring,
} from "./experience-art";
import { glowStamp, halo } from "./shot";
import type { WorldFrame } from "./types";

/** A building-scale skyline, with the ground plane and all parallax in the
 * same coordinates as the shaketable. The source panorama only lights the city. */
function facade(seed: number, count: number, tint: string) {
  const rand = seeded(seed);
  return tex(
    (c, w, h) => {
      c.fillStyle = tint;
      c.fillRect(0, 0, w, h);
      const cell = w / count,
        s = h / 16;
      for (let i = 0; i < 16; i++) {
        c.fillStyle = "rgba(11,28,33,.35)";
        c.fillRect(0, s * i, w, 3);
        c.fillStyle = "#ffffff4d";
        c.fillRect(0, s * i + 3, w, 2);
        for (let k = 0; k < count; k++) {
          const x = k * cell,
            y = i * s;
          c.fillStyle = "rgba(20,27,32," + (0.03 + 0.086 * rand()) + ")";
          c.fillRect(x, y, cell, s);
          c.fillStyle = "#20303a";
          c.fillRect(x + 0.116 * cell, y + 9, 0.75 * cell, s - 18);
          const g = c.createLinearGradient(0, y + 9, 0, y + s - 14);
          const lit = rand() < 0.14;
          g.addColorStop(0, lit ? "#fdce99" : "#445665");
          g.addColorStop(1, lit ? "#97705a" : "#1d2b38");
          c.fillStyle = g;
          c.fillRect(x + 0.14 * cell, y + 11, 0.68 * cell, s - 22);
          c.fillStyle = rand() < 0.67 ? "#96a49c88" : "#e2e0d777";
          c.fillRect(x + 0.14 * cell, y + 11, 0.68 * cell, (s - 20) * rand() * 0.91);
          c.fillStyle = "#16252eb3";
          c.fillRect(x + 0.44 * cell, y + 9, 3, s - 18);
          c.fillRect(x + 0.116 * cell, y + 9, 0.75 * cell, 4);
          c.fillStyle = "#d0d3d0";
          c.fillRect(x + 0.1 * cell, y + s - 9, cell * 0.797, 3);
          c.fillStyle = "#101f2b5c";
          c.fillRect(x + 0.1 * cell, y + s - 6, cell * 0.81, 3);
        }
      }
    },
    512,
    1024,
  );
}
function glassTower() {
  const rand = seeded(1116);
  return tex(
    (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#779297");
      g.addColorStop(1, "#15344a");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) {
        const y = (h * i) / 24;
        for (let j = 0; j < 15; j++) {
          const x = (w * j) / 15;
          c.fillStyle = rand() > 0.05 ? "rgba(229,238,238," + rand() * 0.164 + ")" : "#dba161";
          c.fillRect(x, y, 33, 28);
          c.fillStyle = "#284051";
          c.fillRect(x, y, 33, 2);
          c.fillRect(x, y, 1, 43);
          c.fillRect(x, y + 30, 33, 7);
        }
      }
    },
    512,
    1024,
  );
}
export function city(scene: T.Scene, ground: T.Group, first: T.Group, roof: T.Group, h: number) {
  const random = seeded(751),
    silhouettes = group(scene),
    district = group(scene),
    towers = group(district),
    road = group(district);
  const silver = mat("#7f888b", 0.47, 0.393),
    slate = mat("#303f47", 0.45, 0.39),
    cream = mat("#cebca2", 0.17, 0.69),
    amber = mat("#e68d46", 0.263, 0.33),
    dark = mat("#1d282d", 0.28, 0.57),
    concrete = mat("#73787b", 0.14, 0.73);
  const mats = [
    facade(291, 7, "#b8af9d"),
    facade(782, 8, "#bebcb9"),
    facade(1134, 9, "#86786b"),
    glassTower(),
  ].map((map) => new T.MeshStandardMaterial({ map, roughness: 0.53, metalness: 0.18 }));
  for (const m of mats) {
    const map = m.map!;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
  }
  const blocks = parcels(random);
  function tower(x: number, z: number, w: number, h: number, d: number, style: number) {
    const building = box(towers, mats[style], [w, h, d], [x, h * 0.5, z]);
    const { uv, normal } = building.geometry.attributes;
    const count = [7, 8, 9, 15][style],
      rows = style === 3 ? 24 : 16;
    const offset = Math.floor(random() * count);
    for (let i = 0; i < uv.count; i++) {
      const width = Math.abs(normal.getX(i)) > 0.5 ? d : w;
      const bays = Math.round(width / (style === 3 ? 1.63 : 2.907));
      const f = Math.round(h / 3.32);
      uv.setXY(i, (offset + uv.getX(i) * bays) / count, (uv.getY(i) * f) / rows);
    }
  }
  for (const [i, [x, z, w, d, levels]] of blocks.far.entries()) {
    const style = levels > 79 ? 3 : Math.floor(random() * 4);
    tower(x, z, w, levels, d, style);
    box(towers, concrete, [w + 0.77, 1.29, d + 0.64], [x, levels, z]);
    box(towers, silver, [w * 0.38, 4.52, d * 0.47], [x + w * 0.11, levels + 2, z]);
    if (style === 3) {
      for (const j of [-1, 1])
        box(towers, dark, [0.51, levels + 1.61, d + 0.63], [x + j * w * 0.493, levels * 0.5, z]);
    }
    if (i % 3 === 0) {
      const y = levels + 12.1;
      tube(towers, slate, [x, y - 10, z], [x, y + 4, z], 0.288, 7, 0.132);
      box(towers, silver, [3, 0.12, 0.37], [x, y, z]);
    }
  }
  for (const [i, [x, z, w, depth, ht]] of blocks.near.entries()) {
    const style = [1, 0, 3, 2, 3, 0, 1, 3][i];
    tower(x, z, w, ht, depth, style);
    if (style === 3) {
      for (const s of [-1, 1]) {
        for (let j = 0; j < 7; j++)
          box(
            towers,
            slate,
            [0.186, ht, 0.297],
            [x + ((j - 3) * w) / 6, ht * 0.5, z + s * 0.5 * depth],
          );
        for (let j = 0; j < 3; j++)
          box(
            towers,
            silver,
            [0.291, ht, 0.251],
            [x + s * 0.5 * w, ht * 0.5, z + (j - 1) * depth * 0.338],
          );
      }
    } else {
      for (let j = 1; j <= Math.floor(ht / 10); j++)
        box(towers, concrete, [w + 0.437, 0.238, depth + 0.476], [x, 9.958 * j, z]);
    }
    box(towers, cream, [w + 0.68, 0.75, depth + 0.61], [x, ht, z]);
    for (let j = -1; j <= 1; j++) {
      box(towers, slate, [2, 1.45, 3.74], [x - 5, ht + 0.913, z + j * 5]);
      box(towers, silver, [1.827, 1.127, 3.814], [x - 5, ht + 1.074, z + j * 5]);
    }
  }
  box(towers, concrete, [706, 0.16, 705], [0, -0.419, 0]);
  batch(towers, true);
  towers.children.forEach((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
  });
  const u = { technical: { value: 0 } };
  const sky = mesh(
    silhouettes,
    new T.SphereGeometry(520, 48, 22),
    new T.ShaderMaterial({
      uniforms: u,
      depthWrite: false,
      side: T.BackSide,
      vertexShader: `varying vec3 d;void main(){d=position;vec4 q=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);gl_Position=q.xyww;}`,
      fragmentShader: `uniform float technical;varying vec3 d;
    void main(){
      vec3 v=normalize(d);
      float alt=1.-exp(-max(.0,v.y)*3.67);
      float rays=pow(max(0.,dot(normalize(vec3(-.86,.47,-.61)),v)),6.);
      vec3 c=mix(vec3(.94,.764,.592),vec3(.058,.266,.513),alt);
      c+=vec3(1.,.657,.342)*rays*.824;
      c=mix(c,mix(vec3(.044,.084,.118),vec3(.004,.013,.024),alt),technical);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
    0,
    0,
    0,
  );
  sky.castShadow = false;
  sky.receiveShadow = false;
  sky.renderOrder = -4;
  sky.frustumCulled = false;
  const white = glow("#efdcbb", 0.61),
    red = glow("#ff5324", 1.98),
    jade = glow("#39c08b", 0.96);
  const signals = group(district);
  signals.name = "Traffic lights and span wires";
  signals.matrixAutoUpdate = false;
  // Traffic lights, backlit signs and signal messenger wires between corners.
  for (const x of [-22.1, 21.26]) {
    const s = Math.sign(x),
      z = 15.395;
    tube(signals, slate, [x, -0.1, z], [x, 7.82, z], 0.118, 12, 0.071);
    tube(signals, silver, [x, 0.017, z], [x, 0.784, z], 0.281, 12, 0.21);
    tube(signals, slate, [x, 5.62, z], [x - s * 6.3, 5.62, z], 0.083, 10);
    tube(signals, slate, [x, 4.71, z], [x - s * 1.92, 5.63, z], 0.064, 8);
    for (let k = 0; k < 2; k++) {
      const px = x - s * (2.826 + 2.719 * k);
      box(signals, dark, [0.422, 1.128, 0.298], [px, 5.01, z]);
      for (let j = -1; j <= 1; j++) {
        tube(
          signals,
          dark,
          [px, 5.01 + j * 0.325, z + 0.154],
          [px, 5.01 + j * 0.325, z + 0.18],
          0.153,
          12,
        );
        tube(
          signals,
          j === 1 ? red : slate,
          [px, 5.01 + j * 0.325, z + 0.182],
          [px, 5.01 + j * 0.325, z + 0.209],
          0.113,
          18,
        );
      }
    }
    box(signals, dark, [0.41, 0.64, 0.313], [x, 2.33, z + 0.196]);
    tube(signals, jade, [x, 2.336, z + 0.355], [x, 2.336, z + 0.374], 0.122, 14);
    wire(
      signals,
      dark,
      [
        [x, 7.42, z],
        [x, 6.652, 0],
        [x, 7.3, -16],
      ],
      0.018,
    );
    tube(signals, slate, [x, -0.12, -16], [x, 7.44, -16], 0.112);
    for (let i = 0; i < 16; i++) {
      if (s > 0) box(road, cream, [0.66, 0.02, 4.7], [-16.017 + i * 2.07, -0.104, 20.283]);
      if (i === 0) box(road, amber, [0.234, 0.022, 26], [s * 23, -0.103, 0.326]);
    }
  }
  // Public forecourt and an entrance that follows the first storey.
  for (const s of [-1, 1]) {
    box(road, concrete, [2.86, 0.54, 10.93], [s * 12.958, 0.53, -4.6]);
    box(road, slate, [2.77, 0.12, 10.84], [s * 12.958, 0.807, -4.6]);
    for (let i = -3; i < 4; i++) {
      box(road, cream, [0.34, 0.11, 0.34], [s * 11.791, 0.904, -4.6 + i * 1.59]);
      box(road, white, [0.23, 0.047, 0.229], [s * 11.791, 0.979, -4.6 + i * 1.59]);
    }
  }
  batch(road, true);
  batch(signals, true);
  const entrance = group(first, 0, -h, 0);
  box(entrance, dark, [10.81, 0.207, 2.907], [0, 2.865, 8.87]);
  box(entrance, silver, [10.95, 0.087, 2.987], [0, 3.023, 8.87]);
  for (let i = -5; i <= 5; i++)
    box(entrance, white, [0.037, 0.014, 2.39], [i * 0.951, 2.746, 8.968]);
  for (const x of [-4.813, 4.813]) {
    tube(entrance, dark, [x, 0.021, 9.77], [x, 2.87, 9.77], 0.127, 14);
    tube(entrance, amber, [x, 2.536, 9.77], [x, 2.632, 9.77], 0.132, 14);
  }
  placard(
    entrance,
    "S E I S M I C    /    0 6",
    [0, 2.888, 10.393],
    3.81,
    0.352,
    "#ffefcf",
    "#1b242b",
  );
  batch(entrance);
  const plant = group(roof);
  for (const pn of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      box(plant, slate, [0.14, 0.099, 4.22], [2.38 + j * 0.427, 0.54 + pn * 0.037, -2.11]);
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = -5.1 + i * 0.73;
    tube(plant, slate, [x, 0.964, -0.874], [x, 0.967, -0.41], 0.154, 14);
    ring(plant, silver, 0.16, 0.035, "z", [x, 0.966, -0.39]);
  }
  tube(plant, dark, [-2.97, 1.15, -2.921], [-2.97, 5.41, -2.921], 0.073);
  tube(plant, silver, [-2.97, 5.39, -2.921], [-2.97, 6.91, -2.921], 0.029);
  for (let i = 0; i < 4; i++)
    box(plant, silver, [0.852, 0.033, 0.037], [-2.97, 4.192 + i * 0.361, -2.921]);
  batch(plant);
  const stamp = glowStamp();
  const lamp = halo(plant, stamp, 0xff673d, [-2.97, 6.967, -2.921], 1.802, 0.732);
  return {
    update(f: WorldFrame, open: boolean) {
      const x = (0.285 * Math.tanh((f.postX * 90) / 0.285)) / 7.82,
        z = (0.285 * Math.tanh((f.postZ * 90) / 0.285)) / 7.82;
      signals.matrix.makeShear(0, 0, x, z, 0, 0);
      signals.matrix.setPosition(x * 0.12, 0, z * 0.12);
      signals.matrixWorldNeedsUpdate = true;
      district.position.copy(ground.position);
      entrance.visible = !open;
      lamp.material.opacity = 0.605 + 0.5 * Math.sin(f.t * 3.1);
      u.technical.value = +open;
      for (const m of mats) m.color.set(open ? 0x445d6c : 0xfff8f2);
    },
    dispose() {
      stamp.dispose();
    },
  };
}
