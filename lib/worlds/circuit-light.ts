import * as T from "three";
import { raceCourse, raceLapLength } from "./race-course";
import { earthHeight } from "./circuit-profile";
import type { Optics, ViewOptions, WorldFrame } from "./types";

// Fixtures at surveyed stations on the circuit. Three local lights follow
// the vehicle's sector. The same array also positions the physical masts,
// long-range spill on the asphalt and the tiny images in the clearcoat.
export const firstBank = 9;
export const bankCount = 24;
export const bankGap = raceLapLength / bankCount;
export const lightBanks = Array.from({ length: bankCount }, (_, i) => {
  const s = firstBank + i * bankGap;
  const side = i % 2 === 0 ? 1 : -1;
  const p = raceCourse(s, side * 11.08);
  const angle = -p.heading;
  const lamp = new T.Vector3(-side * 0.945, 7.046, 0)
    .applyAxisAngle(new T.Vector3(0, 1, 0), angle)
    .add(new T.Vector3(p.x, earthHeight(p.x, p.z), p.z));
  const colour = i % 4 === 3 ? 0xffc88e : i % 4 === 1 ? 0xe4ecff : 0xb3d5ff;
  return { s, side, lamp, colour, angle };
});

// The existing CC0 horizon supplies the cloud and vegetation silhouette.
// Radiance is rebuilt from the view ray so the sun, haze and clouds follow
// the same heading in the shot, the rear camera and the puddle capture.
const skyVertex = `
varying vec3 bearing;
void main(){
 vec2 ray=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
 bearing=vec3(ray,-1.)*mat3(viewMatrix);
 gl_Position=vec4(position.xy,1.,1.);
}`;
const skyFragment = `
varying vec3 bearing;
uniform sampler2D original;
uniform vec3 disc;
uniform float night;
float hash(vec2 v){
 vec3 q=fract(v.xyx*vec3(.1031,.1087,.0973));
 q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
void main(){
 vec3 v=normalize(bearing);
 vec2 uv=vec2(fract(.5+atan(v.z,v.x)*.159154943+.12096),.5+asin(clamp(v.y,-1.,1.))*.318309886);
 vec3 base=texture2D(original,uv).rgb;
 float L=dot(base,vec3(.22,.66,.12));
 float h=max(0.,v.y);
 float horizon=exp(-h*13.);
 float light=max(0.,dot(v,disc));
 float a=length(v-disc);
 float cloud=smoothstep(.235,.65,L);
 float line=smoothstep(-.073,.134,v.y);
 vec3 col;
 if(night<.5){
   vec3 deep=mix(vec3(.587,.324,.446),vec3(.046,.121,.31),smoothstep(.13,.73,h));
   vec3 sky=mix(deep,vec3(1.98,.617,.168),exp(-h*5.89));
   sky+=vec3(1.533,.563,.135)*pow(light,11.);
   sky=mix(sky,sky*vec3(1.34,.928,.822),cloud);
   vec3 landscape=mix(vec3(.046,.031,.048),vec3(.679,.267,.116),.11+.82*L)+base*vec3(.71,.312,.21);
   float cover=smoothstep(.027,.193,L);
   col=mix(landscape,sky,max(.49*line,cover)*smoothstep(-.038,.019,v.y));
   float ring=exp(-a*11.)*1.76+exp(-a*38.)*5.84;
   col+=vec3(1.,.603,.224)*ring;
   col+=vec3(32.,23.,14.)*(1.-smoothstep(.012,.0138,a));
   col+=vec3(.078,.047,.034)*horizon;
 }else{
   vec3 sky=mix(vec3(.013,.024,.072),vec3(.0031,.006,.026),smoothstep(.07,.57,h));
   sky+=vec3(.072,.055,.056)*horizon+vec3(.019,.024,.039)*cloud;
   vec3 landscape=base*vec3(.016,.024,.045)+vec3(.003,.007,.013);
   col=mix(landscape,sky,max(line*.48,smoothstep(.045,.298,L))*smoothstep(-.064,.007,v.y));
   vec2 tile=uv*vec2(1730.,872.);
   float salt=hash(floor(tile));
   float star=1.-smoothstep(.04,.32,length(fract(tile)-.5));
   col+=vec3(.39,.54,.71)*star*smoothstep(.992,.999,salt)*line*(1.-.72*cloud)*smoothstep(.016,.253,L);
   float haze=exp(-20.*a)+.083*pow(light,12.);
   col+=vec3(.21,.39,.74)*haze;
   col+=vec3(2.8,3.2,3.84)*(1.-smoothstep(.0083,.0098,a));
 }
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;

function distantLights(scene: T.Scene) {
  const positions = [],
    colours = [];
  for (const b of lightBanks) {
    positions.push(...b.lamp.toArray());
    colours.push(...new T.Color(b.colour).toArray());
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("tint", new T.Float32BufferAttribute(colours, 3));
  const strength = { value: 0 };
  const mat = new T.ShaderMaterial({
    uniforms: { strength },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
    attribute vec3 tint;
    varying vec3 glow;
    uniform float strength;
    void main(){
      vec4 eye=modelViewMatrix*vec4(position,1.);
      float dist=length(eye.xyz);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(2060.*projectionMatrix[1][1]/max(-eye.z,1.),5.,183.);
      glow=strength*tint*exp(-.0061*dist);
    }`,
    fragmentShader: `
    varying vec3 glow;
    void main(){
      vec2 d=gl_PointCoord.xy-.5;
      float q=dot(d,d);
      float power=exp(-q*35.)*.102+exp(-q*264.)*.57+exp(-q*1666.)*1.87;
      power+=exp(-57.*abs(d.x)-225.*abs(d.y))*.94;
      gl_FragColor=vec4(glow*power,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const points = new T.Points(g, mat);
  points.name = "HX · circuit luminaire bloom";
  points.renderOrder = 4;
  scene.add(points);
  return (intensity: number) => {
    points.visible = intensity > 0;
    strength.value = intensity;
  };
}

export function circuitLight(
  scene: T.Scene,
  carrier: T.Object3D,
  haze: T.FogExp2,
  sun: T.DirectionalLight,
  fill: T.HemisphereLight,
  offset: T.Vector3,
  optics: Optics,
) {
  const banks = Array.from({ length: 3 }, () => {
    const light = new T.PointLight(0xffffff, 0, 32, 2);
    scene.add(light);
    return light;
  });
  const headlight = new T.SpotLight(0xc9e4ff, 0, 62, 0.345, 0.67, 1.84);
  headlight.position.set(0, 0.642, -2.18);
  headlight.target.position.set(0.045, -0.533, -20.91);
  carrier.add(headlight, headlight.target);
  const uniforms = {
    original: { value: null as T.Texture | null },
    night: { value: 0 },
    disc: { value: new T.Vector3() },
  };
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
    }),
  );
  sky.name = "HX · twilight horizon";
  sky.frustumCulled = false;
  sky.renderOrder = 99;
  scene.add(sky);
  const glows = distantLights(scene);
  return (f: WorldFrame, prefs: ViewOptions, panorama: T.Texture | undefined) => {
    const wet = prefs.variant === 1,
      dusk = prefs.variant === 2,
      night = prefs.variant === 3;
    const after = dusk || night;
    sky.visible = after && !!panorama;
    uniforms.night.value = +night;
    uniforms.original.value = panorama ?? null;
    glows(night ? 2.25 : dusk ? 0.73 : wet ? 0.51 : 0);
    const index = Math.floor((f.course - firstBank) / bankGap + 0.5);
    for (let j = -1; j <= 1; j++) {
      const station = (index + j + bankCount) % bankCount;
      const light = banks[station % 3];
      const bank = lightBanks[station];
      light.position.copy(bank.lamp);
      light.color.set(bank.colour);
      // At the edge of the active set the adjacent bulb is already dark.
      const d = Math.abs((f.course - firstBank) / bankGap - (index + j));
      light.intensity =
        (night ? 244 : dusk ? 53 : wet ? 31 : 0) * (1 - T.MathUtils.smoothstep(d, 1.1, 1.48));
    }
    headlight.intensity = night ? 429 : dusk ? 109 : wet ? 106 : 0;
    headlight.target.position.x = 0.046 + 2.13 * f.steering;
    if (night) offset.set(7.93, 16.4, -21.72);
    else if (dusk) offset.set(-3.25, 3.58, -27.51);
    else offset.set(-20, 16, -24);
    uniforms.disc.value.copy(offset).normalize();
    haze.density = night ? 0.0119 : dusk ? 0.00572 : wet ? 0.0098 : 0.00285;
    haze.color.set(night ? 0x12203a : dusk ? 0xb47c63 : wet ? 0x75828e : 0xb5c6d3);
    sun.color.set(night ? 0xacc9ff : dusk ? 0xffa362 : wet ? 0xdfedff : 0xffefd7);
    sun.intensity = night ? 0.383 : dusk ? 2.51 : wet ? 0.54 : 1.52;
    fill.intensity = night ? 0.34 : dusk ? 0.587 : wet ? 0.75 : 0.66;
    fill.color.set(night ? 0x6389dc : dusk ? 0xf8d8e0 : 0xd5def3);
    fill.groundColor.set(night ? 0x283442 : dusk ? 0xab6951 : 0x80725c);
    scene.backgroundIntensity = night ? 0.038 : dusk ? 0.29 : wet ? 0.395 : 0.875;
    scene.backgroundBlurriness = wet ? 0.042 : 0;
    scene.environmentIntensity = night ? 0.122 : dusk ? 0.453 : wet ? 0.395 : 0.63;
    optics.exposure = night ? 1.28 : dusk ? 0.927 : wet ? 0.92 : 1;
    optics.warmth = night ? -0.091 : dusk ? 0.094 : wet ? -0.098 : 0.012;
    optics.saturation = night ? 0.914 : dusk ? 1.044 : wet ? 0.821 : 1.012;
    optics.bloom = night ? 0.234 : dusk ? 0.186 : 0.123;
    optics.flare = night ? 0.026 : dusk ? 0.273 : wet ? 0 : 0.27;
  };
}
