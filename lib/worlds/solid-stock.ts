import * as T from "three";

// Only for opaque, static, untextured finishes in a single rigid frame.
// Articulated joints, painted decals, glass, changing emissive sources,
// mirrored panes and direct material controls keep their own draw calls.
export function solidColor(m: T.Material): m is T.MeshStandardMaterial {
  return (
    m instanceof T.MeshStandardMaterial &&
    m.type === "MeshStandardMaterial" &&
    !m.transparent &&
    !m.flatShading &&
    m.visible &&
    !m.vertexColors &&
    m.side === T.FrontSide &&
    !m.polygonOffset &&
    m.fog &&
    !m.wireframe &&
    !m.map &&
    !m.envMap &&
    !m.normalMap &&
    !m.bumpMap &&
    !m.lightMap &&
    !m.alphaMap &&
    !m.metalnessMap &&
    !m.roughnessMap &&
    !m.aoMap &&
    !m.displacementMap &&
    !m.emissiveMap &&
    m.depthWrite &&
    m.emissive.r === 0 &&
    m.emissive.g === 0 &&
    m.emissive.b === 0 &&
    m.envMapIntensity === 1 &&
    m.onBeforeCompile === T.Material.prototype.onBeforeCompile
  );
}

export function solidMaterial() {
  const m = new T.MeshStandardMaterial({ vertexColors: true });
  m.name = "Machined finishes";
  m.customProgramCacheKey = () => "static-pbr";
  m.onBeforeCompile = (shader) => {
    const state = "varying vec2 vFinish;\n";
    shader.vertexShader =
      "attribute vec2 stock;\n" +
      state +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vFinish=stock;",
      );
    shader.fragmentShader =
      state +
      shader.fragmentShader
        .replace(
          "#include <roughnessmap_fragment>",
          "#include <roughnessmap_fragment>\n roughnessFactor=vFinish.y;",
        )
        .replace(
          "#include <metalnessmap_fragment>",
          "#include <metalnessmap_fragment>\n metalnessFactor=vFinish.x;",
        );
  };
  return m;
}

export function colorPart(geo: T.BufferGeometry, m: T.MeshStandardMaterial) {
  const n = geo.getAttribute("position").count;
  const color = new Float32Array(3 * n),
    stock = new Uint16Array(2 * n);
  const metal = Math.round(65535 * m.metalness),
    rough = Math.round(65535 * m.roughness);
  for (let i = 0; i < n; i++) {
    color[3 * i] = m.color.r;
    color[3 * i + 1] = m.color.g;
    color[3 * i + 2] = m.color.b;
    stock[2 * i] = metal;
    stock[2 * i + 1] = rough;
  }
  geo.setAttribute("stock", new T.BufferAttribute(stock, 2, true));
  geo.setAttribute("color", new T.BufferAttribute(color, 3));
}
