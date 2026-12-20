import * as T from "three";
import { MAZE_BOUNDARY, mazeFloor, MAZES, type Wall, type Maze } from "./mazes";
import { dressAlloy } from "./alloy";
import { makeClevisSet } from "./machined-model";
import { type Geometry } from "./kinematics";
import { batch, box, glow, group, mat, mesh, tex, tube } from "./worlds/experience-art";
import { quietMotion } from "./render-profile";

const tau = Math.PI * 2;
const unlit = (color: number) => new T.MeshBasicMaterial({ color, toneMapped: false });
const enamel = (c: number, rough = 0.32) => dressAlloy(mat(c, 0.66, rough), false);

// The artwork shares a single coordinate system with the solver. Units below
// are mm. The UVs run continuously across every slab, including the split deck.
function etch(m: Maze) {
  return tex(
    (c, w, h) => {
      c.translate(w / 2, h / 2);
      c.scale(w / 600, h / 600);
      const stroke = (color: string, width: number, x: number, y: number, u: number, v: number) => {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(u, v);
        c.stroke();
      };
      const border = (a: number, r: number, ink: string, lw: number) => {
        c.lineWidth = lw;
        c.strokeStyle = ink;
        c.beginPath();
        c.roundRect(-a, -a, a * 2, a * 2, r);
        c.stroke();
      };
      const text = (
        message: string,
        x: number,
        y: number,
        size: number,
        ink: string,
        font = "600",
      ) => {
        c.fillStyle = ink;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = font + " " + size + "px Arial, sans-serif";
        c.fillText(message, x, y);
      };
      const number = MAZES.findIndex((q) => m.id === q.id) + 1;
      c.fillStyle = "#1e2a38";
      c.fillRect(-300, -300, 600, 600);
      for (let x = -420; x < 610; x += 4) stroke("#263342", 0.55, x, -300, x - 530, 300);
      border(292, 14, "#0c121c", 3);
      border(288, 11, "#7b8997", 0.75);
      border(285, 10, "#1c252d", 1.3);
      for (let i = 0; i < 4; i++) {
        c.save();
        c.rotate(i * Math.PI * 0.5);
        for (let j = -18; j <= 18; j++) {
          const x = j * 10;
          stroke(j % 5 ? "#586977" : "#acc0c7", j % 5 ? 0.74 : 1, x, -205, x, j % 5 ? -201 : -198);
        }
        for (const side of [-1, 1]) {
          stroke("#6b7c84", 0.6, side * 99, -247, side * 196, -247);
          stroke("#51616e", 0.5, side * 196, -247, side * 223, -221);
          for (let j = 0; j < 6; j++)
            stroke(
              j < 3 ? "#cf5b27" : "#bfcbd2",
              3.5,
              side * (162 + j * 6),
              -250,
              side * (158 + j * 6),
              -243,
            );
        }
        c.restore();
      }
      text("HEXAMOTION", 0, -245, 17, "#e2e6ea", "italic 900");
      text("P R E C I S I O N     •     P L A T F O R M", 0, -226, 5.4, "#b6cbd3");
      text("M A Z E    /    0" + number, 0, 234, 9, "#b9c3cb");
      text(m.id.toUpperCase(), 0, 253, 18, "#ef9465", "900");
      for (const dir of [-1, 1]) {
        c.save();
        c.rotate((Math.PI / 2) * dir);
        text(dir < 0 ? "HX–06      /      240 Hz" : "Ø 40     /     2.7 g", 0, -241, 10, "#9faeb7");
        c.restore();
      }
      c.fillStyle = "#162430";
      c.fillRect(-192, -192, 384, 384);
      for (let i = -9; i <= 9; i++) {
        stroke(i ? "#1e3141" : "#2c4354", 0.55, -183, i * 20, 183, i * 20);
        stroke(i ? "#1e3141" : "#2c4354", 0.55, i * 20, -183, i * 20, 183);
        for (let j = -9; j <= 9; j++) {
          c.fillStyle = i % 2 || j % 2 ? "#405567" : "#52677c";
          c.fillRect(i * 20 - 0.66, j * 20 - 0.66, 1.32, 1.32);
        }
      }
      border(180, 5, "#506272", 1.2);
      // A broken, low-contrast path is readable without a floating HUD.
      const route = [m.start, ...m.checkpoints, m.goal];
      for (let j = 1; j < route.length; j++) {
        const p = route[j - 1],
          q = route[j],
          dx = (q.x - p.x) * 1000,
          dy = (p.y - q.y) * 1000;
        const L = Math.hypot(dx, dy);
        c.save();
        c.translate(p.x * 1000, -p.y * 1000);
        c.rotate(Math.atan2(dy, dx));
        const k = Math.max(1, Math.floor((L - 56) / 19));
        for (let i = 0; i < k; i++) {
          const x = 28 + ((L - 56) * (i + 0.5)) / k;
          for (const a of [-1, 1]) stroke("#456879", 2.25, x - 1.75, 4.6 * a, x + 2, 0);
        }
        c.restore();
      }
      for (const w of [...MAZE_BOUNDARY, ...m.walls]) {
        c.save();
        c.shadowColor = "#010407";
        c.shadowBlur = 20;
        c.fillStyle = "#05090b";
        c.fillRect((w.x - w.w * 0.48) * 1000, (-w.y - w.d * 0.48) * 1000, w.w * 960, w.d * 960);
        c.restore();
      }
      for (const g of m.gates ?? []) {
        const y = -g.y * 1000;
        stroke("#080e14", 6, -102, y, 102, y);
        stroke("#9ca5ac", 1, -102, y, 102, y);
        for (let i = -8; i <= 8; i++) stroke("#cf864d", 0.82, i * 12, y - 9, i * 12, y - 5);
      }
      for (const hole of m.holes) {
        c.save();
        c.translate(hole.x * 1000, -hole.y * 1000);
        const a = hole.w * 500;
        border(a + 3, 4, "#160f15", 8);
        border(a + 2, 3, "#eb665b", 1.8);
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 5; j++)
            stroke("#e77f71", 2.8, -a + 6 + j * 7, -a - 9, -a + 2 + j * 7, -a - 5);
          c.rotate(Math.PI * 0.5);
        }
        c.restore();
      }
    },
    1536,
    1536,
  );
}

