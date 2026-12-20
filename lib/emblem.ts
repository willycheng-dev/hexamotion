/** Draw the same badge as the navigation. A simple silhouette is also
 * available to local exports if the image is still decoding or unavailable. */
export function emblem(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const image = document.querySelector<HTMLImageElement>("img[data-emblem]");
  if (image?.complete && image.naturalWidth) {
    c.drawImage(image, x - size / 2, y - size / 2, size, size);
    return;
  }
  c.save();
  c.translate(x, y);
  c.scale(size / 48, size / 48);
  c.fillStyle = "#dee4e9";
  c.fillRect(-11, -4, 22, 8);
  c.fillStyle = "#ff8040";
  const side = new Path2D("M-20 -11 -2 -22 -2 -11 -9 -7 -9 7 -2 11 -2 22 -20 11Z");
  c.fill(side);
  c.scale(-1, 1);
  c.fill(side);
  c.restore();
}
