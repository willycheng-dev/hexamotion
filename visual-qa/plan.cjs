// Recipes are closed lists. No environment choices are carried over from
// an interactive per-scene investigation. Each new script gets a fresh dir.
const baseline = [
  "gesture-layout",
  "lessons",
  "flows",
  "free",
  "scenes",
  "sizes",
  "edges",
  "studio",
  "motion",
  "micro-motion",
  "interactions",
  "previews",
  "interruptions",
  "gallery-layout",
  "keyboard",
  "tablet",
  "gate",
];
const worlds =
  "flight,driving,marine,seismic,optics,docking,rail,cinema,camera,balance,machining,vibration,photonics";
const core = "1440x900,390x844,844x390";
const common = core + ",320x480,568x320,768x1024";
const wide = common + ",280x600,653x280,761x651,800x600,1024x768,1280x720,932x430";
const journey = common + ",280x600,1024x768";
const contact = wide + ",457x458,534x535,641x479";
const languages = "zh-Hant,en";
const colors = "zh-Hant";
const panels = "pose,actuators,tasks,launch,overview,ball,physics,inspector";
const extra =
  "tasks.jog,tasks.circle,launch.xyz,launch.velocity,overview.motors,overview.health,physics.body,physics.system,inspector.values,inspector.fault,ball.detail,ball.tracking";
const groups = [
  "classic",
  "v8",
  "full",
  "performance",
  "engines",
  "soak",
  "interaction",
  "cross-input",
];
const cleanKeys =
  "STILLS SECONDARY INSET_SAFETY QA_WAV ROAD_COMPARE REPEAT COMPARE QA_MOVES QA_GAP QA_QUALITIES PORTRAITS PRINT_AA RIG_CAMERAS TAKES SWATCHES PAYLOADS LEVELS ART PAYLOAD_ANGLES WRITE_ART OBSERVE MBPS RTT SWEEP DISPLAYS AUDIT_PIXELS CONTACT INPUT PLANE TRANSPORT PHONE REAR THUMBS TIER TIMES ACTIVE ANGLES AUDIT_DRAG BADLIGHT BRAKE CASES COMPLETE CPU DESKTOP DPR DRY ENGINES EVENTS EVERY EXPIRE EXTENDED FILES FLOWS FPS FULL GROUPS GX INPUT_LOG INTRO LAPS LAYOUT_ONLY LOCALE LOG_SNAPS MATERIALS MAZES MOTION MOUSE NORMAL NOPLAY NO_CODECS NO_PARALLEL ONLY PANEL PANES PATHS PHOTO_ONLY POSTERS PRINT PROFILE QA_LIVE QUALITY RESTORE SAMPLE SECONDS SHARE SHEETS SHOTS SIZES STAGE START STATES STOP TAKE_SECONDS TIMELINE TOUCH TRACE UNCACHED VERBOSE VIEWS VP8 WAIT WARM WORLDS ZOOM_ONLY".split(
    " ",
  );

