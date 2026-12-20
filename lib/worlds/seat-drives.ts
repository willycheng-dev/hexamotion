import * as T from "three";
import { ServiceCable, seatLeadLength } from "../service-cable";
import { batch, box, glow, group, mat, placard, tube, turn } from "./experience-art";
import { SeatLeg, seatLegs, seatStock } from "./seat-kinematics";
import type { SeatBank } from "./auditorium";

const y = new T.Vector3(0, 1, 0),
  unit = new T.Vector3(1, 1, 1);
const invert = new T.Quaternion(1, 0, 0, 0);
const upperSize = new T.Vector3(1, 0.056 / 0.062, 1);

/** One toolpath per rigid part, repeated across the seat banks. No moving
 * part is stretched. The third row has a reverse, low service camera. */
function machine(count: number, near: boolean) {
  const alloy = mat(0xbfc8ce, 0.755, 0.241),
    boot = mat(0x17191e, 0.113, 0.549);
  const chrome = mat(0xf5fbff, 0.823, 0.164),
    ink = mat(0x273345, 0.65, 0.272);
  const brass = mat(0xe3a863, 0.665, 0.317),
    ceramic = mat(0xe75c23, 0.47, 0.313);
  const n = near ? 18 : 9;
  const stamp = (name: string, make: (g: T.Group) => void, capacity = count) => {
    const blank = new T.Group();
    make(blank);
    batch(blank, true);
    const mesh = blank.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    const stock = new T.InstancedMesh(mesh.geometry, mesh.material, capacity);
    stock.name = "Cinema • " + name;
    stock.frustumCulled = false;
    stock.castShadow = near;
    stock.receiveShadow = true;
    stock.instanceMatrix.setUsage(T.DynamicDrawUsage);
    return stock;
  };
  const socket = stamp(
    "Bearing seat",
    (g) => {
      tube(g, ink, [0, -0.062, 0], [0, -0.039, 0], 0.073, n, 0.068);
      tube(g, brass, [0, -0.042, 0], [0, -0.019, 0], 0.049, n, 0.042);
      if (near) {
        turn(
          g,
          boot,
          [
            [0.039, -0.033],
            [0.048, -0.028],
            [0.045, -0.015],
            [0.031, -0.013],
          ],
          "y",
          [0, 0, 0],
          n,
        );
        for (let j = 0; j < 6; j++) {
          const a = (j * Math.PI) / 3,
            x = 0.058 * Math.cos(a),
            z = 0.058 * Math.sin(a);
          tube(g, alloy, [x, -0.041, z], [x, -0.034, z], 0.0065, 6);
        }
      }
    },
    count * 2,
  );
  const ball = (g: T.Group) => {
    const m = new T.Mesh(new T.SphereGeometry(0.036, near ? 16 : 8, near ? 8 : 4), alloy);
    g.add(m);
  };
  const body = stamp("Fixed barrel", (g) => {
    ball(g);
    tube(g, chrome, [0, 0.017, 0], [0, 0.069, 0], 0.021, n);
    turn(
      g,
      ink,
      [
        [0.02, 0.058],
        [0.048, 0.061],
        [0.052, 0.069],
        [0.052, 0.238],
        [0.051, 0.248],
        [0.032, 0.251],
      ],
      "y",
      [0, 0, 0],
      n,
    );
    tube(g, brass, [0, 0.239, 0], [0, 0.259, 0], 0.054, n, 0.048);
    tube(g, boot, [0, 0.255, 0], [0, seatStock.baseEnd, 0], 0.046, n, 0.041);
    if (!near) tube(g, alloy, [0, 0.104, 0.047], [0, 0.104, 0.086], 0.014, 7, 0.008);
    if (near) {
      turn(
        g,
        alloy,
        [
          [0.051, 0.064],
          [0.056, 0.066],
          [0.056, 0.079],
          [0.051, 0.082],
        ],
        "y",
        [0, 0, 0],
        n,
      );
      for (const h of [0.083, 0.226]) tube(g, ceramic, [0, h, 0], [0, h + 0.008, 0], 0.053, n);
      for (const h of [0.256, 0.262, 0.268])
        tube(g, ink, [0, h, 0], [0, h + 0.0035, 0], 0.046 - (h - 0.256) * 0.185, n);
      for (let j = 0; j < 4; j++) {
        const a = ((j + 0.5) * Math.PI) / 2,
          x = 0.0525 * Math.cos(a),
          z = 0.0525 * Math.sin(a);
        tube(g, alloy, [x, 0.074, z], [x, 0.244, z], 0.0031, 7);
        tube(g, chrome, [x, 0.231, z], [x, 0.247, z], 0.006, 6);
      }
      tube(g, alloy, [0, 0.104, 0.047], [0, 0.104, 0.065], 0.016, 6);
      tube(g, boot, [0, 0.104, 0.062], [0, 0.104, 0.086], 0.011, 12, 0.0075);
      for (let j = 0; j < 3; j++)
        tube(g, brass, [0, 0.104, 0.065 + j * 0.005], [0, 0.104, 0.067 + j * 0.005], 0.011, 10);
    }
  });
  const middle = stamp("Floating sleeve", (g) => {
    tube(g, alloy, [0, -seatStock.middleLength, 0], [0, -0.008, 0], 0.032, n);
    turn(
      g,
      ink,
      [
        [0.032, -0.022],
        [0.038, -0.02],
        [0.038, -0.011],
        [0.03, -0.008],
        [0.029, 0.003],
        [0.02, 0.005],
      ],
      "y",
      [0, 0, 0],
      n,
    );
    if (near) tube(g, brass, [0, -0.017, 0], [0, -0.013, 0], 0.0385, n);
  });
  const rod = stamp("Polished rod", (g) => {
    ball(g);
    tube(g, chrome, [0, -seatStock.shaftLength, 0], [0, -0.019, 0], 0.019, n);
    tube(g, ink, [0, -0.064, 0], [0, -0.036, 0], 0.027, 8);
    if (near) tube(g, brass, [0, -0.067, 0], [0, -0.061, 0], 0.027, 14);
  });
  return { socket, body, middle, rod };
}

