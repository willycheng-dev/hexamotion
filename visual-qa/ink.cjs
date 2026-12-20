// Measure text against the actual rendered background (even frosted sheets,
// photos and colour gradients). Capture a frame with only glyph fill hidden,
// keeping text layout unchanged. Opacity of an entire panel is an estimate;
// these results identify rows for human review, not conformance claims.
function textRows() {
  const tree = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const rows = [],
    range = document.createRange();
  while (tree.nextNode()) {
    const el = tree.currentNode.parentElement;
    const content = tree.currentNode.nodeValue.trim();
    if (
      !content ||
      !el ||
      el.closest(
        'canvas,svg,option,select,script,style,[hidden],[inert],:disabled,[aria-disabled="true"]',
      )
    )
      continue;
    const style = getComputedStyle(el);
    if (style.visibility !== "visible" || !el.offsetWidth || !el.offsetHeight) continue;
    const rgb = style.color.match(/[\d.]+/g)?.map(Number);
    if (
      !rgb ||
      !style.color.startsWith("rgb") ||
      rgb.length < 3 ||
      style.webkitTextFillColor === "rgba(0, 0, 0, 0)"
    )
      continue;
    let opacity = 1;
    for (let a = el; a; a = a.parentElement) opacity *= Number(getComputedStyle(a).opacity);
    if (opacity < 0.05) continue;
    range.selectNodeContents(tree.currentNode);
    for (const rect of range.getClientRects()) {
      const x = rect.x + rect.width * 0.5,
        y = rect.y + rect.height * 0.5;
      if (
        rect.width < 3 ||
        rect.height < 5 ||
        x < 0 ||
        y < 0 ||
        x >= innerWidth ||
        y >= innerHeight
      )
        continue;
      const hit = document.elementFromPoint(x, y);
      if (!hit || (!el.contains(hit) && !(hit.contains(el) && style.pointerEvents === "none")))
        continue;
      const fg = rgb.slice(0, 3),
        size = Number.parseFloat(style.fontSize);
      const key = el.parentElement?.className + " " + el.tagName + "." + el.className;
      rows.push({
        text: content.slice(0, 38),
        key: key.trim().slice(0, 110),
        fg,
        opacity: opacity * (rgb[3] ?? 1),
        size,
        weight: parseInt(style.fontWeight, 10),
        at: [rect.left, rect.top, rect.width, rect.height],
      });
    }
  }
  return rows;
}
async function measure({ rows, bytes }) {
  const mask = new Image();
  mask.src = "data:image/png;base64," + bytes;
  await mask.decode();
  const c = document.createElement("canvas");
  c.width = mask.width;
  c.height = mask.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(mask, 0, 0);
  const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
  const linear = (code) => {
    const n = code / 255;
    return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  };
  const lum = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b) + 0.05;
  const data = [];
  for (const row of rows) {
    const [x, y, w, h] = row.at,
      [fr, fg, fb] = row.fg,
      a = row.opacity,
      b = 1 - a;
    const contrast = [];
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 3; j++) {
        const px = Math.floor(((x + w * (0.1 + 0.1 * i)) * c.width) / innerWidth),
          py = Math.floor(((y + h * (0.25 + j * 0.25)) * c.height) / innerHeight);
        if (px < 0 || py < 0 || px >= c.width || py >= c.height) continue;
        const k = (px + py * c.width) * 4;
        const r = pixels[k],
          g = pixels[k + 1],
          blue = pixels[k + 2];
        const base = lum(r, g, blue),
          glyph = lum(fr * a + r * b, fg * a + g * b, fb * a + blue * b);
        contrast.push(Math.max(glyph / base, base / glyph));
      }
    contrast.sort((a, b) => a - b);
    if (!contrast.length) continue;
    const ratio = +contrast[contrast.length >> 1].toFixed(2);
    const aim = row.size >= 24 || (row.size >= 18.67 && row.weight >= 700) ? 3 : 4.5;
    data.push({ ...row, ratio, aim, at: row.at.map(Math.round) });
  }
  return {
    tested: data.length,
    low: data.filter((r) => r.ratio < r.aim).sort((a, b) => a.ratio - b.ratio),
    min: data.length ? Math.min(...data.map((r) => r.ratio)) : null,
  };
}
async function readInk(page) {
  const rows = await page.evaluate(textRows);
  const css = await page.addStyleTag({
    content:
      "body, body *{-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}",
  });
  try {
    const bytes = (await page.screenshot({ type: "png", scale: "css", timeout: 18000 })).toString(
      "base64",
    );
    return await page.evaluate(measure, { rows, bytes });
  } finally {
    await css.evaluate((el) => el.remove());
  }
}
module.exports = { readInk };
