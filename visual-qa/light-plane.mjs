// Both HDR renderers should leave a uniformly coloured plane uniform,
// including at steep grazing angles. Use actual framebuffer samples.
export async function lightPlane() {
  const { T, gl } = window.frame;
  const [{ WorldLens }, { InstrumentLens }] = await Promise.all([
    import("/lib/worlds/world-lens.ts"),
    import("/lib/instrument-lens.ts"),
  ]);
  const context = gl.getContext();
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(35, 1, 0.03, 60);
  camera.position.z = 2.1;
  const material = new T.MeshBasicMaterial({ color: 0x929292, side: T.DoubleSide });
  const sheet = new T.PlaneGeometry(60, 60);
  const wall = new T.Mesh(sheet, material);
  const ground = new T.Mesh(sheet, material);
  scene.add(wall, ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.21;
  const lens = new WorldLens(gl),
    instrument = new InstrumentLens(gl);
  instrument.vignette = 0;
  const optics = {
    focus: 2.1,
    contact: 0.112,
    aperture: 0,
    contrast: 1,
    bloom: 0,
    vignette: 0,
    exposure: 1,
  };
  const options = { tier: 2, camera: 0, variant: 0, instant: true };
  const values = [];
  if (!instrument.available || !lens.active) throw Error("HDR extensions unavailable");
  try {
    for (const [w, h, ax, ay] of [
      [1280, 776, 0, 0.978],
      [671, 431, -0.887, 0.3],
      [324, 550, 0, 1.121],
      [636, 420, 0.349, -0.926],
      [880, 544, 0, 0],
    ]) {
      gl.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      wall.rotation.set(ax, ay, 0);
      ground.visible = !ax && !ay;
      const pixels = new Uint8Array(w * h * 4);
      for (const type of ["world", "instrument"]) {
        if (type === "world") lens.render({ scene, camera, optics }, { t: 0 }, "balance", options);
        else instrument.render(scene, camera, 2.1, 2, false);
        context.readPixels(0, 0, w, h, context.RGBA, context.UNSIGNED_BYTE, pixels);
        if (context.getError()) throw Error("Unable to read slanted plane");
        const l = Math.round(0.12 * w),
          t = Math.round(0.12 * h);
        let lo = 255,
          hi = 0;
        const xs = new Float64Array(w - 2 * l),
          ys = new Float64Array(h - 2 * t);
        for (let y = t; y < h - t; y++)
          for (let x = l; x < w - l; x++) {
            const c = pixels[(y * w + x) * 4];
            lo = Math.min(lo, c);
            hi = Math.max(hi, c);
            xs[x - l] += c / ys.length;
            ys[y - t] += c / xs.length;
          }
        const stripe = Math.max(
          Math.max(...xs) - Math.min(...xs),
          Math.max(...ys) - Math.min(...ys),
        );
        values.push({ type, w, h, corner: ground.visible, lo, hi, stripe: +stripe.toFixed(3) });
      }
    }
    return values;
  } finally {
    lens.dispose();
    instrument.dispose();
    material.dispose();
    sheet.dispose();
  }
}
