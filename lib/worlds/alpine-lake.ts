import * as T from "three";

export const lakeLevel = 19.775;
export function elevationField() {
  // Retain the height samples byte for byte. Filtering high and low bytes
  // separately is linear and works even without float texture filtering.
  const bytes = new Uint8Array(257 * 257 * 2);
  const height = new T.DataTexture(bytes, 257, 257, T.RGFormat);
  height.magFilter = height.minFilter = T.LinearFilter;
  height.needsUpdate = true;
  function bake(field: Uint16Array) {
    for (let i = 0; i < field.length; i++) {
      bytes[2 * i] = field[i] >> 8;
      bytes[2 * i + 1] = field[i] & 255;
    }
    height.needsUpdate = true;
  }
  return { height, bake };
}

/** A low alpine lake. The sky and the reflected ridge use the very same
 * panorama and elevations as the direct view. No second scene render. */
export function valleyMap(ortho: T.Texture, grass: T.Texture, horizon: T.Texture, dem: T.Texture) {
  return new T.ShaderMaterial({
    uniforms: {
      map: { value: ortho },
      soil: { value: grass },
      hills: { value: dem },
      panorama: { value: horizon },
      shadowMap2D: { value: null },
      dusk: { value: 0 },
      clock: { value: 0 },
      level: { value: lakeLevel },
    },
    vertexShader: `
    varying vec2 coord;
    varying vec3 world,face;
    void main(){
      coord=uv;world=position;face=normal;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    uniform sampler2D map,soil,hills,panorama,shadowMap2D;
    uniform float dusk,clock,level;
    varying vec2 coord;
    varying vec3 world,face;
    float rnd(vec2 p){vec3 a=fract(p.xyx*vec3(.3111,.2959,.7031));a+=dot(a,a.yzx+11.042);return fract((a.x+a.y)*a.z);}
    float n(vec2 p){
       vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
       return mix(mix(rnd(i),rnd(i+vec2(1.,0.)),f.x),mix(rnd(i+vec2(0.,1.)),rnd(i+1.),f.x),f.y);
    }
    float profile(vec2 pt) {
      return dot(textureLod(hills,(pt*(256./1420.)+128.5)/257.,0.).rg,vec2(256.,1.))*(255.*1420./40320.);
    }
    vec3 reflection(vec3 p,vec3 r) {
      vec2 uv=vec2(atan(r.z,r.x)*.159154943,asin(clamp(r.y,-.99999,.99999))*.318309886)+.5;
      vec3 sky=textureLod(panorama,uv,1.86).rgb;
      sky=mix(sky,vec3(.526,.684,.798),.26);
      float covered=0.,t=6.;
      vec2 ridge=p.xz;
      for(int i=0;i<9;i++){
         vec3 q=p+r*t;
         float err=profile(q.xz)-q.y;
         float mask=(1.-covered)*smoothstep(-.24,.42+q.y*.001,err);
         ridge=mix(ridge,q.xz,mask);
         covered+=mask;
         t=t*1.56+1.;
      }
      vec3 bank=textureLod(map,ridge*vec2(1.,-1.)/1420.+.5,2.).rgb;
      return mix(sky,vec3(.025,.046,.048)+bank*.61,covered*.936);
    }
    vec3 water(vec3 p,vec3 gaze,float d,float rough) {
       vec2 k=p.xz;
       vec2 wind=vec2(.247,.096)*clock;
       vec2 big=vec2(n(k*vec2(.52,1.61)-wind),n(k*vec2(.89,1.9)+wind*1.3))-.5;
       vec2 swell=vec2(sin(dot(k,vec2(3.1,1.454))-clock*1.9),cos(dot(k,vec2(.872,2.683))+clock*1.43));
       vec2 small=vec2(n(k*vec2(2.45,8.2)+wind*2.09),n(k*vec2(5.1,6.23)-wind*3.31))-.5;
       vec2 tilt=(.057*big+.008*swell+.114*small*(1.-smoothstep(22.,93.,d)))*vec2(1.,1.32);
       vec3 normal=normalize(vec3(tilt.x,1.,tilt.y));
       vec3 ray=reflect(gaze,normal);
       ray.y=max(ray.y,.005);
       vec3 reflected=reflection(vec3(k.x,level+.058,k.y),ray);
       float f=.044+.932*pow(1.-clamp(dot(-gaze,normal),0.,1.),4.51);
       float sparkle=dot(ray,normalize(vec3(.736,.248,-.629)));
       float flash=pow(clamp(sparkle,0.,1.),280.);
       vec3 deep=mix(vec3(.012,.116,.145),vec3(.019,.183,.22),rough);
       vec3 c=mix(deep,reflected*vec3(.849,.917,.992),f);
       c+=vec3(1.,.835,.613)*flash*(.45+4.3*smoothstep(.541,.72,rough));
       c=mix(c,c*vec3(.122,.182,.34),dusk);
       return c;
    }
    void main(){
      vec3 v=world-cameraPosition;
      float d=max(length(v),.001);
      vec2 p=world.xz;
      float skin=n(p*2.137);
      float stone=n(p*.672)*.56+skin*.44;
      float lake=1.-smoothstep(.01,.13,world.y-level+(stone-.5)*.165);
      vec3 slope=normalize(face);
      vec3 base=texture2D(map,coord).rgb;
      vec3 blade=texture2D(soil,p*.281).rgb;
      vec3 field=texture2D(soil,(p*mat2(.624,.78,-.78,.624))*.043).rgb;
      float textureLuma=dot(blade,vec3(.228,.628,.144));
      vec3 turf=(blade*.49+field*.51)*vec3(.849,.99,.68);
      float broken=n(vec2(dot(p,vec2(.51,.47)),world.y*2.93+stone*.43))*.46+stone*.54;
      vec3 gravel=vec3(.338,.301,.254)*(.29+broken*1.491)*(.68+textureLuma*1.442);
      float bank=smoothstep(.028,.68,.68+level-world.y+stone*.34);
      float ledge=1.-smoothstep(.526,.829,slope.y+broken*.32-.16);
      float sun=clamp(dot(slope,normalize(vec3(120.,220.,-98.))),0.,1.);
      vec3 rock=mix(vec3(.14,.14,.115),vec3(.54,.496,.447),smoothstep(.228,.77,broken));
      vec3 land=mix(turf,rock,ledge);
      land=mix(land,gravel,bank);
      vec3 near=mix(land,base*(.64+.687*skin),.23+smoothstep(34.,136.,d)*.5);
      vec3 c=mix(near,base,smoothstep(115.,221.,d));
      c*=.534+sun*.679;
      vec2 uv=vec2(.5)+(p+vec2(95.,168.))*vec2(1.,-1.)/512.;
      float shade=texture2D(shadowMap2D,uv).r;
      c*=shade;
      c=mix(c,c*vec3(.139,.221,.47)+vec3(.003,.011,.028),dusk);
      if(lake>.001){
         vec3 sea=water(world,v/d,d,stone);
         sea+=vec3(.162,.204,.195)*bank*lake*(1.-lake)*stone*2.;
         c=mix(c,sea*(.712+.288*shade),lake);
      }
      vec3 hazy=mix(vec3(.523,.654,.765),vec3(.026,.041,.117),dusk);
      c=mix(c,hazy,1.-exp(-d*d*.0000058));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
}
