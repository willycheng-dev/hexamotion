import { instrumentReader, onTape, type InstrumentPoint } from "./measure-feed";
import * as T from "three";
import type { WorldFrame } from "./types";
import {
  batch,
  box,
  group,
  glow,
  instrumentTexture,
  mat,
  mesh,
  ring,
  tex,
  tube,
  turn,
  wire,
  type XYZ,
} from "./experience-art";
import { deckSurface, planter, seats, walnut, type ChairPlacement } from "./office-fixtures";
import { braceStress } from "./seismic-model";
import { bulbDrop } from "./suspended-lamp";

const alloy = () => mat(0x43515c, 0.68, 0.388);
type Shape = (displacement: number, level: number) => number;

// Storey walls lean with their two end displacements. Furniture and ceiling
// fixtures live in rigid frames, translated by their anchor's displacement.
// Cancelling the parent's shear preserves contact without stretching a seat.
export function attachToSlab(transform: T.Matrix4, slope: number, anchor: number) {
  return transform.makeShear(0, 0, -slope, 0, 0, 0).setPosition(slope * anchor, 0, 0);
}
export function motionReadings(
  f: Pick<WorldFrame, "deckX" | "specimen" | "deckY">,
  shape: Shape,
  gain: number,
) {
  return [f.deckX * 1000, f.specimen * 1000, f.deckY * 1000, (shape(f.specimen, 5) * 1000) / gain];
}

// Four channels share one plotter and one draw call. Time comes from the
// simulator. A gap between visits must not become a fictitious straight line.
function stationScreens(shape: Shape, gain: number) {
  const atlas = instrumentTexture(768, 432),
    c = atlas.ink;
  const image = new T.MeshBasicMaterial({ map: atlas, color: new T.Color(1.7, 1.7, 1.7) });
  image.name = "L05 · instrument tiles";
  const colors = ["#57c5ff", "#ff7e35", "#95dc84", "#58e4cb"];
  const captions = ["BASE X", "ROOF ΔX", "BASE Y", "L05 ΔX"];
  const stressCaptions = ["L05 ΔX", "L05 σ /", "BASE X", "L09 ΔX"];
  const stressPlots = [5, 6, 0, 4];
  let last = -1,
    lastStress = false;
  const history: { time: number; values: number[] }[] = [];
  function monitor(parent: T.Group, column: number) {
    const screen = new T.PlaneGeometry(0.699, 0.389);
    const uv = screen.getAttribute("uv");
    for (let i = 0; i < 4; i++) {
      uv.setXY(
        i,
        0.5 * (column % 2) + 0.008 + 0.484 * uv.getX(i),
        (column < 2 ? 0.5 : 0) + 0.012 + 0.476 * uv.getY(i),
      );
    }
    mesh(parent, screen, image, 0, 0, 0.035);
  }
  const consume = instrumentReader();
  function add(p: InstrumentPoint) {
    const before = history.at(-1)?.time ?? p.t;
    if (p.t < before || p.t - before > 0.25) history.length = 0;
    const values = motionReadings({ deckX: p.x, deckY: p.y, specimen: p.z }, shape, gain);
    values.push((p.w ?? 0) * 1000, (p.floor5 ?? 0) * 1000, p.brace5 ?? 0);
    history.push({ time: p.t, values });
    while (history.length && p.t - history[0].time > 4.6) history.shift();
  }
  function update(f: WorldFrame, stress = false) {
    if (
      !consume(f, add, ({ oldest, end }) => {
        last = -1;
        history.length = 0;
        return Math.max(oldest, end - 560);
      })
    )
      add({
        t: f.t,
        x: f.deckX,
        y: f.deckY,
        z: f.specimen,
        w: f.floor9,
        floor5: f.floor5,
        brace5: braceStress(f, 5),
      });
    if (stress === lastStress && !onTape(f) && Math.abs(f.t - last) < 1 / 24 - 0.0001) return;
    lastStress = stress;
    last = onTape(f) ? -1 : f.t;
    const values = stress
      ? [f.floor5 * 1000, braceStress(f, 5), f.deckX * 1000, f.floor9 * 1000]
      : motionReadings(f, shape, gain);
    c.fillStyle = "#040f16";
    c.fillRect(0, 0, 768, 432);
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(384 * (i % 2), i < 2 ? 0 : 216);
      const signal = stress ? stressPlots[i] : i;
      const axial = signal === 6,
        unit = axial ? " MPa" : " mm";
      const colour = axial ? (values[i] < 0 ? "#53caff" : "#ff9849") : colors[i];
      c.fillStyle = "#10242e";
      c.fillRect(8, 10, 368, 47);
      c.fillStyle = colour;
      c.fillRect(14, 17, 6, 28);
      c.font = axial ? "bold 30px Consolas" : "bold 32px Consolas";
      c.textAlign = "left";
      c.fillStyle = "#edf6fb";
      c.fillText(stress ? stressCaptions[i] : captions[i], 30, 43);
      c.fillStyle = colour;
      c.textAlign = "right";
      c.fillText(values[i].toFixed(1) + unit, 364, 43);
      c.fillStyle = "#273841";
      for (let j = 0; j <= 10; j++) c.fillRect(20 + 34.4 * j, 66, 1.7, 116);
      for (let j = 0; j <= 4; j++) c.fillRect(19, 66 + j * 29, 346, 1);
      c.fillStyle = "#5d7981";
      c.fillRect(17, 124, 350, 2);
      let peak = 10;
      for (const p of history) peak = Math.max(peak, Math.abs(p.values[signal]));
      const limit = Math.ceil(peak / 5) * 5;
      c.strokeStyle = colour;
      c.lineWidth = 5;
      c.beginPath();
      for (const p of history)
        c.lineTo(364 - (f.t - p.time) * 74.5, 124 - (57 * p.values[signal]) / limit);
      c.stroke();
      c.beginPath();
      c.arc(364, 124 - (57 * values[i]) / limit, 6, 0, 2 * Math.PI);
      c.fillStyle = colour;
      c.fill();
      c.fillStyle = "#add6e6";
      c.font = "18px Consolas";
      c.fillText("±" + limit + unit, 364, 203);
      c.textAlign = "left";
      c.fillText("4.6 s", 18, 203);
      c.restore();
    }
    atlas.publish();
  }
  return { monitor, update };
}

