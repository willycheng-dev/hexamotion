// Runs in the same browser and physics session as the reference shots.
// Validate world transforms, independent of the screen instrumentation.
export function measureWorld() {
  const { id, T, app, s, world } = window.frame;
  const deck = world.scene.getObjectByName("Mobile deck");
  const joint = ["LeftFoot", "RightFoot"].map((n) => world.scene.getObjectByName(n));
  const lenses = ["RAW", "OIS"].map((n) => world.scene.getObjectByName(n));
  const pos = new T.Vector3(),
    inverse = new T.Matrix4(),
    q = new T.Quaternion();
  const feet = new Map();
  const skinned = [];
  world.scene.traverse((o) => {
    if (o.isSkinnedMesh) skinned.push(o);
  });
  const report = {
    id,
    samples: 0,
    maxDisplacement: 0,
    maxDiff: 0,
    angleError: 0,
    minSole: 1e6,
    maxSole: -1e6,
  };
  const ref = new T.Vector3(1.16, 2.06, -1.36);
  const lines = [],
    runners = [];
  const localHand = new T.Vector3(),
    neutral = new T.Vector3(),
    armBase = new T.Matrix4();
  let hand, shoulders;
  if (id === "balance") {
    hand = world.scene.getObjectByName("RightHand");
    shoulders = world.scene.getObjectByName("Participant postural response");
    report.minFree = 1;
    report.gesture = 0;
    report.minLength = 1;
    report.maxLength = 0;
    for (const side of [-1, 1]) {
      const shoe = world.scene.getObjectByName("HX · runner " + (side < 0 ? "R" : "L"));
      if (!shoe) throw Error("Runner is missing");
      const solids = [];
      shoe.traverse((m) => {
        if (m.isMesh && !m.material.transparent) solids.push(m);
      });
      runners.push(solids);
      lines.push({
        object: world.scene.getObjectByName("HX · tether " + side),
        segment: new T.Line3(),
      });
    }
  }
  const testPoint = new T.Vector3();
  const dial = world.scene.getObjectByName("OIS · measured image paths");
  const bust = world.scene.getObjectByName("marble_bust_01");
  const local = new T.Vector3(),
    center = new T.Vector3(),
    edge = new T.Vector3(),
    clipFromModel = new T.Matrix4();
  if (id === "camera") {
    report.radius = 0;
    report.limits = {};
    report.clearance = 1e6;
  }
  for (let i = 0; i < 240 * 11; i++) {
    app.setInput(Math.cos(s.time * 1.322), Math.sin(s.time * 1.273));
    app.tick();
    s.tick();
    if (s.estop || s.paused) throw Error("simulation stopped");
    if (i % 8) continue;
    const f = app.world;
    world.update(f, 1.62, { camera: 2, variant: 0, tier: 2, instant: true });
    world.scene.updateMatrixWorld(true);
    if (id === "camera") {
      const aspect = [
        0.393, 0.49, 0.611, 0.688, 0.73, 0.814, 0.881, 0.967, 1.011, 1.13, 1.25, 1.356, 1.53, 1.63,
        2.09,
      ][(i / 8) % 15];
      world.update(f, aspect, { camera: 3, variant: 1, tier: 2, instant: true });
      world.scene.updateMatrixWorld();
      world.camera.updateMatrixWorld();
      for (const x of [-0.35, 0.35])
        for (const y of [-0.35, 0.35]) {
          pos.set(x, y, 0).applyMatrix4(dial.matrixWorld).project(world.camera);
          const r = Math.max(Math.abs(pos.x), Math.abs(pos.y));
          report.limits[aspect] = Math.max(report.limits[aspect] ?? 0, +r.toFixed(3));
          if (r > report.radius) {
            report.radius = r;
            report.aspect = aspect;
            report.time = f.t;
          }
        }
      center.set(0, 0, 0).applyMatrix4(dial.matrixWorld).project(world.camera);
      edge.set(0.35, 0, 0).applyMatrix4(dial.matrixWorld).project(world.camera);
      const radius = (edge.x - center.x) * aspect;
      const verts = bust.geometry.attributes.position;
      clipFromModel
        .multiplyMatrices(world.camera.projectionMatrix, world.camera.matrixWorldInverse)
        .multiply(bust.matrixWorld);
      for (let j = 0; j < verts.count; j++) {
        local.fromBufferAttribute(verts, j).applyMatrix4(clipFromModel);
        if (local.z < 0 || local.z > center.z) continue;
        const distance = Math.hypot((local.x - center.x) * aspect, local.y - center.y) / radius;
        if (distance < report.clearance) {
          report.clearance = distance;
          report.closest = aspect;
        }
      }
      const raw = [Math.tan(f.deckPitch) * 780, -Math.tan(f.deckRoll) * 780];
      const ois = [f.planeX, f.planeY];
      for (let j = 0; j < 2; j++) {
        const target = j ? ois : raw;
        pos.copy(ref).project(lenses[j]);
        const err = Math.hypot(pos.x * 208 - target[0], pos.y * 168 - target[1]);
        report.maxDiff = Math.max(report.maxDiff, err);
        report.maxDisplacement = Math.max(report.maxDisplacement, Math.hypot(...target));
      }
    }
    if (id === "balance") {
      report.maxDisplacement = Math.max(report.maxDisplacement, Math.hypot(f.swayX, f.swayZ) * 1e3);
      inverse.copy(deck.matrixWorld).invert();
      for (const foot of joint) {
        foot.getWorldPosition(pos).applyMatrix4(inverse);
        deck
          .getWorldQuaternion(q)
          .invert()
          .multiply(foot.getWorldQuaternion(new T.Quaternion()))
          .normalize();
        if (!feet.has(foot)) feet.set(foot, [pos.clone(), q.clone()]);
        const [a, b] = feet.get(foot);
        report.maxDiff = Math.max(report.maxDiff, a.distanceTo(pos) * 1e3);
        report.angleError = Math.max(report.angleError, (q.angleTo(b) * 180) / Math.PI);
      }
      armBase.copy(shoulders.matrixWorld).invert();
      hand.getWorldPosition(localHand).applyMatrix4(armBase);
      if (i === 0) neutral.copy(localHand);
      report.gesture = Math.max(report.gesture, neutral.distanceTo(localHand));
      for (const { object, segment } of lines) {
        segment.start.set(0, -0.5, 0).applyMatrix4(object.matrixWorld);
        segment.end.set(0, 0.5, 0).applyMatrix4(object.matrixWorld);
        report.minLength = Math.min(report.minLength, segment.distance());
        report.maxLength = Math.max(report.maxLength, segment.distance());
      }
      if (i % 48 === 0) {
        // Evaluate the actual visible tread instead of the hidden source shoe.
        for (const solids of runners) {
          let bottom = Infinity;
          for (const m of solids) {
            const attr = m.geometry.getAttribute("position");
            const xform = new T.Matrix4().multiplyMatrices(inverse, m.matrixWorld);
            for (let j = 0; j < attr.count; j++) {
              bottom = Math.min(
                bottom,
                (pos.fromBufferAttribute(attr, j).applyMatrix4(xform).y - 0.014) * 1000,
              );
            }
          }
          report.minSole = Math.min(report.minSole, bottom);
          report.maxSole = Math.max(report.maxSole, bottom);
        }
        for (const o of skinned) {
          const attr = o.geometry.attributes.position;
          for (let j = 0; j < attr.count; j++) {
            o.getVertexPosition(j, pos).applyMatrix4(o.matrixWorld);
            if (testPoint.copy(pos).applyMatrix4(armBase).y < 1.38) continue;
            for (const { segment } of lines) {
              segment.closestPointToPoint(pos, true, testPoint);
              report.minFree = Math.min(report.minFree, pos.distanceTo(testPoint) - 0.017);
            }
          }
        }
      }
    }
    report.samples++;
  }
  if (id !== "balance") {
    delete report.minSole;
    delete report.maxSole;
    delete report.angleError;
  }
  return report;
}

