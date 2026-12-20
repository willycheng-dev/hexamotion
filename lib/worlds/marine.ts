import { stormLight } from "./squall";
import { source as soundAt } from "./acoustics";
import * as T from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { defaultView, type Optics, type WorldView } from "./types";
import { frame as exterior, cabin, portrait } from "./shot";
import { sensorRig } from "./stabilized-sensor";
import { offshore } from "./offshore";
import { waterlineProfile } from "./hull-profile";
import { underwater } from "./marine-optics";
import { createResearchVessel, createWaveBuoy } from "./marine-vessel";
import { sampleVesselWave, SEA_SWELLS, VESSEL_HEAVE_SCALE } from "./wave-field";

const media = "/worlds/marine/";
const sunDirection = new T.Vector3(-0.654, 0.752, -0.081).normalize();
const skySampling = `
uniform sampler2D uSky;
uniform float uSkyReady,uStorm,uFlash,uCloud;
vec3 stormColor(vec3 c,vec3 ray){
 float gray=dot(c,vec3(.277,.63,.093));
 vec3 shade=vec3(.016,.037,.072)+pow(max(gray,.01),2.6)*vec3(.158,.237,.327);
 // A colder break in the cloud bank puts the distant hulls in relief.
 float altitude=smoothstep(.0,.6,ray.y);
 vec3 rim=vec3(.048,.081,.128)*pow(max(.0,dot(ray,normalize(vec3(.97,.09,-.31)))),5.8);
 shade+=rim*(.69+.92*gray)*(1.-smoothstep(.0,.37,abs(ray.y)));
 shade*=1.-.53*altitude;
 float light=pow(max(0.,dot(ray,normalize(vec3(-.35,.26,-.69)))),6.);
 shade+=uFlash*(.08+light*1.64)*vec3(.45,.656,.85);
 return mix(c,shade,uStorm);
}
vec3 readSky(vec3 ray) {
  ray=normalize(ray);
  vec2 uv=vec2(0.08+atan(ray.z,ray.x)/6.2831853,0.5+asin(clamp(ray.y,-1.0,1.0))/3.14159265);
  uv.x+=.00041*uCloud;
  vec3 photograph=texture2D(uSky,uv).rgb;
  vec3 daylight=photograph*vec3(.939,.996,1.094);
  daylight*=mix(vec3(1.),vec3(.53,.707,.858),smoothstep(.0,.447,ray.y));
  photograph=stormColor(daylight,ray);
  vec3 gradient=mix(vec3(.61,.71,.76),vec3(.14,.35,.59),smoothstep(-.03,.72,ray.y));
  return mix(gradient,photograph,uSkyReady);
}`;
const coefficients = SEA_SWELLS.map(
  ([a, k, w, offset, phase]) =>
    `{float angle=uDir+${offset.toFixed(5)};vec2 d=vec2(sin(angle),cos(angle));float a=${a.toFixed(5)}*uGain;
  float f=${w.toFixed(5)}*uTime-${k.toFixed(5)}*dot(p,d)+${phase.toFixed(5)};
  h+=a*sin(f);g-=a*${k.toFixed(5)}*cos(f)*d;}`,
).join("\n");
const waveGLSL = `
uniform float uTime,uGain,uDir;
float seaHash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1193,.1385,.1263));q+=dot(q,q.yzx+16.137);
 return fract((q.x+q.y)*q.z);
}
float detail(vec2 p){
 vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(seaHash(a),seaHash(a+vec2(1,0)),f.x),mix(seaHash(a+vec2(0,1)),seaHash(a+1.),f.x),f.y);
}
void swell(vec2 p,out float h,out vec2 g){h=0.;g=vec2(0.);${coefficients}}
void shortWave(vec2 p,vec2 k,float freq,float amplitude,float phase,inout float h,inout vec2 g) {
  float a=dot(p,k)-freq*uTime+phase;
  h+=amplitude*(sin(a)-.18*cos(2.*a));
  g+=amplitude*(cos(a)+.36*sin(2.*a))*k;
}
void crossingSeas(vec2 p, inout float h,inout vec2 g) {
  // Short waves run across the longer encounter swells. At hull scale their
  // displacement averages out, but their steep asymmetric faces break the surface.
  float a=uDir+.72;vec2 d=vec2(sin(a),cos(a)),q=vec2(d.y,-d.x);
  float local=(1.-smoothstep(100.,460.,length(p)))*uGain;
  float ch=0.;vec2 dg=vec2(0.);
  shortWave(p,d*.32+q*.06,1.81,.30,1.3,ch,dg);
  shortWave(p,d*.54-q*.28,2.37,.16,2.4,ch,dg);
  shortWave(p,d*.15+q*.72,2.69,.11,.72,ch,dg);
  shortWave(p,d*.90+q*.48,3.17,.078,4.44,ch,dg);
  shortWave(p,d*1.4-q*.17,3.762,.048,.15,ch,dg);
  shortWave(p,d*.48-q*2.2,4.74,.037,2.61,ch,dg);
  float run=clamp((19.-p.x)/38.,0.,1.);
  float beam=4.83*(1.-.883*smoothstep(7.5,23.4,p.x));
  float reach=abs(p.y)-beam-run*run*1.6;
  float bow=smoothstep(-24.,-7.,p.x)*(1.-smoothstep(21.,24.,p.x));
  float shoulder=exp(-reach*reach*.69)*bow;
  float crest=.582+.186*sin(p.x*1.5+uTime*2.406)+.091*cos(p.x*2.38-uTime);
  ch+=shoulder*crest;
  dg.y-=shoulder*crest*reach*sign(p.y)*1.382;
  h+=ch*local;g+=dg*local;
}
`;
// Concentrate vertices near the vessel and the camera. The rings span the photographed horizon.
function radialSurface() {
  const rings = 152,
    steps = 279,
    position: number[] = [0, 0, 0],
    indices: number[] = [];
  for (let r = 1; r <= rings; r++) {
    const radius = 2600 * (r / rings) ** 2.65;
    for (let i = 0; i < steps; i++) {
      const angle = (2 * Math.PI * i) / steps;
      position.push(radius * Math.cos(angle), 0, radius * Math.sin(angle));
      const j = 1 + (r - 1) * steps + i,
        k = 1 + (r - 1) * steps + ((i + 1) % steps);
      if (r === 1) {
        indices.push(0, k, j);
      } else {
        indices.push(j - steps, k, j, j - steps, k - steps, k);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setIndex(indices);
  return geo;
}
const waterVertex = `
varying vec3 vPos;
varying vec4 vMirror;
uniform mat4 textureMatrix;
${waveGLSL}
void main(){
  vec2 p=vec2(position.x,-position.y);float h;vec2 g;swell(p,h,g);
  crossingSeas(p,h,g);
  vMirror=textureMatrix*vec4(position,1.);
  vPos=vec3(p.x,h,p.y);gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`;
const waterFragment = `
varying vec3 vPos;
varying vec4 vMirror;
${waveGLSL}
${skySampling}
${underwater}
uniform sampler2D uWind;
uniform sampler2D tDiffuse;
uniform float uWindReady;
uniform vec3 uSun;
void main(){
  float h;vec2 g;swell(vPos.xz,h,g);
  float depth=length(cameraPosition-vPos);
  crossingSeas(vPos.xz,h,g);
  float footprint=max(length(dFdx(vPos.xz)),length(dFdy(vPos.xz)));
  g*=1.-smoothstep(2.5,22.,footprint);
  vec2 p=vPos.xz;
  vec2 flow=vec2(sin(uDir),cos(uDir));
  mat2 crossWind=mat2(.84,-.542,.542,.84);
  vec2 windWarp=.65*vec2(sin(p.y*.12+p.x*.058+uTime*.19),cos(p.x*.12-p.y*.067-uTime*.23));
  vec3 n1=texture2D(uWind,(p+windWarp)*.026-flow*uTime*.016).rgb;
  vec3 n2=texture2D(uWind,crossWind*(p+1.5*windWarp)*.072+flow*uTime*.025).rgb;
  vec3 n3=texture2D(uWind,p*.21+vec2(uTime*.038,-uTime*.025)).rgb;
  vec2 q=(p+crossWind*windWarp*2.25)*vec2(.281,.453);
  vec2 d=vec2(detail(q+.76*flow*uTime),detail(crossWind*q*2.41-uTime*.58));
  vec2 ripple=(n1.rg-.5)*.47+crossWind*(n2.rg-.5)*.36+(n3.rg-.5)*.24;
  ripple+=(d-.5)*(.132+uStorm*.163);
  ripple*=uWindReady*(.55+.63*uGain)*(1.-smoothstep(95.,1450.,depth));
  vec3 normal=normalize(vec3(-g.x-ripple.x,1.,-g.y-ripple.y));
  vec3 viewDir=normalize(cameraPosition-vPos);
  vec3 reflectDir=reflect(-viewDir,normal);reflectDir.y=abs(reflectDir.y);
  vec3 reflection=readSky(reflectDir);
  float nv=clamp(dot(viewDir,normal),0.,1.);
  vec3 ray=refract(-viewDir,normal,eta);
  float fresnel=surfaceFresnel(nv,clamp(-dot(ray,normal),.001,1.));
  float diffuse=clamp(dot(normal,uSun)*.7+.2,0.,1.);
  float crest=smoothstep(-.85,1.3,h);
  vec3 volume=mix(vec3(.0027,.018,.035),vec3(.011,.113,.152),crest*.55+diffuse*.35);
  float scatter=pow(max(0.,dot(-viewDir,uSun))+.093,3.4);
  volume+=vec3(.014,.126,.119)*scatter*crest;
  volume*=1.-uStorm*(.663-.323*uFlash);
  vec3 vessel=(uHullSpace*vec4(vPos,1.)).xyz;
  vec3 crossSection=hullLookup(vessel.xy);
  float lit=(.293+.667*diffuse+.18*n1.b)*mix(1.,.186+.39*uFlash,uStorm);
  volume=throughSea(volume,vessel,ray,crossSection,lit,footprint);
  vec3 water=mix(volume,reflection*.81,fresnel);
  // The wash follows the moving waterline, including the roll and pitch
  // of the entire vessel and the asymmetric flare towards the bow.
  float side=abs(vessel.z);
  float beam=crossSection.x;
  float hullRange=smoothstep(-26.,-17.,p.x)*(1.-smoothstep(19.,26.,p.x));
  float hullShade=exp(-pow(max(side-beam,0.)*.33,1.2))*hullRange;
  water*=1.-hullShade*.42;
  // The offscreen mirror sees the actual hull and its moving equipment. Distort the
  // lookup with local wave slopes and fade into the photographic sky outside the hull.
  vec2 projected=vMirror.xy/vMirror.w;
  vec2 distortion=vec2(normal.x*.037+normal.z*.019,normal.z*.080);
  vec3 shipReflection=texture2D(tDiffuse,clamp(projected+distortion,.001,.999)).rgb;
  float nearVessel=exp(-max(side-beam,0.)*.085)*smoothstep(-36.,-20.,p.x)*(1.-smoothstep(17.,32.,p.x));
  water=mix(water,shipReflection*.69,nearVessel*(.142+.623*fresnel));
  vec3 halfDir=normalize(viewDir+uSun);
  float glint=pow(max(dot(halfDir,normal),0.),330.);
  vec3 lobe=mix(vec3(1.7,1.51,1.166),vec3(.262,.411,.664),uStorm);
  water+=lobe*(glint*2.33+.27*pow(max(dot(halfDir,normal),0.),56.));
  // Near the bridge, the moving crest breaks up the warm spill from the work lights.
  vec2 offset=vec2(p.x-1.6,p.y);
  float pool=exp(-dot(offset,offset*vec2(.0062,.0354)));
  water+=uStorm*vec3(.21,.113,.044)*pool*(.29+1.36*d.x)*(.51+abs(normal.x)+abs(normal.z));
  // Windswept breakers and the fragmented seam of white water beside the ship.
  vec2 wind=(p+windWarp*1.37)+flow*(uTime*.47);
  float froth=detail(wind*.883)*.29+detail(wind*2.53)*.274+detail(wind*6.77)*.216+detail(wind*12.11)*.108+d.y*.112;
  float windCrest=smoothstep(.145,.357,dot(g+ripple,flow))*smoothstep(.153,1.12,h);
  float network=smoothstep(.384,.684,froth+.053*n1.r);
  float whitecaps=windCrest*network*(.116+.771*uGain+.478*uStorm);
  float run=clamp((19.-p.x)/38.,0.,1.);
  float shoulder=abs(side-beam-.15-run*run*1.6-.24*sin(p.x*.84-uTime*1.5));
  float contact=exp(-shoulder*.614);
  float bowWash=hullRange*crossSection.z*contact*(.11+1.52*network)*(.8+.21*sin(p.x*1.45+p.y*2.-uTime));
  float astern=clamp((-p.x-16.)/48.,0.,1.);
  float edge=abs(side-(4.82+astern*11.88+.548*sin(p.x*.743+uTime)+1.8*(d.x-.5)));
  float fade=smoothstep(.0,.09,astern)*(1.-smoothstep(.29,1.,astern));
  float wake=fade*(exp(-edge*.84)+.67*exp(-abs(side-2.26)*.38))*network;
  float buoyDist=abs(length(p-vec2(-26.5,6.5))-1.62);
  float foam=clamp(whitecaps+bowWash+wake+exp(-buoyDist*1.18)*network,0.,.953);
  vec3 aerated=mix(vec3(.019,.19,.182),vec3(.74,.859,.836),smoothstep(.006,.798,foam+.3*froth));
  aerated*=mix(1.,.224+.334*uFlash,uStorm)*(.54+.645*diffuse);
  water=mix(water,aerated,foam*(1.-smoothstep(.65,4.4,footprint)));
  float haze=1.-exp(-depth*(.00073+uStorm*.00111));
  vec3 horizon=readSky(normalize(vec3(-viewDir.x,.018,-viewDir.z)));
  vec3 distantWater=mix(vec3(.025,.11,.15),horizon*.80,.64);
  water=mix(water,distantWater,smoothstep(4.,30.,footprint)*.80);
  water=mix(water,horizon*.89,haze*.89);
  gl_FragColor=vec4(water,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createMarineWorld(manager?: T.LoadingManager): WorldView {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.18, 3200);
  scene.name = "North Atlantic research station";
  const resources = new T.TextureLoader(manager);
  const skyReady = { value: 0 },
    windReady = { value: 0 };
  const sky = resources.load(media + "broken-cloud-sky.jpg", (texture) => {
    skyReady.value = 1;
    texture.mapping = T.EquirectangularReflectionMapping;
    scene.environment = texture;
    scene.environmentIntensity = 0.68;
    scene.environmentRotation.y = -0.42 * Math.PI * 2;
  });
  sky.colorSpace = T.SRGBColorSpace;
  sky.wrapS = T.RepeatWrapping;
  const wind = resources.load(media + "wind-surface.jpg", () => {
    windReady.value = 1;
  });
  wind.wrapS = wind.wrapT = T.RepeatWrapping;
  wind.anisotropy = 4;
  const shared = {
    uSky: { value: sky },
    uSkyReady: skyReady,
    uStorm: { value: 0 },
    uFlash: { value: 0 },
    uCloud: { value: 0 },
  };
  const skyMat = new T.ShaderMaterial({
    uniforms: shared,
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vRay;void main(){vRay=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 vRay;${skySampling}
    void main(){gl_FragColor=vec4(readSky(vRay),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(2950, 48, 24), skyMat);
  dome.renderOrder = -2;
  dome.frustumCulled = false;
  scene.add(dome);
  const u = {
    ...shared,
    uWind: { value: wind },
    uBreadth: { value: waterlineProfile() },
    uHullSpace: { value: new T.Matrix4() },
    uWindReady: windReady,
    uTime: { value: 0 },
    uDir: { value: 0.6 },
    uGain: { value: 0.6 },
    uSun: { value: sunDirection },
  };
  const water = new Reflector(radialSurface().rotateX(Math.PI / 2), {
    textureWidth: 512,
    textureHeight: 320,
    clipBias: 0.0025,
    multisample: 0,
    shader: {
      uniforms: {
        textureMatrix: { value: null },
        tDiffuse: { value: null },
        color: { value: null },
      },
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
    },
  });
  Object.assign((water.material as T.ShaderMaterial).uniforms, u);
  water.rotation.x = -Math.PI / 2;
  water.frustumCulled = false;
  water.name = "Ocean and white water";
  scene.add(water);
  const vessel = createResearchVessel(),
    buoy = createWaveBuoy();
  scene.add(vessel.ship, buoy);
  vessel.ship.name = "R/V Aurelia";
  const kit = offshore(scene, vessel.ship, buoy, camera);
  let detailed: ReturnType<typeof sensorRig> | undefined;
  const diffuse = new T.HemisphereLight(0xc7e7ff, 0x427886, 1.35);
  scene.add(diffuse);
  const haze = new T.FogExp2(0xdde1e7, 0.00168);
  scene.fog = haze;
  const optics: Optics = { light: sunDirection, flare: 0.31, bloom: 0.144 };
  const sun = new T.DirectionalLight(0xffe8ca, 2.8);
  sun.position.copy(sunDirection).multiplyScalar(65);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -32,
    right: 32,
    top: 27,
    bottom: -27,
    near: 4,
    far: 125,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00015;
  scene.add(sun);
  const fill = new T.DirectionalLight(0x94c6e5, 0.55);
  fill.position.set(-31, 12, -28);
  scene.add(fill);
  const orientation = new T.Euler(0, 0, 0, "ZXY");
  const buoyX = -26.5,
    buoyZ = 6.5;
  return {
    scene,
    camera,
    optics,
    sources: [
      soundAt(vessel.ship, 33, -11, 1.06, 0),
      soundAt(vessel.ship, 26, 19, 0.33, 1.849),
      soundAt(buoy, 36, 0, 1.16, 0),
    ],
    update(frame, aspect, prefs = defaultView) {
      const { t } = frame,
        night = prefs.variant === 1;
      const narrow = portrait(aspect);
      // A diffuse sheet of lightning fades in over 0.4 s. No rapid flashes.
      const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const flash = night && !quiet ? stormLight(t) : 0;
      u.uCloud.value = t;
      u.uFlash.value = flash;
      u.uStorm.value = +night;
      diffuse.intensity = night ? 0.43 + flash * 0.39 : 1.04;
      sun.intensity = night ? 0.617 + flash * 1.97 : 2.361;
      sun.color.set(night ? 0x94cfff : 0xffebca);
      fill.intensity = night ? 0.19 : 0.47;
      scene.environmentIntensity = night ? 0.18 : 0.665;
      haze.color.set(night ? 0x1f3049 : 0x9cadbe);
      haze.density = night ? 0.00199 : 0.00146;
      optics.bloom = night ? 0.249 : 0.171;
      optics.exposure = night ? (prefs.camera === 1 ? 1.23 : 1.09) : 1.01;
      optics.warmth = night ? -0.061 : 0;
      optics.precipitation = night ? (prefs.camera === 1 ? (quiet ? 0 : 0.91) : 0.449) : 0;
      optics.flare = night ? 0.085 : 0.31;
      optics.aperture = 0.078;
      u.uTime.value = t;
      u.uGain.value = frame.waveHeight;
      u.uDir.value = frame.waveDirection;
      const shipY = frame.baseHeave / VESSEL_HEAVE_SCALE;
      water.position.y = shipY;
      vessel.ship.position.y = shipY;
      orientation.set(frame.baseRoll, 0, -frame.basePitch, "ZXY");
      vessel.ship.quaternion.setFromEuler(orientation);
      vessel.ship.updateWorldMatrix(true, false);
      u.uHullSpace.value.copy(vessel.ship.matrixWorld).invert();
      const close = prefs.camera === 2;
      if (close && !detailed) detailed = sensorRig(vessel.ship);
      vessel.deckRig.visible = !close;
      vessel.outerBridge.visible = prefs.camera !== 1;
      if (detailed) {
        detailed.mount.visible = close;
        if (close) detailed.update(frame);
      }
      if (!close) vessel.updateSensor(frame, vessel.ship.quaternion);
      vessel.radar.rotation.y = t * 1.85;
      const b = sampleVesselWave(t, frame.waveHeight, frame.waveDirection, buoyX, buoyZ);
      buoy.position.set(buoyX, b.height, buoyZ);
      buoy.rotation.set(b.roll, 0, -b.pitch, "ZXY");
      optics.wiper = kit.update(frame, prefs, aspect, quiet);
      switch (prefs.camera) {
        case 1:
          optics.focus = 18;
          optics.aperture = 0;
          break;
        case 2:
          cabin(
            camera,
            aspect,
            vessel.ship,
            [11.13, 6.168 + 0.259 * narrow, 3.631 + 1.46 * narrow],
            [3.42, -1.005 - 0.235 * narrow, -3.431 - 1.46 * narrow],
            46 + 23 * narrow,
          );
          optics.focus = 4.91 + 1.21 * narrow;
          optics.aperture = 0.34;
          break;
        case 3:
          optics.focus = exterior(
            camera,
            aspect,
            [38.4 + Math.sin(t * 0.14), 4.84 + shipY * 0.72, 17.5 + 6.5 * narrow],
            [5.34, 5.235 + shipY * 0.56, 0],
            37,
            1.363,
          );
          optics.aperture = 0.163;
          break;
        default:
          optics.focus = exterior(
            camera,
            aspect,
            [
              29.1 + 2.3 * Math.sin(t * 0.158) + 16 * narrow,
              13.7 + 0.5 * Math.sin(t * 0.69) + 6.87 * narrow,
              45 + 0.69 * Math.cos(t * 0.176),
            ],
            [2.341, 5.01 + 0.165 * Math.sin(t * 0.704), 0],
            32.75,
            1.576,
            -0.076 * narrow,
          );
      }
      const target = water.getRenderTarget();
      const w = prefs.tier === 2 ? 688 : prefs.tier === 1 ? 416 : 192;
      if (target.width !== w) target.setSize(w, Math.round(w / 1.56));
    },
    dispose() {
      kit.dispose();
      sky.dispose();
      wind.dispose();
      u.uBreadth.value.dispose();
      sun.shadow.dispose();
      water.getRenderTarget().dispose();
    },
  };
}
