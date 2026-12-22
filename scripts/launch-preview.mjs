import { readFileSync } from "node:fs";

// This page exists before either React bundle, the physics module or WebGL.
// The fallback also works when a site base path or the language changes.
// One unambiguous action per scene. These are direct *scene* gestures,
// before any optional fine-control instrument is opened.
const previews = [
  ["flight", "飛越山谷", "Flight", "下拉畫面，讓機鼻抬起", "Drag down to lift the nose", "down"],
  [
    "driving",
    "賽道駕駛",
    "Race circuit",
    "左右拖曳，帶賽車過彎",
    "Drag sideways to steer",
    "right",
  ],
  ["marine", "海浪補償", "Ship motion", "向上拖曳，拉高浪峰", "Drag up to raise the waves", "up"],
  [
    "seismic",
    "建築地震試驗",
    "Shake table",
    "向上拖曳，加大地震振幅",
    "Drag up for a stronger quake",
    "up",
  ],
  [
    "optics",
    "天文台副鏡校準",
    "Telescope",
    "拖曳畫面，將光點移到中心",
    "Drag to centre the spot",
    "right",
  ],
  [
    "docking",
    "太空站對接",
    "Orbital docking",
    "拖曳畫面，對準捕獲環",
    "Drag to align the rings",
    "right",
  ],
  ["rail", "列車過彎", "Tilting train", "向上拖曳，讓列車加速", "Drag up to accelerate", "up"],
  [
    "cinema",
    "動感放映廳",
    "Motion theatre",
    "向上拖曳，加強座椅動感",
    "Drag up for a wilder ride",
    "up",
  ],
  [
    "camera",
    "攝影棚防震測試",
    "Camera rig",
    "左右拖曳，調整防震增益",
    "Drag sideways to adjust gain",
    "right",
  ],
  [
    "balance",
    "平衡訓練",
    "Balance",
    "向上拖曳，增加腳下的位移",
    "Drag up for a longer slide",
    "up",
  ],
  [
    "machining",
    "五軸加工中心",
    "Machining",
    "向上拖曳，擴大刀路半徑",
    "Drag up for a wider cut",
    "up",
  ],
  [
    "vibration",
    "振動試驗",
    "Vibration test",
    "左右拖曳，找出共振頻率",
    "Drag to find resonance",
    "right",
  ],
  [
    "photonics",
    "光纖耦合",
    "Fibre coupling",
    "拖曳畫面，找出最亮的位置",
    "Drag to find peak power",
    "right",
  ],
];
const text = (en, zh) => `<span lang="en">${en}</span><span lang="zh-Hant">${zh}</span>`;
const status = (id, en, zh) => `<p class="launch-status" data-copy="${id}">${text(en, zh)}</p>`;
const chevron = (d) =>
  `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const list = (lang) =>
  previews
    .map(
      ([id, zh, en, twTip, enTip, direction], i) =>
        `<option value="${id}" data-drag="${direction}" data-gesture="${lang === "en" ? enTip : twTip}">${String(i + 1).padStart(2, "0")}　${lang === "en" ? en : zh}</option>`,
    )
    .join("");
// Executed as a tiny dependency-free inline script, including in case the
// language-specific bundle is blocked. Never autoplay or require sound.
function installPreview() {
  const el = document.getElementById("launch-preview");
  const get = (q) => el.querySelector(q);
  const video = get("video"),
    base = el.dataset.films;
  const picker = get("select:lang(" + document.documentElement.lang + ")") || get("select");
  const query = new URL(location.href).searchParams;
  const first = query.get("scene");
  const poster = get("img.launch-portrait");
  const home = poster.dataset.rig;
  poster.addEventListener("error", () => {
    if (poster.getAttribute("src") !== home) poster.src = home;
    else poster.parentElement.hidden = true;
  });
  const selected = [...picker.options].find((opt) => opt.value === first);
  if (selected) picker.value = first;
  if (selected && !["panel", "maze", "challenge", "reference"].some((key) => query.has(key))) {
    const title = selected.label.slice(2).trim();
    get(".launch-nameplate").textContent = title;
    get(".launch-index").textContent =
      String(picker.selectedIndex + 1).padStart(2, "0") +
      " / " +
      String(picker.length).padStart(2, "0");
    get(".launch-gesture").textContent = selected.dataset.gesture;
    el.dataset.drag = selected.dataset.drag;
    poster.alt = title;
    poster.src = base + picker.value + ".poster.webp";
  } else poster.src = home;
  let showing = false;
  function cue() {
    if (!showing) return;
    video.pause();
    video.poster = base + picker.value + ".poster.webp";
    video.src = base + picker.value + ".mp4";
    video.setAttribute("aria-label", picker.selectedOptions[0].label);
    get(".launch-file").href = video.src;
    get(".launch-count").textContent =
      String(picker.selectedIndex + 1).padStart(2, "0") +
      " / " +
      String(picker.length).padStart(2, "0");
    el.dataset.media = "video";
    get(".launch-name").textContent = picker.selectedOptions[0].label.slice(2).trim();
    video.load();
    update();
  }
  const play = get(".launch-watch");
  function update() {
    play.setAttribute("aria-pressed", String(!video.paused));
    const pause = Number.isFinite(video.duration) ? video.currentTime / video.duration : 0;
    play.style.setProperty("--progress", (pause * 100).toFixed(2) + "%");
  }
  play.addEventListener("click", () => {
    if (video.paused)
      video.play().catch((e) => {
        if (e.name !== "AbortError") el.dataset.media = "missing";
      });
    else video.pause();
  });
  for (const name of ["playing", "pause", "ended", "timeupdate", "loadedmetadata"])
    video.addEventListener(name, update);
  function state() {
    const failure = el.dataset.state.endsWith("error") || el.dataset.state === "webgl-unavailable";
    if (el.hidden || !failure) {
      if (showing) {
        video.pause();
        video.removeAttribute("src");
        video.load();
        showing = false;
        el.dataset.media = "still";
      }
      return;
    }
    if (!showing) {
      showing = true;
      cue();
    }
  }
  function step(inc) {
    picker.selectedIndex = (picker.selectedIndex + inc + picker.length) % picker.length;
    cue();
  }
  video.addEventListener("error", () => {
    if (showing && video.getAttribute("src")) el.dataset.media = "missing";
  });
  el.querySelectorAll("[data-turn]").forEach((btn) =>
    btn.addEventListener("click", () => step(Number(btn.dataset.turn))),
  );
  picker.addEventListener("change", cue);
  get(".launch-retry").addEventListener("click", () => location.reload());
  new MutationObserver(state).observe(el, {
    attributes: true,
    attributeFilter: ["hidden", "data-state"],
  });
  if (!el.hidden && el.dataset.state === "waiting") el.dataset.state = "loading";
  el.dataset.enhanced = "yes";
  state();
}
export function launchPreview() {
  let base = "/";
  return {
    name: "hexamotion-launch-preview",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml(html) {
      const style = readFileSync(new URL("./launch.css", import.meta.url), "utf8").replaceAll(
        "$BASE",
        base,
      );
      const films = base + "worlds/previews/";
      const content = `<section id="launch-preview" data-state="waiting" data-phase="module" data-films="${films}" aria-labelledby="launch-title">
        <div class="launch-frame">
          <div class="launch-copy">
            <div class="launch-id">
              <img alt="" width="44" height="44" src="${base}stage/mark.png">
              <div class="launch-word">HEXA<span>MOTION</span></div>
            </div>
            <h1 id="launch-title"><span class="launch-lab">${text("Six-axis motion lab", "六軸運動實驗室")}</span><span class="launch-nameplate"></span><small class="launch-index"></small></h1>
            <div class="launch-indicator" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
            <div class="launch-message" role="status" aria-live="polite">
              ${status("waiting", "The simulator requires JavaScript and WebGL 2. The manual and videos are still available.", "操作模擬器需要 JavaScript 與 WebGL 2。你仍可以查看手冊和場景短片。")}
              <p class="launch-status" data-copy="loading">
                <span data-phase="module">${text("Opening the studio…", "正在開啟攝影棚…")}</span>
                <span data-phase="physics">${text("Starting the physics engine…", "正在啟動物理引擎…")}</span>
                <span data-phase="rig">${text("Preparing the platform…", "正在準備平台模型…")}</span>
                <span data-phase="scene">${text("Loading scene assets…", "正在載入場景素材…")}</span>
                <span data-phase="frame">${text("Rendering the first frame…", "正在繪製第一個畫面…")}</span>
                <span class="launch-assets"></span>
              </p>
              ${status("module-error", "Load failed. Check your connection and retry, or watch a preview.", "無法載入模擬器。請確認網路連線後重試，也可以先看場景短片。")}
              ${status("webgl-unavailable", "WebGL 2 is unavailable. Enable hardware acceleration or watch a preview.", "目前無法使用 WebGL 2。請開啟硬體加速後重試，或先看場景短片。")}
              ${status("scene-error", "The 3D scene could not load. Retry, or choose a scene to preview.", "3D 畫面載入失敗。請重新載入，或選個場景觀看短片。")}
            </div>
            <nav class="launch-links">
              <button type="button" class="launch-retry">${text("Retry", "重新載入")}</button>
              <a lang="en" href="${base}docs/english.html?static=1">Manual</a>
              <a lang="zh-Hant" href="${base}docs/?static=1">系統手冊</a>
              <a lang="en" href="${base}verification.en.html?static=1">Test results</a>
              <a lang="zh-Hant" href="${base}verification.html?static=1">測試結果</a>
              <a class="launch-git" href="https://github.com/willycheng-dev/hexamotion">${text("Source on GitHub", "GitHub 原始碼")}${chevron("M6 18 18 6M6 6h12v12")}</a>
            </nav>
          </div>
          <figure class="launch-screen">
            <div class="launch-still"><img class="launch-portrait" data-rig="${base}stage/motion.webp" width="1350" height="1080" fetchpriority="high" alt="HX-06"></div>
            <noscript><img class="launch-portrait" src="${base}stage/motion.webp" width="1350" height="1080" alt="HX-06"></noscript>
            <div class="launch-player">
              <div class="launch-topline">
                <b>${text("Scene previews", "場景預覽")}</b>
                <span>${text("Silent recordings", "無聲短片")}</span>
                <span class="launch-count"></span>
              </div>
              <div class="launch-film">
                <video muted playsinline loop preload="none" aria-hidden="true"></video>
                <button class="launch-watch" type="button" aria-pressed="false">
                  <span class="launch-sr">${text("Play or pause preview", "播放或暫停短片")}</span>
                  <svg width="44" height="44" viewBox="0 0 40 40" aria-hidden="true">
                    <path d="M15 10 31 20 15 30Z" fill="currentColor"/>
                    <path d="M16 11v18m8 0V11" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
                  </svg>
                </button>
                <a class="launch-file">${text("Open video file", "開啟影片檔")}</a>
              </div>
              <div class="launch-controls">
                <button type="button" data-turn="-1">${chevron("M15 6 9 12l6 6")}<span class="launch-sr">${text("Previous", "上一個場景")}</span></button>
                <div class="launch-picker">
                  <span class="launch-name" aria-hidden="true"></span>${chevron("M6 9l6 6 6-6")}
                  <select lang="en" aria-label="Preview a scene">${list("en")}</select>
                <select lang="zh-Hant" aria-label="選取預覽場景">${list("zh-Hant")}</select>
                </div>
                <button type="button" data-turn="1">${chevron("M9 6l6 6-6 6")}<span class="launch-sr">${text("Next", "下一個場景")}</span></button>
              </div>
            </div>
            <figcaption class="launch-type"><span>HX–06</span><i></i>STEWART PLATFORM</figcaption>
            <figcaption class="launch-tip">
              <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
                <path d="M6 16h20m-5-5 5 5-5 5"/>
                <circle cx="6" cy="16" r="4" fill="#0c1015"/>
              </svg>
              <b class="launch-gesture"></b>
            </figcaption>
          </figure>
          <noscript><details class="launch-static">
            <summary>${text("13 scene recordings · silent", "13 部場景短片 · 無聲")}</summary>
            ${previews.map(([id, zh, en]) => `<a href="${films}${id}.mp4">${text(en, zh)}</a>`).join("")}
          </details></noscript>
        </div>
      </section>`;
      const script = `<script>(${installPreview.toString()})()</script>`;
      return html
        .replace("</head>", `<style>${style}</style></head>`)
        .replace('<div id="root"></div>', content + '<div id="root" inert></div>' + script);
    },
  };
}
