import * as T from "three";
import type { Point2 } from "./drawn-path";
import { quietMotion } from "./render-profile";

const tau = Math.PI * 2;
const material = (color: number, opacity = 1) =>
  new T.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
const ring = (a: number, b: number, c: number, opacity = 1) =>
  new T.Mesh(new T.RingGeometry(a, b, 128), material(c, opacity));
const guided = new T.Color(0xceb0ff);
const drawn = new T.Color(0x63ffe2);

const vertex = /* glsl */ `
 varying vec2 coord;
 void main(){
   coord=uv;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
const overlay = /* glsl */ `
 varying vec2 coord;
 uniform vec3 ink;
 uniform float time,editing;
 void main(){
   float d=abs(coord.y);
   float aa=clamp(fwidth(coord.y),.025,.6);
   float rail=1.-smoothstep(.42-aa*.5,.42+aa*.5,d);
   float core=1.-smoothstep(.20-aa*.5,.20+aa*.5,d);
   float wash=1.-smoothstep(.2,1.,d);
   float dash=1.-smoothstep(.14,.22,abs(fract(coord.x*15.-time*.92+d*.101)-.5));
   float cusp=clamp(1.-d*1.8,0.,1.);
   vec3 light=ink*(.87+.36*cusp)+vec3(.28*dash);
   vec3 color=mix(ink*.081,light,core);
   gl_FragColor=vec4(color,clamp(.74*rail+.12*wash+.25*core,.0,1.)*mix(1.,.65+.35*dash,editing));
   #include <colorspace_fragment>
 }`;

/** One persistent buffer for both a live freehand stroke and the closed spline. */
export class GuideRibbon extends T.Mesh<T.BufferGeometry, T.ShaderMaterial> {
  private p = new T.BufferAttribute(new Float32Array(2050 * 6), 3).setUsage(T.DynamicDrawUsage);
  private uv0 = new T.BufferAttribute(new Float32Array(2050 * 4), 2).setUsage(T.DynamicDrawUsage);
  private last?: Point2[];
  private drawnCount = 0;
  private lastMode = false;
  private animate = !quietMotion();
  constructor() {
    super(
      new T.BufferGeometry(),
      new T.ShaderMaterial({
        uniforms: { time: { value: 0 }, ink: { value: guided }, editing: { value: 0 } },
        vertexShader: vertex,
        fragmentShader: overlay,
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    this.material.forceSinglePass = true;
    this.frustumCulled = false;
    this.renderOrder = 3;
    const index: number[] = [];
    for (let i = 2; i < 4100; i += 2) index.push(i - 2, i - 1, i, i, i - 1, i + 1);
    this.geometry.setIndex(index);
    this.geometry.setAttribute("position", this.p);
    this.geometry.setAttribute("uv", this.uv0);
    this.geometry.setDrawRange(0, 0);
  }
  plot(points: Point2[], editing: boolean, time: number) {
    this.material.uniforms.time.value = this.animate ? time : 0;
    if (this.last === points && this.drawnCount === points.length && editing === this.lastMode)
      return;
    this.last = points;
    this.drawnCount = points.length;
    this.lastMode = editing;
    this.material.uniforms.editing.value = editing ? 1 : 0;
    this.material.uniforms.ink.value = editing ? drawn : guided;
    const n = Math.min(2048, points.length);
    let arc = 0;
    if (n > 1)
      for (let j = 0; j < n + (editing ? 0 : 1); j++) {
        const a = points[editing ? Math.max(0, j - 1) : (j + n - 1) % n],
          b = points[j % n],
          c = points[editing ? Math.min(n - 1, j + 1) : (j + 1) % n];
        if (j) arc += Math.hypot(b.x - a.x, b.y - a.y);
        const k = (editing ? 0.006 : 0.0075) / Math.max(0.00001, Math.hypot(c.x - a.x, c.y - a.y));
        const dx = (a.y - c.y) * k,
          dy = (c.x - a.x) * k;
        this.p.setXYZ(j * 2, b.x + dx, b.y + dy, 0.025);
        this.p.setXYZ(j * 2 + 1, b.x - dx, b.y - dy, 0.025);
        this.uv0.setXY(j * 2, arc, -1);
        this.uv0.setXY(j * 2 + 1, arc, 1);
      }
    this.p.needsUpdate = this.uv0.needsUpdate = true;
    this.geometry.setDrawRange(0, n > 1 ? (n - (editing ? 1 : 0)) * 6 : 0);
  }
}

/** Every radius is measured on the moving plate. The outer arc is the time
 * held inside the scoring zone. Colour alone never signals completion. */
export class TargetReticle extends T.Group {
  private marks = new T.Group();
  private halo = ring(0.86, 1, 0xffba66);
  private fill = ring(0.01, 0.91, 0xc76525, 0.42);
  private progress = ring(1.64, 1.88, 0x48f6ca);
  private safe = ring(0.98, 1, 0xff9872, 0.88);
  private safeShadow = ring(0.968, 1.014, 0x21180d, 0.78);
  private lock = ring(1.54, 1.95, 0x161317, 0.82);
  private glow = ring(1.14, 1.32, 0xffba66, 0.35);
  private animate = !quietMotion();
  constructor() {
    super();
    this.marks.add(this.halo, this.fill, this.progress, this.lock, this.glow);
    this.add(this.safe, this.safeShadow, this.marks);
    for (let j = 0; j < 4; j++) {
      const a = (j * tau) / 4;
      const tick = new T.Mesh(new T.PlaneGeometry(0.55, 0.212), material(0xffd48a));
      tick.position.set(2.28 * Math.cos(a), 2.28 * Math.sin(a), 0.03);
      tick.rotation.z = a;
      this.marks.add(tick);
    }
    this.safeShadow.renderOrder = 1;
    this.safe.renderOrder = 2;
    this.lock.renderOrder = 2;
    this.progress.renderOrder = 4;
    this.halo.renderOrder = 3;
  }
  sync(t: Point2 & { radius: number; safeRadius?: number }, time: number, progress: number) {
    this.marks.position.set(t.x, t.y, 0.026);
    this.marks.scale.setScalar(t.radius);
    this.glow.scale.setScalar(1 + (this.animate ? Math.sin(3.8 * time) * 0.12 : 0));
    this.progress.geometry.setDrawRange(0, Math.round(Math.min(1, progress) * 128) * 6);
    this.progress.rotation.z = Math.PI * 0.5;
    for (const r of [this.safe, this.safeShadow]) {
      r.visible = !!t.safeRadius;
      r.position.z = 0.025;
      r.scale.setScalar(t.safeRadius ?? 1);
    }
  }
}
