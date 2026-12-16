const assert = require('node:assert/strict');
const { createReadStream } = require('node:fs');
const { stat } = require('node:fs/promises');
const { createServer } = require('node:http');
const { once } = require('node:events');
const path = require('node:path');
const { chromium } = require(process.env.HEXAMOTION_PLAYWRIGHT || 'playwright');

const base = (process.env.PAGES_BASE_PATH ?? '/hexamotion').replace(/\/*$/, '/');
assert.match(base, /^\/(?:[\w.-]+\/)*$/, 'Invalid GitHub Pages base path');
const root = path.resolve(process.env.HEX_DIST || path.join(__dirname,'../dist'));
const runTimeout = 60_000;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt',
  '.md': 'text/markdown; charset=utf-8',
};
async function serveDist() {
  // Mount the exact deployable artifact under the configured Pages base, not /.
  // An accidental root-relative asset URL must surface as a failed request.
  const app = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (!url.pathname.startsWith(base)) return res.writeHead(404).end();
      const rel = decodeURIComponent(url.pathname.slice(base.length));
      let file = path.resolve(root, rel);
      if (file !== root && !file.startsWith(root + path.sep)) return res.writeHead(403).end();
      let info = await stat(file);
      if (info.isDirectory()) {
        file = path.join(file, 'index.html');
        info = await stat(file);
      }
      if (!info.isFile()) return res.writeHead(404).end();
      res.writeHead(200, {
        'Content-Type': types[path.extname(file)] || 'application/octet-stream',
        'Content-Length': info.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch {
      res.writeHead(404).end();
    }
  });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  return [app, 'http://127.0.0.1:' + app.address().port];
}

module.exports={serveDist,base,chromium}; if(require.main===module)serveDist().then(([,o])=>console.log(o+base));