export async function measureCutting() {
  const { T, world } = window.frame;
  const { Simulation } = await import("/lib/simulation.ts");
  const { ApplicationSession } = await import("/lib/applications.ts");
  const position = new T.Vector3();
  const tip = world.scene.getObjectByName("Tool tip");
  const surface = world.scene.getObjectByName("Cut history");
  const results = [];
  for (const fps of [12, 30, 60]) {
    const s = await Simulation.create(),
      session = new ApplicationSession(s);
    try {
      if (!session.select("machining")) throw Error("selection");
      let maxError = 0,
        removed = 0;
      for (let i = 1; i <= 240 * 14; i++) {
        const t = s.time;
        session.setInput(Math.cos(0.74 * t), Math.sin(0.52 * t));
        session.tick();
        s.tick();
        if (s.estop || s.paused) throw Error("motion stopped");
        if (i % (240 / fps)) continue;
        const f = session.world;
        world.update(f, 1.71, { camera: i % 4, variant: 1, tier: 1 });
        tip.getWorldPosition(position);
        maxError = Math.max(
          maxError,
          Math.hypot(position.x / 0.015 - f.planeX, (0.15 - position.z) / 0.015 - f.planeY),
        );
        if (surface.userData.volume < removed) throw Error("material restored unexpectedly");
        removed = surface.userData.volume;
      }
      results.push({ fps, maxError, removed });
    } finally {
      s.dispose();
    }
  }
  return results;
}

