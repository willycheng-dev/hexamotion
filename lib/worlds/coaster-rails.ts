import {
  BufferAttribute,
  BufferGeometry,
  Color,
  MeshStandardMaterial,
  Vector3,
  type Group,
  type Material,
} from "three";
import { box, group, mesh, tube } from "./experience-art";
import { CoasterPath, gauge, type Ground } from "./coaster-path";

// Extra samples across the polished running band and at the paint edge.
const profile = [
  0,
  0.125,
  0.165,
  0.54,
  1.07,
  1.7,
  2.39,
  Math.PI,
  3.89,
  4.58,
  5.22,
  5.74,
  Math.PI * 2 - 0.165,
  Math.PI * 2 - 0.125,
];
const intervals = 784;
const pitch = (2 * Math.PI) / intervals;

export function railSweep(path: CoasterPath, side: -1 | 0 | 1) {
  const radial = side === 0 ? 10 : profile.length;
  const count = intervals * radial;
  const positions = new Float32Array(3 * count);
  const normals = new Float32Array(3 * count);
  const colors = new Float32Array(3 * count);
  const index = new Uint16Array(6 * count);
  const radius = side === 0 ? 0.184 : 0.107;
  const blue = new Color(0x15546b);
  const paint = new Color(0xe46125);
  const bright = new Color(0xc7c5b6);
  const normal = new Vector3(),
    rim = new Vector3();
  const col = new Color();
  for (let i = 0; i < intervals; i++) {
    const f = path.frame(i * pitch);
    const center = f.offset(gauge * 0.5 * side, side === 0 ? -0.404 : 0);
    for (let j = 0; j < radial; j++) {
      const k = radial * i + j;
      const a = side === 0 ? (j * Math.PI * 2) / radial : profile[j];
      const band = side !== 0 && Math.cos(a) > 0.99;
      normal.copy(f.normal).multiplyScalar(Math.cos(a)).addScaledVector(f.across, Math.sin(a));
      rim.copy(center).addScaledVector(normal, radius);
      rim.toArray(positions, 3 * k);
      normal.toArray(normals, 3 * k);
      col.copy(side === 0 ? blue : band ? bright : paint);
      const underside = Math.max(0, -Math.cos(a));
      col.multiplyScalar(1 - 0.37 * underside - (i % 2 === 0 ? 0.14 * underside : 0));
      col.toArray(colors, 3 * k);
      const next = i * radial + ((j + 1) % radial);
      const ahead = (k + radial) % count,
        across = (next + radial) % count;
      index.set([k, next, ahead, next, across, ahead], 6 * k);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

export function buildRails(
  parent: Group,
  path: CoasterPath,
  ground: Ground,
  steel: Material,
  zinc: Material,
  stone: Material,
) {
  const finish = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.263,
    metalness: 0.41,
  });
  for (const side of [-1, 0, 1] as const) mesh(parent, railSweep(path, side), finish);
  for (let i = 0; i < intervals; i += 2) {
    const a = i * pitch,
      f = path.frame(a);
    const mount = group(parent, ...f.center.toArray());
    mount.quaternion.copy(f.q);
    box(mount, steel, [1.76, 0.148, 0.146], [0, -0.173, 0]);
    box(mount, zinc, [0.26, 0.15, 0.108], [0, -0.26, 0]);
    if (i % 16 !== 0) continue;
    const head = f.offset(0, -0.475);
    const low = ground(head.x, head.z) - 0.3;
    const base = new Vector3(head.x, low, head.z);
    tube(parent, zinc, base.toArray(), head.toArray(), 0.204, 10);
    tube(parent, stone, base.toArray(), [base.x, low + 1.175, base.z], 0.486, 10, 0.394);
    for (const h of [low + 1.17, head.y - 0.35]) {
      tube(parent, steel, [base.x, h - 0.058, base.z], [base.x, h + 0.058, base.z], 0.259, 12);
    }
  }
}
