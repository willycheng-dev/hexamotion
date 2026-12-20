# HEXAMOTION 視覺驗收工作流

## 從專案根目錄執行

這套工具涵蓋三個階段的介面與模擬操作。執行前請確認產品相依套件已安裝，並備份要保留的 dist，建置會重新產生成品。測試工具安裝在 visual-qa，與產品套件分離。PowerShell 的環境變數限本程序及其子程序使用。若 CI 已有 Playwright，只需將 HEXAMOTION_PLAYWRIGHT 指向該套件，略過 npm ci。下方路徑使用 Windows 的既有 Chrome。

~~~powershell
node scripts/build-bilingual.mjs /hexamotion/
$env:PAGES_BASE_PATH = '/hexamotion/'
$env:HEX_DIST = (Resolve-Path dist).Path
# 僅首次、且沒有現成 Playwright 時執行下面兩行
npm ci --prefix visual-qa --ignore-scripts --no-audit --no-fund --cache ./visual-qa/.npm-cache
$env:HEXAMOTION_PLAYWRIGHT = (Resolve-Path visual-qa/node_modules/playwright).Path
$env:HEXAMOTION_CHROMIUM = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node tests/pages-smoke.cjs
$env:QA_NATIVE = '1'
node visual-qa/run.cjs
~~~

若使用 ChatGPT Sites 根路徑，請以 `node scripts/build-bilingual.mjs /` 建置，再設定 `$env:PAGES_BASE_PATH = '/'`。請分開保存兩種路徑的證據。

使用 QA_NATIVE=1 時允許 Chrome 自選渲染器，實際 GPU 見各流程的 gpu 欄。未設時使用與 Pages smoke 相同的 SwiftShader，適合 CI 檢查幾何與行為，速度較慢。不能跨不同渲染器比較動畫速度。可分開執行 node visual-qa/edges.cjs 等，個別腳本請將 QA_OUT 指向新的資料夾，避免同名檔覆寫。子流程會建立只對 127.0.0.1 開放的暫時 HTTP 服務，沿用原專案 tests/pages-smoke.cjs 的 serveDist。只供信任的靜態成品使用。

## 通過條件

預設組合執行 17 個基礎流程，涵蓋手勢、自由操控、場景、版面、動畫與場景庫。結果預設寫入 visual-qa/results/時間戳記/。QA_OUT 可指定新目錄，腳本拒絕覆寫既有目錄。run.json 會記錄 HEAD、執行環境與各步驟結束碼，工作樹中的未提交差異須另存。本版 gate.json 的基礎檢查為 89 項，請以這次輸出的 total 和 failed 為準。studio.json 另外檢查攝影棚、工程照明、相機是否重建、觸控展開與收合、23 種視窗及導覽命中狀態。這些條件只算自動檢查，仍需人工看圖。

執行結果 0 表示流程與自動條件通過。1 表示 gate 有失敗項。2 表示成品變動、執行中斷或其他程序檢查失敗，請先看 run.json 內的 results 和對應的 log。若測得大於 50 毫秒的間隔，應關閉競爭 GPU 的其他測試，再用獨立的新 QA_OUT 執行 node visual-qa/motion.cjs。不要刪除首次量測。

## 第三階段的雙語驗收

在同一份成品執行完整檢查。平常修改一個工作區時，先選相關步驟。每次執行都使用新的輸出資料夾。下例假設已設定上方的執行環境。若在不同電腦上重做測試，請用該機器的瀏覽器和 Playwright 路徑。

```powershell
node visual-qa/run.cjs --list
$env:QA_OUT = 'work/qa-scene-001'
node visual-qa/run.cjs --steps=studio-flow,payload-flow,practice,angles
node visual-qa/review-check.cjs $env:QA_OUT
```

| 使用時機 | 在 `node visual-qa/run.cjs` 後加的選項 |
| --- | --- |
| 確認既有手勢、影片與版面 | `--classic` 或省略 |
| 新增主要功能或調整共用樣式 | `--v8`，包含既有流程 |
| 發布前逐一檢查語言、操作狀態和斷點 | `--full`，包含前兩組與額外壓力案例 |
| 放大特定流程的覆蓋範圍 | `--full --steps=playroom,play-input,score-run,workspace,short-racks,short-flow,panes` |
| 檢查手勢延遲、逆向運動學、跨語言快取、像素密度、冷熱啟動、連續動作 | `--performance`，本機原生 GPU，關閉其他 GPU 測試 |
| 已有 Playwright 配套版本 Firefox 與 WebKit 時 | `--engines` |
| 十三個場景各連續操作三分鐘 | `--soak`，約需 41 分鐘 |
| 放手座標、雙指回放、短螢幕、懸浮視窗與兩聲道 | `--interaction` |
| 以 WebKit 與 Firefox 操作回放和懸浮機構 | `--cross-input` |
| 在同一份報告執行全部檢查 | `--full --performance --engines --soak --interaction --cross-input` |

可用 `--steps=` 任意挑選 `--list` 列出的名稱，中間用逗號分隔。當中包含 `gate` 時程式會補上其必要前置檢查。此選項只執行列出的項目與必要前置檢查。其他群組開關只改變這些項目的測試範圍。使用相對路徑時，工作目錄應位於專案根目錄。

