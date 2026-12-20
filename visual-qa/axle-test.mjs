// Executed by Playwright after loading the optimized GLB. Check the rendered
// tyre vertex envelope in world coordinates, not an idealized wheel formula.
export function checkAxles() {
  const { T, s, app, world, DT } = window.frame;
  const rims = ["fl", "fr", "rl", "rr"].map((k) => {
    const mount = world.scene.getObjectByName("carrier_" + k);
    if (!mount) throw Error("No real carrier " + k);
    const tyre = mount.getObjectByProperty("isGroup", true);
    let rubber = null;
    tyre.traverse((o) => {
      if (o.name.startsWith("tire")) rubber = o;
    });
    if (!rubber) throw Error("No tyre " + k);
    return { mount, rubber };
  });
  const road = world.scene.getObjectByName("Surveyed asphalt");
  if (!road) throw Error("Missing road surface");
  const cast = new T.Raycaster();
  cast.far = 1;
  const v = new T.Vector3(),
    plane = new T.Plane();
  const height = [Infinity, -Infinity],
    ride = [Infinity, -Infinity];
  let min = Infinity,
    max = -Infinity,
    peakRoll = 0,
    peakPitch = 0,
    peakYaw = 0,
    brake = 0,
    offset = 0,
    count = 0,
    spread = 0;
  let peakSlope = 0;
  const center = new T.Vector3();
  for (let i = 0; i < 48 / DT; i++) {
    app.setInput(Math.cos(s.time * 1.29) > 0.03 ? 0.94 : -0.94, s.time % 8 < 3.6 ? 0.92 : -1);
    app.tick();
    s.tick();
    if (i % 20) continue;
    world.update(app.world, 390 / 844, { tier: 1, camera: 0, variant: 1 });
    world.scene.updateMatrixWorld();
    const f = app.world;
    peakRoll = Math.max(peakRoll, Math.abs(f.suspensionRoll));
    peakPitch = Math.max(peakPitch, Math.abs(f.suspensionPitch));
    peakYaw = Math.max(peakYaw, Math.abs(rims[0].mount.rotation.y));
    brake = Math.max(brake, -f.longitudinal);
    spread = Math.max(
      spread,
      Math.abs(rims[0].mount.children[0].rotation.x - rims[1].mount.children[0].rotation.x),
    );
    ride[0] = Math.min(ride[0], f.suspensionHeave);
    ride[1] = Math.max(ride[1], f.suspensionHeave);
    for (const { rubber, mount } of rims) {
      mount.getWorldPosition(center);
      cast.ray.origin.copy(center);
      cast.ray.direction.set(0, -1, 0).transformDirection(mount.matrixWorld);
      const hit = cast.intersectObject(road, false)[0];
      if (!hit?.face) throw Error("Tyre left the asphalt at " + f.course);
      plane.setFromNormalAndCoplanarPoint(hit.face.normal, hit.point);
      height[0] = Math.min(height[0], hit.point.y);
      height[1] = Math.max(height[1], hit.point.y);
      peakSlope = Math.max(peakSlope, Math.acos(hit.face.normal.y));
      const pos = rubber.geometry.attributes.position;
      let mm = Infinity;
      for (let j = 0; j < pos.count; j++) {
        v.fromBufferAttribute(pos, j).applyMatrix4(rubber.matrixWorld);
        mm = Math.min(mm, plane.distanceToPoint(v) * 1000);
      }
      min = Math.min(mm, min);
      max = Math.max(mm, max);
      count++;
      offset = Math.max(offset, Math.abs(hit.distance - 0.357));
    }
  }
  const result = {
    min,
    max,
    peakRoll,
    peakPitch,
    peakYaw,
    brake,
    offset,
    count,
    spread,
    height,
    peakSlope,
    ride,
    lapsMetres: app.world.course,
  };
  if (
    !(
      height[1] - height[0] > 2 &&
      peakSlope > 0.032 &&
      ride[0] < -0.001 &&
      ride[1] > 0.001 &&
      min > -3 &&
      max < 2 &&
      peakRoll > 0.015 &&
      peakPitch > 0.01 &&
      brake > 4 &&
      peakYaw > 0.05 &&
      offset < 0.004 &&
      spread > 0.5 &&
      !s.estop
    )
  )
    throw Error("Wheel test " + JSON.stringify(result));
  return result;
}

// Read the actual render attachment used by the interior mirror. Keep
// this GPU readback out of gaming and performance runs.
export function rearImage() {
  const { gl, world } = window.frame;
  let target;
  world.scene.traverseVisible((o) => {
    const t = o.material?.map;
    if (t?.name === "HX-06 · live rear camera") target = t.renderTarget;
  });
  if (!target) throw Error("No live rear feed");
  const { width: w, height: h } = target,
    pixels = new Uint8Array(w * h * 4);
  gl.readRenderTargetPixels(target, 0, 0, w, h, pixels);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ink = c.getContext("2d"),
    image = ink.createImageData(w, h),
    v = image.data;
  const lut = Uint8ClampedArray.from({ length: 256 }, (_, i) => 255 * (i / 255) ** (1 / 2.2));
  for (let i = 0; i < w * h; i++) {
    const s = i * 4,
      d = (h * w - i - 1) * 4;
    v[d] = lut[pixels[s]];
    v[d + 1] = lut[pixels[s + 1]];
    v[d + 2] = lut[pixels[s + 2]];
    v[d + 3] = 255;
  }
  ink.putImageData(image, 0, 0);
  return c.toDataURL("image/jpeg", 0.98).split(",")[1];
}
