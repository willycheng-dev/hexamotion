// Runs in the WebGL page, using the real DEM, projection and terrain shader.
export async function flightPath() {
  const { gl, world, app, T } = window.frame;
  const { coarseRadius, mapSide, farSegments, fineSegments } =
    await import("/lib/worlds/flight-terrain.ts");
  const W = 640,
    H = 360;
  gl.setSize(W, H);
  gl.setRenderTarget(null);
  const cx = gl.getContext();
  const land = world.scene.getObjectByName("HX-306 · terrain");
  const plane = world.scene.getObjectByName("HEXA AIR · twin-engine transport");
  const tiles = land.children.filter((el) => el.isMesh);
  const options = { tier: 0, camera: 0, variant: 0, height: H, instant: true };
  const cam = new T.PerspectiveCamera(25, W / H, 1, 72000);
  function prepare(x, z) {
    world.update(
      { ...app.world, heading: 0.66, groundX: x, groundZ: z, altitude: 4950 },
      W / H,
      options,
    );
    plane.visible = false;
    // Do not let a foreground cloud sprite hide the seam.
    for (const el of land.children) if (el.isSprite) el.visible = false;
    land.updateWorldMatrix(true, true);
  }
  function capture() {
    gl.render(world.scene, cam);
    const pixels = new Uint8Array(W * H * 4);
    cx.readPixels(0, 0, W, H, cx.RGBA, cx.UNSIGNED_BYTE, pixels);
    if (cx.getError()) throw Error("Terrain readback");
    return pixels;
  }
  function diff(a, b) {
    let sum = 0,
      peak = 0,
      count = 0,
      min = 255,
      max = 0;
    for (let i = 0; i < a.length; i += 4) {
      const delta =
        Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      sum += delta;
      peak = Math.max(peak, delta);
      if (delta > 18) count++;
      min = Math.min(min, a[i + 1]);
      max = Math.max(max, a[i + 1]);
    }
    return { mean: sum / (W * H * 3), peak, changed: count, range: max - min };
  }
  prepare(0, 0);
  const low = tiles.find((e) => e.geometry.parameters.widthSegments === farSegments).geometry;
  const high = tiles.find((e) => e.geometry.parameters.widthSegments === fineSegments).geometry;
  const transitions = [];
  const dx = mapSide / 2 - (coarseRadius + mapSide / farSegments);
  for (const [ux, uz] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    const path = (d) => prepare(ux * d, uz * d);
    path(dx);
    const tile = tiles.find(
      (e) =>
        (ux && e.position.x * ux > mapSide / 2 && e.position.z === 0) ||
        (uz && e.position.z * uz > mapSide / 2 && e.position.x === 0),
    );
    if (tile.geometry !== low) throw Error("Unexpected detail radius");
    cam.lookAt(ux * 16200, -3030, uz * 16200);
    const before = capture();
    tile.geometry = high;
    const replacement = diff(before, capture());
    path(dx + 0.1);
    if (tile.geometry !== high) throw Error("Missed visibility transition");
    cam.lookAt(ux * 3620, -2950, uz * 3620);
    path(mapSide / 2 - 0.001);
    const a = capture();
    path(mapSide / 2 + 0.001);
    const crossing = diff(a, capture());
    const near = tiles.filter((e) => e.geometry === high).length;
    if (near !== 2) throw Error("Missing neighbouring patch");
    transitions.push({ ux, uz, replacement, crossing, near });
  }
  prepare(mapSide / 2, -mapSide / 2);
  const corner = tiles.filter((e) => e.geometry === high).length;
  if (corner !== 4) throw Error("Terrain corner lost detail");
  return { transitions, corner };
}

/** Independent close inspection of the live aircraft, both light presets. */
export function flightPanels() {
  const { gl, world, app, T } = window.frame;
  const captures = {};
  gl.setRenderTarget(null);
  gl.setSize(940, 520);
  const camera = new T.PerspectiveCamera(34, 940 / 520, 0.04, 72000);
  const plane = world.scene.getObjectByName("HEXA AIR · twin-engine transport");
  for (const [name, eye, target, variant] of [
    ["forward", [12.4, 0.99, 6.7], [10, 0.46, 1.97], 0],
    ["atrium", [-5.62, 1.17, -5.5], [-7, 0.52, -2], 1],
    ["cockpit", [19.1, 1.74, 5.72], [16.3, 0.49, 1.24], 1],
  ]) {
    world.update(app.world, 940 / 520, { camera: 0, tier: 2, variant, height: 520, instant: true });
    world.scene.updateMatrixWorld();
    const at = (v) => new T.Vector3(...v).applyMatrix4(plane.matrixWorld);
    camera.position.copy(at(eye));
    camera.up.set(0, 1, 0).transformDirection(plane.matrixWorld);
    camera.lookAt(at(target));
    gl.render(world.scene, camera);
    captures[name] = gl.domElement.toDataURL("image/jpeg", 0.966).split(",")[1];
  }
  return captures;
}
