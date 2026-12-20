import * as T from "three";
import { seeded } from "./experience-art";

export function nightSky(scene: T.Scene, radius: number, terrestrial = false) {
  const random = seeded(960142);
  const positions: number[] = [],
    magnitudes: number[] = [],
    colors: number[] = [];
  const colorset = [0xbdd9ff, 0xedeaff, 0xfee6c4, 0xc3dafe, 0xffcaa9, 0xa0befd].map(
    (c) => new T.Color(c),
  );
  for (let i = 0; i < (terrestrial ? 11280 : 13830); i++) {
    const a = random() * Math.PI * 2;
    const band = random() < (terrestrial ? 0.25 : 0.43);
    const h = band
      ? Math.max(
          -1,
          Math.min(
            1,
            (random() + random() + random() - 1.5) * 0.321 +
              (terrestrial ? 0.36 : 0.52) * Math.sin(a + 0.8) +
              0.22,
          ),
        )
      : random() * 2 - 1;
    if (terrestrial && h < 0.08) continue;
    const r = Math.sqrt(1 - h * h);
    positions.push(Math.cos(a) * r * radius, h * radius, Math.sin(a) * r * radius);
    magnitudes.push(0.076 + 0.305 * random() + Math.pow(random(), 18) * 1.74);
    colors.push(...colorset[Math.floor(random() * colorset.length)].toArray());
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("magnitude", new T.Float32BufferAttribute(magnitudes, 1));
  geometry.setAttribute("tint", new T.Float32BufferAttribute(colors, 3));
  const u = {
    clock: { value: 0 },
    twinkle: { value: terrestrial ? 0.074 : 0 },
    power: { value: terrestrial ? 0.81 : 0.52 },
  };
  const stars = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: u,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      vertexShader: `
    attribute float magnitude;
    attribute vec3 tint;
    varying vec3 glow;
    uniform float clock,twinkle,power;
    void main(){
      float light=power*magnitude*(1.+twinkle*sin(clock*1.53+position.y));
      glow=tint*light*light*1.38;
      gl_PointSize=clamp(1.36+pow(magnitude,2.)*1.69,1.,11.);
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
    }
   `,
      fragmentShader: `
    varying vec3 glow;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float r=length(p);
      float psf=exp(-r*r*39.)+.19*exp(-r*r*10.)+.183*exp(-min(abs(p.x),abs(p.y))*34.);
      gl_FragColor=vec4(glow*psf,1.-smoothstep(.24,.5,r));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  stars.renderOrder = -10;
  stars.frustumCulled = false;
  scene.add(stars);
  let ambient: T.Mesh<T.SphereGeometry, T.ShaderMaterial> | undefined;
  if (terrestrial) {
    ambient = new T.Mesh(
      new T.SphereGeometry(radius * 0.93, 62, 27),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: { sky: { value: null }, angle: { value: 0 } },
        vertexShader: `varying vec3 v;void main(){v=position;vec4 p=projectionMatrix*viewMatrix*vec4(v+cameraPosition,1.);gl_Position=p.xyww;}`,
        fragmentShader: `
      varying vec3 v;uniform sampler2D sky;uniform float angle;
      void main(){
        vec3 ray=normalize(v);
        vec2 uv=vec2(fract(.5+atan(ray.z,ray.x)*.159154943+angle),.5+asin(ray.y)*.318309886);
        vec3 photo=texture2D(sky,uv).rgb;
        float l=dot(photo,vec3(.242,.617,.141));
        float atmos=smoothstep(-.18,.19,ray.y);
        vec3 c=mix(photo*vec3(.217,.334,.554),photo*vec3(.356,.614,1.16),atmos);
        c+=vec3(.002,.008,.028)*atmos+vec3(.186,.166,.199)*pow(max(l,.0),1.5);
        c+=vec3(.045,.026,.021)*exp(-16.*abs(ray.y-.037))*smoothstep(.012,.09,l);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
      }),
    );
    ambient.frustumCulled = false;
    ambient.renderOrder = -5;
    ambient.visible = false;
    scene.add(ambient);
  }
  return {
    update(t: number, power?: number) {
      if (ambient && scene.background instanceof T.Texture) {
        ambient.visible = true;
        ambient.material.uniforms.sky.value = scene.background;
        ambient.material.uniforms.angle.value = 0.30558 + t * 0.00001161;
      }
      u.clock.value = t;
      if (power !== undefined) u.power.value = power;
      stars.rotation.y = t * 0.00007292;
    },
  };
}
