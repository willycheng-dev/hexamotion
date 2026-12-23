# 02 · 外部介面研究

研究日期 2026-12-22。每一項都看過官方頁面，能取得原始碼的也讀了原始碼。

## 來源與查證方式

| 來源 | 官方頁面 | 原始碼 | 授權 |
| --- | --- | --- | --- |
| Animate UI | 已開啟 [首頁](https://animate-ui.com/)、[文件](https://animate-ui.com/docs)、[Tabs](https://animate-ui.com/docs/components/animate/tabs) | [imskyleen/animate-ui](https://github.com/imskyleen/animate-ui)，含官方 Skill | MIT 加 Commons Clause |
| Motion Primitives | 已開啟五個元件頁 | [ibelick/motion-primitives](https://github.com/ibelick/motion-primitives) | MIT |
| React Bits | 已開啟元件頁。首次造訪的促銷視窗會蓋住展示，屬性表與說明仍可讀 | [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits) | MIT 加 Commons Clause |
| Cult UI | 已開啟三個元件頁 | [nolly-studio/cult-ui](https://github.com/nolly-studio/cult-ui) | MIT |
| Aceternity UI | 已開啟元件總覽、四個元件頁與 [授權頁](https://ui.aceternity.com/licence) | 未公開儲存庫，只讀到頁面內容 | Aceternity License：可用於成品，不可再散布原始檔 |
| Libraries.dev | 已開啟 [首頁](https://libraries.dev/)。`/border-beam` 回應 404，改讀官方 GitHub | [Jakubantalik/border-beam](https://github.com/Jakubantalik/border-beam)，其 Skill 內含各函式庫文件 | 函式庫 MIT，機器學習模型另有授權 |
| Motion | 已開啟 [減少套件體積](https://motion.dev/docs/react-reduce-bundle-size) | npm 套件 `motion` 12.43 | MIT |

**無法驗證的部分：** Aceternity 的展示圖片與 Libraries.dev 的展示 API 位於未開放的網域，因此沒有看到完整的動態效果。沒有任何來源提供可在本專案重現的效能數字，下表的效能與手機欄是依原始碼或文件判斷，不是量測值。

## Animate UI Agent Skill

官方入口為 `npx skills add imskyleen/animate-ui`。Skill 的做法是替換 shadcn/ui、Radix、Base UI 或 React Aria 的匯入。本專案沒有這些函式庫，因此沒有執行安裝指令，改為直接載入官方 `SKILL.md`，依其路徑 C（自訂標記）套用規則：

- 每種動作角色只有一個數值。
- 進場用減速曲線，離場更短。
- 彈出面板從觸發點展開。
- 天天重複的操作取最短形式。
- 循環只在真的等待時出現。

## 候選清單

「採用」指依其互動模式在本專案重新實作。沒有直接複製 Animate UI、React Bits 或 Aceternity 的原始碼。

### 用途與結論

| 候選 | 來源 | 視覺目的 | 互動行為 | 適用性 | 整合成本 | 結論 |
| --- | --- | --- | --- | --- | --- | --- |
| [Highlight](https://animate-ui.com/docs) | Animate UI | 指出目前選取 | 一個底面在項目間滑動 | 高 | 低 | 採用於 `glide.tsx` |
| [Tabs](https://animate-ui.com/docs/components/animate/tabs) | Animate UI | 切換內容 | 底面滑動，內容面板隨高度調整 | 中 | 低 | 採用指示器，不採高度動畫，以免 3D 視窗跟著改尺寸 |
| [Sheet / Dialog](https://animate-ui.com/docs) | Animate UI | 次要工作 | 由邊緣彈入，可中斷 | 低 | 高 | 不採用。現有原生 `dialog` 與拖曳慣性更完整 |
| [Tooltip](https://animate-ui.com/docs) | Animate UI | 說明圖示 | 相鄰提示共用一個泡泡 | 高 | 低 | 採用概念於 `pointer-hints.ts`，並顯示快捷鍵 |
| [Animated Icons](https://animate-ui.com/docs) | Animate UI | 狀態變化 | 圖示描邊或變形 | 中 | 中 | 改以 CSS 交換兩個圖示，見 `swap-icon.tsx` |
| [Animated Background](https://motion-primitives.com/docs/animated-background) | Motion Primitives | 選取或停留的底面 | 底面移到目標項目 | 高 | 低 | 採用於 `glide.tsx`，改用 `motion/mini` |
| [Toolbar Dynamic](https://motion-primitives.com/docs/toolbar-dynamic) | Motion Primitives | 依工作改變寬度的工具列 | 點選後展開，點外側收回 | 很高 | 中 | 採用於 `morph-bar.tsx` |
| [Text Loop](https://motion-primitives.com/docs/text-loop) | Motion Primitives | 輪播文字 | 定時上下切換 | 低 | 低 | 只取進出方式，改由選取觸發，見 `roll.tsx` |
| [Sliding Number](https://motion-primitives.com/docs/sliding-number) | Motion Primitives | 數字滾動 | 每位數獨立滾動 | 低 | 中 | 不採用。遙測必須顯示取樣值，不能插值 |
| [Transition Panel](https://motion-primitives.com/docs/transition-panel) | Motion Primitives | 切換面板內容 | 交叉淡化 | 中 | 低 | 概念用於工具列內容交換 |
| [Spotlight Card](https://reactbits.dev/components/spotlight-card) | React Bits | 游標附近的柔光 | 光隨指標移動，按下變亮 | 中 | 低 | 自行實作，只用在場景清單 |
| [Click Spark](https://reactbits.dev/animations/click-spark) | React Bits | 點擊火花 | 線條向外散開 | 低 | 低 | 不採用。與精密儀器的語氣不合 |
| [Metallic Paint](https://reactbits.dev/animations/metallic-paint) | React Bits | 液態金屬標誌 | 金屬持續流動 | 低 | 高 | 不採用。啟動畫面改用 CSS 金屬光澤 |
| [Elastic Slider](https://reactbits.dev/c/animations) | React Bits | 滑桿觸感 | 拖過界會拉伸 | 低 | 中 | 不採用。彈性會讓數值看起來不準 |
| [背景系列](https://reactbits.dev/c/backgrounds) | React Bits | 動態背景 | 持續流動 | 低 | 中 | 不採用。主角是 3D 場景 |
| [Dynamic Island](https://www.cult-ui.com/docs/components/dynamic-island) | Cult UI | 依情境變形的容器 | 預設尺寸間切換 | 高 | 中 | 採用「一個表面、一項工作」概念 |
| [Toolbar Expandable](https://www.cult-ui.com/docs/components/toolbar-expandable) | Cult UI | 步驟式工具列 | 展開成分步面板 | 中 | 中 | 採用原位展開，不採步驟面板 |
| [Expandable](https://www.cult-ui.com/docs/components/expandable) | Cult UI | 卡片展開細節 | 高度與內容一起展開 | 低 | 中 | 不採用。會推動 3D 視窗 |
| [Compare](https://ui.aceternity.com/components/compare) | Aceternity UI | 前後對照 | 停留或拖曳分隔線 | 中 | 中 | 不採用原件。現有回看比較已有自己的雙畫面 |
| [Card Spotlight](https://ui.aceternity.com/components/card-spotlight) | Aceternity UI | 卡片聚光 | 徑向光隨指標揭露紋理 | 低 | 中 | 不採用，較輕的作法已足夠 |
| [Moving Border](https://ui.aceternity.com/components/moving-border) | Aceternity UI | 環繞邊框的光 | 持續循環 | 低 | 低 | 不採用。沒有功能目的 |
| [Floating Dock](https://ui.aceternity.com/components/floating-dock) | Aceternity UI | 浮動導覽 | 靠近時放大 | 低 | 中 | 不採用。會讓目標在指標下移動 |
| [Border Beam](https://github.com/Jakubantalik/border-beam) | Libraries.dev | 等待中的邊框光 | 光沿邊框行進 | 低 | 低 | 不採用。作者也建議只用於三秒以上的等待 |
| [Liquid Metal](https://libraries.dev/) | Libraries.dev | 金屬按鈕 | 金屬流動 | 低 | 中 | 不採用。以靜態漸層表現金屬旋鈕 |
| [Thinking Orbs](https://libraries.dev/) | Libraries.dev | 思考中的狀態 | 粒子球 | 低 | 低 | 不採用。啟動畫面改用真實階段刻度 |
| [Gooey](https://libraries.dev/) | Libraries.dev | 元素相融 | 相近的形狀融合 | 低 | 中 | 不採用 |
| [Distortion Waves](https://libraries.dev/) | Libraries.dev | 畫面切換 | 波紋推動換場 | 中 | 高 | 不採用。換場以同一張大圖接續，見 `scene-flight.ts` |

### 技術條件

| 候選 | 實作 | 依賴 | 授權 | 執行成本 | 手機 | 無障礙 |
| --- | --- | --- | --- | --- | --- | --- |
| Highlight | 量測目標後移動單一元素 | motion | MIT+CC | 單一元素，低 | 可 | 需自行保留 ARIA 狀態 |
| Tabs | TabsHighlight 加 TabsContents | motion | MIT+CC | 高度動畫會觸發排版 | 可 | 方向鍵操作 |
| Sheet / Dialog | 包裝 Radix、Base UI | motion、Radix | MIT+CC | 低 | 可 | 焦點鎖定由底層提供 |
| Tooltip | 共用版面動畫 | motion | MIT+CC | 低 | 觸控不適用 | 需鍵盤焦點觸發 |
| Animated Icons | motion 描邊動畫 | motion | MIT+CC | 多圖示時偏高 | 可 | 純裝飾 |
| Animated Background | `layoutId` 共用版面 | motion | MIT | `layoutId` 需載入版面引擎 | 可 | 無內建減少動態 |
| Toolbar Dynamic | 兩個固定寬度（98、300 px）間動畫。同庫的 Toolbar Expandable 才量測內容 | motion、lucide | MIT | 寬度動畫範圍小 | 可 | 需補 `role=toolbar` |
| Text Loop | 計時器加 AnimatePresence | motion | MIT | 低，但會一直循環 | 可 | 循環文字干擾閱讀 |
| Sliding Number | 每位數十個節點 | motion、react-use-measure | MIT | 節點多 | 可 | 螢幕報讀需另給文字 |
| Transition Panel | AnimatePresence | motion | MIT | 低 | 可 | 需管理焦點 |
| Spotlight Card | CSS 變數加徑向漸層 | 無 | MIT+CC | 低 | 無停留，需略過 | 純裝飾 |
| Click Spark | canvas 加逐幀繪製 | 無 | MIT+CC | 每次點擊啟動繪圖 | 可 | 純裝飾 |
| Metallic Paint | WebGL 著色器，超過千行 | 無 | MIT+CC | 需要第三個 WebGL context | 耗電 | 純裝飾 |
| Elastic Slider | 指標事件加彈簧 | 無 | MIT+CC | 低 | 可 | 已含鍵盤處理 |
| 背景系列 | 多為自寫 WebGL | 少數用 ogl 或 three | MIT+CC | 高 | 耗電 | 純裝飾 |
| Dynamic Island | 尺寸預設加 motion | motion | MIT | 單一容器，低 | 可 | 原始碼沒有減少動態處理 |
| Toolbar Expandable | 受控步驟加捲動區 | motion、Radix scroll-area | MIT | 中 | 面板偏高 | 文件列出鍵盤與焦點 |
| Expandable | react-use-measure | motion、react-use-measure | MIT | 會觸發排版 | 可 | 需補展開狀態 |
| Compare | 以 shadcn 安裝，頁面未說明實作 | Sparkles 元件 | Aceternity | 粒子有持續成本 | 可拖曳 | 需補鍵盤 |
| Card Spotlight | 徑向漸層，細節未公開 | 頁面未列 | Aceternity | 中 | 無停留 | 純裝飾 |
| Moving Border | 頁面未說明實作 | 頁面未列 | Aceternity | 持續循環 | 耗電 | 純裝飾 |
| Floating Dock | 以 MotionValue 傳遞指標位置 | motion | Aceternity | 中 | 另有手機版 | 圖示需文字 |
| Border Beam | CSS 圖層，脈動共用 30 fps 時脈 | 無 | MIT | 低到中 | 可 | 旋轉型不理會減少動態 |
| Liquid Metal | WebGL2，共用 context | 無 | MIT | 多一個 context，持續合成 | 耗電 | 需手動暫停才符合減少動態 |
| Thinking Orbs | 2D canvas | 無 | MIT | 中 | 可 | 減少動態時為靜止圖 |
| Gooey | SVG 濾鏡 | 無 | MIT | WebKit 以 CPU 柵格化 | 風險高 | 可 |
| Distortion Waves | WebGL2 畫布 | 無 | MIT | 換場時多一個 context | 耗電 | 減少動態時改淡化 |

「MIT+CC」指 MIT 加 Commons Clause，限制販售軟體本身。

## 結論

共 27 個候選，涵蓋六個來源。最後只新增一個執行期依賴 `motion`，並只取三個部分：`AnimatePresence` 的進出場管理、`motion/mini` 的 WAAPI 動畫，以及彈簧曲線產生器。Motion 文件指出 `domAnimation` 會增加約 24 kB，因此進出場改由共用的 `presence.ts` 直接呼叫瀏覽器動畫，不載入該功能包。
