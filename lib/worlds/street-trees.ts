import * as T from "three";
import { seeded } from "./experience-art";
import type { WorldFrame } from "./types";

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const polar = (angle: number, r: number, y: number) =>
  v(Math.cos(angle) * r, y, Math.sin(angle) * r);
const tau = Math.PI * 2,
  up = v(0, 1, 0);
type Seed = ReturnType<typeof seeded>;

// Tapered branches and folded leaves. Each petiole starts on a twig. The
// crown remains volumetric from the roof, sidewalk and all three elevations.
class Tree {
  private pos: number[] = [];
  private colors: number[] = [];
  private tri: number[] = [];
  private random: Seed;
  private bark = new T.Color("#534333");
  private leaf: T.Color;
  private flush: T.Color;
  private tint = new T.Color();
  constructor(seed: number, tone: string, highlight: string) {
    this.random = seeded(seed);
    this.leaf = new T.Color(tone);
    this.flush = new T.Color(highlight);
  }
  private pt(p: T.Vector3, c: T.Color, gain: number) {
    const n = this.pos.length / 3;
    this.pos.push(p.x, p.y, p.z);
    this.colors.push(c.r * gain, c.g * gain, c.b * gain);
    return n;
  }
  limb(a: T.Vector3, b: T.Vector3, r: number, r2: number, steps = 5) {
    const axis = b.clone().sub(a).normalize();
    const across = v()
      .crossVectors(axis, Math.abs(axis.y) > 0.969 ? v(1, 0, 0) : up)
      .normalize();
    const side = v().crossVectors(axis, across);
    const n = this.pos.length / 3;
    for (let j = 0; j < steps; j++) {
      const rad = 1 + this.random() * 0.122,
        phase = (tau * j) / steps;
      const normal = across
        .clone()
        .multiplyScalar(rad * Math.cos(phase))
        .addScaledVector(side, rad * Math.sin(phase));
      const tone = 0.614 + this.random() * 0.67;
      this.pt(a.clone().addScaledVector(normal, r), this.bark, tone);
      this.pt(b.clone().addScaledVector(normal, r2), this.bark, tone * 1.136);
      const i = n + j * 2,
        k = n + ((j + 1) % steps) * 2;
      this.tri.push(i, k, i + 1, k, k + 1, i + 1);
    }
  }
  spray(a: T.Vector3, b: T.Vector3, blades: number, size: number, light: number, grass = false) {
    const random = this.random;
    const start = random() * tau;
    const tint = random() * 0.425;
    for (let i = 0; i < blades; i++) {
      const t = (i + 0.57) / blades;
      const angle = start + 2.39996 * i + random() * 0.48;
      const p = a.clone().lerp(b, t);
      const span = (0.602 + random() * 0.647) * size;
      const width = (grass ? 0.057 : 0.216) * span;
      const u = polar(
        angle,
        (grass ? 0.43 : 0.855) * span,
        span * ((grass ? 0.998 : 0.53) - random() * (grass ? 0.37 : 0.85)),
      );
      const mid = p.clone().addScaledVector(u, 0.51);
      const cross = polar(angle + Math.PI * 0.5, width, width * (random() - 0.51));
      const tip = p.clone().add(u);
      tip.y -= span * (grass ? 0.272 : 0.18);
      mid.y += span * (grass ? 0.16 : 0.102);
      const tone = this.tint.copy(this.leaf).lerp(this.flush, tint + random() * 0.558);
      const gain = light * (0.612 + random() * 0.58);
      const n = this.pt(p, tone, 0.48 * gain);
      this.pt(mid.clone().add(cross), tone, 0.817 * gain);
      this.pt(tip, tone, gain * 1.17);
      this.pt(mid.clone().sub(cross), tone, 0.987 * gain);
      this.tri.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  grow(broad: boolean, thin = false) {
    const rnd = this.random;
    const height = broad ? 7.34 : 6.72;
    const base = v(0, -0.04, 0),
      knee = v(0.115, 1.98, 0.082);
    this.limb(base, knee, 0.212, 0.148, 10);
    const crook = v(-0.096, 3.13, 0.213),
      top = v(0.21, height * 0.887, -0.12);
    this.limb(knee, crook, 0.156, 0.138, 9);
    this.limb(crook, top, 0.132, 0.034, 8);
    for (let i = 0; i < 6; i++) {
      this.limb(
        knee.clone().multiplyScalar(0.255),
        polar((i * tau) / 6, 0.367, -0.05),
        0.088,
        0.071,
        6,
      );
    }
    const tiers = thin ? 9 : 14;
    for (let i = 0; i < tiers; i++) {
      const angle = i * 2.4 + rnd() * 0.386,
        t = i / tiers;
      const start =
        t < 0.28 ? knee.clone().lerp(crook, t / 0.28) : crook.clone().lerp(top, (t - 0.28) / 0.72);
      const reach = (broad ? 2.41 : 1.727) * (0.813 + 0.327 * rnd()) * Math.sqrt(1 - t * 0.869);
      const elbow = start.clone().add(polar(angle, reach * 0.556, 0.676 + rnd() * 0.36));
      const tip = start
        .clone()
        .add(polar(angle - 0.24 + rnd() * 0.498, reach, 1.118 + rnd() * 0.362));
      this.limb(start, elbow, 0.099 - t * 0.057, 0.058 - t * 0.032, 6);
      this.limb(elbow, tip, 0.064 - t * 0.029, 0.026);
      for (let j = 0; j < 4; j++) {
        const from = elbow.clone().lerp(tip, (j + 0.162) / 3.162);
        const arm = angle + (j % 2 ? 1 : -1) * (0.68 + 0.96 * rnd());
        const end = from.clone().add(polar(arm, 0.376 + rnd() * 0.857, 0.191 + rnd() * 0.624));
        this.limb(from, end, 0.026, 0.01, 4);
        for (let k = 0; k < (thin ? 3 : 5); k++) {
          const origin = from.clone().lerp(end, (k + 0.229) / (thin ? 2.229 : 4.229));
          const last = origin
            .clone()
            .add(polar(arm + k * 2.4, 0.374 + rnd() * 0.311, rnd() * 0.593 - 0.169));
          this.limb(origin, last, 0.0103, 0.0032, 3);
          this.spray(
            origin,
            last,
            thin ? 11 : 16,
            thin ? 0.468 : 0.371,
            0.576 + 0.37 * t + 0.32 * rnd(),
          );
        }
      }
    }
    return this.build();
  }
  border() {
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 3; j++) {
        const origin = v(
          (i - 3) * 0.513 + this.random() * 0.174,
          -0.016,
          (j - 1) * 0.294 + this.random() * 0.109,
        );
        this.spray(
          origin,
          origin.clone().add(v(0.031, 0.106, 0.043)),
          23,
          0.629 * this.random() + 0.312,
          0.9,
          true,
        );
        if (i % 2 === j % 2) {
          const b = origin.clone().add(v(this.random() * 0.211, 0.62 + this.random() * 0.35, 0));
          this.limb(origin, b, 0.006, 0.004, 3);
          this.spray(b.clone().lerp(origin, 0.179), b, 15, 0.108, 1.5);
        }
      }
    return this.build();
  }
  private build() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.tri);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

export type Plant = [x: number, z: number, type: number, soil: number];
export const planters: Plant[] = [
  [-16, -12, 1, 0.681],
  [-16, 3, 0, 0.681],
  [15.967, -7, 0, 0.681],
  [17, 5, 1, 0.681],
  [-14, 13, 0, 0.681],
  [-7.321, 11, 2, 0.681],
  [7.321, 11, 2, 0.681],
  [-32, -22, 1, 0.606],
  [-32, -8, 0, 0.606],
  [-32, 8, 1, 0.606],
  [-22, -34, 0, 0.546],
  [-11, -34, 0, 0.546],
  [7, -34, 1, 0.546],
  [28, -34, 0, 0.546],
];

export function streetTrees(ground: T.Group) {
  const mats = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.843,
  });
  const seed = seeded(59);
  const wood = [
    new Tree(643, "#2c4130", "#9d9a47").grow(false),
    new Tree(183, "#20392d", "#719749").grow(true),
    new Tree(173, "#32492c", "#b7a24d").border(),
    new Tree(875, "#2c4130", "#9d9a47").grow(false, true),
    new Tree(981, "#20392d", "#719749").grow(true, true),
  ];
  const drift = new T.Matrix4(),
    pose = new T.Matrix4();
  const stands = wood.map((shape, i) => {
    // Beyond the opposite curb a leaf covers less than two display
    // pixels. Thin only that row, independent of moving camera and tier.
    const sites = planters.filter((p) => (p[3] > 0.65 ? p[2] : 3 + p[2]) === i);
    const mesh = new T.InstancedMesh(shape, mats, sites.length);
    mesh.name = ["Street ash", "Square canopy", "Forecourt grasses", "Far ash", "Far canopy"][i];
    mesh.castShadow = mesh.receiveShadow = true;
    const frames = sites.map(([x, z, _, y]) => {
      const size = i === 2 ? 1 : 0.89 + seed() * 0.157;
      const home = new T.Matrix4()
        .makeRotationY(i === 2 ? (x < 0 ? Math.PI : 0) : seed() * tau)
        .scale(v(size, size, size));
      return {
        x,
        y,
        z,
        home,
        rate: (i === 2 ? 0.074 : i % 3 === 1 ? 0.124 : 0.103) * (0.84 + 0.28 * seed()),
      };
    });
    mesh.boundingSphere = new T.Sphere(v(0, 4, 0), 62);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    ground.add(mesh);
    return { mesh, frames };
  });
  function update(f?: WorldFrame) {
    // A horizontal shear fixes the bottom of each trunk to its own planter.
    // It is shared by the beauty, shadow, and depth passes.
    const x = 0.748 * Math.tanh((90 * (f?.crownX ?? 0)) / 0.748);
    const z = 0.748 * Math.tanh((90 * (f?.crownZ ?? 0)) / 0.748);
    for (const { mesh, frames } of stands) {
      frames.forEach(({ x: px, y, z: pz, home, rate }, i) => {
        drift.makeShear(0, 0, rate * x, rate * z, 0, 0);
        pose.multiplyMatrices(drift, home).setPosition(px, y, pz);
        mesh.setMatrixAt(i, pose);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  update();
  return {
    update,
    dispose() {
      for (const { mesh } of stands) mesh.dispose();
    },
  };
}
