/** Cut the station emblem with the same radiance map as the physical rig.
 * QA_OUT chooses the proof directory; WRITE_ART=1 installs final assets. */
const { chromium } = require(process.env.HEXAMOTION_PLAYWRIGHT || "playwright");
const path = require("node:path"),
  fs = require("node:fs");
const folder = process.env.QA_OUT || "work/identity";
const apply = !!process.env.WRITE_ART;
const draw = async ({ size, background }) => {
  const T = await import("/identity-three.js");
  const { softboxes } = await import("/lib/photostage.ts");
  const r = (window.brass ??= new T.WebGLRenderer({ alpha: true, antialias: true }));
  const studio = (window.atlas ??= softboxes(r));
  r.setSize(1024, 1024);
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 0.79;
  const s = new T.Scene();
  s.environment = studio.texture;
  s.environmentIntensity = 0.72;
  const art = new T.Group();
  s.add(art);
  const small = size < 224;
  function finish(color, m = 0.8, rough = 0.295, sheen = 0.48) {
    const mat = new T.MeshPhysicalMaterial({
      color,
      metalness: m,
      roughness: rough,
      clearcoat: sheen * 0.35,
      clearcoatRoughness: 0.27,
    });
    mat.onBeforeCompile = (program) => {
      program.vertexShader =
        "varying vec3 obj;\n" +
        program.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n obj=position;",
        );
      program.fragmentShader =
        "varying vec3 obj;\n" +
        program.fragmentShader.replace(
          "#include <normal_fragment_maps>",
          `
       #include <normal_fragment_maps>
       float y=obj.y + obj.x*.37;
       vec2 uv=obj.xy;
       float t = fract(sin(dot(floor(vec2(uv.x*170.,uv.y*850.)), vec2(71.83,31.))) * 31142.) - .5;
       vec3 curved = vec3(.17*obj.x-.06*y,.37*y+.072*t,0.);
       normal=normalize(normal+mat3(viewMatrix)*curved*max(0.,normal.z));
       roughnessFactor = clamp(roughnessFactor + t*.042,.14,1.);
     `,
        );
    };
    return mat;
  }
  const bronze = finish(0xff4e0b, 0.78),
    silver = finish(0xbcc9d3, 0.85),
    amber = finish(0xff7a1d, 0.78),
    black = finish(0x090e15, 0.42, 0.31),
    nickel = finish(0x3d4752, 0.865);
  const hex = (r, off = 0, cx = 0, cy = 0) =>
    Array.from({ length: 6 }, (_, i) => [
      cx + r * Math.sin((i * Math.PI) / 3 + off),
      cy + r * Math.cos((i * Math.PI) / 3 + off),
    ]);
  const path = (v) => new T.Shape(v.map(([x, y]) => new T.Vector2(x, y)));
  function cut(profile, z, h, b, cap, side, holes = []) {
    const sh = path(profile);
    sh.holes = holes.map(path);
    const g = new T.ExtrudeGeometry(sh, {
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 6,
      depth: h,
    });
    const m = new T.Mesh(g, [cap, side ?? cap]);
    art.add(m);
    m.position.z = z;
    return m;
  }
  const bolt = (x, y, z) => {
    cut(hex(0.052, 0, x, y), z, 0.011, 0.006, black);
    cut(hex(0.037, 0, x, y), z + 0.016, 0.013, 0.005, nickel, silver, [
      hex(0.018, Math.PI / 6, x, y),
    ]);
  };
  {
    // A cut billet left and right with the transom tying them through the middle.
    const left = [
      [-0.815, 0.458],
      [-0.135, 0.86],
      [-0.135, 0.49],
      [-0.432, 0.3],
      [-0.432, -0.304],
      [-0.135, -0.49],
      [-0.135, -0.86],
      [-0.815, -0.458],
    ];
    for (const q of [1, -1])
      cut(
        left.map(([x, y]) => [q * x, y]),
        -0.1,
        0.235,
        0.043,
        bronze,
        amber,
      );
    cut(
      [
        [-0.38, 0.136],
        [0.38, 0.136],
        [0.38, -0.136],
        [-0.38, -0.136],
      ],
      -0.132,
      0.175,
      0.032,
      silver,
      nickel,
    );
  }
  if (!small) {
    for (let q of [1, -1]) {
      for (let j of [-1, 1]) bolt(0.58 * q, 0.32 * j, 0.178);
      const x = q * 0.31;
      cut(
        [
          [x - 0.016, 0.146],
          [x + 0.016, 0.146],
          [x + 0.016, -0.146],
          [x - 0.016, -0.146],
        ],
        0.075,
        0.016,
        0.008,
        nickel,
      );
    }
  }
  const size0 = background ? 1.137 : 1.022;
  const camera = new T.OrthographicCamera(-size0, size0, size0, -size0, 0.1, 18);
  camera.position.set(0.39, -0.72, 7.45);
  camera.lookAt(0, 0, 0.024);
  const panel = (x, y, z, luminance, color = 0xffffff) => {
    const light = new T.DirectionalLight(color, luminance);
    light.position.set(x, y, z);
    s.add(light);
  };
  panel(-1, 2, 2, 1.75, 0xffedd6);
  panel(1, -1, 0.32, 2, 0xe4f1ff);
  if (background) s.background = new T.Color("#0e131a");
  r.render(s, camera);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(r.domElement, 0, 0, size, size);
  for (const m of art.children) m.geometry.dispose();
  for (const m of [bronze, silver, amber, black, nickel]) m.dispose();
  return c.toDataURL(size > 192 ? "image/webp" : "image/png", 0.985);
};
async function main() {
  const { createServer } = await import("vite");
  const server = await createServer({
    mode: "zh",
    plugins: [
      {
        name: "proof",
        resolveId: (id) => (id === "/identity-three.js" ? id : null),
        load: (id) => (id === "/identity-three.js" ? 'export * from "three";' : null),
      },
    ],
    server: { host: "127.0.0.1", port: 0, watch: null, hmr: false },
    optimizeDeps: {
      noDiscovery: true,
      include: [
        "three",
        "three/addons/objects/GroundedSkybox.js",
        "three/addons/loaders/HDRLoader.js",
      ],
    },
  });
  await server.listen();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.HEXAMOTION_CHROMIUM });
    const p = await browser.newPage({ viewport: { width: 286, height: 360 } });
    const url = server.resolvedUrls.local[0];
    await p.route("**/proof.html", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<body style="background:#10161c;margin:14px;display:flex;align-items:center;justify-content:space-around"></body>',
      }),
    );
    await p.goto(url + "proof.html");
    const names = [
      ["plaque.webp", 640],
      ["mark.png", 128],
      ["icon.png", 180, true],
      ["favicon.png", 48],
    ];
    fs.mkdirSync(folder, { recursive: true });
    {
      const shots = {};
      for (const [name, size, background] of names) {
        const src = await p.evaluate(draw, { size, background });
        const bytes = Buffer.from(src.split(",")[1], "base64");
        const file = apply ? path.join("public/stage", name) : path.join(folder, name);
        fs.writeFileSync(file, bytes);
        shots[name] = src;
      }
      await p.evaluate(async (shots) => {
        const panel = document.body.appendChild(document.createElement("div"));
        panel.style = "display:flex;align-items:center;flex-direction:column;gap:20px";
        for (const [name, size] of [
          ["plaque.webp", 195],
          ["mark.png", 34],
          ["favicon.png", 20],
        ]) {
          const img = new Image(size, size);
          img.src = shots[name];
          await img.decode();
          panel.appendChild(img);
        }
      }, shots);
    }
    await p.screenshot({ path: path.join(folder, "proof.png") });
  } finally {
    await browser?.close();
    await server.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
