import * as T from "three";
import { raceCourse, raceLapLength } from "./race-course";
import { earthHeight } from "./circuit-profile";
import { lightBanks } from "./circuit-light";
import type { Planting } from "./tree-belt";
import type { WorldFrame, ViewOptions } from "./types";

type Point = [number, number, number];

// Only the silhouettes within the specular lobe need resolving in the local
// reflection probe. One low-poly mesh is shared by all six faces. The studio
// sky still provides the diffuse and broad, prefiltered environment terms.
function features(trees: Planting[]) {
  const points: number[] = [],
    rgb: number[] = [],
    lit: number[] = [];
  const swatch = new T.Color();
  function patch(a: Point, b: Point, c: Point, d: Point, paint: number, lumens = 0) {
    points.push(...a, ...b, ...c, ...a, ...c, ...d);
    swatch.set(paint);
    for (let i = 0; i < 6; i++) {
      rgb.push(swatch.r, swatch.g, swatch.b);
      lit.push(lumens);
    }
  }
  function surface(s: number, l: number, y: number): Point {
    const p = raceCourse(s, l);
    return [p.x, earthHeight(p.x, p.z) + y, p.z];
  }
  function panel(
    s: number,
    l: number,
    y: number,
    width: number,
    height: number,
    angle: number,
    paint: number,
    shine = 0,
  ) {
    const [x, h, z] = surface(s, l, y);
    const dx = (Math.cos(angle) * width) / 2,
      dz = (-Math.sin(angle) * width) / 2;
    patch(
      [x - dx, h, z - dz],
      [x + dx, h, z + dz],
      [x + dx, h + height, z + dz],
      [x - dx, h + height, z - dz],
      paint,
      shine,
    );
  }
  const steps = Math.ceil(raceLapLength / 2.7);
  for (let j = 0; j < steps; j++) {
    const lo = (j * raceLapLength) / steps,
      hi = ((j + 1) * raceLapLength) / steps;
    for (const side of [-1, 1]) {
      const kerb = side * 5.92;
      patch(
        surface(lo, kerb - 0.48, 0.05),
        surface(hi, kerb - 0.48, 0.05),
        surface(hi, kerb + 0.48, 0.05),
        surface(lo, kerb + 0.48, 0.05),
        j % 2 ? 0xffebe0 : 0xbf2f1a,
      );
      const rail = side * 9.4;
      patch(
        surface(lo, rail, 0.22),
        surface(hi, rail, 0.22),
        surface(hi, rail, 0.81),
        surface(lo, rail, 0.81),
        0xc0c9cf,
      );
    }
  }
  for (const { lamp, colour, angle } of lightBanks) {
    const { x, y, z } = lamp,
      dx = Math.sin(angle),
      dz = Math.cos(angle);
    patch(
      [x - dx, y - 0.22, z - dz],
      [x + dx, y - 0.22, z + dz],
      [x + dx, y + 0.16, z + dz],
      [x - dx, y + 0.16, z - dz],
      colour,
      7.84,
    );
    patch(
      [x - 0.084, y - 7, z],
      [x + 0.084, y - 7, z],
      [x + 0.084, y, z],
      [x - 0.084, y, z],
      0x434a50,
    );
  }
  for (let i = 0; i < 22; i++) {
    const s = (raceLapLength * (i + 0.46)) / 22;
    panel(
      s,
      i % 4 < 2 ? -10.1 : 10.1,
      0.54,
      8,
      1,
      Math.PI / 2 - raceCourse(s).heading,
      i % 2 ? 0xe4e6dc : 0x252e35,
    );
  }
  for (const [s, x, w] of [
    [34, -11.8, 37],
    [raceLapLength * 0.57, 14, 27],
  ]) {
    const a = Math.PI / 2 - raceCourse(s).heading;
    panel(s, x, 0, w, 5, a, 0x515267);
    panel(s, x, 3, w, 0.71, a, 0xf55b23);
    panel(s, x, 5, w, 0.34, a, 0xe6effa);
  }
  panel(26, 0, 4.91, 20.5, 1.34, -raceCourse(26).heading, 0x2d373e);
  for (const [s, side] of [
    [73, -1],
    [132, 1],
    [294, -1],
    [543, -1],
    [722, 1],
  ]) {
    for (let i = 0; i < 5; i++)
      panel(s + i * 5.65, side * 11.762, 3.82, 2.16, 1.21, Math.PI / 2, 0xf05d1e);
  }
  for (const { x, z, y = 0, size: r, angle, kind } of trees) {
    if (kind === 2) continue;
    const a = 0.376 * r * Math.cos(angle),
      b = 0.376 * r * Math.sin(angle);
    patch(
      [x - a, y + 0.25 * r, z + b],
      [x + 0.39 * a, y + 0.14 * r, z - 0.39 * b],
      [x + a, y + 0.75 * r, z - b],
      [x - 0.47 * a, y + r, z + 0.47 * b],
      0x3b4442,
    );
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geo.setAttribute("pigment", new T.Float32BufferAttribute(rgb, 3));
  geo.setAttribute("flux", new T.Float32BufferAttribute(lit, 1));
  return geo;
}

/** A probe follows the car in world space. Reflections stay attached to
 * the track during steering, pausing and out-of-order director seeks.
 * No capture of the lacquer itself, or the live mirror inside the car. */
export function trackCoat(trees: Planting[]) {
  const proxy = new T.Scene();
  const shape = features(trees);
  const lighting = { paint: { value: new T.Color() }, lamp: { value: 0 } };
  const material = new T.ShaderMaterial({
    uniforms: lighting,
    side: T.DoubleSide,
    vertexShader: `
    varying vec3 radiance;
    attribute vec3 pigment;
    attribute float flux;
    uniform vec3 paint;
    uniform float lamp;
    void main(){
      radiance=pigment*(paint+lamp*flux);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec3 radiance;
    void main(){gl_FragColor=vec4(radiance,1.);}
    `,
  });
  proxy.add(new T.Mesh(shape, material));
  const target = new T.WebGLCubeRenderTarget(128, {
    type: T.HalfFloatType,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
    depthBuffer: true,
  });
  target.texture.name = "HX · local clearcoat probe";
  const sensor = new T.CubeCamera(0.34, 75, target);
  const u = {
    localMap: { value: target.texture },
    reflectors: { value: 0 },
    nightTint: { value: 0 },
    warmTint: { value: 0 },
  };
  const desired = new T.Vector3();
  let last = -1,
    variant = 0,
    force = true,
    inside = false;
  return {
    attach(m: T.MeshPhysicalMaterial) {
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, u);
        shader.fragmentShader =
          `
         uniform samplerCube localMap;
         uniform float reflectors,nightTint,warmTint;
       ` +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `
         vec3 ray=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
         float edge=pow(1.-max(0.,dot(geometryClearcoatNormal,geometryViewDir)),4.);
         vec3 darkSky=mix(vec3(.004,.009,.025),vec3(.123,.177,.279),smoothstep(.014,.47,ray.y));
         vec3 goldSky=mix(vec3(.093,.045,.034),vec3(1.03,.487,.239),smoothstep(.015,.23,ray.y));
         vec3 sky=nightTint*darkSky+warmTint*goldSky*.314;
         outgoingLight+=sky*(.089+.731*edge);
         if(reflectors>.5){
           vec4 localLight=textureLod(localMap,ray,1.21);
           // Retain direct highlights and attenuate the distant sky only
           // where the local probe actually sees a foreground object.
           vec3 obscured=min(outgoingLight,clearcoatSpecularIndirect+reflectedLight.indirectSpecular*.58);
           outgoingLight-=obscured*localLight.a*.88;
           outgoingLight+=localLight.rgb*(.083+.758*edge);
         }
         #include <opaque_fragment>
       `,
          );
      };
    },
    update(f: WorldFrame, prefs: ViewOptions, body: T.Object3D) {
      variant = prefs.variant;
      inside = prefs.camera === 1;
      desired.copy(body.position);
      desired.y += 0.791 + f.suspensionHeave;
      force = !!prefs.instant;
      u.nightTint.value = +(variant === 3);
      u.warmTint.value = +(variant === 2);
    },
    draw(gl: T.WebGLRenderer, tier: number) {
      const enabled = !inside && tier > 0 && gl.extensions.has("EXT_color_buffer_float");
      u.reflectors.value = +enabled;
      if (!enabled) return;
      if (
        !force &&
        variant === last &&
        sensor.position.distanceToSquared(desired) < (tier === 2 ? 0.09 : 0.47)
      )
        return;
      sensor.position.copy(desired);
      last = variant;
      lighting.paint.value.set(
        variant === 3 ? 0x637ea1 : variant === 2 ? 0xf9b899 : variant === 1 ? 0x9db7cc : 0xeaf4fc,
      );
      lighting.lamp.value = [0.069, 0.721, 1.02, 2.17][variant] ?? 0;
      const alpha = gl.getClearAlpha(),
        old = gl.getClearColor(new T.Color());
      const update = gl.shadowMap.needsUpdate;
      try {
        gl.setClearColor(0, 0);
        sensor.update(gl, proxy);
      } finally {
        gl.setClearColor(old, alpha);
        gl.shadowMap.needsUpdate = update;
      }
    },
    dispose() {
      material.dispose();
      shape.dispose();
      target.dispose();
    },
  };
}