function face(m: Maze, parent: T.Group) {
  const finish = mat(0xffffff, 0.22, 0.54);
  finish.map = etch(m);
  for (const cell of mazeFloor(m)) {
    const g = new T.PlaneGeometry(cell.w, cell.d);
    const attr = g.getAttribute("position"),
      uv = g.getAttribute("uv");
    for (let j = 0; j < uv.count; j++)
      uv.setXY(j, (attr.getX(j) + cell.x) / 0.6 + 0.5, (attr.getY(j) + cell.y) / 0.6 + 0.5);
    mesh(parent, g, finish, cell.x, cell.y, 0.022);
  }
}

const screw = (
  parent: T.Group,
  steel: T.Material,
  black: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
) => {
  tube(parent, black, [x, y, z - 0.001], [x, y, z + 0.00035], r * 1.31, 22);
  tube(parent, steel, [x, y, z + 0.0003], [x, y, z + 0.0011], r, 22, r * 0.85);
  tube(parent, black, [x, y, z + 0.0011], [x, y, z + 0.0012], r * 0.49, 6);
};

function badge(n: number, last: boolean) {
  return tex(
    (c, w, h) => {
      c.translate(w / 2, h / 2);
      c.fillStyle = "white";
      c.textAlign = "center";
      c.textBaseline = "middle";
      if (last) {
        for (let i = -2; i < 2; i++)
          for (let j = -2; j < 2; j++) if ((i + j) % 2 === 0) c.fillRect(i * 22, j * 22, 22, 22);
      } else if (n > 0) {
        c.font = "bold 116px Arial";
        c.fillText(n.toString(), 0, 10);
      } else {
        c.beginPath();
        c.moveTo(-20, -40);
        c.lineTo(42, 0);
        c.lineTo(-20, 40);
        c.fill();
      }
    },
    160,
    160,
  );
}

