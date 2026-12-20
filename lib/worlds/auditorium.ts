import * as T from "three";
import {
  batch,
  box,
  glow,
  group,
  mat,
  mesh,
  oval,
  ring,
  seeded,
  tex,
  tube,
  turn,
  wire,
  type XYZ,
} from "./experience-art";
import type { WorldFrame } from "./types";
import { podMounts } from "./seat-drives";
import { glowStamp, halo } from "./shot";

export type SeatBank = { pod: T.Group; origin: T.Vector3 };
const brass = () => mat(0xb78349, 0.731, 0.325);
/** Rear silhouettes are modeled in the seated pose. The rear shell and
 * shoulder line sit below the sight line from the reserved seat. */
export function patrons() {
  const cloth = [0x635d5b, 0x364556, 0x4b555b, 0x36434a].map((c) => mat(c, 0.049, 0.784));
  const hairTex = tex(
    (c, w, h) => {
      const random = seeded(576891);
      c.fillStyle = "#51453f";
      c.fillRect(0, 0, w, h);
      for (let j = 0; j < 550; j++) {
        const x = random() * w,
          d = random() * 52 - 26;
        c.beginPath();
        c.moveTo(x, 0);
        c.bezierCurveTo(x + d, h * 0.37, x + d * 0.72, h * 0.86, x, h);
        c.strokeStyle = random() > 0.39 ? "rgba(13,19,23,.387)" : "rgba(209,200,194,.167)";
        c.stroke();
      }
    },
    256,
    128,
  );
  const heads = [0x352c29, 0x72574a, 0xb09073, 0x4d4244].map(
    (color) =>
      new T.MeshStandardMaterial({
        color,
        map: hairTex,
        bumpMap: hairTex,
        bumpScale: 0.00032,
        roughness: 0.714,
      }),
  );
  const skin = [0x8a5c48, 0xac7c5e, 0x895c48].map((c) => mat(c, 0.045, 0.644));
  return (pod: T.Group, x: number, i: number) => {
    const human = group(pod, x, 0.047 + 0.046 * Math.sin(i * 4.41), -0.001);
    const shoulders = cloth[i % 4],
      hair = heads[i % 4],
      face = skin[i % 3];
    const head = group(human, 0, 1.375, 0.092);
    head.rotation.y = Math.sin(i * 26.63) * 0.174;
    head.rotation.x = 0.024 + 0.046 * Math.cos(i * 31.986);
    human.rotation.z = Math.cos(i * 42.52) * 0.034;
    oval(human, shoulders, [0.369, 0.381, 0.194], [0, 0.998, 0.033]);
    tube(human, face, [0, 1.137, 0.138], [0, 1.348, 0.089], 0.092);
    turn(
      head,
      face,
      [
        [0, -0.204],
        [0.085, -0.196],
        [0.146, -0.11],
        [0.16, -0.009],
        [0.151, 0.069],
        [0.126, 0.141],
        [0.063, 0.169],
        [0, 0.18],
      ],
      "y",
      [0, 0, 0],
      20,
    );
    const crown = turn(
      head,
      hair,
      [
        [0.154, -0.034],
        [0.17, -0.015],
        [0.177, 0.054],
        [0.166, 0.115],
        [0.147, 0.164],
        [0.113, 0.212],
        [0.044, 0.234],
        [0, 0.236],
      ],
      "y",
      [0, 0, 0],
      26,
    );
    crown.rotation.x = 0.225;
    crown.scale.z = 1.084;
    oval(head, hair, [0.163, 0.176, 0.112], [0, 0.007, 0.088]);
    if (i % 4 === 1) oval(head, hair, [0.11, 0.091, 0.077], [0, 0.184, 0.149]);
    if (i % 4 === 2) oval(head, hair, [0.187, 0.217, 0.108], [0, -0.034, 0.114]);
    for (const sign of [-1, 1]) {
      oval(head, face, [0.032, 0.047, 0.028], [sign * 0.156, -0.039, 0.016]);
      const elbow: XYZ = [sign * 0.374, 0.872, -0.071];
      tube(human, shoulders, [sign * 0.258, 1.117, 0.023], elbow, 0.092, 12, 0.084);
      tube(human, shoulders, elbow, [sign * 0.441, 0.864, -0.349], 0.076, 9, 0.057);
      oval(human, face, [0.051, 0.041, 0.077], [sign * 0.437, 0.884, -0.397]);
    }
  };
}
export function seatTrim() {
  const metal = brass(),
    handle = mat(0x201923, 0.337, 0.372),
    seam = mat(0xe18a68, 0.19, 0.631),
    led = glow(0xffb75f, 1.612);
  const source = tex(
    (c, w, h) => {
      c.fillStyle = "#29232d";
      c.fillRect(0, 0, w, h);
      c.textAlign = "center";
      c.fillStyle = "#f2ce97";
      c.font = "600 54px Consolas";
      c.fillText("HX   /   4D", w * 0.5, h * 0.714);
    },
    384,
    93,
  );
  const logo = new T.MeshStandardMaterial({ map: source, metalness: 0.19, roughness: 0.326 });
  return (back: T.Group, pod: T.Group, x: number) => {
    const badge = mesh(back, new T.PlaneGeometry(0.298, 0.073), logo, 0, 0.308, 0.179);
    badge.castShadow = false;
    box(back, metal, [0.318, 0.083, 0.018], [0, 0.308, 0.162], 0.008);
    box(back, handle, [0.627, 0.051, 0.047], [0, 0.052, 0.17], 0.015);
    box(back, led, [0.443, 0.009, 0.017], [0, 0.051, 0.192]);
    for (const sign of [-1, 1]) {
      box(back, metal, [0.025, 0.124, 0.029], [sign * 0.382, -0.116, 0.159], 0.012);
      wire(
        back,
        seam,
        [
          [sign * 0.481, 0.003, 0.093],
          [sign * 0.459, 0.344, 0.096],
          [sign * 0.366, 0.481, 0.097],
          [sign * 0.073, 0.492, 0.112],
        ],
        0.004,
        11,
      );
      const x1 = x + sign * 0.54;
      tube(pod, handle, [x1, 0.9, -0.361], [x1, 0.911, -0.361], 0.053, 18);
      tube(pod, metal, [x1, 0.884, -0.013], [x1, 0.91, -0.013], 0.033, 8);
      tube(pod, led, [x1, 0.906, -0.013], [x1, 0.911, -0.013], 0.019, 8);
    }
  };
}
export function auditorium(scene: T.Scene, projection: T.Texture, pods: SeatBank[]) {
  const fittings = group(scene),
    graphite = mat(0x191a27, 0.35, 0.666),
    brushed = brass();
  const strip = glow(0xffb67e, 2.06),
    edge = glow(0x83e2ff, 2.15);
  const stamp = glowStamp();
  box(fittings, graphite, [15, 0.252, 18.06], [0, 7.026, 0]);
  for (let j = 0; j < 11; j++) {
    const z = j * 1.41 - 7.143;
    for (const sign of [-1, 1]) {
      box(fittings, graphite, [4.147, 0.233, 1.248], [sign * 4.121, 6.784, z], 0.058);
      box(fittings, brushed, [3.89, 0.072, 0.048], [sign * 4.162, 6.642, z - 0.541]);
      box(fittings, strip, [2.955, 0.017, 0.026], [sign * 4.132, 6.61, z - 0.562]);
      tube(fittings, brushed, [sign * 2.348, 6.501, z], [sign * 2.348, 6.676, z], 0.137, 14);
      tube(fittings, strip, [sign * 2.348, 6.479, z], [sign * 2.348, 6.52, z], 0.105, 14);
      if (j % 2 === 1) halo(scene, stamp, 0xffb876, [sign * 2.348, 6.463, z], 1.63, 0.594);
    }
  }
  for (const s of [-1, 1]) {
    for (const y of [0.28, 6.167]) {
      box(fittings, brushed, [0.087, 0.095, 15.855], [s * 6.656, y, -0.021]);
      box(fittings, strip, [0.042, 0.025, 15.851], [s * 6.571, y + 0.034, -0.021]);
    }
    box(fittings, edge, [0.029, 5.102, 0.031], [s * 6.187, 3.501, -6.827]);
    for (let j = 0; j < 3; j++) {
      const z = j * 4 - 5;
      for (const r of [0.164, 0.184, 0.213])
        ring(fittings, brushed, r, 0.013, "x", [s * 6.316, 4.124, z]);
      tube(fittings, graphite, [s * 6.317, 4.124, z], [s * 6.282, 4.124, z], 0.116, 24);
    }
    for (let j = 0; j < 6; j++) {
      const z = -4.241 + j * 1.266,
        y = 0.122 + 0.166 * j;
      box(fittings, graphite, [1.176, 0.198 + y, 1.286], [s * 5.433, (y - 0.198) * 0.5, z + 0.561]);
      box(fittings, strip, [0.768, 0.017, 0.054], [s * 5.351, y + 0.014, z]);
      box(fittings, brushed, [0.058, 0.025, 1.259], [s * 4.938, y + 0.021, z + 0.604]);
      halo(scene, stamp, 0xff773d, [s * 5.427, y + 0.047, z], 0.622, 0.644);
    }
  }
  batch(fittings, true);
  const mount = podMounts(scene, pods);
  const lamps = [-1, 1].map((side) => {
    const l = new T.PointLight(0x80bdff, 6, 9.22, 1.61);
    l.position.set(side * 5.871, 3.224, -6.33);
    scene.add(l);
    return l;
  });
  const beam = new T.Mesh(
    new T.BoxGeometry(1, 1, 1, 1, 1, 1),
    new T.ShaderMaterial({
      side: T.BackSide,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      uniforms: { picture: { value: projection }, shine: { value: 0.4 } },
      vertexShader: `
       varying vec3 vertex;
       void main(){
         float d=.5-position.z;
         vec3 p=vec3(position.x*(.041+11.96*d),mix(6.16,3.48,d)+position.y*(.04+4.816*d),mix(7.65,-7.259,d));
         vertex=p;
         gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
       }
    `,
      fragmentShader: `
       varying vec3 vertex;uniform sampler2D picture;uniform float shine;
       void main(){
         vec3 delta=vertex-cameraPosition;
         float lengthRay=length(delta);
         vec3 radiance=vec3(0.);
         for(int i=0;i<10;i++){
           vec3 q=cameraPosition+delta*(float(i)+.5)/10.;
           float t=(7.65-q.z)/14.909;
           vec2 xy=(q.xy-vec2(0.,mix(6.16,3.48,t)))/(.04+t*vec2(11.96,4.816))+.5;
           vec2 edge=min(xy,1.-xy);
           float a=smoothstep(.0,.039,min(edge.x,edge.y));
           radiance+=a*texture2D(picture,clamp(xy,vec2(.01),vec2(.99)),2.).rgb*pow(1.23-t,2.);
         }
         gl_FragColor=vec4(radiance*vec3(.019,.026,.046),lengthRay*.071*shine);
         #include <tonemapping_fragment>
         #include <colorspace_fragment>
       }
    `,
    }),
  );
  beam.frustumCulled = false;
  scene.add(beam);
  const motes = new Float32Array(3 * 758);
  const rng = seeded(853);
  for (let i = 0; i < motes.length; i += 3) {
    const d = rng() * 0.981;
    motes[i] = (rng() - 0.5) * d * 11.95;
    motes[i + 1] = 6.16 - d * 2.68 + (rng() - 0.5) * d * 4.827;
    motes[i + 2] = 7.65 - 14.82 * d;
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(motes, 3));
  const dust = new T.Points(
    g,
    new T.PointsMaterial({
      color: 0xffdeb3,
      transparent: true,
      size: 0.019,
      opacity: 0.38,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(dust);
  return {
    update(f: WorldFrame, night: boolean, tier: number, cinema: boolean) {
      beam.visible = cinema && tier > 0;
      dust.visible = cinema;
      dust.position.y = Math.sin(f.t * 0.57) * 0.039;
      dust.position.x = Math.sin(f.t * 0.322) * 0.061;
      strip.emissiveIntensity = night ? 0.752 : 2.55;
      beam.material.uniforms.shine.value = night ? 1.18 : 0.57;
      for (const l of lamps)
        l.intensity = (night ? 5.923 : 9.49) + 1.672 * Math.sin(f.phase * 3.92);
      if (cinema) mount.update();
    },
    dispose() {
      mount.dispose();
      stamp.dispose();
    },
  };
}