export function measureBench() {
  const { T, s, id, app, world } = window.frame,
    select = (n) => world.scene.getObjectByName(n);
  const origin = new T.Vector3(),
    end = new T.Vector3(),
    tip = new T.Vector3(),
    target = new T.Vector3();
  let maxError = 0,
    minimum = 1e4,
    peak = 0,
    minimumSpan = 1e4,
    minimumPower = 1e3,
    peakSignal = 0;
  for (let i = 0; i < 19 * 240; i++) {
    const a = i / 240;
    const motion =
      id === "vibration"
        ? [0.04 / 0.52, -1]
        : a < 4
          ? [0.009 / 0.021, -0.005 / 0.018]
          : [Math.sign(Math.sin(a * 1.82)), Math.sign(Math.cos(a * 2.11))];
    app.setInput(...motion);
    app.tick();
    s.tick();
    if (s.estop || s.paused) throw Error("motion stopped");
    if (i % 8) continue;
    const f = app.world;
    world.update(f, 1.7, { camera: (i >> 4) % 4, variant: (i >> 4) % 2, tier: 2 });
    if (id === "photonics") {
      select("Coupler launch gap").getWorldPosition(origin);
      select("SiPIC edge receiver").localToWorld(target.set(-0.051, 0, 0));
      select("Optical ferrule").localToWorld(tip.set(1.031, 0, 0));
      const x = (origin.z - target.z) / 0.00455,
        y = (origin.y - target.y) / 0.00455;
      const power = 100 * Math.exp(-((x / 12) ** 2 + (y / 9) ** 2));
      maxError = Math.max(
        maxError,
        Math.abs(f.metric - power),
        tip.distanceTo(origin),
        Math.abs(x - f.planeX),
        Math.abs(y - f.planeY),
      );
      minimum = Math.min(minimum, target.x - origin.x);
      minimumSpan = Math.min(
        minimumSpan,
        0.173 - Math.abs(origin.z),
        0.132 - Math.abs(origin.y - target.y),
      );
      peak = Math.max(peak, Math.hypot(x, y));
      peakSignal = Math.max(peakSignal, f.metric);
      minimumPower = Math.min(minimumPower, f.metric);
    } else {
      const spring = select("Front spring"),
        n = 8;
      const attr = spring.geometry.attributes.position;
      const center = (k, o) => {
        o.setScalar(0);
        for (let i = 0; i < n; i++) o.add(tip.fromBufferAttribute(attr, k * n + i));
        spring.localToWorld(o.multiplyScalar(1 / n));
      };
      center(0, origin);
      center(attr.count / n - 1, end);
      const article = select("Proof mass"),
        slide = select("Shaker carriage");
      slide.localToWorld(tip.set(0.144, -0.029, 0.29));
      article.localToWorld(target.set(-0.346, 0, 0.29));
      maxError = Math.max(
        maxError,
        Math.abs(tip.x - origin.x),
        Math.abs(target.x - end.x),
        Math.abs((end.x - origin.x - 0.35) / 6.4 - f.specimen),
      );
      minimum = Math.min(minimum, end.x - origin.x);
      minimumSpan = Math.min(minimumSpan, (end.x - origin.x) / 4 - 0.0202);
      peak = Math.max(peak, Math.abs(f.specimen) * 1e3);
      peakSignal = Math.max(peakSignal, f.metric);
      minimumPower = Math.min(minimumPower, f.metric);
    }
  }
  if (!(minimum > 0 && minimumSpan > 0 && maxError < 0.00002 && peak > 30))
    throw Error(JSON.stringify({ id, minimum, minimumSpan, maxError, peak }));
  if (id === "photonics" && (minimumPower > 0.05 || peakSignal < 99.99))
    throw Error("Insufficient power range");
  return { id, samples: 19 * 30, minimum, minimumSpan, maxError, peak, minimumPower, peakSignal };
}

