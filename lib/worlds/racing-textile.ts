import * as T from "three";

// One unwrapped print for both hands. The two bands on this atlas match
// millimetre stations on the cuff and the back of the glove. The small
// white swatch is for the plain dyed sections (piping, fingers and suit).
export const printSize = 768;
export type RacingPrint = "cuff" | "palm";
export function printRow(which: RacingPrint, y: number) {
  return which === "cuff" ? 16 + (287 - y) * 2.56 : 450 + (22 - y) * 2.49;
}

export function glovePrint() {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const N = printSize;
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext("2d")!;
  const white = "#e6e9e5",
    iron = "#222a33",
    dark = "#11161f",
    signal = "#ff4c21";
  ctx.fillStyle = iron;
  ctx.fillRect(0, 0, N, N);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  function stroke(path: string, color: string, size: number) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.stroke(new Path2D(path));
  }
  function patch(path: string, color: string) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  }
  function seam(path: string, thread = "#647281") {
    stroke(path, "#0b111a", 4.6);
    ctx.setLineDash([5.6, 5.9]);
    stroke(path, thread, 2);
    ctx.setLineDash([]);
  }
  // All the way around the arm. Two rows of parallel lock stitching
  // follow each raised seam and the edge of the hook-and-loop strap.
  function band(lo: number, hi: number, color: string) {
    const top = printRow("cuff", hi);
    ctx.fillStyle = color;
    ctx.fillRect(0, top, N, printRow("cuff", lo) - top);
  }
  band(128, 146, dark);
  band(133, 135, signal);
  band(138, 141, white);
  band(194, 229, dark);
  band(202, 225, "#b52616");
  band(209, 223, signal);
  band(224, 228, white);
  band(229, 287, "#222e39");
  for (const y of [148, 194, 206, 232, 271, 274]) {
    const top = printRow("cuff", y);
    seam("M-4 " + top + "h784", y === 206 ? "#ff9167" : "#4d5e65");
  }
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate((0.5 + i) * 192, 0);
    const flap = "M-82 244 V306 Q-82 320 -57 320 H57 Q82 320 82 306 V244Z";
    patch(flap, "#171e28");
    seam("M-78 245 V304 Q-78 316 -55 316 H55 Q78 316 78 304 V245");
    patch("M-59 290 -3 256 H41 L-15 290Z", signal);
    patch("M-35 302 36 260 H54 L-17 302Z", white);
    patch("M-63 125 -39 110 V61 H39 V110 L63 125 79 120 V57 L57 32 H-57 L-79 57 V120Z", "#141b24");
    seam("M-54 119 L-79 106 V56 L-57 36 H57 L79 56 V106 L54 119");
    stroke("M-46 87 -18 62 H34 L6 87Z", "#101924", 8);
    patch("M-45 90 -16 62 H33 L4 90Z", white);
    patch("M-26 103 16 62 H46 L4 103Z", signal);
    for (let row = 0; row < 2; row++) {
      for (let x = -3; x <= 3; x++) {
        ctx.beginPath();
        ctx.arc(x * 17, 123 + row * 13, 3.3, 0, Math.PI * 2);
        ctx.fillStyle = "#0b121c";
        ctx.fill();
      }
    }
    ctx.restore();
  }
  // A single, non-repeating patch rolls over the knuckles. The palm is
  // dark suede. The two pale double seams follow the outer finger pads.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 436, N, 322);
  ctx.clip();
  ctx.fillStyle = "#10141a";
  ctx.fillRect(0, 436, N, 332);
  for (const x of [0, N]) {
    ctx.save();
    ctx.translate(x, 0);
    patch("M-190 437 H254 L282 541 223 650 191 740 H-158Z", "#293646");
    patch("M-142 499 V432 H245 L257 503 203 583 115 585 91 632 3 642 -75 592Z", "#17212b");
    const edge = "M-130 448 L-90 578 -1 629 81 620 111 576 199 572 255 494";
    seam(edge);
    for (const dy of [0, 14, 28]) {
      ctx.save();
      ctx.translate(8, dy);
      stroke("M-67 485 Q43 520 165 483", "#0b131b", 8);
      stroke("M-64 482 Q43 517 163 480", "#475462", 4);
      ctx.restore();
    }
    patch("M-82 576 -24 507 43 520 14 556 -30 564Z", signal);
    patch("M-66 593 -26 573 22 562 51 528 67 527 31 577Z", white);
    stroke("M-121 615 Q-31 653 40 677 T170 680", "#151a21", 9);
    seam("M-121 626 Q-31 664 40 688 T170 691");
    ctx.restore();
  }
  ctx.restore();
  // Subtle deterministic twill, prefiltered by the texture mip chain.
  const image = ctx.getImageData(0, 0, N, N),
    data = image.data;
  let seed = 0x3a81;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const shading = ((x + 2 * y) % 7 < 3 ? 1.07 : 0.92) + ((seed >>> 24) - 127) * 0.001;
      const i = (y * N + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] *= shading;
    }
  ctx.putImageData(image, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 744, N, 24);
  const print = new T.CanvasTexture(canvas);
  print.colorSpace = T.SRGBColorSpace;
  print.wrapS = T.RepeatWrapping;
  print.anisotropy = 4;
  print.name = "HX-06 · knitted cuff, leather and stitched inserts";
  return print;
}

