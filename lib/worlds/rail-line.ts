import * as T from "three";
import { verge } from "./rail-verge";
import { repeated } from "./rail-section";
import {
  batch,
  box,
  finishTexture,
  glow,
  group,
  mat,
  mesh,
  placard,
  seeded,
  tex,
  tube,
} from "./experience-art";
import { glowStamp, halo } from "./shot";
import type { WorldFrame } from "./types";

type Curve = (s: number) => number;
type Strip = (left: number, right: number, y1: number, y2: number, m: T.Material) => void;
const mod = T.MathUtils.euclideanModulo;
function surfacePanels() {
  const stone = tex(
    (c, w, h) => {
      const noise = seeded(6577);
      c.fillStyle = "#8795a1";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 8100; i++) {
        const q = noise() > 0.39;
        c.fillStyle = q ? "rgba(12,17,25,.037)" : "rgba(250,240,229,.071)";
        c.fillRect(noise() * w, noise() * h, 1 + noise() ** 4 * 19, 1 + noise() ** 4 * 6);
      }
      for (let i = 0; i < 2; i++) {
        c.fillStyle = "#344554";
        c.fillRect(0, i * h * 0.5, w, 4);
        c.fillStyle = "#667782";
        c.fillRect(0, i * h * 0.5 + 4, w, 3);
        c.fillStyle = "#c6bfb2";
        c.fillRect(0, i * h * 0.5 + 6, w, 2);
      }
    },
    512,
    512,
  );
  stone.wrapS = stone.wrapT = T.RepeatWrapping;
  stone.repeat.set(0.74, 0.316);
  return new T.MeshStandardMaterial({
    map: stone,
    roughness: 0.693,
    metalness: 0.184,
    side: T.DoubleSide,
  });
}
export function railLine(
  scene: T.Scene,
  loader: T.TextureLoader,
  strip: Strip,
  key: T.DirectionalLight,
  sky: T.HemisphereLight,
  grit: T.Texture,
) {
  const tunnel = group(scene),
    valley = group(scene);
  const iron = mat(0x414d52, 0.62, 0.45),
    concrete = mat(0x535754, 0.26, 0.752),
    plastic = mat(0x192631, 0.23, 0.38),
    orange = mat(0xb17c45, 0.55, 0.42);
  const white = glow(0xd3efff, 3.26),
    amber = glow(0xff9117, 1.885),
    red = glow(0xff4024, 2.41),
    green = glow(0x38ffb1, 1.836);
  const block = surfacePanels();
  const pads = verge(valley);
  const rr = seeded(41851);
  const stamp = glowStamp();
  // Each wall strip uses the master track's positions. The joints stay
  // perpendicular to the same centreline as the wheels.
  const material = mat(0x39424b, 0.64, 0.48);
  material.side = T.DoubleSide;
  // Share the pending decode / source with the track. This UV frame is
  // stationary in the tunnel, while the exposed ballast scrolls with distance.
  const top = grit.clone();
  const leaf = new T.MeshStandardMaterial({ map: top, color: 0x706d68, roughness: 0.811 });
  leaf.side = T.DoubleSide;
  const dark = mat(0x20292e, 0.56, 0.45);
  dark.side = T.DoubleSide;
  const kerb = mat(0xce9534, 0.35, 0.46);
  kerb.side = T.DoubleSide;
  const lumen = glow(0x6daab1, 0.864);
  lumen.side = T.DoubleSide;
  const walkway = mat(0x66707a, 0.31, 0.82);
  walkway.side = T.DoubleSide;
  for (const side of [-1, 1]) {
    strip(side * 2.363, side * 3.934, 0.035, 0.049, leaf);
    strip(side * 3.93, side * 4.056, 0.061, 0.188, concrete);
    strip(side * 4.056, side * 4.178, 0.188, 0.188, concrete);
    strip(side * 4.178, side * 4.392, 0.188, -0.013, concrete);
    strip(side * 3.882, side * 4.011, 0.263, 0.961, walkway);
    strip(side * 4.011, side * 5.43, 0.961, 0.961, walkway);
    strip(side * 3.879, side * 3.986, 0.969, 0.972, kerb);
    strip(side * 5.357, side * 5.357, -0.07, 3.42, block);
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * i) / 28,
        b = (Math.PI * (i + 1)) / 28;
      strip(
        side * 5.357 * Math.cos(a),
        side * 5.357 * Math.cos(b),
        3.42 + 4.748 * Math.sin(a),
        3.42 + 4.748 * Math.sin(b),
        block,
      );
    }
    for (const y of [1.45, 1.571, 1.683, 3.263, 3.395, 4.221, 4.352]) {
      const x = y > 4 ? 5.045 : 5.139;
      strip(
        side * x,
        side * x,
        y - 0.048,
        y + 0.048,
        y === 3.263 ? lumen : y > 4 ? material : dark,
      );
      strip(side * x, side * (x + 0.069), y + 0.048, y + 0.097, material);
    }
  }
  for (const m of [orange, concrete]) m.side = T.DoubleSide;
  const arch = group(scene);
  for (const side of [-1, 1]) {
    box(arch, iron, [0.194, 2.371, 0.136], [side * 5.215, 2.182, 0]);
    box(arch, concrete, [0.166, 1.509, 0.401], [side * 5.129, 2.267, 0.594], 0.062);
    box(arch, plastic, [0.178, 0.84, 0.319], [side * 5.079, 2.321, 0.594]);
    box(arch, amber, [0.184, 0.191, 0.328], [side * 5.07, 2.638, 0.594]);
    box(arch, iron, [0.671, 0.24, 1.861], [side * 4.463, 5.814, 0]).rotation.z = -0.621 * side;
    box(arch, white, [0.471, 0.258, 1.618], [side * 4.415, 5.742, 0]).rotation.z = -0.621 * side;
    box(arch, plastic, [0.211, 0.351, 0.132], [side * 4.901, 4.104, 0]);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 20,
        b = ((i + 1) * Math.PI) / 20;
      tube(
        arch,
        iron,
        [5.313 * side * Math.cos(a), 3.42 + Math.sin(a) * 4.695, 0],
        [5.313 * side * Math.cos(b), 3.42 + Math.sin(b) * 4.695, 0],
        0.111,
        8,
      );
    }
    box(arch, iron, [0.116, 0.072, 1.98], [side * 3.928, 0.83, -0.927]);
    box(arch, amber, [0.106, 0.071, 0.38], [side * 3.917, 0.747, -1.18]);
    box(arch, iron, [0.327, 0.103, 0.147], [side * 4.651, 5.156, 0.08]);
  }
  batch(arch, true);
  const arches = repeated(tunnel, arch, 23);
  const undergroundLights = [-1, 1].map((s, i) => {
    const lamp = new T.PointLight(i ? 0xffd692 : 0x99c7ff, 17, 15.1, 1.68);
    tunnel.add(lamp);
    return { s, lamp };
  });
  const headlights = new T.SpotLight(0xfff2c6, 49.7, 66, 0.472, 0.777, 1.32);
  headlights.position.set(0, 2.19, 8.148);
  headlights.target.position.set(0, 0.42, 22);
  tunnel.add(headlights, headlights.target);
  const fence = group(valley);
  for (let i = 0; i < 4; i++) {
    const z = i * 3;
    box(fence, concrete, [0.193, 0.438, 0.228], [0, 0.159, z]);
    box(fence, iron, [0.078, 0.881, 0.067], [0, 0.665, z]);
  }
  for (const y of [0.493, 0.961]) box(fence, iron, [0.034, 0.039, 12.031], [0, y, 5.991]);
  box(fence, orange, [0.136, 0.125, 0.125], [0, 1.13, 0]);
  batch(fence, true);
  const barriers = repeated(valley, fence, 16);
  const dist = group(valley);
  // Wooded foothills behind the closer moving field. Vary the profile and
  // lower the near foothill contrast relative to the foreground trees.
  for (let layer = 0; layer < 4; layer++) {
    const r = 148 + layer * 23;
    const pos: number[] = [],
      idx: number[] = [];
    for (let i = 0; i <= 480; i++) {
      const a = (Math.PI * i) / 240;
      const x = r * Math.cos(a),
        z = r * Math.sin(a);
      const h =
        7 +
        layer * 6.9 +
        rr() ** 2 * 2.216 +
        3.7 * Math.sin(11 * a + layer) +
        5.67 * Math.cos(6 * a + 0.49 * layer) +
        3.39 * Math.sin(3 * a + layer * 1.491);
      pos.push(x, -2, z, x, h, z);
      const j = i * 2;
      if (i < 480) idx.push(j, j + 1, j + 3, j, j + 3, j + 2);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const tint = new T.Color([0x627765, 0x728472, 0x798688, 0x8594a1][layer]);
    const colors = [];
    for (let i = 0; i < pos.length; i += 6) {
      colors.push(0.75, 0.832, 0.899);
      const weight = Math.min(1, Math.max(0, (pos[i + 4] - 3) / 15));
      const top = tint
        .clone()
        .lerp(new T.Color(0xc1ccd0), 0.19 + 0.189 * layer + 0.06 * (1 - weight));
      colors.push(top.r, top.g, top.b);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    const m = new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide });
    const o = mesh(dist, g, m);
    o.castShadow = o.receiveShadow = false;
  }
  const ballast = mat(0x746857, 0.46, 0.628);
  const signalPrototype = group(scene);
  tube(signalPrototype, concrete, [0, 0, 0], [0, 0.52, 0], 0.31, 8);
  tube(signalPrototype, iron, [0, 0.36, 0], [0, 4.589, 0], 0.13, 12);
  box(signalPrototype, plastic, [0.548, 1.661, 0.309], [0, 3.971, 0], 0.145);
  for (let i = 0; i < 3; i++) {
    const h = 3.478 + i * 0.495;
    tube(signalPrototype, iron, [0, h, -0.126], [0, h, -0.223], 0.194, 19);
    tube(
      signalPrototype,
      i === 2 ? green : i ? ballast : plastic,
      [0, h, -0.223],
      [0, h, -0.247],
      0.149,
      19,
    );
    tube(signalPrototype, iron, [0, h, 0.126], [0, h, 0.223], 0.194, 19);
    tube(signalPrototype, i ? plastic : red, [0, h, 0.223], [0, h, 0.247], 0.149, 19);
  }
  for (let i = 0; i < 13; i++)
    box(signalPrototype, iron, [0.417, 0.049, 0.037], [0.223, 0.531 + i * 0.204, 0.144]);
  box(signalPrototype, concrete, [0.499, 0.63, 0.154], [0, 2.036, 0]);
  placard(signalPrototype, "06", [0, 2.062, 0.081], 0.479, 0.329, "#33393b", "#dadfc9");
  batch(signalPrototype, true);
  const signals = [signalPrototype, signalPrototype.clone(), signalPrototype.clone()];
  const glows = signals.map((p) => {
    scene.add(p);
    const rear = halo(p, stamp, 0xff390e, [0, 3.478, 0.291], 1.37, 1.62);
    const front = halo(p, stamp, 0x21ffa4, [0, 4.469, -0.28], 1.68, 1.652);
    return { rear, front };
  });
  const shrubs = finishTexture(loader.load("/worlds/seismic/shrub_02.webp"));
  const leaves = new T.MeshBasicMaterial({
    map: shrubs,
    alphaTest: 0.32,
    color: 0xc1c599,
    side: T.DoubleSide,
    alphaToCoverage: true,
  });
  const scatter = new T.InstancedMesh(new T.PlaneGeometry(), leaves, 928);
  scatter.frustumCulled = false;
  valley.add(scatter);
  const instances = Array.from({ length: scatter.count }, (_, i) => ({
    z: rr() * 202 - 111,
    x: (i % 2 ? -1 : 1) * (5.779 + rr() ** 2 * 21.48),
    y: rr() ** 1.39 * 1.966 + 0.42,
    angle: rr() * Math.PI,
  }));
  for (let i = 0; i < instances.length; i++)
    scatter.setColorAt(
      i,
      new T.Color().setHSL(0.154 + rr() * 0.103, 0.113 + rr() * 0.21, 0.733 + rr() * 0.215),
    );
  const obj = new T.Object3D();
  const railclips = new T.InstancedMesh(new T.BoxGeometry(0.338, 0.026, 0.228), iron, 374);
  railclips.frustumCulled = false;
  railclips.receiveShadow = true;
  scene.add(railclips);
  // Each spring clip overlaps the rail foot and hooks into its baseplate.
  const clip = group(scene);
  box(clip, orange, [0.087, 0.021, 0.088], [0.092, 0.422, 0]).rotation.z = -0.135;
  tube(clip, iron, [0.111, 0.399, 0], [0.111, 0.449, 0], 0.023, 6);
  tube(clip, iron, [0.111, 0.445, 0], [0.111, 0.457, 0], 0.013, 7);
  batch(clip, true);
  const fasten = repeated(scene, clip, 748);
  const fog = scene.fog as T.FogExp2;
  const sunDay = new T.Vector3(-15.34, 16.95, 10.291);
  let lastNight: boolean | undefined;
  return {
    update(
      f: WorldFrame,
      loc: Curve,
      angle: Curve,
      night: boolean,
      tier: number,
      closeup: boolean,
    ) {
      if (lastNight !== night) {
        lastNight = night;
        for (const m of [walkway, block, lumen, dark, material, kerb]) m.visible = night;
        valley.visible = !night;
        tunnel.visible = night;
        for (const s of signals) s.visible = !night;
        fog.color.setHex(night ? 0x14202b : 0xc6d5e0);
        fog.density = night ? 0.0246 : 0.0123;
        scene.environmentIntensity = night ? 0.386 : 0.973;
        scene.backgroundIntensity = night ? 0.009 : 1.021;
        key.color.setHex(night ? 0xa8d3ff : 0xffe5c1);
        sky.color.setHex(night ? 0x80aaee : 0xdae6fb);
        sky.groundColor.setHex(night ? 0x374559 : 0xa2895e);
        sky.intensity = night ? 0.483 : 1.353;
        key.castShadow = !night;
      }
      const d = f.distance;
      if (night) {
        key.position.set(-3.381, 9.72, 3.427);
        key.intensity = 0.857 + 0.169 * Math.sin(d * 0.704);
        for (let i = 0; i < arches.count; i++) {
          const z = (i - 12) * 8.92 - mod(d, 8.92);
          arches.place(i, loc(z), 0, z, angle(z));
        }
        arches.upload();
        for (const { s, lamp } of undergroundLights) {
          const z = 8.92 * s * 0.573;
          lamp.position.set(3.871 * s, 5.535, z);
          lamp.intensity = (39.124 + 19.33 * Math.cos(0.704 * (z + d))) * (tier === 0 ? 0.55 : 1);
        }
        headlights.target.position.x = loc(22);
        for (const m of signals) m.visible = false;
      } else {
        key.position.copy(sunDay).applyAxisAngle(T.Object3D.DEFAULT_UP, -f.heading);
        pads(f.t, d, tier);
        key.intensity = 3.683;
        dist.rotation.y = -f.heading;
        for (let i = 0; i < barriers.count; i++) {
          const z = (i - 9) * 12 - mod(d, 12);
          barriers.place(i, loc(z) - 4.363, 0.011, z, angle(z + 6));
        }
        barriers.upload();
        for (const [i, p] of signals.entries()) {
          const z = (i - 1) * 73 + 37 - mod(d, 73);
          p.visible = z > -114 && z < 102;
          p.position.set(loc(z) - 2.954, 0, z);
          p.rotation.y = angle(z);
        }
        scatter.count = tier === 0 ? 386 : instances.length;
        for (let i = 0; i < scatter.count; i++) {
          const a = instances[i],
            s = mod(a.z - d + 111, 202) - 111;
          obj.position.set(a.x + loc(s), a.y * 0.361 - 0.073, s);
          obj.rotation.set(0, a.angle, 0);
          obj.scale.set(a.y * 1.527, a.y, 1);
          obj.updateMatrix();
          scatter.setMatrixAt(i, obj.matrix);
        }
        scatter.instanceMatrix.needsUpdate = true;
      }
      railclips.count = closeup ? 66 : tier > 0 ? 204 : 136;
      obj.scale.setScalar(1);
      for (let i = 0; i < railclips.count; i++) {
        const station =
          (Math.floor(i / 2) - Math.floor(railclips.count / 4)) * 0.72 - mod(d, 0.72) - 0.08;
        const heading = angle(station),
          offset = i % 2 ? 0.76 : -0.76;
        const x = loc(station) + Math.cos(heading) * offset,
          z = station - Math.sin(heading) * offset;
        obj.position.set(x, 0.387, z);
        obj.rotation.set(0, heading, 0);
        obj.updateMatrix();
        railclips.setMatrixAt(i, obj.matrix);
        fasten.place(i * 2, x, 0, z, heading);
        fasten.place(i * 2 + 1, x, 0, z, heading + Math.PI);
      }
      fasten.upload(railclips.count * 2);
      railclips.instanceMatrix.needsUpdate = true;
    },
    face(eye: T.Vector3) {
      for (const [i, signal] of signals.entries()) {
        const a = signal.rotation.y;
        const z =
          Math.sin(a) * (eye.x - signal.position.x) + Math.cos(a) * (eye.z - signal.position.z);
        const glow = glows[i];
        glow.rear.visible = z > 0;
        glow.front.visible = z < 0;
        glow.front.material.opacity = glow.rear.material.opacity =
          1.51 * T.MathUtils.smoothstep(Math.abs(z), 0, 4);
      }
    },
    dispose() {
      arches.dispose();
      barriers.dispose();
      stamp.dispose();
      railclips.dispose();
      fasten.dispose();
      scatter.dispose();
    },
  };
}