// Check the final object transforms against the actual simulation session.
// A desk and an overhead fitting must not inherit the wall's changing shear.
export function measureOffice() {
  const { T, s, app, world, DT } = window.frame;
  const find = (name) => world.scene.getObjectByName("L05 · " + name);
  const slab = find("rigid office floor"),
    ceiling = find("ceiling"),
    pendant = find("suspended reference");
  const opts = { tier: 2, camera: 1, variant: 0 };
  const identity = new T.Matrix4().elements;
  let samples = 0,
    maxError = 0,
    maxLengthError = 0,
    shear = 0,
    lateral = 0,
    depth = 0;
  let limit = 0,
    coverage = 0,
    driftError = 0,
    readings = 0,
    signErrors = 0,
    monitors;
  slab.traverse((o) => {
    if (o.material?.name === "L05 · instrument tiles") monitors = o;
  });
  const coords = monitors.geometry.attributes.position;
  const members = Array.from({ length: 9 }, (_, i) => {
    const name = "L" + (i + 1);
    const rack = world.scene.getObjectByName(name + " · storey response");
    const paints = rack.children
      .map((o) => o.material)
      .filter((m) => m?.name.startsWith(name + " "));
    return {
      story: rack.parent,
      up: paints.find((m) => m.name.endsWith("/")),
      down: paints.find((m) => !m.name.endsWith("/")),
    };
  });
  const v = new T.Vector3(),
    expect = new T.Vector3();
  const count = Math.round(22 / DT);
  for (let i = 0; i < count; i++) {
    app.setInput(i < count * 0.48 ? 0 : 1, 0.97);
    app.tick();
    s.tick();
    if (i % 8) continue;
    const f = app.world;
    opts.variant = Math.floor(i / 192) % 3;
    world.update(f, [0.45, 0.72, 1.58, 2.32][(i / 8) % 4], opts);
    world.scene.updateMatrixWorld();
    world.camera.updateMatrixWorld();
    for (let k = 0; k < coords.count; k++) {
      v.fromBufferAttribute(coords, k);
      if (v.z < 3.5 || v.x < 0) continue;
      v.applyMatrix4(monitors.matrixWorld).project(world.camera);
      coverage++;
      limit = Math.max(limit, Math.abs(v.x), Math.abs(v.y));
    }
    if (opts.variant === 2) {
      for (const [k, { story, up, down }] of members.entries()) {
        const x = f["floor" + (k + 1)],
          dx = x - (k ? f["floor" + k] : 0);
        driftError = Math.max(
          driftError,
          Math.abs(story.matrix.elements[12] - 90 * x),
          Math.abs(story.matrix.elements[4] - (90 * dx) / 3.32),
        );
        if (Math.abs(dx) < 0.0001) continue;
        readings += 2;
        if (!(dx * (up.color.r - down.color.r) > 0 && dx * (up.color.b - down.color.b) < 0))
          signErrors++;
      }
    }
    shear = Math.max(shear, Math.abs(slab.parent.parent.matrix.elements[4]));
    const direction = v
      .set(0, -0.84, 0)
      .applyMatrix3(new T.Matrix3().setFromMatrix4(pendant.matrixWorld));
    maxLengthError = Math.max(maxLengthError, Math.abs(direction.length() - 0.84));
    const tilt = opts.variant === 2 ? f.braceLamp : f.pendant;
    const z = opts.variant === 2 ? f.braceDepth : f.pendantDepth;
    expect.set(Math.sin(tilt) * Math.cos(z), -Math.cos(tilt) * Math.cos(z), Math.sin(z));
    maxError = Math.max(maxError, direction.clone().normalize().distanceTo(expect));
    lateral = Math.max(lateral, Math.abs(direction.x));
    depth = Math.max(depth, Math.abs(direction.z));
    for (const group of [slab, ceiling]) {
      for (let k = 0; k < 12; k++)
        maxError = Math.max(maxError, Math.abs(group.matrixWorld.elements[k] - identity[k]));
    }
    samples++;
  }
  const result = {
    samples,
    maxError,
    maxLengthError,
    shear,
    lateral,
    depth,
    driftError,
    readings,
    signErrors,
    limit,
    coverage,
  };
  if (
    !(
      samples > 600 &&
      coverage >= samples * 8 &&
      limit < 0.96 &&
      driftError < 1e-8 &&
      readings > 120 &&
      signErrors === 0 &&
      maxError < 1e-6 &&
      maxLengthError < 1e-6 &&
      shear > 0.01 &&
      lateral > 0.02 &&
      depth > 0.02 &&
      !s.estop
    )
  )
    throw Error("Room: " + JSON.stringify(result));
  return result;
}

