# HEXAMOTION 發布規則

每次完成本專案新版並通過驗收後，除非使用者另有指示，主控端應在同一次任務內主動發布至下列兩站，並確認兩站均已更新。這項授權適用本專案後續正式新版，不含未完成的開發中變更。

1. 確認版本、來源與工作樹，避免納入機密、本機工作檔或無關變更。依 visual-qa/README.md 執行受影響流程與跨裝置檢查。核對雙語手冊、測試及兩種部署路徑。
2. 同步完整原始碼到 willycheng-dev/hexamotion 的 main，以既有 GitHub Actions 發布 https://willycheng-dev.github.io/hexamotion/ 。確認對應提交的 Pages 工作流程成功。保留遠端變更，禁止強制推送。
3. 使用 Sites 技能更新 .openai/hosting.json 指定的原站 https://hexamotion-studio.ywcheng.chatgpt.site/ ，以根路徑建置，保留原受眾。使用同版原始碼，確認正式部署成功。不可把 Sites 憑證寫入儲存庫。
4. 實際開啟兩個正式網址，核對新版資源與場景手勢。回報兩個連結和版本。任一站失敗應診斷、修正、重試，明確列出仍未完成的項目。
