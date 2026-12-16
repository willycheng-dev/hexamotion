# HEXAMOTION

[Browse 13 scenes](https://willycheng-dev.github.io/hexamotion/?scene=marine&sheet=catalog&lang=en) · [Wave demo](https://willycheng-dev.github.io/hexamotion/?scene=marine&lang=en) · [Gesture guide](https://willycheng-dev.github.io/hexamotion/?scene=marine&sheet=help&lang=en) · [繁體中文](README.zh-TW.md) · [MIT license](LICENSE)

HEXAMOTION is a browser-based simulator of a six-axis Stewart platform. Six extendable legs tilt, lift, or steady a deck. The application and the mechanism run side by side, so you can see how the legs respond as you change the inputs.

**Try it first:** Open the wave demo in a WebGL-capable browser, then drag in the ocean view to change the swell. Watch the ship roll and compare it with the stabilized platform. No account or installation is needed. The simulator opens in English by default. Use the language button to switch between English and Traditional Chinese in one click. Switching keeps the selected scene but reloads the browser session. If the code is blocked or WebGL 2 is unavailable, the page still shows a simulator capture with links to the source and verification results.

[![Marine compensation: the ship rolls in the ocean view while the six-actuator platform stays closer to level](docs/screenshots/marine-compensation.jpg)](https://willycheng-dev.github.io/hexamotion/?scene=marine&intro=en&lang=en)

*Marine compensation: compare the vessel tilt with the residual platform tilt. Click the screenshot to try it.*

**Run from source** (Node.js 24 and pnpm 11 recommended):

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:4186/. Development defaults to English. Run `pnpm dev --mode zh` for Traditional Chinese. To try switching languages with one click locally, build the site and serve `dist` with `pnpm start`.

## Take it for a spin

| Scene | Try this |
| --- | --- |
| [Flight cockpit](https://willycheng-dev.github.io/hexamotion/?scene=flight&lang=en) | Drag sideways to bank or pull down to raise the nose. Compare the aircraft and deck angles. |
| [Racing](https://willycheng-dev.github.io/hexamotion/?scene=driving&lang=en) | Steer across the track, push up to accelerate, and pull down to brake. |
| [Marine compensation](https://willycheng-dev.github.io/hexamotion/?scene=marine&lang=en) | Increase the swell and compare how far the vessel and the compensated deck tilt. |
| [Earthquake testing](https://willycheng-dev.github.io/hexamotion/?scene=seismic&lang=en) | Increase the excitation and watch the building sway relative to its foundation. |

| Flight | Racing |
| --- | --- |
| [![Airliner banking alongside the tilted Stewart platform](docs/screenshots/flight-cockpit.jpg)](https://willycheng-dev.github.io/hexamotion/?scene=flight&lang=en) | [![Race car on a circuit alongside the active Stewart platform](docs/screenshots/racing.jpg)](https://willycheng-dev.github.io/hexamotion/?scene=driving&lang=en) |

*Racing screenshot: the adapted Ferrari 458 model is by [vicent091036](https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). See [asset credits](public/worlds/driving/credits.txt) for changes.*

The other nine scenarios cover telescope alignment, spacecraft docking, tilting trains, motion cinema, camera stabilization, balance testing, precision machining, vibration sweeps, and fiber-optic alignment. Each scene has its own gestures, live measurements, and synthesized sound. Read the [English guide](https://willycheng-dev.github.io/hexamotion/?reference=manual&lang=en) or the [English verification results](https://willycheng-dev.github.io/hexamotion/?reference=verification&lang=en). The original full system manual remains in Traditional Chinese.

## Scene library and 26 gesture demonstrations

[![Telescope preview with the platform tilt trace and scene selector](docs/screenshots/library-en.jpg)](https://willycheng-dev.github.io/hexamotion/?scene=optics&sheet=catalog&lang=en)

In the [interactive scene library](https://willycheng-dev.github.io/hexamotion/?scene=marine&sheet=catalog&lang=en), swipe across the preview to change scenes. Drag the orange playhead to inspect the measurement at that instant. Select the eye to preview another scene or select its title to enter. Each silent clip was recorded from the simulator. The live scene takes over when you enter.

Open the hand icon by the input readings to watch a one- or two-finger demonstration. Try twisting two fingers over the ocean to change the direction of the waves, then spread them apart to increase the swell. You can pause or replay the demonstration without moving the live platform.

## Controls and workspaces

Drag the real-world scene to change its inputs. Drag the platform view to orbit the mechanism. Double-tap the scene to center its inputs, or focus it and press Home. Open **Precision controls** for the scene’s dedicated instruments. On a phone the two views rearrange when you rotate the device.

Use **Playground** to drop a ball, draw a tracking path, try a maze, or record a run. **Engineering** shows actuator travel and loads and provides controller comparisons, fault injection, and data export.

[Play on GitHub Pages](https://willycheng-dev.github.io/hexamotion/?lang=en) · [ChatGPT Sites mirror](https://hexamotion-studio.ywcheng.chatgpt.site/?lang=en)

## Test and build

```sh
pnpm exec tsc --noEmit
pnpm test
pnpm build
pnpm start
```

Open http://localhost:4187/ to serve the production build. On Windows, the repository also includes launch and stop scripts.

The [visual acceptance guide](visual-qa/README.md) covers browser tests for gesture response, sample accuracy, video playback, layouts and interruption handling.

## How the simulation works

Inverse kinematics converts a six-degree-of-freedom deck pose into six target leg lengths. Rapier advances the rigid bodies and joints at 240 Hz. The lower mounts allow the cylinders to swing while resisting twist around their own axes. Three.js renders the mechanism and the application scene from their shared simulation state.

The interface lives in [app](app/), the mechanics and scene models in [lib](lib/), and the regression suite in [tests](tests/). See the [system manual](docs/system-manual.md) for the model assumptions, experiments, and documentation build instructions.

## License

The project's original software and documentation are available under the [MIT License](LICENSE). This does not change the licenses of third-party dependencies, models, textures, or other assets. See the notices in the [scene asset directories](public/worlds/) and the dependencies' respective licenses.

## 繁體中文

[探索 13 種場景](https://willycheng-dev.github.io/hexamotion/?scene=marine&sheet=catalog&lang=zh-Hant) · [海浪補償試玩](https://willycheng-dev.github.io/hexamotion/?scene=marine&lang=zh-Hant) · [手勢指南](https://willycheng-dev.github.io/hexamotion/?scene=marine&sheet=help&lang=zh-Hant) · [English](README.en.md) · [ChatGPT Sites](https://hexamotion-studio.ywcheng.chatgpt.site/?lang=zh-Hant)

HEXAMOTION 是可在桌面與手機瀏覽器操作的六軸 Stewart 平台模擬器。在海面調整浪況，觀察船身搖晃和台面如何維持水平。切到機構視窗，可以看到六支致動器如何伸縮。

預設以英文開啟。點選語言按鈕可切換繁體中文。切換時會重新載入頁面，並保留目前場景。

## 動態場景庫與 26 組手勢示範

[![海浪補償預覽、台面殘餘傾角曲線與場景清單](docs/screenshots/library-zh.jpg)](https://willycheng-dev.github.io/hexamotion/?scene=marine&sheet=catalog&lang=zh-Hant)

打開[動態場景庫](https://willycheng-dev.github.io/hexamotion/?scene=marine&sheet=catalog&lang=zh-Hant)，在預覽上左右滑動換景，拖動橘色游標查看那一刻的量測。點清單右側的眼睛只會預覽，點場景名稱就能直接進入。預覽片段由模擬器錄製，進入後改為即時操控。

點輸入回饋旁的「示範」，就能觀看單指和雙指操作。以海浪補償為例，雙指旋轉可改變浪向，向外張開能增加浪高。暫停或重播示範時，平台會保留你原本的指令。重新執行測試的方法收錄在[視覺驗收工作流](visual-qa/README.md)。

## 系統摘要

- **場景控制**涵蓋飛行、賽車、海浪補償、地震、望遠鏡副鏡、太空對接、傾斜列車、動感影院、攝影防震、站姿平衡、曲面加工、振動掃頻與光纖耦合。每個場景都提供實景手勢、同步平台、量測與合成聲音。
- **物理遊樂場**可以投球、畫路徑讓平台帶球循跡、挑戰迷宮，並錄製實驗影片。**工程臺**提供六腿行程與負載量測、控制器比較、故障注入及實驗資料匯出。
- **模擬核心**以逆運動學將六自由度姿態轉為六支致動器的目標長度。Rapier 以 240 Hz 求解剛體與關節，Three.js 描繪機構與場景。致動器下座允許傾擺並約束缸體軸向扭轉。

原始碼位於 `app/` 與 `lib/`，回歸測試位於 `tests/`。[系統手冊](docs/system-manual.md) 說明各場景的物理假設與操作方式。各項第三方模型、影像與素材的來源及授權收錄在 [場景素材目錄](public/worlds/) 中。

手機版控制艙會依方向改排兩個視窗、量測與觸控儀器。「場景」、「儀表」及「工具」能從固定導覽開啟，操作時可長按踏板並同時轉向。進階工作臺同樣固定平台視窗，透過頁籤切換操控與量測。

## 開啟已建置的網頁

從 GitHub 下載原始碼後，請先依下方步驟安裝依賴並執行 `pnpm build`。建置完成後，在 Windows 雙擊「啟動 HEXAMOTION.cmd」。需要 Node.js 22.13 或更新版本。這個啟動器會開啟 http://127.0.0.1:4187/。點頂欄的「遊樂場」或「工程臺」就能進入工作區，「場景控制」可接續原場景。手冊及下載可由頂欄的書本圖示開啟。要結束背景服務，可以雙擊「停止 HEXAMOTION.cmd」。

| GitHub Pages 試玩 | 試試這個動作 |
|---|---|
| [飛行座艙](https://willycheng-dev.github.io/hexamotion/?scene=flight&lang=zh-Hant) | 向右壓桿，看右機翼降低，再比較台面跟上的角度。 |
| [賽車跑道](https://willycheng-dev.github.io/hexamotion/?scene=driving&lang=zh-Hant) | 向上加速，入彎後向下煞車，左右拖曳調整走線。 |
| [海浪補償](https://willycheng-dev.github.io/hexamotion/?scene=marine&lang=zh-Hant) | 加大浪高，看作業船與底座搖晃，再讀補償後的台面傾角。 |
| [建築地震試驗](https://willycheng-dev.github.io/hexamotion/?scene=seismic&lang=zh-Hant) | 提高震幅，對照地基和屋頂的側移，再改變震向比較試體讀值。 |

在實景拖曳可直接控制場景，拖曳同步平台可環視機構。雙點實景或按 Home 歸零。各儀器可從「精密操控」展開，支援滑鼠、觸控與鍵盤。由直達連結進入時，點選喇叭或操作儀器便可啟用聲場。其餘九項與素材來源均可直接從首頁場景庫進入。情境視窗的相機可將場景、機構與同步量測合存為 PNG。各場景下方的素材連結列出模型、背景與材質的作者及授權。

## 從原始碼執行

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Vite 的預設開發網址為 http://127.0.0.1:4186/。靜態建置會將共用應用及相容舊書籤的入口輸出至 dist/。

```sh
pnpm exec tsc --noEmit
pnpm test
pnpm build
pnpm start
```

## 物理與文件

Three.js 負責繪圖，Rapier 以固定 240 Hz 求解套筒、活塞、平台與球的接觸及關節。工程模式另提供以 FK 更新載台的即時運動學模式。十三種產業應用的手勢、模型限制和第一手來源收錄在手冊第三章。

`tests/worlds.ts` 驗證四個 3D 情境與機構的同步關係。以預設機構量得船體與台面合成傾角 RMS 分別為 3.373°、0.348°。地震測試中，試體相對行程峰值為 13.540 mm，九層建築依一階振形、以 90 倍長度比例顯示樓層側移。其餘測試條件與讀值見手冊第 26 章。

功能修改時，同步更新 docs/system-manual.md 與 docs/manual-meta.json。使用安裝了 ReportLab 並能使用繁體中文字型的 Python 3.10+ 執行 pnpm docs:build，再執行 pnpm docs:check。正式建置會核對下載檔與來源的雜湊。

### 授權

本專案原創程式碼及文件採用 [MIT 授權](LICENSE)。第三方套件、模型、材質與其他素材沿用原授權，詳見[場景素材目錄](public/worlds/)及各套件的授權說明。
