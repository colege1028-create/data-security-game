// 題庫：m 模組、q 題目、o 選項（第一個是正解，顯示時會打亂）、e 解說。A 依序作答，C 用另一種順序。
const QUESTIONS = [
  // Basic cryptography
  { m: "Basic cryptography", q: "資訊安全的 CIA 三要素不包含哪一項？", o: ["Anonymity（匿名性）", "Confidentiality（機密性）", "Integrity（完整性）", "Availability（可用性）"], e: "CIA 是機密性、完整性、可用性。" },
  { m: "Basic cryptography", q: "Caesar cipher 為什麼很容易被暴力破解？", o: ["有意義的 key 只有 25 種", "演算法是公開的", "密文比明文長", "它使用質數"], e: "位移只有 25 種，全部試一遍很快。" },
  { m: "Basic cryptography", q: "Kerckhoffs's principle 主張系統的安全應該建立在什麼上？", o: ["金鑰保密", "演算法保密", "密文長度", "傳輸速度"], e: "演算法可以公開，只要 key 保密就安全。" },
  { m: "Basic cryptography", q: "Symmetric encryption（對稱式加密）的特點是？", o: ["加密、解密用同一把 key", "用公鑰加密、私鑰解密", "完全不需要 key", "只能拿來做簽章"], e: "對稱式加密雙方共用同一把 key。" },
  { m: "Basic cryptography", q: "用 Bob 的 public key 加密的訊息，誰能解開？", o: ["持有 Bob private key 的人", "任何人", "Alice", "CA"], e: "公鑰加密的內容只有對應的私鑰能解。" },
  { m: "Basic cryptography", q: "One-time pad 要做到 unconditionally secure，下列哪一項不是必要條件？", o: ["使用 AES", "key 只用一次", "key 和訊息一樣長且隨機", "key 要保密"], e: "One-time pad 不需要 AES，靠隨機且只用一次的長 key。" },
  // Digital forensics
  { m: "Digital forensics", q: "數位鑑識取得證據後，先計算 hash 的目的是？", o: ["證明證據之後沒有被修改", "把證據加密", "壓縮檔案", "刪除個資"], e: "之後再算一次 hash，相同就代表證據沒變。" },
  { m: "Digital forensics", q: "鑑識時處理原始硬碟的正確做法是？", o: ["製作映像檔，在副本上分析", "直接在原碟上開檔", "先格式化", "重灌系統"], e: "在原碟上操作會改動證據。" },
  { m: "Digital forensics", q: "Chain of custody（證據保管鏈）記錄的是？", o: ["證據被誰、何時、如何處理", "攻擊者的密碼", "網路速度", "硬碟容量"], e: "保管鏈證明證據在過程中沒有被動過手腳。" },
  { m: "Digital forensics", q: "Steganography（隱寫術）和加密最大的不同是？", o: ["隱藏「有訊息存在」這件事", "一定比加密安全", "需要公鑰", "只能用在文字"], e: "加密讓人看不懂，隱寫術讓人不知道有訊息。" },
  { m: "Digital forensics", q: "照片的 EXIF metadata 可能洩漏什麼？", o: ["拍攝地點與時間", "只有檔案大小", "對方的密碼", "不會洩漏任何資訊"], e: "EXIF 常含 GPS 座標與拍攝時間。" },
  { m: "Digital forensics", q: "刪除檔案並清空資源回收筒後，資料通常會？", o: ["還有機會被救回", "立刻永久消失", "自動被加密", "被傳到雲端"], e: "多半只是標記空間可覆寫，內容還在。" },
  // End-to-end secure communications
  { m: "Secure communications", q: "Man-in-the-middle 攻擊主要利用哪個弱點？", o: ["無法確認對方的公鑰真的屬於對方", "AES 太慢", "密碼太長", "封包太小"], e: "攻擊者把自己的公鑰冒充成對方的。" },
  { m: "Secure communications", q: "HTTPS 是 HTTP 再加上什麼？", o: ["TLS", "FTP", "DNS", "SMTP"], e: "HTTPS 用 TLS 保護連線。" },
  { m: "Secure communications", q: "Diffie-Hellman 的用途是？", o: ["在公開通道上協商出共同的 key", "數位簽章", "壓縮資料", "隱藏 IP"], e: "雙方交換公開數值，各自算出同一把 key。" },
  { m: "Secure communications", q: "End-to-end encryption 代表？", o: ["只有通訊兩端能解密，伺服器看不到內容", "伺服器可以解密", "只加密標題", "只在 Wi-Fi 上加密"], e: "中間的伺服器只轉送密文。" },
  { m: "Secure communications", q: "VPN 主要保護的是？", o: ["你和 VPN 伺服器之間的連線", "電腦不會中毒", "密碼強度", "網站內容的真假"], e: "VPN 建立加密通道，出了伺服器就不歸它管。" },
  { m: "Secure communications", q: "CA（憑證機構）簽發 certificate 的目的是？", o: ["證明某個 public key 屬於某個身分", "幫網站加速", "儲存使用者密碼", "產生對稱金鑰"], e: "憑證把公鑰和身分綁在一起，由 CA 擔保。" },
  // Data integrity and authentication
  { m: "Integrity & authentication", q: "Hash function 的特性不包括哪一項？", o: ["可以從 hash 值還原原文", "輸出長度固定", "輸入改一點輸出就大變", "很難找到碰撞"], e: "Hash 是單向的，無法還原。" },
  { m: "Integrity & authentication", q: "MAC 和單純的 hash 有什麼差別？", o: ["MAC 需要 key，能確認訊息來源", "MAC 不需要 key", "MAC 可以還原原文", "兩者沒有差別"], e: "沒有 key 的人算不出正確的 MAC。" },
  { m: "Integrity & authentication", q: "Digital signature 是用哪一把 key 簽的？", o: ["簽署者的 private key", "簽署者的 public key", "收件人的 public key", "雙方共用的 key"], e: "私鑰簽、公鑰驗。" },
  { m: "Integrity & authentication", q: "下列哪一個是 MFA（多因子驗證）？", o: ["密碼＋手機驗證碼", "兩組不同的密碼", "把密碼加長", "勾選「記住我」"], e: "MFA 要結合不同類型的因子：知道的、擁有的、本身的。" },
  { m: "Integrity & authentication", q: "Replay attack 指的是？", o: ["把攔截到的合法訊息重送", "猜密碼", "竄改訊息內容", "癱瘓伺服器"], e: "訊息本身是真的，只是被拿來重複使用。" },
  { m: "Integrity & authentication", q: "防止 replay attack 常用什麼？", o: ["nonce 或 timestamp", "更長的密碼", "壓縮資料", "換瀏覽器"], e: "每則訊息帶唯一值或時間，重送就會被發現。" },
  // Information storage security
  { m: "Storage security", q: "網站儲存使用者密碼的正確方式是？", o: ["加 salt 後用 hash 儲存", "直接存明文", "用 Base64 編碼", "用固定 key 加密後放在同一台伺服器"], e: "外洩時攻擊者也只拿到加鹽的 hash。" },
  { m: "Storage security", q: "Salt 主要用來對付什麼？", o: ["rainbow table（預先算好的表）", "DoS", "釣魚信", "Man-in-the-middle"], e: "每個密碼的 salt 不同，預先算好的表就用不上。" },
  { m: "Storage security", q: "中了 ransomware，最有效的補救是？", o: ["用離線備份還原", "付贖金", "重開機", "換密碼"], e: "付了錢也不保證拿回資料。" },
  { m: "Storage security", q: "3-2-1 備份原則中的「1」指的是？", o: ["至少 1 份放在異地或離線", "只用 1 顆硬碟", "1 天備份一次", "1 組密碼"], e: "3 份資料、2 種媒體、1 份異地。" },
  { m: "Storage security", q: "全磁碟加密（如 BitLocker）主要防範什麼？", o: ["裝置遺失或被偷時資料外洩", "網路釣魚", "電腦中毒", "DDoS"], e: "開機後資料是解密狀態，主要保護離線時。" },
  { m: "Storage security", q: "存取控制的 least privilege 原則是？", o: ["只給完成工作所需的最小權限", "所有人都是管理員", "權限越多越方便", "不設密碼"], e: "權限越少，帳號被盜時損害越小。" },
];
