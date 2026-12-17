# 資料安全期末遊戲

資料安全課期末報告（題目：資料安全桌遊／團康設計）｜K 組 吳東展

- 遊戲網址：<https://colege1028-create.github.io/data-security-game/>
- 玩法簡報：[`slides.html`](https://colege1028-create.github.io/data-security-game/slides.html)

## 遊戲概要

三人一隊的手機團康遊戲，全場 30 分鐘。三人分飾分析師、破譯師、工程師，現場討論分工，資源靠 LINE 群組傳「代碼」交換。純靜態網頁（GitHub Pages），不需要 server，資料存在各自手機的 `localStorage`。

| 角色 | 做什麼 | 交出的代碼 |
| --- | --- | --- |
| A 資安分析師 | 回答資安選擇題，每答對一題，破譯師多 50 次互動 | 送分碼 → 破譯師 |
| B 密碼破譯師 | 花互動次數破解 100 題密文，途中會踩到陷阱 | 結算碼 → 主持人 |
| C 防禦工程師 | 答題賺行動點，查下一個陷阱的種類，買對應工具 | 工具碼 → 破譯師 |

## 流程

1. 開遊戲網址，輸入代號（組別字母＋座號，如 `K1`）並選角色；第一次進入有新手教學。
2. 正式比賽 30 分鐘：A 送分補次數、B 破題、C 預先買工具替 B 解除陷阱。
3. 時間到由破譯師按「結算並產生代碼」，把結算碼貼到群組。
4. 主持人把整段群組紀錄貼進 `rank.html`，自動排名。

| 獎項 | 計分 |
| --- | --- |
| 綜合最佳 | 破解題數 ＋ 剩餘互動次數 ÷ 100 |
| 最佳分析師 | 分析師答對題數 |
| 最佳工程師 | 靠工具抵禦陷阱的次數 |

## 對應的資安概念

| 遊戲元素 | 資安概念 |
| --- | --- |
| A、C 題庫（200 題） | Basic cryptography、Integrity & authentication、Secure communications、Storage security、Digital forensics，加上資安歷史與時事 |
| B 題型：Caesar＋rotation、Vigenère | 古典加密與 brute force：用「一鍵解決」的價格（剩餘步數）當線索逼近 key |
| B 題型：Log 分析 | Digital forensics：用篩選條件從登入紀錄找出攻擊者 IP |
| B 題型：Timing attack | Side-channel attack：伺服器回應時間洩漏 PIN 猜對了幾位 |
| 陷阱 DoS → 防火牆 | Availability：操作代價變三倍 |
| 陷阱竄改 → 備份還原 | Integrity：進度被打亂，靠備份還原 |
| 陷阱 Ransomware → 解密工具 | 每題被鎖 60 秒 |
| 陷阱病毒 → 防毒軟體 | 提示資訊被遮蔽 |
| C 先查情報再買工具 | Threat intelligence 與預防式防禦：工具可預先拆除下一個同種陷阱 |
| 代碼格式 | CRC 檢查碼：打錯任一字母就被擋下（error detection，不是 MAC） |

## 設計亮點：反 AI 標記（honeytoken）

為了抓「請 AI 讀程式碼、偽造高分代碼」的作弊，比賽期間 repo 裡放了一個看起來很好用的代碼產生器當誘餌。正式頁面產生代碼前會先呼叫 `Codec.configure()`，產生器不會，兩者的 CRC 起始值不同。產生器做的代碼照樣能用、照樣計分，但破譯師結算時，結算碼會記下「收過這種代碼」。公開的 `rank.html` 不顯示任何差異，主持人另用私下的排名頁標出被標記的隊伍。比賽結束後已移除產生器（可在 Git 歷史查到）。

限制：連 `common.js` 一起載入、完整照抄正式頁面流程的人抓不到；而且答案驗證在 client 端，開發者工具看得到。這正是 client-side validation 不安全的例子。

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `index.html` | 玩家入口：輸入代號、選角色 |
| `a.html`、`b.html`、`c.html` | 三個角色頁 |
| `rank.html` | 主持人排名 |
| `slides.html` | 玩法說明簡報 |
| `console.html` | 電腦測試台：並排 A、B、C，一鍵傳遞代碼 |
| `lab.html` | 破譯師題型試玩（開發時評估用） |
| `common.js` | 遊戲參數與共用元件 |
| `codec.js` | 代碼編碼／解碼 |
| `questions.js` | A、C 題庫 |
| `style.css`、`play.css` | 樣式 |
