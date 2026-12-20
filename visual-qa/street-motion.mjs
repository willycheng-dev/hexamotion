// Compare every root and post in world space to the measured moving deck.
// A second render of the same tape sample must survive an arbitrary jump.
export async function checkStreet() {
  const { id, s, app, world, DT, T } = window.frame;
  const { pairScene, takeSource } = await import("/lib/cine-source.ts");
  const { SCENE_SCALE } = await import("/lib/worlds/seismic-model.ts");
  const options = { camera: 3, variant: 0, tier: 2, height: 360, instant: true };
  pairScene(s, app);
  const trees = ["Street ash", "Square canopy", "Forecourt grasses", "Far ash", "Far canopy"].map(
    (name) => world.scene.getObjectByName(name),
  );
  const poles = [
    ["Cantilever lights", 17, 0.26, 14, 5.32],
    ["Traffic lights and span wires", 21.26, -0.12, 15.395, 7.82],
  ];
  const cars = Array.from({ length: 4 }, (_, i) =>
    world.scene.getObjectByName("Street suspension " + (i + 1)),
  );
  if (cars.some((v) => !v)) throw Error("Missing parked chassis");
  const posts = poles.map(([name, ...p]) => [world.scene.getObjectByName(name), ...p]);
  if (trees.some((v) => !v) || posts.some(([v]) => !v)) throw Error("Missing street assembly");
  const offset = new T.Vector3(),
    mat = new T.Matrix4();
  function sample(f) {
    world.update(f, 1.64, options);
    world.scene.updateMatrixWorld(true);
    offset.set(f.deckX, f.deckZ, f.deckY).multiplyScalar(SCENE_SCALE);
    const values = [];
    function append(x, y, z, height, p) {
      const foot = new T.Vector3(x, y, z).applyMatrix4(p).sub(offset);
      const tip = new T.Vector3(x, height, z).applyMatrix4(p).sub(offset);
      values.push({ foot, tip });
    }
    for (const tree of trees)
      for (let i = 0; i < tree.count; i++) {
        tree.getMatrixAt(i, mat);
        append(0, 0, 0, 6, mat.premultiply(tree.matrixWorld));
      }
    for (const [node, x, y, z, height] of posts) append(x, y, z, height, node.matrixWorld);
    for (const car of cars) {
      const foot = new T.Vector3(1.43, 0, 0.81).applyMatrix4(car.parent.matrixWorld).sub(offset);
      const tip = new T.Vector3(0.4, 1.02, 0.48).applyMatrix4(car.matrixWorld).sub(offset);
      values.push({ foot, tip });
    }
    return values;
  }
  const origin = sample({
    ...app.world,
    crownX: 0,
    crownZ: 0,
    postX: 0,
    postZ: 0,
    vanX: 0,
    vanZ: 0,
    wagonX: 0,
    wagonZ: 0,
  });
  const peaks = origin.map(() => 0);
  let footError = 0,
    paused = 0,
    samples = 0;
  for (let i = 0; i < Math.round(17 / DT); i++) {
    app.setInput(Math.sin(s.time * 1.013) * 0.893, Math.sin(s.time * 0.728) * 0.706);
    app.tick();
    s.tick();
    if (s.estop || s.paused) throw Error("Simulation paused");
    if (i % 8) continue;
    samples++;
    const nodes = sample(app.world);
    nodes.forEach((p, k) => {
      footError = Math.max(footError, p.foot.distanceTo(origin[k].foot));
      peaks[k] = Math.max(peaks[k], p.tip.distanceTo(origin[k].tip));
    });
    if (i % 80 === 0)
      sample(app.world).forEach(
        (p, k) => (paused = Math.max(paused, p.tip.distanceTo(nodes[k].tip))),
      );
  }
  const tape = takeSource(s, "recent", id);
  if (!tape || tape.duration < 14.8) throw Error("Missing source");
  let drift = 0;
  for (const at of [0.25, 1.35, 4.63, 7.07, 13.62]) {
    const a = sample(tape.at(at).world);
    sample(tape.at(14.719).world);
    sample(tape.at(1.18).world);
    sample(tape.at(at).world).forEach(
      (v, i) => (drift = Math.max(drift, a[i].tip.distanceTo(v.tip))),
    );
  }
  const result = {
    samples,
    assemblies: peaks.length,
    footError,
    paused,
    drift,
    min: Math.min(...peaks),
    max: Math.max(...peaks),
    lights: peaks.slice(-6, -4),
    suspension: peaks.slice(-4),
  };
  if (
    !(
      samples >= 490 &&
      peaks.length === 20 &&
      footError < 1e-7 &&
      paused < 1e-7 &&
      drift < 1e-7 &&
      result.min > 0.005 &&
      result.max < 1
    )
  )
    throw Error("Street constraint " + JSON.stringify(result));
  return result;
}
