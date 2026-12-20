import * as T from "three";
import { seeded, tex } from "./experience-art";

import type { CoasterPath, Ground } from "./coaster-path";
import { crag, granite, spruce, spruceAtlas } from "./alpine-canopy";
import { lakeLevel } from "./alpine-lake";
/** Generate branch sprites from the tips inwards, including a second layer
 * of shaded needles. Two crossed crowns, a radial mid-canopy and a terrain
 * contact map share each stem's footprint. */
function fir(seed: number) {
  return tex(
    (c, w, h) => {
      const n = seeded(seed);
      const axis = (y: number) => w * 0.5 + Math.sin(y * 0.008 + (seed % 12)) * y * 0.009;
      const hues =
        seed === 53
          ? ["#071816", "#102721", "#1c332b", "#274330", "#365337", "#526843", "#77885b", "#adab71"]
          : [
              "#081822",
              "#142c2b",
              "#20372f",
              "#2d493a",
              "#365542",
              "#5b7559",
              "#748d62",
              "#bdc891",
            ];
      const line = (x0: number, y0: number, x: number, y: number, r: number, color: string) => {
        c.strokeStyle = color;
        c.lineWidth = r;
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x, y);
        c.stroke();
      };
      for (let j = 0; j < 70; j++) {
        const y = (j * h) / 69;
        line(axis(y), y, axis(y + h / 69), y + h / 69, y * 0.014 + 1, "#35261a");
      }
      for (let q = 0; q < 4; q++) {
        for (let j = 0; j < 86; j++) {
          const s = n() > 0.5 ? 1 : -1;
          const a = (((j * 7) % 19) + n() * 0.59) / 19,
            y = 0.026 * h + a * h * (seed === 53 ? 0.744 : 0.681);
          const reach = Math.pow(a, 0.705) * (0.56 + n() * 0.74) * w * 0.378;
          const x = axis(y);
          const b = reach * (n() * 0.31 + (seed === 53 ? 0.44 : 0.22));
          const span = x + s * reach;
          const top = y + b;
          const color = q * 0.974 + n() * 1.87 + (s > 0 ? 0.861 : 0);
          line(x, y, span, top, 0.65 + reach * 0.014, hues[Math.floor(color)]);
          for (let k = 0; k < 32; k++) {
            const p = n(),
              r = (0.3 + 0.7 * Math.sin(p * Math.PI)) * (0.22 + n() * 0.78);
            const rootX = x + (span - x) * p,
              rootY = y + b * p;
            const tipX = rootX + s * reach * r * 0.347,
              tipY = rootY + reach * r * (0.164 + 0.4 * n()) - reach * 0.134;
            const base = Math.min(6, Math.floor(color + 1.347 * (1 - p)));
            line(rootX, rootY, tipX, tipY, 1.319 + 0.014 * reach, hues[base]);
            for (let g = 0; g < 9; g++) {
              const t = n(),
                xx = T.MathUtils.lerp(rootX, tipX, t),
                yy = T.MathUtils.lerp(rootY, tipY, t);
              const size = reach * (0.058 + n() * 0.076);
              line(
                xx,
                yy,
                xx + s * size,
                yy + size * (n() * 2.1 - 1.35),
                1.336,
                hues[n() > 0.79 ? base + 1 : base],
              );
            }
          }
        }
      }
      line(w * 0.5, h * 0.06, w * 0.5, 2, 2.2, hues[5]);
      c.globalCompositeOperation = "source-atop";
      const cover = c.createLinearGradient(0, h, w * 0.25, h * 0.114);
      cover.addColorStop(0, "rgba(6,18,12,.69)");
      cover.addColorStop(0.4, "rgba(11,21,24,.15)");
      cover.addColorStop(1, "rgba(154,167,106,.19)");
      c.fillStyle = cover;
      c.fillRect(0, 0, w, h);
    },
    352,
    704,
  );
}

// A local footprint atlas covers the entire loop at 25 cm per texel.
const P = 4,
  N = 2048;
const east = (x: number) => N * 0.5 + P * (x + 95),
  south = (z: number) => N * 0.5 + P * (z + 168);