// Leave the windows open to the real city and sky outside. The jambs,
// interrupted blind slats and side returns provide a scale reference.
function partitions(parent: T.Group) {
  const wall = group(parent);
  const trim = alloy(),
    panel = mat("#a3a49c", 0.036, 0.74),
    screen = mat("#213744", 0.38, 0.29);
  const slats = mat("#a2afb0", 0.281, 0.64),
    oak = mat("#985f3b", 0.042, 0.46);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = side * 8.83,
        z = -6 + i * 3;
      box(wall, panel, [0.213, 3.016, 0.505], [x, 1.7, z - 1.25]);
      box(wall, screen, [0.112, 2.75, 2.456], [x, 1.79, z + 0.253]);
      box(wall, panel, [0.15, 1.048, 2.46], [x, 1.015, z + 0.253]);
    }
    box(wall, panel, [0.382, 2.86, 0.44], [side * 8.654, 1.72, 7.28]);
  }
  box(wall, panel, [17.98, 0.972, 0.32], [0, 0.48, -7.25]);
  box(wall, panel, [17.98, 0.356, 0.32], [0, 3.014, -7.25]);
  box(wall, trim, [17.98, 0.062, 0.386], [0, 0.979, -7.2]);
  box(wall, trim, [17.98, 0.097, 0.356], [0, 2.847, -7.24]);
  for (let i = 0; i < 8; i++) {
    const x = -7.84 + i * 2.24;
    box(wall, trim, [0.074, 1.942, 0.204], [x, 1.913, -7.228]);
    box(wall, trim, [0.131, 2.77, 0.313], [x - 1.086, 1.843, -7.172]);
    box(wall, trim, [2.126, 0.051, 0.212], [x, 1.766, -7.22]);
    for (let j = 0; j < (i % 2 ? 5 : 10); j++) {
      box(wall, slats, [2.09, 0.021, 0.081], [x, 2.76 - j * 0.07, -7.09]).rotation.x = -0.336;
    }
  }
  box(wall, panel, [0.28, 2.82, 7.236], [4.38, 1.736, -2.376]);
  for (let i = 0; i < 21; i++)
    box(wall, oak, [0.084, 2.79, 0.058], [4.398, 1.737, 1.444 + 0.24 * i]);
  for (let j = 0; j < 9; j++) box(wall, trim, [0.083, 0.11, 14.547], [-8 + j * 2.029, 3.085, 0]);
  batch(wall, true);
}