/** Check the fitted coach and its sensor against the actual camera. */
export function measureCoach() {
  const { T, s, app, world, DT } = window.frame;
  const strap = world.scene.getObjectByName("R06 · suspended handhold");
  let sensor;
  world.scene.traverse((o) => {
    if (o.material?.name === "R06 · accelerometer") sensor = o;
  });
  const v = new T.Vector3(),
    step = new T.Vector3();
  let samples = 0,
    peak = 0,
    relative = 0,
    cantError = 0,
    bound = 0;
  const options = { tier: 2, camera: 3, variant: 0, instant: true };
  const n = Math.round(18 / DT);
  for (let i = 0; i < n; i++) {
    app.setInput(Math.cos(i * DT * 1.72), 0.93);
    app.tick();
    s.tick();
    if (i % 12) continue;
    options.variant = Math.floor(i / 174) % 2;
    const r = [2.87, 1.68, 1, 0.7, 0.54, 0.452][samples % 6];
    const f = app.world;
    world.update(f, r, options);
    world.scene.updateMatrixWorld();
    world.camera.updateMatrixWorld();
    // The handgrip is 360 mm from the pivot, free to swing relative to the roof.
    v.set(0, -0.36, 0).applyMatrix4(strap.matrixWorld).applyMatrix4(stepMatrix());
    v.sub(strap.position);
    relative = Math.max(
      relative,
      Math.abs(v.length() - 0.36),
      Math.abs(f.pendant - Math.atan2(v.x, -v.y)),
    );
    cantError = Math.max(cantError, Math.abs(strap.parent.rotation.z + f.deckRoll));
    peak = Math.max(peak, Math.abs(v.x));
    const attrs = sensor.geometry.getAttribute("position");
    for (let k = 0; k < attrs.count; k++) {
      step.fromBufferAttribute(attrs, k).applyMatrix4(sensor.matrixWorld).project(world.camera);
      bound = Math.max(bound, Math.abs(step.x), Math.abs(step.y));
    }
    samples++;
  }
  function stepMatrix() {
    return new T.Matrix4().copy(strap.parent.matrixWorld).invert();
  }
  const result = { samples, peak, relative, cantError, bound };
  if (
    !(samples > 350 && peak > 0.008 && relative < 1e-6 && cantError < 1e-6 && bound < 1 && !s.estop)
  )
    throw Error("Coach: " + JSON.stringify(result));
  return result;
}

