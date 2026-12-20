import * as T from "three";
import { seeded } from "./experience-art";

/** Camera-correct planar capture for wet surfaces. A small, mipmapped target
 * resolves the rough reflection separately from the direct specular term. */
export class SurfaceMirror {
  private target?: T.WebGLRenderTarget;
  private flip = new T.PerspectiveCamera();
  private eye = new T.Vector3();
  private up = new T.Vector3(0, 1, 0);
  private light = new T.Color();
  private size = new T.Vector2();
  readonly uniforms = {
    reflected: { value: null as T.Texture | null },
    hasMirror: { value: 0 },
    mirrorPV: { value: new T.Matrix4() },
  };
  draw(
    gl: T.WebGLRenderer,
    tier: number,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    track: T.Object3D,
    hidden: T.Object3D[],
  ) {
    const u = this.uniforms;
    u.hasMirror.value = 0;
    // Use the vehicle's local tangent plane through the tyre patches.
    // A horizontal camera flip leaves a visible gap on banked turns.
    this.up.set(0, 1, 0).applyQuaternion(track.quaternion);
    const gap = this.eye.subVectors(camera.position, track.position).dot(this.up);
    if (tier < 1 || gap <= 0) return;
    const size = gl.getDrawingBufferSize(this.size);
    const scale = (tier === 2 ? 0.59 : 0.37) * Math.min(1, 1460 / Math.max(size.x, size.y));
    const w = Math.max(72, Math.ceil(size.x * scale)),
      h = Math.max(72, Math.ceil(size.y * scale));
    if (!this.target || this.target.width !== w || this.target.height !== h) {
      this.target?.dispose();
      this.target = new T.WebGLRenderTarget(w, h, {
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
      });
      u.reflected.value = this.target.texture;
    }
    const cam = this.flip;
    camera.updateMatrixWorld();
    cam.position.copy(camera.position).addScaledVector(this.up, -2 * gap);
    cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(this.up);
    cam.lookAt(camera.getWorldDirection(this.eye).reflect(this.up).add(cam.position));
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    cam.layers.mask = camera.layers.mask;
    cam.near = camera.near;
    cam.far = camera.far;
    u.mirrorPV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const prev = gl.getRenderTarget(),
      auto = gl.shadowMap.autoUpdate,
      alpha = gl.getClearAlpha();
    const saved = hidden.map((o) => o.visible);
    gl.getClearColor(this.light);
    try {
      for (const o of hidden) o.visible = false;
      gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(this.target);
      gl.setClearColor(0, 0);
      gl.render(scene, cam);
      u.hasMirror.value = 1;
    } finally {
      gl.setRenderTarget(prev);
      gl.setClearColor(this.light, alpha);
      gl.shadowMap.autoUpdate = auto;
      hidden.forEach((o, i) => (o.visible = saved[i]));
    }
  }
  dispose() {
    this.target?.dispose();
  }
}

/** World-space streaks with deterministic wrapping about the eye. The tail
 * projects the relative shutter travel of each drop, not a screen-space overlay. */