function plinth(scene: T.Scene, rows: SeatBank[]) {
  const stand = group(scene);
  const shoe = mat(0x15171c, 0.16, 0.714),
    iron = mat(0x394454, 0.57, 0.413),
    metal = mat(0x91989e, 0.766, 0.312),
    cu = mat(0xb77a47, 0.691, 0.36);
  const edge = glow(0x64dfe4, 0.874),
    amber = glow(0xee702f, 1.23);
  // Lower slab: top Y = -.583. Elastomer pads land on the stepped carpet.
  for (const { origin } of rows) {
    const frame = group(stand, origin.x, origin.y, origin.z);
    box(frame, iron, [3.74, 0.086, 1.27], [0, -0.626, 0], 0.028);
    for (const s of [-1, 1]) {
      box(frame, metal, [3.604, 0.008, 0.012], [0, -0.581, s * 0.601]);
      box(frame, shoe, [3.512, 0.0195, 0.134], [0, -0.67875, s * 0.459]);
      box(frame, edge, [0.012, 0.013, 0.782], [s * 1.87, -0.627, 0]);
      for (const j of [-1, 1]) {
        box(frame, cu, [0.046, 0.019, 0.094], [s * 1.868, -0.627, j * 0.479]);
        for (const k of [-1, 1])
          tube(
            frame,
            metal,
            [s * 1.775, -0.587, j * 0.474 + k * 0.031],
            [s * 1.775, -0.576, j * 0.474 + k * 0.031],
            0.011,
            6,
          );
      }
      // The front rail carries six stroke lamps and a recessed plate.
      for (let i = 0; i < 3; i++) {
        const x = (0.512 + 0.463 * i) * s;
        box(frame, shoe, [0.276, 0.037, 0.012], [x, -0.626, 0.636], 0.004);
        box(frame, amber, [0.014, 0.018, 0.009], [x - 0.114, -0.626, 0.641]);
      }
    }
    for (const { feed } of seatLegs) {
      const { x, z } = feed;
      tube(frame, metal, [x, -0.585, z], [x, -0.571, z], 0.021, 8);
      tube(frame, shoe, [x, -0.571, z], [x, -0.555, z], 0.013, 9, 0.008);
    }
  }
  batch(stand, true);
  const nameplate = group(scene);
  placard(nameplate, "HX   /   MOTION  D6", [0, 0, 0], 0.412, 0.055, "#eef1ef", "#12171d");
  const face = nameplate.children[0] as T.Mesh;
  const labels = new T.InstancedMesh(face.geometry, face.material, rows.length);
  labels.name = "Cinema • Data plate";
  rows.forEach(({ origin: p }, j) =>
    labels.setMatrixAt(j, new T.Matrix4().makeTranslation(p.x, p.y - 0.626, p.z + 0.637)),
  );
  nameplate.clear();
  scene.add(labels);
  const bars = new T.InstancedMesh(new T.BoxGeometry(1, 0.013, 0.004), edge, rows.length * 6);
  bars.instanceMatrix.setUsage(T.DynamicDrawUsage);
  bars.name = "Cinema • Stroke bank";
  bars.frustumCulled = false;
  scene.add(bars);
  return { labels, bars };
}