/** Compare projection of actual moving hardware to the rain shader. The
 * sample points lie on the section of glass under the blade. */
export function measureBridge() {
  const { T, s, app, world, DT, lens, gl } = window.frame;
  const blade = world.scene.getObjectByName("Bridge · traveling blade");
  const shell = world.scene.getObjectByName("Wheelhouse · exterior glass");
  const opts = { tier: 2, camera: 1, variant: 1, instant: true };
  let samples = 0,
    stroke = 0,
    offset = 0,
    projectionError = 0,
    projected = 0;
  const n = Math.round(8.5 / DT),
    v = new T.Vector3(),
    ray = new T.Vector4();
  for (let i = 0; i < n; i++) {
    app.setInput(-0.71, 0.97);
    app.tick();
    s.tick();
    if (i % 8) continue;
    const r = [1.77, 0.536, 2.95, 1.185, 0.765, 0.45][samples % 6];
    const f = app.world;
    world.update(f, r, opts);
    world.scene.updateMatrixWorld();
    world.camera.updateMatrixWorld();
    const wipe = world.optics.wiper;
    if (!wipe || shell.visible) throw Error("Expected active wheelhouse");
    stroke = Math.max(stroke, Math.abs(blade.position.z));
    offset = Math.max(offset, Math.abs(blade.position.z - wipe.span * Math.sin(wipe.phase)));
    if (lens && samples % 11 === 0) {
      gl.setSize(Math.round(r * 252), 252);
      lens.render(world, f, "marine", opts);
      const u = lens.u;
      const sweep = u.sweep.value;
      for (const y of [-0.18, 0.04, 0.315]) {
        v.set(0, y, blade.position.z).applyMatrix4(wipe.glass.matrixWorld).project(world.camera);
        ray.set(v.x, v.y, 0, 1).applyMatrix4(u.paneRay.value);
        const xz = (ray.z * sweep.z) / ray.x,
          xy = (ray.y * sweep.z) / ray.x;
        projectionError = Math.max(
          projectionError,
          Math.abs(xz - sweep.y * Math.sin(sweep.x)),
          Math.abs(xy - y),
        );
        projected++;
      }
    }
    samples++;
  }
  world.update(app.world, 1.5, { ...opts, camera: 0 });
  if (!shell.visible || world.optics.wiper) throw Error("Exterior did not recover");
  world.update(app.world, 0.5, { ...opts, variant: 0 });
  const rest = blade.position.z;
  const result = { samples, projected, stroke, offset, projectionError, rest };
  if (
    !(
      samples > 240 &&
      projected > 60 &&
      stroke > 0.775 &&
      offset < 1e-5 &&
      projectionError < 1e-5 &&
      rest > 0.77 &&
      !world.optics.wiper &&
      !s.estop
    )
  )
    throw Error("Wiper: " + JSON.stringify(result));
  return result;
}

