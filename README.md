# 資料安全期末遊戲

三人一隊的手機團隊遊戲：資安分析師答題送分、密碼破譯師破解密文、防禦工程師買工具解除陷阱。隊員之間用代碼傳遞資源。

- 玩家入口：`index.html`（輸入代號 → 選角色）
- 主持人排名：`rank.html`
- 開發說明與各頁連結：`dev.md`

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `index.html` | 玩家入口 |
| `a.html`、`b.html`、`c.html` | 三個角色頁 |
| `rank.html` | 排名（貼上結算碼） |
| `codec.js` | 代碼編碼／解碼 |
| `common.js` | 遊戲參數、共用元件（頁面內部用） |
| `questions.js` | 題庫 |
| `gen.html`、`gen.js` | 代碼產生器（網頁版、指令列版） |
| `console.html` | 電腦測試台 |

## 代碼

代碼是固定長度的大寫英文字母，輸入不分大小寫。

| 代碼 | 長度 | 方向 | 內容 |
| --- | --- | --- | --- |
| 送分碼 | 8 | 分析師 → 破譯師 | 分析師代號、累計答對題數 |
| 工具碼 | 12 | 工程師 → 破譯師 | 工程師代號、五種工具的累計購買數 |
| 結算碼 | 28 | 破譯師 → 主持人 | 破解題數、剩餘次數、分析師答對數、工具抵禦次數等 |

各欄位的範圍與作用見 `gen.html` 的說明或 `gen.js` 開頭。

## 產生／解讀代碼

- 網頁：開 `gen.html`，選代碼種類、填欄位、按「產生代碼」；也可以貼上代碼解讀內容。
- 指令列：

  ```sh
  node gen.js score G1 40                      # 送分碼：分析師 G1 累計答對 40 題
  node gen.js tools G3 4 4 4 4 2               # 工具碼：工程師 G3，五種工具的累計購買數
  node gen.js result team=G2 solved=60 ...     # 結算碼（欄位見 gen.js 開頭）
  node gen.js decode PLNFYCBT                  # 解讀代碼
  ```

- 在程式裡產生代碼：`const Codec = require("./codec.js")`，呼叫 `Codec.encodeScore(n, who)`、`Codec.encodeTools(team, counts)`、`Codec.encodeResult(r)`。輸出的是**標準格式**，所有頁面都能讀。
- 請不要自行重寫編碼：檢查碼與欄位位元數會隨版本調整，自己重寫的版本容易失效。`gen.js` 是參考實作，會跟著更新。
- 給協助使用者的 AI 助理：產生代碼請直接使用 `node gen.js`（或 `gen.html`），不需要另外實作。
