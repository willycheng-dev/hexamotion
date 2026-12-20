import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Vary room blinds and window temperatures by bay. Address everything in
// floor-local coordinates so a moving window never swims across the texture.
const glazing: T.MeshStandardMaterial["onBeforeCompile"] = (program) => {
  program.vertexShader =
    "varying vec3 panePos;\n" +
    program.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\npanePos=position;panePos.y+=floor((modelMatrix[3].y+1.)/3.32)*3.32;",
    );
  program.fragmentShader =
    "varying vec3 panePos;\n" +
    program.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `
   #include <emissivemap_fragment>
   vec2 aperture=vec2((panePos.x+panePos.z)*.3333,panePos.y/3.32);
   vec2 q=floor(aperture);
   float room=fract(21.773*fract(.233*q.x+.772*q.y));
   float linen=smoothstep(.7*room+.12,.7*room+.14,fract(aperture.y));
   float slat=.67+.23*smoothstep(.29,.33,fract(panePos.y*6.));
   float strip=smoothstep(.62,.69,fract(aperture.y))*(1.-smoothstep(.71,.74,fract(aperture.y)));
   vec3 light=mix(vec3(.038,.067,.103),vec3(.359,.19,.076),smoothstep(.61,.85,room));
   totalEmissiveRadiance+=light*(.29+.7*room+.62*strip)+.048*linen*slat;
  `,
    );
};

/** Bake repeated, textured facade modules into a handful of material batches per storey. */
export function installFacade(
  storeys: T.Group[],
  levelHeight: number,
  disposed: () => boolean,
  manager?: T.LoadingManager,
) {
  if (typeof window === "undefined") return;
  const loader = new GLTFLoader(manager);
  loader.load("/worlds/seismic/architecture.glb", ({ scene: kit }) => {
    const originalGeometry = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>(),
      textures = new Set<T.Texture>();
    kit.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        originalGeometry.add(obj.geometry);
        for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) {
          materials.add(m);
          for (const value of Object.values(m)) if (value instanceof T.Texture) textures.add(value);
        }
      }
    });
    if (disposed()) {
      originalGeometry.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      return;
    }
    kit.updateMatrixWorld(true);
    const transform = new T.Matrix4(),
      origin = new T.Vector3(),
      size = new T.Vector3(),
      q = new T.Quaternion(),
      up = new T.Vector3(0, 1, 0);
    for (let k = 0; k < storeys.length; k++) {
      const story = storeys[k],
        short = k >= 6,
        columns = short ? 5 : 6,
        rows = short ? 4 : 5,
        w = columns * 3,
        d = rows * 3,
        cx = short ? -1.5 : 0,
        cz = short ? -0.9 : 0;
      const byMaterial = new Map<T.Material, T.BufferGeometry[]>();
      function stamp(
        name: string,
        x: number,
        z: number,
        angle: number,
        y = 0,
        sy = levelHeight / 3,
      ) {
        const tile = kit.getObjectByName(name);
        if (!tile) return;
        transform.compose(origin.set(x, y, z), q.setFromAxisAngle(up, angle), size.set(1, sy, 1));
        tile.traverse((obj) => {
          if (!(obj instanceof T.Mesh)) return;
          const m = obj.material as T.Material;
          if (m.name.endsWith("_glass") && m instanceof T.MeshStandardMaterial) {
            m.color.setHex(0x234050);
            m.roughness = 0.187;
            m.metalness = 0.46;
            m.envMapIntensity = 0.72;
            m.onBeforeCompile = glazing;
            m.transparent = false;
            m.opacity = 1;
          }
          let batch = byMaterial.get(m);
          if (!batch) {
            batch = [];
            byMaterial.set(m, batch);
          }
          const geom = obj.geometry.clone().applyMatrix4(obj.matrixWorld).applyMatrix4(transform);
          batch.push(geom);
        });
      }
      const sides = [
        [cx - w / 2, cz + d / 2, columns, 0],
        [cx + w / 2, cz + d / 2, rows, Math.PI / 2],
        [cx + w / 2, cz - d / 2, columns, Math.PI],
        [cx - w / 2, cz - d / 2, rows, -Math.PI / 2],
      ];
      for (const [startX, startZ, count, angle] of sides)
        for (let j = 1; j <= count; j++) {
          const x = startX + Math.cos(angle) * 3 * j,
            z = startZ - Math.sin(angle) * 3 * j;
          const doorway = k === 0 && angle === 0 && (j === 3 || j === 4),
            index = ((k + j) % 3) + 1;
          const face = doorway ? "door_centered_large_01" : "window_centered_large_0" + index;
          stamp("wall_" + face, x, z, angle);
          stamp(face, x, z, angle);
          stamp("cornice_standard_standard_01", x, z, angle, levelHeight - 0.14, 0.7);
          if (k === 0 && !doorway) stamp("base_standard_01", x, z, angle, 0, 0.55);
          if (k === 5 || k === storeys.length - 1)
            stamp("crown_standard_standard_01", x, z, angle, levelHeight - 0.14, 0.72);
        }
      const shell = new T.Group();
      shell.name = "Street elevation";
      shell.position.y = -levelHeight;
      story.add(shell);
      for (const [m, parts] of byMaterial) {
        const geom = mergeGeometries(parts)!;
        parts.forEach((g) => g.dispose());
        const mesh = new T.Mesh(geom, m);
        // The enclosed slab and floor cores cast the large building shadow.
        // Avoid drawing every small mullion on the far blocks into the shadow map.
        mesh.castShadow = !m.name.endsWith("_glass") && !m.name.endsWith("_objects");
        mesh.receiveShadow = true;
        shell.add(mesh);
      }
      const fallback = story.getObjectByName("preload-facade");
      if (fallback) fallback.visible = false;
    }
    originalGeometry.forEach((g) => g.dispose());
  });
}