| 主要操作 | 代表步驟與觀察內容 |
| --- | --- |
| 開啟網站 | `launch`、`startup`、`clearance`、`posters`、`surface-ready`、`scene-ready`、`sequential`。冷啟動、正在準備、制動、暫停、退出、失敗與復原。`clearance` 在行程自檢與歸零過程逐一投影上盤和底座的實際網格頂點，檢查與控制鈕、標字及視窗邊界的最近間距。 |
| 操控實景 | `studio-fit`、`studio-flow`、`all-worlds`、`payload-flow`、`angles`、`synchrony`、`optics`。手勢控制、跟隨搭載物、換景、聲音、場景與機構同時呈現。 |
| 場景鏡位與效果 | `camera-travel`、`take-picker`、`take-fit`、`brace-views`、`brace-fit`。暫停模擬，檢查外景繞拍、室內疊化、減少動態效果和回到原來鏡位的誤差。拖曳預覽、滑到鏡位放開、移到外側取消、鍵盤與單點切換。核對預覽圖、版面與導播台取景、下載和返回後的狀態。 |
| 觸控提示 | `tool-labels`。手指長按工具、滑讀及移至空白處、取消接觸、立刻短點同一鍵。以第二指直接急停，檢查動作次數、放開時維持制動、另一次輕點才能解鎖，並驗證標籤排版和減少動態。 |
| 縮放與切換 | `expanded`、`focus`、`travel`、`focus-fit`、`hud`、`mouse`、`settings`、`commands`、`callouts`、`meters`。三個版面切換時的即時投影比例及急停可用性、連續環視與機構標註、小窗拖拉、鍵盤調整、急停時的車速表與地震曲線、畫質、顯示環境和量測。 |
| 操作說明 | `sheets`、`tools`、`tutorial`、`practice`、`controls`、`lessons-rig`。面板、教學、重新開始、操作後可否回到相同狀態。 |
| 遊樂場 | `playroom`、`play-input`、`score-run`。球盤投放、軌跡、迷宮、挑戰、成績卡與回放。 |
| 工程臺 | `workspace`、`short-racks`、`short-flow`、`panes`、`engineering`、`servo-readings`、`plot`、`scope-hands`、`scope-fit`。拖曳配置、短視窗的面板與讀數、數值微調、姿態、扭轉、三條腿長曲線、球心參考、CSV 與圖檔。 |
| 實驗室 | `lab-windows`、`lab-tabs`、`datum`、`calibrate`、`guides`、`experiments`、`bridge`。幾何、控制器比較、實驗、腳本、匯入及宿主介面的模擬測試。 |
| 導播台 | `readouts`、`director`、`camera`、`long-take`、`recorder-setup`、`archive`、`framing`、`fallback`、`prints`。比對實際畫布上的時間碼與剪輯尺，檢查控制器名稱能否完整顯示。運鏡、構圖、預覽、實際下載和解碼、取消準備、備援格式與無編碼裝置。分享選單使用測試替身，沒有發送檔案。 |
| 閱讀與中斷 | `reference`、`read-actions`、`manual-plates`、`print-reader`、`disconnect`、`context`、`restoration`。手冊、書籤、比對桌機與手機插圖、滑動換圖、圖像縮放、返回原段落、下載與圖形內容重建。 |

需要在長時間測試期間繼續本機開發時，先用 `node scripts/build-bilingual.mjs / --candidate=review-1` 建立快照。把 `HEX_DIST` 設為 `work/builds/review-1` 的絕對路徑，`PAGES_BASE_PATH` 設為相同的站點前綴。已存在的快照不會被覆寫。要取得正式驗收依據，請在原始碼和驗收工具都固定後重新跑完整流程，並另外執行手冊同步檢查。

### 檢查光學、接觸與時間軸

`node --import tsx --test tests/wiring.ts tests/seat-mounts.ts` 會以固定種子取樣原點與通過逆運動學限制的姿態。檢查 33 段線材的長度、接頭銜接、彎曲、表面方向和線身到局部外殼的淨空。再檢查實際網格隨台架一起平移和旋轉時，標記與頂點是否仍在相同位置。影院另以一整趟行程量測六組支撐、伸縮筒搭接量及線束。數值來自離散樣本，沒有涵蓋任意輸入的連續碰撞。

用 `node visual-qa/run.cjs --full --steps=scope-hands,scope-fit` 重現雙指縮放、左右平移、中途取消、找回畫面外的游標、切換秒數和鍵盤微調。比對匯出的取樣時間、CSV 列數與游標所在位置。重新解碼三線與六線 PNG，確認標頭間距和每組讀值。拖曳視窗跨越斷點，檢查游標保留、時間鍵與匯出鍵可見性。使用 `node --import tsx --test tests/signals.ts` 另驗證凍結期間與回放的取樣來源。

執行 `node visual-qa/run.cjs --full --steps=optics`，在同一個工作區量測 13 個實景。這一項直接載入當前原始碼，使用獨立的 Vite 連線、真實 WebGL 畫面與模擬器。其他面向使用者的操作流程由建置成品啟動。請在同一版程式碼完成兩種驗證。

`optics` 同時量測場景聲音。每個構圖先從實際鏡頭與各零件的世界矩陣取得方向和距離，再用 `OfflineAudioContext` 分別渲染原始聲場與左右反轉的聲場，保留環境音的方向。驗收內容包含聲源數、聲道均方根、峰值，以及兩次波形的相對差異。這項測試無需麥克風權限，無法評估手機喇叭音質。成品的播放、靜音及切換流程由 `angles` 等項目另行操作。

