import * as T from "three";
import { instrumentTexture } from "./experience-art";
import { onTape } from "./measure-feed";
import type { WorldFrame } from "./types";

type Trace = { t: number; x: number; y: number };
type Feed = { seq: Trace[] };

/** The inspection reticle follows the barrel, including deck tilt and
 * compensation. Its plane faces the observer. The polar plot is in image
 * pixels, independent of the magnification chosen for this 3D shot. */
export function gimbalPlot(camera: T.Group, feeds: Feed[]) {
  // Centre and lip measured on the outward rim of Camera_01_lens_body,
  // after cropping the strap and normalising the body to 0.78 units.
  const anchor = new T.Group();
  anchor.name = "OIS · sensor inspector";
  anchor.position.set(0.09923, 0.3346, 0.44666);
  camera.add(anchor);
  anchor.visible = false;
  const glass = instrumentTexture(576, 576);
  const c = glass.ink;
  const reticle = new T.Mesh(
    new T.PlaneGeometry(0.724, 0.724),
    new T.MeshBasicMaterial({
      map: glass,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  reticle.name = "OIS · measured image paths";
  reticle.position.z = 0.764;
  reticle.renderOrder = 7;
  anchor.add(reticle);
  const edge = new T.Mesh(
    new T.RingGeometry(0.255, 0.262, 96),
    new T.MeshBasicMaterial({
      color: 0x65f7c6,
      transparent: true,
      opacity: 0.77,
      depthWrite: false,
    }),
  );
  edge.position.z = 0.0012;
  anchor.add(edge);
  const beam = new T.LineSegments(
    new T.BufferGeometry().setFromPoints([
      new T.Vector3(0, 0, 0.002),
      new T.Vector3(0, 0, 0.762),
      new T.Vector3(0, 0.254, 0.002),
      new T.Vector3(0, 0, 0.762),
      new T.Vector3(0, -0.254, 0.002),
      new T.Vector3(0, 0, 0.762),
    ]),
    new T.LineBasicMaterial({
      color: 0x70e5dc,
      transparent: true,
      opacity: 0.69,
      depthWrite: false,
    }),
  );
  anchor.add(beam);
  const orientation = new T.Quaternion();
  const colors = ["#ffb565", "#6affa9"];
  function polar(t: number) {
    c.clearRect(0, 0, 576, 576);
    c.save();
    c.translate(288, 288);
    const circle = (x: number, y: number, r: number) => {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
    };
    const grad = c.createRadialGradient(0, 0, 0, 0, 0, 274);
    grad.addColorStop(0, "rgba(6,21,34,.84)");
    grad.addColorStop(1, "rgba(8,25,35,.97)");
    circle(0, 0, 277);
    c.fillStyle = grad;
    c.fill();
    c.strokeStyle = "#8aafbb";
    c.lineWidth = 3;
    c.stroke();
    c.save();
    c.lineWidth = 2;
    for (let i = 0; i < 80; i++) {
      c.rotate(Math.PI / 40);
      c.beginPath();
      c.moveTo(0, 270);
      c.lineTo(0, i % 5 ? 264 : 253);
      c.stroke();
    }
    c.restore();
    c.strokeStyle = "#527381";
    c.lineWidth = 2;
    for (const r of [51, 102, 153]) {
      circle(0, 0, r);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(-209, 0);
    c.lineTo(209, 0);
    c.moveTo(0, -162);
    c.lineTo(0, 162);
    c.stroke();
    c.font = "bold 27px Consolas";
    c.fillStyle = "#b5cdd4";
    c.textAlign = "center";
    c.fillText("30 px", 200, -13);
    c.fillText("1.45 s", 0, 234);
    c.lineJoin = "round";
    c.lineCap = "round";
    feeds.forEach(({ seq }, i) => {
      const current = seq.at(-1);
      if (!current) return;
      const x = i ? 89 : -89,
        color = colors[i];
      c.font = "bold 36px Consolas";
      c.fillStyle = color;
      c.fillText(i ? "OIS" : "RAW", x, -179);
      c.font = "bold 40px Consolas";
      c.fillText(Math.hypot(current.x, current.y).toFixed(1), x, 201);
      // 153 plot pixels for 30 sensor pixels. The pole
      // orientation matches the two captured feeds (Y increases upwards).
      const u = (p: Trace) => p.x * 5.1,
        v = (p: Trace) => -p.y * 5.1;
      c.save();
      circle(0, 0, 172);
      c.clip();
      c.strokeStyle = color;
      c.lineWidth = 5;
      for (let k = 0; k < seq.length; k += 14) {
        const a = seq[k];
        c.globalAlpha = Math.max(0.19, 1 - (t - a.t) * 0.56);
        c.beginPath();
        c.moveTo(u(a), v(a));
        for (let n = k + 1; n <= k + 14 && n < seq.length; n++) c.lineTo(u(seq[n]), v(seq[n]));
        c.stroke();
      }
      c.restore();
      circle(u(current), v(current), i ? 9 : 12);
      c.fillStyle = color;
      c.fill();
      c.strokeStyle = "#0e1a26";
      c.lineWidth = 2.8;
      c.stroke();
    });
    c.restore();
    glass.publish();
  }
  let last = -1;
  return (s: WorldFrame, view: T.PerspectiveCamera, visible: boolean, overhead: number) => {
    anchor.visible = visible;
    if (!visible) return;
    reticle.position.set(-0.137 * overhead, -0.432 * overhead, 0.764 + 0.14 * overhead);
    reticle.scale.setScalar(1 + 0.175 * overhead);
    const legs = beam.geometry.attributes.position;
    for (const i of [1, 3, 5])
      legs.setXYZ(i, reticle.position.x, reticle.position.y, reticle.position.z);
    legs.needsUpdate = true;
    anchor.getWorldQuaternion(orientation);
    reticle.quaternion.copy(orientation.invert()).multiply(view.quaternion);
    if (onTape(s) || s.t < last || s.t - last >= 1 / 30 - 1e-6) {
      last = onTape(s) ? -1 : s.t;
      polar(s.t);
    }
  };
}
