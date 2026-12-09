import { build } from "vite";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const base = process.argv[2] || "/";
if (!/^\/(?:[\w.-]+\/)*$/.test(base)) throw new Error("Expected a site base path");
const publicPaths = /(["'`(])\/(?=(?:worlds|media|docs|type)(?:\/|["'`])|(?:index\.html|lab\.html|verification(?:\.en)?\.html|verification-scenes\.webp|reference-entry\.js|favicon\.svg)(?:["'`?#])|\?)/g;
const rebase = (source) => source.replace(publicPaths, "$1" + base);
const basePaths = {
  name: "hexamotion-public-paths",
  enforce: "pre",
  transform(source, id) {
    if (base === "/" || !/\/(app|lib)\/.*\.tsx?$/.test(id.replaceAll("\\", "/"))) return;
    let result = rebase(source);
    if (/(?:station\.tsx|workspace-reference\.tsx|workspace-route\.ts)$/.test(id))
      result = result.replaceAll('"/"', JSON.stringify(base));
    if (id.endsWith("station.tsx"))
      result = result.replace("p.match(/^\\/worlds", "p.slice(" + (base.length - 1) + ").match(/^\\/worlds");
    return result;
  },
};

function extractAssets(html) {
  const matches = [...html.matchAll(/<(?:script\b[^>]*\b(?:type="module")[^>]*\bsrc="([^"]+)"[^>]*><\/script>|link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>)/g)];
  const scripts = matches.filter(m => m[1]).map(m => m[1]);
  if (scripts.length !== 1) throw new Error("Expected one localized entry script");
  return { matches, script: scripts[0], styles: matches.filter(m => m[2]).map(m => m[2]) };
}

const zhDir = await mkdtemp(path.join(os.tmpdir(), "hexamotion-zh-"));
try {
  await build({ mode: "production", base, plugins: [basePaths] });
  await build({
    mode: "zh", base, plugins: [basePaths],
    build: { outDir: zhDir, assetsDir: "assets-zh", copyPublicDir: false, emptyOutDir: true },
  });
  await cp(path.join(zhDir, "assets-zh"), "dist/assets-zh", { recursive: true });
  for (const name of ["index.html", "lab.html"]) {
    let html = await readFile("dist/" + name, "utf8");
    const english = extractAssets(html);
    const chinese = extractAssets(await readFile(path.join(zhDir, name), "utf8"));
    for (const match of english.matches) html = html.replace(match[0], "");
    html = html.replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, "");
    const manifest = JSON.stringify({
      en: { js: english.script, css: english.styles, title: "HEXAMOTION · Six-axis motion lab" },
      "zh-Hant": { js: chinese.script, css: chinese.styles, title: "HEXAMOTION · 六軸運動實驗室" },
    });
    const boot = `<script>
      (() => {
        const assets = ${manifest};
        const wanted = new URLSearchParams(location.search).get("lang");
        let saved;
        try {
          saved = localStorage.getItem("hexamotion.language");
          if (wanted === "en" || wanted === "zh-Hant") localStorage.setItem("hexamotion.language", wanted);
        } catch {}
        const lang = wanted === "en" || wanted === "zh-Hant" ? wanted : saved === "zh-Hant" ? saved : "en";
        document.documentElement.lang = lang;
        const inputs = assets[lang];
        document.title = inputs.title;
        for (const href of inputs.css) {
          const link = document.createElement("link");
          link.rel = "stylesheet"; link.href = href;
          document.head.append(link);
        }
        const script = document.createElement("script");
        script.type = "module"; script.src = inputs.js;
        const setStatus = (state) => {
          const preview = document.getElementById("launch-preview");
          if (preview && !preview.hidden && ["waiting", "loading", "module-error"].includes(preview.dataset.state)) {
            preview.dataset.state = state;
          }
        };
        const rootIsReady = () => {
          const preview = document.getElementById("launch-preview");
          if (preview?.dataset.state === "waiting") setStatus("loading");
        };
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", rootIsReady, { once: true });
        else rootIsReady();
        script.addEventListener("error", () => {
          if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setStatus("module-error"), { once: true });
          else setStatus("module-error");
        }, { once: true });
        document.head.append(script);
      })();
    </script>`;
    await writeFile("dist/" + name, html.replace("</head>", boot + "</head>"));
  }
  for (const file of ["docs/index.html", "docs/english.html", "reference-entry.js", "verification.html", "verification.en.html"]) {
    const target = "dist/" + file;
    let output = rebase(await readFile(target, "utf8")).replaceAll('href="/"', 'href="' + base + '"');
    if (file === "reference-entry.js") output = output.replace('new URL("/",', "new URL(" + JSON.stringify(base) + ",");
    await writeFile(target, output);
  }
} finally {
  await rm(zhDir, { recursive: true, force: true });
}
