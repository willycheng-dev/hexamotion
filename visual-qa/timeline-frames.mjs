// A replay must not retain future cuts, samples or indicators. Run these
// through both the live world and the frame path used by the director.
export async function timelineFrames(long) {
  const aux = typeof long === "object" ? long : null;
  const { id, s, app, world, DT, lens, gl } = window.frame;
  const { pairScene, takeSource } = await import("/lib/cine-source.ts");
  pairScene(s, app);
  const w = 444,
    h = 286,
    r = w / h;
  gl.setSize(w, h);
  const ctx = gl.getContext();
  const camera = {
    flight: 1,
    driving: 1,
    marine: 1,
    seismic: 1,
    rail: 3,
    optics: 2,
    cinema: 2,
    balance: 3,
    camera: 2,
    machining: 2,
    vibration: 2,
    photonics: 3,
    docking: 1,
  }[id];
  const options = {
    camera,
    variant: id === "seismic" ? 2 : +["driving", "camera", "machining"].includes(id),
    tier: 2,
    instant: true,
    height: h,
  };
  if (aux) {
    options.camera = aux.camera;
    options.variant = aux.variant;
  }
  const n = Math.round((long === true ? 47 : 17) / DT);
  for (let i = 0; i < n; i++) {
    const t = s.time;
    app.setInput(Math.sin(t * 1.43) * 0.838, Math.cos(t * 0.974) * 0.697);
    app.tick();
    s.tick();
    if (s.estop || s.paused) throw Error("Halted at " + s.time);
    if (i % 60 === 0) world.update(app.world, r, options);
  }
  const source = takeSource(s, "recent", id);
  if (!source || source.duration < 14.8) throw Error("Short tape");
  const stock = world.scene.getObjectByName("Cut history");
  const tool = world.scene.getObjectByName("Milling swarf");
  function show(at) {
    const state = at === null ? app.world : source.at(at).world;
    world.update(state, r, options);
    world.scene.updateMatrixWorld();
    world.camera.updateMatrixWorld();
    lens.render(world, state, id, options);
    const pixels = new Uint8Array(w * h * 4);
    ctx.readPixels(0, 0, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, pixels);
    if (ctx.getError()) throw Error("Read back at " + at);
    return { pixels, cut: stock?.userData.volume, chips: tool?.count };
  }
  function diff(a, b) {
    let total = 0,
      changed = 0;
    for (let i = 0; i < a.pixels.length; i += 4) {
      const d =
        Math.abs(a.pixels[i] - b.pixels[i]) +
        Math.abs(a.pixels[i + 1] - b.pixels[i + 1]) +
        Math.abs(a.pixels[i + 2] - b.pixels[i + 2]);
      total += d;
      if (d > 15) changed++;
    }
    return {
      mean: +(total / (w * h * 3)).toFixed(5),
      changed,
      volume: a.cut == null ? undefined : [a.cut, b.cut],
      chips: a.chips == null ? undefined : [a.chips, b.chips],
    };
  }
  show(null);
  const live = show(null);
  show(0.25);
  const reference = show(7.456);
  const later = show(13.8);
  show(1.23);
  show(4.89);
  show(7.453);
  const seek = diff(reference, show(7.456));
  show(0.05);
  const jump = diff(later, show(13.8));
  const variation = diff(reference, later);
  const back = diff(live, show(null));
  return {
    id,
    camera: options.camera,
    variant: options.variant,
    duration: source.duration,
    seek,
    jump,
    back,
    variation,
  };
}
