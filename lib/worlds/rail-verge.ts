import * as T from "three";
import { seeded } from "./experience-art";

/** Tufts remain anchored to the moving right-of-way. The animation only
 * bends blade tips, leaving the roots in place. */
export function verge(parent: T.Group) {
  const random = seeded(3620861);
  const g = new T.InstancedBufferGeometry();
  const verts: number[] = [],
    colors: number[] = [],
    place: number[] = [];
  for (let i = 0; i < 7; i++) {
    const x = random() * 0.741,
      z = random() * 0.892;
    const h = 0.13 + random() * 0.28,
      w = 0.018 + random() * 0.046;
    const a = Math.PI * random(),
      dx = w * Math.cos(a),
      dz = w * Math.sin(a);
    verts.push(
      x,
      0,
      z,
      x + dx,
      0,
      z + dz,
      x + random() * 0.29 - 0.145,
      h,
      z + 0.184 * random() - 0.091,
    );
    colors.push(0.463, 0.694, 0.68 + random() * 0.51);
  }
  const count = 12842;
  for (let i = 0; i < count; i++)
    place.push(
      (i % 2 ? 1 : -1) * (4.512 + Math.pow(random(), 1.78) * 9.854),
      random() * 121,
      0.88 + random() * 0.701,
      random(),
    );
  g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  g.setAttribute("value", new T.Float32BufferAttribute(colors, 1));
  g.setAttribute("tuft", new T.InstancedBufferAttribute(new Float32Array(place), 4));
  const u = { d: { value: 0 }, clock: { value: 0 } };
  const mat = new T.ShaderMaterial({
    uniforms: u,
    side: T.DoubleSide,
    vertexShader: `
     uniform float d,clock;
     attribute vec4 tuft;
     attribute float value;
     varying vec3 col;
     void main(){
       float z=mod(tuft.y-d,121.)-60.;
       float p=d*.024;
       float line=.0022*(z*cos(p)/.024-(sin(p+.024*z)-sin(p))/.000576);
       float scale=tuft.z*(1.-smoothstep(49.,59.6,abs(z)));
       vec3 pt=vec3(line+tuft.x,-.096,z)+position*scale;
       pt.x+=position.y*.18*sin(clock*1.72+z*.21+tuft.x*.57);
       vec3 green=mix(vec3(.063,.094,.027),vec3(.293,.237,.085),tuft.w);
       col=mix(green*value,vec3(.51,.59,.64),.164*smoothstep(17.,65.,abs(z)));
       gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
     }`,
    fragmentShader: `
      varying vec3 col;
      void main(){
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const o = new T.Mesh(g, mat);
  o.frustumCulled = false;
  parent.add(o);
  return (t: number, d: number, tier: number) => {
    g.instanceCount = tier === 0 ? 1680 : tier === 1 ? 5281 : count;
    u.clock.value = t;
    u.d.value = d;
  };
}
