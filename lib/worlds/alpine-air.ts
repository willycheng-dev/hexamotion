import * as T from "three";
import { seeded } from "./experience-art";
import { terrainVertex, terrainSurface } from "./flight-terrain";

/** Random-access 3D noise through two neighbouring slices packed into RG.
 * Seamless and deterministic, so the clouds don't drift when a frame is repeated. */
function field() {
  const noise = seeded(42197),
    n = 256,
    data = new Uint8Array(n * n * 2);
  for (let i = 0; i < n * n; i++) data[2 * i] = Math.floor(noise() * 256);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      data[(x + y * n) * 2 + 1] = data[(((x + 37) % n) + ((y + 17) % n) * n) * 2];
    }
  const tex = new T.DataTexture(data, n, n, T.RGFormat);
  tex.wrapT = tex.wrapS = T.RepeatWrapping;
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
const noiseSource = `
uniform sampler2D field;
float perlin(vec3 p){
 vec3 f=fract(p);
 vec3 k=floor(p);
 f=f*f*(3.-2.*f);
 vec2 q=(k.xy+vec2(37.,17.)*k.z+f.xy+.5)/256.;
 vec2 n=textureLod(field,q,0.).rg;
 return mix(n.x,n.y,f.z);
}
float cloudZone(vec3 q){
 return perlin(q*vec3(.00019,.00021,.00019))*.67+perlin(q*vec3(.00044,.0006,.00044))*.33;
}
`;
const sky = `
uniform sampler2D source;
uniform float evening;
uniform vec3 sun;
uniform float angle;
varying vec3 ray;
void main(){
 vec3 v=normalize(ray);

 vec2 uv=vec2(.5+(atan(v.z,v.x)-angle)*.159154943,.5+asin(v.y)*.318309886);
 vec3 c=texture2D(source,uv).rgb;
 float d=length(v-sun);
 float edge=exp(-max(0.,v.y)*3.6);
 vec3 golden=mix(vec3(.049,.084,.165),vec3(.51,.29,.225),edge);
 golden=mix(golden,vec3(1.18,.573,.293),smoothstep(.52,1.,edge)*.48);
 golden*=.8+.68*dot(c,vec3(.24,.61,.15));
 vec3 day=mix(vec3(.113,.272,.504),vec3(.675,.8,.898),edge);
 day*=.74+.46*dot(c,vec3(.24,.61,.15));
 c=mix(day,golden,evening);
 float haze=.024/(.012+d*d*1.9);
 vec3 solar=mix(vec3(1.1,.95,.8),vec3(1.4,.75,.32),evening);
 c+=solar*(haze+exp(-18.*d)*1.45+8.*(1.-smoothstep(.013,.017,d)));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
const air =
  noiseSource +
  `
