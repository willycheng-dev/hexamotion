# 摺疊機裸視 3D

`index.html` 是完整的單一檔案，Three.js 0.186 已內嵌，離線也能開啟。它與 HEXAMOTION 主程式無關，不會進入 `dist`。

- 陀螺儀只在 HTTPS 或 localhost 下有作用；iOS 需要點「體感」授權。
- 瀏覽器不提供實際折疊角度。偵測到半開時先設為 110°，再用滑桿對齊手機。
- 「模擬機身」把同一份畫面貼到折起的兩片螢幕上，從同一個視點觀看，可在桌面檢查投影是否正確。
- 支援 `.glb`，以及連同 `.bin` 與貼圖一起選取的 `.gltf`；不支援 Draco 與 KTX2 壓縮。

頁面程式碼直接在 `index.html` 編輯。升級 Three.js 或用到新的 `THREE.*` 名稱後，在根目錄執行 `node foldable-3d/build.mjs` 更新內嵌程式庫。
