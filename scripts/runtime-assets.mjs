// The main module and the study worker consume the same self-contained ESM
// build of Rapier. Switching locale must not transfer the WASM payload again.
import { createHash } from "node:crypto";
import { readFile, writeFile, readdir, mkdir, copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const rapier = "@dimforge/rapier3d-compat";
const require = createRequire(import.meta.url);
/** Resolve as if from within a dependency, for packages pnpm does not hoist. */
const inside = (...chain) =>
  chain.reduce((from, name) => createRequire(from.resolve(name)), require);
const libraries = [
  ["react"],
  ["react-dom"],
  ["scheduler", createRequire(require.resolve("react-dom"))],
  ["three"],
  ["lucide-react"],
  [rapier],
  ["motion"],
  ["framer-motion", inside("motion")],
  ["motion-dom", inside("motion", "framer-motion")],
  ["motion-utils", inside("motion", "framer-motion")],
];

// Discover the package directory from its actual installed entry point.
// This also works with a pnpm store, conditional exports and unhoisted deps.
async function libraryNotice([name, resolve = require]) {
  let dir = path.dirname(resolve.resolve(name));
  for (;;) {
    const manifest = await readFile(path.join(dir, "package.json"), "utf8")
      .then(JSON.parse)
      .catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    if (manifest?.name === name) {
      const license = await readFile(path.join(dir, "LICENSE"), "utf8").catch(() =>
        readFile(path.join(dir, "LICENSE.md"), "utf8"),
      );
      return [name + " " + manifest.version, license.trim()].join("\n\n");
    }
    if (dir === path.dirname(dir)) throw Error("Missing license for " + name);
    dir = path.dirname(dir);
  }
}

async function writeNotices(output) {
  const adapted = await readFile("scripts/interface-notices.txt", "utf8");
  const modules = await Promise.all(libraries.map(libraryNotice));
  const rooms = await readdir("public/worlds", { withFileTypes: true });
  const worlds = rooms.filter(
    (entry) => entry.isDirectory() && !["views", "previews"].includes(entry.name),
  );
  const credits = worlds.map(({ name }) => "worlds/" + name + "/credits.txt").sort();
  await Promise.all(credits.map((name) => readFile(path.join("public", name))));
  const header = [
    "HEXAMOTION / Open-source software and asset notices",
    "Project license in LICENSE.txt",
    "Typeface licenses in type/Barlow-LICENSE.txt and type/Geist-LICENSE.txt",
    "Stage lighting in stage/credits.txt",
    "Scene assets and additional licenses alongside each credits file",
    ...credits,
    "",
    "The Rapier compatibility module is redistributed as ES module JavaScript.",
    "Packaging removes the source-map pointer. The embedded WebAssembly is unmodified.",
  ];
  await copyFile("LICENSE", path.join(output, "LICENSE.txt"));
  await writeFile(
    path.join(output, "third-party-notices.txt"),
    [header.join("\n"), adapted.trim(), ...modules].join("\n\n" + "-".repeat(64) + "\n\n") + "\n",
  );
}

export async function sharedRuntime() {
  const original = await readFile(new URL(import.meta.resolve(rapier)), "utf8");
  if (/\bfrom\s*['"]|\bimport\s*[(]/.test(original))
    throw Error("Expected self-contained Rapier bundle");
  const source = original.replace(/\n\/\/# sourceMappingURL=\S+\s*$/, "\n");
  const hash = createHash("sha256").update(source).digest("hex").slice(0, 16);
  const filename = "shared/rapier-" + hash + ".js";
  // Vite emits ordinary and worker scripts one directory below the site
  // root, in assets/. Keep imports relative on both URLs.
  function options() {
    return {
      external: [rapier],
      output: { paths: { [rapier]: "../" + filename } },
    };
  }
  return {
    filename,
    options,
    async write(output) {
      await mkdir(path.join(output, "shared"), { recursive: true });
      await Promise.all([writeFile(path.join(output, filename), source), writeNotices(output)]);
    },
  };
}
