import * as T from "three";
import type { WorldId } from "./types";

type WarmUp = { ready: Promise<void>; dispose: () => void };

// Three selects the GGX kernel by floor(log2(sourceWidth / 4)). The other
// three worlds use the shared room map alone. Rail has sky reflections on
// its windows and room light inside the cabin. No pixels are cached here.
const maps: Partial<Record<WorldId, 256 | 512>> = {
  flight: 512,
  marine: 512,
  rail: 512,
  driving: 256,
  seismic: 256,
  camera: 512,
  machining: 512,
  vibration: 512,
  optics: 512,
  photonics: 512,
};

/** Queue the GGX and lat-long programs while the image is in flight.
 * PMREMGenerator normally dispatches its first draw inside material
 * compilation, which blocks the UI until the GPU has linked its shaders.
 * Record only its material submissions, then compile the same programs for
 * a linear target. The real sky is still filtered on this GPU at full size.
 * No renderer methods are replaced and no dummy image or light is drawn.
 */
export function prepareReflections(gl: T.WebGLRenderer, id: WorldId): WarmUp | undefined {
  const side = maps[id];
  if (!side || gl.getContext().isContextLost() || !gl.extensions.has("KHR_parallel_shader_compile"))
    return;
  const previous = gl.getRenderTarget(),
    face = gl.getActiveCubeFace(),
    level = gl.getActiveMipmapLevel();
  const temporary = new T.WebGLRenderTarget(2, 2, {
    type: T.HalfFloatType,
    colorSpace: T.LinearSRGBColorSpace,
    depthBuffer: false,
  });
  const placeholder = new T.Texture();
  placeholder.image = { width: side * 4, height: side * 2 };
  placeholder.mapping = T.EquirectangularReflectionMapping;
  const programs = new Map<T.Material, Promise<unknown>>();
  // Narrow renderer interface used by the equirectangular pass in r186.
  // An incompatible future generator simply falls back to its own first draw.
  const recorder = {
    xr: { enabled: false },
    autoClear: false,
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: () => {},
    render(mesh: T.Mesh<T.BufferGeometry, T.Material>, camera: T.Camera) {
      if (!programs.has(mesh.material)) {
        programs.set(
          mesh.material,
          gl.compileAsync(mesh, camera).catch(() => {}),
        );
      }
    },
  };
  const generator = new T.PMREMGenerator(recorder as unknown as T.WebGLRenderer);
  let released = false;
  const dispose = () => {
    if (released) return;
    released = true;
    generator.dispose();
    placeholder.dispose();
  };
  try {
    gl.setRenderTarget(temporary);
    generator.fromEquirectangular(placeholder).dispose();
    const ready = Promise.all(programs.values()).then(() => {});
    return { ready, dispose };
  } catch {
    dispose();
    return;
  } finally {
    gl.setRenderTarget(previous, face, level);
    temporary.dispose();
  }
}
