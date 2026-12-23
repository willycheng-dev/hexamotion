# 08 · 第三方來源與授權

發布的網站在 `third-party-notices.txt` 附上完整授權全文，由 `scripts/runtime-assets.mjs` 於建置時產生。

## V9 新增的執行期依賴

| 套件 | 版本 | 授權 | 用途 |
| --- | --- | --- | --- |
| motion | 12.43.0 | MIT，© 2024 Motion B.V. | 進出場管理、彈簧、WAAPI 動畫 |
| framer-motion、motion-dom | 12.43.0 | MIT | motion 的內部套件 |
| motion-utils | 12.39.0 | MIT | motion 的內部套件 |

## 改寫自下列專案的介面做法

| 專案 | 授權 | 對應檔案 | 使用方式 |
| --- | --- | --- | --- |
| [Motion Primitives](https://github.com/ibelick/motion-primitives) | MIT，© 2024 ibelick | `glide.tsx`、`morph-bar.tsx`、`roll.tsx` | 參考 Animated Background、Toolbar Dynamic、Toolbar Expandable、Text Loop 後重寫 |
| [Cult UI](https://github.com/nolly-studio/cult-ui) | MIT，© 2023 Jordan-Gilliam | `morph-bar.tsx`、`rig-bar.tsx` | 參考 Toolbar Expandable、Dynamic Island 後重寫 |

兩者的授權全文收錄於 `scripts/interface-notices.txt`，並隨網站發布。

## 只參考互動概念

| 專案 | 授權 | 說明 |
| --- | --- | --- |
| [Animate UI](https://github.com/imskyleen/animate-ui) | MIT 加 Commons Clause，© 2025 Elliot Sutton | 參考 Highlight 與提示的互動，並依官方 Skill 的動態規則審查。沒有複製原始碼 |
| [React Bits](https://github.com/DavidHDev/react-bits) | MIT 加 Commons Clause，© 2026 David Haz | 參考 Spotlight Card 的光隨指標移動。沒有複製原始碼 |
| [Aceternity UI](https://ui.aceternity.com/licence) | Aceternity License | 僅研究，未採用 |
| [Libraries.dev](https://libraries.dev/) | 函式庫 MIT，© 2026 Jakub Antalik | 僅研究，未採用 |

## 字型

| 字型 | 授權 | 檔案 |
| --- | --- | --- |
| Geist Sans、Geist Mono | SIL OFL 1.1 | `public/type/Geist-LICENSE.txt` |
| Barlow Condensed | SIL OFL 1.1 | `public/type/Barlow-LICENSE.txt` |

V9 不再使用 IBM Plex Mono，字型檔與授權檔已一併移除。
