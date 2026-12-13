#!/usr/bin/env node
// 代碼產生器（指令列版）：產生或解讀遊戲的送分碼、工具碼、結算碼。網頁版是 gen.html。
//
// 用法
//   node gen.js score <分析師代號> <累計答對題數>
//       例：node gen.js score G1 40        → 8 個字母的送分碼
//       破譯師收到後增加 (n − 已收過的最大 n) × 50 次互動；只收第一個綁定的分析師代號
//
//   node gen.js tools <工程師代號> <防火牆> <備份還原> <解密工具> <防毒軟體> <萬能防禦>
//       例：node gen.js tools G3 4 4 4 4 2  → 12 個字母的工具碼
//       五個數字都是「累計」購買數（各 0–61）；破譯師只套用比之前多出來的部分，
//       每多一個就解除一個作用中的同種陷阱，沒有的話預先拆除下一個同種陷阱
//
//   node gen.js result key=value ...
//       例：node gen.js result team=G2 solved=60 lastSolveSec=1700 totalSec=1790 energy=900 aCorrect=150 toolsUsed=30 trapsHit=20 fixesPaid=0 aCode=G1 cCode=G3 toolDefenses=30
//       → 28 個字母的結算碼。欄位範圍：team A1–Z3；solved 0–100；lastSolveSec、totalSec 0–1800；energy 0–32767；
//         aCorrect 0–600；toolsUsed 0–511；trapsHit、fixesPaid 0–127；toolDefenses 0–61；aCode、cCode A1–Z3（可省略）
//         排名：綜合分 = solved + energy / 100；最佳分析師看 aCorrect；最佳工程師看 toolDefenses
//
//   node gen.js decode <代碼或含代碼的文字>
//       輸出代碼內容（JSON）
//
// 輸出只有代碼本身（decode 除外），可直接貼到破譯師頁的收碼框或排名頁。
const Codec = require("./codec.js");

const codeNum = s => { s = String(s || "").trim().toUpperCase(); return /^[A-Z][1-3]$/.test(s) ? (s.charCodeAt(0) - 65) * 3 + (+s[1] - 1) : -1; };
const codeName = n => String.fromCharCode(65 + Math.floor(n / 3)) + (n % 3 + 1);
const die = msg => { console.error(msg); process.exit(1); };

const [cmd, ...args] = process.argv.slice(2);
if (cmd === "score") {
  const [who, n] = args;
  if (codeNum(who) < 0) die("分析師代號要是 A1–Z3");
  console.log(Codec.encodeScore(Math.max(0, parseInt(n, 10) || 0), who.toUpperCase()));
} else if (cmd === "tools") {
  const [team, ...cs] = args;
  if (codeNum(team) < 0) die("工程師代號要是 A1–Z3");
  const counts = Array.from({ length: 5 }, (_, i) => Math.max(0, parseInt(cs[i], 10) || 0));
  console.log(Codec.encodeTools(codeNum(team), counts));
} else if (cmd === "result") {
  const v = Object.fromEntries(args.map(a => a.split("=")));
  if (codeNum(v.team) < 0) die("team 要是 A1–Z3");
  const r = {};
  for (const [k, x] of Object.entries(v)) r[k] = ["team", "aCode", "cCode"].includes(k) ? codeNum(x) : Math.max(0, parseInt(x, 10) || 0);
  r.aCode = r.aCode >= 0 ? r.aCode + 1 : 0;
  r.cCode = r.cCode >= 0 ? r.cCode + 1 : 0;
  console.log(Codec.encodeResult(r));
} else if (cmd === "decode") {
  const r = Codec.extract(args.join(" "));
  if (!r) die(Codec.explain(args.join(" ")) || "找不到有效的代碼");
  const out = { ...r }; delete out.fmt; delete out.names;
  if (out.kind !== "score") out.team = codeName(out.team);
  if (out.kind === "result") { out.aCode = out.aCode ? codeName(out.aCode - 1) : ""; out.cCode = out.cCode ? codeName(out.cCode - 1) : ""; }
  console.log(JSON.stringify(out, null, 2));
} else {
  die("用法：node gen.js score|tools|result|decode …（詳見本檔開頭）");
}