function recipes(full) {
  const all = [];
  for (const id of baseline)
    all.push({
      id,
      script: id + ".cjs",
      folder: "",
      group: "classic",
      env: {},
      json: id === "flows" ? "desk" : id,
    });
  const make =
    (group) =>
    (id, env = {}, key = id, json = key) =>
      all.push({
        id,
        script: key + (/\.mjs$/.test(key) ? "" : ".cjs"),
        folder: id,
        group,
        env,
        json,
      });
  const run = make("v8"),
    matrix = make("full"),
    perf = make("performance");
  const layout = full
    ? { FULL: 1, DRY: 1, PRINT: 1, LOG_SNAPS: 1 }
    : { ONLY: common, DRY: 1, LOG_SNAPS: 1 };
  const action = { ONLY: full ? journey : core, LOCALE: full ? languages : colors, DRY: 1 };
  run("photo-index", {});
  run("surface-ready", {
    ONLY: full ? common : core,
    START: full
      ? "manual,flight,hold,free,engineering,path,maze,film,challenge"
      : "manual,flight,hold,free,engineering",
    DRY: 1,
  });
  run("launch", full ? { FULL: 1, DRY: 1 } : { ONLY: common });
  run(
    "operators",
    full
      ? { ONLY: journey, LOCALE: languages }
      : {
          ONLY: core,
          START: "manual,marine,catalog,free,engineering,film",
        },
  );
  run("startup", {
    ONLY: full ? journey : core,
    LOCALE: full ? languages : colors,
    FULL: full ? 1 : 0,
    DRY: 1,
  });
  run("clearance", { ONLY: full ? wide : common, LOCALE: full ? languages : colors, DRY: 1 });
  run("scene-ready", {
    ONLY: full ? common : core,
    LOCALE: full ? languages : colors,
    PATHS: "cold,hold,brake,exit,fail,study,immerse",
    DRY: full ? 1 : 0,
  });
  run("bridge", { ONLY: full ? common : core, LOCALE: full ? languages : colors });
  run("servo-readings", { ONLY: full ? journey : core, LOCALE: full ? languages : colors });
  run("settings");
  run("meters");
  run("commands");
  run("callouts", { DRY: 1 });
  run("tool-labels", {
    ONLY: full ? common + ",280x600,653x280,457x458,534x535,761x651" : "390x844,844x390,320x480",
    LOCALE: full ? languages : colors,
    DRY: 1,
  });
  run("focus");
  run("travel", { ONLY: full ? wide : common, DRY: 1 });
  run("readouts", { ONLY: (full ? wide : common) + ",400x800", DRY: 1 });
  run("camera-travel", {
    ONLY: full ? common : core,
    WORLDS: full ? "flight,driving,marine,docking,balance" : "flight,marine",
    DRY: 1,
  });
  run("focus-fit", full ? { FULL: 1 } : { ONLY: common + ",280x600" });
  run("expanded", { FULL: full ? 1 : 0, LOCALE: full ? languages : colors, DRY: 1 });
  run("hud", {
    ONLY: full ? common + ",280x600,653x280" : "390x844,844x390",
    LOCALE: full ? languages : colors,
    DRY: 1,
  });
  run("studio-fit", layout, "studio-fit", "windows");
  run("studio-flow", action);
  run("payload-flow", { ...action, EVERY: 1 });
  run("sheets", layout, "sheets", "windows");
  run("tools", { ...layout, SHEETS: "tools" }, "sheets", "windows");
  run("tutorial", { ...layout, SHEETS: "help", START: "marine" }, "sheets", "windows");
  run("practice", action);
  run("paired-mouse", {
    DESKTOP: 1,
    ONLY: "1440x900",
    DRY: 1,
    WORLDS: full ? worlds : "flight,marine,docking,cinema",
  });
  run("angles", { ANGLES: "full", ONLY: full ? "" : "1440,390,844" });
  run("playroom", layout);
  const picker = {
    ONLY: full ? common + ",280x600,653x280" : core,
    FILES: 1,
    LOCALE: full ? languages : colors,
    DRY: 1,
  };
  const tiles = { LOCALE: full ? languages : colors, FULL: full ? 1 : 0, DRY: 1 };
  run("take-picker", picker);
  run("take-fit", tiles);
  matrix("brace-views", { ...picker, START: "seismic" }, "take-picker", "take-picker");
  matrix("brace-fit", { ...tiles, START: "seismic" }, "take-fit", "take-fit");
  run("play-input", {
    DRY: 1,
    ONLY: full ? "" : "1440,390,844",
    LOCALE: full ? languages : colors,
  });
  run("score-run", full ? {} : { CASES: "center,slalom,tide" });
  run("workspace", full ? { FULL: 1, DRY: 1 } : { ONLY: common, PANES: panels, DRY: 1 });
  run("engineering", action);
  run("plot", { ...action, COMPLETE: 1 });
  run("scope-hands", {
    FILES: full ? 1 : "",
    ONLY: full ? common + ",280x600,653x280,1024x768" : "390x844,568x320,1440x900",
    LOCALE: full ? languages : colors,
    DRY: 1,
  });
  run("scope-fit", {
    ONLY: "390x844",
    LOCALE: full ? languages : colors,
    DRY: 1,
    FULL: full ? 1 : 0,
  });
  run("lab-windows", layout, "lab-windows", "windows");
  run("datum", layout, "datum", "windows");
  run("calibrate", action);
  run("lab-tabs", layout, "lab-tabs", "windows");
  run("guides", layout, "guides", "windows");
  run("experiments", action);
  run("director", layout, "director", "windows");
  run("camera", {
    ONLY: core,
    START: "marine",
    FLOWS: "edit,still,shoot,replay,brake,frames,stills",
    DRY: 1,
  });
  run("recorder-setup", {
    ONLY: full ? core + ",320x480,568x320" : "390x844",
    LOCALE: full ? languages : colors,
    DRY: 1,
  });
  run("reference", layout, "reference", "reader");
  run("print-reader", { DRY: 1 });
  run("manual-plates", {
    ONLY: full ? common : core,
    ...(full ? { FULL: 1 } : {}),
    LOCALE: full ? languages : colors,
    DRY: 1,
  });
  run(
    "read-actions",
    {
      ONLY: full ? common : core,
      EVERY: full ? 1 : 0,
      FILES: 1,
      LOCALE: full ? languages : colors,
      DRY: 1,
    },
    "read-actions",
    "reading",
  );
  run("disconnect", { ONLY: full ? common : core, DRY: 1 });
  run("context", {
    ONLY: full ? core : "390x844",
    GX: "marine:both,flight:world,free:platform,engineering:platform,film:world",
    DRY: 1,
  });
  matrix(
    "posters",
    { STATES: "loading", POSTERS: "all", ONLY: contact, DRY: 1 },
    "launch",
    "launch",
  );
  matrix(
    "sequential",
    { ONLY: "320x480,844x390", NO_PARALLEL: 1, PATHS: "cold,study,immerse" },
    "scene-ready",
    "scene-ready",
  );
  matrix(
    "all-worlds",
    { ONLY: wide, DRY: 1, LOG_SNAPS: 1, WORLDS: "all" },
    "studio-fit",
    "windows",
  );
  matrix(
    "mouse",
    { MOUSE: 1, ONLY: common + ",280x600", AUDIT_DRAG: 1, DRY: 1 },
    "focus-fit",
    "focus-fit",
  );
  matrix(
    "controls",
    {
      ONLY: wide,
      WORLDS: worlds,
      SHEETS: "help",
      VIEWS: "single,pair,instrument",
      DRY: 1,
      LOG_SNAPS: 1,
    },
    "sheets",
    "windows",
  );
  matrix(
    "lessons-rig",
    { ONLY: wide, SHEETS: "help", START: "manual", DRY: 1, LOG_SNAPS: 1 },
    "sheets",
    "windows",
  );
  matrix(
    "short-racks",
    {
      ONLY: "320x320,340x319,353x380,374x319,375x320,391x319,392x320,393x321,400x355,412x351,420x352,425x360,429x279,430x280,431x281,434x334,440x320,441x320,442x320,442x364,442x365,442x366,443x320,449x319,450x319,451x319,440x386,441x387,441x388,459x365,460x319,480x320,540x300,653x280",
      PANES: "pose,overview,overview.motors,overview.health,actuators,launch",
      DRY: 1,
      PRINT: 1,
    },
    "workspace",
    "workspace",
  );
  matrix("short-flow", {
    ONLY: "320x320,392x320,429x279,441x387,442x365,449x319,653x280",
    DRY: 1,
    LOCALE: languages,
  });
  matrix(
    "panes",
    { ONLY: wide, PANES: panels + "," + extra, DRY: 1, PRINT: 1 },
    "workspace",
    "workspace",
  );
  matrix(
    "long-take",
    { ONLY: "1440x900", START: "driving", FLOWS: "shoot", TAKE_SECONDS: 15, TRACE: 1, DRY: 1 },
    "camera",
    "camera",
  );
  matrix(
    "archive",
    { ONLY: "1440x900,390x844", LOCALE: "en", START: "free,engineering", FLOWS: "follow", DRY: 1 },
    "camera",
    "camera",
  );
  matrix(
    "framing",
    { ONLY: "390x844,844x390", START: "driving", FLOWS: "arrange", DRY: 1 },
    "camera",
    "camera",
  );
  matrix(
    "fallback",
    { ONLY: "390x844", START: "driving", FLOWS: "cold", NO_CODECS: 1, DRY: 1 },
    "camera",
    "camera",
  );
  matrix(
    "prints",
    {
      ONLY: "320x480,844x390,768x1024,1440x900",
      LOCALE: "en",
      START: "seismic",
      FLOWS: "stills",
      PHOTO_ONLY: 1,
      SHARE: 1,
      DRY: 1,
    },
    "camera",
    "camera",
  );
  matrix(
    "restoration",
    {
      ONLY: "320x480,844x390",
      GX: "camera:both,film:world,free:platform",
      EXPIRE: 1,
      BRAKE: 1,
      RESTORE: "event",
      DRY: 1,
    },
    "context",
    "context",
  );
  matrix(
    "optics",
    {
      SHOTS: worlds,
      VIEWS: "all",
      SIZES: "920x520,390x540",
      DISPLAYS: 1,
      AUDIT_PIXELS: 1,
      CONTACT: 1,
      REAR: 1,
      PLANE: 1,
      TRANSPORT: "long",
    },
    "world-view.mjs",
    "report",
  );
  matrix("print-stage", { PRINT_AA: 1, SHOTS: "hero,lab,joint,ultra,film" }, "optics", "report");
  matrix(
    "print-worlds",
    { PRINT_AA: 1, SHOTS: worlds, VIEWS: "0.0,1.1,2.1,3.0", SIZES: "532x320" },
    "world-view.mjs",
    "report",
  );
  matrix("continuity", { SAMPLE: 84, DRY: 1 }, "continuity.mjs", "continuity");
  matrix(
    "synchrony",
    { ONLY: core, WORLDS: "all", SAMPLE: 1750 },
    "presentation.mjs",
    "presentation",
  );
  perf(
    "control-path",
    {
      ONLY: core,
      WORLDS: full ? "all" : "flight,driving,marine,seismic",
      QA_QUALITIES: "economy,high",
      QA_MOVES: 32,
      QA_GAP: 32,
    },
    "control-path.mjs",
    "control-path",
  );
  perf("cache", { DRY: 1 });
  perf("density");
  perf("transfer", { WORLDS: "all" });
  perf("first-light", {
    NORMAL: 1,
    LAPS: 2,
    ONLY: "1440x900",
    WORLDS: "flight,driving,marine,rail",
  });
  perf("endurance", { ONLY: core, WORLDS: "all", SECONDS: 16, WARM: 3, ACTIVE: 1050, DRY: 1 });
  make("soak")(
    "soak",
    { ONLY: "1440x900", WORLDS: "all", SECONDS: 180, WARM: 4, SWEEP: 1, ACTIVE: 43, DRY: 1 },
    "endurance",
    "endurance",
  );
  make("engines")("bitmap-life", { ENGINES: "chromium,webkit,firefox" });
  make("engines")("engines", {
    EXTENDED: 1,
    ONLY: "1440x900,390x844,320x480,568x320,844x390,768x1024,1366x768",
  });
  // High-precision pointer, compositing and audio probes. Run independently
  // of the classic recipes to keep daily reviews short on software renderers.
  const touch = make("interaction");
  touch("heading-order", { STILLS: 1 }, "heading-order", "heads");
  const inputs = { ONLY: journey + ",653x280", LOCALE: languages, STILLS: 1 };
  touch("release-events", { ONLY: "1440x900", STILLS: 1 }, "release-events", "last-point");
  touch("catalog-grab", { ONLY: common + ",653x280" }, "catalog-grab", "entry-grab");
  touch("paired-replay", inputs, "paired-replay", "compare");
  touch("replay-layout", { LOCALE: languages }, "replay-layout", "grid-pair");
  touch("floating-rig", inputs, "floating-rig", "inset");
  touch(
    "inset-retry",
    { ...inputs, NO_PARALLEL: 1, PATHS: "cold,study,immerse", INSET_SAFETY: 1 },
    "scene-ready",
    "scene-ready",
  );
  touch("replay-time", inputs, "replay-time", "review-rail");
  touch("catalog-open", { COMPARE: "native,reduce", REPEAT: 3 }, "catalog-open", "first-open");
  touch("sound-channels", {}, "sound-channels", "audio-sweep");
  const other = make("cross-input");
  other("inset-engines", { ONLY: core, LOCALE: languages }, "inset-engines", "engine-inset");
  for (const secondary of ["webkit", "firefox"]) {
    const commonInput = { ONLY: core, LOCALE: colors, SECONDARY: secondary };
    other("pair-" + secondary, commonInput, "paired-replay", "compare");
    other("rail-" + secondary, commonInput, "replay-time", "review-rail");
  }
  return all;
}
function plan(argv) {
  const full = argv.includes("--full");
  const all = recipes(full);
  const filter = argv.find((s) => s.startsWith("--steps="));
  const flags = new Set([
    "--list",
    "--full",
    "--v8",
    "--classic",
    "--performance",
    "--engines",
    "--soak",
    "--interaction",
    "--cross-input",
    filter,
  ]);
  for (const arg of argv) if (!flags.has(arg)) throw Error("Unknown option " + arg);
  if (filter) {
    const selected = new Set(filter.slice(8).split(","));
    for (const key of selected)
      if (!all.some((test) => test.id === key)) throw Error("Unknown check " + key);
    if (selected.has("gate"))
      for (const key of ["flows", "free", "scenes", "sizes", "edges"]) selected.add(key);
    return all.filter((x) => selected.has(x.id));
  }
  const enabled = new Set(groups.filter((k) => argv.includes("--" + k)));
  if (full) enabled.add("v8");
  if (enabled.size === 0 || enabled.has("v8")) enabled.add("classic");
  if (argv.includes("--list")) return all;
  return all.filter((x) => enabled.has(x.group));
}
module.exports = { plan, cleanKeys };
