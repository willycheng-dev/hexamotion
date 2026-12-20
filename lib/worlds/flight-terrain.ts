import * as T from "three";

/** Distances and the elevations in oberland.elev are in metres.
 * Close and distant tiles reference one height field. The fine mesh converges
 * to the coarse triangles before either draw or the tile index can switch. */
export const mapSide = 40320;
export const fineSegments = 256;
const stride = 4;
export const farSegments = fineSegments / stride;
const fullRadius = 5300;
export const coarseRadius = 11800;

export function terrainDetail(cx: number, cz: number) {
  const x = Math.max(0, Math.abs(cx) - mapSide / 2),
    z = Math.max(0, Math.abs(cz) - mapSide / 2);
  // Leave one full coarse cell as a guard at the switch, including rounded
  // camera matrices for large coordinates.
  return x * x + z * z < (coarseRadius + mapSide / farSegments) ** 2;
}

// PlaneGeometry splits each quad from its south-west to its north-east corner.
// Bilinear interpolation here would leave a small height discontinuity at LOD switches.
function writeParents(fine: T.PlaneGeometry, far: T.PlaneGeometry) {
  const p = far.getAttribute("position"),
    n = far.getAttribute("normal");
  const values = new Float32Array(fine.getAttribute("position").count * 4);
  for (let z = 0; z <= fineSegments; z++)
    for (let x = 0; x <= fineSegments; x++) {
      const j = Math.min(Math.floor(x / stride), farSegments - 1);
      const i = Math.min(Math.floor(z / stride), farSegments - 1);
      const u = x / stride - j,
        v = z / stride - i;
      const first = i * (farSegments + 1) + j;
      const a = first + (u + v > 1 ? farSegments + 2 : 0);
      const b = first + 1,
        c = first + farSegments + 1;
      const wb = u + v > 1 ? 1 - v : u,
        wc = u + v > 1 ? 1 - u : v,
        wa = 1 - wb - wc;
      const at = (z * (fineSegments + 1) + x) * 4;
      values[at] = wa * n.getX(a) + wb * n.getX(b) + wc * n.getX(c);
      values[at + 1] = wa * n.getY(a) + wb * n.getY(b) + wc * n.getY(c);
      values[at + 2] = wa * n.getZ(a) + wb * n.getZ(b) + wc * n.getZ(c);
      values[at + 3] = wa * p.getY(a) + wb * p.getY(b) + wc * p.getY(c);
    }
  fine.setAttribute("parentSlope", new T.BufferAttribute(values, 4));
}

export function fitElevation(field: Uint16Array, fine: T.PlaneGeometry, far: T.PlaneGeometry) {
  if (field.length !== (fineSegments + 1) ** 2) throw Error("Invalid terrain elevation field");
  for (const [mesh, interval] of [
    [far, stride],
    [fine, 1],
  ] as const) {
    const p = mesh.getAttribute("position"),
      n = mesh.getAttribute("normal");
    const step = (interval * mapSide) / fineSegments;
    const row = interval * (fineSegments + 1);
    const cells = fineSegments / interval;
    const base = mesh === far ? new Float32Array(p.count * 4) : null;
    for (let z = 0; z <= cells; z++)
      for (let x = 0; x <= cells; x++) {
        const idx = z * (cells + 1) + x;
        const i = z * row + x * interval;
        const h = field[i];
        // Match the derivative at the reflection axis as well as the height.
        const dx = x === 0 || x === cells ? 0 : field[i - interval] - field[i + interval];
        const dz = z === 0 || z === cells ? 0 : field[i - row] - field[i + row];
        const norm = 1 / Math.sqrt(dx * dx + dz * dz + 4 * step * step);
        p.setY(idx, h);
        n.setXYZ(idx, dx * norm, 2 * step * norm, dz * norm);
        if (base) {
          base[idx * 4] = dx * norm;
          base[idx * 4 + 1] = 2 * step * norm;
          base[idx * 4 + 2] = dz * norm;
          base[idx * 4 + 3] = h;
        }
      }
    if (base) mesh.setAttribute("parentSlope", new T.BufferAttribute(base, 4));
    n.needsUpdate = p.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }
  writeParents(fine, far);
}

