import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const identity = "hexamotion-studio";
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".rsc": "text/x-component",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".hdr": "image/vnd.radiance",
  ".gltf": "model/gltf+json",
  ".glb": "model/gltf-binary",
  ".webm": "video/webm",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".md": "text/markdown; charset=utf-8",
};

// A scrubber can request just the tail that contains the MP4 index.
function mediaRange(range, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!m || (!m[1] && !m[2])) return;
  const first = m[1] ? Number(m[1]) : Math.max(size - Number(m[2]), 0);
  const last = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
  return first <= last ? { start: first, end: last } : null;
}

// Headless QA exercises the exact same cache, range and MIME behavior
// against a saved production build. The launcher always targets ../dist.
export function createPreviewServer(directory) {
  const root = path.resolve(directory);
  if (!fs.existsSync(path.join(root, "index.html")))
    throw new Error("Missing dist/index.html. Run pnpm build first.");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const base = html.match(/data-films="(\/(?:[\w.-]+\/)*)worlds\/previews\/"/)?.[1] || "/";
  const server = http.createServer(async (req, res) => {
    const { port } = server.address();
    let url;
    try {
      url = new URL(req.url, `http://127.0.0.1:${port}`);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (url.pathname === "/__stewart_health") {
      // Windows PowerShell 5.1 decodes a missing charset with a legacy code page.
      // The launcher must see the exact root even under Chinese directory names.
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify({ app: identity, pid: process.pid, root, port, base }));
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405).end();
      return;
    }
    // Serve both local and repository-path builds from their actual prefix.
    if (!url.pathname.startsWith(base)) {
      if (url.pathname === "/" || url.pathname === base.slice(0, -1)) {
        res.writeHead(302, { Location: base + url.search }).end();
      } else res.writeHead(404).end();
      return;
    }
    let file;
    try {
      file = path.resolve(root, "." + decodeURIComponent(url.pathname.slice(base.length - 1)));
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (!file.startsWith(root + path.sep) && file !== root) {
      res.writeHead(403).end();
      return;
    }
    try {
      let stat = await fs.promises.stat(file);
      if (stat.isDirectory()) {
        file = path.join(file, "index.html");
        stat = await fs.promises.stat(file);
      }
      if (!stat.isFile()) throw new Error("Not a file");
      const type = mime[path.extname(file)] || "application/octet-stream";
      const media = type.startsWith("video/");
      // Content hashes change with each release. Keep those modules across
      // language switches and worker starts. Everything else revalidates.
      const hashed = /^(?:assets|shared)\/[^/]+-[\w-]{8,}\.(?:js|css)$/.test(
        path.relative(root, file).split(path.sep).join("/"),
      );
      const tag =
        'W/"' + stat.size.toString(16) + "-" + Math.trunc(stat.mtimeMs * 1000).toString(16) + '"';
      res.setHeader("Cache-Control", hashed ? "public, max-age=31536000, immutable" : "no-cache");
      res.setHeader("ETag", tag);
      if (!req.headers.range && req.headers["if-none-match"]?.split(/\s*,\s*/).includes(tag)) {
        res.writeHead(304).end();
        return;
      }
      const range =
        media && req.headers.range ? mediaRange(req.headers.range, stat.size) : undefined;
      if (media) res.setHeader("Accept-Ranges", "bytes");
      if (range === null) {
        res.writeHead(416, { "Content-Range": "bytes */" + stat.size }).end();
        return;
      }
      if (range)
        res.setHeader("Content-Range", "bytes " + range.start + "-" + range.end + "/" + stat.size);
      res.writeHead(range ? 206 : 200, {
        "Content-Type": type,
        "Content-Length": range ? range.end - range.start + 1 : stat.size,
        "X-Content-Type-Options": "nosniff",
      });
      if (req.method === "HEAD") res.end();
      else
        fs.createReadStream(file, range)
          .on("error", () => res.destroy())
          .pipe(res);
    } catch {
      res
        .writeHead(404, { "Content-Type": "text/plain; charset=utf-8" })
        .end("404 — File not found");
    }
  });
  return { server, base };
}

if (process.argv[1] && path.relative(fileURLToPath(import.meta.url), process.argv[1]) === "") {
  const port = Number(process.env.HEXAMOTION_PORT || 4187);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("HEXAMOTION_PORT must be a valid local port.");
  const { server, base } = createPreviewServer(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist"),
  );
  server.on("error", (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () =>
    console.log(`HEXAMOTION ready at http://127.0.0.1:${port}${base}`),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => server.close(() => process.exit(0)));
}
