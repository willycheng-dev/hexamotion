import * as T from "three";
import { seeded, tex } from "./experience-art";

// The mountain background can use whole-tree impostors. Beside the track,
// overlapping whorls of individual boughs reveal branches, not a cross of
// vertical cards, as the rider banks above and passes below a crown.
export function spruceAtlas() {
  return tex(
    (c, w, h) => {
      const n = seeded(5372);
      const path = (x: number, y: number, r: number, v: number, weight: number, color: string) => {
        c.lineWidth = weight;
        c.strokeStyle = color;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(r, v);
        c.stroke();
      };
      const root = 0.46 * w;
      path(root, 0, root, h * 0.924, 6.7, "#654839");
      const dark = ["#091f1a", "#143b28", "#234e39", "#43623b"];
      const medium = ["#194232", "#2f563c", "#395b36", "#4b6934"];
      const light = ["#496c3c", "#62814a", "#789054", "#a2a75a"];
      for (let layer = 0; layer < 3; layer++) {
        const base = layer === 0 ? dark : medium,
          tip = layer === 0 ? medium : light;
        for (let i = 0; i < 75; i++) {
          const y = (0.055 + n() * 0.835) * h;
          const side = i % 2 ? 1 : -1;
          const r =
            side * (0.48 + n() * 0.5) * Math.min(w * 0.41, y * 0.511) * (1 - 0.82 * (y / h) ** 4);
          const d = Math.max(18, Math.min((h - y) * 0.65, Math.abs(r) * (0.65 + 0.63 * n())));
          const lightness = n() * 0.9 + (side === 1 ? 0.1 : 0);
          path(root, y, root + r, y + d, 1.88, "#293f24");
          for (let j = 0; j < 39; j++) {
            const a = n(),
              x0 = root + r * a,
              y0 = y + d * a;
            const len = (0.44 + 0.56 * Math.sin(a * Math.PI)) * (0.7 + n() * 0.66);
            const dx = side * (n() - 0.354) * 39 * len;
            const dy = (n() - 0.136) * 61 * len;
            const v = Math.min(3, Math.floor(1.6 * lightness + 1.43 * a + n()));
            path(x0, y0, x0 + dx, y0 + dy, 3.03, base[v]);
            for (let k = 0; k < 9; k++) {
              const u = n(),
                x = x0 + u * dx,
                y = y0 + dy * u;
              path(
                x,
                y,
                x + (n() - 0.498) * 20,
                y + 3 + n() * 14,
                1.38,
                n() * 0.84 + 0.36 * a + 0.19 * layer > 1.086 ? tip[v] : base[v],
              );
            }
          }
        }
      }
      // Separate opaque strip on the right for trunk geometry.
      const bark = c.createLinearGradient(0.92 * w, 0, 0.92 * w, h);
      bark.addColorStop(0, "#39251c");
      bark.addColorStop(0.71, "#584233");
      bark.addColorStop(1, "#352724");
      c.fillStyle = bark;
      c.fillRect(0.914 * w, 0, w * 0.086, h);
      for (let i = 0; i < 61; i++) {
        const x = w * (0.923 + n() * 0.073),
          y = n() * h;
        path(x, y, x + 0.6, y + 11 + n() * 219, n() * 2 + 0.9, n() > 0.53 ? "#493223" : "#654536");
      }
    },
    384,
    512,
  );
}