export const terrainVertex = `
   vec3 centre=(modelMatrix*vec4(position,1.)).xyz;
   float lodMix=smoothstep(${fullRadius.toFixed(1)},${coarseRadius.toFixed(1)},length(centre.xz));
   transformed.y=mix(transformed.y,parentSlope.w,lodMix);
   highlandSlope=mat3(modelMatrix)*mix(normal,parentSlope.xyz,lodMix);
   worldPoint=(modelMatrix*vec4(transformed,1.)).xyz;
`;

/** Keep the actual Swiss orthophoto as albedo. The two low lakes occupy
 * nearly level DEM samples near 556–560 m. Suppress reflections on snow,
 * shadows and steep banks with both the map colour and the surface slope.
 * Filter the short spatial frequencies using the footprint of the pixel. */
export const terrainSurface = `
    vec3 land=basis*worldPoint+terrainAnchor;
    vec3 viewDir=normalize(worldPoint-cameraPosition);
    float pixel=max(length(dFdx(land)),length(dFdy(land)));
    float water=(1.-smoothstep(563.,605.,land.y))*smoothstep(.944,.997,n.y)
        *smoothstep(.019,.052,min(diffuseColor.g,diffuseColor.b)-diffuseColor.r)
        *smoothstep(.067,.135,diffuseColor.b);
    float steep=1.-smoothstep(.55,.96,n.y);
    float snow=smoothstep(.21,.54,diffuseColor.b)*smoothstep(1350.,2710.,land.y);
    diffuseColor.rgb*=illumination;
    float roughness=1.-smoothstep(4.,34.,pixel);
    if(roughness>.0001){
       float breakup=perlin(land*vec3(.022,.032,.019))-.5;
       float grit=perlin(land*.083)-.5;
       float bed=perlin(land*vec3(.017,.132,.019)+vec3(6.,land.z*.009+land.x*.015,12.))-.52;
       float detail=(breakup*.32+mix(grit,bed,steep)*.59*(1.-smoothstep(3.,12.,pixel)));
       diffuseColor.rgb*=1.+detail*roughness*(1.-water)*mix(1.,.43,snow);
    }
    if(water>.001){
      vec3 ripplePoint=land*vec3(.015,.036,.033);
      float waves=perlin(ripplePoint+vec3(-timeS*.046,0.,timeS*.032))-.5;
      float wind=(perlin(ripplePoint.zxy*2.14+vec3(0.,-timeS*.09,timeS*.077))-.5)
                  *(1.-smoothstep(6.,22.,pixel));
      vec3 surface=normalize(vec3(.14*waves,1.,.074*wind+.077*waves));
      vec3 skyRay=reflect(basis*viewDir,surface);
      float cosAngle=clamp(-dot(basis*viewDir,surface),0.,1.);
      float fresnel=.038+.88*pow(1.-cosAngle,5.);
      vec3 reflection=mix(vec3(.66,.784,.875),vec3(1.11,.555,.273),evening);
      reflection=mix(reflection,vec3(.123,.225,.331),smoothstep(.05,.79,skyRay.y));
      float gloss=max(0.,dot(skyRay,ray));
      float glint=(.147*pow(gloss,12.)+3.6*pow(gloss,245.))*(1.-.91*shade);
      vec3 result=mix(diffuseColor.rgb*(.92+.096*waves+.08*wind),reflection,fresnel);
      result+=mix(vec3(1.,.978,.86),vec3(1.22,.618,.305),evening)*glint;
      diffuseColor.rgb=mix(diffuseColor.rgb,result,water);
    }
`;
