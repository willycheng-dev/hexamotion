import { onTape } from "./measure-feed";
import * as T from "three";
import {
  batch,
  box,
  group,
  mat,
  glow,
  mesh,
  instrumentTexture,
  tube,
  ring,
  tex,
  type XYZ,
} from "./experience-art";
import { members, braceBase, braceHead, braceSize, braceStress, shownX } from "./seismic-model";
import { deckSurface } from "./office-fixtures";
import { interior } from "./seismic-office";
import { frame, portrait, halo, glowStamp } from "./shot";
import type { WorldFrame, ViewOptions, Optics } from "./types";

const cool = new T.Color(0x42d7c7),
  warm = new T.Color(0xffb54e),
  hot = new T.Color(0xff4d2e);
const relaxed = new T.Color(0x8197ac),
  tension = new T.Color(0xff7727),
  compression = new T.Color(0x27b8ff);
function tintBrace(paint: T.MeshStandardMaterial, sigma: number) {
  const value = Math.abs(sigma);
  const gain = value / (value + 29);
  paint.color.copy(relaxed).lerp(sigma < 0 ? compression : tension, Math.min(1, 1.38 * gain));
  paint.emissive.copy(paint.color);
  paint.emissiveIntensity = 0.174 + 1.12 * gain;
}
const steel = () => mat(0x43515c, 0.68, 0.388);
function brace(o: T.Group, paint: T.Material, a: XYZ, b: XYZ, w: number) {
  const v = new T.Vector3(...a),
    end = new T.Vector3(...b);
  const axis = end.clone().sub(v);
  const part = box(o, paint, [w, axis.length(), w], v.lerp(end, 0.5).toArray());
  part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
}
function frameAt(story: T.Group, k: number, height: number) {
  const g = group(story, 0, -height, 0);
  const girder = steel(),
    core = mat(0x203344, 0.41, 0.61),
    concrete = mat("#7a8491", 0.09, 0.63);
  const paint = glow(0x47daca, 0.61);
  const rising = glow(0x778ea9, 0.3),
    falling = glow(0x778ea9, 0.3);
  rising.name = "L" + (k + 1) + " /";
  falling.name = "L" + (k + 1) + " \\";
  const upper = k >= 6,
    cx = upper ? -1.5 : 0,
    cz = upper ? -0.9 : 0;
  const { width: w, depth: d, span } = members[k];
  const x0 = cx - w * 0.5 + 0.17,
    x1 = cx + w * 0.5 - 0.17,
    z0 = cz - d * 0.5 + 0.17,
    z1 = cz + d * 0.5 - 0.17;
  box(g, core, [w, 0.16, d], [cx, 0.094, cz]);
  box(g, concrete, [w - 0.34, 0.046, d - 0.37], [cx, 0.189, cz]);
  box(g, girder, [3.83, height, 4.46], [cx - 0.73, height * 0.5, cz - 1.35]);
  for (const side of [-1, 1]) {
    const z = side > 0 ? z1 : z0,
      x = side > 0 ? x1 : x0;
    for (const y of [0.216, height - 0.164]) {
      box(g, girder, [w, 0.185, 0.199], [cx, y, z]);
      box(g, girder, [0.199, 0.185, d], [x, y, cz]);
    }
    for (let j = 0; j <= 4; j++) {
      const xx = T.MathUtils.lerp(x0, x1, j / 4);
      box(g, girder, [0.087, height, 0.203], [xx, height / 2, z]);
      for (const dx of [-0.105, 0.105])
        box(g, paint, [0.051, height, 0.236], [xx + dx, height / 2, z]);
      if (j < 4 && j % 3 === 0) {
        const right = xx + span;
        // Separate crossing planes and bolt the ends into gusset plates.
        const zA = z + side * 0.058,
          zB = z - side * 0.058;
        brace(g, rising, [xx, braceBase, zA], [right, height - braceHead, zA], braceSize);
        brace(g, falling, [right, braceBase, zB], [xx, height - braceHead, zB], braceSize);
        for (const [xEnd, dir] of [
          [xx, 1],
          [right, -1],
        ]) {
          for (const [yEnd, dy] of [
            [braceBase, 1],
            [height - braceHead, -1],
          ]) {
            box(
              g,
              girder,
              [0.407, 0.251, 0.037],
              [xEnd + 0.085 * dir, yEnd + 0.038 * dy, z + 0.136 * side],
            );
            for (const dx of [0.014, 0.176]) {
              const peg: XYZ = [xEnd + dx * dir, yEnd + dx * 0.54 * dy, z + side * 0.15];
              tube(g, concrete, peg, [peg[0], peg[1], z + side * 0.183], 0.034, 6);
            }
          }
        }
      }
    }
    for (let j = 0; j < 3; j++) {
      const zz = T.MathUtils.lerp(z0, z1, j / 3);
      if (j) box(g, paint, [0.184, height, 0.179], [x, height / 2, zz]);
      if (j === 1) {
        const right = zz + (z1 - z0) / 3;
        brace(g, paint, [x, 0.25, zz], [x, height - 0.16, right], 0.148);
        brace(g, paint, [x, 0.25, right], [x, height - 0.16, zz], 0.148);
      }
    }
    for (let i = 0; i < 2; i++)
      box(g, girder, [0.28, height, 0.253], [cx + side * 2.996, height * 0.5, cz - 2 + 5 * i]);
  }
  batch(g);
  g.name = "L" + (k + 1) + " · storey response";
  g.children.forEach((o) => {
    o.castShadow = false;
  });
  return { g, paint, rising, falling };
}
export function responseFrame(
  scene: T.Scene,
  ground: T.Group,
  floors: T.Group[],
  camera: T.PerspectiveCamera,
  height: number,
  scale: number,
  pattern: (n: number, i: number) => number,
) {
  const frames = floors.map((story, i) => frameAt(story, i, height));
  const {
    room,
    update: roomTrace,
    dispose: disposeRoom,
  } = interior(floors[4], height, pattern, scale);
  const ribs = group(room, 0, 0, 0);
  const test = glow(0x63e4db, 0.41);
  for (let j = 0; j < 3; j++) {
    const x = 4.27 - j * 4.19;
    box(ribs, test, [0.055, 0.055, 13.5], [x, 3.016, 0]);
    box(ribs, test, [0.055, 2.763, 0.078], [x, 1.68, -6.514]);
    box(ribs, test, [0.031, 0.022, 13.41], [x, 0.354, -0.09]);
  }
  box(ribs, test, [11.645, 0.054, 0.035], [0, 3.024, 6.62]);
  batch(ribs);
  const datum = new T.Object3D();
  ground.add(datum);
  const mast = group(datum);
  const dark = steel(),
    iron = mat("#87959b", 0.61, 0.38),
    amber = mat("#e58d35", 0.23, 0.287);
  const heightMast = height * floors.length + 1.18;
  for (const z of [-0.195, 0.195]) {
    for (const x of [10.956, 11.376])
      tube(mast, iron, [x, 0, z + 6.5], [x, heightMast, z + 6.5], 0.037, 8);
    for (let i = 0; i < floors.length * 2; i++) {
      const a = 0.3 + i * height * 0.5;
      brace(mast, dark, [10.96, a, z + 6.5], [11.374, a + height * 0.5, z + 6.5], 0.029);
    }
  }
  for (let i = 0; i < floors.length; i++) {
    const a = 0.318 + (i + 1) * height;
    box(mast, dark, [0.633, 0.223, 0.66], [11.164, a, 6.5]);
    box(mast, amber, [0.391, 0.151, 0.166], [10.774, a, 6.51]);
  }
  box(mast, dark, [1.28, 0.62, 1.28], [11.163, 0.587, 6.499]);
  batch(mast);
  const stamp = glowStamp();
  const beacon = halo(mast, stamp, 0xff701f, [11.17, heightMast + 0.17, 6.5], 1.77);
  const lens = glow(0xff7021, 3.2);
  tube(mast, lens, [11.169, heightMast, 6.5], [11.169, heightMast + 0.15, 6.5], 0.107, 16);
  const tracer = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(new Float32Array((floors.length + 1) * 3), 3);
  pos.setUsage(T.DynamicDrawUsage);
  tracer.setAttribute("position", pos);
  const gauge = new T.Line(
    tracer,
    new T.LineBasicMaterial({
      color: 0x73e4d4,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
      depthWrite: false,
    }),
  );
  gauge.renderOrder = 10;
  gauge.frustumCulled = false;
  datum.add(gauge);
  const points = Array.from({ length: floors.length + 1 }, () => {
    const node = new T.Mesh(
      new T.SphereGeometry(0.115, 12, 8),
      new T.MeshBasicMaterial({ color: 0x8effef, depthTest: false, depthWrite: false }),
    );
    node.renderOrder = 11;
    datum.add(node);
    return node;
  });
  const instrument = group(datum, 11.166, height * 9 - 0.351, 6.644);
  box(instrument, dark, [3.947, 1.58, 0.263], [0, 0, 0], 0.092);
  box(instrument, iron, [3.883, 0.087, 0.286], [0, 0.736, 0], 0.027);
  const display = instrumentTexture(768, 256);
  const c = display.ink;
  mesh(
    instrument,
    new T.PlaneGeometry(3.667, 1.273),
    new T.MeshBasicMaterial({ map: display }),
    0,
    0,
    0.144,
  );
  const sensor = group(floors.at(-1)!, 5.86, 0.258, 5.28);
  box(sensor, dark, [0.7, 0.7, 0.71], [0, 0, 0], 0.07);
  box(sensor, amber, [0.465, 0.312, 0.751], [0, 0.02, 0], 0.022);
  ring(sensor, iron, 0.209, 0.027, "x", [0.346, 0, 0]);
  tube(sensor, dark, [0.349, 0, 0], [0.463, 0, 0], 0.119, 18);
  const beam = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
    new T.LineBasicMaterial({ color: 0xf69333 }),
  );
  datum.add(beam);
  const legend = group(datum, 0, 0, 0);
  const plates = [1, 3, 5, 7, 9].map((i) => {
    const map = tex(
      (c, w, h) => {
        c.fillStyle = "#081723f4";
        c.beginPath();
        c.roundRect(0, 0, w, h, 19);
        c.fill();
        c.font = "bold 88px Consolas";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillStyle = "#d7fcf7";
        c.fillText("L" + i, w * 0.5, h * 0.552);
        c.fillStyle = "#57dfce";
        c.fillRect(w - 7, 18, 7, h - 36);
      },
      176,
      104,
    );
    const label = new T.Sprite(
      new T.SpriteMaterial({ map, depthTest: false, depthWrite: false, toneMapped: false }),
    );
    label.scale.set(1.99, 1.176, 1);
    label.renderOrder = 12;
    legend.add(label);
    return { i, label };
  });
  const fill = new T.DirectionalLight(0xc2e0ff, 0);
  fill.position.set(0, 16, 40);
  scene.add(fill);
  const bounds = { last: -1, stress: false };
  const plot = (f: WorldFrame, stress: boolean) => {
    if (stress) {
      const sigma = braceStress(f, 9);
      c.fillStyle = "#07141c";
      c.fillRect(0, 0, 768, 256);
      c.textAlign = "center";
      c.font = "bold 37px Consolas";
      c.fillStyle = "#bed4dd";
      c.fillText("L09    /    AXIAL    MPa", 384, 56);
      c.fillStyle = "#436072";
      c.fillRect(383, 88, 3, 138);
      for (let i = 0; i < 2; i++) {
        const v = i ? -sigma : sigma;
        const x = i ? 566 : 199;
        const label = Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "") + v.toFixed(1);
        c.fillStyle = Math.abs(v) < 0.05 ? "#b3cad6" : v > 0 ? "#ff9849" : "#5ec9ff";
        c.font = "bold 73px Consolas";
        c.fillText((i ? "\\" : "/") + " " + label, x, 159, 333);
        c.fillStyle = "#263b47";
        c.fillRect(x - 140, 194, 280, 14);
        c.fillStyle = Math.abs(v) < 0.05 ? "#b3cad6" : v > 0 ? "#ff9849" : "#5ec9ff";
        c.fillRect(x - 140, 194, 280 * Math.min(1, Math.abs(v) / 60), 14);
      }
      display.publish();
      return;
    }
    const mm = f.specimen * 1000;
    c.fillStyle = "#0a151c";
    c.fillRect(0, 0, 768, 256);
    c.textAlign = "center";
    c.font = "bold 35px Consolas";
    c.fillStyle = "#91cabd";
    c.fillText("RELATIVE    /    ROOF    X", 384, 50);
    c.fillStyle = "#eaf3ee";
    c.font = "bold 82px Consolas";
    c.fillText((mm >= 0 ? "+" : "") + mm.toFixed(2) + " mm", 384, 149);
    c.fillStyle = "#677789";
    c.fillRect(76, 194, 616, 3);
    for (let i = -10; i <= 10; i++) c.fillRect(382 + i * 30, 187, 4, i % 5 === 0 ? 23 : 12);
    c.fillStyle = "#f2964d";
    c.fillRect(379 + Math.max(-302, Math.min(mm * 9, 302)), 173, 10, 51);
    display.publish();
  };
  return {
    update(f: WorldFrame, aspect: number, p: ViewOptions, lens: Optics) {
      const stress = p.variant === 2;
      const open = p.variant > 0;
      const slice = p.camera === 1;
      const roof = p.camera === 2;
      const street = p.camera === 3;
      const narrow = portrait(aspect);
      fill.intensity = slice ? 0.639 : open ? 0.114 : 0.07;
      mast.visible = !slice;
      for (let i = 0; i < frames.length; i++) {
        const { g, paint, rising, falling } = frames[i];
        const floor = floors[i];
        const exposed = slice && i === 4;
        const shell = floor.getObjectByName("Street elevation");
        const facade = floor.getObjectByName("preload-facade");
        if (shell) shell.visible = !open && !exposed;
        if (facade) facade.visible = !shell && !open && !exposed;
        g.visible = open && !exposed;
        if (stress) {
          paint.color.set(0x6b819a);
          paint.emissive.copy(paint.color);
          paint.emissiveIntensity = 0.13;
          const nominal = braceStress(f, i + 1);
          tintBrace(rising, nominal);
          tintBrace(falling, -nominal);
          continue;
        }
        const drift = Math.abs(pattern(f.specimen, i + 1) - pattern(f.specimen, i)) / scale;
        const n = T.MathUtils.clamp(drift * 260, 0, 1);
        paint.color
          .copy(cool)
          .lerp(warm, Math.min(1, n * 1.7))
          .lerp(hot, Math.max(0, n * 2.38 - 1.38));
        paint.emissive.copy(paint.color);
        paint.emissiveIntensity = 0.459 + 0.526 * n;
        for (const member of [rising, falling]) {
          member.color.copy(paint.color);
          member.emissive.copy(paint.emissive);
          member.emissiveIntensity = paint.emissiveIntensity;
        }
      }
      room.visible = slice;
      ribs.visible = open;
      test.emissive.copy(frames[4].paint.emissive);
      test.color.copy(test.emissive);
      if (stress) tintBrace(test, braceStress(f, 5));
      if (slice) roomTrace(f, stress);
      legend.visible = gauge.visible = open && !slice && !roof;
      beacon.material.opacity = 0.59 + 0.57 * Math.cos(f.t * 3.318);
      for (const [i, point] of points.entries()) {
        point.visible = gauge.visible;
        const x = shownX(f, i, stress) - 9.104,
          y = i * height + 0.3;
        point.position.set(x, y, 7.7);
        pos.setXYZ(i, x, y, 7.7);
      }
      pos.needsUpdate = true;
      for (const { i, label } of plates) {
        label.position.set(shownX(f, i, stress) - 10.55, i * height + 0.3, 7.74);
      }
      const a = beam.geometry.attributes.position;
      a.setXYZ(0, 10.735, 9 * height + 0.311, 6.498);
      a.setXYZ(1, 6.318 + shownX(f, 9, stress), 9 * height + 0.531, 5.28);
      a.needsUpdate = true;
      beam.frustumCulled = false;
      beam.visible = instrument.visible = roof;
      const dx = f.deckX * scale,
        dz = f.deckY * scale;
      lens.aperture = 0;
      lens.contact = 0.79;
      lens.exposure = 0.937;
      if (roof) {
        if (bounds.stress !== stress || onTape(f) || Math.abs(bounds.last - f.t) > 0.04) {
          bounds.stress = stress;
          bounds.last = onTape(f) ? -1 : f.t;
          plot(f, stress);
        }
        lens.focus = frame(
          camera,
          aspect,
          [12.8 + dx, 32.37, 16.329 + dz],
          [8.88 + dx, 29.583, 5.68 + dz],
          34.7,
          1.382,
        );
        lens.aperture = 0.26;
        lens.contact = 0.32;
      } else if (street) {
        // Ground-mounted camera. Ground motion cancels and the actual
        // relative motion of the proof mass remains legible against the mast.
        const z = 34.29 + narrow * 6.003;
        lens.focus = frame(
          camera,
          aspect,
          [-6.321 + dx, 2.039 + ground.position.y, z + dz],
          [-0.12 + dx, 14.946 + ground.position.y, 0.09 + dz],
          57.41,
          open ? 0.763 : 0.691,
        );
        lens.aperture = 0.074;
        lens.contact = 0.31;
      } else if (slice) {
        // Keep both desk instruments within a phone frame, even when the
        // amplified inter-storey drift moves the ceiling past the camera.
        const deskX =
          dx + T.MathUtils.lerp(shownX(f, 4, stress), shownX(f, 5, stress), deckSurface / height);
        const dy = ground.position.y;
        lens.focus = frame(
          camera,
          aspect,
          [2.937 + 0.78 * deskX, 15.319 + dy, 10.773 + dz],
          [1.61 + deskX, 14.998 + dy, 4.156 + dz],
          30,
          0.936,
        );
        lens.aperture = 0.318;
        lens.contact = 0.261;
        lens.exposure = 0.728;
      } else {
        lens.focus = frame(
          camera,
          aspect,
          [open ? 18 : 32.72 - 7.58 * narrow, open ? 19.55 : 21.183, open ? 63.67 : 60.38],
          [open ? -0.446 : 0.28, 15.196, 0],
          36.24,
          open ? 1.008 : 0.84,
        );
      }
    },
    dispose() {
      disposeRoom();
      stamp.dispose();
    },
  };
}
