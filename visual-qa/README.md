# HEXAMOTION 視覺驗收工作流

## 從專案根目錄執行

這套工具隨第一階段翻新加入專案。執行前請確認產品相依套件已安裝，並備份要保留的 dist，建置會重新產生成品。測試工具安裝在 visual-qa，與產品套件分離。PowerShell 的環境變數限本程序及其子程序使用。若 CI 已有 Playwright，只需將 HEXAMOTION_PLAYWRIGHT 指向該套件，略過 npm ci。下方路徑使用 Windows 的既有 Chrome。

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

每輪執行 flows、free、scenes、sizes、edges、studio、motion、第二階段檢查和 gate。結果預設寫入 visual-qa/results/時間戳記/。QA_OUT 可指定新目錄，腳本拒絕覆寫既有目錄。run.json 會記錄 HEAD、執行環境與各步驟結束碼，工作樹中的未提交差異須另存。gate.json 為首輪審查的 103 項條件。studio.json 另外檢查攝影棚、工程照明、相機是否重建、觸控展開與收合、23 種視窗及導覽命中狀態。這些條件只算自動檢查，仍需人工看圖。

執行結果 0 表示流程與自動條件通過。1 表示 gate 有失敗項。2 表示步驟未完成或其他子流程失敗，請看 run.json 各步驟、studio.json 的 errors 及終端輸出。若測得大於 50 毫秒的間隔，應關閉競爭 GPU 的其他測試，再用獨立的新 QA_OUT 執行 node visual-qa/motion.cjs。不要刪除首次量測。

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
| keyboard.cjs | 在真實輸入欄取得焦點後模擬手機鍵盤壓縮可視區，檢查 22 個畫面狀態 | keyboard.json |
| tablet.cjs | 直立平板、窄長螢幕與切換方向後的選取位置，涵蓋 18 個版面與 2 次換景 | tablet.json |
| micro-motion.cjs | 3 種視窗各 90 次連續移動、事件到 SVG 更新的時間、介面穩定性、影片掉幀和長幀 | micro-motion.json |

自動檢查會攔下缺少手勢反應、版面幾何改變及播放不完整的情況。另看 micro-motion.json 的 response、frames、playback、dropped 和 slow。第一個反映指標移動事件進入瀏覽器回呼到相符 SVG 座標寫入的間隔。後兩組計時是動畫幀呼叫間隔。這些數字都不包含實體面板的完整顯示延遲。影片使用原生解碼器，應和相同設備、相同版本及相同瀏覽器設定的測試相比。先檢查冷啟動，再以全新 QA_OUT 複測。保留每次結果。

在原本的輸出目錄外執行單項檢查，也可以用 QA_LIVE 指向已授權的本專案公開網址。請保留結尾斜線。此選項供 previews、interactions、interruptions、gallery-layout、gesture-layout、lessons 和 micro-motion 使用。完整驗收入口固定使用本機成品。影片失敗注入僅在本機執行。上線後再次檢查網址直達、影片回應、逐幀定位、場景切換與雙指互動。

### 選做的跨瀏覽器檢查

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
