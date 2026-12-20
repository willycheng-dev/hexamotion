// Assemble a static, file://-safe review from real renders. No network,
// bundler, generated substitutes, or imports of the production application.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const assert = require("node:assert/strict");
const { pairs, stills, tasks } = require("./catalog.cjs");
const read = (f) => fs.readFileSync(f, "utf8"),
  data = (f) => JSON.parse(read(f));
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const option = (k) =>
  process.argv
    .slice(2)
    .find((arg) => arg.startsWith("--" + k + "="))
    ?.slice(k.length + 3);
const root = path.resolve(__dirname, "../..");
const file = (...names) => path.resolve(root, ...names);
const dir = (k) => {
  const s = option(k);
  assert(s, "Pass --" + k + "=<evidence directory>");
  return file(s);
};
const bench = dir("bench"),
  light = dir("light"),
  optics = dir("optics"),
  dest = dir("out");
const portable = process.argv.includes("--copy");
fs.mkdirSync(dest, { recursive: true });
for (const name of ["index.html", "credits.txt", "inventory.json"]) {
  const target = path.join(dest, name);
  if (fs.existsSync(target))
    assert(
      fs.existsSync(path.join(dest, "inventory.json")) &&
        data(path.join(dest, "inventory.json")).source === "HEXAMOTION V8 optical atlas",
      "Choose a new output folder",
    );
}
const manifest = [];
const inside = (relative) =>
  relative
    .split(path.sep)
    .map((s) => encodeURIComponent(s))
    .join("/");