function hangingLight(ceiling: T.Group) {
  const trim = alloy(),
    rib = mat(0x1f262c, 0.48, 0.4),
    copper = mat(0xad501f, 0.651, 0.29);
  const enamel = mat(0xdd5521, 0.37, 0.305),
    inside = glow(0xffde9a, 0.65),
    bulb = glow(0xffeed3, 2.6);
  const mount = group(ceiling, 2.234, 3.04, 5.692);
  const guide = group(mount);
  turn(
    guide,
    trim,
    [
      [0.058, 0.01],
      [0.106, 0.054],
      [0.11, 0.102],
    ],
    "y",
    [0, 0, 0],
    20,
  );
  ring(guide, copper, 0.101, 0.009, "y", [0, 0.062, 0]);
  batch(guide, true);
  const hinge = group(mount);
  hinge.name = "L05 · suspended reference";
  tube(hinge, rib, [0, 0, 0], [0, -0.674, 0], 0.0125, 12);
  turn(
    hinge,
    trim,
    [
      [0.091, -0.766],
      [0.059, -0.704],
      [0.049, -0.701],
      [0.049, -0.641],
      [0.042, -0.63],
      [0.016, -0.617],
    ],
    "y",
    [0, 0, 0],
    28,
  );
  for (let i = 0; i < 4; i++) ring(hinge, copper, 0.05, 0.003, "y", [0, -0.694 + 0.014 * i, 0]);
  const drop = bulbDrop;
  turn(
    hinge,
    enamel,
    [
      [0.27, -0.116],
      [0.274, -0.101],
      [0.239, -0.064],
      [0.212, -0.038],
      [0.191, -0.022],
      [0.119, 0.088],
      [0.104, 0.102],
      [0.099, 0.132],
      [0.094, 0.136],
      [0.063, 0.144],
      [0.046, 0.146],
    ],
    "y",
    [0, -drop, 0],
    52,
  );
  turn(
    hinge,
    inside,
    [
      [0.026, 0.046],
      [0.134, 0.026],
      [0.189, -0.025],
      [0.259, -0.107],
      [0.27, -0.116],
    ],
    "y",
    [0, -drop, 0],
    44,
  );
  ring(hinge, rib, 0.271, 0.0075, "y", [0, -drop - 0.11, 0]);
  ring(hinge, copper, 0.207, 0.006, "y", [0, -drop - 0.029, 0]);
  tube(hinge, bulb, [0, -drop - 0.102, 0], [0, -drop - 0.088, 0], 0.218, 32);
  batch(hinge, true);
  const lamp = new T.PointLight(0xffcca1, 10.8, 7);
  lamp.position.set(0, -drop - 0.162, 0);
  hinge.add(lamp);
  return hinge;
}