- `report.json` 直接讀取鏡位選單，把 116 個鏡位與效果組合各以橫、直兩種比例算繪一次。核對 232 幅畫面的取景、亮度、檔案雜湊和 WebGL 錯誤。相同場景、尺寸和時刻若有兩個選項產生一模一樣的影像，列為失敗。另有 `flight.json`、`axles.json`、`rail-cabin.json`、`marine-cabin.json`、`office.json` 等模型量測證據。手勢與聲音另見 `angles`。
- `report.json` 的 `screens` 使用實際儀表材質。以線性亮度積分做基準，同一組畫素經雙線性和產品設定各縮小四倍。比較輸出的均方根誤差，單位為 0 到 255 的亮度級。驗收值需低於 1.5，且低於簡單雙線性誤差的 85% 加 0.5。這項測試不代表所有拍攝距離下的文字都能閱讀。
- `flight-path.json` 以同一個 640 × 360 鏡位、四個方向，量測地形遠近網格替換和飛越拼接線的像素差異。關閉前景的機身與雲，檢查四片交會處的細節。以 `MATERIALS=1` 另存日間和夕照的機艙玻璃近拍。對照 `tests/v8-worlds.ts` 的窗孔、共邊及地形高程檢查。
- `fields.json` 用兩個成像流程繪製斜面及牆角。斜面色彩為常數，裁去邊界後比較水平與垂直平均像素亮度。兩組差異需小於一個 8 位元色階。直角交界則要保留陰影，確認遮蔽仍有效。
- `*-transport.json` 量測同一畫面經過拖曳、跳轉及返回現場後，與參考畫面的逐像素差異。以 444 × 286 的原生色彩緩衝區計算 RGB 平均絕對誤差，要求在 0.012 色階以下。三通道絕對差總和超過 15 的像素至多 24 個。不同時刻必須呈現可測出的運動。加工場景先操作 47 秒，超過量測環形記憶體可保留的時間，回看後的累積體積與切屑數需相等。
- `camera.json` 以 15 種長寬比檢查防震量測圖。投影到畫面後四個極點都需留在邊界內，前景雕像的頂點需落在有效半徑之外。`office.json` 交替三種效果，檢查樓板剪切、交叉斜撐應力正負號、吊燈方向與投影中兩台螢幕的位置。鏡頭切換與回放穩定性加測在 `*-detail-transport.json`。
- `balance.json` 檢查 330 個姿態。鞋底與頭部頂點每 48 個物理步取樣一次，鞋底誤差需小於 0.002 mm。上方吊帶扣掉半寬後的估計頭部空間要超過 25 mm。這是幾何穿模檢查，未做人體工學或臨床認證。

單獨查一個實景時，指定 `SHOTS=machining`、`TRANSPORT=long`、`CONTACT=1` 與新目錄 `QA_OUT`，再執行 `node visual-qa/world-view.mjs`。光學斜面對照可加 `PLANE=1`。請勿與寫入素材的旗標混用。

街區測試從世界座標扣除實際台面運動，追蹤 14 組植栽、路燈、號誌桿與四輛車的固定點和上方位移。另用 `tests/street.ts` 在 720 個方向檢查輪拱淨空與 16 個輪胎的接地位置。確認暫停、切換時間點及回到原時刻的幾何結果。另以 `street-transport.json` 比較實際擷取的街景畫素。

### 新舊版本在同一個攝影棚的對照

準備好可信任的 V7 原始碼與其相依套件，將 `QA_REFERENCE` 指向那個專案的根目錄，另選空白的 `QA_OUT`。執行 `node visual-qa/bench-light.mjs`。兩版使用相同的中性攝影棚、六支腿的原點、平台歸零姿態、材質曝光、九組相機矩陣及投影矩陣。各自的展示地面和影像後處理不參與對照。請另以 `optics.cjs` 檢查每版實際呈現的攝影棚和反射。

### 鍵盤、觸控與實際底色

`node visual-qa/run.cjs --full --steps=operators,engineering` 以兩種語言開啟桌面、平板、直向與橫向手機。從 Chromium 輔助功能樹取得控制項的實際名稱，逐次按 Tab，記錄遮擋、焦點框、可命中寬度和高度。量測使用瀏覽器命中測試，拖曳把手包含可操作的延伸區。波形滑桿等透明控件必須有可見的代理焦點。工程臺每種配置都測一次中央拖曳和偏離中心 12 個 CSS 像素的拖曳，包含鍵盤重設與寬高記憶。

`ink.cjs` 只在驗收時暫時隱藏字形填色，擷取真實背景，沿每段可見文字取 27 點，比較前景色與背景相對亮度。低於 4.5、大字低於 3，或操作範圍小於 24 個 CSS 像素時列為人工複查。巢狀透明度、影像、動畫與換行會影響結果。畫布內字樣另看截圖。這些觀察無法替代真人操作、讀屏器或完整無障礙驗收。

### 啟動時第一張畫面

`node visual-qa/run.cjs --full --steps=surface-ready` 觀察 WebGL 的實際繪製與可見畫布尺寸，對照啟動遮罩隱藏、移除 inert 的時刻。自由操控和實驗工作區等平台送出第一幀，雙視窗還得等實景送出第一幀。另有一輪讓平行編譯的完成回報延後 3.7 秒，檢查海浪先準備好時是否過早開放操作、開始計時或下載其他情境的縮圖。這項測試需要 KHR_parallel_shader_compile。記錄的是瀏覽器繪圖提交順序，不能替代螢幕顯示延遲測量。

### 預覽種別與重複檢查

`node visual-qa/run.cjs --steps=photo-index` 會從實際成品解碼 194 張圖，含五款球、四張迷宮、鏡位、搭載物、啟動畫面與所有實景預覽。檢查尺寸、亮度變化，再在同組內以 56 × 40 縮圖比較 RGB。兩張圖均方根差異小於 1.2 時標記為過度近似。檢閱 `stage.jpg`、`library.jpg`、`worlds-a.jpg` 與 `worlds-b.jpg`，確認畫面和標籤相符。`tests/scene-previews.ts` 與 `tests/v8-worlds.ts` 另能在建置前攔下完全相同的檔案。

### 靜態照片邊緣與取樣

執行 `node visual-qa/run.cjs --full --steps=print-stage,print-worlds,prints`。前兩項從 Vite 載入相同姿態，量測平台五個機位與 13 個場景各四個機位。以獨立的 6 × 6 取樣和浮點加總產生參考圖，量測三種設定的 RGB 均方根誤差、平均偏差和差異較大的色版數。以每色版 0 到 255 計算，三點與五點的誤差上限各為單點的 89% 與 70%，另各留 0.45 的量化餘量。五點的RGB 平均偏差的絕對值不得超過 0.85。