export function spruce(seed: number) {
  const n = seeded(seed);
  const p: number[] = [],
    uv: number[] = [],
    col: number[] = [];
  function vertex(x: number, y: number, z: number, u: number, v: number, light: number) {
    p.push(x, y, z);
    uv.push(u, v);
    col.push(light, light, light);
  }
  const trunk = (a: number, y: number) => {
    const r = 0.042 * (1 - y);
    vertex(
      r * Math.cos(a),
      y,
      r * Math.sin(a),
      0.958 + 0.019 * Math.cos(a),
      y * 0.94 + 0.078,
      0.82,
    );
  };
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3,
      b = a + Math.PI / 3;
    trunk(a, -0.07);
    trunk(a, 0.857);
    trunk(b, 0.857);
    trunk(a, -0.07);
    trunk(b, 0.857);
    trunk(b, -0.07);
  }
  for (let i = 0; i < 10; i++) {
    const t = i / 10;
    const boughs = i === 0 ? 5 : 6 + (i % 3);
    const spin = n() * Math.PI;
    const h = 1 - 0.702 * t;
    const width = (0.056 + 0.462 * t ** 0.738) * (0.911 + 0.175 * n());
    for (let j = 0; j < boughs; j++) {
      const a = spin + (2 * Math.PI * j) / boughs;
      const weight = 0.644 + n() * 0.56;
      const r = width * (1.27 - 0.884 * t * 0.203) * weight;
      const y = h - 0.094 - 0.072 * weight - 0.053 * t;
      const delta = (4.86 + 0.874 * n()) / boughs;
      const shade = 0.76 + 0.438 * n() + 0.157 * (1 - t);
      vertex(0, h + 0.011, 0, 0.46, 0.999, 0.46 * shade);
      vertex(
        r * Math.cos(a + delta),
        y + 0.057 * n(),
        r * Math.sin(a + delta),
        0.883,
        0.009,
        shade,
      );
      vertex(
        r * Math.cos(a - delta),
        y + 0.054 * n(),
        r * Math.sin(a - delta),
        0.012,
        0.009,
        1.135 * shade,
      );
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function granite() {
  // Tileable mineral streaks at three scales, in the UVs of the talus.
  return tex(
    (c, w, h) => {
      const rng = seeded(314);
      const surface = c.createImageData(w, h);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const x = (i / w) * 2 * Math.PI,
            y = (j / h) * 2 * Math.PI;
          const seam =
            y * 17 + x * 3 + Math.sin(y * 9 - x * 4) * 2 + Math.sin(x * 8 + y * 15) * 0.46;
          const dark = Math.max(0, Math.cos(seam) - 0.563) * 73;
          const grain = Math.cos(x * 6 - y * 11) * 8 + Math.sin(y * 7 + x * 3) * 18;
          const s = 188 + (rng() - 0.5) * 104 + grain - dark;
          const o = 4 * (i + j * w);
          surface.data.set([s + 6, s + 4, s + 1, 255], o);
        }
      c.putImageData(surface, 0, 0);
    },
    128,
    128,
  );
}

export function crag(near: boolean) {
  const g = new T.IcosahedronGeometry(1, near ? 1 : 0);
  const attr = g.getAttribute("position");
  const attrNormal = g.getAttribute("normal");
  const colors = new Float32Array(attr.count * 3);
  for (let i = 0; i < attr.count; i++) {
    const x = attr.getX(i),
      y = attr.getY(i),
      z = attr.getZ(i);
    const r =
      1 +
      0.131 * Math.sin(9.089 * x + 11.712 * y - 3.164 * z) +
      0.105 * Math.cos(x * 2.76 - y * 2.89 + z * 3.46);
    const cap = 0.737 + x * 0.221 - z * 0.091;
    attr.setXYZ(i, x * r, Math.min(y * r, cap), z * r);
    const l = 0.51 + 0.481 * T.MathUtils.smoothstep(y, -0.85, 0.516);
    colors[i * 3] = l * (1 - y * 0.043);
    colors[i * 3 + 1] = l;
    colors[i * 3 + 2] = l * (1 + y * 0.071);
  }
  g.setAttribute("color", new T.BufferAttribute(colors, 3));
  const spherical = attrNormal.clone();
  g.computeVertexNormals();
  const v = new T.Vector3(),
    b = new T.Vector3();
  for (let i = 0; i < attr.count; i++) {
    v.fromBufferAttribute(attrNormal, i)
      .lerp(b.fromBufferAttribute(spherical, i), 0.432)
      .normalize();
    attrNormal.setXYZ(i, ...v.toArray());
  }
  return g;
}
