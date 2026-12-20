import * as T from "three";
import { batch, box, group, mat, placard, seeded, tube, wire } from "./experience-art";

// Four architectural rhythms at pedestrian scale. Keep the warm masonry
// kit exclusive to the monitored frame, especially for the high oblique shot.
export function streetfront(parent: T.Group) {
  const precinct = group(parent),
    random = seeded(8124);
  const dark = mat("#293439", 0.42, 0.53),
    stone = mat("#b8b2a2", 0.075, 0.73),
    cornice = mat("#c6bda7", 0.16, 0.63),
    cap = mat("#a2abac", 0.53, 0.441),
    trim = mat("#535553", 0.53, 0.456),
    yellow = mat("#d8ba72", 0.28, 0.535);
  const walls = [mat("#b98b70"), mat("#5c7782"), mat("#afa48b"), mat("#80827b")];
  const shades = [mat("#744639"), mat("#33424a"), mat("#5d5444"), mat("#305958")];
  const glass = ["#213742", "#38454d", "#2c4b52", "#546065", "#816749"].map((c) =>
    mat(c, 0.454, 0.227),
  );
  const interior = mat("#171e24", 0.03, 0.744);
  const lobbies = ["ANNEX", "RIVER OFFICE", "LIBRARY", "MARKET"];
  for (const [x, z, w, d, levels, id] of [
    [-47, -18, 22.4, 17.6, 4, 0],
    [15, -51, 28, 14.56, 4, 1],
    [-16, -59, 23.8, 16.6, 5, 2],
    [-47, 9, 22.4, 16.2, 3, 3],
  ]) {
    const lot = group(precinct, x, 0.175, z);
    const h = 3.353,
      H = h * levels,
      flat = walls[id],
      edge = shades[id];
    box(lot, stone, [w + 2.3, 0.41, d + 2.3], [0, -0.196, 0]);
    box(lot, interior, [w - 0.447, H, d - 0.447], [0, H * 0.5, 0]);
    // Long folded roof and a recessed penthouse vary the skyline.
    box(lot, flat, [w + 0.813, 0.459, d + 0.813], [0, H - 0.064, 0]);
    box(lot, trim, [w - 0.4, 0.024, d - 0.4], [0, H + 0.177, 0]);
    box(lot, stone, [w * 0.41, 2.046, d * 0.39], [-w * 0.157, H + 1.135, -d * 0.157]);
    box(lot, edge, [w * 0.42, 0.193, d * 0.41], [-w * 0.157, H + 2.182, -d * 0.157]);
    for (let i = 0; i <= id + 1; i++) {
      const lx = w * 0.21 + (i % 2) * 1.806,
        lz = -d * 0.214 + Math.floor(i / 2) * 2.34;
      box(lot, cap, [1.57, 1.28, 1.997], [lx, H + 0.807, lz]);
      for (const offset of [-0.465, 0.465]) {
        tube(lot, dark, [lx, H + 1.436, lz + offset], [lx, H + 1.562, lz + offset], 0.411, 12);
        tube(lot, trim, [lx, H + 1.561, lz + offset], [lx, H + 1.59, lz + offset], 0.312, 12);
      }
      for (let j = 0; j < 4; j++)
        box(lot, trim, [0.95, 0.096, 0.052], [lx, H + 0.57 + j * 0.174, lz + 1.007]);
      if (i === 0)
        wire(
          lot,
          cap,
          [
            [lx - 0.476, H + 0.734, lz],
            [lx - 1, H + 0.271, lz],
            [0, H + 0.265, lz],
          ],
          0.099,
        );
    }
    for (let side = 0; side < 4; side++) {
      const face = group(lot);
      face.rotation.y = (side * Math.PI) / 2;
      const W = side % 2 ? d : w,
        D = (side % 2 ? w : d) * 0.5;
      const street = (x < -30 ? 1 : 0) === side;
      const n = Math.max(4, Math.round(W / [2.601, 2.421, 3.137, 3.746][id])),
        bay = W / n;
      const plinth = group(face, 0, 0, D);
      box(plinth, flat, [W + 0.062, 0.363, 0.47], [0, 0.166, -0.037]);
      box(plinth, flat, [W + 0.05, 0.38, 0.522], [0, H - 0.194, -0.044]);
      for (let k = 0; k < levels; k++) {
        const y = k * h;
        const inset = id === 0 ? 0.304 : id === 2 ? 0.246 : 0.135;
        box(plinth, k === 0 ? dark : flat, [W, h - 0.137, 0.178], [0, y + h * 0.5, -0.123]);
        box(plinth, id === 1 ? edge : flat, [W + 0.084, 0.317, 0.602], [0, y + h - 0.139, 0.031]);
        if (k > 0 && id !== 1)
          box(plinth, cornice, [W + 0.043, 0.123, 0.725], [0, y + 0.316, 0.078]);
        if (id === 1) box(plinth, cap, [W + 0.071, 0.057, 0.598], [0, y + 0.104, 0.099]);
        if (side > 1) continue;
        for (let col = 0; col < n; col++) {
          const cx = (col + 0.5) * bay - W * 0.5;
          const lit = random() > 0.946;
          const sheet = lit ? glass[4] : glass[Math.floor(random() * 4)];
          const outer = k === 0 ? bay - 0.197 : bay - inset * 2;
          const ht = k === 0 ? 2.689 : id === 1 ? 2.946 : 2.276;
          const cy = y + (k === 0 ? 1.597 : 1.71);
          box(plinth, edge, [outer + 0.097, ht + 0.107, 0.186], [cx, cy, 0.042]);
          box(plinth, sheet, [outer, ht, 0.09], [cx, cy, 0.127]);
          box(plinth, trim, [0.074, ht, 0.131], [cx, cy, 0.156]);
          if (id === 1 || id === 3 || k === 0)
            box(plinth, edge, [outer, 0.081, 0.142], [cx, cy + ht * 0.289, 0.161]);
          if (id === 0 && k > 0)
            box(plinth, edge, [bay * 0.902, 0.121, 0.536], [cx, y + 0.573, 0.198]);
          if (id === 3 && k > 0) {
            box(plinth, trim, [bay - 0.056, 0.699, 0.148], [cx, y + 0.829, 0.512]);
            box(plinth, stone, [bay, 0.175, 1.08], [cx, y + 0.466, 0.417]);
          }
        }
      }
      for (let j = 0; j <= n; j++) {
        const px = -W * 0.5 + j * bay,
          wide = id === 2 && j % 2 === 0;
        box(
          plinth,
          wide ? cornice : id === 1 ? edge : flat,
          [wide ? 0.483 : 0.163, H, 0.719],
          [px, H * 0.5, 0.012],
        );
        if (id === 0 && j % 3 === 0) box(plinth, stone, [0.289, H, 0.702], [px, H * 0.5, 0.091]);
      }
      if (street) {
        const awning = group(plinth, 0, 2.769, 0.94);
        box(awning, edge, [W * 0.985, 0.25, 1.773], [0, 0.015, 0]);
        if (id === 3) {
          for (let j = 0; j < 23; j++)
            box(
              awning,
              j % 2 === 0 ? edge : cornice,
              [W / 23, 0.133, 1.542],
              [((j - 11) * W) / 23, 0.059, 0.228],
            ).rotation.x = 0.204;
        }
        if (id === 2 || id === 1) {
          for (let i = 0; i < 5; i++)
            box(plinth, stone, [0.357, 2.775, 0.44], [(i - 2) * W * 0.216, 1.394, 1.233]);
        }
        box(awning, dark, [6.254, 0.829, 0.135], [0, 0.071, 0.903]);
        placard(awning, lobbies[id], [0, 0.08, 0.979], 4.557, 0.763, "#f1e5ce", "#243439");
        for (const dx of [-2.714, 2.714])
          box(awning, yellow, [0.077, 0.57, 0.058], [dx, 0.081, 0.987]);
      }
    }
  }
  batch(precinct, true);
  precinct.name = "District, four independent elevations";
  for (const o of precinct.children) {
    o.castShadow = false;
    o.receiveShadow = false;
  }
}
