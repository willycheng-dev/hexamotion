import * as T from "three";
import { preparePrograms } from "./shader-ready";

// Contact shadows at millimetre scale. Resolve device depth, reconstruct positions in
// camera space and integrate occlusion in a bounded radius. Scale all samples by distance,
// never by animation time (a static camera must not cause shimmering highlights).
const vertexShader = `
varying vec2 coord;
void main(){ coord=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
`;
const common = `
uniform sampler2D zImage;
uniform mat4 inverseP;
uniform vec2 texel;
varying vec2 coord;
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 positionAt(vec2 uv){
  vec4 p=inverseP*vec4(uv*2.-1.,textureLod(zImage,uv,0.).r*2.-1.,1.);
  return p.xyz/p.w;
}
float distanceAt(vec2 uv){
  float d=textureLod(zImage,uv,0.).r*2.-1.;
  return 1./max(1.e-6,inverseP[2].w*d+inverseP[3].w);
}
`;
const ambient =
  common +
  `
void main(){
  // Reconstruct on depth pixel centres even at a fractional mask scale.
  vec2 sampleUV=(floor(coord/texel)+.5)*texel;
  vec3 p=positionAt(sampleUV);
  if(p.z< -5.){gl_FragColor=vec4(1.,-p.z,0.,1.);return;}
  vec3 u=positionAt(sampleUV+vec2(texel.x,0.))-p;
  vec3 v=p-positionAt(sampleUV-vec2(texel.x,0.));
  vec3 l=positionAt(sampleUV+vec2(0.,texel.y))-p;
  vec3 r=p-positionAt(sampleUV-vec2(0.,texel.y));
  vec3 norm=normalize(cross(abs(u.z)<abs(v.z)?u:v,abs(l.z)<abs(r.z)?l:r));
  float angle=hash(gl_FragCoord.xy)*6.2831853;
  vec2 ray=vec2(cos(angle),sin(angle));
  vec2 scale=clamp(vec2(.056) / (-2.*p.z*vec2(inverseP[0].x,inverseP[1].y)),texel*3.,vec2(.135));
  float shadow=0.;
  for (int i=0;i<20;i++){
    float t=(float(i)+.65)/20.;
    vec2 delta=round(ray*(texel*1.85+scale*t*t)/texel)*texel;
    vec3 d=positionAt(sampleUV+delta)-p;
    float len=length(d);
    shadow+=max(0.,dot(norm,d)/max(.00001,len)-.095-.00028/max(.0001,len))
      *(1.-smoothstep(.008,.075,len));
    ray=mat2(-.737369,.67549,-.67549,-.737369)*ray;
  }
  gl_FragColor=vec4(max(.18,exp(-shadow*.165)),-p.z,0.,1.);
}
`;
const resolve =
  common +
  `
uniform sampler2D image;
uniform sampler2D mask;
uniform float focus, aperture, vignette, occlusion;
void main(){
  float weight=1.,sum=1.;
  if(occlusion>0.){
  vec2 center=texture2D(mask,coord).xy;
  sum=center.x;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 neighbour=textureLod(mask,coord+texel*vec2(float(x),float(y))*1.7,0.).xy;
    float gap=(neighbour.y-center.y)*148.;
    float w=1./(1.+gap*gap);
    weight+=w; sum+=neighbour.x*w;
  }
  }
  vec3 rgb=texture2D(image,coord).rgb;
  if(aperture>.001){
    float z=distanceAt(coord);
    float lens=abs(1.-focus/max(z,.01));
    float radius=min(.010,lens*.034)*aperture;
    if(radius>texel.y*.56){
      float theta=hash(gl_FragCoord.xy)*6.2831853;
      vec2 ray=vec2(cos(theta),sin(theta));
      vec2 scale=radius*texel/texel.y;
      float acc=1.;
      for(int i=0;i<26;i++){
        float t=sqrt((float(i)+.5)/26.);
        vec2 q=coord+ray*t*scale;
        float other=distanceAt(q);
        float scatter=abs(1.-focus/max(other,.01));
        float w=other<z-.01 ? smoothstep(.04,.18,scatter) * (1.-smoothstep(scatter*.035*aperture,scatter*.035*aperture+.002,radius*t)) : 1.;
        rgb+=w*textureLod(image,q,clamp(log2(radius/texel.y)-1.84,0.,2.5)).rgb;
        acc+=w;
        ray=mat2(-.737369,.67549,-.67549,-.737369)*ray;
      }
      rgb/=acc;
    }
  }
  rgb*=mix(1.,sum/weight,occlusion);
  vec2 st=coord-.5;
  rgb*=1.-smoothstep(.06,.54,dot(st,st))*vignette;
  gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)/255.;
}`;
export class InstrumentLens {
  aperture = 0;
  focus = 0;
  vignette = 0.19;
  private hdr?: T.WebGLRenderTarget;
  private ao?: T.WebGLRenderTarget;
  private pass = new T.Scene();
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private uniform = {
    image: { value: null as T.Texture | null },
    zImage: { value: null as T.Texture | null },
    mask: { value: null as T.Texture | null },
    aperture: { value: 0 },
    focus: { value: 1 },
    vignette: { value: 0 },
    occlusion: { value: 1 },
    inverseP: { value: new T.Matrix4() },
    texel: { value: new T.Vector2() },
  };
  private ambient = new T.ShaderMaterial({
    uniforms: this.uniform,
    vertexShader,
    fragmentShader: ambient,
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
  });
  private output = new T.ShaderMaterial({
    uniforms: this.uniform,
    vertexShader,
    fragmentShader: resolve,
    depthTest: false,
    depthWrite: false,
  });
  private triangle = new T.Mesh(
    new T.BufferGeometry().setAttribute(
      "position",
      new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    ),
    this.ambient,
  );
  private size = new T.Vector2();
  stats = { calls: 0, triangles: 0 };
  readonly available: boolean;
  constructor(private r: T.WebGLRenderer) {
    this.available =
      r.extensions.has("EXT_color_buffer_float") && r.extensions.has("OES_texture_float_linear");
    this.triangle.frustumCulled = false;
    this.pass.add(this.triangle);
  }
  prepare(scene: T.Scene, camera: T.PerspectiveCamera) {
    return preparePrograms(
      this.r,
      scene,
      camera,
      this.available
        ? {
            geometry: this.triangle.geometry,
            visibility: this.ambient,
            screen: this.output,
            camera: this.camera,
          }
        : undefined,
    );
  }
  render(scene: T.Scene, camera: T.PerspectiveCamera, focus: number, tier: number, xray: boolean) {
    const r = this.r,
      u = this.uniform;
    // Avoid a second colour-space variant of every alloy when automatic
    // quality changes. Only the screen-space resolve loses detail.
    if (!this.available) {
      if (this.hdr) this.release();
      r.render(scene, camera);
      this.record();
      return;
    }
    r.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size;
    const samples = Math.min(tier === 2 ? 4 : 2, r.capabilities.maxSamples);
    if (
      !this.hdr ||
      !this.ao ||
      this.hdr.samples !== samples ||
      this.hdr.texture.generateMipmaps !== this.aperture > 0 ||
      this.hdr.width !== w ||
      this.hdr.height !== h
    ) {
      this.release();
      this.hdr = new T.WebGLRenderTarget(w, h, {
        type: T.HalfFloatType,
        samples,
        depthTexture: new T.DepthTexture(w, h),
      });
      this.ao = new T.WebGLRenderTarget(Math.ceil(w * 0.66), Math.ceil(h * 0.66), {
        type: T.HalfFloatType,
        depthBuffer: false,
        format: T.RGFormat,
      });
      u.image.value = this.hdr.texture;
      u.zImage.value = this.hdr.depthTexture;
      u.texel.value.set(1 / w, 1 / h);
    }
    this.hdr.texture.generateMipmaps = this.aperture > 0;
    this.hdr.texture.minFilter = this.aperture > 0 ? T.LinearMipmapLinearFilter : T.LinearFilter;
    u.inverseP.value.copy(camera.projectionMatrixInverse);
    u.aperture.value = this.aperture;
    u.focus.value = this.focus || focus;
    const detailed = tier > 0 || this.aperture > 0;
    u.mask.value = detailed ? this.ao.texture : null;
    u.vignette.value = this.vignette;
    u.occlusion.value = detailed ? (xray ? 0.1 : 0.97) : 0;
    r.setRenderTarget(this.hdr);
    r.render(scene, camera);
    this.record();
    if (detailed) {
      this.triangle.material = this.ambient;
      r.setRenderTarget(this.ao);
      r.render(this.pass, this.camera);
    }
    this.triangle.material = this.output;
    r.setRenderTarget(null);
    r.render(this.pass, this.camera);
  }
  private record() {
    const info = this.r.info.render;
    this.stats.calls = info.calls;
    this.stats.triangles = info.triangles;
  }
  release() {
    this.hdr?.dispose();
    this.ao?.dispose();
    this.hdr = this.ao = undefined;
    this.uniform.image.value = this.uniform.zImage.value = this.uniform.mask.value = null;
  }
  dropBuffers() {
    this.release();
    this.triangle.geometry.dispose();
    this.ambient.dispose();
    this.output.dispose();
  }
  dispose() {
    this.dropBuffers();
  }
}
