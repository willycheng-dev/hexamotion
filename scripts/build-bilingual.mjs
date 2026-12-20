import { build } from "vite";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { sharedRuntime } from "./runtime-assets.mjs";

const base = process.argv[2] || "/";
if (!/^\/(?:[\w.-]+\/)*$/.test(base)) throw new Error("Expected a site base path");
// Optional isolated builds let a long-running device sweep keep its exact
// input even as the next iteration is prepared. Never reuse an old snapshot.
const tag = process.argv[3];
let output = "dist";
if (tag) {
  const name = tag.match(/^--candidate=([A-Za-z0-9_-]{1,52})$/)?.[1];
  if (!name) throw Error("Use --candidate=revision after the base path");
  await mkdir("work/builds", { recursive: true });
  output = path.join("work/builds", name);
  await mkdir(output);
}
const publicPaths =
  /(["'`(])\/(?=(?:worlds|media|docs|type)(?:\/|["'`])|(?:index\.html|lab\.html|verification(?:\.en)?\.html|verification-scenes\.webp|reference-entry\.js|favicon\.svg)(?:["'`?#])|\?)/g;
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
      result = result.replace(
        "p.match(/^\\/worlds",
        "p.slice(" + (base.length - 1) + ").match(/^\\/worlds",
      );
    return result;
  },
};

function extractAssets(html) {
  const matches = [
    ...html.matchAll(
      /<(?:script\b[^>]*\b(?:type="module")[^>]*\bsrc="([^"]+)"[^>]*><\/script>|link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>)/g,
    ),
  ];
  // External modules may get their own (entry-relative) module tags.
  // Put the shared physics module first in the JS-only queue. A static preload
  // would fetch it even for readers of the script-free reference and films.
  const scripts = matches.filter((m) => m[1] && m[1] !== "../" + shared.filename).map((m) => m[1]);
  const deps = Array.from(
    html.matchAll(/<link\b[^>]*rel="modulepreload"[^>]*href="([^"]+)"[^>]*>/g),
    (m) => m[1],
  );
  if (deps.some((href) => !href.startsWith(base + "assets/")))
    throw Error("Invalid preloaded dependency");
  if (scripts.length !== 1) throw new Error("Expected one localized entry script");
  return {
    matches,
    deps: [base + shared.filename, ...deps],
    script: scripts[0],
    styles: matches.filter((m) => m[2]).map((m) => m[2]),
  };
}

// Identically hashed files (fonts, styles and locale-neutral chunks) may
// occupy the same URL. Verify the bytes before sharing a filename.
async function mergeAssets(other) {
  const existing = new Set(await readdir(path.join(output, "assets")));
  for (const filename of await readdir(other)) {
    const target = path.join(output, "assets", filename);
    const source = path.join(other, filename);
    if (!existing.has(filename)) await copyFile(source, target);
    else if (!(await readFile(target)).equals(await readFile(source)))
      throw Error("Inconsistent assets with the same hash: " + filename);
  }
}

const shared = await sharedRuntime();
// Both entry URLs mount the same station. Build its graph once per
// language so shared dependencies get module preloads, not extra entries.
const mainOptions = () => {
  const config = shared.options();
  return {
    ...config,
    input: "index.html",
    output: {
      ...config.output,
      codeSplitting: {
        groups: [
          { name: "three", test: /node_modules[\\/]three[\\/]build\b/ },
          { name: "react", test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
        ],
      },
    },
  };
};
const assemble = (mode, options = {}) =>
  build({
    mode,
    base,
    plugins: [basePaths],
    build: { ...options, rolldownOptions: mainOptions() },
    worker: { format: "es", rolldownOptions: shared.options() },
  });
const zhDir = await mkdtemp(path.join(os.tmpdir(), "hexamotion-zh-"));
try {
  await assemble("production", { outDir: output });
  await assemble("zh", { outDir: zhDir, copyPublicDir: false, emptyOutDir: true });
  await mergeAssets(path.join(zhDir, "assets"));
  await shared.write(output);
  {
    const name = "index.html";
    let html = await readFile(path.join(output, name), "utf8");
    const english = extractAssets(html);
    const chinese = extractAssets(await readFile(path.join(zhDir, name), "utf8"));
    for (const match of english.matches) html = html.replace(match[0], "");
    html = html.replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, "");
    const manifest = JSON.stringify({
      en: {
        js: english.script,
        deps: english.deps,
        css: english.styles,
        title: "HEXAMOTION · Six-axis motion lab",
      },
      "zh-Hant": {
        js: chinese.script,
        deps: chinese.deps,
        css: chinese.styles,
        title: "HEXAMOTION · 六軸運動實驗室",
      },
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
        for (const href of inputs.deps) {
          const link = document.createElement("link");
          link.rel = "modulepreload"; link.crossOrigin = "anonymous"; link.href = href;
          document.head.append(link);
        }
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
    const page = html.replace("</head>", boot + "</head>");
    await writeFile(path.join(output, "index.html"), page);
    await writeFile(path.join(output, "lab.html"), page);
  }
  for (const file of [
    "docs/index.html",
    "docs/english.html",
    "reference-entry.js",
    "verification.html",
    "verification.en.html",
  ]) {
    const target = path.join(output, file);
    let content = rebase(await readFile(target, "utf8")).replaceAll(
      'href="/"',
      'href="' + base + '"',
    );
    if (file === "reference-entry.js")
      content = content.replace('new URL("/",', "new URL(" + JSON.stringify(base) + ",");
    await writeFile(target, content);
  }
} finally {
  await rm(zhDir, { recursive: true, force: true });
}
