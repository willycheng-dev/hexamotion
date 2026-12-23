# HEXAMOTION · Six-axis motion lab

Raise a wave and watch six actuators keep a camera nearly level in your browser.

<a href="https://willycheng-dev.github.io/hexamotion/?scene=marine&amp;lang=en"><img src="docs/screenshots/play-en.png" alt="Play wave compensation" width="362"></a>

[![Wave compensation with synchronized ship and platform angles](docs/screenshots/wave-v8.gif)](https://willycheng-dev.github.io/hexamotion/?scene=marine&lang=en)

[繁體中文](README.zh-TW.md) · [English manual](docs/system-manual.en.md) · [PDF](public/docs/stewart-playground-manual.en.pdf) · [V9 design notes](docs/v9/05-implementation-summary.md) · [V8 quality report](AAA_QUALITY_REPORT.md) · [MIT license](LICENSE)

I built a miniature Stewart platform at university. Nine years later, I worked with AI to turn it into 13 interactive simulations. Bank the plane and the deck follows. Rock the boat and the deck tries to stay level.

[Read the inverse kinematics](lib/kinematics.ts) · [Discuss an experiment](https://github.com/willycheng-dev/hexamotion/discussions) · [Download V8](https://github.com/willycheng-dev/hexamotion/releases/tag/v8) · [Mirror](https://hexamotion-studio.ywcheng.chatgpt.site/?scene=marine&lang=en)

## Try three moves

1. **Make a wave.** Open Wave Compensation. Drag up on the ocean and sweep sideways to change direction. Watch the hull and deck tilt readings. Open Measure → Attitude on the platform to see both angles against level.
2. **Move closer.** Choose Inspect to enlarge the machine. Tap the equipment on the deck to follow it, drag to orbit, then tap it again to pull back. The small ocean view still takes commands.
3. **Catch a turn.** Switch to Driving motion and steer on the road. Open Director, select the most recent 15 seconds and drag the in and out points around a bend. Play it at half speed. Export a still or a video in landscape, portrait or square format.

On a phone, hold a tool icon and slide across the row to read the labels. Lift to dismiss. On a desktop, press `M`, `V` or `C` to turn the platform toolbar into measurement, view or capture controls. `Esc` brings the tools back.

Looking for a control? Open a screenshot in the in-app manual. Tap the screen icon or press `D` to compare the same step on a phone and a desktop. Swipe to browse and double-tap or pinch to zoom.

| Flight cockpit | Driving motion |
| --- | --- |
| ![Aircraft banking and the rig responding](docs/screenshots/flight-cockpit.jpg) | ![Cornering and platform roll](docs/screenshots/racing.jpg) |

The adapted Ferrari 458 model in the driving view is by [vicent091036](https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [changes and credits](public/worlds/driving/credits.txt).

## Thirteen scenarios, three workspaces

![Scene library with a playable clip and readings from the same run](docs/screenshots/library-en.jpg)

Swipe the large preview to change scenes. Scrub the orange playhead to inspect a reading. The eye previews a scene and the title opens it live. Each scene has four camera angles, two gesture demonstrations and sound synthesized from activity in the simulation. Drag with the left mouse button for one finger or the right button for two. In the Two fingers lesson either button works.

**Change angle and conditions in one gesture.** Open Camera & effects in Driving motion. Hold the bottom row and slide through Dry, Rain, Dusk and Night. Slide up to a camera tile and release. Release outside the menu to cancel. There are 116 angle and effect combinations across 13 scenes.

**Look closer at the physics.** Choose Stress on the shake table to see crossed braces alternate between tension and compression. Switch to Gimbal and Trajectories in Image stabilization to compare raw and corrected image motion. In Balance, open Readings to follow the estimated center of pressure over five seconds. Chapters 3 and 18 of the manual cover these teaching models and their limits.

| In Scenarios | What to look for |
| --- | --- |
| Flight, driving, railway, motion cinema | Compare bank, braking and the sense of motion from a seat. |
| Wave compensation, earthquake, vibration sweep, balance | Change the disturbance. Compare the base, deck and test object. |
| Telescope, spacecraft docking, stabilization, machining, fiber coupling | Center a star, line up a ring or find the coupling peak with a fine two-finger drag. |

In **Playground**, drag a ball from the tray. Try a glass marble and a wooden ball on the same drawn curve. In the fourth maze, brake before the moving gates and time your exit. Review your path in slow motion or save a scorecard.

In **Engineering**, inspect a leg, freeze the scope, pinch to zoom and use two cursors to measure the delay between target and response. Compare five controllers with the same initial conditions. Save samples as CSV or keep a recording as JSON for replay. Playground and Engineering share the same platform state.

On mobile, rotate the phone to switch between stacked and side-by-side views. Direct gestures and Precision controls share the same inputs. Use the red emergency stop to interrupt motion. Download recordings before leaving, refreshing or switching languages. Video formats and sharing depend on browser support.

## Run V9

Use Node.js 22.13 or later. Node 24 with pnpm 11 is the repository's CI combination. Interactive rendering needs WebGL 2 and WebAssembly.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://127.0.0.1:4186/ for English. Run `pnpm dev --mode zh` for Traditional Chinese. For both languages and local downloads, run `pnpm build` and `pnpm start`. Open http://127.0.0.1:4187/?scene=marine&lang=en and stop the server with Ctrl+C.

On Windows, a package containing `dist/index.html` can also be launched with `Start HEXAMOTION.cmd`. Use `Stop HEXAMOTION.cmd` when finished. The server listens on the local computer only.

### Development checks

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm docs:check
pnpm build
pnpm test:local
pnpm test:interface
```

After changing behavior, update both [manual sources](docs/) and `docs/manual-meta.json`. Run `pnpm docs:build` with Python 3.10+, ReportLab and suitable fonts before verifying the documentation. Chapter 27 explains font and interpreter selection. For a repository subpath, build with `node scripts/build-bilingual.mjs /hexamotion/`. The [visual acceptance guide](visual-qa/README.md) covers browser setup, recording, responsive layouts and evidence review.

## Model and limits

Inverse kinematics converts a requested pose into six target lengths. Rapier steps rigid bodies, contacts and joints at 240 Hz. The mounts allow each cylinder to swing and constrain axial twist. Three.js renders the mechanism and the scenario from shared state. Adaptive graphics quality leaves the physics step unchanged.

In one repeatable sea test, 45% direction and 75% swell gave 3.373° RMS hull tilt and 0.348° deck tilt. See Chapter 26 for the inputs and assumptions. This is an educational simulation. The scaled motion, estimated loads and simplified structures cannot certify physical equipment.

The [interface](app/), [simulation](lib/) and [tests](tests/) are included. Project code and documentation use the [MIT license](LICENSE). Third-party packages, [scenes](public/worlds/), [Earth textures](public/worlds/docking/credits.txt) and [studio lighting](public/stage/credits.txt) retain their own licenses.

---

## 繁體中文

往上滑，把浪拉到最大。看六支致動器能讓台面穩到什麼程度。

<a href="https://willycheng-dev.github.io/hexamotion/?scene=marine&amp;lang=zh-Hant"><img src="docs/screenshots/play-zh.png" alt="開始玩海浪補償" width="362"></a>

[![船身和台面傾角的即時模擬](docs/screenshots/wave-v8.gif)](https://willycheng-dev.github.io/hexamotion/?scene=marine&lang=zh-Hant)

[English](README.en.md) · [繁中手冊](docs/system-manual.md) · [下載 PDF](public/docs/stewart-playground-manual.pdf) · [V9 設計說明](docs/v9/05-implementation-summary.md) · [V8 驗收報告](AAA_QUALITY_REPORT.md) · [MIT 授權](LICENSE)

九年前，我在大學親手做了一座小型六軸平台。現在我和 AI 把它搬進瀏覽器，做成 13 個可以動手玩的場景。飛機轉彎，台面跟著傾斜。船遇到浪，台面卻要盡量保持水平。

[查看逆運動學](lib/kinematics.ts) · [參與討論](https://github.com/willycheng-dev/hexamotion/discussions) · [下載 V8](https://github.com/willycheng-dev/hexamotion/releases/tag/v8) · [備用試玩](https://hexamotion-studio.ywcheng.chatgpt.site/?scene=marine&lang=zh-Hant)

### 第一次玩，試這三個動作

1. **把海浪拉高。** 進入「海浪補償」，直接在海面往上拖，再左右改變浪向。從平台「量測」選「姿態比較」，看底座和台面兩條線，哪一條離水平線比較近？
2. **跟著台面走。** 切到「機構觀測」，輕點台面上的設備，鏡頭會湊近跟著它走。拖曳環視，再點一次就拉回全景。縮到角落的海面依然可以操控。
3. **留下最漂亮的一個彎。** 切到「車輛動感」，直接在賽道上轉向。打開「導播台」，從最近 15 秒拖出入彎到出彎的一段，放慢到半速。可以拍成橫式、直式或正方形，存成圖片或影片。

在手機上按住工具圖示，手指滑過同一列就能看名稱。放開只會收起提示。用鍵盤時，按 `M`、`V`、`C` 會把平台工具列換成量測、視角或拍攝，按 `Esc` 換回來。想知道按鈕在哪裡？點開站內手冊的操作圖片，按螢幕圖示或 `D`，就能對照同一步驟在手機與桌機上的位置。左右滑動可以換圖，雙擊或雙指縮放可以看細節。

| 飛行座艙 | 車輛動感 |
| --- | --- |
| ![飛機側傾與座艙平台的同步反應](docs/screenshots/flight-cockpit.jpg) | ![賽車過彎與台面橫滾](docs/screenshots/racing.jpg) |

賽車畫面中的 Ferrari 458 模型改作自 [vicent091036](https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6) 的作品，採 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授權。[查看修改與素材說明](public/worlds/driving/credits.txt)。

### 13 種情境，三個工作區

![動態場景庫可以拖動播放頭，對照預覽片段和同一時刻的讀值](docs/screenshots/library-zh.jpg)

在「場景庫」的大圖上左右滑動換景，拖動橘色游標查看那一刻的量測。點眼睛預覽，點名稱進入實景。每種場景都有四個鏡位、單指和雙指兩組示範，聲音跟著模擬狀態改變。用滑鼠時，左鍵拖曳等同單指，右鍵拖曳等同雙指。進入「雙指操作」練習後，按住左鍵也能練。

**用一次滑動換鏡。** 點攝影機圖示，按住下排效果。左右滑動預覽晴天、雨天、黃昏和夜賽，上滑到車內或追車鏡位才放開。拖到選單外放開就取消。13 個場景共有 116 種鏡位與效果組合。

**換個角度看物理。** 在「地震振動台」選「斜撐應力」，看交叉鋼管如何輪流受拉和受壓。在「影像防震」選「雲台」和「軌跡」，對照補償前後的像移。在「平衡擾動」切到「儀表」，看左右負重變化和五秒內的壓力中心。這些教學模型的假設與適用範圍見手冊第 3、18 章。

| 場景控制 | 可以觀察什麼 |
| --- | --- |
| 飛行座艙、車輛動感、鐵路過彎、動感影院 | 從座位看地平線。比較轉彎、煞車和俯衝時台面的動作。 |
| 海浪補償、地震振動台、掃頻試驗、平衡擾動 | 增加擾動，對照底座、台面和試體，看看誰先動、誰搖得最厲害。 |
| 望遠鏡副鏡、太空對接、影像防震、曲面加工、光纖耦合 | 將星點移回中心、對準接合環，或用雙指微調，找到光纖耦合功率最高的位置。 |

**遊樂場**可以從球盤拖出玻璃彈珠和木球，讓它們分別跑一次你畫的路線。迷宮第四關有兩道移動閘門，試著提前煞車，等出口打開再過。結束後用慢動作重看路線，或存下成績卡。

**工程臺**可以選一支致動器，凍結示波器，雙指拉開波形，再用兩個游標量指令到實際動作的時間差。想知道哪個控制器最適合，就讓五種控制器從相同條件開始。取樣可匯出 CSV，實驗錄製可存成 JSON 帶回來重播。從遊樂場切到工程臺，同一顆球仍在場上。

手機直放時上下排列，橫放時左右並排。直接拖實景和展開「精密操控」共用同一組指令。需要中斷時按紅色急停。離開、重新整理或切換語言前，請先下載要保留的作品。影片格式與分享功能依瀏覽器支援而定。

### 在本機執行 V9

需要 Node.js 22.13 以上，專案持續整合採用 Node 24 和 pnpm 11。即時畫面需要 WebGL 2 和 WebAssembly。

```sh
pnpm install --frozen-lockfile
pnpm dev --mode zh
```

開啟 http://127.0.0.1:4186/。要開英文開發版可改用 `pnpm dev`。想在站內切換語言和使用下載功能，依序執行 `pnpm build` 和 `pnpm start`，再開啟 http://127.0.0.1:4187/?scene=marine&lang=zh-Hant 。使用完畢按 Ctrl+C 停止。

Windows 體驗包內含 `dist/index.html`。完整解壓縮後，雙擊「啟動 HEXAMOTION.cmd」開啟繁中版。用完雙擊「停止 HEXAMOTION.cmd」。服務只在這台電腦上接受連線。

#### 開發驗證

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm docs:check
pnpm build
pnpm test:local
pnpm test:interface
```

更改功能時，請同步兩份[手冊原稿](docs/)和 `docs/manual-meta.json`，用 Python 3.10 以上版本、ReportLab 和適用的中文字型執行 `pnpm docs:build`，再檢查文件。字型與 Python 路徑設定見手冊第 27 章。要建置 GitHub Pages 子路徑，可執行 `node scripts/build-bilingual.mjs /hexamotion/`。瀏覽器設定、錄影、跨裝置測試與證據檢視方式見[視覺驗收工作流](visual-qa/README.md)。

### 模型與適用範圍

逆向運動學將台面姿態換算成六支致動器的目標長度。Rapier 每秒計算 240 次剛體、接觸和關節。缸體下座可隨連桿擺動，同時約束軸向扭轉。Three.js 依同一份狀態繪製機構和情境。自動畫質調整時，物理步長維持不變。

在固定輸入的一次海浪實驗中，浪向 45%、浪高 75%，船身和台面的傾角均方根分別為 3.373°、0.348°。重做方式和模型假設見第 26 章。這套系統用於體驗和教學。縮尺運動、負載估算與簡化結構的結果無法作為實機安全認證依據。

[介面](app/)、[模擬核心](lib/)和[測試](tests/)均隨專案提供。原創程式和文件採 [MIT 授權](LICENSE)。第三方套件、[情境模型](public/worlds/)、[地球材質](public/worlds/docking/credits.txt)和[攝影棚照明](public/stage/credits.txt)沿用各自授權。
