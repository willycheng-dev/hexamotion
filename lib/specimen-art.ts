import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { isSphere, type SphereKind, type TestBody } from "./test-bodies";

const tau = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;
function sheet(draw: (c: Ctx, w: number, h: number) => void, w = 768, h = 384) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d")!;
  draw(c, w, h);
  const t = new T.CanvasTexture(el);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = T.RepeatWrapping;
  return t;
}
function ink(c: Ctx, text: string, x: number, y: number, size: number, color: string) {
  c.font = "bold " + size + "px Arial,sans-serif";
  c.fillStyle = color;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, x, y);
}
function lacquer(kind: SphereKind) {
  return sheet((c, w, h) => {
    const rubber = kind === "rubber",
      steel = kind === "steel";
    const ground = steel ? "#c7d4de" : rubber ? "#ef5324" : "#fff2d0";
    c.fillStyle = ground;
    c.fillRect(0, 0, w, h);
    c.fillStyle = steel ? "#536777" : rubber ? "#7e240f" : "#9e9172";
    c.fillRect(0, h / 2 - 1, w, 2);
    if (rubber) {
      for (let j = 0; j < 40; j++) {
        const count = Math.max(6, Math.round(80 * Math.sin((Math.PI * (j + 0.5)) / 40)));
        for (let i = 0; i < count; i++) {
          const x = (w * (i + 0.5 * (j % 2))) / count,
            y = (h * (j + 0.5)) / 40;
          c.beginPath();
          c.ellipse(x, y, (0.293 * w) / count, (0.282 * h) / 40, 0, 0, tau);
          c.fillStyle = "#6c180927";
          c.fill();
          c.beginPath();
          c.ellipse(x, y, (0.293 * w) / count, (0.291 * h) / 40, 0, 0, Math.PI);
          c.strokeStyle = "#ffba8b6e";
          c.lineWidth = 0.91;
          c.stroke();
        }
      }
    }
    const stripe = steel ? "#4b6170" : rubber ? "#28222a" : "#118f82";
    for (const s of [-1, 1]) {
      c.fillStyle = stripe;
      c.fillRect(0, h / 2 + s * 12 - 6, w, 12);
      c.fillRect(0, h / 2 + s * 22 - 1, w, 2);
    }
    for (const x of [w * 0.25, w * 0.75]) {
      const y = h * 0.306;
      const pigment = steel ? "#344b58" : rubber ? "#441e17" : "#233743";
      ink(c, rubber ? "HX  /  R" : steel ? "HX  /  S" : "HX  /  40+", x, y, 24, pigment);
      ink(c, rubber ? "REBOUND" : steel ? "260 g" : "TABLE TENNIS", x, y + 19, 10, pigment);
      c.fillStyle = stripe;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.arc(x + (i - 1) * 14, y - 23, 4, 0, tau);
        c.fill();
      }
      c.beginPath();
      c.arc(x, h * 0.71, 14, 0, tau);
      c.fill();
      c.beginPath();
      c.arc(x, h * 0.71, 22, 0, tau);
      c.lineWidth = 3;
      c.strokeStyle = pigment;
      c.stroke();
    }
  });
}
/** The annual rings are sampled on the solid, including both poles.
 * The seam closes at 2π. A cut block uses the same wood stock. */
