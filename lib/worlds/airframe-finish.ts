import * as T from "three";
import { paneCount } from "./airframe-shell";
import { tex, seeded } from "./experience-art";
import type { FoilKind } from "./airfoil";

/** Chordwise inspection panels and fasteners. The same UVs follow the
 * actual moving metal. No camera-facing markings on the flying surfaces. */
export function wingFinish(kind: FoilKind) {
  const small = kind === "elevator",
    rand = seeded(2176);
  const skin = tex(
    (c, w, h) => {
      c.scale(w / 1024, h / 2048);
      c.fillStyle = "#d4d9dc";
      c.fillRect(0, 0, 1024, 2048);
      const panel = (x: number, y: number, sx: number, sy: number, r = 9) => {
        c.beginPath();
        c.roundRect(x, y, sx, sy, r);
        c.lineWidth = 1.9;
        c.strokeStyle = "rgba(50,63,72,.61)";
        c.stroke();
        c.fillStyle = "rgba(89,99,109," + (0.038 + rand() * 0.09) + ")";
        c.fill();
      };
      const line = (x: number, y: number, u: number, v: number, width: number, ink: string) => {
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(u, v);
        c.lineWidth = width;
        c.strokeStyle = ink;
        c.stroke();
      };
      const stud = (x: number, y: number, r: number) => {
        c.fillStyle = "rgba(222,230,231,.88)";
        c.beginPath();
        c.arc(x + 0.85, y + 1, r, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "rgba(64,75,87,.64)";
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      };
      const n = small ? 8 : 17;
      const seam = small ? 668 : 744;
      const dark = "#536370";
      for (let i = 0; i < n; i++) {
        const y = (i * 2048) / n,
          end = ((i + 1) * 2048) / n;
        c.fillStyle = "rgba(54,65,71," + (0.025 + rand() * 0.052) + ")";
        c.fillRect(80, y, 416, end - y);
        line(73, y, 547, y, 1.25, "#92a0ac");
        for (let j = 90; j < 544; j += 11) stud(j, y + 3.9, 0.795);
        if (i % 2 === 1 && i < n - 2) {
          panel(349, y + 22, 41, 24, 6);
          stud(357, y + 34, 2.1);
          stud(382, y + 34, 2.1);
        }
      }
      line(71, 0, 71, 2048, 5, "#858f95");
      line(76, 0, 76, 2048, 1.8, "#faffff");
      for (const x of [86, 94, 476, 495, 514]) {
        for (let y = 0; y < 2048; y += 9) stud(x, y, 1.22);
      }
      const stripe = c.createLinearGradient(0, 0, 76, 0);
      for (const [p, ink] of [
        [0, "#858f96"],
        [0.24, "#a1aeb4"],
        [0.8, "#c3cace"],
        [1, "#93a4ab"],
      ] as const)
        stripe.addColorStop(p, ink);
      c.fillStyle = stripe;
      c.fillRect(0, 0, 71, 2048);
      for (let i = 0; i < 9; i++) {
        const y = (i * 2048) / 9;
        line(0, y, 74, y, 3.1, dark);
        for (let x = 4; x < 69; x += 11) stud(x, y + 6, 1.5);
      }
      const panels = small ? 4 : 8;
      for (let i = 0; i < panels; i++) {
        const y = (i * 2048) / panels,
          span = 2048 / panels;
        panel(532, y + 2, seam - 535, span - 6, 4);
        line(528, y, 1024, y, 2.85, dark);
        for (const x of [540, seam - 17]) {
          for (let k = y + 14; k < y + span - 5; k += 13) stud(x, k, 1.72);
        }
        if (i < 3 && small) continue;
        for (const x of [563, 702]) panel(x, y + 14, small ? 19 : 12, 31, 3);
        line(781, y, 782, y + span, 1.7, "#8d9ba3");
      }
      line(529, 0, 529, 2048, 4.3, "#65717b");
      if (!small) {
        line(744, 848, 744, 2048, 4.7, dark);
        line(518, 1097, 1021, 1097, 4.21, dark);
        for (let i = 0; i < 6; i++) {
          const y = 887 + i * 194;
          c.save();
          c.translate(582, y);
          c.rotate(Math.PI / 2);
          c.fillStyle = "#63707b";
          c.font = "bold 16px Arial";
          c.fillText("NO STEP", 0, 0);
          c.fillRect(0, 7, 73, 1.61);
          c.restore();
        }
        c.fillStyle = "#435262";
        c.fillRect(206, 1549, 224, 6);
        c.fillRect(206, 1554, 6, 326);
        c.fillRect(424, 1554, 6, 326);
        c.beginPath();
        c.moveTo(245, 1634);
        c.lineTo(318, 1568);
        c.lineTo(391, 1634);
        c.lineTo(344, 1634);
        c.lineTo(344, 1712);
        c.lineTo(292, 1712);
        c.lineTo(292, 1634);
        c.fill();
        for (let i = 0; i < 4; i++) {
          const y = 201 + i * 405;
          const l = 14;
          c.fillStyle = "#c37531";
          c.fillRect(128, y, l, 5);
          panel(133, y + 18, 24, 61, 8);
          stud(145, y + 29, 2.2);
          stud(145, y + 68, 2.2);
        }
      }
    },
    small ? 512 : 1024,
    small ? 736 : 1536,
  );
  skin.name = small ? "HX-306 · empennage" : "HX-306 · stressed skin";
  const mat = new T.MeshStandardMaterial({
    map: skin,
    bumpMap: skin,
    bumpScale: 0.0018,
    roughness: 0.304,
    metalness: 0.243,
    side: T.DoubleSide,
  });
  return mat;
}

/** Cabin transmission and the passenger shades share a UV index on the
 * recessed units. Emission traces the rail of ceiling lights at sunset. */
export function cabinGlass() {
  const shutter = [7, 22, 11, 12, 14, 81, 11, 42];
  const paint = (light: boolean) =>
    tex(
      (c) => {
        for (let i = 0; i < paneCount; i++) {
          c.save();
          c.translate(i * 128, 0);
          c.beginPath();
          c.rect(0, 0, 128, 160);
          c.clip();
          const y = shutter[i];
          const cabin = c.createLinearGradient(0, 0, 0, 160);
          if (light) {
            cabin.addColorStop(0, "#867765");
            cabin.addColorStop(0.3, "#e0c281");
            cabin.addColorStop(0.54, "#9e6441");
            cabin.addColorStop(0.75, "#503732");
            cabin.addColorStop(1, "#0d1013");
          } else {
            cabin.addColorStop(0, "#698392");
            cabin.addColorStop(0.66, "#233744");
            cabin.addColorStop(1, "#101920");
          }
          c.fillStyle = cabin;
          c.fillRect(0, 0, 128, 160);
          c.fillStyle = light ? "#fff1d6" : "#76858a";
          c.fillRect(0, 41, 128, 5);
          for (const x of [-16, 47, 108]) {
            c.fillStyle = light ? "#262021" : "#1f2a31";
            c.beginPath();
            c.roundRect(x + ((i * 3) % 28), 98 + (i % 3) * 6, 46, 85, 12);
            c.fill();
          }
          c.fillStyle = light ? "#352721" : "#c6cdce";
          c.fillRect(0, 0, 128, y);
          c.fillStyle = light ? "#725b45" : "#74888a";
          c.fillRect(0, y, 128, 6);
          c.fillStyle = light ? "#423631" : "#42565c";
          c.fillRect(49, y, 30, 3);
          const edge = c.createRadialGradient(64, 80, 28, 64, 80, 81);
          edge.addColorStop(0, "#02091200");
          edge.addColorStop(0.69, "#02091120");
          edge.addColorStop(1, "#020611bb");
          c.fillStyle = edge;
          c.fillRect(0, 0, 128, 160);
          c.restore();
        }
      },
      128 * paneCount,
      160,
    );
  const material = new T.MeshStandardMaterial({
    map: paint(false),
    metalness: 0.284,
    roughness: 0.145,
    emissive: 0xffbe80,
    emissiveMap: paint(true),
    emissiveIntensity: 0.038,
    side: T.DoubleSide,
  });
  material.name = "HX-306 · cabin glazing";
  return material;
}