// The stock steering parts have different object matrices. Project from
// the hub, in metres, so the centring tape never slides on the carbon.
export function wheelFinish(part: T.Mesh, centre: boolean) {
  const g = part.geometry;
  const p = g.getAttribute("position"),
    v = new T.Vector3(),
    uv = new T.Float32BufferAttribute(new Float32Array(p.count * 2), 2);
  const extent = centre ? 0.042 : 0.4;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(part.matrix);
    uv.setXY(i, 0.5 + v.x / extent, 0.5 + v.z / extent);
  }
  g.setAttribute("uv", uv);
  const c = document.createElement("canvas"),
    n = centre ? 192 : 768;
  c.width = c.height = n;
  const ctx = c.getContext("2d")!;
  if (centre) {
    ctx.fillStyle = "#11151c";
    ctx.fillRect(0, 0, n, n);
    ctx.translate(n * 0.5, n * 0.5);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#d2d6da";
    ctx.beginPath();
    ctx.arc(0, 0, n * 0.455, 0, Math.PI * 2);
    ctx.stroke();
    ctx.scale(3, 3);
    ctx.fillStyle = "#f5f7f7";
    ctx.fillRect(-12, -4, 24, 8);
    ctx.fillStyle = "#ff6a25";
    for (let i = 0; i < 2; i++) {
      ctx.fill(new Path2D("M-20 -11 -2 -22 V-11 L-9 -7 V7 L-2 11 V22 L-20 11Z"));
      ctx.scale(-1, 1);
    }
  } else {
    ctx.fillStyle = "#151921";
    ctx.fillRect(0, 0, n, n);
    const plain = ctx.createLinearGradient(0, 0, 6, 0);
    plain.addColorStop(0, "#303c43");
    plain.addColorStop(0.46, "#515966");
    plain.addColorStop(1, "#262930");
    // Two-over-two twill with alternating bundles of fibres.
    const tile = document.createElement("canvas");
    tile.width = tile.height = 24;
    const ink = tile.getContext("2d")!;
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        ink.save();
        ink.translate(x * 6, y * 6);
        if ((x + y) % 4 >= 2) {
          ink.rotate(Math.PI * 0.5);
          ink.translate(0, -6);
        }
        ink.fillStyle = plain;
        ink.fillRect(0, 0, 6, 6);
        ink.fillStyle = "#141b26aa";
        ink.fillRect(3, 0, 0.6, 6);
        ink.restore();
      }
    ctx.fillStyle = ctx.createPattern(tile, "repeat")!;
    ctx.fillRect(0, 0, n, n);
    for (const [width, color] of [
      [40, "#13181f"],
      [36, "#f8fcff"],
      [30, "#22161a"],
      [26, "#fc6228"],
    ] as const) {
      ctx.fillStyle = color;
      ctx.fillRect((n - width) * 0.5, 0, width, n * 0.14);
    }
  }
  const map = new T.CanvasTexture(c);
  map.name = centre ? "HX-06 · steering hub" : "HX-06 · carbon rim";
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshStandardMaterial({
    map,
    metalness: centre ? 0.26 : 0.51,
    roughness: centre ? 0.385 : 0.38,
  });
}