先連續重畫兩次中央樣本，記錄靜態對照差異。檢查正常與拍攝中斷時的投影矩陣及反矩陣是否精確還原，再用輕量畫質重畫中央樣本。比較對照組和拍照前後兩組數據，各組最多允許 0.15% 的 RGB 通道相差一階。即使只有一個通道差兩階也視為失敗。超過 270 萬像素的單一視窗只取中央樣本。`prints` 另在建置成品上操作導播台，檢查大圖、比例、分享和下載。

### 連續光影檢查

`node visual-qa/run.cjs --full --steps=continuity` 在三個光照環境下比較固定機位、環繞運鏡，以及三種畫質。每段先記錄 84 組真實的模擬姿態。先按 60 Hz 的顯示時序渲染，再讓同一批姿態的每一幀都重新更新鏡面。檢查靜止畫格的重複性、相鄰幀平均亮度變化、地面區域的亮度偏差和投影貼圖的尺寸。這項檢查會回讀像素，效能數據請另看 endurance 與 soak。

### 從指尖追蹤到兩個 3D 畫面

`node visual-qa/run.cjs --full --steps=control-path` 會在本機 Vite 上切換節能與高畫質。透過 Playwright 的滑鼠輸入與 Chromium 觸控事件，依序實測 13 景、三種尺寸、兩種畫質，共 78 個組合。此項包含在 `--performance`，未加 `--full` 時抽測飛行、賽車、海面與地震。執行前關閉其他效能測試。保留兩次的 `control-path/control-path.json` 才能對照改動。

- 每筆樣本從瀏覽器收到可信任的指標移動事件開始計時。依序記下指令寫入、應用控制器讀入、物理步進完成、機構與實景繪圖指令提交。毫秒數均從同一事件起算。檢查兩個畫面使用同一個動畫幀的姿態與目標值。賽車橫向位置採實際車道位移除以 2.35 公尺，車輪轉動後，車身需要時間才能轉向。
- `held` 表示新指令尚未取樣就送出的畫面數，必須為 0。`intervening` 包含取樣後等待下一個控制週期的畫面，可能大於 0。`events`、`commands`、`accepted`、`superseded` 分別記錄可信移動、寫入、真正讀入以及讀入前被較新指令取代的次數。靜止或已達極限的接觸未必產生新指令。
- 每個物理步進以獨立的旋轉與平移重算十二個支點，核對六支目標長度、240 Hz 固定步長及畫質檔位。數值誤差以公尺與秒記錄。伺服機構需要時間抵達指令位置，實際長度與目標長度之間可能有追蹤誤差。
- 每組 `pair` 的第 95 百分位超過桌機 34 ms 或觸控模擬 67 ms 時，列為複測提示。這是開發模式的繪圖提交時間，含觀測開銷。硬體觸控採集、GPU 完成時間、實體顯示延遲與手機溫度需另外測量。

### 持續操控與效能

用 `node visual-qa/run.cjs --soak` 在 1440 × 900 連續測試。使用原生 GPU 時，先關閉其他繪圖測試。每個場景先暖機四秒，再於實景中按住滑鼠畫曲線，不定期換向，每一段約十四秒，放開後歸零再開始下一段。每個場景持續取樣三分鐘。使用者指令量、時間推進、掉幀、畫質變化和版面位置都寫入 `soak/endurance.json`。

`moves` 是實際送出的移動事件次數，`drags` 是按下再放開的操作段數，`missed` 是檢查接觸時遺失指標的次數。測試會檢查事件次數、控制值是否變化、實景和平台是否持續提交畫面。數字代表瀏覽器更新，實體螢幕的掃描與手機的散熱表現仍須在裝置上實測。

## 檢閱證據

1. 到 `QA_OUT/index.html` 查看離線報告。輸入名稱可篩選照片。JS 執行指令及結果見 `run.json`。每個步驟的 `logs/步驟名.log` 保留標準輸出及錯誤。`node visual-qa/review-check.cjs $env:QA_OUT` 會以離線瀏覽器核對連結、搜尋、圖庫和窄版鍵盤操作。
2. 確認 `completed`、`unchanged`、`build.sha256`、各步驟 `pass`、`findings` 與 `warnings`。`buildUnchanged` 核對成品，`sourceUnchanged` 核對應用、模擬核心、公開素材、建置設定及測試腳本。兩種 SHA-256 都涵蓋相對檔名及每檔內容。`control-path`、`synchrony`、`optics`、`continuity`、`print-stage` 和 `print-worlds` 需要量測場景幾何、接觸點、反射紋理與實際畫素，因此透過本機 Vite 載入。整輪執行期間應保留相同的原始碼、測試程式與成品。
3. 報告中的狀態數是個別程序的量測筆數。不同程序可能涵蓋同一裝置。`DRY` 程序保留結構化結果和部分錯誤圖。需近看操作前後時，另設全新的 `QA_OUT`，直接執行對應檔案。不要將報告中的狀態加總解讀成實機數。
4. 效能警示需另外判讀。`endurance` 以實際兩個畫面中較慢的更新頻率、95 百分位幀間距和長幀標示需複核項目。桌面目標每秒 60 次更新，觸控模擬目標每秒 30 次。任一畫面停止更新、計時漂移或版面跳動均需處理。由不同顯示更新率、節能狀態、軟體繪圖或其他分頁負載產生的結果要分開記載。
5. 在 `camera.json` 的 `videos` 裡，`tracks.vide.count` 是內建 MP4 封裝的實際影格數，`holds` 是超出一格的顯示區間。`total` 是播放品質 API 回報的影格總量，`frames` 是瀏覽器提供給畫面分析的回呼次數。合成器有可能跳過回呼，這三個數字要分開讀。串流備援錄影以檔案解碼、時間與定位驗收。`long-take` 在全新的瀏覽器錄製 15 秒直式 Full HD，另存編碼器準備時間、逐格時間戳、關鍵影格要求及佇列長度。可在直接執行 `camera.cjs` 的 `shoot` 案例時指定 `TAKE_SECONDS=5`、`10`、`15`、`30` 或 `60`。
6. 對照真實手勢錄影或截圖，逐一檢視文字、讀數層級、手指遮擋、金屬表面與接頭、鏡位切換、抖動和中斷復原。實機補測 iOS 長按、瀏海安全區、瀏覽器工具列、背景恢復、音訊、分享與溫升。

