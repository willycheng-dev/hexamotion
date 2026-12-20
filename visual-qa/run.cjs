// Serial worker. Mixing GPU runs makes frame timings hard to interpret.
// Results point to the exact bundle that ran, including local uncommitted builds.
const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const crypto = require("node:crypto");
const { plan, cleanKeys } = require("./plan.cjs");
const { render } = require("./report.cjs");
const root = path.resolve(__dirname, "..");

function revision() {
  const git = (...args) =>
    cp.spawnSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true });
  return {
    commit: git("rev-parse", "HEAD").stdout?.trim() || null,
    dirty: !!git("status", "--porcelain", "--untracked-files=normal").stdout?.trim(),
  };
}
function tree(dir, recursive = true) {
  return fs
    .readdirSync(dir, { recursive, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join("/"));
}
function fingerprint(dir, names = tree(dir)) {
  const hash = crypto.createHash("sha256");
  names.sort();
  let bytes = 0;
  for (const file of names) {
    const raw = fs.readFileSync(path.join(dir, file));
    const digest = crypto.createHash("sha256").update(raw).digest("hex");
    hash.update(file + "\0" + digest + "\n");
    bytes += raw.length;
  }
  return { sha256: hash.digest("hex"), files: names.length, bytes };
}
// Several probes observe Three and Rapier in Vite. Dist alone cannot
// establish that the source observed on those passes remained identical.
// Restrict the inventory to product inputs and reviewed QA scripts. Never
// walk package stores, credentials, VCS data or past evidence folders.
function sourceFingerprint() {
  const files = [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "index.html",
    "lab.html",
    "vite.config.ts",
    "tsconfig.json",
  ];
  for (const dir of ["app", "lib", "public", "scripts", "tests"]) {
    for (const name of tree(path.join(root, dir))) files.push(dir + "/" + name);
  }
  for (const dir of ["visual-qa", "visual-qa/atlas"]) {
    for (const name of tree(path.join(root, dir), false))
      if (
        /\.(?:cjs|mjs|js|py|css|html)$/.test(name) ||
        name === "package-lock.json" ||
        name === "package.json"
      )
        files.push(dir + "/" + name);
  }
  return fingerprint(root, files);
}
function settings(logId) {
  const env = { ...process.env };
  for (const key of cleanKeys) delete env[key];
  env.QA_OUT = path.resolve(env.QA_OUT || path.join(__dirname, "results", logId));
  env.HEX_DIST = path.resolve(env.HEX_DIST || path.join(root, "dist"));
  const index = path.join(env.HEX_DIST, "index.html");
  if (!fs.existsSync(index)) throw Error("Build the bilingual dist first");
  const match = fs
    .readFileSync(index, "utf8")
    .match(/data-films="(\/(?:[\w.-]+\/)*)worlds\/previews\/"/);
  const base = match?.[1] || "/hexamotion/";
  env.PAGES_BASE_PATH = (env.PAGES_BASE_PATH || base).replace(/\/*$/, "/");
  if (match && base !== env.PAGES_BASE_PATH)
    throw Error(
      "The built document uses " + base + " but PAGES_BASE_PATH is " + env.PAGES_BASE_PATH,
    );
  if (!env.HEXAMOTION_CHROMIUM && process.platform === "win32") {
    const exe = path.join(
      process.env.ProgramFiles,
      "Google",
      "Chrome",
      "Application",
      "chrome.exe",
    );
    if (fs.existsSync(exe)) env.HEXAMOTION_CHROMIUM = exe;
  }
  env.HEXAMOTION_PLAYWRIGHT =
    env.HEXAMOTION_PLAYWRIGHT || path.dirname(require.resolve("playwright"));
  if (fs.existsSync(env.QA_OUT))
    throw Error("Use a new QA_OUT. Existing evidence will not be overwritten.");
  return env;
}
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
function verify(step, out) {
  const files = step.id === "flows" ? ["desk", "wide", "phone"] : [step.json];
  const paths = files.map((name) => path.join(out, name + ".json"));
  const findings = [],
    warnings = [];
  let states = 0;
  for (const file of paths) {
    if (!fs.existsSync(file)) {
      findings.push("Missing " + path.basename(file));
      continue;
    }
    const result = read(file);
    if (!result || !Object.keys(result).length) {
      findings.push("Empty " + path.basename(file));
      continue;
    }
    for (const key of ["issues", "errors", "bad", "failed", "problems", "failures"]) {
      if (result[key]?.length) findings.push(key + " × " + result[key].length);
    }
    if (result.warnings?.length) warnings.push(result.warnings.length + " notices");
    if (step.id === "engines") {
      for (const name of ["webkit", "firefox"]) {
        if (!result[name]?.pass) findings.push(name);
        states += result[name]?.layouts?.length || 0;
      }
    } else if (step.id === "gate") states += result.total;
    else if (step.id === "motion") {
      for (const runs of Object.values(result))
        for (const sample of runs) {
          states++;
          if (sample.positions.length !== 1 || sample.readouts < 2)
            findings.push("Frozen or shifted surface");
          if (sample.max > 50) warnings.push("Animation gap > 50 ms");
        }
    } else if (step.id === "endurance" || step.id === "soak") {
      for (const screen of result.screens) {
        states += screen.runs.length;
        if (screen.runs.length !== 13 || new Set(screen.runs.map((r) => r.id)).size !== 13)
          findings.push(screen.code + " incomplete");
        if (step.id === "soak")
          for (const run of screen.runs) {
            if (
              run.elapsed < 180000 ||
              !run.drags ||
              run.moves < 360 ||
              run.missed ||
              run.layouts.length !== 1
            )
              findings.push(run.id + " sustained input incomplete");
          }
      }
    } else if (step.group !== "classic") {
      const cases =
        result.checks ??
        result.rows ??
        result.steps ??
        result.cases ??
        result.records ??
        result.results ??
        result.observations ??
        result.frames;
      if (cases) {
        const list = Object.values(cases);
        states += list.length;
        const missing = list.filter(
          (s) => s?.issues?.length || s?.fails?.length || s?.problems?.length || s?.bad?.length,
        );
        if (missing.length) findings.push(missing.length + " failed states");
        if (!list.length) findings.push("No measured states");
      }
    }
  }
  return { findings, warnings, states: states || null, files: paths.map((p) => path.basename(p)) };
}
function execute(step, env, baseOut) {
  const out = path.join(baseOut, step.folder);
  const log = path.join(baseOut, "logs", step.id + ".log");
  fs.mkdirSync(out, { recursive: true });
  const options = Object.fromEntries(
    Object.entries(step.env)
      .filter(([, v]) => v)
      .map(([k, v]) => [k, String(v)]),
  );
  const start = Date.now();
  const fd = fs.openSync(log, "wx");
  let proc;
  try {
    proc = cp.spawnSync(process.execPath, [path.join(__dirname, step.script)], {
      env: {
        ...env,
        ...options,
        // The long take is the replayable reference for inspecting audio,
        // frame cadence and file integrity even in the low-space preset.
        QA_EVIDENCE: step.id === "long-take" ? "all" : env.QA_EVIDENCE,
        QA_OUT: out,
        QA_CASE_ID: step.id,
      },
      cwd: root,
      stdio: ["ignore", fd, fd],
      windowsHide: true,
      timeout: step.id === "soak" ? 5400000 : 3600000,
    });
  } finally {
    fs.closeSync(fd);
  }
  const wallMs = Date.now() - start;
  let summary;
  try {
    summary = verify(step, out);
  } catch (err) {
    summary = { findings: [err.message], warnings: [], files: [] };
  }
  const status = proc.status ?? 2;
  const pass = status === 0 && !summary.findings.length;
  if (!pass) {
    const lines = fs.readFileSync(log, "utf8").trim().split(/\r?\n/);
    console.error(lines.slice(-12).join("\n").slice(-1120));
  }
  return {
    ...summary,
    pass,
    status,
    signal: proc.signal,
    error: proc.error?.message,
    wallMs,
    group: step.group,
    folder: step.folder,
    options,
  };
}
function main() {
  const args = process.argv.slice(2),
    tests = plan(args);
  if (args.includes("--list")) {
    for (const group of [...new Set(tests.map((t) => t.group))])
      console.log(
        group,
        tests
          .filter((t) => t.group === group)
          .map((t) => t.id)
          .join(","),
      );
    return;
  }
  const logId = new Date().toISOString().replace(/[:.]/g, "-"),
    env = settings(logId),
    out = env.QA_OUT;
  const build = fingerprint(env.HEX_DIST),
    source = sourceFingerprint();
  const result = {
    ...revision(),
    node: process.version,
    platform: process.platform,
    mode: env.QA_NATIVE ? "default-gpu" : "swiftshader",
    time: logId,
    flags: args,
    downloads: ["sample", "digest"].includes(env.QA_EVIDENCE) ? env.QA_EVIDENCE : "all",
    screenshots: env.QA_PHOTOS === "sample" ? "sample" : "all",
    keepScreenshots:
      env.QA_PHOTOS === "sample"
        ? tests.filter((t) => env.QA_KEEP_PHOTOS?.split(",").includes(t.id)).map((t) => t.id)
        : [],
    base: env.PAGES_BASE_PATH,
    build,
    source,
    requested: tests.map((t) => t.id),
    steps: {},
    results: {},
    completed: false,
  };
  const save = () => {
    fs.writeFileSync(path.join(out, "run.json"), JSON.stringify(result, null, 2));
    render(out, result);
  };
  fs.mkdirSync(path.join(out, "logs"), { recursive: true });
  save();
  console.log("Evidence", out, build.sha256.slice(0, 12), result.base);
  let interrupted = false;
  for (const [i, test] of tests.entries()) {
    console.log(i + 1 + "/" + tests.length, test.group, test.id);
    const info = execute(test, env, out);
    result.steps[test.id] = info.status;
    result.results[test.id] = info;
    save();
    console.log(
      info.pass ? "PASS" : "FAILED",
      test.id,
      info.states || "",
      (info.wallMs / 1000).toFixed(1) + "s",
      info.findings.join(", "),
      info.warnings.length ? "Review notices" : "",
    );
    if (info.signal === "SIGINT") {
      interrupted = true;
      break;
    }
  }
  result.finished = new Date().toISOString();
  result.buildUnchanged = build.sha256 === fingerprint(env.HEX_DIST).sha256;
  result.sourceUnchanged = source.sha256 === sourceFingerprint().sha256;
  result.unchanged = result.buildUnchanged && result.sourceUnchanged;
  result.completed =
    !interrupted && Object.keys(result.results).length === tests.length && result.unchanged;
  const failed = Object.entries(result.results)
    .filter(([, s]) => !s.pass)
    .map(([id]) => id);
  save();
  if (!result.buildUnchanged)
    console.error("The build changed during the run. Repeat on a fixed copy.");
  if (!result.sourceUnchanged)
    console.error("Source files or QA scripts changed during the run. Repeat on a fixed copy.");
  console.log(
    "Summary",
    path.join(out, "index.html"),
    result.completed ? "" : "incomplete",
    failed.length ? "Review " + failed.join(", ") : "",
  );
  process.exitCode =
    !result.completed || failed.some((f) => f !== "gate") ? 2 : failed.length ? 1 : 0;
}
if (require.main === module) main();
module.exports = { plan, verify, fingerprint, sourceFingerprint };
