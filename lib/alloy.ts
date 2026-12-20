import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Pattern anchored in the actual object, before the suspension transform.
// Filter the tool marks at distance. A single polish shader serves all the batched finishes.
export function dressAlloy(
  m: T.MeshStandardMaterial,
  turning: boolean,
  shaft = false,
  packed = false,
) {
  m.customProgramCacheKey = () =>
    (packed ? "zone-" : "") + (shaft ? "polish-piston" : turning ? "polish-spin" : "polish-face");
  m.onBeforeCompile = (program) => {
    program.vertexShader =
      "varying vec3 milling;\n" +
      program.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n milling=" + (shaft ? "position.xzy" : "position") + ";",
      );
    program.fragmentShader =
      "varying vec3 milling;\n" +
      program.fragmentShader.replace(
        "#include <roughnessmap_fragment>",
        `
      #include <roughnessmap_fragment>
      ${packed ? "roughnessFactor=surfaceFinish.y;" : ""}
      float axis=${turning ? "milling.z" : "(milling.y+.08*milling.x+.81*milling.z)"};
      vec2 stock=vec2(milling.x+.3*milling.y+milling.z*.76,axis);
      float sizeMM=fwidth(axis)*1000.;
      vec2 cell=floor(stock*vec2(68.,1210.));
      vec3 q=fract(cell.xyx*vec3(.1031,.11369,.13787));
      q+=dot(q,q.yzx+19.19);
      float grit=fract((q.x+q.y)*q.z)-.5;
      float tool=(.45*sin(axis*6200.)+.24*sin(axis*8128.)+.16*sin(axis*1640.)+grit*.78)
        *(1.-smoothstep(.12,1.35,sizeMM));
      float tint=sin(axis*69.+5.*sin(31.*stock.x))*.011;
      float cut=(tool*.093+tint)${packed ? "*step(.8,surfaceFinish.z)*(1.-.5*step(.85,surfaceFinish.w))" : ""};
      ${
        packed
          ? `if(surfaceFinish.z>.15 && surfaceFinish.z<.5){
        vec2 warp=vec2(milling.x+.31*milling.y,milling.y+milling.z*.98)*5860.;
        float fade=1.-smoothstep(1.1,4.8,max(fwidth(warp.x),fwidth(warp.y)));
        float weave=(cos(warp.x)*cos(warp.y)+grit)*fade;
        roughnessFactor+=weave*.058;
        diffuseColor.rgb*=1.+weave*.236;
      }`
          : ""
      }

      roughnessFactor=clamp(roughnessFactor+cut,.094,.95);
      diffuseColor.rgb*=1.+cut*.69;`,
      );
    if (packed) {
      // Flat per-part values (all three corners carry identical weights).
      // The rubber gaskets get neither machining marks nor a heat tint.
      const link = "varying vec4 surfaceFinish;\n";
      program.vertexShader =
        "attribute vec4 stockFinish;\n" +
        link +
        program.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n surfaceFinish=stockFinish;",
        );
      program.fragmentShader =
        link +
        program.fragmentShader
          .replace(
            "#include <metalnessmap_fragment>",
            "#include <metalnessmap_fragment>\n metalnessFactor=surfaceFinish.x;",
          )
          .replace(
            "#include <opaque_fragment>",
            `
          // The optical elements share the metal draw. Their coating
          // changes hue with viewing angle instead of reading as black.
          if(surfaceFinish.z>.55 && surfaceFinish.z<.72) {
            float angle=1.-abs(dot(normal,normalize(vViewPosition)));
            vec3 film=vec3(.10,.23,.29)+vec3(.09,.11,.12)*cos(angle*19.+vec3(4.2,2.3,.5));
            outgoingLight+=film*(.09+angle*angle*1.42);
          }
          #include <opaque_fragment>`,
          )
          .replace(
            "#include <emissivemap_fragment>",
            "#include <emissivemap_fragment>\n totalEmissiveRadiance*=surfaceFinish.w;",
          );
    }
  };
  return m;
}