export function rainfall(scene: T.Scene, range: number, count = 5400) {
  const random = seeded(8701);
  const geom = new T.InstancedBufferGeometry();
  geom.setAttribute(
    "position",
    new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3),
  );
  geom.setIndex([0, 1, 2, 2, 1, 3]);
  const drops = new Float32Array(4 * count);
  for (let i = 0; i < drops.length; i++) drops[i] = random();
  geom.setAttribute("drop", new T.InstancedBufferAttribute(drops, 4));
  geom.instanceCount = count;
  const u = {
    time: { value: 0 },
    range: { value: range },
    intensity: { value: 1 },
    velocity: { value: new T.Vector3() },
    wind: { value: new T.Vector3() },
  };
  const streaks = new T.Mesh(
    geom,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
    attribute vec4 drop;
    uniform float range,time,intensity;
    uniform vec3 velocity,wind;
    varying float opacity;
    void main(){
      vec3 windspeed=vec3(wind.x,-13.-drop.w*5.,wind.z);
      vec3 span=vec3(range,range*.62,range);
      vec3 rel=(fract(drop.xyz+time*windspeed/span-cameraPosition/span)-.5)*span;
      vec3 p=cameraPosition+rel;
      vec3 d=(windspeed-velocity)*.011;
      float radius=range*.00013*(.6+drop.w);
      vec3 right=normalize(cross(d,rel));
      p-=d*position.y;
      p+=position.x*right*radius*(1.-.852*position.y);
      opacity=intensity*(.13+.25*drop.w)*smoothstep(.025,.095,length(rel)/range)*(1.-smoothstep(.28,.52,length(rel)/range))*(1.-position.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
      fragmentShader: `
    varying float opacity;
    void main(){
      gl_FragColor=vec4(.57,.71,.86,opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  scene.add(streaks);
  streaks.renderOrder = 12;
  streaks.frustumCulled = false;
  return {
    object: streaks,
    update(t: number, amount: number, tier: number, dx = 0, dz = 0, windX = 1.95, windZ = 0.86) {
      streaks.visible = amount > 0.001;
      geom.instanceCount = Math.round(count * (tier > 1 ? 1 : tier === 1 ? 0.67 : 0.38));
      u.velocity.value.set(dx, 0, dz);
      u.wind.value.set(windX, 0, windZ);
      u.time.value = t;
      u.intensity.value = amount;
    },
  };
}

/** Expanding mist made of particles with a source-specific lifetime and gravity.
 * Attach to the emitter's local frame. Direction is downstream, positive Z. */
export function spray(
  parent: T.Object3D,
  count: number,
  scale: number,
  color: T.ColorRepresentation,
  seed: number,
) {
  const random = seeded(seed),
    attr = new Float32Array(4 * count);
  for (let i = 0; i < attr.length; i++) attr[i] = random();
  const geo = new T.BufferGeometry().setAttribute(
    "position",
    new T.BufferAttribute(new Float32Array(3 * count), 3),
  );
  geo.setAttribute("salt", new T.BufferAttribute(attr, 4));
  const u = {
    size: { value: scale },
    energy: { value: 1 },
    opacity: { value: 0.52 },
    time: { value: 0 },
    tint: { value: new T.Color(color) },
    direction: { value: 0 },
  };
  const particles = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.NormalBlending,
      vertexShader: `
      attribute vec4 salt;
      varying float alpha;
      uniform float time,energy,size,opacity,direction;
      void main(){
        float life=fract(salt.x+time*(1.83+salt.y*1.45));
        vec3 p=position;
        p.z+=size*(.08+life*(.64+salt.z*2.76))*(.36+energy);
        p.x+=size*((salt.y-.5)*(.19+life*.86)+direction*life*life);
        p.y+=size*(life*(.26+salt.w*1.37)*(.42+energy*.54)-life*life*.78);
        vec4 at=modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp(size*(5.+(1.-salt.z)*74.+67.*life)/max(.1,-at.z),1.,44.);
        alpha=opacity*(.32+salt.z*.63)*(1.-smoothstep(.08,1.,life))*smoothstep(-.02,.09,p.y);
        gl_Position=projectionMatrix*at;
      }`,
      fragmentShader: `
      varying float alpha;
      uniform vec3 tint;
      void main(){
        float a=length(gl_PointCoord.xy-.5)*2.;
        gl_FragColor=vec4(tint,alpha*exp(-a*a*3.65)*(1.-smoothstep(.62,1.,a)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  particles.frustumCulled = false;
  parent.add(particles);
  particles.renderOrder = 6;
  return {
    object: particles,
    update(t: number, energy: number, opacity: number, skew = 0) {
      u.time.value = t;
      u.opacity.value = opacity;
      u.energy.value = energy;
      u.direction.value = skew;
      particles.visible = opacity > 0.001;
    },
  };
}
