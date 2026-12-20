import * as T from "three";
import { batch, box, glow, group, mat, mesh, oval, tex, tube, wire } from "./experience-art";
import { foothills } from "./foothills";
import { nightSky } from "./night-sky";
import { updateLens } from "./shot";

import { CoasterPath, rideAngle, type Ground } from "./coaster-path";
import { buildRails } from "./coaster-rails";
export function coaster(
  film: T.Scene,
  cam: T.PerspectiveCamera,
  terrain: T.ShaderMaterial,
  track: CoasterPath,
  height: Ground,
  broadleaf: T.Texture,
) {
  const stamped = mat(0xf25322, 0.451, 0.263),
    graphite = mat(0x1c2931, 0.56, 0.293),
    silver = mat(0xccdbe0, 0.913, 0.293);
  const blue = mat(0x106684, 0.476, 0.339),
    rail = mat(0xe86322, 0.57, 0.255);
  const frame = mat(0xbcd1d1, 0.61, 0.312),
    concrete = mat(0x98a299, 0.27, 0.694),
    lit = glow(0xffbf6e, 2.42),
    pixels = glow(0x69dcff, 0.34);
  const fog = film.fog as T.FogExp2;
  const sky = nightSky(film, 1663);
  const daylight = new T.HemisphereLight(0xd9edff, 0x697177, 1.68);
  const sun = new T.DirectionalLight(0xffe5b1, 3.847);
  sun.position.set(120, 220, -98);
  film.add(sun, daylight);
  const head = new T.PointLight(0xffbb82, 0.817, 12.2, 1.82);
  const rig = group(film);
  const fore = group(rig);
  rig.add(cam, head);
  head.position.set(0.19, 1.53, -1.72);
  const onBoard = group(fore, 0, 0.472, -1.205);
  box(onBoard, graphite, [1.963, 0.318, 1.289], [0, 0, 0], 0.118);
  box(onBoard, stamped, [1.922, 0.182, 1.061], [0, 0.145, 0.048], 0.081);
  box(onBoard, graphite, [1.687, 0.092, 0.683], [0, 0.233, 0.055], 0.043);
  box(onBoard, silver, [0.278, 0.102, 0.251], [0, 0.258, 0.114], 0.044);
  for (const s of [-1, 1]) {
    wire(
      onBoard,
      silver,
      [
        [s * 0.809, 0.062, 0.487],
        [s * 0.836, 0.418, 0.561],
        [s * 0.77, 0.484, 0.411],
        [s * 0.545, 0.448, 0.127],
        [s * 0.475, 0.098, 0.115],
      ],
      0.031,
      22,
    );
    box(onBoard, stamped, [0.214, 0.171, 0.721], [s * 0.88, 0.232, 0.283], 0.052);
    box(onBoard, lit, [0.068, 0.039, 0.487], [s * 0.877, 0.319, 0.24], 0.019);
    for (let i = 0; i < 5; i++)
      box(onBoard, silver, [0.186, 0.018, 0.031], [s * 0.31, 0.28, i * 0.078 - 0.17]);
  }
  batch(fore, true);
  const woods = foothills(film, broadleaf);
  terrain.uniforms.shadowMap2D.value = woods.shadow;
  const signs = Array.from({ length: 4 }, (_, i) => {
    const m = tex(
      (c, w, h) => {
        c.fillStyle = "#182430";
        c.fillRect(0, 0, w, h);
        c.lineWidth = 5;
        c.strokeStyle = "#ffe3a2";
        c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = "#fffadf";
        c.font = "bold 80px Consolas,monospace";
        c.textAlign = "center";
        c.fillText("HX / 0" + (i + 1), w * 0.5, h * 0.737);
        for (const side of [-1, 1]) {
          const x = 0.5 * w + side * w * 0.371;
          c.strokeStyle = "#fd8a39";
          c.lineWidth = 11;
          for (let k = 0; k < 2; k++) {
            const u = x + k * side * 25;
            c.beginPath();
            c.moveTo(u, h * 0.29);
            c.lineTo(u - side * 19, h * 0.5);
            c.lineTo(u, h * 0.71);
            c.stroke();
          }
        }
      },
      512,
      128,
    );
    return new T.MeshBasicMaterial({ map: m });
  });
  const structure = group(film);
  function make() {
    buildRails(structure, track, height, frame, graphite, concrete);
    const portals: number[] = [
      0.14, 0.341, 0.677, 0.921, 1.016, 1.794, 2.121, 2.157, 2.195, 2.989, 3.258, 3.505, 3.546,
      4.914, 5.108, 5.19, 5.736, 5.886, 6.131,
    ];
    for (const [j, a] of portals.entries()) {
      const f = track.frame(a),
        g = group(structure, ...f.center.toArray());
      g.quaternion.copy(f.q);
      for (const side of [-1, 1]) {
        tube(g, blue, [side * 2.78, -1.371, 0], [side * 2.216, 3.297, 0], 0.137, 10);
        tube(g, frame, [side * 2.198, 3.237, 0], [side * 1.682, 3.868, 0], 0.127, 11);
        tube(g, lit, [side * 2.58, 0.337, 0.118], [side * 2.254, 2.973, 0.118], 0.047, 7);
        tube(g, frame, [side * 0.061, -0.404, 0], [side * 2.811, -1.314, 0], 0.124, 10);
        // Bolt the diagonal orange rail to the gusset at each end.
        tube(g, rail, [side * 2.687, -1.272, 0.014], [side * 2.346, 2.091, 0.014], 0.047, 9);
        for (const y of [0.073, 2.997]) {
          const x = (2.78 - ((y + 1.371) * 0.564) / 4.668) * side;
          tube(
            g,
            graphite,
            [x + side * 0.011, y - 0.074, 0],
            [x - side * 0.011, y + 0.074, 0],
            0.166,
            10,
          );
        }
        for (const y of [0.562, 1.469, 2.391]) {
          const x = (2.78 - ((y + 1.371) * 0.564) / 4.668) * side;
          oval(g, pixels, [0.099, 0.08, 0.09], [x, y, 0.126]);
        }
      }
      // Keep the girder behind the panel and clear of the text.
      tube(g, blue, [-1.723, 3.862, -0.144], [1.723, 3.862, -0.144], 0.142, 12);
      for (const side of [-1, 1]) {
        tube(g, frame, [side * 1.677, 3.856, -0.144], [side * 1.677, 3.856, 0.01], 0.133, 10);
      }
      box(g, frame, [2.978, 0.753, 0.143], [0, 3.87, 0.034], 0.048);
      mesh(g, new T.PlaneGeometry(2.841, 0.671), signs[j % 4], 0, 3.87, 0.111);
    }
    for (let i = 0; i < 128; i++) {
      const f = track.frame((i * Math.PI) / 64);
      const stem = f.offset(0, -0.41),
        shoe = f.offset(0, -0.484);
      for (const side of [-1, 1]) {
        const edge = f.offset(0.72 * side, -0.081);
        tube(structure, i % 3 ? graphite : stamped, edge.toArray(), stem.toArray(), 0.056, 6);
        if (i % 2 === 0) {
          const head = f.offset(1.118 * side, -0.128);
          tube(structure, frame, edge.toArray(), head.toArray(), 0.057, 7);
          tube(
            structure,
            pixels,
            head.toArray(),
            f.offset(1.118 * side, 0.066).toArray(),
            0.083,
            10,
          );
        }
        if (i % 4 === 0) {
          const foot = f.offset(2.178 * side);
          foot.y = height(foot.x, foot.z) - 0.27;
          tube(structure, frame, foot.toArray(), shoe.toArray(), 0.123, 8);
          tube(
            structure,
            concrete,
            foot.toArray(),
            [foot.x, foot.y + 1.26, foot.z],
            0.423,
            9,
            0.306,
          );
        }
      }
    }
    woods.place(height, track);
    batch(structure, true);
  }
  return {
    make,
    dispose() {
      woods.dispose();
    },
    update(a: number, dusk: boolean, aspect: number, direct: boolean) {
      woods.tint(dusk);
      terrain.uniforms.clock.value = a * 1.926;
      terrain.uniforms.dusk.value = dusk ? 1 : 0;
      film.backgroundIntensity = dusk ? 0.093 : 1.031;
      fog.color.setHex(dusk ? 0x283562 : 0xaac7d4);
      fog.density = 0.00246;
      sky.update(a, dusk ? 0.848 : 0);
      daylight.intensity = dusk ? 0.659 : 1.864;
      daylight.color.setHex(dusk ? 0x9dadff : 0xdef0ff);
      sun.color.setHex(dusk ? 0x89b5ff : 0xffe3bf);
      sun.intensity = dusk ? 1.446 : 3.853;
      head.intensity = dusk ? 6.431 : 1.265;
      pixels.emissiveIntensity = dusk ? 3.097 : 0.712;
      lit.emissiveIntensity = dusk ? 5.131 : 1.517;
      const u = rideAngle(a),
        seat = track.frame(u);
      rig.position.copy(seat.center);
      rig.quaternion.copy(seat.q);
      cam.position.set(0, 1.366, 0);
      rig.updateMatrixWorld();
      const eye = track.frame(u + 0.033).offset(0, 1.204);
      cam.up.copy(seat.normal);
      cam.lookAt(eye);
      cam.updateMatrixWorld();
      updateLens(cam, direct ? aspect : 12.1 / 4.86, direct ? (aspect < 0.78 ? 79 : 66) : 53);
    },
  };
}
