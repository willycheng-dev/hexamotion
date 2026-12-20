import { instrumentReader, onTape, type InstrumentPoint } from "./measure-feed";
import * as T from "three";
import {
  instrumentTexture,
  mesh,
  box,
  group,
  mat,
  glow,
  ring,
  tube,
  wire,
  batch,
  placard,
} from "./experience-art";
import { updateLens, halo, glowStamp } from "./shot";
import type { WorldFrame } from "./types";

const cols = 416,
  rows = 336,
  focusPx = 780;
const baseline = new T.Vector3(0, 0, -1),
  incoming = new T.Vector3(),
  correct = new T.Quaternion();
type Point = { t: number; x: number; y: number };
function meter(i: number, target: T.WebGLRenderTarget, monitor: T.Group) {
  const canvas = instrumentTexture(832, 672);
  const c = canvas.ink;

  const m = new T.ShaderMaterial({
    uniforms: {
      inputMap: { value: target.texture },
      overlay: { value: canvas },
      crop: { value: new T.Vector2(1, 1) },
    },
    vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 st;uniform sampler2D inputMap,overlay;uniform vec2 crop;
      void main(){
        vec2 uv=.5+(st-.5)*crop;
        vec3 source=texture2D(inputMap,uv).rgb;
        vec4 ui=texture2D(overlay,st);
        gl_FragColor=vec4(mix(source,ui.rgb,ui.a),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const x = -0.418 + i * 0.837;
  const screen = mesh(monitor, new T.PlaneGeometry(0.791, 0.639), m, x, 0.851, 0.118);
  screen.castShadow = false;
  screen.receiveShadow = false;
  const paint = i ? "#65f7c6" : "#ffb659";
  const tone = i ? "#112622" : "#271e11";
  const seq: Point[] = [];
  let stamp = -1,
    analysis = false;
  const consume = instrumentReader();
  const collect = (p: InstrumentPoint) => {
    seq.push({ t: p.t, x: i ? p.z : p.x, y: i ? (p.w ?? 0) : p.y });
    while (seq.length && seq[0].t < p.t - 1.45) seq.shift();
  };
  return {
    m,
    seq,
    render(f: WorldFrame, x: number, y: number, chart: boolean, scale: number) {
      const t = f.t;
      if (
        !consume(f, collect, ({ oldest, end }) => {
          seq.length = 0;
          stamp = -1;
          return Math.max(oldest, end - 180);
        })
      ) {
        if (t < stamp || t - stamp > 0.4) seq.length = 0;
        collect({ t, x, y, z: x, w: y });
      }
      if (!canvas.fit(scale) && !onTape(f) && Math.abs(t - stamp) < 0.034 && analysis === chart)
        return;
      stamp = onTape(f) ? -1 : t;
      analysis = chart;
      c.clearRect(0, 0, 832, 672);
      c.font = "bold 40px Consolas";
      c.fillStyle = "rgba(7,14,20,.78)";
      c.fillRect(21, 23, 287, 64);
      c.fillRect(566, 23, 245, 64);
      c.fillStyle = paint;
      c.fillRect(21, 23, 7, 64);
      c.fillText(i ? "02   OIS" : "01   RAW", 45, 68);
      c.textAlign = "right";
      c.fillStyle = "#f2f7ee";
      c.fillText(Math.hypot(x, y).toFixed(2) + " px", 787, 68);
      c.textAlign = "left";
      c.save();
      c.translate(416, 336);
      c.lineWidth = 2;
      c.strokeStyle = "#edffef";
      c.shadowColor = "#081014";
      c.shadowBlur = 4;
      for (let j = 0; j < 4; j++) {
        c.rotate(Math.PI / 2);
        c.fillStyle = "#e3f4fa";
        c.fillRect(-1, 11, 2, 23);
        c.beginPath();
        c.arc(0, 0, 47, 0.25, 1.32);
        c.stroke();
      }
      if (chart) {
        c.translate(0, 186);
        c.fillStyle = "rgba(5,16,23,.813)";
        c.fillRect(-381, -72, 762, 190);
        c.font = "bold 25px Consolas";
        c.fillStyle = "#d5eced";
        c.fillText("ΔX", -350, -23);
        c.fillText("ΔY", -350, 38);
        c.fillStyle = "#cfdbdc";
        c.fillText(x.toFixed(2), -298, -23);
        c.fillText(y.toFixed(2), -298, 38);
        c.lineWidth = 1.5;
        c.strokeStyle = "#446675";
        for (let j = 0; j < 2; j++) {
          const h = 7 + j * 58 - 35;
          c.fillStyle = "#496979";
          c.fillRect(-152, h, 501, 1);
          c.beginPath();
          seq.forEach(({ t: time, x: a, y: b }) =>
            c.lineTo(350 - (t - time) * 343, h - (j ? b : a) * 1.38),
          );
          c.strokeStyle = j ? "#d1edf7" : paint;
          c.lineWidth = 3.35;
          c.stroke();
        }
        c.fillStyle = "#bccfda";
        c.font = "23px Consolas";
        c.fillText("1.45 s", 264, 96);
        c.fillStyle = paint;
        c.fillText("± 20 px", -347, 91);
      } else {
        c.fillStyle = tone;
        c.fillRect(-147, 237, 294, 59);
        c.fillStyle = paint;
        c.font = "32px Consolas";
        c.fillText("780 px  •  1×", -123, 278);
      }
      c.restore();
      canvas.publish();
    },
    dispose() {
      canvas.dispose();
    },
  };
}

/** A pair of independently rendered perspective sensors, with the same
 * principal point, angular coverage, physical target, and sample instant. */
export function sensors(
  scene: T.Scene,
  base: T.Group,
  monitor: T.Group,
  rig: T.Group,
  from: T.Vector3,
  target: T.Vector3,
) {
  const targets = [0, 1].map(
    () =>
      new T.WebGLRenderTarget(cols, rows, {
        colorSpace: T.SRGBColorSpace,
        minFilter: T.LinearFilter,
        magFilter: T.LinearFilter,
        depthBuffer: true,
      }),
  );
  const readings = targets.map((rt, i) => meter(i, rt, monitor));
  const lenses = readings.map((_, i) => {
    const l = new T.PerspectiveCamera(
      2 * T.MathUtils.radToDeg(Math.atan(rows / (2 * focusPx))),
      cols / rows,
      0.021,
      23,
    );
    l.name = i === 0 ? "RAW" : "OIS";
    scene.add(l);
    l.position.copy(from);
    l.lookAt(target);
    return { lens: l, origin: l.quaternion.clone() };
  });
  const wall = new T.Scene();
  wall.background = new T.Color(0x0d1116);
  const viewer = new T.PerspectiveCamera(60, 1, 0.05, 20);
  viewer.position.z = 1;
  const feeds = readings.map(({ m }) => mesh(wall, new T.PlaneGeometry(), m));
  let enlarged = false;
  function aim(i: number, x: number, y: number, f: WorldFrame, analysis: boolean, scale: number) {
    const { lens, origin } = lenses[i];
    incoming.set(x / focusPx, y / focusPx, -1).normalize();
    correct.setFromUnitVectors(incoming, baseline);
    lens.quaternion.copy(origin).multiply(correct);
    lens.updateMatrixWorld();
    readings[i].render(f, x, y, analysis, scale);
  }
  return {
    lenses,
    wall,
    readings,
    projection: () => (enlarged ? { scene: wall, camera: viewer } : null),
    update(f: WorldFrame, aspect: number, mode: number, analysis: boolean, tier: number) {
      enlarged = mode === 2;
      const scale = mode === 1 || enlarged ? 1 : tier === 2 ? 0.5 : 0.25;
      aim(0, Math.tan(f.deckPitch) * focusPx, -Math.tan(f.deckRoll) * focusPx, f, analysis, scale);
      aim(1, f.planeX, f.planeY, f, analysis, scale);
      if (!enlarged) return;
      updateLens(viewer, aspect, 60);
      const h = Math.tan(Math.PI / 6) * 2,
        w = h * aspect,
        stack = aspect < 1.265;
      const ww = stack ? w : w * 0.497,
        hh = stack ? h * 0.497 : h;
      const sx = Math.min(ww, (hh * cols) / rows),
        sy = (sx * rows) / cols;
      for (const [i, p] of feeds.entries()) {
        p.position.set(stack ? 0 : (i - 0.5) * w * 0.502, stack ? (0.5 - i) * h * 0.502 : 0, 0);
        p.scale.set(sx, sy, 1);
      }
    },
    draw(gl: T.WebGLRenderer, tier: number) {
      const held = gl.getRenderTarget(),
        shadow = gl.shadowMap.autoUpdate;
      const hide = [rig, monitor, base];
      const old = hide.map((q) => q.visible);
      try {
        hide.forEach((q) => (q.visible = false));
        gl.shadowMap.autoUpdate = false;
        const factor = tier === 0 ? 1 : enlarged || tier === 2 ? 2 : 1;
        for (const [i, rt] of targets.entries()) {
          rt.setSize(cols * factor, rows * factor);
          gl.setRenderTarget(rt);
          gl.clear();
          gl.render(scene, lenses[i].lens);
        }
      } finally {
        gl.setRenderTarget(held);
        gl.shadowMap.autoUpdate = shadow;
        hide.forEach((q, i) => (q.visible = old[i]));
      }
    },
    dispose() {
      readings.forEach((q) => q.dispose());
      targets.forEach((q) => q.dispose());
      feeds.forEach((p) => p.geometry.dispose());
      wall.clear();
    },
  };
}

export function studioRig(
  scene: T.Scene,
  crane: T.Group,
  gimbal: T.Group,
  monitor: T.Group,
  handle: T.Group,
) {
  const gray = mat(0x243040, 0.715, 0.286),
    ink = mat(0x0e1114, 0.56, 0.427),
    silver = mat(0xb0b6bb, 0.872, 0.268),
    brass = mat(0xbc8457, 0.749, 0.224);
  const signal = mat(0xd4532d, 0.392, 0.511),
    live = glow(0x41ffc7, 2.2),
    lamp = glow(0xe9faff, 2.79);
  const bearing = group(crane),
    head = group(gimbal),
    body = group(monitor),
    grip = group(handle);
  for (const side of [-1, 1]) {
    const x = 0.462 * side;
    box(head, gray, [0.146, 0.082, 0.656], [x, -0.091, 0.045], 0.027);
    for (let j = 0; j < 8; j++) {
      tube(head, silver, [x, -0.054, -0.22 + 0.079 * j], [x, -0.044, -0.22 + 0.079 * j], 0.021, 8);
      tube(head, ink, [x, -0.041, -0.22 + 0.079 * j], [x, -0.036, -0.22 + 0.079 * j], 0.008, 6);
    }
    tube(head, silver, [x, -0.081, 0.364], [x, -0.081, 0.465], 0.024, 12);
    box(head, ink, [0.143, 0.148, 0.254], [x, -0.018, -0.117], 0.021);
    ring(head, signal, 0.058, 0.011, "x", [side * 0.519, 0.019, -0.109]);
    tube(head, brass, [x, 0.016, -0.105], [side * 0.558, 0.016, -0.105], 0.031, 8);
    box(body, gray, [0.128, 0.139, 0.137], [0.81 * side, 0.183, -0.145], 0.025);
    tube(body, silver, [0.83 * side, 0.269, -0.119], [0.83 * side, 0.607, -0.119], 0.028);
    box(body, ink, [0.079, 0.758, 0.152], [0.912 * side, 0.832, 0.044], 0.029);
    for (let i = 0; i < 8; i++) {
      const z = 0.158;
      tube(
        body,
        i === 7 ? signal : gray,
        [0.89 * side, 0.422 + 0.117 * i, z - 0.065],
        [0.89 * side, 0.422 + 0.117 * i, z - 0.023],
        0.033,
        10,
      );
      tube(
        body,
        silver,
        [0.89 * side, 0.422 + 0.117 * i, z - 0.034],
        [0.89 * side, 0.422 + 0.117 * i, z - 0.019],
        0.022,
        10,
      );
    }
    wire(
      body,
      ink,
      [
        [0.903 * side, 0.937, 0],
        [1.193 * side, 0.827, 0.112],
        [1.223 * side, 0.399, 0.018],
        [1.09 * side, 0.147, -0.07],
        [0.286 * side, 0.046, -0.231],
      ],
      0.019,
      36,
    );
    ring(grip, brass, 0.107, 0.009, "y", [0, 0.274 + side * 0.021, 0]);
    ring(grip, ink, 0.11, 0.006, "y", [0, 0.81 + side * 0.031, 0]);
  }
  box(head, gray, [0.175, 0.235, 0.18], [-0.556, 0.028, 0.058], 0.027);
  for (const r of [0.148, 0.119, 0.083]) ring(bearing, gray, r, 0.011, "x", [-0.743, 0.701, 0.06]);
  tube(bearing, ink, [-0.751, 0.7, 0.06], [-0.741, 0.7, 0.06], 0.126, 33);
  tube(bearing, silver, [-0.762, 0.7, 0.06], [-0.747, 0.7, 0.06], 0.096, 38);
  tube(bearing, gray, [-0.773, 0.7, 0.06], [-0.754, 0.7, 0.06], 0.087, 37);
  for (let i = 0; i < 8; i++) {
    const y = 0.7 + Math.cos((i * Math.PI) / 4) * 0.122,
      z = 0.06 + Math.sin((i * Math.PI) / 4) * 0.122;
    tube(bearing, silver, [-0.769, y, z], [-0.753, y, z], 0.014, 6);
    tube(bearing, ink, [-0.773, y, z], [-0.766, y, z], 0.007, 6);
  }
  wire(
    bearing,
    signal,
    [
      [-0.571, 0.676, -0.064],
      [-0.678, 0.448, -0.233],
      [-0.483, 0.292, -0.338],
      [-0.279, 0.213, -0.201],
      [-0.117, 0.108, -0.036],
    ],
    0.015,
    21,
  );
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9;
    box(
      bearing,
      brass,
      [0.021, 0.049, 0.013],
      [0.189 * Math.cos(a), 0.062, 0.189 * Math.sin(a)],
    ).rotation.y = -a;
  }
  tube(bearing, live, [-0.613, 0.352, -0.156], [-0.645, 0.334, -0.163], 0.018, 9);
  box(grip, ink, [0.096, 0.217, 0.091], [0, 0.639, 0.087], 0.022);
  for (let i = 0; i < 4; i++)
    box(grip, i === 2 ? live : signal, [0.038, 0.014, 0.038], [0, 0.581 + 0.036 * i, 0.124]);
  for (let i = 0; i < 12; i++)
    box(body, gray, [0.059, 0.044, 0.134], [i * 0.126 - 0.701, 1.366, 0]);
  tube(body, live, [0.768, 0.473, 0.116], [0.768, 0.473, 0.122], 0.019, 13);
  placard(body, "TWIN  /  SENSOR", [0, 0.439, 0.123], 0.657, 0.088, "#b8c3c4", "#1b222b");
  for (const g of [body, bearing, head, grip]) batch(g, true);
  const set = group(scene);
  const rim = new T.SpotLight(0xc1e3ff, 21, 8.315, 0.728, 0.477, 2.01);
  rim.position.set(-1.899, 3.413, -1.762);
  rim.target.position.set(-1.521, 2.182, 0.443);
  scene.add(rim, rim.target);
  const amber = new T.SpotLight(0xffceb1, 18, 7.615, 0.681, 0.644, 2.14);
  amber.position.set(-0.54, 3.746, 0.391);
  amber.target.position.set(1.272, 2.101, -1.12);
  scene.add(amber, amber.target);
  const stamp = glowStamp();
  for (let i = 0; i < 2; i++) {
    const x = 2.978 + i * 0.182;
    tube(set, gray, [x, 0.021, -2.926], [x, 3.252, -2.926], 0.037, 18);
    tube(set, lamp, [x, 0.417, -2.926], [x, 3.102, -2.926], 0.046, 13);
    box(set, ink, [0.211, 0.149, 0.371], [x, 0.062, -2.928], 0.021);
    halo(scene, stamp, 0xffcd83, [x, 2.84, -2.861], 0.739, 0.64);
  }
  batch(set, true);
  return {
    dispose() {
      stamp.dispose();
    },
  };
}
