import * as T from "three";
import { group, box, batch, tex, tube, mat, mesh, glow, seeded } from "./experience-art";
import { treeBelt, type Planting } from "./tree-belt";
import { raceLapLength, raceCourse } from "./race-course";
import { earthHeight, roadPlane } from "./circuit-profile";
import { lightBanks } from "./circuit-light";

const L = raceLapLength;
function sign(label: string) {
  const map = tex(
    (c, w, h) => {
      c.fillStyle = "#e2e3dd";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#232829";
      c.fillRect(0, 5, w, h - 10);
      c.fillStyle = "#ed5221";
      c.fillRect(0, 12, 23, h - 24);
      c.textAlign = "center";
      c.fillStyle = "#f7f6ef";
      c.font = "italic 900 165px Arial";
      c.fillText(label, 270, 187, 434);
    },
    512,
    256,
  );
  return new T.MeshStandardMaterial({ map, color: 0xf2f2f2, roughness: 0.48 });
}
export function trackside(scene: T.Scene, manager?: T.LoadingManager) {
  const random = seeded(5282);
  const plots: Planting[] = [];
  const forest = group(scene);
  const frame = group(scene);
  const samples = Array.from({ length: 160 }, (_, i) => raceCourse((i * L) / 160));
  const signs = ["100", "50", "25"].map(sign);
  const steel = mat("#7c8384", 0.68, 0.591),
    paint = mat("#c8c7bf", 0.2, 0.67),
    dark = mat("#262c30", 0.53, 0.381),
    orange = mat("#d34012", 0.25, 0.37),
    led = glow("#ff8526", 1.64),
    light = glow("#ebe7d4", 1.83);
  function at(s: number, d: number) {
    const p = raceCourse(s, d);
    const o = group(frame, p.x, earthHeight(p.x, p.z), p.z);
    o.rotation.y = -p.heading;
    return o;
  }
  for (let s = 0; s < L; s += 3.55) {
    for (let j = -1; j <= 1; j += 2) {
      const side = j;
      if ((side < 0 && s < 56) || (side > 0 && Math.abs(s - L * 0.57) < 19)) continue;
      for (let n = 0; n < 2; n++) {
        if (Math.sin(s * 0.05 * side + 2) < -0.6 || random() < 0.27) continue;
        const size = 4.35 + random() * 10.58;
        const position = raceCourse(s + random() * 6, side * (17 + random() * 28));
        if (
          samples.some(
            (p) => (p.x - position.x) ** 2 + (p.z - position.z) ** 2 < (0.6 * size + 12) ** 2,
          )
        )
          continue;
        plots.push({
          x: position.x,
          z: position.z,
          angle: -position.heading,
          size,
          kind: random() < 0.62 ? 0 : 1,
          tint: [0xcbbb87, 0xe6d6b8, 0xfdbb76, 0xe8f4da][Math.floor(random() * 4)],
        });
      }
      if (random() < 0.68) {
        const p = raceCourse(s, side * (12.54 + 5 * random()));
        if (!samples.some((q) => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < 12 ** 2))
          plots.push({
            x: p.x,
            z: p.z,
            angle: -p.heading,
            size: 0.89 + random() * 1.703,
            kind: 2,
            tint: 0xb7c98c,
          });
      }
    }
  }
  for (const p of plots) p.y = earthHeight(p.x, p.z);
  const green = treeBelt(forest, plots, manager);
  // Below the crossed foliage cards, soften the meeting with the local
  // terrain. The turf and all contact patches use the same graded surface.
  const treeOcclusion = tex(
    (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, "rgba(16,17,15,.84)");
      g.addColorStop(0.23, "rgba(17,20,16,.54)");
      g.addColorStop(0.7, "rgba(19,21,18,.21)");
      g.addColorStop(1, "rgba(26,24,24,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    },
    128,
    128,
  );
  const shade = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: treeOcclusion, transparent: true, depthWrite: false }),
    plots.length,
  );
  const floor = new T.Object3D();
  const vertical = new T.Vector3(0, 1, 0),
    up = new T.Vector3();
  for (const [i, p] of plots.entries()) {
    const grade = roadPlane(p.x, p.z, 0);
    floor.quaternion.setFromUnitVectors(vertical, up.set(-grade.dx, 1, -grade.dz).normalize());
    floor.position.set(p.x, grade.y + 0.004, p.z);
    floor.scale.set(p.size * 0.835, 1, p.size * 0.673);
    floor.updateMatrix();
    shade.setMatrixAt(i, floor.matrix);
  }
  shade.renderOrder = -3;
  forest.add(shade);
  for (const [apex, side] of [
    [154, -1],
    [268, -1],
    [386, -1],
    [480, 1],
    [613, -1],
    [L - 27, -1],
  ]) {
    for (const [i, step] of [100, 50, 25].entries()) {
      const marker = at(apex - step, side * 8.81);
      for (const x of [-0.471, 0.471]) box(marker, steel, [0.064, 1.327, 0.055], [x, 0.651, 0]);
      box(marker, dark, [1.48, 0.76, 0.087], [0, 1.454, 0]);
      mesh(marker, new T.PlaneGeometry(1.44, 0.72), signs[i], 0, 1.455, 0.045);
    }
    for (let j = 0; j < 5; j++) {
      const det = at(apex + j * 4.35, side * 9.53);
      box(det, dark, [0.065, 1.88, 0.062], [0, 0.919, 0]);
      box(det, orange, [0.067, 0.902, 0.886], [-0.059 * side, 1.398, 0]);
      for (const k of [-1, 1])
        box(
          det,
          paint,
          [0.017, 0.497, 0.137],
          [-0.105 * side, 1.396 + 0.187 * k, -0.118],
          0,
        ).rotation.x = k * 0.746;
    }
  }
  for (let s = 0; s < L; s += 17.76) {
    const side = Math.round(s / 17.76) % 3 === 1 ? 1 : -1;
    const post = at(s, side * 9.555);
    box(post, dark, [0.135, 1.011, 0.117], [0, 0.493, 0]);
    box(post, paint, [0.154, 0.216, 0.133], [0, 0.912, 0]);
    box(post, led, [0.111, 0.102, 0.027], [0, 0.929, 0.077]);
  }
  for (const { s, side } of lightBanks) {
    const post = at(s, side * 11.08);
    tube(post, steel, [0, 0, 0], [0, 7.11, 0], 0.105, 8, 0.068);
    for (const z of [-0.594, 0.594])
      tube(post, dark, [0, 6.45, 0], [-0.581 * side, 7.116, z], 0.047, 6);
    box(post, steel, [0.643, 0.102, 1.796], [-0.508 * side, 7.146, 0]);
    for (let i = 0; i < 3; i++) {
      const housing = group(post, -0.732 * side, 7.186, 0.562 * (i - 1));
      housing.rotation.z = 0.56 * side;
      box(housing, dark, [0.204, 0.407, 0.532]);
      box(housing, light, [0.022, 0.304, 0.438], [-side * 0.106, 0, 0]);
    }
  }
  // Grandstand flags and the timing arch use actual fabric geometry; the pole edge stays anchored.
  const fabric = tex(
    (c, w, h) => {
      c.fillStyle = "#e34621";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#f9ece1";
      c.font = "italic 900 107px Arial";
      c.textAlign = "center";
      c.fillText("HX  /  06", w * 0.5, h * 0.66);
    },
    512,
    256,
  );
  const fabricM = new T.MeshStandardMaterial({ map: fabric, side: T.DoubleSide, roughness: 0.83 });
  const clock = { value: 0 };
  fabricM.onBeforeCompile = (shader) => {
    shader.uniforms.time = clock;
    shader.vertexShader =
      "uniform float time;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
    #include <begin_vertex>
    float a=1.-uv.x;
    float p=position.z*.38+position.x*.61+time*3.;
    transformed.x+=a*(.218*sin(p+uv.x*6.-uv.y*1.16)+.074*sin(3.*p+uv.x*12.));
    transformed.y+=a*(.132*cos(p+.8)+.05*sin(p+uv.y*3.))-.185*a*a;
   `,
      );
  };
  for (const [s, side] of [
    [73, -1],
    [132, 1],
    [294, -1],
    [543, -1],
    [722, 1],
  ]) {
    for (let i = 0; i < 5; i++) {
      const pole = at(s + 5.65 * i, side * 11.762);
      tube(pole, steel, [0, 0, 0], [0, 5.1, 0], 0.044, 8, 0.032);
      const flag = mesh(pole, new T.PlaneGeometry(2.16, 1.214, 14, 6), fabricM, 0, 4.424, 1.081);
      flag.rotation.y = Math.PI / 2;
    }
  }
  batch(frame);
  return {
    plots,
    update(t: number, variant: number) {
      const wet = variant === 1,
        dusk = variant === 2,
        night = variant === 3;
      green.update(night ? 0.049 : dusk ? 0.387 : wet ? 0.455 : 0.924);
      light.emissiveIntensity = night ? 11.38 : dusk ? 4.65 : wet ? 3.85 : 0.263;
      led.emissiveIntensity = night ? 5.16 : dusk ? 3.84 : wet ? 2.36 : 0.57;
      clock.value = t;
    },
    dispose: green.dispose,
  };
}
