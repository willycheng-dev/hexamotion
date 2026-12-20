import * as T from "three";
import { exposeStill } from "../print-lens";
import { prepareShotLights } from "./scene-lighting";
import { preparePrograms } from "../shader-ready";
import type { WorldView, WorldId, WorldFrame, ViewOptions, Optics } from "./types";

const profiles: Record<WorldId, Optics> = {
  flight: { contact: 1.2, bloom: 0.095, saturation: 1.05, contrast: 1.13, focus: 40 },
  driving: {
    contact: 0.21,
    bloom: 0.095,
    contrast: 1.11,
    warmth: 0.034,
    saturation: 1.01,
    focus: 5.8,
  },
  marine: { contact: 1.5, bloom: 0.095, contrast: 1.15, saturation: 1.11, focus: 85 },
  seismic: {
    contact: 0.77,
    bloom: 0.052,
    contrast: 1.12,
    saturation: 0.92,
    warmth: 0.008,
    focus: 48,
  },
  docking: { contact: 0.23, bloom: 0.16, contrast: 1.12, saturation: 0.96, focus: 11 },
  optics: { contact: 0.19, bloom: 0.17, contrast: 1.105, warmth: -0.07, saturation: 1.1, focus: 5 },
  rail: { contact: 0.45, bloom: 0.083, saturation: 0.98, contrast: 1.125, focus: 35 },
  balance: { contact: 0.115, bloom: 0.052, contrast: 1.09, saturation: 0.96, focus: 3.5 },
  cinema: { contact: 0.14, bloom: 0.19, contrast: 1.155, saturation: 1.08, focus: 6 },
  camera: { contact: 0.058, bloom: 0.085, contrast: 1.105, focus: 1.4 },
  machining: { contact: 0.036, bloom: 0.048, contrast: 1.125, focus: 1.4 },
  vibration: { contact: 0.038, bloom: 0.056, contrast: 1.12, focus: 1.2 },
  photonics: { contact: 0.027, bloom: 0.13, contrast: 1.145, focus: 1.25 },
};
const vertexShader = `
varying vec2 uv0;
void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
`;
const header = `
varying vec2 uv0;
uniform sampler2D source, zBuffer;
uniform mat4 inverseP;
uniform vec2 texel;
uniform float radius, focus;
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
float depthAt(vec2 q){
  float d=textureLod(zBuffer,q,0.).r*2.-1.;
  return 1./max(1.e-7,inverseP[2].w*d+inverseP[3].w);
}
vec3 localPoint(vec2 q){
  vec4 p=inverseP*vec4(q*2.-1.,textureLod(zBuffer,q,0.).r*2.-1.,1.);
  return p.xyz/max(p.w,.0000001);
}
const mat2 wheel=mat2(-.737369,.67549,-.67549,-.737369);
`;
// Combined half-resolution visibility and highlight buffer. The bright side
// carries energy above diffuse white, independent from the occlusion channel.
const gather =
  header +
  `
void main(){
  vec2 dr=texel*.57;
  vec3 radiance=min(vec3(20.),(
    texture2D(source,uv0+dr).rgb+texture2D(source,uv0-dr).rgb+
    texture2D(source,uv0+vec2(dr.x,-dr.y)).rgb+texture2D(source,uv0+vec2(-dr.x,dr.y)).rgb
  )*.25);
  float bright=max(radiance.r,max(radiance.g,radiance.b));
  vec3 bloom=radiance*smoothstep(1.02,3.4,bright);
  // The visibility target is half size. Its centres sit on source texel
  // boundaries for even layouts. Anchor the stencil inside one depth texel
  // before differencing. Otherwise a rounded neighbour can be 0 or 2 px away.
  vec2 sampleUV=(floor(uv0/texel)+.5)*texel;
  vec3 p=localPoint(sampleUV);
  if(-p.z>max(focus*2.8,radius*85.)||radius==0.){
    gl_FragColor=vec4(bloom,1.);return;
  }
  vec3 dx=localPoint(sampleUV+vec2(texel.x,0.))-p;
  vec3 dx2=p-localPoint(sampleUV-vec2(texel.x,0.));
  vec3 dy=localPoint(sampleUV+vec2(0.,texel.y))-p;
  vec3 dy2=p-localPoint(sampleUV-vec2(0.,texel.y));
  vec3 n=cross(abs(dx.z)<abs(dx2.z)?dx:dx2,abs(dy.z)<abs(dy2.z)?dy:dy2);
  n/=max(length(n),1.e-13);
  float theta=hash(gl_FragCoord.xy)*6.28318531;
  vec2 ray=vec2(cos(theta),sin(theta));
  vec2 span=clamp(vec2(radius)/(-2.*p.z*vec2(inverseP[0].x,inverseP[1].y)),2.*texel,vec2(.13));
  float occlusion=0.;
  for(int i=0;i<14;i++){
    float t=(float(i)+.5)/14.;
    vec2 delta=round(ray*(texel*1.45+span*t*t)/texel)*texel;
    vec3 v=localPoint(sampleUV+delta)-p;
    float d=length(v);
    occlusion+=max(0.,dot(n,v)/max(d,1.e-7)-.1-radius*.006/max(d,1.e-6))*(1.-smoothstep(.06,1.,d/radius));
    ray=wheel*ray;
  }
  gl_FragColor=vec4(bloom,clamp(exp(-.218*occlusion),.18,1.));
}`;
const resolve =
  header +
  `
uniform sampler2D optics,previousImage;
uniform float overlap;
uniform float contrast,saturation,grade,aperture,bloom,shutter,occlusion,exposure,vignette,split;
uniform vec3 sun;
uniform vec3 plume[4];
uniform vec2 spread;
uniform vec4 sweep;
uniform mat4 paneRay;
uniform float phase,precipitation,detail;
vec2 distortion(vec2 uv,vec3 jet,vec3 end,float width,float z){
  // Perturb only refracted background rays downstream of the actual nozzle.
  if(width<.0001||z<=jet.z)return vec2(0.);
  vec2 ratio=vec2(texel.y/texel.x,1.);
  vec2 offset=(uv-jet.xy)*ratio;
  vec2 axis=(end.xy-jet.xy)*ratio;
  float t=clamp(dot(offset,axis)/max(dot(axis,axis),.000001),0.,1.);
  if(z<mix(jet.z,end.z,t))return vec2(0.);
  vec2 fromAxis=(offset-t*axis)/width;
  float r=length(fromAxis);
  if(r>2.2)return vec2(0.);
  float e=(1.-smoothstep(.23,1.+t*1.14,r))*(1.-t);
  vec2 q=fromAxis*3.6+t*17.-phase*14.;
  vec2 lens=vec2(sin(q.y+sin(q.x*2.4)),sin(q.x+sin(q.y*1.46)));
  return e*width*.083*lens/ratio;
}
vec3 dof(vec3 color,float z){
  if(aperture<.001)return color;
  float amount=abs(1.-focus/max(z,.001));
  float r=min(.022,amount*.017)*aperture;
  if(r<texel.y*.65)return color;
  vec2 blur=texel*r/texel.y;
  float theta=hash(gl_FragCoord.xy)*6.28318531;
  vec2 ray=vec2(cos(theta),sin(theta));
  float weight=1.;
  for(int i=0;i<19;i++){
    float t=sqrt((float(i)+.65)/19.);
    vec2 q=uv0+ray*t*blur;
    float d=depthAt(q);
    float coc=abs(1.-focus/max(d,.001));
    float cover=1.-smoothstep(coc*.017*aperture,coc*.017*aperture+.002,r*t);
    float w=d<z-focus*.018?cover:1.;
    color+=textureLod(source,q,clamp(log2(r/texel.y)-1.78,0.,2.9)).rgb*w;
    weight+=w;ray=wheel*ray;
  }
  return color/weight;
}
// Beads scatter light at the edges of the lens. Density and lifetime
// are tied to available rain and time stops with the simulated surface.
vec3 water(vec2 p, float scale,float amount){
  p*=scale;
  vec2 tile=floor(p);
  float h=hash(tile);
  float tt=fract(phase*(.32+.28*h)+hash(tile+12.8));
  if(h<.67||tt<.01)return vec3(0.);
  float radius=(.031+.12*pow(h,7.))*smoothstep(.0,.056,tt)*(1.-smoothstep(.68,1.,tt));
  vec2 delta=fract(p)-vec2(.22+.54*hash(tile+8.2),.65-.29*tt*tt);
  delta.y*=.92-.23*tt;
  float r=length(delta);
  float film=(1.-smoothstep(.72*radius,radius+.005,r))*amount;
  float glint=1.-smoothstep(.0,.052,length(delta-vec2(-.51,.48)*radius));
  return vec3(delta*film/scale,film*glint);
}
void main(){
  float z=depthAt(uv0);
  vec3 col=texture2D(source,uv0).rgb;
  vec2 center=uv0-.5;
  vec3 base=col;
  if(detail>.5){
  col=dof(col,z);
  if(spread.x>.0001){
    vec2 shift=distortion(uv0,plume[0],plume[1],spread.x,z)+distortion(uv0,plume[2],plume[3],spread.y,z);
    if(dot(shift,shift)>.000000005)col=mix(col,texture2D(source,uv0+shift).rgb,.82);
  }
  if(shutter>.0001){
    // Forward motion is strongest in the foreground and at the edges.
    float edge=smoothstep(.09,.36,abs(center.x)+abs(center.y));
    float velocity=shutter*edge*(1.-smoothstep(1.4,5.,z/focus))*smoothstep(.25,.57,length(center));
    vec2 delta=(uv0-vec2(.5,.53))*velocity;
    float total=1.;
    if(dot(delta,delta)>.000001&&z>focus*.15){
      for(int i=-4;i<=4;i++){
        vec2 q=uv0+float(i)*delta;
        float sampleZ=depthAt(q);
        float accept=1.-smoothstep(.08,.35,abs(sampleZ/z-1.));
        col+=accept*textureLod(source,q,0.).rgb;
        total+=accept;
      }
      col/=total;
    }
  }
  float ao=texture2D(optics,uv0).a;
  float weight=1.;
  if(ao<.998){
    for(int j=0;j<5;j++){
      float a=6.28318531*float(j)/5.;
      vec2 q=uv0+vec2(cos(a),sin(a))*2.*texel;
      float dz=(depthAt(q)-z)/max(radius,.0001);
      float w=1./(1.+45.*dz*dz);
      ao+=w*textureLod(optics,q,0.).a;weight+=w;
    }
  }
  col*=mix(1.,ao/weight,occlusion);
  vec3 glare=vec3(0.);
  for(int i=0;i<6;i++){
    float a=6.28318531*float(i)/6.;
    vec2 v=vec2(cos(a),sin(a))*texel;
    glare+=textureLod(optics,uv0+v*4.,1.2).rgb*.26;
    glare+=textureLod(optics,uv0+v*13.,3.2).rgb*.54;
    glare+=textureLod(optics,uv0+v*36.,4.7).rgb*.67;
  }
  col+=glare*(bloom/6.);
  }
  if(sun.z>.001){
    vec2 axis=sun.xy-.5;
    vec2 v=center-axis;v.x*=texel.y/texel.x;
    float a=length(v);
    float visibility=sun.z;
    if(sun.x>.0&&sun.x<1.&&sun.y>.0&&sun.y<1.){
      float shade=0.;
      for(int i=0;i<7;i++){
        float q=float(i)*.897598;
        shade+=smoothstep(3.,8.,depthAt(sun.xy+vec2(cos(q),sin(q))*texel*7.)/focus);
      }
      visibility*=shade/7.;
    }
    col+=visibility*vec3(1.,.71,.4)*.108/(.023+a*a*5.);
    col+=visibility*vec3(1.,.84,.58)*.55*exp(-abs(v.y)*155.-abs(v.x)*4.);
    vec2 g=center+.62*axis;g.x*=texel.y/texel.x;
    col+=visibility*vec3(.046,.13,.16)*(.15+.85*smoothstep(.094,.099,length(g)))*(1.-smoothstep(.098,.106,length(g)));
  }
  if(precipitation>.001&&(precipitation<.64||z>1.1)){
    vec2 dropUv=uv0*vec2(texel.y/texel.x,1.);
    float amount=precipitation;
    if(sweep.z>0.){
      // Intersect this camera ray with the real glass plane. The wiper
      // follows z = span * sin(phase) in pane coordinates. Both halves
      // of the stroke remove beads, which then gather again with time.
      vec3 ray=(paneRay*vec4(uv0*2.-1.,0.,1.)).xyz;
      vec2 p=sweep.z*ray.zy/max(.001,ray.x);
      amount*=step(sweep.z+.032,z)*step(-.231,p.y)*step(p.y,.464)*step(abs(p.x),1.711);
      if(abs(p.x)<sweep.y&&p.y>-.218&&p.y<.416){
        float hit=asin(clamp(p.x/sweep.y,-1.,1.));
        float age=min(mod(sweep.x-hit,6.2831853),mod(sweep.x-3.14159265+hit,6.2831853))/sweep.w;
        amount*=smoothstep(.045,1.56,age)*.862;
      }
      dropUv=p*.936+.5;
    }
    vec3 drops=water(dropUv,sweep.z>0.?12.:14.,amount)+water(dropUv+vec2(sweep.z>0.?.15:.15*texel.y/texel.x,.179),27.,amount);
    if(sweep.z>0.){
       vec2 fine=water(dropUv+vec2(.38,.174),43.,amount).xz;
       col+=vec3(.268,.396,.581)*(drops.z+.48*fine.y);
    }
    float power=smoothstep(0.,.00125,length(drops.xy));
    if(power>0.)col=mix(col,textureLod(source,uv0-drops.xy*2.,1.).rgb,.63*power)+.21*drops.z;
  }
  col*=exposure*vec3(1.+grade,1.+grade*.15,1.-grade*.8);
  float grey=dot(col,vec3(.2126,.7152,.0722));
  col=mix(vec3(grey),col,saturation);
  col*=1.-vignette*smoothstep(.048,.56,dot(center,center));
  col=.19*pow(max(vec3(0.),col/.19),vec3(contrast));
  if(split>0.&&uv0.x<split)col=base;
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)*.0035;
  if(overlap>0.){
    vec3 old=texture2D(previousImage,uv0).rgb;
    vec3 rgb=max(gl_FragColor.rgb,vec3(0.));
    gl_FragColor.rgb=sqrt(mix(rgb*rgb,old*old,overlap));
  }
}`;
const scalar = (v = 0) => ({ value: v });

