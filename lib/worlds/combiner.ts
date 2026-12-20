import * as T from "three";
import { box, group, mat, tube, batch, mesh, instrumentTexture } from "./experience-art";
import type { WorldFrame } from "./types";

/** Pilot-eye ray intersection with a given elevation above the world
 * horizon. Up is already in the moving airframe's local coordinates. */
export function altitudeLine(up: T.Vector3, forward: number, z: number, degrees: number) {
  const horizontal = Math.hypot(forward, z);
  const flat = (up.x * forward + up.z * z) / horizontal;
  const ratio = Math.sin((degrees * Math.PI) / 180) / Math.hypot(flat, up.y);
  return horizontal * Math.tan(Math.asin(T.MathUtils.clamp(ratio, -1, 1)) - Math.atan2(flat, up.y));
}

export const pilot: [number, number, number] = [-0.19, 0.191, -0.085];

/** Transparent flight director on an overhead-mounted glass combiner.
 * The projection and flight-deck camera use one pilot position. */
export function flightCombiner(cabin: T.Group) {
  const depth = 0.862,
    glassWidth = 0.478,
    glassHeight = 0.309;
  const x = pilot[0] + depth;
  const fixed = group(cabin, x, pilot[1], pilot[2]);
  const graphite = mat(0x232c36, 0.27, 0.496),
    metal = mat(0x7c8b94, 0.651, 0.39),
    edge = mat(0x495762, 0.447, 0.42);
  box(fixed, graphite, [0.028, 0.024, glassWidth], [0, 0.161, 0], 0.008);
  box(fixed, edge, [0.009, 0.004, glassWidth - 0.025], [-0.014, 0.168, 0], 0.001);
  for (const s of [-1, 1]) {
    const z = 0.193 * s;
    tube(fixed, metal, [0.003, 0.158, z], [-0.065, 0.223, z], 0.011, 12);
    box(fixed, graphite, [0.041, 0.033, 0.041], [-0.061, 0.199, z], 0.007);
    tube(fixed, graphite, [0, 0.16, z - 0.027], [0, 0.16, z + 0.027], 0.019, 16);
    tube(fixed, metal, [-0.001, 0.16, z - 0.022], [-0.001, 0.16, z - 0.011], 0.0195, 16);
    tube(fixed, metal, [-0.017, 0.16, z], [-0.022, 0.16, z], 0.005, 6);
  }
  batch(fixed, true);
  const panel = instrumentTexture(624, 348);
  const ctx = panel.ink;
  const optical = new T.MeshBasicMaterial({
    map: panel,
    transparent: true,
    depthWrite: true,
    alphaTest: 0.02,
    side: T.FrontSide,
  });
  optical.name = "HX-306 · optical director";
  const screen = mesh(fixed, new T.PlaneGeometry(glassWidth, glassHeight), optical);
  screen.name = "HX-306 · windshield";
  screen.rotation.y = -Math.PI / 2;
  screen.renderOrder = 125;
  const up = new T.Vector3(),
    back = new T.Quaternion();
  const cx = 312,
    cy = 174;
  const dark = "#082e32",
    ink = "#9bffcd";
  function trace(color: string, w: number) {
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = dark;
    ctx.lineWidth = w + 4;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  const label = (text: string, z: number, y: number, size: number) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold " + size + "px Consolas,monospace";
    ctx.lineWidth = 6;
    ctx.strokeStyle = dark;
    ctx.strokeText(text, z, y);
    ctx.fillStyle = ink;
    ctx.fillText(text, z, y);
  };
  const slope = (u: number, line: number) =>
    cy - (348 * altitudeLine(up, depth, ((u - cx) * glassWidth) / 624, line)) / glassHeight;
  const scale = 180 / Math.PI;
  return (f: WorldFrame, altitude: number, dusk: boolean, tiny: boolean) => {
    up.set(0, 1, 0).applyQuaternion(back.copy(cabin.quaternion).invert());
    ctx.clearRect(0, 0, 624, 348);
    const haze = ctx.createLinearGradient(0, 0, 0, 348);
    haze.addColorStop(0, dusk ? "#0f353a4c" : "#08353656");
    haze.addColorStop(0.82, dusk ? "#22777627" : "#0050543c");
    haze.addColorStop(1, "#409ea24c");
    ctx.beginPath();
    ctx.roundRect(4, 0, 616, 341, [10, 10, 37, 37]);
    ctx.fillStyle = haze;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#46b1a9a3";
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.rect(17, 16, 590, 321);
    ctx.clip();
    for (const line of [-10, -5, 0, 5, 10]) {
      if (tiny && line !== 0) continue;
      for (const side of [-1, 1]) {
        const extent = line === 0 ? (tiny ? 208 : 161) : 107;
        const middle = slope(cx + side * extent * 0.63, line);
        if (line !== 0) {
          const alpha =
            T.MathUtils.smoothstep(middle, 35, 67) * (1 - T.MathUtils.smoothstep(middle, 258, 314));
          if (alpha < 0.001) continue;
          ctx.globalAlpha = alpha;
        } else ctx.globalAlpha = 1;
        if (line < 0) ctx.setLineDash([16, 11]);
        else ctx.setLineDash([]);
        ctx.beginPath();
        const start = tiny ? 52 : 38;
        for (let dx = start; dx <= extent; dx++) {
          const u = cx + side * dx;
          const y = tiny ? cy - Math.tan(f.roll) * side * dx : slope(u, line);
          if (dx === start) ctx.moveTo(u, y);
          else ctx.lineTo(u, y);
        }
        if (line !== 0) {
          const u = cx + side * extent;
          ctx.lineTo(u, slope(u, line) + Math.sign(line) * 13);
        }
        trace(ink, tiny ? 10 : line === 0 ? 5.1 : 4.1);
        ctx.setLineDash([]);
        const left = cx + side * (extent + 26),
          ty = slope(left, line);
        if (line !== 0 && ty > 75 && ty < 273) label(String(Math.abs(line)), left, ty, 25);
      }
    }
    ctx.restore();
    // The central reticle stays fixed to the aircraft, distinct from
    // the outside horizon. Keep digital callouts clear of the ladder.
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.moveTo(cx - 14, cy);
    ctx.lineTo(cx - 32, cy);
    ctx.moveTo(cx + 14, cy);
    ctx.lineTo(cx + 32, cy);
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx, cy - 27);
    trace("#ffe8a5", tiny ? 8 : 4);
    if (tiny) {
      const value = Number((f.roll * scale).toFixed(1));
      ctx.fillStyle = "rgba(4,29,34,.68)";
      ctx.beginPath();
      ctx.roundRect(178, 259, 268, 76, 14);
      ctx.fill();
      label((value > 0 ? "+" : "") + value.toFixed(1) + "°", cx, 301, 64);
      panel.publish();
      return;
    }
    ctx.fillStyle = "rgba(4,29,34,.63)";
    for (const l of [11, 484]) {
      ctx.beginPath();
      ctx.roundRect(l, 146, 129, 56, 9);
      ctx.fill();
      ctx.strokeStyle = "#95ffe79c";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    label(String(Math.round(f.speed / 0.514444)), 76, 176, 41);
    label(String(Math.round(altitude / 0.3048)), 548, 176, 38);
    label("KT", 76, 120, 25);
    label("FT", 548, 120, 25);
    ctx.fillStyle = "rgba(4,33,40,.58)";
    ctx.beginPath();
    ctx.roundRect(239, 9, 146, 41, 8);
    ctx.fill();
    const heading = Math.round(f.heading * scale + 52.2),
      hdg = ((heading % 360) + 360) % 360;
    label(String(hdg).padStart(3, "0") + "°", cx, 29, 29);
    const roll = Number((f.roll * scale).toFixed(1));
    ctx.fillStyle = "rgba(4,33,40,.62)";
    ctx.beginPath();
    ctx.roundRect(229, 283, 166, 52, 8);
    ctx.fill();
    label((roll > 0 ? "+" : "") + roll.toFixed(1) + "°", cx, 312, 39);
    panel.publish();
  };
}
