import { onTape } from "./measure-feed";
import * as T from "three";
import {
  batch,
  box,
  glow,
  group,
  mat,
  mesh,
  ring,
  seeded,
  instrumentTexture,
  tube,
  wire,
} from "./experience-art";
import type { WorldFrame } from "./types";
import { glowStamp, halo } from "./shot";

export const primaryFocus = 2.78;
const axis = new T.Vector3(0, 1, 0);
const f = new T.Vector3(0, primaryFocus, 0);
const ray = new T.Vector3();
export function focusSegment(m: T.Mesh) {
  const toFocus = ray.subVectors(f, m.position).normalize();
  m.quaternion.setFromUnitVectors(axis, toFocus.add(axis).normalize());
}
/** Chief ray per segment. The primary normals bisect the incident beam and
 * the vector to the common astronomical focus. The secondary sends the
 * chief rays back to the measured paraxial spot, using the same scale as
 * the bench rather than claiming a full diffraction simulation. */
export function opticalPath(scope: T.Group, secondary: T.Group, tiles: T.Mesh[]) {
  const v = new Float32Array(tiles.length * 18),
    color = new Float32Array(v.length);
  const g = new T.BufferGeometry();
  const p = new T.BufferAttribute(v, 3);
  p.setUsage(T.DynamicDrawUsage);
  g.setAttribute("position", p);
  const c = [0x5199ff, 0x73eaff, 0x56cdff, 0x60cadd, 0xffab51, 0xffb33d].map((n) => new T.Color(n));
  for (let i = 0; i < 6 * tiles.length; i++) c[i % 6].toArray(color, 3 * i);
  g.setAttribute("color", new T.BufferAttribute(color, 3));
  const lines = new T.LineSegments(
    g,
    new T.LineBasicMaterial({
      transparent: true,
      opacity: 0.48,
      vertexColors: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scope.add(lines);
  lines.renderOrder = 2;
  lines.frustumCulled = false;
  const line = new T.Ray(),
    plane = new T.Plane(),
    normal = new T.Vector3(),
    point = new T.Vector3(),
    bounce = new T.Vector3();
  const stamp = glowStamp();
  const core = halo(secondary, stamp, 0xffb76b, [0, -0.187, 0], 0.618, 1.33);
  const spot = halo(scope, stamp, 0xff973d, [0, 0.182, 0], 0.455, 1.83);
  const stations = tiles.map((tile) =>
    halo(scope, stamp, 0x859cff, tile.position.toArray(), 0.356),
  );
  const nav = new T.PointLight(0x00b4ff, 0.18, 3.9);
  nav.position.set(0.13, 0.712, 0.11);
  scope.add(nav);
  return {
    update(state: WorldFrame, enabled: boolean) {
      lines.visible = core.visible = enabled;
      nav.intensity = enabled ? 0.427 : 0.087;
      spot.position.set(state.planeX * 0.008, 0.191, state.planeY * 0.008);
      normal.copy(axis).applyQuaternion(secondary.quaternion);
      point.copy(secondary.position).addScaledVector(normal, -0.183);
      plane.setFromNormalAndCoplanarPoint(normal, point);
      for (const [i, tile] of tiles.entries()) {
        const star = stations[i];
        star.visible = enabled;
        if (!enabled) continue;
        const source = tile.position;
        line.origin.copy(source);
        line.origin.y += 0.029;
        line.direction.copy(f).sub(line.origin).normalize();
        line.intersectPlane(plane, bounce);
        const j = i * 6;
        p.setXYZ(j, source.x, 3.547, source.z);
        p.setXYZ(j + 1, ...line.origin.toArray());
        p.setXYZ(j + 2, ...line.origin.toArray());
        p.setXYZ(j + 3, ...bounce.toArray());
        p.setXYZ(j + 4, ...bounce.toArray());
        p.setXYZ(j + 5, ...spot.position.toArray());
        star.position.copy(line.origin);
        star.material.opacity =
          0.31 + 0.364 * Math.pow(0.5 + 0.5 * Math.cos(state.t * 2.64 + i * 0.28), 6);
      }
      p.needsUpdate = enabled;
    },
    dispose() {
      stamp.dispose();
    },
  };
}

export function observatoryFittings(
  scope: T.Group,
  assembly: T.Group,
  scene: T.Scene,
  secondary: T.Group,
  dome: T.Group,
) {
  const head = group(secondary);
  const pedestal = group(assembly);
  const reel = group(scope);
  const details = group(dome);
  const brass = mat(0xbe8e54, 0.758, 0.241),
    oxide = mat(0x25303b, 0.41, 0.294);
  const black = mat(0x0d151e, 0.327, 0.514),
    iron = mat(0x8e9ca4, 0.87, 0.25),
    orange = mat(0xec6234, 0.32, 0.411),
    power = glow(0xff3a1e, 2.1);
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const r = 0.308 + j * 0.033;
      ring(pedestal, iron, r, 0.009, "x", [sign * 1.462, 2.3, 0]);
    }
    tube(pedestal, black, [sign * 1.465, 2.3, 0], [sign * 1.536, 2.3, 0], 0.206, 40);
    tube(pedestal, brass, [sign * 1.534, 2.3, 0], [sign * 1.555, 2.3, 0], 0.148, 40);
    tube(pedestal, oxide, [sign * 1.552, 2.3, 0], [sign * 1.576, 2.3, 0], 0.136, 40);
    ring(pedestal, iron, 0.117, 0.007, "x", [sign * 1.574, 2.3, 0]);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        y = 2.3 + 0.276 * Math.cos(a),
        z = 0.276 * Math.sin(a);
      tube(pedestal, brass, [1.471 * sign, y, z], [1.493 * sign, y, z], 0.021, 6);
      tube(pedestal, oxide, [1.493 * sign, y, z], [1.494 * sign, y, z], 0.009, 6);
    }
    for (let i = 0; i < 3; i++) {
      const z = i * 0.051;
      wire(
        pedestal,
        i === 1 ? orange : black,
        [
          [1.372 * sign, 2.154, 0.266 + z],
          [1.51 * sign, 1.983, 0.451 + z],
          [1.429 * sign, 1.478, 0.532 + z],
          [1.341 * sign, 0.816, 0.831 + z],
          [1.206 * sign, 0.668, 0.654 + z],
        ],
        0.022,
      );
    }
    for (let j = 0; j < 6; j++) {
      box(
        pedestal,
        oxide,
        [0.041, 0.078, 0.312],
        [1.046 * sign, 0.842, 0.635 - j * 0.083],
      ).rotation.z = Math.PI * 0.48;
    }
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    box(
      pedestal,
      i % 4 ? iron : brass,
      [0.013, i % 4 ? 0.048 : 0.106, 0.027],
      [1.486 * Math.cos(a), 0.455, 1.486 * Math.sin(a)],
    ).rotation.y = -a;
    if (i % 3 === 0) {
      const r = 1.254;
      box(
        reel,
        oxide,
        [0.055, 0.115, 0.042],
        [r * Math.cos(a), -0.063, r * Math.sin(a)],
      ).rotation.y = -a;
      tube(
        reel,
        brass,
        [1.259 * Math.cos(a), -0.089, 1.259 * Math.sin(a)],
        [1.281 * Math.cos(a), -0.089, 1.281 * Math.sin(a)],
        0.018,
        8,
      );
      box(details, iron, [0.025, 1.055, 0.026], [1.497 * Math.cos(a), 0.652, 1.497 * Math.sin(a)]);
    }
  }
  for (const r of [0.294, 0.281, 0.252]) ring(head, iron, r, 0.008, "y", [0, r * 0.29, 0]);
  ring(head, brass, 0.23, 0.008, "y", [0, -0.174, 0]);
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6,
      x = Math.cos(a),
      z = Math.sin(a);
    tube(head, brass, [x * 0.261, 0.094, z * 0.261], [x * 0.261, 0.127, z * 0.261], 0.014, 6);
    box(head, iron, [0.031, 0.063, 0.031], [x * 0.293, 0.032, z * 0.293]).rotation.y = -a;
  }
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i + 0.19,
      x = Math.cos(a),
      z = Math.sin(a);
    tube(reel, oxide, [x * 0.851, 2.205, z * 0.851], [x * 0.851, 2.515, z * 0.851], 0.064, 14);
    for (const y of [2.249, 2.413, 2.491])
      tube(reel, brass, [x * 0.851, y, z * 0.851], [x * 0.851, y + 0.019, z * 0.851], 0.072, 12);
    for (const sign of [-1, 1]) {
      const b = a + (Math.PI / 4) * sign;
      const first = new T.Vector3(1.18 * x, 0.041, 1.18 * z),
        end = new T.Vector3(0.85 * Math.cos(b), 2.45, 0.85 * Math.sin(b));
      const n = first.clone().lerp(end, 0.889),
        m = first.clone().lerp(end, 0.922);
      tube(reel, iron, n.toArray(), m.toArray(), 0.055, 14);
    }
  }
  for (let i = 0; i < 5; i++)
    ring(details, i % 2 === 0 ? iron : oxide, 1.54, 0.012, "y", [0, 1.092 + i * 0.044, 0]);
  for (const x of [-2.62, 2.6]) {
    tube(pedestal, black, [x, 0.023, -1.49], [x, 0.526, -1.49], 0.062, 14);
    tube(pedestal, power, [x, 0.526, -1.49], [x, 0.581, -1.49], 0.072, 14);
  }
  for (const g of [reel, pedestal, head, details]) batch(g);
  const stamp = glowStamp();
  for (const pos of [
    [-2.62, 0.51, 1],
    [-2.62, 0.51, -1],
    [2.6, 0.55, -1.49],
    [-2.62, 0.55, -1.49],
  ] as const) {
    const lamp = new T.PointLight(0xff3813, 0.9, 2.96);
    lamp.position.fromArray(pos);
    scene.add(lamp);
    halo(scene, stamp, 0xff5028, [...pos], 0.846, 1.62);
  }
  const key = new T.DirectionalLight(0xaedaff, 0.9);
  key.position.set(-4.25, 3.9, -5.34);
  scene.add(key);
  return {
    dispose() {
      stamp.dispose();
    },
  };
}

