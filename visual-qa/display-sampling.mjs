// Mount live instrument rasters on a neutral sensor. Compare the configured
// GPU minification against the area integral of the original in linear light.
// A native bilinear sample of the same image is the control.
export function sampleDisplays({ camera, variant }) {
  const { gl, T, world, id } = window.frame;
  const textures = new Set();
  world.scene.traverse((node) => {
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material) continue;
      const values = [
        material.map,
        ...Object.values(material.uniforms || {}).map((uniform) => uniform.value),
      ];
      for (const value of values)
        if (value?.ink && value.isDataTexture && value.image?.data) textures.add(value);
    }
  });
  const result = [];
  const convert = Array.from(
    { length: 256 },
    (_, i) =>
      255 * T.ColorManagement.toWorkingColorSpace(new T.Color(i / 255, 0, 0), T.SRGBColorSpace).r,
  );
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 2);
  ortho.position.z = 1;
  const screen = new T.Scene();
  const plate = new T.PlaneGeometry(2, 2),
    material = new T.MeshBasicMaterial({ toneMapped: false });
  screen.add(new T.Mesh(plate, material));
  const previous = gl.getRenderTarget();
  try {
    for (const tex of textures) {
      const { data, width, height } = tex.image;
      if (width < 48 || height < 48 || tex.colorSpace !== T.SRGBColorSpace) continue;
      const w = Math.floor(width / 4),
        h = Math.floor(height / 4);
      const target = new T.WebGLRenderTarget(w, h, {
        colorSpace: T.LinearSRGBColorSpace,
        depthBuffer: false,
      });
      function capture(mipmap) {
        const map = new T.DataTexture(data, width, height, T.RGBAFormat);
        map.colorSpace = T.SRGBColorSpace;
        map.flipY = false;
        map.magFilter = T.LinearFilter;
        map.minFilter = mipmap ? tex.minFilter : T.LinearFilter;
        map.anisotropy = mipmap ? tex.anisotropy : 1;
        map.generateMipmaps = mipmap && tex.generateMipmaps;
        map.needsUpdate = true;
        material.map = map;
        material.needsUpdate = true;
        gl.setRenderTarget(target);
        gl.render(screen, ortho);
        const samples = new Uint8Array(w * h * 4);
        gl.readRenderTargetPixels(target, 0, 0, w, h, samples);
        map.dispose();
        return samples;
      }
      const a = capture(false),
        b = capture(true);
      gl.setRenderTarget(previous);
      target.dispose();
      const energy = [0, 0, 0];
      const peak = [0, 0];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const x0 = (x * width) / w,
            x1 = ((x + 1) * width) / w,
            y0 = (y * height) / h,
            y1 = ((y + 1) * height) / h;
          const total = 1 / ((x1 - x0) * (y1 - y0)),
            k = (y * w + x) * 4;
          let sum = 0;
          for (let i = Math.floor(y0); i < y1 && i < height; i++)
            for (let j = Math.floor(x0); j < x1 && j < width; j++) {
              const weight =
                (Math.min(j + 1, x1) - Math.max(j, x0)) *
                (Math.min(i + 1, y1) - Math.max(i, y0)) *
                total;
              const offset = (i * width + j) * 4;
              sum +=
                weight *
                (0.2126 * convert[data[offset]] +
                  0.7152 * convert[data[offset + 1]] +
                  0.0722 * convert[data[offset + 2]]);
            }
          const da = 0.2126 * a[k] + 0.7152 * a[k + 1] + 0.0722 * a[k + 2] - sum;
          const db = 0.2126 * b[k] + 0.7152 * b[k + 1] + 0.0722 * b[k + 2] - sum;
          energy[0] += da * da;
          energy[1] += db * db;
          energy[2] += sum * sum;
          peak[0] = Math.max(peak[0], Math.abs(da));
          peak[1] = Math.max(peak[1], Math.abs(db));
        }
      const [bilinear, configured, rms] = energy.map((x) => Math.sqrt(x / w / h));
      result.push({
        id,
        camera,
        variant,
        width,
        height,
        anisotropy: tex.anisotropy,
        mip: tex.generateMipmaps,
        bilinear,
        configured,
        rms,
        peak,
      });
    }
  } finally {
    gl.setRenderTarget(previous);
    plate.dispose();
    material.dispose();
  }
  return result;
}