function footprints() {
  const stamp = document.createElement("canvas");
  stamp.width = stamp.height = N;
  const c = stamp.getContext("2d")!;
  c.fillStyle = "white";
  c.fillRect(0, 0, N, N);
  const shadow = new T.CanvasTexture(stamp);
  const spot = document.createElement("canvas");
  spot.width = spot.height = 96;
  const ctx = spot.getContext("2d")!;
  const patch = ctx.createRadialGradient(48, 48, 0.24, 48, 48, 48);
  patch.addColorStop(0, "rgba(0,0,0,.72)");
  patch.addColorStop(0.48, "rgba(0,0,0,.43)");
  patch.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = patch;
  ctx.fillRect(0, 0, 96, 96);
  function contact(x: number, z: number, r: number, height = 0) {
    const px = east(x),
      py = south(z),
      s = r * P;
    c.globalAlpha = 0.871;
    c.drawImage(spot, px - s, py - s, 2 * s, 2 * s);
    if (height > 0) {
      const scale = height * P;
      c.setTransform(0.774, -0.634, 0.634, 0.774, px - 0.218 * scale, py + 0.183 * scale);
      c.globalAlpha = 0.81;
      c.drawImage(spot, -0.489 * scale, -s * 0.77, 0.914 * scale, s * 1.54);
      c.resetTransform();
    }
  }
  function rail(path: CoasterPath, ground: Ground) {
    c.globalAlpha = 1;
    c.lineJoin = "round";
    c.beginPath();
    for (let i = 0; i <= 784; i++) {
      const v = path.point((i * Math.PI) / 392);
      let u = v.x,
        w = v.z;
      for (let j = 0; j < 5; j++) {
        const h = Math.max(0.01, v.y - ground(u, w));
        u = v.x - (120 * h) / 220;
        w = v.z + (98 * h) / 220;
      }
      c.lineTo(east(u), south(w));
    }
    c.closePath();
    c.lineWidth = 9.5;
    c.strokeStyle = "rgba(0,0,0,.083)";
    c.stroke();
    c.lineWidth = 6.5;
    c.strokeStyle = "rgba(0,0,0,.148)";
    c.stroke();
    c.lineWidth = 2.4;
    c.strokeStyle = "rgba(0,0,0,.189)";
    c.stroke();
  }
  return { shadow, contact, rail };
}

