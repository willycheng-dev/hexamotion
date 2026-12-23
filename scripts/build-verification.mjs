/** Build the in-app experiment sheet and the non-WebGL copy together.
 * Numeric results are shared with chapter 26, never duplicated in the UI. */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = (path) => fileURLToPath(new URL("../" + path, import.meta.url));
const read = (path) => readFileSync(file(path), "utf8").replaceAll("\r", "");
// The day this report's figures were measured, not the day the manual changed.
const measured = "2026-12-18";
const escape = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const experiments = [
  [
    "flight",
    0,
    "飛行座艙",
    "Flight cockpit",
    "壓低左翼，再慢慢回正。從座艙看地平線，對照實際台面橫滾角。",
    "Bank left and ease back to level. Compare the cockpit horizon with the measured deck roll.",
    "雙渦扇的轟鳴和機身兩側的風聲。",
    "Twin engines and wind around the fuselage.",
  ],
  [
    "driving",
    0,
    "車輛動感",
    "Driving motion",
    "進彎前加速，轉向後煞車。觀察平台先平移、再逐漸傾斜。",
    "Accelerate into a bend, turn and brake. The first translation gives way to a sustained tilt.",
    "換檔時的引擎轉速變化和輪胎摩擦聲。",
    "The pitch change at a gear shift and tire scrub in the corner.",
  ],
  [
    "marine",
    0,
    "海浪補償",
    "Wave compensation",
    "拉高浪峰，切到船橋看水平線。比較底座和台面的傾角。",
    "Raise the waves and watch the horizon from the bridge. Compare base and deck tilt.",
    "柴油機、船舷的碎浪與夜雨。",
    "Diesel rumble, breaking water and rain at night.",
  ],
  [
    "seismic",
    0,
    "地震振動台",
    "Earthquake shake table",
    "增加震幅，切到樓頂。比較建築位移和試體相對行程。",
    "Increase the input and switch to the roof. Compare building drift with the relative travel of the specimen.",
    "地面低鳴和受震窗框的細碎響聲。",
    "Low ground rumble and rattling window frames.",
  ],
  [
    "optics",
    1,
    "望遠鏡副鏡",
    "Telescope secondary",
    "轉動副鏡，沿光路找到焦面。試著把星點移到中心。",
    "Tilt the secondary, follow the beam to the focal plane and bring the star to the center.",
    "山風和精調馬達。",
    "Mountain wind and the fine adjustment motors.",
  ],
  [
    "docking",
    0,
    "太空對接",
    "Spacecraft docking",
    "讓兩個接合環同心。偏心小於 3 mm 時，留意軸向間隙是否縮小。",
    "Align the rings. When the offset drops below 3 mm, check that the axial gap closes.",
    "艙內風扇與首次對準的雙音。",
    "Ventilation in the cabin and a chime at alignment.",
  ],
  [
    "rail",
    0,
    "鐵路過彎",
    "Railway cornering",
    "在彎道調整超高補償，從車窗看車廂傾斜，留意橫向加速度。",
    "Adjust cant compensation in the bend. Compare the view out of the window with the lateral acceleration.",
    "車輪過接縫的節奏與進隧道後的回音。",
    "Rail joints and the change of sound inside a tunnel.",
  ],
  [
    "cinema",
    0,
    "動感影院",
    "Motion cinema",
    "加快播放，再切到座椅。找出俯衝瞬間，和平台的升降速度對照。",
    "Increase playback speed and switch to the seats. Compare the dive with the deck’s vertical speed.",
    "節拍、風聲與段落轉換的和聲。",
    "The pulse, rush of air and changing chords.",
  ],
  [
    "camera",
    0,
    "影像防震",
    "Image stabilization",
    "開啟雙路比較，逐步增加防震增益。看殘餘像移還剩幾個像素。",
    "Use the split comparison and raise the gain in steps. Check how many pixels of motion remain.",
    "攝影棚的通風聲和補償馬達。",
    "Studio ventilation and the correction motors.",
  ],
  [
    "balance",
    0,
    "平衡擾動",
    "Balance perturbation",
    "改變擾動方向，從側面看站姿，再看足底壓力中心的估算值。",
    "Change the perturbation direction. Inspect the stance from the side and the estimated center of pressure from below.",
    "測試節拍與移動踏台。",
    "The timing cues and moving support.",
  ],
  [
    "machining",
    0,
    "曲面加工",
    "Curved-surface machining",
    "改變刀路半徑，切到刀尖。對照切削預演和實際輪廓誤差。",
    "Change the path radius and move to the cutter. Compare the preview with the measured contour error.",
    "空載主軸與進給伺服。模擬未施加切削力。",
    "Spindle and feed drive. The simulation runs without cutting forces.",
  ],
  [
    "vibration",
    0,
    "掃頻試驗",
    "Frequency sweep",
    "慢慢掃過 1.02 Hz，再增加阻尼。看試體振幅與平台振幅的比值。",
    "Sweep slowly through 1.02 Hz and raise the damping. Compare specimen amplitude to deck amplitude.",
    "激振峰值時的機殼和試體共鳴。",
    "The case and sample resonating at the peaks.",
  ],
  [
    "photonics",
    0,
    "光纖耦合",
    "Fiber-optic coupling",
    "把兩個光斑對齊，再用雙指微調。從功率圖找出峰值。",
    "Bring the two spots together. Fine tune with two fingers to find the peak on the power map.",
    "功率越高，音高和脈衝間隔也跟著改變。",
    "Pitch and pulse rate change with transmitted power.",
  ],
];

