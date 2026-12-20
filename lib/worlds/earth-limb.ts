import * as T from "three";
import { finishTexture } from "./experience-art";
import { nightSky } from "./night-sky";

const vertexShader = `
varying vec2 coords;
varying vec3 n,eye;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  eye=cameraPosition-p.xyz;
  coords=uv;
  n=mat3(modelMatrix)*normal;
  gl_Position=projectionMatrix*viewMatrix*p;
}
`;
/** Day, cloud and night pictures are registered in geographic coordinates.
 * Water glint is estimated from the blue channel. A second sample offsets the
 * cloud shadow near the terminator. A separate shell extends the limb glow. */
export function earthLimb(scene: T.Scene, loader: T.TextureLoader) {
  const sky = nightSky(scene, 828);
  const direction = new T.Vector3(6.5, 8, 1).normalize();
  const map = (name: string, srgb = true) => {
    const x = loader.load("/worlds/docking/earth-" + name + ".jpg");
    x.wrapS = T.RepeatWrapping;
    x.anisotropy = 4;
    return srgb ? finishTexture(x) : x;
  };
  const u = {
    day: { value: map("day") },
    clouds: { value: map("clouds", false) },
    night: { value: map("night") },
    direction: { value: direction },
    scroll: { value: 0 },
    twilight: { value: 0 },
  };
  const globe = new T.Mesh(
    new T.SphereGeometry(163, 180, 124),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader,
      fragmentShader: `
     uniform sampler2D day,night,clouds;
     uniform vec3 direction;
     uniform float scroll,twilight;
     varying vec3 n,eye;
     varying vec2 coords;
     void main(){
       vec3 N=normalize(n),V=normalize(eye);
       float altitude=dot(N,direction),depth=1.-max(dot(N,V),0.);
       float noon=smoothstep(-.08,.29,altitude);
       float dusk=exp(-10.*abs(altitude));
       float rim=pow(depth,3.);
       vec3 albedo=texture2D(day,coords).rgb;
       vec2 off=vec2(scroll,0.);
       float cl=texture2D(clouds,coords+off).r;
       float shadow=texture2D(clouds,coords+off+vec2(.00044,.00082)).r;
       float water=smoothstep(.004,.063,albedo.b-(albedo.r*.4+albedo.g*.6));
       float glint=pow(max(dot(reflect(-V,N),direction),0.),55.);
       vec3 direct=albedo*vec3(.75,.849,.96)*1.46;
       direct+=vec3(.01,.063,.163)*water+vec3(.96,.76,.58)*(glint*water);
       direct*=1.-.66*shadow;
       direct=mix(direct,vec3(.97,1.03,1.15),pow(max(cl,.0),1.64));
       direct*=.31+max(altitude,.0)*1.25;
       vec3 lamps=texture2D(night,coords).rgb;
       // Keep dim towns visible at world-sized scale without whitening oceans.
       vec3 after=lamps*vec3(4.6,2.93,1.86)*(1.-.68*cl);
       after+=vec3(.0022,.009,.043)+albedo*vec3(.015,.039,.086)+vec3(.021,.057,.127)*cl*cl;
       vec3 c=mix(after,direct,noon);
       c+=dusk*vec3(.587,.144,.061)*(.21+cl*.57+rim*1.35);
       float hazy=pow(depth,2.35);
       vec3 rayleigh=vec3(.084,.415,1.03)*(.55+noon*.91);
       c=mix(c,rayleigh,hazy*.68);
       c+=rayleigh*(pow(depth,8.)*.89+pow(depth,24.));
       gl_FragColor=vec4(c,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }
   `,
    }),
  );
  globe.position.set(-66, -182, -153);
  scene.add(globe);
  const outer = new T.Mesh(
    new T.SphereGeometry(168.6, 180, 92),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader,
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      fragmentShader: `
       varying vec3 n,eye;
       uniform vec3 direction;
       void main(){
         vec3 N=normalize(n);
         float y=abs(dot(N,normalize(eye)));
         float alt=dot(direction,N);
         float d=168.6*sqrt(max(.0,1.-y*y))-163.;
         float h=max(d,.0);
         float power=.69+.46*smoothstep(-.12,.12,alt);
         vec3 haze=vec3(.096,.424,1.04)*exp(-h*1.55)+vec3(.019,.128,.461)*exp(-h*.59);
         haze+=vec3(.82,.216,.041)*exp(-abs(alt)*8.-h*.72);
         gl_FragColor=vec4(haze*power,1.-smoothstep(3.,5.6,h));
         #include <tonemapping_fragment>
         #include <colorspace_fragment>
       }
    `,
    }),
  );
  outer.position.copy(globe.position);
  scene.add(outer);
  return (t: number, dark: boolean) => {
    if (dark) direction.set(-0.86, -0.173, -0.426).normalize();
    else direction.set(0.89, 0.326, 0.145).normalize();
    u.scroll.value = t * 0.000016;
    u.twilight.value = dark ? 1 : 0;
    globe.rotation.set(0.036, -2.52 + t * 0.00112, 0.21);
    sky.update(t, dark ? 0.794 : 0.482);
    return direction;
  };
}
