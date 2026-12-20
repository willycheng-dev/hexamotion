import * as T from "three";
import { BodyTrail, TRAIL_SAMPLES, type Hit } from "./body-trail";
import { isSphere, specimens } from "./test-bodies";

const vertex = /* glsl */ `
attribute vec3 tangent0;
attribute float bank;
attribute float t0;
varying vec2 field;
uniform float time;
void main(){
 vec4 p=modelViewMatrix*vec4(position,1.);
 vec3 d=mat3(modelViewMatrix)*tangent0;
 vec3 crossView=cross(p.xyz,d);
 vec3 n=crossView/max(length(crossView),.0000001);
 float live=max(0.,1.-max(0.,time-t0)/2.36);
 float size=clamp(-p.z*.0033,.0016,.008);
 p.xyz+=n*bank*size*(.31+.69*live);
 gl_Position=projectionMatrix*p;field=vec2(bank,live);
}
`;
const trace = /* glsl */ `
varying vec2 field;
uniform vec3 dye;
void main(){
 float dist=abs(field.x);
 float core=1.-smoothstep(.05,.39,dist);
 float falloff=(1.-dist)*(1.-dist);
 float strength=field.y*field.y;
 gl_FragColor=vec4(dye*(1.1+.55*core)+vec3(.57*core),min(.95,(.66*core+.49*falloff)*strength));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
function color(kind: string) {
  return isSphere(kind) ? specimens[kind].ink : 0xffc694;
}
const vecAttribute = () =>
  new T.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 6), 3).setUsage(T.DynamicDrawUsage);
/** Fixed-size ribbon buffers. Each vertex is a sample at 60 Hz of the real
 * rigid body's motion, including all bounce and rolling contact. */
class Ribbon extends T.Mesh<T.BufferGeometry, T.ShaderMaterial> {
  private coordinates = vecAttribute();
  private tangents = vecAttribute();
  private stamp = new T.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 2), 1).setUsage(
    T.DynamicDrawUsage,
  );
  private last: BodyTrail | null = null;
  private written = 0;
  constructor() {
    super(
      new T.BufferGeometry(),
      new T.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: trace,
        uniforms: { dye: { value: new T.Color() }, time: { value: 0 } },
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    this.frustumCulled = false;
    this.material.forceSinglePass = true;
    const index: number[] = [],
      bank: number[] = [];
    for (let i = 0; i < TRAIL_SAMPLES; i++) {
      bank.push(-1, 1);
      const k = i * 2;
      if (i) index.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    this.geometry.setIndex(index);
    this.geometry.setAttribute("position", this.coordinates);
    this.geometry.setAttribute("tangent0", this.tangents);
    this.geometry.setAttribute("t0", this.stamp);
    this.geometry.setAttribute("bank", new T.Float32BufferAttribute(bank, 1));
  }
  plot(path: BodyTrail, time: number) {
    this.material.uniforms.time.value = time;
    if (path === this.last && this.written === path.revision) return;
    this.last = path;
    this.written = path.revision;
    this.material.uniforms.dye.value.setHex(color(path.kind));
    const n = path.length;
    let count = 0,
      x = -1e4,
      y = 0,
      z = 0;
    for (let i = 0; i < n; i++) {
      const p = path.at(i);
      if ((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < 0.00012 ** 2 && i < n - 1) continue;
      for (let side = 0; side <= 1; side++) {
        const k = count * 2 + side;
        this.coordinates.setXYZ(k, p.x, p.y, p.z);
        this.stamp.setX(k, p.time);
      }
      x = p.x;
      y = p.y;
      z = p.z;
      count++;
    }
    const v = this.coordinates;
    for (let j = 0; j < count; j++) {
      const a = Math.max(0, j - 1) * 2,
        b = Math.min(count - 1, j + 1) * 2;
      for (const k of [2 * j, 2 * j + 1]) {
        this.tangents.setXYZ(
          k,
          v.getX(b) - v.getX(a),
          v.getY(b) - v.getY(a),
          v.getZ(b) - v.getZ(a),
        );
      }
    }
    v.needsUpdate = this.tangents.needsUpdate = this.stamp.needsUpdate = true;
    this.geometry.setDrawRange(0, Math.max(0, count - 1) * 6);
  }
}
const up = new T.Vector3(0, 0, 1),
  dir = new T.Vector3();
class Strike extends T.Mesh<T.RingGeometry, T.MeshBasicMaterial> {
  constructor() {
    super(
      new T.RingGeometry(0.912, 1, 46),
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    this.material.forceSinglePass = true;
  }
  plot(hit: Hit, time: number) {
    const t = (time - hit.time) / 0.356;
    dir.set(hit.nx, hit.ny, hit.nz);
    if (dir.lengthSq() < 0.0001) dir.copy(up);
    else dir.normalize();
    const energy = T.MathUtils.clamp(Math.log1p(hit.force) * 0.27, 0.174, 1);
    this.position.set(hit.x, hit.y, hit.z).addScaledVector(dir, dir.z < 0 ? -0.0021 : 0.0021);
    this.quaternion.setFromUnitVectors(up, dir);
    this.scale.setScalar(0.005 + (0.033 + 0.043 * energy) * (1 - (1 - t) ** 2));
    this.material.opacity = (1 - t) ** 1.7;
    this.material.color.setHex(color(hit.type)).multiplyScalar(1.61);
  }
}
export class DeckFeedback extends T.Group {
  private ribbons: Ribbon[] = [];
  private impacts: Strike[] = [];
  showTrails = true;
  showContacts = true;
  plot(time: number, paths?: Map<number, BodyTrail>, hits?: Hit[]) {
    let n = 0;
    if (this.showTrails && paths)
      for (const path of paths.values()) {
        let m = this.ribbons[n++];
        if (!m) {
          m = new Ribbon();
          this.add(m);
          this.ribbons.push(m);
        }
        m.visible = path.length > 1;
        if (m.visible) m.plot(path, time);
      }
    for (let i = n; i < this.ribbons.length; i++) this.ribbons[i].visible = false;
    n = 0;
    if (this.showContacts && hits)
      for (let i = hits.length - 1; i >= 0 && n < 8; i--) {
        const hit = hits[i],
          age = time - hit.time;
        if (age < 0 || age >= 0.356) continue;
        let m = this.impacts[n++];
        if (!m) {
          m = new Strike();
          this.add(m);
          this.impacts.push(m);
        }
        m.visible = true;
        m.plot(hit, time);
      }
    for (let i = n; i < this.impacts.length; i++) this.impacts[i].visible = false;
  }
}