### 製作可離線操作的對照圖庫

此圖庫適合在驗收完畢後交給設計者或測試者。可拉動左右分界比較 V7 與 V8，同一畫面切換鏡位與效果、檢閱 13 段場景短片，並對照手機與桌機的操作位置。請從專案根目錄執行。先依上節取得 `work/cast/bench-light.json` 與兩版照片，再跑完包含 `optics` 的完整驗收。以下假設結果在 `work/matrix`。

~~~powershell
$env:PORTRAITS = '1'
$env:SHOTS = 'hero,joint,bay,lab,ultra,film,back,close,fromBelow'
$env:QA_OUT = 'work/light'
node visual-qa/optics.cjs
$env:SHOTS = $null
$env:PORTRAITS = $null
node visual-qa/atlas/build.cjs --bench=work/cast --light=work/light --optics=work/matrix/optics --out=work/review
$env:QA_OUT = 'work/review-check'
node visual-qa/atlas/check.cjs work/review
$env:QA_OUT = $null
~~~

可另加 `--payload=work/matrix/payload-flow`，載入 13 張桌面雙視窗的搭載物特寫。這組要保留完整照片。加入 `--clip=<賽車直式 MP4>`、`--ocean=<海浪橫式 MP4>`、`--flight=<飛行正方形 MP4>` 可直接在驗收頁切換三種導播台實錄。

加上 `--inset=work/inset` 與 `--rail=work/rail` 可看小窗停靠與回看微調。兩份報告都須通過，並保留繁中 1440×900 及 390×844 的畫面。

直接開啟 `work/review/index.html`。預設只建立相對路徑，不複製照片。需要攜帶整套圖庫時，在新目錄執行建置並加上 `--copy`，連同 assets、授權與 inventory.json 一起保存。建置器會核對拍攝矩陣與原圖雜湊，遇到不符的檔案會停止。檢查程式以 file 網址開啟圖庫，實際拖曳分界、觸控切換、開啟大圖、解碼所有照片並播放短片。

可選用 `--clip=路徑.mp4` 加上從賽車導播台匯出的有聲實錄，或使用 `--results=路徑.json` 顯示這次測量。JSON 的 `stats` 是四組「數值、標籤」字串陣列，`entries` 是「標題、說明」陣列，`rows` 是一列表頭及十三列場景數據，`legend` 是說明統計方法和測試條件的字串。只填經該次報告驗證的數值。工作目錄、測試結果和錄影不會發佈到產品內。

### 雙語手冊印前檢查

重新建置兩份手冊並執行 `pnpm docs:check`。選用裝有 pypdf、pypdfium2、pdfplumber 和 Pillow 的 Python，在專案根目錄執行 `python -X utf8 visual-qa/print-proof.py work/manual-audit`。打開兩套聯絡表，核對每頁的圖說、表格、公式、章名與頁尾，並抽查放大後的原頁。JSON 包含頁數、書籤、連結、字元與檔案指紋。錯字、遺漏符號和排版仍需人工判讀。

### 發現問題後

將重現條件、前後證據、程式檔與行號、影響、修正、重測結果寫在同一筆。客觀缺陷與設計偏好分列。P0 為無法使用、資料遺失或停止失效，P1 為主要路徑受阻或核心結果誤導，P2 為有其他方法完成但明顯受阻，P3 為局部細節或可選建議。優先修正 P0、P1，再由相鄰尺寸和另一語言驗證。確定有用的回歸案例加入 `plan.cjs`，不要只保存結果圖。另保存第一次失敗與後續獨立複測，兩者都註明成品雜湊。

效能組的 `transfer` 逐一開啟 13 個場景。每次使用獨立瀏覽器環境和禁止儲存快取的本機伺服器。先模擬省流量模式，再用預設設定載入。以瀏覽器實際傳輸清單確認動態模組的路徑、圖片和二進位檔的請求模式，檢查預載是否重複下載，以及其他場景的預告片是否搶在第一幀前載入。進入頁面到首個實景檔案請求的時間與進入 LIVE 的時間分別記錄，兩者不能互換。

`first-light` 記錄冷啟動、重訪、圖庫切換、長任務、畫面首次繪製與 LIVE 時刻。要分辨瓶頸，可單獨執行 `node visual-qa/first-light.cjs`。設定 `CPU=1` 會開啟 CDP 取樣，只留下耗時較長的函式和程式位置。設定 `NORMAL=1` 會停用 GL 包裝。設定 `MBPS=20`、`RTT=48` 可重現限速環境。另用 `node visual-qa/image-transfer.cjs` 比較同一檔案直接上傳、預解碼、圖片轉位圖和二進位檔轉位圖。分開看同步工作、解碼和上傳時間，並確認讀回的完整像素資料、尺寸與 Y 方向一致。跨瀏覽器可用 `ENGINES=chromium,webkit,firefox`。這些診斷會改變計時，交付數據請另跑無取樣版本。

效能組的 `cache` 會使用本機預覽伺服器，從工程臺依序切到繁中、再切回英文。它計算伺服器實際收到的 JS、CSS 請求，並比對三次背景掃頻的七組結果。本項不代表其他代管服務的快取策略。

要重拍雙語手冊插圖，先指定空的 `QA_OUT` 目錄，再用 `node visual-qa/figures.cjs` 操作實際建置產物。預設各 17 張，含座艙、近拍、游標和五種控制器的比較結果。另設 `PHONE=1` 並換到空目錄，可用觸控重拍每個語言 11 張同名 `phone-` 圖片。在 `public/docs/figures/` 裡放齊兩套 JPG，再產生文件。可設定 `SHOTS=marine,engineering` 或 `LOCALE=en` 做部分重拍。檢查 `figures.json`、逐張檢查畫面後才複製至文件，腳本不會更改手冊或介面。