function groundShade() {
  const shade = tex(
    (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, "rgba(3,8,12,.82)");
      g.addColorStop(0.62, "rgba(4,9,12,.29)");
      g.addColorStop(1, "rgba(4,9,12,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    },
    128,
    128,
  );
  const ao = new T.MeshBasicMaterial({
    map: shade,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  return (o: T.Group, p: XYZ, w: number, d: number) => {
    mesh(o, new T.PlaneGeometry(w, d), ao, ...p).rotation.x = -Math.PI / 2;
  };
}

export function interior(story: T.Group, height: number, shape: Shape, gain: number) {
  const room = group(story, 0, -height, 0);
  partitions(room);
  const platform = group(room),
    ceiling = group(room);
  platform.name = "L05 · rigid office floor";
  ceiling.name = "L05 · ceiling";
  const slab = group(platform),
    soffit = group(ceiling),
    fittings = group(platform);
  const steelwork = alloy(),
    panel = mat("#afb4af", 0.08, 0.536),
    oak = walnut();
  const lamp = glow(0xffecd5, 1.19),
    light = glow(0x57cdc7, 0.713);
  const route = mat("#cd6629", 0.18, 0.351),
    charcoal = mat("#1b2731", 0.149, 0.529),
    black = mat("#0c141e", 0.05, 0.846);
  const ao = groundShade(),
    monitors = stationScreens(shape, gain);
  const chairs: ChairPlacement[] = [];
  box(slab, steelwork, [17.991, 0.286, 15], [0, 0.165, 0]);
  box(slab, walnut(true), [17.725, 0.034, 14.863], [0, deckSurface - 0.017, 0]);
  box(soffit, steelwork, [17.991, 0.17, 15], [0, 3.224, 0]);
  for (const [row, z] of [-4.4, -0.75, 3.94].entries()) {
    for (let j = 0; j < 3; j++) {
      const x = -6.3 + j * 3.942,
        close = row === 2 && j === 2;
      const desk = group(fittings, x, 0, z);
      box(soffit, black, [2.38, 0.042, 0.303], [x, 3.054, z]);
      box(soffit, lamp, [2.23, 0.026, 0.192], [x, 3.024, z]);
      box(desk, oak, [3.15, 0.075, 1.281], [0, 1.111, 0], close ? 0.017 : 0);
      box(desk, steelwork, [2.672, 0.068, 0.055], [0, 1.02, 0.298]);
      box(desk, black, [2.398, 0.091, 0.314], [0, 0.952, -0.242]);
      ao(slab, [x, 0.332, z + 0.298], 4.5, 3.94);
      for (const side of [-1, 1]) {
        const width = 1.298;
        box(desk, steelwork, [0.088, 0.7, 0.129], [side * width, 0.696, 0]);
        box(desk, steelwork, [0.137, 0.038, 0.998], [side * width, 0.354, 0.032]);
        box(desk, steelwork, [0.127, 0.047, 1.034], [side * width, 1.052, 0]);
        box(desk, panel, [0.105, 0.352, 0.161], [side * width, 0.561, 0]);
        ao(slab, [x + side * width, 0.334, z], 0.64, 1.83);

        const sx = 0.818 * side,
          station = group(desk, sx, 0, 0);
        const tilt = group(station, 0, 1.576, 0.186);
        tilt.rotation.set(-0.077, 0.096 * Math.sin(2 * j + side + row), 0);
        box(tilt, charcoal, [0.746, 0.448, 0.066], [0, 0, 0], close ? 0.014 : 0);
        mesh(tilt, new T.PlaneGeometry(0.723, 0.41), black, 0, 0, 0.0337);
        // Nearest pair reads building displacement next to the deck input.
        monitors.monitor(
          tilt,
          close ? (side === 1 ? 1 : 0) : (j + 3 * row + (side === 1 ? 2 : 0)) % 4,
        );
        box(tilt, light, [0.043, 0.006, 0.004], [0.296, -0.213, 0.034]);
        box(station, steelwork, [0.085, 0.291, 0.078], [0, 1.292, 0.16]);
        box(station, steelwork, [0.242, 0.023, 0.187], [0, 1.159, 0.152]);
        box(station, black, [0.791, 0.009, 0.284], [0.036, 1.154, 0.471]);
        box(station, charcoal, [0.433, 0.025, 0.165], [0, 1.169, 0.478]);
        for (let line = 0; line < 5; line++) {
          box(station, steelwork, [0.411, 0.009, 0.016], [-0.004, 1.186, 0.416 + line * 0.031]);
        }
        box(station, route, [0.034, 0.009, 0.018], [0.204, 1.187, 0.529]);
        if (close) {
          for (let k = 0; k < 13; k++)
            box(station, black, [0.005, 0.005, 0.148], [-0.199 + 0.034 * k, 1.191, 0.48]);
          box(station, steelwork, [0.061, 0.039, 0.098], [0.326, 1.182, 0.478], 0.018);
          wire(
            station,
            black,
            [
              [0.287, 1.56, 0.134],
              [0.283, 1.272, 0.092],
              [0.119, 1.169, -0.079],
              [0.005, 1.157, -0.33],
            ],
            0.006,
            13,
          );
          ao(desk, [sx, 1.15, 0.217], 1.42, 0.65);
        }
        // Directional desk lamp with angled diffuser and counterweight.
        tube(station, steelwork, [0.547, 1.149, -0.272], [0.547, 1.171, -0.272], 0.097, 14);
        tube(station, steelwork, [0.547, 1.172, -0.272], [0.547, 1.712, -0.272], 0.012);
        tube(station, charcoal, [0.547, 1.712, -0.272], [0.446, 1.853, 0.045], 0.013);
        tube(station, panel, [0.446, 1.786, 0.045], [0.446, 1.868, 0.045], 0.093, 16, 0.028);
        tube(station, lamp, [0.446, 1.784, 0.045], [0.446, 1.792, 0.045], 0.087, 16);
        const pos = {
          x: x + sx + 0.135 * Math.sin(3 * x + z + side),
          z: z + 1.104 + 0.098 * side,
          yaw: 0.38 * Math.cos(z + x * 3 + side),
        };
        chairs.push(pos);
        ao(slab, [pos.x, 0.335, pos.z], 1.48, 1.21);
        ao(slab, [pos.x, 0.337, pos.z], 0.842, 0.764);
        if ((side > 0 && row === 1) || (j + row + (side > 0 ? 1 : 0)) % 4 === 0) {
          planter(fittings, [x + sx - 0.531, 1.149, z + 0.073], 0.444, j + 26 * row + 31);
        } else {
          const cup = side < 0 ? panel : route;
          turn(
            station,
            cup,
            [
              [0.042, 0],
              [0.049, 0.005],
              [0.057, 0.126],
              [0.059, 0.132],
              [0.052, 0.135],
              [0.051, 0.111],
            ],
            "y",
            [-0.531, 1.149, 0.246],
            12,
          );
          tube(station, black, [-0.531, 1.26, 0.246], [-0.531, 1.264, 0.246], 0.051, 12);
          if (close)
            wire(
              station,
              cup,
              [
                [-0.58, 1.258, 0.246],
                [-0.62, 1.247, 0.246],
                [-0.616, 1.192, 0.246],
                [-0.58, 1.185, 0.246],
              ],
              0.008,
              8,
            );
        }
      }
    }
  }
  planter(fittings, [3.787, deckSurface, 5.01], 1.253, 18);
  planter(fittings, [-0.474, deckSurface, 3.222], 0.92, 71);
  planter(fittings, [-4.048, deckSurface, 0.274], 1.12, 89);
  ao(slab, [3.787, 0.336, 5.01], 1.591, 1.35);
  for (let i = 0; i < 4; i++) {
    const x = 5.4 + i * 0.77;
    box(fittings, panel, [0.638, 1.527, 0.72], [x, 1.09, 4.88]);
    for (let j = 0; j < 3; j++)
      box(fittings, steelwork, [0.413, 0.046, 0.059], [x, 0.649 + j * 0.391, 5.234]);
  }
  batch(slab);
  batch(soffit, true);
  batch(fittings, true);
  const dispose = seats(platform, chairs);
  const pendant = hangingLight(ceiling);
  room.traverse((o) => {
    if (o instanceof T.Mesh) o.castShadow = false;
  });
  platform.matrixAutoUpdate = ceiling.matrixAutoUpdate = false;
  function update(f: WorldFrame, stress = false) {
    const slope = story.matrix.elements[4];
    attachToSlab(platform.matrix, slope, deckSurface);
    attachToSlab(ceiling.matrix, slope, 3.04);
    platform.matrixWorldNeedsUpdate = ceiling.matrixWorldNeedsUpdate = true;
    pendant.rotation.set(
      stress ? -f.braceDepth : -f.pendantDepth,
      0,
      stress ? f.braceLamp : f.pendant,
      "ZXY",
    );
    monitors.update(f, stress);
  }
  return { room, update, dispose };
}