export class WorldLens {
  private pass = new T.Scene();
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private u = {
    previousImage: { value: null as T.FramebufferTexture | null },
    overlap: scalar(),
    source: { value: null as T.Texture | null },
    optics: { value: null as T.Texture | null },
    zBuffer: { value: null as T.Texture | null },
    inverseP: { value: new T.Matrix4() },
    texel: { value: new T.Vector2() },
    sun: { value: new T.Vector3() },
    sweep: { value: new T.Vector4() },
    paneRay: { value: new T.Matrix4() },
    detail: scalar(1),
    precipitation: scalar(),
    phase: scalar(),
    spread: { value: new T.Vector2() },
    plume: { value: Array.from({ length: 4 }, () => new T.Vector3()) },
    radius: scalar(),
    focus: scalar(),
    shutter: scalar(),
    bloom: scalar(),
    exposure: scalar(),
    contrast: scalar(),
    saturation: scalar(),
    grade: scalar(),
    aperture: scalar(),
    occlusion: scalar(),
    vignette: scalar(),
    split: scalar(),
  };
  private mask = new T.ShaderMaterial({
    uniforms: this.u,
    vertexShader,
    fragmentShader: gather,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  private resolve = new T.ShaderMaterial({
    uniforms: this.u,
    vertexShader,
    fragmentShader: resolve,
    depthWrite: false,
    depthTest: false,
  });
  private sheet = new T.Mesh(
    new T.BufferGeometry().setAttribute(
      "position",
      new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    ),
    this.mask,
  );
  private hdr?: T.WebGLRenderTarget;
  private blur?: T.WebGLRenderTarget;
  private size = new T.Vector2();
  private litScene = -1;
  readonly active: boolean;
  readonly stats = { calls: 0, triangles: 0 };
  constructor(private gl: T.WebGLRenderer) {
    this.active =
      gl.extensions.has("EXT_color_buffer_float") && gl.extensions.has("OES_texture_float_linear");
    this.pass.add(this.sheet);
    this.sheet.frustumCulled = false;
  }
  prepare(world: WorldView) {
    const { scene, camera } = world.projection?.() ?? world;
    prepareShotLights(scene);
    return preparePrograms(
      this.gl,
      scene,
      camera,
      this.active
        ? {
            geometry: this.sheet.geometry,
            visibility: this.mask,
            screen: this.resolve,
            camera: this.camera,
          }
        : undefined,
      true,
    );
  }
  // Shadows, reflections, mirrors and instrument feeds belong to the
  // centred view. Recompute once, before the first spatial sample.
  prepareExposure(world: WorldView, id: WorldId, prefs: ViewOptions) {
    const gl = this.gl;
    const { scene } = world.projection?.() ?? world;
    // Secondary cameras normally reuse a depth map. A cold rear view,
    // reflection or dual sensor must first allocate a real comparison
    // texture. Apply this to posters and preview films as well as live play.
    // A seek can move the view to a completely different part of the
    // circuit. Render reflection and mirror shadows for that location.
    if (this.litScene !== world.scene.id || (id === "driving" && prefs.instant)) {
      gl.shadowMap.needsUpdate = true;
      this.litScene = world.scene.id;
    }
    prepareShotLights(scene);
    world.beforeDraw?.(gl, prefs.tier);
  }
  photo(world: WorldView, f: WorldFrame, id: WorldId, prefs: ViewOptions) {
    this.prepareExposure(world, id, prefs);
    const sensor = world.projection?.()?.camera ?? world.camera;
    return exposeStill(sensor, this.gl.domElement, prefs.tier, () =>
      this.render(world, f, id, prefs, true),
    );
  }
  render(world: WorldView, f: WorldFrame, id: WorldId, prefs: ViewOptions, samePose = false) {
    if (!samePose) this.prepareExposure(world, id, prefs);
    const gl = this.gl,
      u = this.u,
      tier = prefs.tier;
    const { scene, camera } = world.projection?.() ?? world;
    // Keep the same linear radiance pipeline at all automatic quality
    // levels. Switching the main camera to the default framebuffer would
    // recompile every material with output colour conversion and ACES.
    if (!this.active) {
      if (this.hdr) this.free();
      gl.render(scene, camera);
      this.saveStats();
      return;
    }
    const { x: w, y: h } = gl.getDrawingBufferSize(this.size);
    const detail = tier > 0;
    const samples = Math.min(tier === 2 ? 4 : tier === 1 ? 2 : 0, gl.capabilities.maxSamples);
    if (
      !this.hdr ||
      !this.blur ||
      this.hdr.width !== w ||
      this.hdr.height !== h ||
      this.hdr.samples !== samples
    ) {
      this.free();
      this.hdr = new T.WebGLRenderTarget(w, h, {
        type: T.HalfFloatType,
        depthTexture: new T.DepthTexture(w, h),
        samples,
        generateMipmaps: detail,
        minFilter: detail ? T.LinearMipmapLinearFilter : T.LinearFilter,
      });
      this.blur = new T.WebGLRenderTarget(Math.ceil(w * 0.5), Math.ceil(h * 0.5), {
        type: T.HalfFloatType,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
      });
      u.source.value = this.hdr.texture;
      u.zBuffer.value = this.hdr.depthTexture;
      u.texel.value.set(1 / w, 1 / h);
    }
    u.optics.value = detail ? this.blur.texture : null;
    u.detail.value = +detail;
    const p = { ...profiles[id], ...world.optics };
    u.inverseP.value.copy(camera.projectionMatrixInverse);
    u.radius.value = p.contact ?? 0.055;
    u.focus.value = p.focus ?? 3;
    u.aperture.value = p.aperture ?? 0;
    u.shutter.value = (p.motion ?? 0) * 0.006;
    u.occlusion.value = p.occlusion ?? 0.96;
    u.vignette.value = p.vignette ?? 0.24;
    u.bloom.value = p.bloom ?? 0.06;
    u.exposure.value = p.exposure ?? 1;
    u.saturation.value = p.saturation ?? 1;
    u.contrast.value = p.contrast ?? 1.08;
    u.grade.value = p.warmth ?? 0;
    u.split.value = p.split ?? 0;
    u.sun.value.set(0, 0, 0);
    gl.setRenderTarget(this.hdr);
    gl.render(scene, camera);
    this.saveStats();
    u.phase.value = f.t;
    u.precipitation.value = p.precipitation ?? 0;
    if (p.wiper) {
      const { phase, span, rate, glass } = p.wiper;
      const basis = u.paneRay.value.copy(glass.matrixWorld).invert().multiply(camera.matrixWorld);
      u.sweep.value.set(phase, span, -basis.elements[12], rate);
      basis.setPosition(0, 0, 0).multiply(camera.projectionMatrixInverse);
    } else u.sweep.value.set(0, 0, 0, 0);
    u.spread.value.set(0, 0);
    if (p.heat)
      for (let i = 0; i < Math.min(p.heat.length, 2); i++) {
        const { nozzle, tail, width } = p.heat[i];
        for (let j = 0; j < 2; j++) {
          const point = u.plume.value[2 * i + j];
          point.copy(j === 0 ? nozzle : tail).applyMatrix4(camera.matrixWorldInverse);
          const depth = -point.z;
          point.applyMatrix4(camera.projectionMatrix);
          point.set(0.5 + 0.5 * point.x, 0.5 + 0.5 * point.y, depth);
        }
        const z = u.plume.value[2 * i].z;
        if (z > camera.near && u.plume.value[2 * i + 1].z > camera.near)
          u.spread.value.setComponent(i, (width * 0.5 * camera.projectionMatrix.elements[5]) / z);
      }
    if (p.light && p.flare) {
      const direction = u.sun.value
        .copy(p.light)
        .normalize()
        .transformDirection(camera.matrixWorldInverse);
      const level = p.flare * T.MathUtils.smoothstep(-direction.z, 0.53, 0.79);
      direction.applyMatrix4(camera.projectionMatrix);
      direction.set(direction.x * 0.5 + 0.5, direction.y * 0.5 + 0.5, level);
    }
    if (detail) {
      this.sheet.material = this.mask;
      gl.setRenderTarget(this.blur);
      gl.render(this.pass, this.camera);
    }
    this.sheet.material = this.resolve;
    gl.setRenderTarget(null);
    gl.render(this.pass, this.camera);
  }
  /** Copy the last exposed image on the GPU only when changing angles.
   * The system framebuffer isn't preserved, so resolve the retained linear
   * color and optics buffers first. Never read pixels back to the CPU. */
  freeze() {
    const gl = this.gl;
    const { x: w, y: h } = gl.getDrawingBufferSize(this.size);
    if (
      !this.active ||
      !this.hdr ||
      !this.blur ||
      w !== this.hdr.width ||
      h !== this.hdr.height ||
      gl.getContext().isContextLost()
    ) {
      this.dissolve(0);
      return false;
    }
    this.sheet.material = this.resolve;
    gl.setRenderTarget(null);
    gl.render(this.pass, this.camera);
    const image = new T.FramebufferTexture(w, h);
    image.minFilter = image.magFilter = T.LinearFilter;
    gl.copyFramebufferToTexture(image);
    this.u.previousImage.value?.dispose();
    this.u.previousImage.value = image;
    this.u.overlap.value = 1;
    return true;
  }
  dissolve(remaining: number) {
    const u = this.u;
    u.overlap.value = u.previousImage.value ? remaining : 0;
    if (remaining <= 0 && u.previousImage.value) {
      u.previousImage.value.dispose();
      u.previousImage.value = null;
    }
  }
  private saveStats() {
    const r = this.gl.info.render;
    this.stats.calls = r.calls;
    this.stats.triangles = r.triangles;
  }
  free() {
    this.dissolve(0);
    this.hdr?.dispose();
    this.blur?.dispose();
    this.hdr = this.blur = undefined;
    this.u.optics.value = this.u.source.value = this.u.zBuffer.value = null;
  }
  dispose() {
    this.free();
    this.mask.dispose();
    this.resolve.dispose();
    this.sheet.geometry.dispose();
  }
}