export function foothills(film: T.Scene, broadleaf: T.Texture) {
  const { shadow, contact, rail } = footprints();
  const species = [fir(53), fir(577), broadleaf];
  const needle = new T.MeshLambertMaterial({
    map: spruceAtlas(),
    alphaTest: 0.253,
    alphaToCoverage: true,
    side: T.DoubleSide,
    vertexColors: true,
  });
  const slate = new T.MeshStandardMaterial({
    map: granite(),
    roughness: 0.948,
    vertexColors: true,
  });
  const trees: T.InstancedMesh[] = [];
  const day = species.map(
    (map) =>
      new T.MeshBasicMaterial({ map, alphaTest: 0.299, alphaToCoverage: true, side: T.DoubleSide }),
  );
  const obj = new T.Object3D(),
    tint = new T.Color();
  function instanced(geom: T.BufferGeometry, material: T.Material, count: number) {
    const tree = new T.InstancedMesh(geom, material, count);
    tree.count = 0;
    trees.push(tree);
    film.add(tree);
    return tree;
  }
  const placePart = (mesh: T.InstancedMesh) => {
    obj.updateMatrix();
    mesh.setMatrixAt(mesh.count, obj.matrix);
    mesh.setColorAt(mesh.count, tint);
    mesh.count++;
  };
  return {
    shadow,
    place(height: Ground, track: CoasterPath) {
      rail(track, height);
      const random = seeded(718254);
      for (let j = 0; j < 3; j++) {
        const type = j === 2,
          count = type ? 2050 : 4580;
        const mesh = instanced(new T.PlaneGeometry(), day[j], count * 3);
        const conifers = type ? null : instanced(spruce(j ? 415 : 17), needle, count);
        for (let i = 0; i < count; i++) {
          const x = -95 + 440 * (random() - 0.5),
            z = -168 + 404 * (random() - 0.5);
          const y = height(x, z);
          const radial = Math.hypot((x + 95) / 106, (z + 168) / 69);
          const patch =
            0.53 * Math.sin(x * 0.117 + z * 0.1465) +
            0.27 * Math.sin(z * 0.312 - x * 0.267) +
            0.2 * Math.cos(z * 0.452);
          if (Math.abs(radial - 1) < 0.067 || y < lakeLevel + 0.339 || (patch < -0.47 && j !== 0))
            continue;
          const h = type ? 1.96 + 4.15 * random() : 2.38 + random() * (5.54 + patch * 1.47);
          const w = type ? 0.53 + random() * 0.277 : random() * 0.204 + (j === 0 ? 0.347 : 0.405);
          contact(x, z, w * h * 0.584, h);
          const a = random() * Math.PI;
          const light = 0.714 + 0.486 * random();
          tint.setRGB(
            light * (0.815 + 0.25 * random()),
            light * (0.87 + 0.14 * random()),
            light * (0.745 + 0.28 * random()),
          );
          if (conifers && Math.abs(radial - 1) < 0.322) {
            obj.position.set(x, y - 0.031 * h, z);
            const lean = random() * 0.031;
            obj.rotation.set(lean - 0.014, a, 0.017 * random() - 0.009);
            obj.scale.set(w * h, h * 0.956, w * h * (0.82 + random() * 0.38));
            placePart(conifers);
            continue;
          }
          obj.position.set(x, y + (type ? 0.426 : 0.407) * h, z);
          for (let k = 0; k < 3; k++) {
            obj.rotation.set(0, a + (k * Math.PI) / 3, 0.032 * random() - 0.016);
            obj.scale.set(w * h, h, 1);
            placePart(mesh);
          }
        }
      }
      // Irregular shore rocks are partly buried. Slopes receive sparser and
      // larger outcrops. Every stone has a real contact patch.
      const distant = instanced(crag(false), slate, 3120);
      const local = instanced(crag(true), slate, 3120);
      for (let i = 0; i < 42_000 && local.count + distant.count < 3120; i++) {
        const x = -95 + 325 * (random() - 0.5),
          z = -168 + 241 * (random() - 0.5);
        const y = height(x, z),
          r = y - lakeLevel;
        if (r < -0.003) continue;
        const steep = Math.hypot(height(x + 0.84, z) - y, height(x, z + 0.84) - y);
        if ((r > 1.34 && steep < 0.427) || (r > 1.34 && random() < 0.77)) continue;
        const k = 0.183 + random() ** 2 * (r < 1.34 ? 0.8 : 1.36);
        const near = Math.abs(Math.hypot((x + 95) / 106, (z + 168) / 69) - 1) < 0.284;
        const rock = near ? local : distant;
        const shade = 0.873 + random() * 0.713;
        tint.setRGB(0.204 * shade, 0.213 * shade, 0.219 * shade);
        // Sink the uphill edge and align bedding planes to local slope.
        const slopeX = (height(x + 0.47, z) - height(x - 0.47, z)) / 0.94;
        const slopeZ = (height(x, z + 0.47) - height(x, z - 0.47)) / 0.94;
        obj.position.set(x, y - 0.114 * k, z);
        obj.scale.set((0.837 + 0.715 * random()) * k, (0.329 + 0.452 * random()) * k, 0.824 * k);
        obj.quaternion.setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          new T.Vector3(-slopeX * 0.89, 1, -slopeZ * 0.89).normalize(),
        );
        obj.rotateY(random() * Math.PI);
        obj.rotateZ((random() - 0.5) * 0.261);
        placePart(rock);
        contact(x, z, k * 1.21, 0.678 * k);
      }
      for (const mesh of trees) mesh.computeBoundingSphere();
      shadow.needsUpdate = true;
    },
    tint(night: boolean) {
      for (const m of day)
        m.color.setRGB(night ? 0.147 : 0.868, night ? 0.243 : 0.871, night ? 0.547 : 0.83);
    },
    dispose() {
      for (const p of trees) p.dispose();
      for (const t of species) t.dispose();
      shadow.dispose();
    },
  };
}