磁碟空間少時，可在執行前設定 `$env:QA_EVIDENCE = 'sample'`。透過 `journey.cjs` 下載的 PNG、MP4、WebM、PDF 仍會逐一讀取和驗證，依操作、格式和直橫向各保留第一份。檔名、大小、SHA-256 和保留狀態寫入各流程的 JSON。未設定時完整保留。

若已有完整截圖，重跑整套時可再設 `$env:QA_PHOTOS = 'sample'` 和 `$env:QA_KEEP_PHOTOS = 'focus,angles'`。經由 `kit.cjs` 的截圖仍會逐張取得，在各步驟的 `shots-*.jsonl` 保留檔名、大小、SHA-256 和儲存狀態。每組留下首張、名稱標明異常的照片、指定組別和手動檢閱用的分解圖。比較台、光影取樣和直接輸出相片的工具不受影響。遇到異常，把 `$env:QA_PHOTOS` 設回 `'all'`，在新的輸出目錄完整重拍該組。

若重複驗收的圖片和影片佔用太多空間，可設 `$env:QA_EVIDENCE = 'digest'`。保留所有檢查與操作畫面，對下載檔和成績卡完成驗證並留下 SHA-256，但略過另外儲存一份成品。需重新匯入的實驗 JSON 與 `long-take` 的參考錄影仍會保留。

取景、錄製與驗收分開進行。`render-reel.mjs` 會寫入預覽素材。`world-view.mjs` 在 `THUMBS=1` 時也會更新 `public/worlds/views/`。`optics.cjs` 的 `THUMBS` 與 `SWATCHES`、`identity.cjs` 的 `WRITE_ART` 會更換正式圖檔。一般驗收不需開啟這些寫入選項。

重拍時，逐組用獨立的環境和 `QA_OUT`。整理攝影棚素材時，用 `SHOTS=hero,lab,baylow THUMBS=1` 拍三張環境照片。用 `SHOTS=none RIG_CAMERAS=1 PAYLOADS=all TAKES=1 MATERIALS=1 MAZES=1 LEVELS=1 SWATCHES=1 ART=1` 產生 43 張縮圖與獨立的美術樣張。每組會重設場景、視野與曝光，停止即時更新後仍逐張成像。導播證據的檔名會以 `take-` 開頭，防止覆蓋同名的機構特寫。使用 `SHOTS=hero PORTRAITS=1` 可同時得到即時畫面與原生拍照結果。以上設定交給 `node visual-qa/optics.cjs`。實景使用 `THUMBS=1 VIEWS=all SIZES=384x230` 搭配 `node visual-qa/world-view.mjs`。這些都是環境變數，請依所用的命令列設置。

## 視覺基準與回歸

- 先看三種尺寸的起始畫面，確認語系、版本、Chrome、字型、縮放、工具列狀態一致。由維護者核准後，把 desk-start.jpg、phone-start.jpg、wide-start.jpg 放入獨立、唯讀的 approved/ 目錄。
- 執行 node visual-qa/compare.cjs approved/ visual-qa/results/本次時間戳記/。只比對相同視窗的上方導覽與行動底列或側列。各色頻差超過 32 判為不同像素，比例逾 0.5% 或尺寸改變時退出非零。差異圖標橘色。這是初訂門檻，需以同環境重跑校正。動態 WebGL 不適合整圖精確比對。未核准前不能把現在的缺陷當成永久基準。
- scenes.json 記錄 13 種場景初值、拖曳、放手及歸零。phone、wide、desk 三份 JSON 保留實際動作和狀態。sizes.json 陣列依序為 x、y、寬、高、scrollWidth、scrollHeight。edges.json 記錄可見範圍及中心命中，F1 的 Enter 只用於失敗後復原。motion.json 的每輪 intervals 是原始 rAF 間隔。讀數與框架穩定不保證每一幀已完成 GPU 繪製。free.json 為三組自由操控的實測。
- 手動複核 F6 的分解上盤、S1 手指跟隨、S2 提示遮擋。檢查不同載具的物理回饋是否能從實際動畫辨識，實機驗雙指、旋轉、瀏海、瀏覽器收合、音訊中斷恢復、低電量與久玩發熱。後續新增任務要補完整路徑及操作前、中、後的證據，不可只補網址。
- CI 建議在既有 Pages build 後、publish 前共用同一成品和既有 Playwright。先以唯讀、非阻斷工作保存結果，消除確定的 P1 後，將相應回歸列入合併前阻擋條件。截圖及 JSON 預設保留 14 天，只有人工核准才能換基準。現有 workflows 未更動。

## 第三方工具檢查