function build(en) {
  const lang = en ? "en" : "zh-Hant",
    say = (zh, english) => (en ? english : zh);
  const text = read("docs/system-manual" + (en ? ".en" : "") + ".md");
  const block = text.match(/^## 26 [^\n]+\n([\s\S]*?)^## 27 /m)?.[1];
  const rows = block
    ?.match(/^(?:\|[^\n]+\n)+/m)?.[0]
    .trim()
    .split("\n");
  if (rows?.length !== 7) throw new Error("Expected five measured cases in chapter 26");
  const table = rows
    .filter((_, i) => i !== 1)
    .map((line, i) => {
      const cell = i ? "td" : "th";
      return (
        "<tr>" +
        line
          .split("|")
          .slice(1, -1)
          .map(
            (t) =>
              "<" + cell + (i ? "" : ' scope="col"') + ">" + escape(t.trim()) + "</" + cell + ">",
          )
          .join("") +
        "</tr>"
      );
    });
  const title = say("操作驗證與量測", "Experiments and measurements");
  const contents = [];
  const section = (id, label, body) => {
    contents.push('<a href="#' + id + '">' + label + "</a>");
    return (
      '<section aria-labelledby="' +
      id +
      '"><h2 id="' +
      id +
      '">' +
      label +
      "</h2>\n" +
      body +
      "\n</section>"
    );
  };
  const sample = say("zh", "en");
  const hero = "/docs/figures/marine-" + sample + ".jpg";
  if (!existsSync(file("public" + hero))) throw new Error("Missing browser capture " + hero);
  const route = (key, name) => '<a href="/?' + key + "&amp;lang=" + lang + '">' + name + "</a>";
  const cards = experiments
    .map(([id, shot, ...captions]) => {
      const src = "/worlds/views/" + id + "-" + shot + ".webp";
      if (!existsSync(file("public" + src))) throw new Error("Missing view " + src);
      return (
        '<article><a class="scene-link" href="/?scene=' +
        id +
        "&amp;lang=" +
        lang +
        '"><img src="' +
        src +
        '" alt="" width="480" height="270" loading="lazy"><strong>' +
        escape(captions[Number(en)]) +
        "<span>" +
        say("試玩 →", "Try →") +
        "</span></strong></a>\n<p>" +
        escape(captions[2 + Number(en)]) +
        '</p><p class="audio"><b>' +
        say("聽聽看", "Listen for") +
        "</b>　" +
        escape(captions[4 + Number(en)]) +
        "</p></article>"
      );
    })
    .join("\n");
  const tableHTML =
    '<div class="table-wrap" tabindex="0" role="region" aria-label="' +
    title +
    '"><table><thead>' +
    table[0] +
    "</thead><tbody>" +
    table.slice(1).join("\n") +
    "</tbody></table></div>";
  const parts = [
    section(
      "release-audit",
      say("先看船，再看平台", "Watch the ship, then the deck"),
      "<p>" +
        say(
          "先把浪拉高。船頭跟著海面起伏，右邊的台面卻應該盡量保持水平。再換到飛行座艙試一次。這回平台需要跟著飛機傾斜。相同的六支致動器，兩種相反的任務。",
          "Raise the waves. The bow rises and falls while the deck should stay close to level. Now try a banking turn in the aircraft. This time the deck should tilt with it. The same six actuators perform two opposite tasks.",
        ) +
        '</p>\n<figure><a href="' +
        hero +
        '"><img src="' +
        hero +
        '" alt="' +
        say("海上作業船與同步平台", "Offshore vessel and the synchronized platform") +
        '" width="1440" height="900"></a><figcaption>' +
        say(
          "瀏覽器實景。橘色是船身，青綠色是台面。點一下放大讀值。",
          "Browser capture. Orange traces the vessel and mint traces the deck. Open the image to inspect the readings.",
        ) +
        "</figcaption></figure>\n<p>" +
        route("scene=marine", say("試試海浪補償", "Try wave compensation")) +
        "　·　" +
        route("scene=flight", say("換到飛行座艙", "Fly the aircraft")) +
        "</p>",
    ),
    section(
      "numbers",
      say("五個可以重做的實驗", "Five reproducible experiments"),
      "<p>" +
        say(
          "以下數字來自預設機構的固定輸入，每秒計算 240 次物理狀態。手指拖曳的起點、速度和時間不同，讀值也會變。RMS 是一段時間內讀值平方平均後開根號，適合比較來回振動的大小。",
          "Each run uses the default geometry and a fixed input at 240 physics steps per simulated second. Your result varies with where, how fast and how long you drag. Root mean square (RMS) compares the size of alternating motions without averaging them away.",
        ) +
        "</p>\n" +
        tableHTML +
        "\n<blockquote>" +
        say(
          "海浪補償的 3.373° 和 0.348° 是同一段時間的均方根傾角。不要拿單張截圖的瞬間值直接比較。地震的屋頂位移經過放大，建築畫面用來解釋試體反應，無法預測實際建物受損情況。",
          "The two marine values, 3.373° and 0.348°, are RMS tilt over the same interval. Individual frames show instantaneous values. The enlarged roof displacement illustrates a specimen response and cannot predict building damage.",
        ) +
        "</blockquote>",
    ),
    section(
      "scenes",
      say("十三個現場，各做一個動作", "One action in each of 13 scenes"),
      "<p>" +
        say(
          "點選照片進入現場，直接在 3D 畫面拖曳。需要示範時，打開手勢教學。聲音由瀏覽器合成，可在現場打開或靜音。",
          "Open a view and drag directly on the 3D scene. The gesture guide shows the motion. Enable sound to hear the live synthesized cues or mute them at any time.",
        ) +
        '</p>\n<div class="cases">\n' +
        cards +
        "\n</div>",
    ),
    section(
      "play",
      say("讓球留下證據", "Follow the ball"),
      "<ol><li>" +
        route("panel=free", say("進入自由玩", "Open free play")) +
        say(
          "，從球盤把木球拖到台面，再試鋼球。看第一次回彈和最後停下來的位置，聽聽碰撞的差異。",
          ". Drag a wooden ball onto the deck and try steel next. Compare the rebound, resting point and impact sound.",
        ) +
        "</li>\n<li>" +
        route("panel=path", say("畫一條路", "Draw a route")) +
        say(
          "，啟動循跡。台面上的光帶是目標路線。放慢到四分之一速回看急彎，找出球心偏離目標最多的地方。",
          " and start tracking. The lit path shows the requested motion. Replay at quarter speed to see where the ball lags behind in a tight turn.",
        ) +
        "</li>\n<li>" +
        route("maze=tide", say("挑戰潮汐閘門", "Try the tidal gates")) +
        say(
          "。看兩座閘門反向滑動，提前反向輕推台面減速，經過最後一個光圈後在終點停穩 0.6 秒。",
          ". Wait for each moving barrier, tilt back early to brake, then hold at the goal for 0.6 seconds after collecting the last ring.",
        ) +
        "</li></ol>",
    ),
    section(
      "workbench",
      say("從現象回到六支致動器", "Trace the motion to the actuators"),
      "<p>" +
        route("panel=engineering", say("進入工程臺", "Open engineering")) +
        say(
          "，先做一次水平平移，再調整橫滾。選一支致動器，在示波器對照目標、伺服命令與實際長度。用 A、B 游標讀出同段時間內的變化。",
          ". Translate horizontally, then add roll. Select an actuator and use the scope to compare the target, servo command and measured length. Read the change between cursors A and B.",
        ) +
        "</p><dl><div><dt>" +
        say("固定端", "Mounting") +
        "</dt><dd>" +
        say(
          "從接頭近景觀察。伸縮桿沿行程滑動，接頭跟著姿態擺動，馬達外殼不該繞自身軸線無故翻轉。",
          "Check a joint close up. The piston travels and the joint pivots. The motor housing should never spin freely about the actuator axis.",
        ) +
        "</dd></div><div><dt>" +
        say("故障注入", "Drive fault") +
        "</dt><dd>" +
        say(
          "選取 A02 並啟用失效。驅動力與估計電流應歸零。全動力學模式下可觀察失去支撐的反應。運動學模式保留命令位置，顯示估計負載。",
          "Select A02 and disable its drive. Force and estimated current drop to zero. Dynamics shows the loss of support. Kinematic mode retains the commanded position and estimates loads.",
        ) +
        "</dd></div><div><dt>" +
        say("回放", "Playback") +
        "</dt><dd>" +
        say(
          "拖回剛才的片段。觀察同一時間的曲線、球速、角度和位移，再回到現場。回看不會改寫正在做的實驗。",
          "Scrub back and compare the traces, ball speed, angles and displacement at one instant. Return to the live run without overwriting the experiment.",
        ) +
        "</dd></div></dl>",
    ),
    section(
      "scope",
      say("驗收範圍與限制", "Coverage and limitations"),
      '<p class="release-meta"><span>' +
        say("量測版本", "Tested build") +
        '</span> <b>HEXAMOTION V8</b> <time datetime="' +
        measured +
        '">' +
        measured +
        "</time></p>" +
        "<ul><li>" +
        say(
          "本機 Chromium 實際操作中英文工作區，包含直向與橫向手機尺寸、平板、桌面、斷點前後和觸控事件。另以 WebKit 和 Firefox 檢查代表性路徑。這些是桌機瀏覽器模擬，沒有量過實機觸感與長時間發熱。",
          "The bilingual workspaces run in Chromium at portrait, landscape, tablet, desktop and breakpoint sizes with injected touch events. WebKit and Firefox cover selected paths. Desktop emulation cannot verify phone haptics or sustained thermal behavior.",
        ) +
        "</li><li>" +
        say(
          "聲音檢查包含訊號輸出、暫停、靜音和制動。影片容器與音軌取決於瀏覽器編碼能力。系統不支援錄影時，仍可保存靜態畫面。",
          "Audio checks cover signal output, pause, mute and stop. Available encoders determine the video container and audio tracks. Still capture remains available without a video encoder.",
        ) +
        "</li><li>" +
        say(
          "這是瀏覽器中的教學模型。切勿將其負載、電流、溫度或急停反應用作實機安全設計依據。",
          "The browser model is educational. Its estimates for load, current, temperature and stop response cannot validate real hardware or safety systems.",
        ) +
        "</li></ul>",
    ),
    section(
      "rerun",
      say("重跑測試", "Repeat the checks"),
      "<p>" +
        say(
          "取得原始碼後，依手冊第 12 章安裝專案依賴，用第 26 章核對數字。瀏覽器執行環境與個別步驟詳見 ",
          "Use chapter 12 of the manual to install project dependencies and chapter 26 for the numerical cases. For browser setup and individual suites, see ",
        ) +
        "<code>visual-qa/README.md</code>" +
        say("。", ".") +
        "</p>\n<pre><code>pnpm test\npnpm build\nnode visual-qa/run.cjs --full\nnode visual-qa/run.cjs --performance\nnode visual-qa/run.cjs --engines</code></pre>",
    ),
  ];
  const out = [
    "<!doctype html>",
    '<html lang="' + lang + '"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    "<title>HEXAMOTION · " +
      title +
      '</title><script type="module" src="/reference-entry.js"></script>',
    '<link rel="stylesheet" href="/docs/print-reader.css"></head>',
    "<body><header><b>HEXA<i>MOTION</i></b>" +
      '<a href="/?lang=' +
      lang +
      '">' +
      say("返回模擬器", "Open simulator") +
      "</a>",
    '<a href="/docs/' +
      say("index", "english") +
      '.html?static=1">' +
      say("系統手冊", "Manual") +
      "</a>",
    '<a href="' +
      say("verification.en.html", "verification.html") +
      '?static=1">' +
      say("English", "繁體中文") +
      "</a></header>",
    '<div class="frame"><aside aria-label="' +
      title +
      '"><details open><summary>' +
      say("目錄", "Contents") +
      "</summary>",
    ...contents,
    "</details></aside><main><h1>" + title + "</h1>",
    ...parts,
    "</main></div></body></html>",
  ];
  writeFileSync(
    file("public/verification" + (en ? ".en" : "") + ".html"),
    out.join("\n") + "\n",
    "utf8",
  );
}
build(false);
build(true);
