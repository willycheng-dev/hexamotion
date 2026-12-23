// 重新產生 index.html 內嵌的 Three.js。平常直接編輯 index.html 即可；
// 只有升級 Three.js 或頁面用到新的 THREE.* 名稱時才需要執行。
// 用法（在儲存庫根目錄）：node foldable-3d/build.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const file = fileURLToPath(new URL("index.html", import.meta.url));
const html = readFileSync(file, "utf8");
const marks = /\/\*VENDOR\*\/[\s\S]*\/\*END\*\//;
const names = [...new Set([...html.replace(marks, "").matchAll(/\bTHREE\.([A-Z]\w*)/g)].map((m) => m[1]))].sort();
const source = `
import { ${names.join(", ")} } from "three";
export const THREE = { ${names.join(", ")} };
export { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
export { Pass } from "three/addons/postprocessing/Pass.js";
export { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
export { OutputPass } from "three/addons/postprocessing/OutputPass.js";
export { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
export { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
`;
const entry = fileURLToPath(new URL("vendor.virtual.js", import.meta.url));
const out = await build({
  configFile: false,
  logLevel: "warn",
  plugins: [
    { name: "vendor", enforce: "pre", resolveId: (s) => (s === entry ? s : null), load: (s) => (s === entry ? source : null) },
  ],
  build: { write: false, minify: true, lib: { entry, formats: ["iife"], name: "FOLD_VENDOR" } },
});
const code = [out].flat()[0].output[0].code.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--").trim();
const legal = "/*! three.js, MIT License, Copyright 2010-2026 three.js authors */";
writeFileSync(file, html.replace(marks, () => `/*VENDOR*/${legal}${code}/*END*/`));
console.log(`${names.length} names, ${(code.length / 1024).toFixed(0)} KB`);