function grain(block = false) {
  return sheet((c, w, h) => {
    const p = c.createImageData(w, h);
    let seed = 913;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const u = (i / w) * tau,
          v = (j / h - 0.5) * Math.PI;
        const x = block ? i / w - 0.5 : Math.cos(u) * Math.cos(v);
        const y = block ? j / h - 0.5 : Math.sin(v),
          z = block ? 0.3 : Math.sin(u) * Math.cos(v);
        const v0 = y + 0.087 * Math.sin(x * 3.648 + z) + 0.032 * Math.cos(6.5 * z - y * 8.72);
        const ring = Math.hypot(v0 + 0.23, z + 0.8 + 0.1 * Math.sin(1.74 * x));
        const bands = Math.sin(
          85 * ring + 2.44 * Math.sin(21 * ring) + Math.cos(37 * ring) + 0.08 * Math.sin(53 * x),
        );
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const latewood = 68 * Math.pow(0.5 + 0.5 * bands, 6);
        const value =
          11 * bands +
          15 * Math.cos(ring * 11) -
          latewood +
          9 * Math.sin(513 * v0 + 4 * x) +
          (seed / 2147483648) * 13;
        const k = (i + j * w) * 4;
        p.data[k] = 186 + value;
        p.data[k + 1] = 105 + value * 0.773;
        p.data[k + 2] = 48 + value * 0.47;
        p.data[k + 3] = 255;
      }
    c.putImageData(p, 0, 0);
    if (!block) {
      for (const x of [w * 0.25, w * 0.75]) {
        c.strokeStyle = "#552818";
        c.lineWidth = 3;
        c.beginPath();
        c.arc(x, h / 2, 42, 0, tau);
        c.stroke();
        ink(c, "HX", x, h * 0.485, 32, "#4d2111");
        ink(c, "22  g", x, h * 0.55, 13, "#4d2111");
      }
    } else ink(c, "HX   120", w * 0.5, h * 0.5, 72, "#462115");
  });
}
function grip() {
  const t = sheet((c, w, h) => {
    c.fillStyle = "#bcbcbc";
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 40; j++) {
      const count = Math.max(6, Math.round(80 * Math.sin((Math.PI * (j + 0.5)) / 40)));
      for (let i = 0; i < count; i++) {
        const x = (w * (i + 0.5 * (j % 2))) / count,
          y = (h * (j + 0.5)) / 40;
        const r = c.createRadialGradient(x, y, 0.2, x, y, 5);
        r.addColorStop(0, "#4c4c4c");
        r.addColorStop(0.63, "#878787");
        r.addColorStop(0.97, "#bcbcbc");
        c.fillStyle = r;
        c.beginPath();
        c.ellipse(x, y, (0.375 * w) / count, (0.375 * h) / 40, 0, 0, tau);
        c.fill();
      }
    }
  });
  t.colorSpace = T.NoColorSpace;
  return t;
}
function band(body: T.Object3D, r: number, y: number, thick: number, m: T.Material) {
  const edge = new T.Mesh(new T.TorusGeometry(r, thick, 6, 42), m);
  edge.position.y = y;
  edge.rotation.x = 0;
  body.add(edge);
}
function makeOrb(kind: SphereKind) {
  const steel = kind === "steel",
    rubber = kind === "rubber",
    wood = kind === "wood",
    glass = kind === "glass";
  const material = glass
    ? new T.MeshPhysicalMaterial({
        color: 0x8fddfb,
        metalness: 0.018,
        roughness: 0.087,
        ior: 1.49,
        transmission: 0.925,
        clearcoat: 0.91,
        clearcoatRoughness: 0.061,
        thickness: 0.025,
        attenuationColor: new T.Color(0x1ea9ac),
        attenuationDistance: 0.033,
        envMapIntensity: 1.322,
      })
    : new T.MeshPhysicalMaterial({
        map: wood ? grain() : lacquer(kind),
        metalness: steel ? 0.965 : 0.01,
        roughness: steel ? 0.176 : wood ? 0.424 : rubber ? 0.591 : 0.33,
        envMapIntensity: steel ? 1.457 : 1,
        clearcoat: wood ? 0.445 : steel ? 0.32 : rubber ? 0.023 : 0.12,
        clearcoatRoughness: 0.226,
        bumpMap: rubber ? grip() : null,
        bumpScale: rubber ? 0.003 : 0,
      });
  const orb = new T.Mesh(new T.SphereGeometry(0.02, 56, 38).rotateX(Math.PI / 2), material);
  if (glass) {
    // Three twisted ribbons and trapped bubbles inside the refractive shell.
    const ribbon = new T.BufferGeometry();
    const pos: number[] = [],
      idx: number[] = [];
    for (let i = 0; i <= 40; i++) {
      const z = i / 20 - 1,
        h = z * 0.01884,
        r = 0.0135 * Math.sqrt(Math.max(0.0001, 1 - z * z)),
        a = z * 2.17;
      for (const u of [0, 0.44, 1])
        pos.push(u * r * Math.cos(a + 0.46 * u), h, u * r * Math.sin(a + 0.46 * u));
      if (i)
        for (let j = 0; j < 2; j++) {
          const q = i * 3 + j;
          idx.push(q - 3, q - 2, q, q - 2, q + 1, q);
        }
    }
    ribbon.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    ribbon.setIndex(idx);
    ribbon.computeVertexNormals();
    for (const [j, c] of [0x27eadf, 0xedfcf5, 0x097aae].entries()) {
      const leaf = new T.Mesh(
        ribbon,
        new T.MeshPhysicalMaterial({
          color: c,
          side: T.DoubleSide,
          roughness: 0.236,
          clearcoat: 0.9,
        }),
      );
      leaf.rotation.y = (j * tau) / 3;
      orb.add(leaf);
    }
    const dot = new T.SphereGeometry(1, 10, 7),
      air = new T.MeshStandardMaterial({ color: 0xb3ebf7, roughness: 0.11, metalness: 0.68 });
    for (let i = 0; i < 11; i++) {
      const b = new T.Mesh(dot, air),
        t = i * 0.781;
      b.scale.setScalar(0.00023 + 0.00047 * (0.5 + 0.5 * Math.sin(t * 4.82)));
      b.position.set(0.013 * Math.cos(t), -0.011 + i * 0.00208, 0.013 * Math.sin(t));
      orb.add(b);
    }
  } else if (!wood) {
    const ring = new T.MeshStandardMaterial({
      color: rubber ? 0x451813 : steel ? 0x718598 : 0xdbceb8,
      metalness: steel ? 0.887 : 0.065,
      roughness: 0.36,
    });
    band(orb, 0.019964, 0, rubber ? 0.000138 : 0.000081, ring);
  }
  return orb;
}
function makeOther(kind: TestBody) {
  if (kind === "cylinder") {
    const wall = new T.MeshStandardMaterial({ color: 0x486576, metalness: 0.847, roughness: 0.29 });
    const c = new T.Mesh(
      new T.CylinderGeometry(0.025, 0.025, 0.075, 54).rotateX(Math.PI / 2),
      wall,
    );
    const dark = new T.MeshStandardMaterial({ color: 0x102029, metalness: 0.54, roughness: 0.39 });
    for (const j of [-1, 1])
      for (const z of [0.0245, 0.028, 0.032]) {
        const t = new T.Mesh(new T.TorusGeometry(0.02448, 0.00064, 6, 46), dark);
        t.position.z = j * z;
        c.add(t);
      }
    return c;
  }
  const weight = kind === "weight";
  const block = new T.Mesh(
    new RoundedBoxGeometry(0.065, 0.065, 0.065, 3, 0.0032),
    weight
      ? new T.MeshStandardMaterial({ color: 0x374854, metalness: 0.79, roughness: 0.377 })
      : new T.MeshStandardMaterial({ map: grain(true), roughness: 0.548, metalness: 0.01 }),
  );
  if (weight) {
    const label = new T.Mesh(
      new T.PlaneGeometry(0.049, 0.017),
      new T.MeshStandardMaterial({
        map: sheet(
          (c, w, h) => {
            c.fillStyle = "#e89636";
            c.fillRect(0, 0, w, h);
            ink(c, "10 kg", w / 2, h / 2, 74, "#101924");
          },
          384,
          128,
        ),
      }),
    );
    label.position.z = 0.03255;
    block.add(label);
  }
  return block;
}
/** Prototypes own GPU resources. Resetting a simulation can reuse an id
 * with a different material, so cache by type, never solely by id. */
export class SpecimenArt {
  private cache = new Map<TestBody, T.Mesh>();
  piece(kind: TestBody) {
    let fx = this.cache.get(kind);
    if (!fx) {
      fx = isSphere(kind) ? makeOrb(kind) : makeOther(kind);
      fx.userData.kind = kind;
      fx.castShadow = fx.receiveShadow = true;
      this.cache.set(kind, fx);
    }
    return fx.clone();
  }
  dispose() {
    const free = new Set<{ dispose: () => void }>();
    for (const m of this.cache.values())
      m.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        free.add(o.geometry);
        free.add(o.material);
        for (const v of Object.values(o.material)) if (v instanceof T.Texture) free.add(v);
      });
    free.forEach((x) => x.dispose());
    this.cache.clear();
  }
}
