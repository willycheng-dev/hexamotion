import { onTape } from "./measure-feed";
import * as T from "three";
import {
  batch,
  box,
  glow,
  group,
  mat,
  mesh,
  oval,
  placard,
  ring,
  seeded,
  instrumentTexture,
  tex,
  tube,
  wire,
} from "./experience-art";
import type { WorldFrame } from "./types";

export function gripSurface() {
  const knots = tex(
    (c, w, h) => {
      c.fillStyle = "#95a3a5";
      c.fillRect(0, 0, w, h);
      const rand = seeded(107);
      for (let j = 0; j < h; j += 8)
        for (let i = 0; i < w; i += 8) {
          const x = i + (j % 16 === 0 ? 0 : 4),
            y = j + 3,
            a = Math.floor(87 + rand() * 17);
          c.fillStyle = "#c1d1d4";
          c.fillRect(x, y + 1, 4, 3);
          c.fillStyle = "rgb(" + a + "," + (a + 7) + "," + (a + 9) + ")";
          c.fillRect(x, y, 4, 3);
        }
    },
    256,
    256,
  );
  knots.wrapS = knots.wrapT = T.RepeatWrapping;
  knots.repeat.set(4, 3.5);
  return new T.MeshStandardMaterial({
    color: 0x506574,
    map: knots,
    bumpMap: knots,
    bumpScale: 0.00061,
    metalness: 0.186,
    roughness: 0.748,
  });
}

function forceMap(plate: T.Group) {
  const field = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      cop: { value: new T.Vector2() },
      feet: { value: new T.Vector4(-0.115, 0, 0.115, 0) },
      load: { value: 0.5 },
    },
    vertexShader: `
   varying vec2 xy;
   void main(){xy=position.xy;xy.y=-xy.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `,
    fragmentShader: `
    varying vec2 xy;uniform vec2 cop;uniform vec4 feet;uniform float load;
    float foot(vec2 p,float s){
       float d=cop.y-.025;
       float heel=length((p-vec2(.012*s,-.026))/.064);
       float ball=length((p-vec2(.016*s,.145))/.097);
       return exp(-heel*heel)*(.79-d*3.27)+exp(-ball*ball)*(.704+d*3.19);
    }
    void main(){
       vec2 p=xy-cop;
       float a=load*foot(xy-feet.xy,-1.)+(1.-load)*foot(xy-feet.zw,1.);
       float ds=length(p);
       float segment=abs(mod(ds+.0275,.055)-.0275);
       float width=max(.00048,fwidth(ds));
       float r=.0016/max(.0016,width)*(1.-smoothstep(.0,.0016+width,segment));
       vec2 lines=abs(fract(xy*20.+.5)-.5);
       vec2 pixel=max(vec2(.016),20.*fwidth(xy));
       vec2 ticks=(1.-smoothstep(vec2(0.),pixel+vec2(.013),lines))*.016/pixel;
       float grid=max(ticks.x,ticks.y);
       float d=length(p);
       vec3 energy=vec3(.086,1.28,1.44)*smoothstep(.0,.33,a);
       energy=mix(energy,vec3(2.97,.793,.12),smoothstep(.181,.488,a));
       energy+=vec3(.72,.93,.96)*(r*.23+grid*.289)*(1.-smoothstep(.218,.488,d));
       energy+=vec3(.49,.91,.65)*(.289*exp(-length(p)*9.));
       gl_FragColor=vec4(energy,.861);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
    }
  `,
  });
  const screen = mesh(plate, new T.PlaneGeometry(1.011, 0.837), field, 0, 0.017, 0);
  screen.rotation.x = -Math.PI / 2;
  screen.castShadow = false;
  const sensor = group(plate);
  const ice = glow(0x3ce7ff, 1.221),
    brass = glow(0xff9b3a, 2.08),
    body = mat(0x283940, 0.732, 0.431);
  const labels = group(plate);
  const dials = [-1, 1].map((s, i) => {
    const base = group(sensor, s * 0.324, 0.026, 0.017);
    box(base, body, [0.094, 0.011, 0.434], [0, 0, 0], 0.006);
    const bar = box(base, i ? brass : ice, [0.056, 0.009, 0.4], [0, 0.009, 0]);
    box(base, body, [0.204, 0.013, 0.121], [0, -0.009, 0.287], 0.006);
    box(base, i ? brass : ice, [0.076, 0.002, 0.003], [0, -0.002, 0.345]);
    const surface = instrumentTexture(256, 144);
    const m = mesh(
      labels,
      new T.PlaneGeometry(0.184, 0.103),
      new T.MeshBasicMaterial({ map: surface, toneMapped: false }),
      s * 0.324,
      0.024,
      0.304,
    );
    m.castShadow = false;
    m.rotation.x = -Math.PI / 2;
    return { bar, surface };
  });
  const dot = group(sensor);
  ring(dot, brass, 0.022, 0.004, "y", [0, 0.004, 0]);
  for (let j = 0; j < 2; j++)
    box(dot, ice, [0.066, 0.004, 0.0027], [0, 0.004, 0]).rotation.y = Math.PI * 0.5 * j;
  let old = -1;
  return {
    fit(anchors: T.Vector3[]) {
      const [a, b] = [...anchors].sort((a, b) => a.x - b.x);
      field.uniforms.feet.value.set(a.x, a.z, b.x, b.z);
    },
    update(f: WorldFrame, show: boolean) {
      labels.visible = screen.visible = sensor.visible = show;
      if (!show) return;
      const left = T.MathUtils.clamp(0.5 - f.copX / 0.279, 0.027, 0.973);
      field.uniforms.cop.value.set(f.copX, f.copZ + 0.025);
      field.uniforms.load.value = left;
      dot.position.set(f.copX, 0.025, f.copZ + 0.025);
      const fresh = onTape(f) || f.t < old || f.t - old >= 1 / 24;
      const percent = Math.round(100 * left);
      for (const [i, { bar, surface }] of dials.entries()) {
        const load = i ? 1 - left : left;
        bar.scale.z = load;
        bar.position.z = 0.2 - load * 0.2;
        if (fresh) {
          const c = surface.ink;
          c.fillStyle = "#122530";
          c.fillRect(0, 0, 256, 144);
          c.fillStyle = i ? "#ffc380" : "#a1ecff";
          c.font = "bold 74px Consolas";
          c.textAlign = "center";
          c.fillText((i ? 100 - percent : percent) + "%", 128, 75);
          c.fillStyle = "#ccdfde";
          c.font = "bold 32px Consolas";
          c.fillText(i ? "L    EST." : "R    EST.", 128, 124);
          surface.publish();
        }
      }
      if (fresh) old = onTape(f) ? -1 : f.t;
    },
  };
}

