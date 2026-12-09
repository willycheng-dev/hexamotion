// Plain HTML first paint: independent of the application module and WebGL.
const style = `
  #launch-preview[hidden] { display:none }
  #launch-preview { position:fixed; inset:0; z-index:10000; overflow:auto; color-scheme:dark; background:#111617; color:#f1f2eb; font:400 16px/1.55 system-ui,sans-serif; }
  #launch-preview *, #launch-preview *::before, #launch-preview *::after { box-sizing:border-box }
  #launch-preview .launch-inner { width:min(1060px, 100%); margin:auto; padding:clamp(16px,5vw,60px); }
  #launch-preview .launch-brand { color:#ffae8b; font-size:.77rem; font-weight:760; letter-spacing:.17em }
  #launch-preview h1 { font-size:clamp(1.45rem,4vw,2.55rem); line-height:1.12; margin:.45rem 0 .35rem; letter-spacing:-.025em }
  #launch-preview p { margin:.25rem 0 .75rem; color:#c7d1cb }
  #launch-preview figure { margin:1rem 0 .6rem }
  #launch-preview img { display:block; border-radius:12px; width:100%; height:auto; border:1px solid #414b48 }
  #launch-preview figcaption { margin:.45rem 0; color:#b6c4bd; font-size:.87rem }
  #launch-preview .launch-status { color:#ffe0ce; border-inline-start:3px solid #ff9467; padding:.12rem .65rem; font-size:.92rem }
  #launch-preview nav { display:flex; flex-wrap:wrap; gap:.45rem .65rem }
  #launch-preview a { display:inline-flex; min-height:44px; align-items:center; padding:.35rem .75rem; border:1px solid #5b6e66; border-radius:8px; color:#f9e8d8; text-decoration:none; font-size:.92rem }
  #launch-preview a:hover { background:#28312e }
  #launch-preview a:focus-visible { outline:2px solid #ffae8b; outline-offset:2px }
  #launch-preview [data-copy] { display:none }
  #launch-preview[data-state="waiting"] [data-copy="waiting"],
  #launch-preview[data-state="loading"] [data-copy="loading"],
  #launch-preview[data-state="module-error"] [data-copy="module-error"],
  #launch-preview[data-state="webgl-unavailable"] [data-copy="webgl-unavailable"],
  #launch-preview[data-state="scene-error"] [data-copy="scene-error"] { display:block }
  html:lang(en) #launch-preview [lang="zh-Hant"],
  html:lang(zh-Hant) #launch-preview [lang="en"] { display:none }
  @media(max-height:480px) and (orientation:landscape) {
    #launch-preview .launch-inner { padding:12px 20px }
    #launch-preview figure { float:right; width:48%; margin:0 0 .35rem 1rem }
  }
`;
function status(state, en, zh) {
  return `<p class="launch-status" data-copy="${state}"><span lang="en">${en}</span><span lang="zh-Hant">${zh}</span></p>`;
}
export function launchPreview() {
  let base = "/";
  return {
    name: "hexamotion-launch-preview",
    configResolved(config) { base = config.base; },
    transformIndexHtml(html) {
      // Render both languages before the tiny locale selector executes.
      const content = `<section id="launch-preview" data-state="waiting" aria-labelledby="launch-title">
        <div class="launch-inner">
          <span class="launch-brand">HEXAMOTION / HX–06</span>
          <h1 id="launch-title"><span lang="en">One ship. Six legs. A steadier deck.</span><span lang="zh-Hant">船身在搖，六支致動器讓台面保持平穩</span></h1>
          <p><span lang="en">See a simulated ship and its Stewart platform side by side.</span><span lang="zh-Hant">並排觀察模擬船身，以及 Stewart 六軸平台如何補償搖晃。</span></p>
          <figure>
            <img src="${base}media/launch-marine.jpg" width="1280" height="473" fetchpriority="high" alt="">
            <figcaption><span lang="en">Actual simulator capture. Left: the rolling vessel. Right: the platform tracking level.</span><span lang="zh-Hant">模擬器實際畫面。左：受海浪影響的船身。右：追蹤水平姿態的平台。</span></figcaption>
          </figure>
          <div role="status">
            ${status("waiting", "Static preview. The live simulator requires JavaScript and WebGL 2.", "這是靜態預覽。操作模擬器需要 JavaScript 與 WebGL 2。")}
            ${status("loading", "Loading interactive 3D…", "正在載入互動 3D…")}
            ${status("module-error", "The simulator did not load. You can still view the capture or open the test results.", "互動程式未能載入。你仍可查看實際畫面或開啟測試結果。")}
            ${status("webgl-unavailable", "WebGL 2 is unavailable in this browser. To try the controls, use a browser with hardware acceleration and WebGL 2 enabled.", "這個瀏覽器無法使用 WebGL 2。如要操作，請用已啟用硬體加速且支援 WebGL 2 的瀏覽器。")}
            ${status("scene-error", "The 3D scene did not finish loading. Reload to retry, or explore the test results.", "3D 場景未完成載入。你可以重新整理再試，或先查看測試結果。")}
          </div>
          <nav>
            <a href="https://github.com/willycheng-dev/hexamotion"><span lang="en">Source on GitHub</span><span lang="zh-Hant">GitHub 原始碼</span></a>
            <a lang="en" href="${base}verification.en.html">Test results</a>
            <a lang="zh-Hant" href="${base}verification.html">測試結果</a>
          </nav>
        </div>
      </section>`;
      return html.replace("</head>", `<style>${style}</style></head>`).replace('<div id="root"></div>', content + '<div id="root" inert></div>');
    },
  };
}
