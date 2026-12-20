// A dependency-free evidence viewer. Opens directly from disk, with no
// fetch(), external fonts, remote scripts or calls to other services.
const fs = require("node:fs");
const path = require("node:path");
const esc = (s) =>
  String(s).replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c],
  );
const href = (...names) => names.filter(Boolean).map(encodeURIComponent).join("/");
const labels = {
  classic: "既有操作",
  v8: "第三階段",
  full: "完整尺寸與情境",
  engines: "跨瀏覽器",
  performance: "連續運作",
  soak: "長時間手勢",
  interaction: "觸控、回放與聲音",
  "cross-input": "跨瀏覽器輸入",
};
const style = `
:root{color-scheme:dark;--line:#2a3948;--cold:#79ddce;--ink:#e9f2fa;--muted:#a6b9ca;--hot:#ffa16c}
*{box-sizing:border-box}html{background:#0c1117;color:var(--ink);font:15px/1.65 system-ui,sans-serif}body{max-width:1360px;margin:auto;padding:36px clamp(15px,4vw,48px)}
header{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border-bottom:1px solid var(--line);padding-bottom:24px}
.logo{font:italic 850 23px system-ui;letter-spacing:-.04em;margin-right:auto}.logo i{color:var(--hot)}
a,summary,button{cursor:pointer;color:inherit;text-underline-offset:4px}a:hover,summary:hover{color:var(--hot)}a:focus-visible,button:focus-visible,input:focus-visible,summary:focus-visible{outline:3px solid var(--hot);outline-offset:4px}
h1{font-size:clamp(24px,4vw,44px);margin:.8em 0 .15em;letter-spacing:-.04em}
h1 strong{font-family:monospace;font-weight:500;color:var(--cold)}p{max-width:78ch;color:var(--muted);margin:4px 0 12px}
code{font:500 13px/1.7 ui-monospace,monospace;overflow-wrap:anywhere}header code{color:#c1d5eb}
details{border-top:1px solid var(--line);padding-block:6px}summary{padding-block:9px;font-weight:620;letter-spacing:.02em}small{color:var(--muted);font:500 13px system-ui}
.line{display:grid;grid-template-columns:92px minmax(0,1fr) auto;align-items:center;gap:12px;border-top:1px solid #27313b;padding:12px;color:var(--ink)}
.line>a,.line>span{font-size:14px}.line b{font-weight:580;overflow-wrap:anywhere}.line div{display:flex;gap:14px;flex-wrap:wrap;justify-content:flex-end}
.ok{color:var(--cold)}.bad{color:#ff988c}.note{color:#ffc386}.bad-bg{background:#41212070}.line p{grid-column:2/-1;margin:0;overflow-wrap:anywhere;font-size:14px}
.photos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(270px,100%),1fr));gap:15px;margin:12px 0}
button,input{font:inherit;background:#18232e;border:1px solid #344657;border-radius:7px;min-height:44px;color:var(--ink);padding:6px 13px;max-width:100%}
.photos button{display:grid;grid-template-rows:185px auto;gap:5px;padding:8px;min-width:0;text-align:left;max-width:560px}
.photos button:hover{border-color:var(--hot)}
.photos img{width:100%;height:100%;display:block;object-fit:contain;background:#060a0f}
.photos code{overflow-wrap:anywhere;color:#c3d4e7;padding:3px}
dialog{background:#080c11;color:inherit;padding:0;margin:auto;border:1px solid var(--line);border-radius:8px;width:95vw;height:94dvh;max-width:unset;max-height:unset}
dialog[open]{display:flex;flex-direction:column}dialog::backdrop{background:#020407dc}
dialog img{width:100%;flex:1;min-height:0;object-fit:contain}
nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px}
nav a{margin-right:auto;overflow-wrap:anywhere;font-size:14px}
section{margin:32px 0}section input{width:min(400px,100%)}
@media(max-width:650px){.line{grid-template-columns:78px minmax(0,1fr);padding:12px 3px;gap:5px}.line div{grid-column:2;justify-content:flex-start}.line div a{display:flex;min-height:41px;align-items:center}body{padding-top:14px}nav a{width:100%;line-height:1.2}}
`;
function client() {
  const groups = JSON.parse(document.getElementById("media").textContent);
  const dialog = document.querySelector("dialog");
  const current = dialog.querySelector("img"),
    label = dialog.querySelector("a");
  const search = document.querySelector("input");
  const deck = document.getElementById("images");
  let photos = [],
    pos = 0;
  function pick(i) {
    pos = (photos.length + i) % photos.length;
    const item = photos[pos];
    current.src = item.href;
    current.alt = item.name;
    label.href = item.href;
    label.textContent = pos + 1 + " / " + photos.length + "　" + item.name;
    if (!dialog.open) dialog.showModal();
  }
  for (const btn of dialog.querySelectorAll("button"))
    btn.onclick = () => (btn.dataset.go ? pick(pos + Number(btn.dataset.go)) : dialog.close());
  dialog.onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      pick(pos + (e.key === "ArrowLeft" ? -1 : 1));
    }
  };
  function show() {
    deck.replaceChildren();
    photos = [];
    let first = true;
    for (const [group, list] of Object.entries(groups)) {
      const hits = list.filter((e) =>
        (group + " " + e.name).toLowerCase().includes(search.value.trim().toLowerCase()),
      );
      if (!hits.length) continue;
      const d = document.createElement("details"),
        heading = document.createElement("summary"),
        grid = document.createElement("div");
      d.append(heading, grid);
      deck.append(d);
      grid.className = "photos";
      heading.textContent = group + "　" + hits.length;
      const start = photos.length;
      photos.push(...hits);
      d.ontoggle = () => {
        if (!d.open || grid.childElementCount) return;
        hits.forEach((item, i) => {
          const el = document.createElement("button"),
            img = new Image(),
            text = document.createElement("code");
          img.loading = "lazy";
          img.alt = "";
          img.src = item.href;
          text.textContent = item.name;
          el.append(img, text);
          el.onclick = () => pick(start + i);
          grid.append(el);
        });
      };
      d.open = first || !!search.value;
      first = false;
    }
    document.getElementById("num").textContent = photos.length + " 張";
  }
  search.oninput = show;
  show();
}
function render(out, data) {
  const rows = Object.entries(data.results);
  const folders = [...new Set(rows.map(([, r]) => r.folder))];
  const media = {},
    clips = [];
  for (const folder of folders) {
    const files = fs.readdirSync(path.join(out, folder));
    const images = files.filter((k) => /\.(jpe?g|png|webp)$/i.test(k));
    if (images.length)
      media[folder || "既有操作"] = images.map((name) => ({ name, href: href(folder, name) }));
    for (const name of files.filter((k) => /\.(mp4|webm)$/i.test(k)))
      clips.push('<p><a href="' + href(folder, name) + '">' + esc(name) + "</a></p>");
  }
  let summary = "";
  for (const group of Object.keys(labels)) {
    const records = rows.filter(([, v]) => v.group === group);
    if (!records.length) continue;
    summary +=
      "<details open><summary>" +
      labels[group] +
      "　<small>" +
      records.length +
      " 組</small></summary>";
    for (const [name, v] of records) {
      const status = v.pass ? (v.warnings.length ? "待複查" : "通過") : "未通過";
      const accent = v.pass ? (v.warnings.length ? "note" : "ok") : "bad";
      const links = v.files.map((f) => '<a href="' + href(v.folder, f) + '">' + esc(f) + "</a>");
      links.push('<a href="' + href("logs", name + ".log") + '">紀錄</a>');
      const receipts = "shots-" + name + ".jsonl";
      if (data.screenshots === "sample" && fs.existsSync(path.join(out, v.folder, receipts)))
        links.push('<a href="' + href(v.folder, receipts) + '">截圖清單</a>');
      const why = [...v.findings, ...v.warnings, v.error].filter(Boolean).map(esc);
      summary +=
        '<div class="line ' +
        accent +
        '-bg"><span class="' +
        accent +
        '">' +
        status +
        "</span><b>" +
        esc(name) +
        "　<small>" +
        (v.states ? v.states + " 項　" : "") +
        Math.round(v.wallMs / 100) / 10 +
        " s</small></b><div>" +
        links.join("") +
        "</div>" +
        (why.length ? '<p class="' + accent + '">' + why.join(" · ") + "</p>" : "") +
        "</div>";
    }
    summary += "</details>";
  }
  const ok = rows.filter(([, s]) => s.pass).length;
  const header = data.completed
    ? "已完成驗收流程"
    : data.unchanged === false
      ? "成品、原始碼或測試程式有變動，請重測"
      : "驗收尚未完成";
  const html =
    '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HEXAMOTION · 視覺驗收</title><style>' +
    style +
    "</style>" +
    '<header><span class="logo">HEXA<i>MOTION</i></span><code>' +
    esc(data.time) +
    '</code><a href="run.json">原始結果</a></header><main>' +
    "<h1>" +
    header +
    "　<strong>" +
    ok +
    " / " +
    data.requested.length +
    "</strong></h1>" +
    "<p>數字為自動檢查通過的流程組數。仍須檢視圖像、操作節奏與操作中的回饋，並以實機確認觸控、聲音與長時間效能。</p>" +
    "<p><code>" +
    esc(data.platform + " · " + data.mode + " · " + data.node + " · " + data.base) +
    (data.screenshots === "sample"
      ? "<br>複測截圖採抽存，逐張摘要見各組截圖清單。需看完整操作時以預設模式重測。"
      : "") +
    "<br>成品 SHA-256　" +
    esc(data.build.sha256) +
    (data.source ? "<br>原始碼與測試 SHA-256　" + esc(data.source.sha256) : "") +
    "</code></p>" +
    "<section>" +
    summary +
    '</section><section><h2>實測畫面　<small id="num"></small></h2><input type="search" aria-label="篩選截圖" placeholder="輸入裝置尺寸、場景或檔名"><div id="images"></div></section>' +
    (clips.length ? "<section><h2>實際匯出影片</h2>" + clips.join("") + "</section>" : "") +
    "</main>" +
    '<dialog aria-label="實測畫面"><img alt=""><nav><a target="_blank" rel="noopener"></a><button data-go="-1">上一張</button><button data-go="1">下一張</button><button>關閉</button></nav></dialog>' +
    '<script type="application/json" id="media">' +
    JSON.stringify(media).replaceAll("<", "\\u003c") +
    "</script><script>(" +
    client.toString() +
    ")()</script></html>";
  fs.writeFileSync(path.join(out, "index.html"), html);
}
if (require.main === module) {
  const dir = path.resolve(process.argv[2] || ".");
  render(dir, JSON.parse(fs.readFileSync(path.join(dir, "run.json"), "utf8")));
}
module.exports = { render };