export function balanceLab(scene: T.Scene, mobile: T.Group, belts: T.Group) {
  const textures = forceMap(mobile);
  const fixed = group(scene),
    straps = group(belts),
    edge = group(mobile);
  const ivory = mat(0xebefea, 0.19, 0.546),
    iron = mat(0x222e39, 0.571, 0.333),
    silver = mat(0x9faeb5, 0.85, 0.271);
  const vinyl = mat(0x1a363f, 0.26, 0.647),
    aqua = mat(0x499698, 0.39, 0.47),
    blue = mat(0x466e86, 0.418, 0.648),
    fibre = mat(0xc68852, 0.48, 0.341);
  const lamp = glow(0xffffec, 1.831),
    light = glow(0x40ffcf, 1.375);
  const rng = seeded(1578);
  for (const side of [-1, 1]) {
    for (const z of [-0.54, 0.53]) {
      const x = 0.7 * side;
      for (let j = 0; j < 4; j++) {
        const a = j * Math.PI * 0.5 + Math.PI * 0.25;
        const xx = x + 0.086 * Math.cos(a),
          zz = z + 0.08 * Math.sin(a);
        tube(fixed, silver, [xx, 0.039, zz], [xx, 0.053, zz], 0.013, 6);
        tube(fixed, iron, [xx, 0.053, zz], [xx, 0.055, zz], 0.006, 6);
      }
      tube(fixed, vinyl, [x, 0.041, z], [x, 0.147, z], 0.043, 20);
      for (const k of [0.153, 0.297, 0.789, 0.902])
        ring(fixed, silver, 0.037, 0.004, "y", [x, k, z]);
      for (let j = 0; j < 5; j++) {
        const y = 0.188 + j * 0.083;
        box(fixed, blue, [0.033, 0.006, 0.006], [x, y, z + 0.037]);
      }
    }
    tube(fixed, vinyl, [0.7 * side, 1.105, -0.241], [0.7 * side, 1.105, 0.262], 0.044, 24);
    for (let i = 0; i < 17; i++)
      ring(fixed, i % 4 ? iron : aqua, 0.044, 0.003, "z", [0.7 * side, 1.105, i * 0.03 - 0.23]);
    const corner = 0.84 * side;
    box(fixed, silver, [0.028, 1.87, 0.039], [corner, 0.991, -0.629]);
    for (let j = 0; j < 9; j++)
      tube(
        fixed,
        iron,
        [corner, 0.419 + j * 0.221, -0.668],
        [corner, 0.419 + j * 0.221, -0.6],
        0.011,
        10,
      );
    for (const z of [-1.285, -0.693]) {
      box(fixed, vinyl, [0.216, 0.073, 0.188], [corner, -0.008, z], 0.018);
      box(fixed, silver, [0.139, 0.084, 0.136], [corner, 0.023, z], 0.013);
    }
    for (let i = 0; i < 6; i++) {
      box(edge, iron, [0.072, 0.008, 0.016], [side * 0.527, 0.016, i * 0.101 - 0.249]);
      tube(
        edge,
        silver,
        [side * 0.528, 0.018, i * 0.101 - 0.249],
        [side * 0.528, 0.022, i * 0.101 - 0.249],
        0.014,
        8,
      );
    }
    box(edge, aqua, [0.117, 0.009, 0.011], [side * 0.358, 0.017, 0.357]);
    const x = 0.145 * side;
    const shoulder = group(straps, x, 1.232, 0.115);
    box(shoulder, vinyl, [0.079, 0.156, 0.039], [0, 0, 0], 0.014);
    box(shoulder, fibre, [0.072, 0.011, 0.026], [0, 0.054, 0.019]);
    box(shoulder, iron, [0.093, 0.021, 0.032], [0, -0.038, 0.019], 0.004);
    ring(shoulder, silver, 0.027, 0.004, "z", [0, 0.023, 0.029]);
    box(straps, iron, [0.117, 0.143, 0.048], [side * 0.124, 0.978, 0.122], 0.013);
    for (let j = 0; j < 12; j++)
      box(
        straps,
        fibre,
        [0.003, 0.038, 0.006],
        [side * (0.053 + j * 0.011), 0.985, 0.154 - 0.035 * (j / 11)],
      );
    tube(fixed, silver, [side * 0.092, 2.312, -0.128], [side * 0.092, 2.312, 0.121], 0.046, 14);
    ring(fixed, iron, 0.036, 0.009, "z", [side * 0.092, 2.312, 0.122]);
    box(fixed, light, [0.068, 0.022, 0.013], [side * 0.067, 2.362, 0.129]);
  }
  box(straps, silver, [0.129, 0.079, 0.021], [0, 0.978, 0.153], 0.006);
  box(straps, vinyl, [0.09, 0.05, 0.026], [0, 0.978, 0.157], 0.005);
  box(straps, fibre, [0.033, 0.019, 0.019], [0, 0.978, 0.164], 0.005);
  for (let j = 0; j < 11; j++)
    box(fixed, aqua, [0.073, 0.014, 0.021], [0, 2.442, -0.231 - 0.041 * j]);
  // Room shell, skirting, suspended lighting and real-scale furniture.
  box(fixed, ivory, [11.2, 0.14, 8.366], [0, 3.582, 0.864]);
  box(fixed, ivory, [0.1, 3.884, 8.676], [4.623, 1.728, 0.6]);
  for (let j = 0; j < 5; j++) {
    const x = j * 1.71 - 3.519;
    box(fixed, silver, [1.293, 0.053, 1.01], [x, 3.488, -0.613]);
    box(fixed, lamp, [1.204, 0.051, 0.971], [x, 3.471, -0.613]);
  }
  const shelf = group(fixed, 3.26, 0.01, -2.565);
  box(shelf, ivory, [1.726, 0.739, 0.424], [0, 0.314, 0], 0.043);
  box(shelf, fibre, [1.832, 0.046, 0.507], [0, 0.701, 0], 0.015);
  box(shelf, vinyl, [1.588, 0.062, 0.381], [0, 0.003, 0]);
  for (let j = 0; j < 3; j++) {
    const x = (j - 1) * 0.555;
    box(shelf, ivory, [0.546, 0.591, 0.047], [x, 0.349, 0.226]);
    tube(shelf, silver, [x - 0.095, 0.576, 0.271], [x + 0.095, 0.576, 0.271], 0.019, 12);
    tube(shelf, j % 2 ? blue : aqua, [x, 0.721, 0], [x, 0.854 + 0.321 * rng(), 0], 0.089, 19);
  }
  for (let j = 0; j < 5; j++) {
    const x = -2.231 + j * 0.294;
    box(fixed, vinyl, [0.327, 0.071, 0.531], [x, -0.014, -2.517]);
  }
  box(fixed, vinyl, [9.193, 0.092, 0.039], [0.072, 0.008, -2.894]);
  box(fixed, aqua, [0.024, 0.04, 5.82], [4.561, 1.148, 0.02]);
  for (let i = 0; i < 3; i++) {
    const panel = group(fixed, 4.546, 1.762, -1.891 + i * 1.096);
    panel.rotation.y = -Math.PI / 2;
    box(panel, ivory, [0.839, 0.961, 0.018]);
    placard(
      panel,
      ["01 / SUPPORT", "02 / SWAY", "03 / BALANCE"][i],
      [0, 0.371, 0.012],
      0.736,
      0.135,
      "#396e78",
      "#dddeda",
    );
    for (const s of [-1, 1]) {
      const a = i * 0.07;
      tube(panel, blue, [s * 0.156, -0.312, 0.011], [s * 0.099 + a, -0.118, 0.011], 0.018, 10);
      tube(panel, blue, [s * 0.099 + a, -0.118, 0.011], [a, 0.015, 0.011], 0.018, 10);
      tube(panel, aqua, [a, 0.015, 0.011], [0.093 - a, 0.145, 0.011], 0.051, 12);
      tube(panel, iron, [0.093 - a, 0.22, 0.01], [0.093 - a, 0.22, 0.017], 0.042, 18);
      tube(panel, vinyl, [0.093 - a, 0.137, 0.011], [s * 0.241, -0.044, 0.011], 0.014, 8);
    }
  }
  const trunk = group(fixed, -1.177, 0, -1.921);
  tube(trunk, ivory, [0, -0.038, 0], [0, 0.29, 0], 0.136, 23, 0.171);
  tube(trunk, iron, [0, 0.267, 0], [0, 0.297, 0], 0.162, 19);
  const fol = [mat(0x516a49, 0.06, 0.721), mat(0x365944, 0.042, 0.691)];
  for (let j = 0; j < 31; j++) {
    const a = j * 2.4,
      h = rng() * 0.41 + 0.27;
    const leaf = oval(
      trunk,
      fol[j % 2],
      [0.046, h * 0.568, 0.022],
      [Math.cos(a) * 0.128, 0.243 + h * 0.411, Math.sin(a) * 0.128],
    );
    leaf.rotation.y = -a;
    leaf.rotation.z = -0.317 - rng() * 0.476;
  }
  placard(
    fixed,
    "03     /    GAIT   LAB",
    [2.87, 2.121, -2.88],
    1.238,
    0.269,
    "#346169",
    "#dee2de",
  );
  wire(
    fixed,
    vinyl,
    [
      [1.396, 0.055, -0.489],
      [1.087, 0.041, -0.69],
      [1.034, -0.033, -0.881],
      [0.409, -0.031, -0.961],
      [0.19, -0.031, -0.601],
      [0.25, 0.023, -0.38],
    ],
    0.015,
    27,
  );
  batch(fixed);
  batch(edge);
  batch(straps);
  const sunshaft = new T.SpotLight(0xffe4bf, 11.86, 8.13, 1.064, 0.418, 1.82);
  sunshaft.position.set(-2.172, 2.415, -2.547);
  sunshaft.target.position.set(0.182, 0.238, 0.748);
  scene.add(sunshaft, sunshaft.target);
  const rim = new T.DirectionalLight(0xbbe9ff, 1.271);
  rim.position.set(1.321, 2.391, -2.563);
  scene.add(rim);
  const pad = tex(
    (c, n, h) => {
      const g = c.createRadialGradient(n * 0.5, h * 0.5, 0, n * 0.5, h * 0.5, n * 0.499);
      g.addColorStop(0, "rgba(5,10,16,.86)");
      g.addColorStop(0.318, "rgba(8,15,26,.593)");
      g.addColorStop(1, "rgba(16,25,31,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, n, h);
    },
    96,
    96,
  );
  const shade = new T.MeshBasicMaterial({ map: pad, transparent: true, depthWrite: false });
  for (const [x, z, scale] of [
    [0, 0.061, 2.374],
    [1.41, -0.5, 0.99],
    [-2.374, -1.782, 1.42],
    [-2.747, -2.451, 2.618],
    [-1.177, -1.921, 0.513],
  ]) {
    const blob = mesh(scene, new T.PlaneGeometry(scale, scale * 0.806), shade, x, -0.035, z);
    blob.rotation.x = -Math.PI / 2;
    blob.castShadow = false;
  }
  return {
    fit(a: T.Vector3[]) {
      textures.fit(a);
    },
    update(f: WorldFrame, diag: boolean) {
      textures.update(f, diag);
    },
  };
}