export function podMounts(scene: T.Scene, rows: SeatBank[]) {
  const { labels, bars } = plinth(scene, rows);
  const split = Math.max(0, rows.length - 2);
  const far = machine(6 * split, false),
    near = machine((rows.length - split) * 6, true);
  const sets = [...Object.values(far), ...Object.values(near)];
  scene.add(...sets);
  const legs = seatLegs.map((points) => new SeatLeg(points));
  // All six banks receive exactly the same command. Sweep the same cable
  // path once per leg and instance it at each row's neutral datum.
  const wires = legs.map(({ points }) => {
    const lead = new ServiceCable(seatLeadLength, points.side === 1 ? 1 : 0, "cinema");
    lead.material.color.set(0xb54a22);
    const wire = new T.InstancedMesh(lead.geometry, lead.material, rows.length);
    wire.frustumCulled = false;
    wire.receiveShadow = true;
    wire.name = "Cinema • Service loop";
    rows.forEach(({ origin }, i) =>
      wire.setMatrixAt(i, new T.Matrix4().makeTranslation(...origin.toArray())),
    );
    scene.add(wire);
    return { lead, wire };
  });
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    delta = new T.Vector3();
  const base = new T.Vector3(),
    tip = new T.Vector3(),
    travel = new T.Vector3(),
    identity = new T.Quaternion();
  const dial = new T.Vector3();
  return {
    update() {
      const { pod, origin } = rows[0];
      delta.subVectors(pod.position, origin);
      q.copy(pod.quaternion).multiply(invert);
      for (const [j, l] of legs.entries()) {
        l.solve(delta, pod.quaternion);
        const { points, direction, orientation, sleeve, bearing } = l;
        wires[j].lead.updateAnchors(l.connector, points.feed, l.outlet, y);
        const amount = 0.192 * T.MathUtils.clamp((l.length - 0.394) / 0.35, 0.025, 1);
        for (let i = 0; i < rows.length; i++) {
          const o = rows[i].origin;
          const { socket, body, middle, rod } = i < split ? far : near;
          const k = (i < split ? i : i - split) * 6 + j;
          base.addVectors(o, points.base);
          tip.addVectors(o, bearing);
          socket.setMatrixAt(k * 2, m.compose(base, identity, unit));
          socket.setMatrixAt(k * 2 + 1, m.compose(tip, q, upperSize));
          body.setMatrixAt(k, m.compose(base, orientation, unit));
          middle.setMatrixAt(
            k,
            m.compose(travel.copy(base).addScaledVector(direction, sleeve), orientation, unit),
          );
          rod.setMatrixAt(k, m.compose(tip, orientation, unit));
          // Maintain left-to-right correspondence with the lower ball seats.
          const order = points.slot === 0 ? 2 : points.slot - 1;
          const x = (0.512 + 0.463 * order) * points.side;
          dial.set(o.x + x - 0.094 + amount * 0.5, o.y - 0.626, o.z + 0.644);
          bars.setMatrixAt(6 * i + j, m.makeScale(amount, 1, 1).setPosition(dial));
        }
      }
      for (const p of sets) p.instanceMatrix.needsUpdate = true;
      bars.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      sets.forEach((p) => p.dispose());
      wires.forEach(({ wire }) => wire.dispose());
      labels.dispose();
      bars.dispose();
    },
  };
}