// Evaluate on the loaded production meshes. Scrubbing the director timeline
// must reposition both the aircraft and the landscape under it.
export function measureFlight() {
  const { T, s, app, world, DT, gl, lens } = window.frame;
  const object = (name) => world.scene.getObjectByName("HX-306 · " + name);
  const glass = object("windshield"),
    land = object("terrain");
  const surfaces = [-1, 1].map((sign) => ({
    sign,
    wing: object("wing " + sign),
    tail: object("stabilizer " + sign),
  }));
  const options = { tier: 2, camera: 1, variant: 0, height: 680, instant: true };
  const point = new T.Vector3(),
    frames = [];
  const corners = glass.geometry.getAttribute("position");
  let error = 0,
    peak = 0,
    lowest = 0,
    stick = 0,
    bound = 0;
  function set(f, ratio) {
    world.update(f, ratio, options);
    world.scene.updateMatrixWorld();
    world.camera.updateMatrixWorld();
    error = Math.max(
      error,
      Math.abs(land.position.y + f.altitude),
      Math.abs(land.rotation.y + 0.66 - f.heading),
    );
    for (const { sign, wing, tail } of surfaces) {
      error = Math.max(
        error,
        Math.abs(wing.morphTargetInfluences[1] + sign * Math.sin(f.aileron)),
        Math.abs(tail.morphTargetInfluences[1] + Math.sin(f.elevator)),
      );
    }
  }
  for (let i = 0; i < Math.round(9 / DT); i++) {
    app.setInput(Math.cos(DT * i * 1.33), Math.sin(DT * i * 1.08));
    app.tick();
    s.tick();
    if (i % 8) continue;
    const f = { ...app.world };
    frames.push(f);
    peak = Math.max(peak, f.aileron);
    lowest = Math.min(lowest, f.aileron);
    stick = Math.max(stick, Math.abs(f.elevator));
    const ratio = [0.334, 0.37, 0.432, 0.485, 0.51, 0.58, 0.83, 1.19, 1.83, 3.54][
      frames.length % 10
    ];
    options.height = ratio > 2 ? 250 : 695;
    options.variant = Number(i % 320 > 150);
    set(f, ratio);
    for (let k = 0; k < corners.count; k++) {
      point.fromBufferAttribute(corners, k).applyMatrix4(glass.matrixWorld).project(world.camera);
      if (point.z > 1 || point.z < -1) throw Error("Flight instrument clipped");
      bound = Math.max(bound, Math.abs(point.x), Math.abs(point.y));
    }
  }
  gl.setSize(448, 296);
  const context = gl.getContext();
  function render(index, shot) {
    const f = frames[index];
    Object.assign(options, { camera: shot, variant: 0, height: 296 });
    set(f, 448 / 296);
    lens.render(world, f, "flight", options);
    const data = new Uint8Array(448 * 296 * 4);
    context.readPixels(0, 0, 448, 296, context.RGBA, context.UNSIGNED_BYTE, data);
    if (context.getError()) throw Error("Flight readback");
    return data;
  }
  let drift = 0,
    change = 0;
  for (const shot of [0, 1, 2]) {
    const original = render(83, shot),
      later = render(231, shot);
    render(11, (shot + 1) % 4);
    const repeat = render(83, shot);
    let delta = 0,
      movement = 0;
    for (let i = 0; i < original.length; i++) {
      delta += Math.abs(original[i] - repeat[i]);
      movement += Math.abs(original[i] - later[i]);
    }
    drift = Math.max(drift, delta / original.length);
    change += movement / original.length;
  }
  const result = { samples: frames.length, error, peak, lowest, stick, bound, drift, change };
  if (
    !(
      frames.length >= 269 &&
      peak > 0.09 &&
      lowest < -0.09 &&
      stick > 0.013 &&
      error < 1e-6 &&
      bound < 0.999 &&
      drift < 0.32 &&
      change > 7 &&
      !s.estop
    )
  )
    throw Error("Flight: " + JSON.stringify(result));
  return result;
}
