import * as T from "three";
import { SurfaceMirror, rainfall, spray } from "./weather";
import { firstBank, bankGap, bankCount } from "./circuit-light";
import { raceLapLength } from "./race-course";
import { glowStamp, halo } from "./shot";
import { batch, box, group, glow, mat, mesh, ring, tex, tube } from "./experience-art";
import type { WorldFrame, ViewOptions } from "./types";

export function trackFinish(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  chassis: T.Group,
  body: T.Group,
  road: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>,
  ground: T.Object3D,
  kerbs: T.MeshStandardMaterial,
) {
  const reflection = new SurfaceMirror();
  const rain = rainfall(scene, 23, 5300);
  const hidden = [road, ground, rain.object];
  const mounts: { hub: T.Group; offset: number }[] = [];
  const u = {
    ...reflection.uniforms,
    treadHalf: { value: new T.Vector4(0, 0, 0, 0) },
    footprints: { value: Array.from({ length: 4 }, () => new T.Vector4(8, 8, 1, 0)) },
    wet: { value: 0 },
    axle: { value: new T.Matrix4() },
    afterDark: { value: 0 },
    beams: { value: 0 },
    braking: { value: 0 },
    clock: { value: 0 },
  };
  // Keep the supplied asphalt in its surveyed UV coordinates while the puddles
  // span several texture repeats. Reflect actual vehicles & barriers in world space.
  road.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader =
      "varying vec3 trackP;varying float station;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntrackP=(modelMatrix*vec4(position,1.)).xyz;station=uv.y;",
      );
    shader.fragmentShader =
      `
    varying vec3 trackP;
    varying float station;
    uniform sampler2D reflected;
    uniform float wet,afterDark,beams,hasMirror,braking,clock;
    uniform mat4 mirrorPV,axle;
    uniform vec4 footprints[4],treadHalf;
    float hashA(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1271,.1177,.1303));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}
    float asphalt(vec2 p){
      vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hashA(a),hashA(a+vec2(1,0)),f.x),mix(hashA(a+vec2(0,1)),hashA(a+1.),f.x),f.y);
    }
   ` +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
     #include <map_fragment>
     vec2 floorP=trackP.xz;
     float grain=asphalt(floorP*47.);
     float grit=asphalt(floorP*170.);
     float patches=asphalt(floorP*.36)*.41+asphalt(floorP*.91)*.33+asphalt(floorP*3.3)*.19+.07*grain;
     float pool=wet*smoothstep(.33,.64,patches);
     float detail=(grain-.5)*.36+(grit-.5)*.39;
     float nearRoad=1.-smoothstep(6.,19.,length(cameraPosition-trackP));
     diffuseColor.rgb*=mix(vec3(.87,.895,.925),vec3(.47,.545,.609),wet)*(.837+.33*patches+nearRoad*detail);
    `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
     #include <roughnessmap_fragment>
     roughnessFactor=mix(.88,.401-.305*pool,wet);
    `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
     vec3 local=(axle*vec4(trackP,1.)).xyz;
     if(wet>.0){
       vec3 V=normalize(cameraPosition-trackP);
       float falloff=pow(1.-max(V.y,.0),4.);
       vec4 q=mirrorPV*vec4(trackP,1.);
       vec2 uvRef=.5+.5*q.xy/max(.0001,q.w);
       float d=length(cameraPosition-trackP);
       if(hasMirror>.5&&q.w>0.){
         float ripple=sin(d*37.+clock*3.2+grain*12.56);
         vec2 wave=(vec2(grit,grain)-.5)*(.016-.011*pool);
         wave.y+=ripple*.00083+(asphalt(floorP*9.)-.5)*.022;
         vec3 reflectedRoad=textureLod(reflected,uvRef+wave,clamp(1.86+min(1.,d*.038)-pool*2.1,.32,3.)).rgb;
         outgoingLight=mix(outgoingLight,reflectedRoad*(.88+detail*.36),(.047+.53*falloff)*(.51+.665*pool)*wet);
       }
       vec2 headlights=vec2(abs(local.x)-.72,-local.z-1.9);
       float width=.442+.166*abs(headlights.y);
       float lamps=exp(-(headlights.x*headlights.x)/(width*width))*smoothstep(.0,1.7,headlights.y)*
         (1.-smoothstep(3.,17.,headlights.y));
       outgoingLight+=vec3(.104,.141,.172)*lamps*(.46+.6*patches)*wet;
       // A narrow reflected sun can overwhelm even the coarse, wet aggregate.
       // Bound only the bright lobe, preserving hue, surface breakup and midtones.
       float intensity=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
       float hi=max(0.,intensity-.624);
       float shoulder=.55+.27*(1.-pool)-.36*detail;
       outgoingLight*=(.624+hi/(1.+hi*shoulder))/max(intensity,.624);
     }
     // Long-range lighting uses the stationing of the physical floodlight
     // clusters. Local paint, wheel and road lighting comes from the bulbs.
     if(afterDark>0.){
       float along=station*${(bankCount / Math.round(raceLapLength / 4.8)).toFixed(9)}-${(firstBank / bankGap).toFixed(9)};
       float dist=abs(fract(along+.5)-.5);
       float shine=.024+exp(-dist*dist*26.)*.23;
       outgoingLight+=vec3(.69,.82,1.)*afterDark*shine*diffuseColor.rgb*(1.+detail*.47);
     }
     if(beams>0.){
       vec2 pos=vec2(abs(local.x)-.68,-local.z-2.03);
       float width=.324+max(pos.y,0.)*.186;
       float envelope=smoothstep(.42,1.84,pos.y)*(1.-smoothstep(9.,35.,pos.y));
       float lobes=exp(-pos.x*pos.x/(width*width))*envelope;
       outgoingLight+=vec3(.692,.861,1.)*lobes*beams*diffuseColor.rgb*(1.12+patches*.94);
     }
     float dx=abs(local.x)-.755;
     float stop=exp(-dx*dx*6.-(local.z-2.51)*(local.z-2.51)*1.33);
     outgoingLight+=vec3(.228,.003,.0018)*stop*(.14+braking)*(.18+wet+1.21*beams);
     // Evaluate occlusion on the actual graded asphalt. A planar shadow can
     // intersect the road at changes of grade and misses the front tyres.
     if(abs(local.x)<2.05 && abs(local.z)<3.3){
       vec2 outside=max(abs(local.xz-vec2(.01,.12))-vec2(.51,1.425),vec2(0.));
       float occlusion=.81*exp(-5.25*dot(outside,outside));
       float tyre=0.;
       for(int i=0;i<4;i++){
         vec4 hub=footprints[i];
         vec2 d=local.xz-hub.xy;
         vec2 at=abs(mat2(hub.z,hub.w,-hub.w,hub.z)*d);
         vec2 pad=max(at-vec2(.71*treadHalf[i],.047),vec2(0.));
         float soft=exp(-dot(pad*vec2(34.,13.),pad));
         float core=exp(-dot(pad*vec2(301.,79.),pad));
         tyre=max(tyre,.65*core+.34*soft);
       }
       outgoingLight*=(1.-occlusion)*(1.-tyre);
     }
     #include <opaque_fragment>
    `,
        );
  };
  const stamp = glowStamp();
  const droplets = [-1, 1].map((sign) => {
    const wake = spray(chassis, 520, 0.826, "#cbdce2", 1803 + sign * 59);
    wake.object.position.set(sign * 0.83, 0.038, 1.55);
    const smoke = spray(chassis, 194, 1.16, "#a0a6a9", 4801 + 153 * sign);
    smoke.object.position.set(sign * 0.824, 0.038, 1.52);
    const stop = halo(body, stamp, 0xff1e0a, [sign * 0.765, 0.872, 2.132], 0.915);
    const beam = halo(body, stamp, 0xc2e6ff, [sign * 0.703, 0.621, -1.884], 0.98);
    const tubeMat = glow(0xe40b04, 0.61);
    const ringLight = ring(body, tubeMat, 0.075, 0.011, "z", [sign * 0.767, 0.878, 2.104]);
    ringLight.rotation.y = 0.17 * sign;
    return { wake, smoke, stop, beam, tubeMat, sign };
  });
  const plate = tex(
    (c, w, h) => {
      c.fillStyle = "#161d24";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "#c9c5b8";
      c.lineWidth = 4;
      c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = "#fff4ec";
      c.font = "italic 900 104px Arial";
      c.textAlign = "center";
      c.fillText("HX–06", w * 0.5, h * 0.783);
    },
    512,
    160,
  );
  const ornament = group(body);
  const dark = mat("#191e22", 0.33, 0.44),
    polished = mat("#929690", 0.87, 0.24);
  box(ornament, dark, [0.517, 0.144, 0.053], [0, 0.513, 2.247], 0.017);
  mesh(
    ornament,
    new T.PlaneGeometry(0.469, 0.129),
    new T.MeshStandardMaterial({ map: plate }),
    0,
    0.513,
    2.275,
  );
  for (const side of [-1, 1]) {
    tube(ornament, polished, [side * 0.215, 0.513, 2.275], [side * 0.215, 0.513, 2.282], 0.007, 8);
    const z = 1.94;
    for (const x of [0.72, 0.9])
      tube(ornament, polished, [x * side, 0.98, z], [x * side, 0.993, z], 0.009, 8);
    for (let j = 0; j < 5; j++) {
      const k = j * 0.051;
      box(
        ornament,
        dark,
        [0.17, 0.018, 0.015],
        [side * 0.569, 0.865 - 0.013 * j, 1.412 + k],
        0.004,
      ).rotation.x = -0.27;
    }
  }
  batch(ornament);
  // Paired calipers are part of the fixed carrier, never the spinning disc.
  function brakes(steering: T.Group, side: number, front: boolean) {
    const staticParts = group(steering);
    const paint = mat("#f49b21", 0.46, 0.28);
    const x = side * (front ? 0.039 : 0.048),
      z = front ? 0.174 : -0.156;
    box(staticParts, paint, [0.068, 0.167, 0.086], [x, 0, z], 0.021);
    for (const s of [-1, 1]) {
      box(staticParts, dark, [0.074, 0.012, 0.057], [x, s * 0.034, z], 0.002);
      tube(
        staticParts,
        polished,
        [x, 0.059 * s, z - 0.009],
        [x + 0.036 * side, 0.059 * s, z - 0.009],
        0.007,
        6,
      );
    }
    batch(staticParts);
  }
  return {
    brakes,
    tyre(hub: T.Group, width: number, offset: number) {
      if (mounts.length >= 4) return;
      u.treadHalf.value.setComponent(mounts.length, width * 0.5);
      mounts.push({ hub, offset });
    },
    update(f: WorldFrame, opts: ViewOptions) {
      const wet = opts.variant === 1,
        dusk = opts.variant === 2,
        night = opts.variant === 3;
      u.afterDark.value = night ? 1 : dusk ? 0.45 : 0;
      u.beams.value = night ? 1 : dusk ? 0.3 : 0;
      const energy = f.speed / 31;
      const braked = T.MathUtils.smoothstep(-f.longitudinal, 0.35, 3.85);
      const visible = opts.camera !== 1;
      const scrub = T.MathUtils.smoothstep(
        Math.hypot(f.longitudinal, Math.min(15, Math.abs(f.lateral)) * 0.58),
        6.33,
        10,
      );
      for (const { wake, smoke, stop, beam, tubeMat, sign } of droplets) {
        wake.update(
          f.t,
          energy,
          wet && visible ? 0.256 * energy : 0,
          0.085 * sign + f.steering * 1.7,
        );
        const outside = 1 - 0.32 * sign * Math.tanh(f.lateral * 0.11);
        smoke.update(
          f.t,
          energy,
          visible && !wet ? scrub * outside * (0.029 + 0.135 * braked) * (night ? 0.36 : 1) : 0,
          0.25 * sign - 0.052 * f.lateral,
        );
        stop.material.opacity = (night ? 0.91 : dusk ? 0.632 : wet ? 0.648 : 0.066) + braked * 1.37;
        stop.visible = visible;
        beam.visible = visible;
        beam.material.opacity = night ? 2.12 : dusk ? 1.25 : wet ? 1.58 : 0.077;
        tubeMat.emissiveIntensity =
          (night ? 3.98 : dusk ? 2.09 : wet ? 1.71 : 0.365) + 3.9 * braked;
      }
      chassis.updateMatrixWorld();
      u.axle.value.copy(chassis.matrixWorld).invert();
      for (let i = 0; i < mounts.length; i++) {
        const { hub, offset } = mounts[i];
        const c = Math.cos(hub.rotation.y),
          s = Math.sin(hub.rotation.y);
        u.footprints.value[i].set(hub.position.x + offset * c, hub.position.z - offset * s, c, s);
      }
      // The rear camera renders before the new road reflection. A reflection
      // matrix from the main camera's previous position is never valid there.
      // It uses the wet material's environment response for that view.
      u.hasMirror.value = 0;
      u.clock.value = f.t;
      u.wet.value = +wet;
      u.braking.value = braked;
      const a = f.heading;
      rain.update(f.t, wet ? 0.68 : 0, opts.tier, Math.sin(a) * f.speed, -Math.cos(a) * f.speed);
      kerbs.roughness = wet ? 0.255 : 0.79;
      road.material.bumpScale = wet ? 0.0045 : 0.0084;
    },
    beforeDraw(gl: T.WebGLRenderer, tier: number) {
      if (u.wet.value) reflection.draw(gl, tier, scene, camera, chassis, hidden);
    },
    dispose() {
      reflection.dispose();
      stamp.dispose();
    },
  };
}