varying vec3 ray;
uniform float evening,levels;
uniform vec3 sun,origin;
uniform mat3 basis;
float detail(vec3 p,float body){
 vec3 q=p*.0019;
 float hull=smoothstep(3170.,3510.,p.y)*(1.-smoothstep(3760.,5040.,p.y));
 float density=body*.82+.18*perlin(q);
 if(density<.41||hull<=.0001)return 0.;
 density+=(.56*perlin(q*2.65)+.295*perlin(q*6.9)+.145*perlin(q*15.6)-.51)*.132;
 return max(0.,(density-.586)*hull-.073*(1.-hull));
}
void main(){
 vec3 v=normalize(ray);
 if(v.y>=-.009)discard;
 vec3 start=origin+basis*cameraPosition;
 vec3 dir=basis*v;
 float top=min(5000.,origin.y-244.);
 float entry=(top-start.y)/v.y;
 float leave=min(30750.,(3200.-start.y)/v.y);
 float samples=mix(levels,levels*1.87,1.-smoothstep(5000.,13500.,18500.-leave+entry));
 float stepSize=(leave-entry)/samples;
 if(stepSize<=0.)discard;
 float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float t=entry+stepSize*(.07+.86*jitter);
 vec3 sunRay=basis*sun;
 vec3 skyLight=mix(vec3(.36,.487,.63),vec3(.238,.17,.21),evening);
 vec3 keyLight=mix(vec3(.94,.92,.87),vec3(1.63,.645,.306),evening);
 vec3 haze=mix(vec3(.57,.714,.834),vec3(.652,.366,.291),evening);
 float rim=pow(max(0.,dot(v,sun)),7.);
 float tr=1.;
 vec3 radiance=vec3(0.);
 for(int i=0;i<65;i++){
  if(t>=leave||tr<.008)break;
  vec3 p=start+t*dir;
  float body=cloudZone(p);
  if(body>.384){
   float aa=smoothstep(118.,470.,stepSize);
   float broad=max(0.,body-.598)*smoothstep(3170.,3610.,p.y)*(1.-smoothstep(3750.,4620.,p.y));
   float density=mix(detail(p,body),broad,aa*.852);
   if(density>.001){
     vec3 lit=p+sunRay*380.;
     float sh=detail(lit,cloudZone(lit));
     float visibility=exp(-14.5*sh);
     float ambient=smoothstep(3200.,4430.,p.y);
     vec3 c=skyLight*(.55+ambient*.54)+keyLight*(.16+visibility*.72+rim*.72)*(.52+.48*ambient);
     c=mix(c,haze,1.-exp(-t*.000039));
     float remain=exp(-density*.048*stepSize);
     radiance+=tr*(1.-remain)*c;
     tr*=remain;
   }
  }
  t+=stepSize;
 }
 float alpha=1.-tr;
 if(alpha<.002)discard;
 gl_FragColor=vec4(radiance/alpha,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;

/** All density samples, shadows, sun and ground share the same floating origin.
 * The cloud layer is only marched between its top and base. */
export function alpineAir(scene: T.Scene, source: T.Texture, ground: T.MeshBasicMaterial) {
  const u = {
    source: { value: source },
    field: { value: field() },
    sun: { value: new T.Vector3() },
    basis: { value: new T.Matrix3() },
    origin: { value: new T.Vector3() },
    terrainAnchor: { value: new T.Vector3() },
    timeS: { value: 0 },
    evening: { value: 0 },
    angle: { value: 0 },
    levels: { value: 20 },
  };
  source.wrapS = T.RepeatWrapping;
  const dome = new T.Mesh(
    new T.SphereGeometry(62400, 48, 27),
    new T.ShaderMaterial({
      uniforms: u,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;void main(){ ray=position;vec4 q=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);gl_Position=q.xyww;}`,
      fragmentShader: sky,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
  const clouds = new T.Mesh(
    new T.PlaneGeometry(76000, 76000).rotateX(-Math.PI * 0.5),
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.FrontSide,
      vertexShader: `varying vec3 ray;void main(){vec4 world=modelMatrix*vec4(position,1.);ray=world.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*world;}`,
      fragmentShader: air,
    }),
  );
  clouds.renderOrder = 2;
  clouds.frustumCulled = false;
  scene.add(clouds);
  // Softer and broader than the foreground density field. Uses the same advected coordinates.
  ground.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader =
      "attribute vec4 parentSlope; varying vec3 worldPoint,highlandSlope;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n" + terrainVertex,
      );
    shader.fragmentShader =
      noiseSource +
      "\nuniform vec3 sun,origin,terrainAnchor;uniform float evening,timeS;uniform mat3 basis;varying vec3 worldPoint,highlandSlope;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
    #include <map_fragment>
    vec3 p=basis*worldPoint+origin;
    vec3 ray=basis*sun;
    float density=cloudZone(p+ray*max(0.,3990.-p.y)/max(.24,ray.y));
    float shade=smoothstep(.44,.68,density);
    vec3 n=normalize(highlandSlope);
    float key=smoothstep(-.34,.66,dot(n,sun))*(1.-.68*shade);
    vec3 illumination=mix(vec3(.455,.582,.736)+vec3(.52,.438,.33)*key,vec3(.24,.231,.32)+vec3(.83,.421,.24)*key,evening);
    ${terrainSurface}
  `,
      );
  };
  const rotation = new T.Matrix4();
  return {
    update(
      x: number,
      z: number,
      alt: number,
      t: number,
      heading: number,
      sun: T.Vector3,
      dusk: boolean,
      tier: number,
    ) {
      u.terrainAnchor.value.set(x, alt, z);
      u.timeS.value = t;
      u.origin.value.set(x - 6.75 * t, alt, z + 1.65 * t);
      u.basis.value.setFromMatrix4(rotation.makeRotationY(heading));
      u.sun.value.copy(sun).normalize();
      u.angle.value = -heading + 0.37;
      u.evening.value = +dusk;
      clouds.position.y = Math.min(-244, 5000 - alt);
      u.levels.value = tier === 2 ? 35 : 19;
      clouds.visible = tier > 0;
    },
    dispose() {
      u.field.value.dispose();
    },
  };
}
