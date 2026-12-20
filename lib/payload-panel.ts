import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { VisualState } from "./scene";
import { DEG } from "./kinematics";

// Each instrument gets a single small atlas. Track simulation time so that
// pause, reverse seeking and exporting the same frame give the same values.
type Paint = CanvasRenderingContext2D;
const teal = "#6ae8ce",
  orange = "#ff994f",
  white = "#e4f6ff",
  navy = "#071118";
function type(g: Paint, s: string, x: number, y: number, size: number, color = white) {
  g.font = "bold " + size + "px monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(s, x, y);
}
function scale(g: Paint, start: number, n: number, low: number, high: number) {
  g.lineWidth = 3;
  g.strokeStyle = white;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = start + (Math.PI * i) / n;
    const r = i % 3 ? low + 6 : low;
    g.moveTo(r * Math.cos(a), r * Math.sin(a));
    g.lineTo(high * Math.cos(a), high * Math.sin(a));
  }
  g.stroke();
}
function display(n: number, digits = 1) {
  const value = n.toFixed(digits);
  return Number(value) === 0 ? (0).toFixed(digits) : value;
}
function level(g: Paint, s: VisualState) {
  const pitch = s.pose[4],
    angle = s.pose[3];
  g.save();
  g.translate(160, 100);
  g.save();
  g.rotate(-angle);
  g.translate(0, pitch * 236);
  g.fillStyle = "#224563";
  g.fillRect(-280, -240, 560, 240);
  g.fillStyle = "#5b3a26";
  g.fillRect(-280, 0, 560, 240);
  g.fillStyle = white;
  g.fillRect(-220, -1.5, 440, 3);
  for (let i = -4; i <= 4; i++)
    if (i !== 0) {
      const r = i % 2 ? 20 : 38;
      g.fillRect(-r, i * 20 - 1, 2 * r, 2);
    }
  g.restore();
  scale(g, Math.PI, 18, 69, 85);
  g.fillStyle = orange;
  g.fillRect(-100, -2.4, 69, 4.8);
  g.fillRect(31, -2.4, 69, 4.8);
  g.fillRect(-3, -5, 6, 10);
  g.fillStyle = navy;
  g.fillRect(-59, 54, 118, 39);
  type(g, display(angle / DEG) + "°", 0, 74, 32, teal);
  g.restore();
}
function dial(g: Paint, caption: string, radians: number) {
  const value = radians / DEG;
  g.save();
  g.translate(160, 138);
  scale(g, Math.PI, 18, 96, 114);
  g.fillStyle = orange;
  g.rotate(clampUnit(value / 15) * Math.PI * 0.485);
  g.beginPath();
  g.moveTo(-8, 3);
  g.lineTo(0, -92);
  g.lineTo(8, 3);
  g.fill();
  g.restore();
  type(g, caption, 160, 15, 22, teal);
  type(g, display(value) + "°", 160, 164, 41);
}
function clampUnit(x: number) {
  return T.MathUtils.clamp(x, -1, 1);
}
function legs(g: Paint, s: VisualState) {
  for (const [i, l] of s.actuators.entries()) {
    const mm = Math.round(l.length * 1000),
      y = 12 + i * 31;
    type(g, "A" + (i + 1), 27, y + 10, 24, teal);
    g.fillStyle = "#273b43";
    g.fillRect(53, y + 1, 174, 17);
    g.fillStyle = teal;
    const { minLength, maxLength } = s.geometry;
    g.fillRect(
      53,
      y + 1,
      174 * T.MathUtils.clamp((l.length - minLength) / (maxLength - minLength), 0, 1),
      17,
    );
    type(g, String(mm), 272, y + 11, 29);
  }
}
function slide(g: Paint, x: number) {
  g.fillStyle = white;
  g.fillRect(15, 73, 482, 2);
  for (let i = -8; i <= 8; i++) {
    const h = i % 2 === 0 ? 20 : 10;
    g.fillRect(254 + i * 30, 73 - h, 3, h);
  }
  g.fillStyle = teal;
  g.fillRect(251 + clampUnit(x / 0.04) * 240, 42, 10, 40);
  type(g, "X    " + display(1000 * x, 2) + " mm", 256, 22, 38, white);
}
function tile(
  width: number,
  height: number,
  x: number,
  y: number,
  z: number,
  pitch: number,
  back: boolean,
  index: number,
  count: number,
) {
  const geo = new T.PlaneGeometry(width, height);
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + index) / count);
  if (back) geo.rotateZ(Math.PI);
  return geo.rotateX(pitch).translate(x, y, z);
}

export function mountPanel(id: string, group: T.Group) {
  if (id !== "rail" && id !== "camera" && id !== "vibration") return;
  const rail = id === "rail",
    sweep = id === "vibration";
  const face = document.createElement("canvas");
  face.width = rail ? 960 : sweep ? 512 : 320;
  face.height = sweep ? 90 : 200;
  const g = face.getContext("2d", { alpha: false });
  if (!g) return;
  const map = new T.CanvasTexture(face);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  let geometry: T.BufferGeometry;
  if (rail) {
    const a = -0.59;
    const sub = Array.from({ length: 3 }, (_, j) =>
      tile(
        0.037,
        0.025,
        0.044 - 0.046 * j,
        -0.121 - 0.01122 * Math.sin(a),
        0.107 + 0.01122 * Math.cos(a),
        a,
        true,
        j,
        3,
      ),
    );
    geometry = mergeGeometries(sub)!;
    sub.forEach((part) => part.dispose());
  } else if (sweep) {
    const sub = [
      tile(0.079, 0.014, 0, -0.03765, 0.104, Math.PI / 2, false, 0, 1),
      tile(0.079, 0.014, 0, 0.03765, 0.104, -Math.PI / 2, true, 0, 1),
    ];
    geometry = mergeGeometries(sub)!;
    sub.forEach((part) => part.dispose());
  } else geometry = tile(0.058, 0.037, -0.011, 0.03142, 0.066, -Math.PI / 2, true, 0, 1);
  const glass = new T.MeshStandardMaterial({
    map,
    metalness: 0.04,
    roughness: 0.48,
    emissive: "#f5ffff",
    emissiveMap: map,
    emissiveIntensity: 0.57,
  });
  const panel = new T.Mesh(geometry, glass);
  panel.name = "Deck sensor display";
  (sweep ? group.getObjectByName("moving-specimen")! : group).add(panel);
  let frame: number | undefined;
  return (s: VisualState, near: boolean) => {
    const step = Math.floor((s.time ?? 0) * (near ? 24 : 5));
    if (frame === step) return;
    frame = step;
    g.fillStyle = navy;
    g.fillRect(0, 0, face.width, face.height);
    if (sweep) slide(g, s.specimenDisplacement ?? 0);
    else if (rail) {
      dial(g, "ROLL", s.pose[3]);
      g.save();
      g.translate(320, 0);
      g.beginPath();
      g.rect(0, 0, 320, 200);
      g.clip();
      level(g, s);
      g.restore();
      g.save();
      g.translate(640, 0);
      legs(g, s);
      g.restore();
    } else level(g, s);
    map.needsUpdate = true;
  };
}
