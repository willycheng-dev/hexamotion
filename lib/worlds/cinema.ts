import { photograph } from "./decode";
import { source as soundAt } from "./acoustics";
import * as T from "three";
import { defaultView, type Optics, type WorldView } from "./types";
import { frame, cabin, portrait } from "./shot";
import { alpineHeight, CoasterPath } from "./coaster-path";
import { coaster } from "./alpine-ride";
import { valleyMap, elevationField } from "./alpine-lake";
import { poseSeats } from "./seat-kinematics";
import { auditorium, seatTrim, patrons } from "./auditorium";
import {
  batch,
  box,
  finishTexture,
  glow,
  group,
  mat,
  mesh,
  oval,
  placard,
  ring,
  seeded,
  tex,
  wire,
  type XYZ,
} from "./experience-art";

function buildFilm(manager?: T.LoadingManager) {
  const film = new T.Scene(),
    cam = new T.PerspectiveCamera(62, 2.12, 0.045, 2400),
    loader = new T.TextureLoader(manager);
  let revision = 0;
  const sky = finishTexture(
    loader.load("/worlds/flight/alpine-sky.webp", () => {
      revision++;
    }),
  );
  sky.mapping = T.EquirectangularReflectionMapping;
  film.background = sky;
  film.backgroundIntensity = 0.97;
  film.fog = new T.FogExp2("#9fbbc5", 0.0016);
  const ortho = finishTexture(
    photograph(loader, "/worlds/flight/oberland.webp", () => {
      revision++;
    }),
  );
  const terrain = new T.PlaneGeometry(1420, 1420, 256, 256).rotateX(-Math.PI / 2);
  const grass = finishTexture(loader.load("/worlds/driving/grass.jpg", () => revision++));
  grass.wrapS = grass.wrapT = T.RepeatWrapping;
  const broadleaf = finishTexture(
    loader.load("/worlds/seismic/tree_small_02.webp", () => revision++),
  );
  const field = elevationField();
  const valley = valleyMap(ortho, grass, sky, field.height);
  const summit = new T.Mesh(terrain, valley);
  film.add(summit);
  let dem: Uint16Array | null = null;
  const abort = new AbortController();
  let disposed = false;
  const alignment = new CoasterPath();
  const height = (x: number, z: number) => (dem ? alpineHeight(dem, x, z) : 38);
  const ride = coaster(film, cam, valley, alignment, height, broadleaf);
  const url = "/worlds/flight/oberland.elev";
  manager?.itemStart(url);
  void fetch(url, { signal: abort.signal })
    .then((r) => {
      if (!r.ok) throw new Error("DEM");
      return r.arrayBuffer();
    })
    .then((b) => {
      if (disposed) return;
      dem = new Uint16Array(b);
      if (dem.length !== 257 * 257) throw new Error("DEM dimensions");
      const p = terrain.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, (dem[i] * 1420) / 40320);
      p.needsUpdate = true;
      terrain.computeBoundingSphere();
      terrain.computeVertexNormals();
      field.bake(dem);
      alignment.fit(height);
      ride.make();
      revision++;
    })
    .catch(() => {
      if (!disposed) manager?.itemError(url);
    })
    .finally(() => manager?.itemEnd(url));
  const target = new T.WebGLRenderTarget(1024, 412, {
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: true,
  });
  target.texture.colorSpace = T.SRGBColorSpace;
  return {
    target,
    scene: film,
    camera: cam,
    update: ride.update,
    get revision() {
      return revision;
    },
    dispose() {
      disposed = true;
      abort.abort();
      target.dispose();
      sky.dispose();
      ortho.dispose();
      grass.dispose();
      field.height.dispose();
      ride.dispose();
      const geos = new Set<T.BufferGeometry>(),
        mats = new Set<T.Material>();
      film.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Points) {
          geos.add(o.geometry);
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) mats.add(m);
        }
      });
      for (const g of geos) g.dispose();
      for (const m of mats) {
        if ("map" in m && m.map instanceof T.Texture) m.map.dispose();
        m.dispose();
      }
    },
  };
}

