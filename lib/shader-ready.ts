import * as T from "three";

type ResolvePasses = {
  geometry: T.BufferGeometry;
  visibility: T.ShaderMaterial;
  screen: T.ShaderMaterial;
  camera: T.Camera;
};

/** Issue the visible materials as one batch before any draw waits on an
 * individual uniform location. The target and light set must match the
 * first live frame or Three has to compile a second output variant.
 * For a multi-camera production, include the other angles in the same batch.
 * The real scene, its parent pointers and visibility are never changed. */
export async function preparePrograms(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  passes?: ResolvePasses,
  allCameras = false,
) {
  if (
    renderer.getContext().isContextLost() ||
    !renderer.extensions.has("KHR_parallel_shader_compile")
  )
    return;
  const visible = new T.Group();
  const collect = (object: T.Object3D) => {
    if (
      (object instanceof T.Mesh ||
        object instanceof T.Line ||
        object instanceof T.Sprite ||
        object instanceof T.Points) &&
      camera.layers.test(object.layers)
    )
      visible.children.push(object);
  };
  if (allCameras) scene.traverse(collect);
  else scene.traverseVisible(collect);
  const requests: Promise<unknown>[] = [];
  const previous = renderer.getRenderTarget();
  const scratch = passes
    ? new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, depthBuffer: false })
    : null;
  try {
    // The background is linear. The screen resolve performs tone mapping.
    if (passes) {
      renderer.setRenderTarget(null);
      requests.push(
        renderer.compileAsync(new T.Mesh(passes.geometry, passes.screen), passes.camera),
      );
      renderer.setRenderTarget(scratch);
      requests.push(
        renderer.compileAsync(new T.Mesh(passes.geometry, passes.visibility), passes.camera),
      );
    }
    requests.push(renderer.compileAsync(visible, camera, scene));
  } finally {
    renderer.setRenderTarget(previous);
    scratch?.dispose();
    visible.children.length = 0;
  }
  await Promise.all(requests);
}
