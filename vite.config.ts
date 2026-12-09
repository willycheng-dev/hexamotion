import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/postcss";
import { launchPreview } from "./scripts/launch-preview.mjs";
import { localizeUi } from "./scripts/localize-ui.mjs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
export default defineConfig(({ mode }) => ({
  plugins: [localizeUi(mode === "zh" ? "zh-Hant" : "en"), react(), launchPreview()],
  resolve: { alias: { "@": root } },
  css: { postcss: { plugins: [tailwindcss()] } },
  build: { rollupOptions: { input: { studio: "index.html", lab: "lab.html" } } },
  server: { host: "127.0.0.1", port: 4186 },
}));
