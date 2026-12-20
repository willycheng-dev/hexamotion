import { photograph } from "./decode";
import { laboratory } from "./force-room";
import { supportSpan, supportShare } from "./stance-model";
import { source as soundAt } from "./acoustics";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { defaultView, type Optics, type WorldFrame, type WorldView } from "./types";
import { frame as shot, portrait } from "./shot";
import { instrumentReader, onTape, type InstrumentPoint } from "./measure-feed";
import { overheadSupport } from "./lab-sling";
import { fitShoes } from "./gait-shoe";
import { plantarIK, posturalPose } from "./foot-plant";
import { balanceLab, gripSurface } from "./balance-lab";
import {
  batch,
  box,
  finishTexture,
  instrumentTexture,
  glow,
  group,
  mat,
  mesh,
  oval,
  placard,
  ring,
  seeded,
  sun,
  tex,
  tube,
  v,
  wire,
  type XYZ,
} from "./experience-art";

function aimBone(model: T.Object3D, name: string, tip: string, toward: T.Vector3) {
  const bone = model.getObjectByName(name),
    end = model.getObjectByName(tip);
  if (!bone || !end || !bone.parent) return;
  model.updateWorldMatrix(true, true);
  const direction = end.getWorldPosition(v()).sub(bone.getWorldPosition(v())).normalize();
  const delta = new T.Quaternion().setFromUnitVectors(direction, toward.clone().normalize());
  const transform = bone.parent.getWorldQuaternion(new T.Quaternion());
  bone.quaternion.premultiply(transform.clone().invert().multiply(delta).multiply(transform));
  model.updateWorldMatrix(true, true);
}
function releaseDetached(root: T.Object3D) {
  const gs = new Set<T.BufferGeometry>(),
    mats = new Set<T.Material>(),
    textures = new Set<T.Texture>();
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      gs.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        mats.add(m);
        for (const t of Object.values(m)) if (t instanceof T.Texture) textures.add(t);
      }
    }
  });
  gs.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
}
export function createWorld(manager?: T.LoadingManager): WorldView {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(39, 2, 0.03, 60),
    loader = new T.TextureLoader(manager);
  scene.background = new T.Color("#ccd6db");
  scene.environmentIntensity = 0.428;
  scene.add(new T.HemisphereLight("#f2fbff", "#b1a79b", 0.921));
  const key = sun(scene, [-5.1, 4.911, -6.9], 3.625, "#ffedd2", 4.31);
  key.target.position.set(0.077, 0.434, 0.078);
  key.shadow.camera.far = 17;
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.radius = 3.152;
  const fill = new T.PointLight(0xe7f4ff, 8.98, 6.33, 1.793);
  fill.position.set(0.811, 2.611, 2.257);
  scene.add(fill);
  key.shadow.normalBias = 0.0041;
  key.shadow.bias = -0.000099;
  const set = group(scene),
    wall = mat("#c8d0cd", 0.034, 0.83),
    aqua = mat("#307c83", 0.33, 0.56),
    ink = mat("#27373c", 0.46, 0.46),
    dark = mat("#35414a", 0.36, 0.56),
    steel = mat("#b8c5c6", 0.8, 0.29),
    grey = mat("#899498", 0.52, 0.53),
    white = mat("#dce1dd", 0.27, 0.47),
    wood = mat("#b3997d", 0.1, 0.74),
    strap = mat("#263746", 0.11, 0.79),
    seam = mat("#d68454", 0.19, 0.65),
    lime = glow("#74d1b1", 0.4);
  const rubberMap = tex(
    (c, w, h) => {
      c.fillStyle = "#a2aaa5";
      c.fillRect(0, 0, w, h);
      const rnd = seeded(45);
      for (let i = 0; i < 30000; i++) {
        const q = Math.trunc(65 + rnd() * 170);
        c.fillStyle = "rgba(" + q + "," + q + "," + q + ",.198)";
        c.fillRect(rnd() * w, rnd() * h, rnd() * 2 + 0.5, rnd() * 1.5 + 0.5);
      }
    },
    256,
    256,
  );
  rubberMap.wrapS = rubberMap.wrapT = T.RepeatWrapping;
  rubberMap.repeat.set(8, 8);
  const rubber = new T.MeshStandardMaterial({
    map: rubberMap,
    color: "#879b9c",
    roughness: 0.729,
    bumpMap: rubberMap,
    bumpScale: 0.00021,
  });
  box(set, rubber, [12, 0.19, 10], [0, -0.132, 0]);
  // Cut a real opening in the back wall. Let the window bars and blind
  // slats cast a single continuous field of light across the clinical room.
  for (const [x, y, w, h] of [
    [0, 0.589, 12, 1.48],
    [0, 3.145, 12, 1.23],
    [-4.98, 1.93, 2.04, 1.2],
    [2.64, 1.93, 6.72, 1.2],
  ]) {
    box(set, wall, [w, h, 0.15], [x, y, -3]);
  }
  box(set, wall, [0.15, 3.9, 9], [-4.55, 1.81, 0.25]);
  for (const y of [0.17, 1.06, 2.78])
    box(set, y === 1.06 ? wood : white, [10.4, 0.055, 0.09], [0, y, -2.88]);
  // Wall storage, work surface, drawers, rolled exercise mats and daylight clerestory.
  for (let i = 0; i < 5; i++) {
    const x = -3.93 + i * 0.61;
    box(set, white, [0.6, 0.73, 0.51], [x, 0.36, -2.52], 0.012);
    for (let j = 0; j < 2; j++) {
      box(set, grey, [0.5, 0.008, 0.024], [x, 0.28 + j * 0.28, -2.257]);
      tube(
        set,
        steel,
        [x - 0.091, 0.47 + j * 0.22, -2.235],
        [x + 0.091, 0.47 + j * 0.22, -2.235],
        0.011,
      );
    }
  }
  box(set, ink, [3.019, 0.095, 0.454], [-2.709, 0, -2.561]);
  box(set, wood, [3.37, 0.058, 0.68], [-2.78, 0.766, -2.55], 0.012);
  for (let i = 0; i < 3; i++) {
    const m = [aqua, grey, white][i];
    tube(set, m, [-3.44, 0.879 + i * 0.16, -2.57], [-2.89, 0.879 + i * 0.16, -2.57], 0.075, 18);
    box(set, steel, [0.608, 0.009, 0.215], [-3.165, 0.799 + i * 0.16, -2.57]);
    for (const side of [-1, 1]) {
      box(set, grey, [0.619, 0.016, 0.009], [-3.165, 0.807 + i * 0.16, -2.57 + side * 0.104]);
      if (!i)
        for (const x of [-3.466, -2.864])
          tube(
            set,
            steel,
            [x, 0.794, -2.57 + side * 0.087],
            [x, 1.241, -2.57 + side * 0.087],
            0.008,
            10,
          );
    }
    ring(set, ink, 0.027, 0.006, "x", [-2.891, 0.879 + i * 0.16, -2.57]);
  }
  const door = group(set, -4.453, 0, -0.95);
  box(door, grey, [0.052, 2.28, 1.07], [0, 1.05, 0], 0.012);
  box(door, wood, [0.061, 2.2, 1.0], [0.012, 1.02, 0], 0.007);
  box(door, ink, [0.067, 0.78, 0.36], [0.028, 1.55, 0]);
  box(
    door,
    new T.MeshStandardMaterial({ color: "#a7b8b4", roughness: 0.23, metalness: 0.17 }),
    [0.069, 0.7, 0.3],
    [0.033, 1.55, 0],
  );
  tube(door, steel, [0.09, 0.98, -0.36], [0.09, 0.98, -0.17], 0.022, 12);
  box(door, grey, [0.045, 0.135, 0.07], [0.057, 0.98, -0.34], 0.01);
  const pad = group(set, -2.229, -0.022, -1.88);
  for (let i = 0; i < 2; i++) {
    const z = i * 0.42;
    const ball = oval(
      pad,
      i ? aqua : mat("#c8885b", 0.1, 0.65),
      [0.295, 0.295, 0.295],
      [-0.25 + i * 0.45, 0.28, z],
    );
    for (let k = -2; k <= 2; k++) {
      const y = k * 0.062,
        r = Math.sqrt(0.295 * 0.295 - y * y);
      ring(pad, i ? grey : wood, r, 0.0037, "y", [ball.position.x, ball.position.y + y, z]);
    }
  }
  const outside = finishTexture(photograph(loader, "/worlds/driving/horizon.jpg"));
  outside.offset.set(0.31, 0.44);
  outside.repeat.set(0.12, 0.16);
  const pane = new T.MeshBasicMaterial({ map: outside, color: "#eefffa" });
  pane.color.multiplyScalar(1.94);
  const glass = mesh(scene, new T.PlaneGeometry(3.28, 1.255), pane, -2.34, 1.93, -3.02);
  glass.receiveShadow = glass.castShadow = false;
  const frame = group(set, -2.34, 1.93, -2.87);
  for (const s of [-1, 1]) {
    box(frame, ink, [0.049, 1.217, 0.151], [s * 1.598, 0, -0.041]);
    box(frame, ink, [3.247, 0.047, 0.12], [0, 0.575 * s, 0]);
    box(frame, white, [3.384, 0.045, 0.18], [0, 0.634 * s, 0.009]);
    box(frame, white, [0.059, 1.238, 0.19], [s * 1.659, 0.001, 0.014]);
  }
  for (let k = 0; k < 6; k++) {
    box(frame, white, [3.219, 0.012, 0.061], [0, 0.531 - k * 0.047, 0.109]).rotation.x = -0.283;
  }
  for (const x of [-1.391, -0.319, 0.371, 1.391])
    tube(frame, grey, [x, 0.253, 0.114], [x, 0.592, 0.114], 0.003, 6);
  box(frame, white, [3.38, 0.072, 0.166], [0, 0.59, 0.097], 0.016);
  for (const xx of [-1.57, -0.52, 0.52, 1.57])
    box(frame, white, [0.045, 1.13, 0.065], [xx, 0, 0.04]);
  box(frame, white, [3.34, 0.067, 0.23], [0, -0.6, 0.031]);
  // Original printed calibration reference, a quiet but recognizable clinical detail.
  const chart = tex(
    (c, w, h) => {
      c.fillStyle = "#e8ece6";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#315b65";
      c.font = "bold 30px Arial";
      c.fillText("POSTURE", 24, 46);
      c.fillStyle = "#839291";
      for (let y = 78; y < h - 15; y += 18) {
        c.fillRect(22, y, 17, 1.4);
        c.fillRect(w - 38, y, 16, 1.4);
      }
      c.strokeStyle = "#377c82";
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(w * 0.5, 126);
      c.lineTo(w * 0.5, 240);
      c.moveTo(w * 0.34, 182);
      c.lineTo(w * 0.5, 156);
      c.lineTo(w * 0.67, 181);
      c.moveTo(w * 0.5, 239);
      c.lineTo(w * 0.39, 301);
      c.moveTo(w * 0.5, 239);
      c.lineTo(w * 0.61, 301);
      c.stroke();
      c.beginPath();
      c.arc(w * 0.5, 113, 15, 0, 2 * Math.PI);
      c.stroke();
    },
    220,
    340,
  );
  box(set, wood, [0.66, 0.95, 0.035], [1.18, 1.77, -2.88]);
  box(set, new T.MeshBasicMaterial({ map: chart }), [0.61, 0.9, 0.036], [1.18, 1.77, -2.857]);
  const monitor = group(set, 1.41, 0, -0.5);
  for (const x of [-0.265, 0.265])
    for (const z of [-0.177, 0.177]) tube(monitor, ink, [x, -0.037, z], [x, 0.011, z], 0.034, 16);
  box(monitor, grey, [0.7, 0.07, 0.53], [0, 0.025, 0], 0.03);
  tube(monitor, steel, [0, 0.045, -0.075], [0, 1.38, -0.075], 0.053);
  box(monitor, ink, [1.02, 0.62, 0.061], [0, 1.63, 0], 0.032);
  box(monitor, aqua, [0.83, 0.031, 0.047], [0, 1.288, 0.003], 0.006);
  const display = instrumentTexture(512, 286);
  const displayMat = new T.MeshBasicMaterial({ map: display, toneMapped: false });
  mesh(monitor, new T.PlaneGeometry(0.958, 0.541), displayMat, 0, 1.631, 0.038);
  monitor.rotation.y = -0.23;
  const panel = group(set, 0, 0, 0);
  box(panel, grey, [1.38, 0.099, 1.22], [0, 0.012, 0], 0.062);
  box(panel, ink, [1.24, 0.115, 1.09], [0, 0.091, 0], 0.053);
  for (const x of [-0.53, 0.53])
    for (const z of [-0.43, 0.43]) {
      tube(panel, steel, [x, 0.118, z], [x, 0.19, z], 0.042, 12);
      tube(panel, dark, [x, 0.133, z], [x, 0.16, z], 0.055, 12);
    }
  placard(panel, "HX  FORCE  PLATE", [0, 0.048, 0.614], 0.38, 0.04, "#afc3c0", "#374447");
  for (const x of [-0.7, 0.7]) {
    for (const z of [-0.54, 0.53]) {
      box(set, grey, [0.198, 0.09, 0.185], [x, 0.0, z], 0.023);
      tube(set, white, [x, 0.02, z], [x, 1.01, z], 0.036, 14);
    }
    wire(
      set,
      steel,
      [
        [x, 0.96, 0.55],
        [x, 1.06, 0.55],
        [x, 1.1, 0.45],
        [x, 1.1, -0.42],
        [x, 1.04, -0.54],
        [x, 0.96, -0.54],
      ],
      0.031,
      28,
    );
  }
  const ruler = tex(
    (c, w, h) => {
      c.fillStyle = "#c4ccca";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#526366";
      for (let j = 1; j < 80; j++) {
        const yy = h - (j * h) / 81;
        c.fillRect(0, yy, j % 5 === 0 ? w * 0.6 : w * 0.27, j % 5 === 0 ? 3 : 1.4);
      }
    },
    50,
    512,
  );
  mesh(
    set,
    new T.PlaneGeometry(0.043, 1.64),
    new T.MeshStandardMaterial({ map: ruler, metalness: 0.27, roughness: 0.54 }),
    -0.84,
    1.32,
    -0.624,
  );
  // Independent overhead rail and belay trolley.
  for (const x of [-0.84, 0.84]) {
    box(set, white, [0.093, 2.37, 0.13], [x, 1.16, -0.71], 0.012);
    box(set, aqua, [0.108, 0.31, 0.14], [x, 0.19, -0.71], 0.012);
    tube(set, steel, [x, 0.06, -1.41], [x, 0.06, -0.59], 0.051);
  }
  box(set, white, [1.78, 0.145, 0.17], [0, 2.37, -0.71], 0.018);
  box(set, grey, [0.1, 0.11, 1.03], [0, 2.39, -0.31]);
  box(set, ink, [0.27, 0.13, 0.23], [0.005, 2.306, -0.004], 0.025);
  box(set, ink, [0.133, 0.021, 0.084], [0, 2.24, 0], 0.006);
  laboratory(set, door, monitor);
  batch(set);
  const deck = group(scene),
    mobile = group(deck, 0, 0.249, 0),
    upholstery = group(mobile);
  box(upholstery, white, [1.2, 0.07, 1.02], [0, -0.053, 0], 0.047);
  box(upholstery, gripSurface(), [1.16, 0.044, 0.976], [0, -0.008, 0], 0.039);
  for (const s of [-1, 1]) {
    box(upholstery, aqua, [0.027, 0.004, 0.79], [s * 0.51, 0.017, 0]);
    box(upholstery, grey, [0.34, 0.004, 0.008], [s * 0.277, 0.017, 0.32]);
  }
  for (let i = -4; i < 5; i++) {
    box(upholstery, grey, [0.012, 0.005, 0.048], [i * 0.102, 0.017, 0.445]);
    box(upholstery, grey, [0.012, 0.005, 0.03], [i * 0.102, 0.017, -0.45]);
  }
  box(upholstery, lime, [0.07, 0.016, 0.011], [0.46, -0.035, 0.51]);
  batch(upholstery);
  const stance = group(mobile, 0.005, 0.014, 0),
    actor = group(stance);
  let balancePose: ReturnType<typeof posturalPose> | undefined;
  let lock: ReturnType<typeof plantarIK> | undefined;
  let disposed = false;
  deck.name = "Measured support platform";
  stance.name = "Participant postural response";
  const avatarLoader = new GLTFLoader(manager);
  avatarLoader.load("/worlds/balance/participant.glb", ({ scene: model }) => {
    if (disposed) {
      releaseDetached(model);
      return;
    }
    deck.position.set(0, 0, 0);
    mobile.rotation.set(0, 0, 0);
    stance.rotation.set(0, 0, 0);
    actor.add(model);
    model.updateWorldMatrix(true, true);
    model.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        for (const material of Array.isArray(o.material) ? o.material : [o.material])
          if (material instanceof T.MeshStandardMaterial) {
            material.roughness = Math.max(0.67, material.roughness);
            material.metalness = 0;
          }
      }
    });
    const compute = () => {
      scene.updateMatrixWorld(true);
      return new T.Box3().setFromObject(model, true);
    };
    const raw = compute(),
      h = raw.max.y - raw.min.y;
    model.scale.multiplyScalar(1.73 / Math.max(h, 0.0001));
    model.updateWorldMatrix(true, true);
    const l = model.getObjectByName("LeftArm"),
      r = model.getObjectByName("RightArm");
    if (l && r) {
      const side = l.getWorldPosition(v()).sub(r.getWorldPosition(v()));
      model.rotation.y += Math.atan2(side.z, side.x);
    }
    for (const [side, sign] of [
      ["Left", 1],
      ["Right", -1],
    ] as const) {
      aimBone(model, side + "Arm", side + "ForeArm", v(0.27 * sign, -0.94, 0.11));
      aimBone(model, side + "ForeArm", side + "Hand", v(0.205 * sign, -0.88, 0.37));
    }
    model.updateWorldMatrix(true, true);
    const bounds = compute(),
      origin = actor.getWorldPosition(v());
    model.position.sub(
      v(
        (bounds.min.x + bounds.max.x) / 2 - origin.x,
        bounds.min.y - origin.y,
        (bounds.min.z + bounds.max.z) / 2 - origin.z,
      ),
    );
    model.updateWorldMatrix(true, true);
    lock = plantarIK(model, stance, mobile);
    fitShoes(mobile, lock.legs);
    balancePose = posturalPose(model, stance);
    lab.fit(lock.legs.map((o) => o.plant));
  });
  const belts = group(stance);
  const waist = turnBelt();
  function turnBelt() {
    const band = mesh(
      belts,
      new T.CylinderGeometry(1, 1, 0.118, 30, 1, true),
      strap,
      0,
      0.977,
      0.0,
    );
    band.scale.set(0.215, 1, 0.145);
    return band;
  }
  waist.rotation.y = 0.06;
  for (const s of [-1, 1]) {
    const strapPath: XYZ[] = [
      [s * 0.161, 0.962, 0.122],
      [s * 0.143, 1.131, 0.123],
      [s * 0.149, 1.326, 0.095],
      [s * 0.154, 1.379, -0.004],
      [s * 0.142, 1.272, -0.118],
      [s * 0.102, 1.006, -0.142],
    ];
    wire(belts, strap, strapPath, 0.025, 26);
    wire(
      belts,
      seam,
      strapPath.map(([x, y, z]) => [x + s * 0.016, y, z] as XYZ),
      0.005,
      24,
    );
  }
  box(belts, grey, [0.096, 0.055, 0.014], [0, 0.978, 0.154], 0.009);
  batch(belts);
  mobile.name = "Mobile deck";
  const lab = balanceLab(scene, mobile, belts);
  const tension = overheadSupport(scene, belts);
  const ctx = display.ink;
  const history: InstrumentPoint[] = [];
  let displayTime = -Infinity,
    showCentre = false;
  const consume = instrumentReader();
  function observe(p: InstrumentPoint) {
    if (p.t < (history.at(-1)?.t ?? -1)) history.length = 0;
    history.push({ ...p });
    while (history.length && p.t - history[0].t > 5) history.shift();
  }
  function graph(f: WorldFrame, centre: boolean) {
    const w = 512,
      h = 286;
    const load = Math.round(100 * supportShare(f.copX));
    ctx.fillStyle = "#0c202a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#8fcbc4";
    ctx.font = "bold 19px Arial";
    ctx.fillText(centre ? "PRESSURE CENTRE   /   EST." : "SUPPORT SURFACE", 20, 29);
    ctx.strokeStyle = "#37555a";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const x = 20 + i * 31.5;
      ctx.beginPath();
      ctx.moveTo(x, 47);
      ctx.lineTo(x, 260);
      ctx.stroke();
    }
    for (let j = 0; j <= 6; j++) {
      const y = 48 + j * 35;
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(273, y);
      ctx.stroke();
    }
    const coords = (x: number, y: number) =>
      centre
        ? ([147 + x * 0.656, 152 + y * 0.656] as const)
        : ([147 + x * 2.43, 152 - y * 2.35] as const);
    if (centre) {
      // Front view: subject's right appears on the left. Two load cells
      // have a fixed effective spacing of 279 mm. Coordinates use mm.
      for (const side of [-1, 1]) {
        const [x, y] = coords(side * supportSpan * 500, 0);
        const share = side < 0 ? load : 100 - load;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-side * 0.072);
        ctx.beginPath();
        ctx.moveTo(0, 80);
        ctx.bezierCurveTo(32, 77, 17, 46, 23, 8);
        ctx.bezierCurveTo(26, -18, 44, -76, 1, -80);
        ctx.bezierCurveTo(-44, -86, -31, -21, -28, 1);
        ctx.bezierCurveTo(-23, 47, -28, 79, 0, 80);
        ctx.strokeStyle = side < 0 ? "#61cccc" : "#da9853";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.save();
        ctx.clip();
        const z = f.copZ * 1000;
        for (const [bias, amount] of [
          [-43, 0.5 - z / 220],
          [47, 0.5 + z / 220],
        ]) {
          const hot = ctx.createRadialGradient(0, bias, 0, 0, bias, 50);
          hot.addColorStop(0, side < 0 ? "#c0fff6" : "#ffe1b6");
          hot.addColorStop(0.39, side < 0 ? "#56d7d1" : "#ed9e4d");
          hot.addColorStop(1, "#0d314000");
          ctx.globalAlpha = Math.min(1, 0.12 + share * 0.022 * amount);
          ctx.fillStyle = hot;
          ctx.fillRect(-40, bias - 52, 80, 104);
        }
        ctx.restore();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(147, 152, 22, 0, Math.PI * 2);
      ctx.strokeStyle = "#6892a1";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.strokeStyle = centre ? "#9feef3" : "#9dc6ab";
    ctx.lineWidth = 3;
    ctx.beginPath();
    history.forEach((p, i) => {
      const point = centre ? coords(p.z, p.w ?? 0) : coords(p.x, p.y);
      if (i === 0) ctx.moveTo(...point);
      else ctx.lineTo(...point);
    });
    ctx.stroke();
    const dp = centre ? coords(f.copX * 1000, f.copZ * 1000) : coords(f.planeX, f.planeY);
    ctx.fillStyle = "#eab37b";
    ctx.beginPath();
    ctx.arc(...dp, 7, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = "#e2eee7";
    ctx.font = "bold 49px monospace";
    ctx.fillText((centre ? 1000 * Math.hypot(f.copX, f.copZ) : f.metric).toFixed(1), 302, 137, 185);
    ctx.font = "19px monospace";
    ctx.fillStyle = "#9dd3c7";
    ctx.fillText("mm", 307, 166);
    ctx.fillStyle = "#95b1ae";
    ctx.font = "15px Arial";
    ctx.fillText(centre ? "COP OFFSET" : "PLATE TRAVEL", 303, 94);
    ctx.fillStyle = "#cae7eb";
    ctx.font = "bold 16px Consolas";
    ctx.fillText(centre ? "COP   ·   5 s" : "X / Y   ·   5 s", 303, 56);
    ctx.fillStyle = "#84cdda";
    ctx.font = "bold 13px Consolas";
    ctx.fillText("EST.  LOAD  R / L", 303, 204);
    ctx.fillStyle = "#f3bc7a";
    ctx.fillRect(303, 221, 171, 8);
    ctx.fillStyle = "#68dfdf";
    ctx.fillRect(303, 221, 1.71 * load, 8);
    ctx.fillStyle = "#d1e6e4";
    ctx.font = "bold 20px Consolas";
    ctx.fillText(load + "  /  " + (100 - load) + " %", 303, 258);
    display.publish();
  }
  const optics: Optics = {
    contrast: 1.142,
    saturation: 0.912,
    exposure: 0.861,
    bloom: 0.067,
    vignette: 0.238,
  };
  return {
    scene,
    camera,
    optics,
    sources: [
      soundAt(mobile, 4, -supportSpan / 2, 0.014, 0),
      soundAt(monitor, 4, 0, 1.57, 0),
      soundAt(mobile, 4, supportSpan / 2, 0.014, 0),
    ],
    update(f, aspect, prefs = defaultView) {
      if (
        !consume(f, observe, ({ oldest, end }) => {
          history.length = 0;
          displayTime = -Infinity;
          return Math.max(oldest, end - 610);
        })
      )
        observe({ x: f.planeX, y: f.planeY, t: f.t, z: 1000 * f.copX, w: 1000 * f.copZ });
      deck.position.set(f.deckX, f.deckZ, -f.deckY);
      mobile.rotation.set(f.deckRoll, -f.deckYaw, -f.deckPitch, "YZX");
      balancePose?.(f);
      lock?.update(f);
      lab.update(f, prefs.variant !== 1);
      const centre = prefs.variant !== 1;
      if (
        display.fit(prefs.camera === 3 ? 1.75 : prefs.tier === 2 ? 1 : 0.625) ||
        showCentre !== centre ||
        onTape(f) ||
        Math.abs(f.t - displayTime) >= 1 / 24
      ) {
        showCentre = centre;
        displayTime = onTape(f) ? -Infinity : f.t;
        graph(f, centre);
      }
      tension();
      const q = portrait(aspect);
      optics.aperture = 0.234;
      switch (prefs.camera) {
        case 1:
          optics.focus = shot(camera, aspect, [-3.826, 1.367, 0.491], [0, 1.142, 0], 39, 0.712);
          optics.aperture = 0.534;
          break;
        case 2:
          optics.focus = shot(
            camera,
            aspect,
            [0.119 - 0.11 * q, 0.936 + 0.346 * q, 0.838],
            [0, 0.263, 0.098],
            43,
            1.029,
          );
          optics.aperture = 0.258;
          break;
        case 3:
          optics.focus = shot(
            camera,
            aspect,
            [1.171, 1.694, 0.738],
            [1.413, 1.624, -0.483],
            32,
            1.704,
          );
          optics.aperture = 0.497;
          break;
        default:
          optics.focus = shot(
            camera,
            aspect,
            [2.751 - 1.4 * q, 1.578 + q * 0.133, 4.373],
            [0.257, 1.193, -0.069],
            33.862,
            1.304,
          );
      }
    },
    dispose() {
      disposed = true;
      display.dispose();
    },
  };
}
