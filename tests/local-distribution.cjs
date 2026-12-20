// Standalone check for the packaged localhost preview. No npm imports.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const net = require("node:net");
const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
(async () => {
  const probe = net.createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  probe.close();
  await once(probe, "close");
  const child = spawn(process.execPath, ["scripts/serve-local.mjs"], {
    cwd: root,
    windowsHide: true,
    env: { ...process.env, HEXAMOTION_PORT: String(port) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    await Promise.race([
      once(child.stdout, "data"),
      once(child, "exit").then(() => {
        throw Error("Local server failed");
      }),
    ]);
    const url = "http://127.0.0.1:" + port;
    const response = await fetch(url + "/__stewart_health");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^application\/json;\s*charset=utf-8$/i);
    const health = await response.json();
    assert.equal(health.app, "hexamotion-studio");
    assert.equal(health.pid, child.pid);
    assert.equal(health.port, port);
    assert.equal(health.root, dist);
    assert.match(health.base, /^\/(?:[\w.-]+\/)*$/);
    const home = await fetch(url + "/?scene=marine");
    assert.equal(home.url, url + health.base + "?scene=marine");
    assert.equal(home.status, 200);
    assert((await home.text()).includes('data-films="' + health.base + "worlds/previews/"));
    const site = url + health.base;
    const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
    const boot = JSON.parse(html.match(/const assets = (.*?);/)[1]);
    assert.equal(html, fs.readFileSync(path.join(dist, "lab.html"), "utf8"));
    for (const prefix of ["three-", "react-"]) {
      const find = (meta) =>
        meta.deps.find((file) => file.startsWith(health.base + "assets/" + prefix));
      const dependency = find(boot.en);
      assert.ok(dependency);
      assert.equal(dependency, find(boot["zh-Hant"]));
      assert.equal((await fetch(url + dependency, { method: "HEAD" })).status, 200);
    }
    assert.doesNotMatch(html, /<link\b[^>]+rel="modulepreload"/i);
    const engine = boot.en.deps[0];
    assert.equal(boot["zh-Hant"].deps[0], engine);
    for (const meta of Object.values(boot))
      assert.equal(meta.deps.filter((file) => file === engine).length, 1);
    assert.ok(engine.startsWith(health.base + "shared/"));
    const shared = new URL(engine, url);
    const engineResp = await fetch(shared);
    assert.match(engineResp.headers.get("cache-control"), /immutable/);
    assert.match(engineResp.headers.get("content-type"), /javascript/);
    const data = await engineResp.bytes();
    const digest = require("node:crypto")
      .createHash("sha256")
      .update(data)
      .digest("hex")
      .slice(0, 16);
    assert.equal(engine, health.base + "shared/rapier-" + digest + ".js");
    const assets = fs.readdirSync(path.join(dist, "assets"));
    const workers = assets.filter((x) => /^study-worker-.*\.js$/.test(x));
    assert.ok(workers.length);
    for (const entry of [
      ...Object.values(boot).map((meta) => meta.js),
      ...workers.map((f) => health.base + "assets/" + f),
    ]) {
      assert.ok(entry.startsWith(health.base + "assets/"));
      const bundle = await fetch(url + entry);
      assert.match(bundle.headers.get("cache-control"), /immutable/);
      const source = await bundle.text();
      const relative = source.match(/from\s*["']([^'"]*rapier-[a-f0-9]+\.js)["']/)?.[1];
      assert.equal(new URL(relative, url + entry).href, shared.href);
    }
    const notice = await (await fetch(site + "third-party-notices.txt")).text();
    for (const library of [
      "three",
      "react",
      "react-dom",
      "@dimforge/rapier3d-compat",
      "lucide-react",
      "scheduler",
    ])
      assert.ok(notice.includes(library + " "), library);
    assert.equal(home.headers.get("cache-control"), "no-cache");
    const etag = home.headers.get("etag");
    assert.ok(etag);
    assert.equal((await fetch(site, { headers: { "If-None-Match": etag } })).status, 304);
    assert.equal((await fetch(site, { headers: { "If-None-Match": 'W/"changed"' } })).status, 200);
    const src = "worlds/previews/flight.mp4";
    const get = (range) => fetch(site + src, { headers: { range: "bytes=" + range } });
    const header = await fetch(site + src, { method: "HEAD" });
    const bytes = fs.readFileSync(path.join(dist, src));
    assert.equal(+header.headers.get("content-length"), bytes.length);
    assert.equal(header.headers.get("content-type"), "video/mp4");
    for (const [range, a, b] of [
      ["0-1", 0, 2],
      ["770-", 770, bytes.length],
      ["-159", bytes.length - 159, bytes.length],
      ["127-9999999999", 127, bytes.length],
    ]) {
      const part = await get(range);
      assert.equal(part.status, 206);
      assert.equal(
        part.headers.get("content-range"),
        "bytes " + a + "-" + (b - 1) + "/" + bytes.length,
      );
      assert.deepEqual(Buffer.from(await part.arrayBuffer()), bytes.subarray(a, b));
    }
    assert.equal((await get(bytes.length + "-")).status, 416);
    assert.equal((await fetch(site + "docs/")).status, 200);
    assert.equal((await fetch(site + "missing-file")).status, 404);
    assert.equal((await fetch(site, { method: "POST" })).status, 405);
    console.log("Local build OK", health.base, "PID, query, MIME, media seeking and fallbacks");
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, "exit");
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
