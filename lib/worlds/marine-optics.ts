/** The Ocean Optics Web Book, The Level Sea Surface, describes refraction
 * and Fresnel reflectance for each locally flat patch under visible light.
 * https://www.oceanopticsbook.info/view/surfaces/the-level-sea-surface
 * Scattering and the RGB extinction lengths below are artistic controls. */
export const seaIOR = 1.34;
export const underwater = `
uniform mat4 uHullSpace;
uniform sampler2D uBreadth;
const float eta=1./${seaIOR.toFixed(2)};

// The input and output directions are on opposite sides of the interface.
float surfaceFresnel(float a,float b){
  float rs=(eta*a-b)/(eta*a+b);
  float rp=(a-eta*b)/(a+eta*b);
  return .5*(rs*rs+rp*rp);
}

vec3 hullLookup(vec2 p){
  vec4 data=textureLod(uBreadth,(p+vec2(24.,4.0125))/vec2(50.,9.),0.);
  return vec3(dot(data.rg,vec2(256.,1.))*(6.4/257.),data.b,data.a);
}

float skinGap(vec3 point){return abs(point.z)-hullLookup(point.xy).x;}

// March only through the local volume that can contain shell plating.
// A final secant step resolves the water/steel intersection between samples.
vec3 throughSea(vec3 deep,vec3 start,vec3 transmitted,vec3 first,float lighting,float footprint){
  if(abs(start.x)>29.||abs(start.z)>10.6||start.y< -3.35||start.y>5.5)return deep;
  vec3 ray=mat3(uHullSpace)*transmitted;
  float stride=min(.695,(start.y+3.36)/max(.2,-ray.y)*.125);
  float last=max(0.,abs(start.z)-first.x);
  if(last>stride*8.6)return deep;
  float soft=clamp(footprint*.35,.019,.084);
  float closest=soft;
  float d=-1.;
  for(int k=1;k<=8;k++){
    float travel=stride*float(k);
    vec3 probe=start+ray*travel;
    vec3 breadth=hullLookup(probe.xy);
    float gap=abs(probe.z)-breadth.x;
    float lo=travel-stride,hi=travel;
    // A near-tangent can enter and leave the same rounded bilge between
    // samples. Inspect a local minimum before concluding that it missed.
    if(k>1&&gap>last&&last<.135){
      float mid=lo,pitch=stride,best=last;
      for(int j=0;j<8;j++){
        if(best<=0.)break;
        pitch*=.5;
        float a=skinGap(start+ray*(mid-pitch));
        float b=skinGap(start+ray*(mid+pitch));
        if(min(a,b)<best){mid+=a<b?-pitch:pitch;best=min(a,b);}
      }
      if(best<closest){closest=max(0.,best);d=mid;}
      if(best<=0.){
        hi=mid;gap=best;lo-=stride;
        last=skinGap(start+ray*lo);
        breadth=hullLookup((start+ray*mid).xy);
      }
    }
    if(gap<=0.&&breadth.z>.25){
      float f0=last,f1=gap;
      // Extra steps are needed at a change of curvature in the bilge.
      for(int j=0;j<6;j++){
        d=mix(lo,hi,clamp(f0/max(f0-f1,.00001),0.,1.));
        vec3 q=start+ray*d;
        float residual=abs(q.z)-hullLookup(q.xy).x;
        if(abs(residual)<.0001)break;
        if(residual>0.){lo=d;f0=residual;}
        else {hi=d;f1=residual;}
      }
      closest=0.;
      break;
    }
    if(gap<closest&&breadth.z>.25){closest=max(gap,.0);d=travel;}
    last=max(gap,.0);
  }
  if(d<0.)return deep;
  vec3 hit=start+ray*d;
  vec3 material=hullLookup(hit.xy);
  vec3 coat=mix(vec3(.027,.048,.056),vec3(.304,.046,.032),material.y);
  float stripe=abs(fract(hit.x/3.84+floor(hit.y/.95)*.19)-.5);
  float plate=1.-.091*(1.-smoothstep(.0005,.012,stripe));
  vec3 visibility=exp(-vec3(.808,.351,.263)*d);
  float contribution=material.z*(1.-smoothstep(.0,soft,closest));
  vec3 plating=coat*plate*lighting;
  return mix(deep,plating,visibility*contribution);
}
`;
