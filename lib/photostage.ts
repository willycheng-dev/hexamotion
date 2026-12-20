import * as T from "three";
import { GroundedSkybox } from "three/addons/objects/GroundedSkybox.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import type { Stage } from "./render-profile";
import { lightMap, type LightMap } from "./studio-light";

// Radiance is not clamped to the SDR range. Dimensions in studio metres.
// Long sides of the strip lights reflect vertically along honed steel shafts.
export function softboxes(renderer: T.WebGLRenderer) {
  const room = new T.Scene();
  room.background = new T.Color().setRGB(0.045, 0.06, 0.081);
  const card = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    power: number,
    colour: number,
  ) => {
    const material = new T.MeshBasicMaterial({
      color: new T.Color(colour).multiplyScalar(power),
      side: T.DoubleSide,
    });
    const plane = new T.Mesh(new T.PlaneGeometry(w, h), material);
    plane.up.set(0, 0, 1);
    plane.position.set(x, y, z);
    plane.lookAt(0, 0, 0);
    room.add(plane);
  };
  card(0, 0.1, -3, 18, 18, 0.17, 0x9a9ca3);
  card(-1, -0.45, 3.5, 5.5, 2.15, 4.9, 0xfff8ed);
  card(0.9, 1.8, 3.6, 5, 0.55, 7, 0xd2ebff);
  card(-3, -2, 0.65, 1.25, 5.8, 6.7, 0xd3eaff);
  card(-3, -0.93, 0.65, 0.19, 5.8, 8.1, 0xbbe0ff);
  card(2.36, -3, 0.35, 3.5, 4.4, 0.56, 0xf6f8ff);
  card(0.13, -3, 0.2, 0.28, 5.25, 6.5, 0xe9f5ff);
  card(3, -0.26, 0.37, 0.48, 5.5, 6, 0xffdcc4);
  card(3, 0.31, 0.37, 0.105, 5.5, 3.2, 0xffae6a);
  card(-0.6, 3, 0.16, 2.8, 5.6, 1.8, 0xe1f5ff);
  card(-2.2, 2, 0.5, 0.69, 5.7, 5.7, 0xa2dfff);
  const generator = new T.PMREMGenerator(renderer);
  const atlas = generator.fromScene(room, 0.012, 0.1, 12, { size: 128 });
  for (const m of room.children as T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[]) {
    m.geometry.dispose();
    m.material.dispose();
  }
  generator.dispose();
  return atlas;
}
const stageVertex = /* glsl */ `
  varying vec2 xy;
  varying vec4 refCoord;
  varying vec3 point;
  uniform mat4 reflectProjection;
  void main(){
    xy=position.xy;
    vec4 p=modelMatrix*vec4(position,1.);
    point=p.xyz;
    refCoord=reflectProjection*p;
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`;
const stageFragment = /* glsl */ `
varying vec2 xy;
varying vec4 refCoord;
varying vec3 point;
uniform float showGrid, inspection, hangar, baseRadius, hasMirror, safeRadius;
uniform sampler2D reflection;
uniform vec3 horizon;
uniform float linearOutput;
float grain(vec2 p) {
  vec3 a = fract(p.xyx * vec3(.1031,.11369,.13787));
  a += dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z)-.5;
}
float slit(float t,float h,float d) {
  return 1.-smoothstep(max(0.,h-d*.6),h+d*.6,abs(t));
}
float grid(vec2 p){
  vec2 w=max(fwidth(p),vec2(.0001));
  vec2 d=abs(fract(p-.5)-.5)/w;
  return 1.-min(1.,min(d.x,d.y));
}
float pool(vec2 p){return exp(-dot(p,p));}
void main(){
  float r=length(xy);
  float a=atan(xy.y,xy.x)/6.2831853;
  float dl=max(.00008,fwidth(r));
  float da=max(.0001,dl/max(.01,r));
  float ticks=slit(fract(a*120.+.5)-.5,.087,da*19.);
  float big=slit(fract(a*12.+.5)-.5,.009,da*1.91);
  float mid=slit(fract(a*24.+.5)-.5,.014,da*3.82);
  float d=r-safeRadius;
  float fade=1.-smoothstep(.72,2.48,r);
  float fine=1.-smoothstep(.0005,.0045,dl);
  float dust=grain(floor(xy*vec2(452.,1789.)))*fine*.021+grain(gl_FragCoord.xy)*.007;
  vec2 b=xy-vec2(-.64,.48);
  vec2 keyUV=vec2(.81*b.x-.59*b.y,.59*b.x+.81*b.y);
  vec3 backLight=vec3(.166,.254,.345)*pool(keyUV*vec2(1.42,1.68));
  vec3 warm=vec3(.25,.125,.056)*pool((xy-vec2(.64,.56))*vec2(1.73,2.75));
  vec3 dark=vec3(.037,.054,.076)+backLight+warm+vec3(.091,.11,.139)*pool(xy*1.1);
  vec3 bright=vec3(.906,.917,.922)+vec3(.063,.058,.048)*pool(b)
    -vec3(.12,.135,.143)*pool((xy-vec2(.24,-.32))*1.77);
  vec3 c=mix(dark,bright,inspection);
  float radius=safeRadius+.095;
  if(hangar>.5 && r>radius) discard;
  float deck=1.-smoothstep(-dl,dl,d-.067);
  float fres=pow(1.-clamp(normalize(cameraPosition-point).z,0.,1.),3.);
  if(hangar>.5) c=.5*c+vec3(.18,.168,.16);
  c+=dust;
  c+=deck*mix(vec3(.052,.052,.049),vec3(-.016,-.019,-.020),inspection);
  c+=mix(.027,-.037,inspection)*showGrid*fade*(.76*grid(xy*10.)+.54*grid(xy*2.));
  c*=1.-.48*slit(d-.067,max(.0024,dl*.5),dl)*fade;
  c+=vec3(.10)*slit(d-.0634,.00095,dl)*fade;
  float ring=slit(d,max(.00055,dl*.32),dl);
  float marks=ticks*slit(d-.007,.0068,dl)+mid*slit(d-.001,.014,dl);
  float pointer=big*slit(d+.002,.023,dl);
  c+=showGrid*fade*mix(vec3(.39,.59,.73),vec3(-.26,-.303,-.322),inspection)*(.26*ring+.39*marks);
  c=mix(c,vec3(.935,.416,.144),showGrid*pointer*.97*fade);
  if(hangar>.5){
    float paint=slit(d-.08,.008,dl)*step(.49,fract(a*54.+d*31.));
    c=mix(c,vec3(.9,.575,.132),paint);
  }
  if(hasMirror>.5 && r<1.6){
    vec2 uv=.5+.5*refCoord.xy/refCoord.w;
    float edge=smoothstep(0.,.06,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
    vec4 sampleA=texture2DLodEXT(reflection,uv+dust*.09,1.5+min(2.7,max(0.,d+.06)*6.));
    vec3 image=pow(max(vec3(0.),sampleA.rgb),vec3(.48));
    c=c*(1.-sampleA.a*edge*.17)+image*edge*fade*(.19+.19*fres-.07*inspection);
  }
  float ao=pool(xy/(baseRadius*.98));
  c*=1.-ao*.81;
  // Six local contacts under the adjustable elastomer feet.
  float sector=(fract(a*6.+.5)-.5)*1.04719755;
  vec2 foot=r*vec2(cos(sector),sin(sector))-vec2(.83*baseRadius,0.);
  c*=1.-.86*pool(foot*18.);
  c+=grain(gl_FragCoord.xy)*.003;
  if(linearOutput>.5){
    // Inverse fit to the instrument lens response keeps scale ink stable across tiers.
    c=pow(clamp(c,0.,.993),vec3(1.68))*.42/(1.-pow(clamp(c,0.,.993),vec3(2.6)))+.007;
  }
  // Fade into the true clear colour before the far edge of the stage.
  // The sweep stays continuous even on the lowest side-view orbit.
  gl_FragColor=vec4(mix(c,horizon,smoothstep(3.4,13.,r)),1.);
}`.replace("texture2DLodEXT", "textureLod");