export function createWorld(manager?: T.LoadingManager): WorldView {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(38, 2, 0.07, 100),
    film = buildFilm(manager);
  scene.background = new T.Color("#17101c");
  scene.environmentIntensity = 0.21;
  const fill = new T.HemisphereLight("#e5dfe9", "#251d26", 0.331);
  scene.add(fill);
  const key = new T.DirectionalLight("#ffccad", 2.02);
  key.position.set(-7, 9, 5);
  scene.add(key);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 42 });
  key.shadow.normalBias = 0.011;
  key.shadow.bias = -0.000296;
  const bounce = new T.DirectionalLight("#9ab9da", 1.5);
  bounce.position.set(0, 5, -8);
  scene.add(bounce);
  const set = group(scene),
    walnut = mat("#805742", 0.22, 0.59),
    charcoal = mat("#272333", 0.25, 0.75),
    black = mat("#1e2027", 0.5, 0.57),
    trim = mat("#594751", 0.48, 0.47),
    steel = mat("#888d93", 0.74, 0.3),
    copper = mat("#a36d47", 0.59, 0.43),
    crimson = mat("#9b343b", 0.05, 0.79),
    rose = mat("#bc5960", 0.13, 0.74),
    ruby = mat("#64272e", 0.13, 0.69),
    leather = mat("#362d31", 0.12, 0.68),
    amber = glow("#d78e59", 0.94);
  const cloth = tex(
    (c, w, h) => {
      const rnd = seeded(25);
      c.fillStyle = "#95818c";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 24000; i++) {
        const n = Math.floor(rnd() * 205);
        c.fillStyle = "rgba(" + n + "," + n + "," + n + ",.25)";
        c.fillRect(rnd() * w, rnd() * h, 1.6, 1.2);
      }
    },
    256,
    128,
  );
  cloth.wrapS = cloth.wrapT = T.RepeatWrapping;
  cloth.repeat.set(5, 5);
  const carpet = new T.MeshStandardMaterial({ map: cloth, color: "#57414c", roughness: 1 });
  box(set, carpet, [15, 0.3, 17], [0, -0.18, -0.5]);
  box(set, charcoal, [15, 7.3, 0.25], [0, 3.47, -8.1]);
  for (const side of [-1, 1]) {
    const x = side * 7.0;
    box(set, charcoal, [0.3, 7.2, 17], [x, 3.4, -0.4]);
    for (let i = 0; i < 36; i++) {
      const z = -7.9 + i * 0.43;
      box(set, walnut, [0.16, 6.25, 0.17], [x - side * 0.21, 3.2, z]);
      if (i % 5 === 0) box(set, amber, [0.028, 2.1, 0.032], [x - side * 0.302, 3.6, z]);
    }
    for (let j = 0; j < 3; j++) {
      const z = -5 + j * 4;
      const o = box(set, black, [0.47, 0.72, 0.55], [x - side * 0.45, 4.14, z], 0.07);
      o.rotation.z = side * -0.17;
      oval(set, trim, [0.1, 0.2, 0.18], [x - side * 0.7, 4.1, z]);
    }
  }
  for (let j = 0; j < 5; j++) {
    const z = -2.98 + j * 2.54,
      y = Math.min(2, j) * 0.336;
    box(set, carpet, [9.812, 0.311 + y, 2.541], [0, y / 2 - 0.026, z]);
  }
  for (const x of [-6.34, 6.34]) {
    box(set, black, [0.87, 1.92, 0.17], [x, 0.98, -7.91]);
    placard(set, "EXIT", [x, 2.06, -7.79], 0.49, 0.16, "#e1f9ee", "#34544f");
  }
  const screenW = 12.1,
    screenH = 4.86,
    z0 = -7.39,
    y0 = 3.48;
  const sg = new T.PlaneGeometry(screenW, screenH, 44, 1),
    sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setZ(i, 0.55 * (sp.getX(i) / (screenW / 2)) ** 2);
  sp.needsUpdate = true;
  sg.computeVertexNormals();
  const screen = mesh(
    scene,
    sg,
    new T.MeshBasicMaterial({ map: film.target.texture, toneMapped: false }),
    0,
    y0,
    z0,
  );
  screen.castShadow = false;
  for (const sign of [-1, 1]) {
    const points: XYZ[] = Array.from({ length: 21 }, (_, k) => {
      const x = (k / 20 - 0.5) * screenW;
      return [x, y0 + sign * (screenH / 2 + 0.07), z0 + 0.55 * (x / (screenW / 2)) ** 2];
    });
    wire(set, trim, points, 0.072, 36);
  }
  box(set, trim, [0.12, screenH + 0.24, 0.12], [-screenW / 2 - 0.04, y0, z0 + 0.55]);
  box(set, trim, [0.12, screenH + 0.24, 0.12], [screenW / 2 + 0.04, y0, z0 + 0.55]);
  const pods: { pod: T.Group; origin: T.Vector3 }[] = [];
  const finish = seatTrim(),
    audience = patrons();
  for (let row = 0; row < 3; row++) {
    const baseY = row * 0.336 + 0.135,
      z = -2.98 + row * 2.54;
    for (const side of [-1, 1]) {
      const x = side * 2.31,
        pod = group(scene, x, baseY + 0.683, z),
        origin = pod.position.clone();
      pod.name = "Motion seat bank " + row + "/" + side;
      pods.push({ pod, origin });
      box(pod, black, [3.85, 0.17, 1.46], [0, 0.02, 0], 0.08);
      for (let j = -1; j <= 1; j++) {
        const cx = j * 1.18;
        box(pod, black, [0.826, 0.165, 0.751], [cx, 0.177, -0.068], 0.031);
        box(pod, steel, [0.842, 0.056, 0.768], [cx, 0.158, -0.069], 0.021);
        box(pod, ruby, [0.73, 0.128, 0.024], [cx, 0.213, 0.322], 0.01);
        for (const sign of [-1, 1]) {
          wire(
            pod,
            black,
            [
              [cx + sign * 0.292, 0.082, 0.462],
              [cx + sign * 0.376, 0.167, 0.46],
              [cx + sign * 0.362, 0.291, 0.446],
              [cx + sign * 0.246, 0.348, 0.393],
            ],
            0.026,
            12,
          );
          box(pod, copper, [0.071, 0.241, 0.126], [cx + sign * 0.392, 0.246, 0.277], 0.018);
        }
        box(pod, ruby, [1.01, 0.22, 1.01], [cx, 0.35, -0.1], 0.11);
        box(pod, crimson, [0.9, 0.18, 0.81], [cx, 0.5, -0.13], 0.09);
        const back = group(pod, cx, 0.87, 0.37);
        back.rotation.x = 0.095;
        box(back, ruby, [1.07, 1.04, 0.23], [0, 0, 0], 0.15);
        box(back, leather, [0.83, 0.62, 0.065], [0, -0.13, 0.11], 0.071);
        for (const s of [-1, 1]) {
          wire(
            back,
            crimson,
            [
              [s * 0.4, -0.32, 0.152],
              [s * 0.42, -0.23, 0.148],
              [s * 0.42, 0.1, 0.145],
              [s * 0.36, 0.16, 0.141],
            ],
            0.011,
            8,
          );
          box(back, copper, [0.056, 0.026, 0.037], [s * 0.34, -0.31, 0.15], 0.009);
        }
        box(back, ruby, [0.77, 0.24, 0.08], [0, 0.31, 0.114], 0.07);
        box(back, copper, [0.21, 0.029, 0.029], [0, 0.31, 0.163], 0.008);
        box(back, crimson, [0.96, 0.98, 0.23], [0, 0.015, -0.042], 0.14);
        box(back, rose, [0.65, 0.21, 0.16], [0, 0.38, -0.12], 0.087);
        for (const s of [-1, 1]) {
          box(pod, black, [0.15, 0.49, 0.7], [cx + s * 0.54, 0.59, -0.08], 0.07);
          box(pod, leather, [0.17, 0.115, 0.75], [cx + s * 0.54, 0.84, -0.1], 0.05);
          ring(pod, copper, 0.048, 0.012, "y", [cx + s * 0.54, 0.903, -0.36]);
        }
        finish(back, pod, cx);
        if (
          (row + j + (side > 0 ? 1 : 0) + 4) % 3 !== 0 &&
          !(row === 0 && side === 1 && j === -1) &&
          row !== 2
        )
          audience(pod, cx, row * 6 + (side > 0 ? 4 : 1) + j);
      }
      batch(pod, true);
    }
  }
  batch(set, true);
  const decoration = auditorium(scene, film.target.texture, pods);
  const optics: Optics = {};
  let filmTime = 0,
    night = false,
    direct = false,
    painted = -Infinity,
    revision = -1,
    nightLast = false;
  return {
    scene,
    camera,
    optics,
    sources: [soundAt(set, 11, -6.55, 4.14, -5), soundAt(set, 11, 6.55, 4.14, -5)],
    projection: () => (direct ? film : null),
    beforeDraw(renderer, tier) {
      if (direct) return;
      const w = [576, 992, 1388][tier];
      const resize = film.target.width !== w;
      if (!resize && painted === filmTime && revision === film.revision && night === nightLast)
        return;
      if (resize) film.target.setSize(w, Math.round((w * screenH) / screenW));
      painted = filmTime;
      revision = film.revision;
      nightLast = night;
      const rt = renderer.getRenderTarget(),
        xr = renderer.xr.enabled;
      renderer.xr.enabled = false;
      renderer.setRenderTarget(film.target);
      try {
        renderer.render(film.scene, film.camera);
      } finally {
        renderer.setRenderTarget(rt);
        renderer.xr.enabled = xr;
      }
    },
    update(f, aspect, prefs = defaultView) {
      filmTime = f.t;
      night = prefs.variant === 1;
      direct = prefs.camera === 2;
      film.update(f.phase, night, aspect, direct);
      for (const { pod, origin } of pods) {
        poseSeats(pod, origin, f);
      }
      decoration.update(f, night, prefs.tier, !direct);
      (screen.material as T.MeshBasicMaterial).color.setScalar(night ? 1.17 : 1.326);
      bounce.intensity = night ? 1.137 : 2.145;
      bounce.color.setHex(night ? 0x73b8ff : 0x9bdeff);
      fill.intensity = night ? 0.176 : 0.39;
      scene.environmentIntensity = night ? 0.134 : 0.248;
      amber.emissiveIntensity = night ? 0.549 : 1.533;
      key.intensity = night ? 0.246 : 0.712;
      optics.contrast = 1.106;
      optics.aperture = 0.031;
      optics.exposure = direct ? 1.066 : 1.167;
      optics.bloom = night ? 0.223 : 0.161;
      optics.motion = direct ? 0.72 : 0;
      const q = portrait(aspect);
      switch (prefs.camera) {
        case 1:
          cabin(camera, aspect, pods[1].pod, [-1.172, 1.452, 0.021], [-0.152, 0.112, -1], 71.1);
          optics.focus = 4.642;
          optics.vignette = 0.173;
          break;
        case 2:
          // Keep a microphone on the moving centre row for the direct feed.
          cabin(camera, aspect, pods[1].pod, [0, 1.452, 0], [0, 0.112, -1], 71.1);
          optics.focus = 11;
          optics.vignette = 0.27;
          break;
        case 3:
          optics.focus = frame(
            camera,
            aspect,
            [4.817 - q * 0.668, 1.461 + 0.056 * q, 4.773 + q * 0.202],
            [3.037 - 0.233 * q, 1.256 + 0.013 * q, 2.26],
            33.2,
            1.024,
          );
          optics.vignette = 0.214;
          optics.aperture = 0.334;
          break;
        default:
          optics.focus = frame(
            camera,
            aspect,
            [2.861 - q * 2.608, 4.14 + q * 1.19, 7.369],
            [0, 2.269 + q * 0.581, -3.79],
            47.9,
            Math.min(aspect, 1.683),
          );
          optics.vignette = 0.276;
          break;
      }
    },
    dispose() {
      decoration.dispose();
      film.dispose();
    },
  };
}