export class MazeDeck {
  private readonly gates: T.Group[] = [];
  private readonly tokens: T.MeshBasicMaterial[] = [];
  private readonly halo = new T.Group();
  private readonly flare = unlit(0x59ffda);
  private readonly points;
  private readonly hazard = glow(0xe23f28, 1.82);
  private readonly motion = !quietMotion();
  private readonly lamps: T.MeshBasicMaterial[] = [];
  constructor(
    readonly spec: Maze,
    g: Geometry,
    root: T.Group,
  ) {
    const layer = group(root);
    const wallSilver = enamel(0xb6c5d0, 0.27),
      armour = enamel(0x4e606c),
      black = mat(0x080f17, 0.31, 0.5),
      gasket = mat(0x18212b, 0.25, 0.4),
      copper = enamel(0xd95822),
      ice = glow(0x70bed9, 0.61),
      orange = glow(0xff721e, 0.72),
      trim = enamel(0x7c8b99);
    root.add(makeClevisSet(g));
    // Mill the exact cutouts from both layers; no transparent cover on holes.
    for (const p of mazeFloor(spec)) {
      box(layer, gasket, [p.w, p.d, 0.036], [p.x, p.y, 0.002]);
      box(layer, armour, [p.w, p.d, 0.00185], [p.x, p.y, 0.020925]);
    }
    face(spec, layer);
    for (let j = 0; j < 4; j++) {
      const edge = group(layer);
      edge.rotation.z = (j * Math.PI) / 2;
      box(edge, gasket, [0.58, 0.013, 0.033], [0, 0.297, 0.003], 0.0036);
      box(edge, trim, [0.571, 0.008, 0.006], [0, 0.301, 0.015], 0.0013);
      box(edge, copper, [0.578, 0.006, 0.002], [0, 0.302, -0.003]);
      for (const s of [-1, 1]) {
        box(edge, black, [0.122, 0.004, 0.01], [s * 0.129, 0.303, 0.005], 0.0016);
        for (let i = -6; i <= 6; i++)
          box(edge, armour, [0.003, 0.001, 0.008], [s * 0.129 + i * 0.008, 0.305, 0.005]);
        screw(edge, wallSilver, black, s * 0.186, 0.264, 0.022, 0.0056);
      }
      const cap = group(edge, 0.268, 0.268, 0);
      box(cap, gasket, [0.076, 0.076, 0.042], [0, 0, 0.004], 0.008);
      box(cap, trim, [0.063, 0.063, 0.004], [0, 0, 0.024], 0.0019);
      box(cap, armour, [0.057, 0.057, 0.003], [0, 0, 0.0252], 0.0013);
      screw(cap, wallSilver, black, 0, 0, 0.027, 0.0125);
      for (const side of [-1, 1])
        screw(cap, wallSilver, black, side * 0.02, -side * 0.02, 0.027, 0.003);
    }
    const rail = (s: T.Group, w: Wall, type: "gate" | "wall" | "edge") => {
      const n = Math.max(w.w, w.d),
        a = Math.min(w.w, w.d),
        gate = type === "gate",
        rim = type === "edge";
      if (w.w < w.d) s.rotation.z = Math.PI / 2;
      box(s, black, [n, a, 0.055], [0, 0, 0.0495], 0.0016);
      box(
        s,
        gate ? copper : rim ? armour : trim,
        [n - 0.0006, a + 0.0001, 0.043],
        [0, 0, 0.0495],
        0.00155,
      );
      box(s, gate ? copper : wallSilver, [n - 0.0008, a, 0.006], [0, 0, 0.075], 0.00152);
      for (const k of [-1, 1]) {
        const x = k * (n * 0.5 - 0.0095);
        screw(s, wallSilver, black, x, 0, 0.078, 0.0034);
        box(s, black, [0.004, a * 1.01, 0.042], [x, 0, 0.05], 0.0008);
        box(
          s,
          gate ? orange : rim ? trim : ice,
          [n - 0.027, 0.0006, 0.0025],
          [0, (k * a) / 2, 0.065],
        );
        box(s, gasket, [n - 0.003, 0.0005, 0.003], [0, (k * a) / 2, 0.034]);
      }
      box(s, gasket, [n - 0.033, a * 0.54, 0.00035], [0, 0, 0.0782]);
      if (gate) {
        for (let i = -3; i <= 3; i++)
          box(s, orange, [0.00255, 0.0085, 0.00057], [0.0045 * i, 0, 0.0786]).rotation.z = 0.5;
      } else box(s, rim ? trim : ice, [n - 0.036, 0.002, 0.0004], [0, 0, 0.0786]);
    };
    for (const b of MAZE_BOUNDARY) rail(group(layer, b.x, b.y, 0), b, "edge");
    for (const b of spec.walls) rail(group(layer, b.x, b.y, 0), b, "wall");
    for (const b of spec.gates ?? []) {
      const slide = group(root, b.x, b.y, 0);
      rail(slide, b, "gate");
      batch(slide);
      this.gates.push(slide);
    }
    for (const h of spec.holes) {
      const well = group(layer, h.x, h.y);
      for (let j = 0; j < 4; j++) {
        const p = group(well);
        p.rotation.z = Math.PI * 0.5 * j;
        box(p, black, [h.w, 0.001, 0.034], [0, h.d / 2, 0.002]);
        for (let z = -0.013; z < 0.023; z += 0.0114)
          box(p, this.hazard, [h.w, 0.001, 0.0017], [0, h.d / 2 - 0.0004, z]);
      }
    }
    this.points = [spec.start, ...spec.checkpoints, spec.goal];
    for (const [i, p] of this.points.entries()) {
      const last = i === this.points.length - 1;
      mesh(layer, new T.CircleGeometry(0.026, 60), black, p.x, p.y, 0.02217);
      mesh(layer, new T.RingGeometry(0.024, 0.0255, 60), trim, p.x, p.y, 0.02223);
      const ink = unlit(0xcdddea);
      mesh(root, new T.RingGeometry(0.0217, 0.0234, 60), ink, p.x, p.y, 0.02237).castShadow = false;
      const letter = unlit(0xcdddea);
      letter.map = badge(i, last);
      letter.alphaTest = 0.38;
      mesh(root, new T.PlaneGeometry(0.036, 0.036), letter, p.x, p.y, 0.0225).castShadow = false;
      this.tokens.push(ink, letter);
    }
    for (let i = 0; i < spec.checkpoints.length; i++) {
      const x = (i - (spec.checkpoints.length - 1) / 2) * 0.023;
      const led = unlit(0x152331);
      this.lamps.push(led);
      box(layer, black, [0.019, 0.006, 0.001], [x, -0.214, 0.02275]);
      box(root, led, [0.016, 0.003, 0.0005], [x, -0.214, 0.0235]);
    }
    batch(layer);
    for (let i = 0; i < 4; i++) {
      mesh(
        this.halo,
        new T.RingGeometry(0.0243, 0.0282, 22, 1, (i * tau) / 4, tau * 0.177),
        this.flare,
      ).castShadow = false;
    }
    const aura = new T.MeshBasicMaterial({
      map: tex(
        (c, w, h) => {
          const grad = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
          grad.addColorStop(0, "rgba(255,255,255,.03)");
          grad.addColorStop(0.57, "rgba(255,255,255,.3)");
          grad.addColorStop(0.69, "rgba(255,255,255,.47)");
          grad.addColorStop(1, "rgba(255,255,255,0)");
          c.fillStyle = grad;
          c.fillRect(0, 0, w, h);
        },
        160,
        160,
      ),
      transparent: true,
      opacity: 0.84,
      toneMapped: false,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    this.aura = aura;
    mesh(this.halo, new T.PlaneGeometry(0.081, 0.081), aura, 0, 0, 0.00015).castShadow = false;
    root.add(this.halo);
  }
  private readonly aura: T.MeshBasicMaterial;
  update(next: number, time: number, offsets: number[]) {
    this.gates.forEach((g, i) => {
      g.position.x = this.spec.gates![i].x + (offsets[i] ?? 0);
    });
    const pulse = this.motion ? Math.sin(time * 3.8) : 0;
    this.hazard.emissiveIntensity = 1.55 + pulse * 0.31;
    this.lamps.forEach((m, i) =>
      m.color.setHex(i < next ? 0x45ffca : i === next ? 0x90d8dc : 0x404c5a),
    );
    const active = next + 1;
    this.points.forEach((p, i) => {
      const last = i === this.points.length - 1,
        lit = active === i;
      const color = lit
        ? last
          ? 0xffc25a
          : 0x5fffd0
        : last
          ? 0xecad54
          : i === 0
            ? 0x677080
            : active > i
              ? 0x499789
              : 0x708aa3;
      this.tokens[i * 2].color.setHex(color);
      this.tokens[i * 2 + 1].color.setHex(
        lit ? 0xffffff : last ? 0xffcf78 : active > i ? 0x75938b : 0xc8d9ea,
      );
      if (!lit) return;
      this.flare.color.setHex(color);
      this.aura.color.setHex(color);
      this.halo.position.set(p.x, p.y, 0.02287);
      this.halo.rotation.z = this.motion ? time * 1.18 : 0;
      this.halo.scale.setScalar(1.013 + pulse * 0.045);
    });
  }
}
