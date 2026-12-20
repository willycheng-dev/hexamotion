export type Parcel = [x: number, z: number, w: number, d: number, height: number];

const blocks: Parcel[] = [
  [-79, 10, 32, 34, 24],
  [-77, -34, 29, 32, 31],
  [-67, -72, 27, 24, 30],
  [4, -96, 39, 33, 28],
  [53, -52, 35, 30, 14],
  [92, -28, 22, 28, 31],
  [79, 29, 27, 18, 22],
  [48, -87, 29, 20, 46],
];

// Roads and setbacks are implicit in lot separations. A fixed seed keeps the
// same skyline when changing view, taking a still or reopening a film.
export function parcels(random: () => number) {
  const sites = blocks.map((p) => [...p] as Parcel);
  for (let attempt = 0; sites.length < blocks.length + 114 && attempt < 2000; attempt++) {
    const a = attempt * 2.399963,
      R = 111 + random() * 214;
    const x = Math.cos(a) * R,
      z = Math.sin(a) * R;
    const levels = 9 + Math.floor(random() * 15) + (attempt % 8 === 0 ? 17 : 0);
    const w = 15 + random() * 19,
      d = 17 + random() * 25;
    if (
      sites.some(
        ([u, v, b, c]) =>
          Math.abs(u - x) < (b + w) / 2 + 6.1 && Math.abs(v - z) < (c + d) / 2 + 6.1,
      )
    )
      continue;
    sites.push([x, z, w, d, levels * 3.32]);
  }
  return { near: sites.slice(0, blocks.length), far: sites.slice(blocks.length) };
}