/** False-color centroid monitor with fixed plate scale and a drifting field. */
export function starPlate(station: T.Group) {
  const random = seeded(38271);
  const dots = Array.from({ length: 384 }, () => [
    random() * 840 - 420,
    random() * 565 - 282,
    random(),
  ]);
  const map = instrumentTexture(768, 512);
  const c = map.ink;
  const field = mesh(
    station,
    new T.PlaneGeometry(1.377, 0.926),
    new T.MeshBasicMaterial({ map }),
    0,
    1.382,
    0.098,
  );
  field.castShadow = false;
  let last = -1,
    diagnose = false;
  return {
    update(s: WorldFrame, diagnostic: boolean) {
      if (!onTape(s) && Math.abs(last - s.t) < 0.034 && diagnose === diagnostic) return;
      last = onTape(s) ? -1 : s.t;
      diagnose = diagnostic;
      c.fillStyle = "#041420";
      c.fillRect(0, 0, 768, 512);
      const x = 384 + s.planeX * 8.81,
        y = 256 - s.planeY * 8.81;
      for (const [i, j, r] of dots) {
        c.fillStyle = "rgba(161,204,255," + (0.14 + r * 0.61) + ")";
        c.fillRect(x + i, y + j, 1 + r * r * 1.53, 1 + r * r * 1.53);
      }
      const g = c.createRadialGradient(x, y, 0, x, y, 54);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.053, "#ffecbd");
      g.addColorStop(0.126, "#efad51");
      g.addColorStop(0.414, "rgba(246,112,29,.25)");
      g.addColorStop(1, "rgba(238,115,7,0)");
      c.fillStyle = g;
      c.fillRect(x - 55, y - 55, 110, 110);
      c.strokeStyle = "#2e657a";
      c.lineWidth = 1.72;
      function circle(a: number, b: number, d: number) {
        c.beginPath();
        c.arc(a, b, d, 0, 2 * Math.PI);
        c.stroke();
      }
      for (const r of [44, 88, 132, 176]) circle(384, 256, r);
      c.fillStyle = "#437987";
      c.fillRect(384, 49, 1, 425);
      c.fillRect(78, 256, 612, 1.3);
      if (diagnostic) {
        c.strokeStyle = "#ffcb79";
        c.lineWidth = 2.15;
        circle(x, y, 22);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(384, 256);
        c.stroke();
        c.fillStyle = "#ffe5ac";
        c.font = "23px Consolas";
        c.fillText("X  " + s.planeX.toFixed(2), 38, 83);
        c.fillText("Y  " + s.planeY.toFixed(2), 38, 112);
      }
      c.strokeStyle = "#7affd7";
      c.lineWidth = 2.5;
      circle(384, 256, 8.81);
      c.fillStyle = "#d3f4f7";
      c.textAlign = "left";
      c.font = "bold 25px Consolas";
      c.fillText("M2   /   FOCAL PLANE", 34, 43);
      c.font = "bold 34px Consolas";
      c.fillStyle = s.metric < 1 ? "#70ffb0" : "#ffb95e";
      c.fillText(s.metric.toFixed(2) + " mm", 531, 473);
      map.publish();
    },
  };
}