function link(from, filename) {
  assert(
    /^[a-zA-Z0-9.\/_-]+$/.test(filename) && !filename.split("/").some((s) => s === ".." || !s),
    "Invalid asset path",
  );
  const size = fs.statSync(from).size;
  assert(size > 0, "Empty asset: " + filename);
  const to = path.join(dest, "assets", filename);
  const digest = sha(from);
  if (portable) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (!fs.existsSync(to)) fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
    assert.equal(
      sha(to),
      digest,
      "Different asset with this name. Choose a fresh output directory: " + filename,
    );
  }
  const url = inside(path.relative(dest, portable ? to : from));
  manifest.push({ file: filename, bytes: size, sha256: digest });
  return url;
}
const output = (name, body) => fs.writeFileSync(path.join(dest, name), body);
const local = (name) => read(path.join(__dirname, name));
const cast = data(path.join(bench, "bench-light.json"));
const studio = data(path.join(light, "report.json"));
const worlds = data(path.join(optics, "report.json"));
for (let log of [cast, studio, worlds]) assert.deepEqual(log.errors, []);
const comparison = pairs.map(([key, title, note]) => {
  const match = (version) => cast.checks.find((v) => v.version === version && v.name === key);
  const a = match("v7"),
    b = match("v8");
  for (let prop of ["shot", "proj", "eye", "lights", "width", "height"])
    assert.deepEqual(a[prop], b[prop], key + " " + prop);
  const frames = [a, b].map((p) => {
    const f = path.join(bench, p.file);
    assert.equal(sha(f), p.sha256, p.file);
    return link(f, "bench/" + p.file);
  });
  return { key, title, note, frames, stats: [a, b].map((p) => [p.triangles, p.calls]) };
});
const booth = stills.map(([key, title, note]) => {
  const row = studio.views[key];
  assert(row && row.tier === 2, key);
  return {
    key,
    title,
    note,
    frames: [link(path.join(light, key + "-print.jpg"), "light/" + key + ".jpg")],
  };
});
// Parse the static menus as data, never execute application source as JS.
const menu = read(file("app/world-shot.tsx"));
const names = Object.fromEntries(
  [...read(file("lib/applications.ts")).matchAll(/id: "(\w+)",\s+title: "([^"]+)"/g)].map((m) => [
    m[1],
    m[2],
  ]),
);
const payload = option("payload") ? dir("payload") : null;
const equipmentNames = Object.fromEntries(
  [
    ...read(file("app/rig-cameras.tsx"))
      .split("const views =")[0]
      .matchAll(/^\s+(\w+): "([^"]+)",/gm),
  ].map((m) => [m[1], m[2]]),
);
const captures = payload ? data(path.join(payload, "payload-flow.json")) : null;
if (captures) {
  assert.deepEqual(captures.issues, []);
  assert.deepEqual(captures.errors, []);
}
const scenes = [
  ...menu.matchAll(/\b(\w+): \{\s+views: (\[.+\]),\s+options: (\[.+\]),\s+note: (".+"),/g),
].map((m) => {
  const key = m[1],
    views = JSON.parse(m[2]),
    variants = JSON.parse(m[3]),
    note = JSON.parse(m[4]),
    title = names[key];
  assert(title && views.length === 4 && variants.length >= 2, key);
  const frames = views.flatMap((_, c) =>
    variants.map((_, v) => {
      const record = worlds.frames.find(
        (row) => row.id === key && row.camera === c && row.variant === v && row.w === 920,
      );
      assert(record && record.contrast > 1, "No full render of " + key + " " + c + " " + v);
      return link(
        path.join(optics, key + "-" + c + v + "-920.jpg"),
        "worlds/" + key + "-" + c + v + ".jpg",
      );
    }),
  );
  const video = link(file("public/worlds/previews/" + key + ".mp4"), "worlds/" + key + ".mp4");
  let equipment;
  if (payload) {
    const shot = "tw-1440x900-" + key + "-follow";
    assert(
      captures.steps.some((s) => s.name === shot),
      "Missing recorded control step " + shot,
    );
    const label = equipmentNames[key];
    assert(label, "Missing equipment name " + key);
    equipment = { label, src: link(path.join(payload, shot + ".jpg"), "platform/" + key + ".jpg") };
  }
  return { key, title, note, views, variants, frames, video, equipment };
});
assert.equal(scenes.length, 13, "The scene catalogue changed");
assert.equal(scenes.flatMap((x) => x.frames).length, 116, "The shot list changed");
const work = tasks.map(([key, title, note]) => {
  const frames = ["", "phone-"].map((prefix) =>
    link(file("public/docs/figures/" + prefix + key + "-zh.jpg"), "desk/" + prefix + key + ".jpg"),
  );
  return { key, title, note, frames };
});
// Optional paired captures are supplied by the independent UI tests.
// Refuse to illustrate a step for which the browser reported a failure.
for (const [key, account, prefix, phase, title, note] of [
  [
    "inset",
    "inset",
    "tw-",
    "flick",
    "停靠平台小窗",
    "進入沉浸模式。握住把手向左上快甩，讓平台停靠在角落。慢拖可以自由放置，雙點把手復位。",
  ],
  [
    "rail",
    "review-rail",
    "tw-free-",
    "fine",
    "找出最快的一刻",
    "即時回看時，點橘色菱形跳到球速峰值。沿著時間尺往上拉開，再左右滑動，就能慢慢找出轉折點。",
  ],
  [
    "compare",
    "compare",
    "tw-",
    "compare",
    "回放雙點比對",
    "在工程臺回放時固定 A，再拖曳時間尺移動 B。青色輪廓標出 A 的台面位置。從 A 到 B，哪一支致動器縮得最多？",
  ],
]) {
  if (!option(key)) continue;
  const folder = dir(key);
  const record = data(path.join(folder, account + ".json"));
  assert(
    !record.errors.length && !record.issues.length,
    "Check " + account + " before including it",
  );
  const frames = ["1440x900", "390x844"].map((size, i) => {
    const id = prefix + size;
    const test = record.checks.find((v) => v.key === id);
    if (key === "compare") {
      // paired-replay captures this frame at the end of the recording,
      // before the selected actuator changes or A/B are swapped.
      const end = test?.tests.find((s) => s.label === "end");
      assert(
        end?.ghost &&
          end.field === "length" &&
          end.A === end.ref &&
          end.B === end.end &&
          end.A < end.B &&
          !end.issues.length &&
          end.rows.length === 6,
        "Missing valid A/B comparison " + id,
      );
    } else
      assert(
        test?.samples.some((s) => s.name === phase),
        "Missing " + id + "-" + phase,
      );
    return link(
      path.join(folder, id + "-" + phase + ".jpg"),
      "desk/" + (i ? "phone-" : "") + key + ".jpg",
    );
  });
  work.push({ key, title, note, frames });
}
const media = {};
const fonts = ["barlow-condensed-bold-italic.woff2", "ibm-plex-mono.woff2"];
for (let f of fonts) media[f] = link(file("public/type/" + f), "type/" + f);
media.logo = link(file("public/stage/mark.png"), "mark.png");
media.icon = link(file("public/stage/favicon.png"), "favicon.png");
if (option("clip")) media.clip = link(file(option("clip")), "director.mp4");
if (option("ocean")) media.ocean = link(file(option("ocean")), "ocean.mp4");
if (option("flight")) media.flight = link(file(option("flight")), "flight.mp4");
const groups = [
  { name: "機構對照", code: "A", items: comparison },
  { name: "攝影棚", code: "B", items: booth },
  { name: "應用場景", code: "C", items: scenes },
  { name: "操作實例", code: "D", items: work },
];
const summary = option("results") ? data(file(option("results"))) : null;
const book = { groups, media, summary };
const replace = (html, key, value) => html.replaceAll("%%" + key + "%%", () => value);
let html = local("index.html");
html = replace(html, "CSS", local("atlas.css"));
for (let [key, value] of Object.entries(media)) html = replace(html, key, value);
html = replace(html, "BOOK", JSON.stringify(book).replaceAll("<", "\\u003c"));
html = replace(html, "JS", local("atlas.js"));
assert(!html.includes("%%"), "Unresolved template expression");
const legal = [
  "LICENSE",
  "public/type/Barlow-LICENSE.txt",
  "public/type/Plex-LICENSE.txt",
  "public/stage/credits.txt",
  ...scenes.flatMap((s) =>
    fs
      .readdirSync(file("public/worlds", s.key))
      .filter((f) => /\.txt$/.test(f))
      .map((f) => "public/worlds/" + s.key + "/" + f),
  ),
];
const header =
  "HEXAMOTION · V8\nVisual review / Gallery\nThe simulator, its models and these captures include third-party elements. The notices below apply to their respective assets.\n";
output(
  "credits.txt",
  header + legal.map((f) => "\n\n— " + f + " —\n\n" + read(file(f))).join("\n"),
);
output(
  "inventory.json",
  JSON.stringify({ source: "HEXAMOTION V8 optical atlas", portable, assets: manifest }, null, 2) +
    "\n",
);
output("index.html", html);
console.log(
  "Visual review",
  manifest.length,
  "assets",
  Math.round((manifest.reduce((a, b) => a + b.bytes, 0) / 1e6) * 10) / 10,
  "MB",
  portable ? "portable" : "linked",
);