- [Impeccable](https://github.com/pbakaus/impeccable/tree/637e3adaa1adc72a38bbb80c82e1f200f239ceec) 的 critique、critique-rubric、audit 為評審流程。使用單一主控端，未滿足雙代理隔離要求，報告已揭露。檢視 Windows 啟動腳本及 .codex/hooks.json、.agents/hooks.json。包裝程式可能抓取並執行引擎。PostToolUse 和 Stop 會自動呼叫 hook，未安裝或啟用。只直接執行經官方清單核對 SHA-256 的 Windows x64 引擎 0.1.51。這是來源一致性檢查，未審計編譯後的每條指令。在此工作區可從專案目錄執行 ../../work/visual-sources/impeccable.exe detect --json app，退出 2 表示有候選項。跨機器不附可執行檔，來源見 [官方檢查碼](https://github.com/pbakaus/impeccable/blob/637e3adaa1adc72a38bbb80c82e1f200f239ceec/.agents/skills/impeccable/scripts/engine-checksums.txt)。本次 SHA-256 為 3a1faf4a05ad96092cc7cbe3c3799cf044802f0d2fd743fc2de14f85c8fe6b1a。
- [Emil Skills](https://github.com/emilkowalski/skills/tree/8660acef2380863cd8a6f40febd208e4f396d0d2) 使用 skills/review-animations/SKILL.md、STANDARDS.md 和 skills/gestures/SKILL.md 的文字規範，未載入整包外掛。每次先看首次使用引導、手勢跟隨、放手結果、取消、中斷、減少動態模式，再檢查時長與緩動是否適合操作頻率。
- [Playwright](https://github.com/microsoft/playwright) 使用專案 CI 已指定的 1.65.2 版。僅專案內安裝 playwright 和 playwright-core。鎖定套件完整性，禁用 npm lifecycle。未安裝全域 CLI、瀏覽器、IDE 外掛或 Git hooks。
- 每輪先按任務做設計走查，再獨立檢視自動偵測資料，最後用程式與截圖交叉驗證。每筆記錄位置、版本、視窗、重現、證據、影響、程式、修正方法、回歸條件與等級，主觀偏好分開。未獲額外授權不向外部模型傳送資料。

## 第二階段的場景庫與手勢驗收

同一套入口會檢查場景庫、實景手勢和動態效能。查閱每個步驟的結束碼，直到所有步驟都完成。有任一新步驟非零即不能只靠 gate.json 判為通過。請在獨立瀏覽器循序執行，其他 GPU 工作會影響計時。

| 腳本 | 主要驗收 | 證據 |
|---|---|---|
| previews.cjs | 13 段影片、逐幀定位與原始數據、拖曳、取消、分類、搜尋、重播、減少動態效果 | previews.json 與 preview 系列截圖 |
| interactions.cjs | 滑鼠、觸控、雙指、指跡、放開、取消、歸零、隔離示範和精密操控 | interactions.json 與 input 系列截圖 |
| interruptions.cjs | 高像素密度、雙指轉盤、重新抓住正在關閉的抽屜、旋轉中斷、制動、Escape、影片載入失敗 | interruptions.json |
| gallery-layout.cjs | 中英文場景庫的 130 個版面狀態、斷點、空結果、中心命中和可見範圍 | gallery-layout.json |
| gesture-layout.cjs | 中英文手勢指南、上緣起手與精密儀表的 126 個版面狀態 | gesture-layout.json |
| lessons.cjs | 13 個場景各自的單指與雙指動畫。逐幀檢查觸點是否裁切、位移和讀數變化，確認示範沒有改變實際平台輸入 | lessons.json 與 26 張示範截圖 |
| paired-mouse.cjs | 實景右鍵模擬雙指，Shift 微調與中途失焦。教學內左鍵拖到雙軸目標、雙擊歸零。一般流程抽四種手勢，完整流程覆蓋全部 13 景 | paired-mouse.json 與右鍵、換手、達標實拍 |
| keyboard.cjs | 在真實輸入欄取得焦點後模擬手機鍵盤壓縮可視區，檢查 22 個畫面狀態 | keyboard.json |
| tablet.cjs | 直立平板、窄長螢幕與切換方向後的選取位置，涵蓋 18 個版面與 2 次換景 | tablet.json |
| micro-motion.cjs | 3 種視窗各 90 次連續移動、事件到 SVG 更新的時間、介面穩定性、影片掉幀和長幀 | micro-motion.json |

自動檢查會攔下缺少手勢反應、版面幾何改變及播放不完整的情況。另看 micro-motion.json 的 response、frames、playback、dropped 和 slow。第一個反映指標移動事件進入瀏覽器回呼到相符 SVG 座標寫入的間隔。後兩組計時是動畫幀呼叫間隔。這些數字都不包含實體面板的完整顯示延遲。影片使用原生解碼器，應和相同設備、相同版本及相同瀏覽器設定的測試相比。先檢查冷啟動，再以全新 QA_OUT 複測。保留每次結果。

在原本的輸出目錄外執行單項檢查，也可以用 QA_LIVE 指向已授權的本專案公開網址。請保留結尾斜線。此選項供 previews、interactions、interruptions、gallery-layout、gesture-layout、lessons 和 micro-motion 使用。完整驗收入口固定使用本機成品。影片失敗注入僅在本機執行。上線後再次檢查網址直達、影片回應、逐幀定位、場景切換與雙指互動。

### 選做的跨瀏覽器檢查

跨引擎組的 `bitmap-life` 會在 Chromium、WebKit、Firefox 中重現飛行、賽車、影像防震與海面切換。刻意讓一次位圖解碼失敗、另一次在進行中退出，再載入同一場景。確認回到原生影像後可以操作，舊圖只釋放一次。顯示卡中斷與恢復另由 `context` 測試。若 WebKit 偶爾出現尺寸觀察器錯誤，設定 `OBSERVE=1`、`EXTENDED=1` 並單獨執行 `node visual-qa/engines.cjs`，報告會保留失敗步驟和相鄰 16 次回呼。此選項不會忽略錯誤。

若本機已有 Playwright 對應版本的 Firefox 與 WebKit，可另外執行 `node visual-qa/engines.cjs`。沿用本機成品及根路徑設定，另設全新的 QA_OUT。這一項會從海浪補償直達場景庫，驗證影片解碼、鍵盤定位、螢幕旋轉、地震振動台的 LOAD → LIVE 順序、操作讀數與雙指示範。結果寫入 engines.json。它不會下載瀏覽器，也不會替代手機實機驗收。

Windows 版 Playwright WebKit 可能缺少 AudioContext，或忽略 Chrome 的 interactive-widget 設定。檢查前者是否停用音效切換，後者需記錄在 notices。播放器先使用本機物件網址以支援不提供分段下載的靜態主機。媒體引擎若拒絕該網址，會再以同一支影片的原網址嘗試一次。

Windows WebKit 開始播放後，videoWidth 可能回報縮放後的播放尺寸。測試先在 loadedmetadata 事件核對 1056 × 528 的原始解析度，再檢查播放中的畫面比例與有效覆蓋範圍。`tests/scene-previews.ts` 另讀取 13 支影片的 AVC 尺寸及樣本數，避免把顯示區大小視為原檔解析度。

### 更新場景短片

原始場景或量測通道變更後才需重新錄製。更新素材前保留舊版本。在專案根目錄先設定上述 Chrome 及 Playwright 路徑，使用支援 WebGL 與 WebCodecs H.264 編碼的瀏覽器。以下範例僅更新海浪補償。

~~~powershell
node visual-qa/render-reel.mjs marine
node --import tsx --test tests/scene-previews.ts
~~~

不傳場景識別碼時重錄全部 13 項。錄製器以本機 Vite 伺服器載入場景模組，依模擬時間推進，直接輸出 1056 × 528 的無聲影片、第一幀圖檔與每秒 30 筆量測值至 public/worlds/previews。每一段 4.8 秒。work/reel 內另存取景檢查圖。檢查所有圖像、曲線與手勢方向後，再做雙語建置並跑完整驗收。

## 操作與畫面是否一致

在建置完成後執行以下命令。每輪都使用新的輸出目錄，避免覆蓋上次的證據。若沒有第二套瀏覽器可先省略最後一行。這些腳本只連線至本機的應用。

~~~powershell
Remove-Item Env:QA_OUT -ErrorAction SilentlyContinue
node visual-qa/run.cjs --interaction
node visual-qa/run.cjs --cross-input
~~~

- [放手座標](release-events.cjs)用瀏覽器送出按下與放開，中間刻意省去移動事件。核對校正值、手動轉盤、示波器、手冊、攝影機及分隔線。切換方向和失去指標捕捉時，取消的手勢不得留下拖曳鎖。
- [中英標題層次](heading-order.cjs)會讀取 Chrome 的無障礙樹，檢查小螢幕隱藏平台標題後的導覽順序。執行 `node visual-qa/run.cjs --full --interaction --steps=heading-order,studio-fit,gesture-layout` 時，同時檢查控制區、手勢與短橫屏。
- [懸浮機構](floating-rig.cjs)檢查停靠、縮放、打斷滑行、鍵盤四角循環、復位、取消和旋轉。在 Chromium 透過 CDP 指定 64 ms 的甩動和 145 ms 的雙擊間距，避免平行測試的排程延遲改變輸入。停靠、再次按住中斷滑行和一般拖動保留瀏覽器時鐘。這些案例只能驗證指定手勢的反應。實機觸控延遲需要獨立量測。[中斷載入](scene-ready.cjs)讓場景先無法顯示，再將機構移到四角，檢查重試與停止鍵能否按下。
- [回放時間尺](replay-time.cjs)從遊樂場、工程臺與匯入資料操作逐格、峰值和細調。[雙點比對](paired-replay.cjs)將 A、B 互換，檢查正負差、單位、數據列、兩指各自移動、實際渲染的青色殘影及離開回放後的控制項。[視窗壓力測試](replay-layout.cjs)重用相同錄製片段，改變視窗尺寸，檢查命中範圍和文字邊界。可單獨執行 `node visual-qa/run.cjs --full --interaction --steps=paired-replay,replay-layout`。已安裝專案指定版本的 Firefox、WebKit 時，可加入 `--cross-input` 並在清單結尾補上 `,pair-webkit,pair-firefox`。若要核對字面邊界，請保留失敗時的同尺寸截圖與 compare.json。
- [接手面板](catalog-grab.cjs)把入場動畫停在 40 ms，用真實觸控事件接手，量測前後位置與列表可見性。這個測試不能用來計算 FPS。[實際開關](catalog-open.cjs)另以未暫停的動畫比對初次及後續開啟、瀏覽器事件與減少動態設定。
- [聲道取樣](sound-channels.cjs)在播放後以 AudioWorklet 讀取壓縮器輸出，核對播放、互動、暫停和恢復。以脈衝區塊計數配合音訊時鐘判讀，時鐘校正提示不能單獨證明聲音中斷。聲道、採樣峰值與單聲道混合都以數位訊號計算，仍需外放與耳機聽測。若要留 WAV，在獨立的空白 QA_OUT 設定 QA_WAV=1，再直接執行該腳本。

### 額外複核

以下項目各自設定不同的空白 QA_OUT。瀏覽器沿用本頁開頭的設定。請勿將測試影片、原始日誌或含絕對路徑的資料推到遠端。

- `node visual-qa/design-review.cjs` 需要將 HEXAMOTION_IMPECCABLE 設為已檢查的 Impeccable Git 工作區。只從指定物件讀取檢測器，核對 SHA-256 後透過本機路由載入。沒有安裝外部 Hooks 或提供寫入端點。抽樣文字要搭配原畫面核對，日誌中的發現不直接當成缺陷。
- `node visual-qa/road-exposure.mjs` 使用專案 Vite 啟動濕地賽道。逐半秒檢查高光比例，再以同一取樣時間核對材質與輪胎接地。設定 ROAD_COMPARE 為前一輪輸出目錄可固定視角並驗證車速、姿態和接地位置相同。
- `node visual-qa/director-samples.cjs` 透過操作導播台匯出海浪和飛行片段。請在前述效能檢查完畢後再執行，以免錄影與測試搶用同一張顯示卡。
- 離線圖冊可加入 `--inset=<floating-rig 目錄> --rail=<replay-time 目錄> --compare=<paired-replay 目錄>`。保留繁中桌面和直向的完整照片。加入 `--copy` 可在另一部電腦離線開啟。產出後執行 `node visual-qa/atlas/check.cjs <圖冊路徑>`，重測縮圖、放大導覽、裝置切換及窄螢幕。