/** The stage moves with the foundation during wave compensation. The room and lights stay still. */
export class PhotoStage {
  readonly root = new T.Group();
  private atlas: LightMap;
  private bay?: GroundedSkybox;
  private loading = false;
  private destroyed = false;
  private hdr: T.DataTexture | null = null;
  private reflection?: T.WebGLRenderTarget;
  private inverseCamera = new T.PerspectiveCamera();
  private normal = new T.Vector3();
  private pos = new T.Vector3();
  private view = new T.Vector3();
  private mirrorUp = new T.Vector3();
  private matrix = new T.Matrix4();
  private last = -1e6;
  private prevCamera = new T.Matrix4();
  private prevSensor = new T.Matrix4();
  private prevFloor = new T.Matrix4();
  private style: Stage = "midnight";
  private radiance = new T.Color();
  private skyColor = new T.Color(0x070a0e);
  private readonly uniforms = {
    horizon: { value: new T.Color() },
    linearOutput: { value: 0 },
    inspection: { value: 0 },
    hangar: { value: 0 },
    showGrid: { value: 1 },
    baseRadius: { value: 0.492 },
    safeRadius: { value: 0.593 },
    hasMirror: { value: 0 },
    reflection: { value: null as T.Texture | null },
    reflectProjection: { value: this.matrix },
  };
  private material = new T.ShaderMaterial({
    vertexShader: stageVertex,
    fragmentShader: stageFragment,
    uniforms: this.uniforms,
    toneMapped: false,
  });
  private floor = new T.Mesh(new T.PlaneGeometry(80, 80), this.material);
  private shadow = new T.ShadowMaterial({ depthWrite: false, opacity: 0.46 });
  constructor(
    private scene: T.Scene,
    private renderer: T.WebGLRenderer,
  ) {
    this.atlas = lightMap("softboxes") ?? softboxes(renderer);
    this.floor.position.z = -0.07225;
    this.root.add(this.floor);
    const catcher = new T.Mesh(new T.PlaneGeometry(3, 3), this.shadow);
    catcher.position.z = -0.07215;
    catcher.receiveShadow = true;
    this.root.add(catcher);
    this.scene.add(this.root);
    this.set("midnight");
  }
  set(style: Stage) {
    this.style = style;
    const light = style === "inspection",
      hangar = style === "hangar";
    this.uniforms.inspection.value = Number(light);
    this.uniforms.hangar.value = Number(hangar && !!this.bay);
    this.scene.environment = hangar && this.hdr ? this.hdr : this.atlas.texture;
    this.scene.environmentRotation.set(
      hangar && this.hdr ? Math.PI / 2 : 0,
      0,
      hangar && this.hdr ? 2.39 : -0.18,
      "ZXY",
    );
    this.scene.environmentIntensity = light ? 0.99 : hangar && this.hdr ? 0.72 : 0.68;
    this.renderer.toneMappingExposure = light ? 1.1 : hangar ? 1.03 : 0.98;
    this.scene.background = this.skyColor.setHex(light ? 0xe7eaeb : 0x070a0e);
    this.shadow.opacity = light ? 0.21 : 0.34;
    if (this.bay) this.bay.visible = hangar;
    if (hangar && !this.bay && !this.loading) {
      this.loading = true;
      new HDRLoader().load(
        import.meta.env.BASE_URL + "stage/empty_warehouse_01_2k.hdr",
        (map) => {
          this.loading = false;
          if (this.destroyed) {
            map.dispose();
            return;
          }
          // The ground and radiance share a source, but the two samplers need different mappings.
          this.hdr = map.clone();
          this.hdr.mapping = T.EquirectangularReflectionMapping;
          this.hdr.needsUpdate = true;
          this.bay = new GroundedSkybox(map, 1.6, 22, 72);
          this.bay.rotation.set(Math.PI / 2, 0, 2.39, "ZXY");
          this.bay.position.z = 1.512;
          this.bay.renderOrder = -10;
          this.scene.add(this.bay);
          this.set(this.style);
        },
        undefined,
        () => {
          this.loading = false;
        },
      );
    }
    this.last = -1e6;
  }
  render(
    time: number,
    camera: T.PerspectiveCamera,
    grid: boolean,
    radius: number,
    mirrorSize: number,
    linear: boolean,
    exact = false,
  ) {
    const u = this.uniforms;
    u.horizon.value.copy(this.skyColor);
    if (!linear) u.horizon.value.convertLinearToSRGB();
    u.showGrid.value = Number(grid);
    u.linearOutput.value = Number(linear);
    u.baseRadius.value = radius + 0.072;
    u.safeRadius.value = radius + 0.165;
    camera.updateMatrixWorld();
    this.root.updateMatrixWorld();
    this.normal.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    this.pos.copy(this.root.position).addScaledVector(this.normal, -0.07225);
    const height = this.view.copy(camera.position).sub(this.pos).dot(this.normal);
    if (!mirrorSize || height <= 0.004) {
      u.hasMirror.value = 0;
      return;
    }
    if (this.reflection?.width !== mirrorSize) {
      this.reflection?.dispose();
      this.reflection = new T.WebGLRenderTarget(mirrorSize, mirrorSize, {
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        depthBuffer: true,
      });
      u.reflection.value = this.reflection.texture;
      this.last = -1e6;
    }
    u.hasMirror.value = 1;
    // A deck at sea changes the plane even if the eye stays still. A lens
    // change or film seek must never reuse a differently projected floor.
    // Stationary views can refresh at 60/30 Hz in high/standard quality.
    const interval = mirrorSize >= 400 ? 16 : 32;
    if (
      !exact &&
      time >= this.last &&
      time - this.last < interval &&
      this.prevCamera.equals(camera.matrixWorld) &&
      this.prevSensor.equals(camera.projectionMatrix) &&
      this.prevFloor.equals(this.root.matrixWorld)
    )
      return;
    this.last = time;
    this.prevCamera.copy(camera.matrixWorld);
    this.prevSensor.copy(camera.projectionMatrix);
    this.prevFloor.copy(this.root.matrixWorld);
    const r = this.renderer,
      cam = this.inverseCamera;
    cam.position.copy(camera.position).addScaledVector(this.normal, -2 * height);
    const aim = camera.getWorldDirection(this.view).reflect(this.normal).add(cam.position);
    cam.up.copy(this.mirrorUp.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(this.normal));
    cam.lookAt(aim);
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const prev = this.scene.background,
      shadow = r.shadowMap.autoUpdate,
      target = r.getRenderTarget();
    const alpha = r.getClearAlpha();
    r.getClearColor(this.radiance);
    try {
      this.root.visible = false;
      if (this.bay) this.bay.visible = false;
      this.scene.background = null;
      r.shadowMap.autoUpdate = false;
      r.setClearColor(0, 0);
      r.setRenderTarget(this.reflection);
      r.render(this.scene, cam);
    } finally {
      r.setRenderTarget(target);
      r.setClearColor(this.radiance, alpha);
      r.shadowMap.autoUpdate = shadow;
      this.scene.background = prev;
      this.root.visible = true;
      if (this.bay) this.bay.visible = this.style === "hangar";
    }
  }
  release() {
    this.atlas.dispose();
    this.reflection?.dispose();
    this.reflection = undefined;
    this.uniforms.reflection.value = null;
  }
  restore() {
    if (this.destroyed) return;
    // Reuse the CPU array if present. An uncached fallback only existed on the GPU.
    this.atlas = lightMap("softboxes") ?? softboxes(this.renderer);
    this.set(this.style);
  }
  dispose() {
    this.destroyed = true;
    this.atlas.dispose();
    this.hdr?.dispose();
    this.reflection?.dispose();
    if (this.bay) (this.bay.material as T.MeshBasicMaterial).map?.dispose();
  }
}