export function barrelMark(index: number) {
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 640;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#141c21";
  ctx.fillRect(0, 0, 768, 320);
  ctx.fillStyle = "#ff702d";
  ctx.fillRect(0, 0, 20, 320);
  ctx.fillStyle = "#f9f6e9";
  ctx.textAlign = "left";
  ctx.font = "900 118px Arial";
  ctx.fillText("A0" + (index + 1), 44, 142);
  ctx.fillStyle = "#b1c1c1";
  ctx.font = "bold 46px monospace";
  ctx.fillText("HX06 • SERVO", 44, 210);
  ctx.fillStyle = "#eef5f2";
  for (let i = 0; i < 63; i++)
    ctx.fillRect(453 + 4.4 * i, 59, (i * 17 + index) % 5 < 2 ? 3.8 : 1.9, 111);
  ctx.font = "30px monospace";
  ctx.fillText("HM-06-00" + (index + 1), 462, 211);
  ctx.fillStyle = "#ffa04d";
  ctx.fillRect(45, 242, 682, 6);
  ctx.font = "bold 30px Arial";
  ctx.fillText("CAUTION     •     KEEP CLEAR OF JOINTS", 46, 291);
  // Secondary inspection plate, on the inboard face between the two
  // fasteners. Printed pictogram, travel arrow and channel identification.
  ctx.save();
  ctx.translate(0, 320);
  ctx.fillStyle = "#191f23";
  ctx.fillRect(0, 0, 768, 320);
  ctx.strokeStyle = "#7a8484";
  ctx.lineWidth = 3;
  ctx.strokeRect(11, 12, 746, 296);
  ctx.fillStyle = "#fc8038";
  ctx.fillRect(26, 27, 202, 266);
  ctx.strokeStyle = "#1a2024";
  ctx.lineWidth = 12;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(127, 80);
  ctx.lineTo(208, 226);
  ctx.lineTo(46, 226);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.fillRect(120, 132, 14, 48);
  ctx.fillRect(120, 191, 14, 13);
  ctx.fillStyle = "#ecefef";
  ctx.font = "900 84px Arial";
  ctx.fillText("A0" + (index + 1), 258, 118);
  ctx.fillStyle = "#a3b5bd";
  ctx.font = "bold 35px monospace";
  ctx.fillText("HX06 / LINEAR", 449, 112);
  ctx.fillRect(260, 146, 453, 4);
  ctx.fillStyle = "#f2e7d9";
  ctx.font = "bold 48px Arial";
  ctx.fillText("PINCH POINT", 261, 216);
  ctx.font = "bold 32px Arial";
  ctx.fillStyle = "#c4cecf";
  ctx.fillText("KEEP HANDS CLEAR", 262, 266);
  ctx.strokeStyle = "#f4793d";
  ctx.lineWidth = 10;
  for (let i = 0; i < 3; i++) {
    const x = 641 + i * 33;
    ctx.beginPath();
    ctx.moveTo(x + 19, 190);
    ctx.lineTo(x, 221);
    ctx.lineTo(x + 19, 252);
    ctx.stroke();
  }
  ctx.restore();
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const sides = [0, 1].map((face) => {
    const sheet = new T.PlaneGeometry(0.066, 0.025);
    const uv = sheet.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setY(i, (1 - face + 0.006 + 0.988 * uv.getY(i)) * 0.5);
    const flip = (index + face) % 2;
    return sheet
      .rotateY(Math.PI * 0.5)
      .rotateZ(flip * Math.PI)
      .translate(flip ? -0.03208 : 0.03208, 0, 0.147);
  });
  const printing = mergeGeometries(sides)!;
  sides.forEach((face) => face.dispose());
  const tag = new T.Mesh(
    printing,
    new T.MeshStandardMaterial({
      map: tex,
      roughness: 0.39,
      metalness: 0.28,
    }),
  );
  tag.name = "Actuator identity";
  tag.receiveShadow = true;
  return tag;
}
