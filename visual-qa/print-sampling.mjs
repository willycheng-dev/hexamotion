// A high-density independent integration of the same frozen frame. Read all
// four channels from the displayed buffer and sum into float, avoiding the
// rounding involved in repeated 8-bit canvas composites. No simulation tick.
import { exposeStill, printPattern } from "../lib/print-lens.ts";

export function samplePrint({ shot, tier = 2, grid = 6 } = {}) {
  const rig = shot ? null : window.rig3;
  const { gl: renderer, world, app, lens, id } = shot ? window.frame : { gl: rig.renderer };
  const camera = shot ? (world.projection?.()?.camera ?? world.camera) : rig.camera;
  const source = renderer.domElement;
  if (rig) {
    rig.outputGate(608, 392);
    rig.camera.updateProjectionMatrix();
    rig.renderStill();
  }
  const w = source.width,
    h = source.height;
  const stamp = document.createElement("canvas");
  stamp.width = w;
  stamp.height = h;
  const pen = stamp.getContext("2d", { alpha: false, willReadFrequently: true });
  const prefs = { ...shot, tier, height: h, instant: true };
  if (shot) lens.prepareExposure(world, id, prefs);
  let calls = 0;
  const draw = () => {
    if (shot) lens.render(world, app.world, id, prefs, true);
    else rig.drawSensor();
    calls++;
  };
  function read(canvas) {
    pen.drawImage(canvas, 0, 0);
    return pen.getImageData(0, 0, w, h).data;
  }
  const m = camera.projectionMatrix.clone(),
    q = camera.projectionMatrixInverse.clone();
  try {
    // The driver can change rounding by a single 8-bit code even across
    // identical WebGL draws. Record a control with no exposure or lens shift.
    draw();
    const control = read(source);
    draw();
    const single = read(source);
    const five = read(exposeStill(camera, source, 2, draw));
    const three = read(exposeStill(camera, source, 1, draw));
    if (calls !== 10) throw Error("Unexpected exposure count " + calls);
    const same = () =>
      m.equals(camera.projectionMatrix) && q.equals(camera.projectionMatrixInverse);
    if (!same()) throw Error("Lens did not return to centre");
    let interrupted = false;
    try {
      exposeStill(camera, source, 2, () => {
        throw Error("abort exposure");
      });
    } catch (e) {
      if (e.message !== "abort exposure") throw e;
      interrupted = true;
    }
    if (!interrupted || !same()) throw Error("Camera changed after a failed exposure");
    const eco = read(exposeStill(camera, source, 0, draw));
    if (calls !== 11 || !same()) throw Error("Incorrect economy exposure");
    if (printPattern(2, 2700001).length !== 1 || printPattern(2, 2700000).length !== 5)
      throw Error("Oversize exposure budget changed");
    let mismatch = 0,
      maxChannelDelta = 0,
      totalDelta = 0,
      controlMismatch = 0,
      controlMax = 0;
    const total = new Float32Array(single.length);
    for (let j = 0; j < grid; j++)
      for (let i = 0; i < grid; i++) {
        const p = camera.projectionMatrix.copy(m);
        p.elements[8] += ((2 * (i + 0.5)) / grid - 1) / w;
        p.elements[9] += ((2 * (j + 0.5)) / grid - 1) / h;
        camera.projectionMatrixInverse.copy(p).invert();
        draw();
        const rgb = read(source);
        for (let n = 0; n < rgb.length; n++) total[n] += rgb[n];
      }
    for (let n = 0; n < single.length; n++)
      if (control[n] !== single[n]) {
        controlMismatch++;
        controlMax = Math.max(controlMax, Math.abs(control[n] - single[n]));
      }
    for (let n = 0; n < single.length; n++)
      if (eco[n] !== single[n]) {
        const delta = Math.abs(eco[n] - single[n]);
        maxChannelDelta = Math.max(maxChannelDelta, delta);
        totalDelta += delta;
        mismatch++;
      }
    const stats = (arr) => {
      let sum = 0,
        energy = 0,
        changed = 0;
      for (let i = 0; i < arr.length; i += 4)
        for (let j = i; j < i + 3; j++) {
          const e = arr[j] - total[j] / (grid * grid);
          sum += e;
          energy += e * e;
          if (Math.abs(e) > 8) changed++;
        }
      return { rms: Math.sqrt(energy / (w * h * 3)), bias: sum / (w * h * 3), changed };
    };
    const check = {
      w,
      h,
      grid,
      controlMismatch,
      controlMax,
      mismatch,
      maxChannelDelta,
      meanChannelDelta: totalDelta / (3 * w * h),
      single: stats(single),
      three: stats(three),
      five: stats(five),
    };
    const error = renderer.getContext().getError();
    if (error) throw Error("Post-print WebGL error " + error);
    // No channel may change by more than a single 8-bit code, even when
    // the average error is very low. Reject sparse jumps and a tonal shift.
    if (
      !Number.isFinite(check.five.rms) ||
      check.five.rms > 0.7 * check.single.rms + 0.45 ||
      !Number.isFinite(check.three.rms) ||
      check.three.rms > 0.89 * check.single.rms + 0.45 ||
      Math.abs(check.five.bias) > 0.85 ||
      maxChannelDelta > 1 ||
      check.meanChannelDelta > 0.0015 ||
      controlMax > 1 ||
      controlMismatch > 3 * w * h * 0.0015
    )
      throw Error("Print fidelity outside limits " + JSON.stringify(check));
    return check;
  } finally {
    camera.projectionMatrix.copy(m);
    camera.projectionMatrixInverse.copy(q);
    if (rig) {
      rig.outputGate();
      rig.renderStill();
    }
  }
}
