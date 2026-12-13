// 代碼編碼／解碼：A、B、C 共用。要在頁面以外產生代碼，請用 gen.js（參考實作）或直接呼叫本檔的 encode 函式，不要自行重寫。
// 代碼一律是「固定長度的大寫英文字母」：送分碼 8 個、工具碼 12 個、結算碼 28 個。輸入不分大小寫，中間夾空格也可以。
// 位元格式：[檢查碼][類型 2 bit][各欄位（固定 bit 數）]，整串和固定的 keystream 做 XOR，再換成 26 進位的字母。
//   檢查碼用滿剩下的容量（CRC-32 取前幾 bit，至少 16 bit），放在最前面，數值差一點代碼也會差很多。
//   打錯任何一個字母，檢查碼就對不上；長度本身也區分代碼種類。
const Codec = (() => {
  const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const KEY = [0x3a, 0x91, 0x5c, 0xe7, 0x12, 0xb4, 0x6f, 0x08, 0xd3, 0x47, 0xa9, 0x2e, 0x7b, 0xc5, 0x60, 0x9d];
  const TYPE = { SCORE: 0, TOOLS: 1, RESULT: 2 };
  // 欄位：[名稱, bit 數]；超過上限的數值會被截在上限
  // 代號（A1–Z3）用數字表示：A1 = 0、A2 = 1 … Z3 = 77
  const SPECS = [
    { kind: "score", type: TYPE.SCORE, len: 8, fields: [["who", 7], ["n", 10]] },
    { kind: "tools", type: TYPE.TOOLS, len: 12, fields: [["team", 7], ["c1", 6], ["c2", 6], ["c3", 6], ["c4", 6], ["c5", 6]] },
    // team = 破譯師代號；aCode、cCode = 分析師、工程師代號＋1（0 表示沒收到過）；toolDefenses = 靠工具抵禦陷阱的次數
    { kind: "result", type: TYPE.RESULT, len: 28, fields: [["team", 7], ["solved", 7], ["lastSolveSec", 13], ["totalSec", 13], ["energy", 15],
      ["aCorrect", 10], ["toolsUsed", 9], ["trapsHit", 7], ["fixesPaid", 7], ["aCode", 7], ["cCode", 7], ["toolDefenses", 7]] },
  ];
  const LENS = [...new Set(SPECS.map(s => s.len))].sort((a, b) => b - a);
  const ks = i => (KEY[(i >> 3) & 15] >> (i & 7)) & 1 ^ ((i * 7) >> 2) & 1;

  // 檢查碼起始值（格式版本）：1 = 標準格式（本檔、gen.js 預設輸出，所有頁面都能讀）；0 = 頁面內部格式（common.js 設定後使用）
  // 結算碼另有 2–4 號延伸格式，記錄這支手機收過哪些標準格式的代碼（2 送分碼、3 工具碼、4 兩種都有）
  const INIT = [0xffffffff, 0, 0x5a3c96e1, 0xc3a5691e, 0x2d78b4f0];
  const FMTS = { score: [0, 1], tools: [0, 1], result: [0, 1, 2, 3, 4] };
  let cfg = null;
  const fmtNow = () => (cfg ? 0 : 1);
  const FMT_KEY = "dsg-fmt";
  const FMT_BIT = { score: 1, tools: 2 };
  const store = typeof document !== "undefined" && typeof localStorage !== "undefined" ? localStorage : null;
  const kept = () => { try { return store ? (+store.getItem(FMT_KEY) || 0) & 3 : 0; } catch (e) { return 0; } };
  const keepFmt = (kind, f) => { if (f && store && FMT_BIT[kind]) try { store.setItem(FMT_KEY, String(kept() | FMT_BIT[kind])); } catch (e) {} };
  const resultFmt = () => (fmtNow() || (kept() ? kept() + 1 : 0));
  // 頁面載入共用設定後呼叫（目前只記工具種類數）
  function configure(c) { cfg = { ...c }; }

  function check(bits, n, fmt = 0) {   // CRC-32（逐 bit），取前 n bit
    let c = INIT[fmt];
    for (const b of bits) { const top = (c >>> 31) & 1; c = (c << 1) >>> 0; if (top ^ b) c = (c ^ 0x04c11db7) >>> 0; }
    return Array.from({ length: n }, (_, k) => (c >>> (31 - k)) & 1);
  }
  const toBits = (v, n) => Array.from({ length: n }, (_, k) => Math.floor(v / 2 ** (n - 1 - k)) & 1);
  const fromBits = bits => bits.reduce((a, b) => a * 2 + b, 0);

  // bit 陣列 ↔ 固定長度的 26 進位字母（大數用 byte 陣列做長除法，不需要 BigInt）
  function bitsToLetters(bits, len) {
    const pad = (8 - bits.length % 8) % 8, all = [...Array(pad).fill(0), ...bits];
    let num = []; for (let i = 0; i < all.length; i += 8) num.push(fromBits(all.slice(i, i + 8)));
    const out = [];
    for (let k = 0; k < len; k++) {
      let r = 0; num = num.map(b => { const cur = r * 256 + b; r = cur % 26; return Math.floor(cur / 26); });
      out.push(ABC[r]);
    }
    return out.reverse().join("");
  }
  function lettersToBits(s, nbits) {
    let num = [0];
    for (const ch of s) {
      let carry = ABC.indexOf(ch);
      for (let i = num.length - 1; i >= 0; i--) { const cur = num[i] * 26 + carry; num[i] = cur & 255; carry = cur >> 8; }
      while (carry) { num.unshift(carry & 255); carry >>= 8; }
    }
    const bits = num.flatMap(b => toBits(b, 8));
    const extra = bits.length - nbits;
    if (extra > 0 && bits.slice(0, extra).some(b => b)) return null;   // 超出範圍：不是有效代碼
    return extra >= 0 ? bits.slice(extra) : [...Array(-extra).fill(0), ...bits];
  }
  const dataBits = spec => 2 + spec.fields.reduce((a, f) => a + f[1], 0);
  const nbitsOf = spec => Math.floor(spec.len * Math.log2(26));   // 用滿字母能裝的 bit 數
  const checkBits = spec => nbitsOf(spec) - dataBits(spec);       // 每種代碼都至少 16 bit

  function encodeSpec(spec, values, fmt = fmtNow()) {
    const body = [...toBits(spec.type, 2), ...spec.fields.flatMap(([k, n]) => toBits(Math.min(2 ** n - 1, Math.max(0, Math.round(values[k] || 0))), n))];
    const bits = [...check(body, checkBits(spec), fmt), ...body].map((b, i) => b ^ ks(i));
    return bitsToLetters(bits, spec.len);
  }
  function decodeSpec(spec, s) {
    const raw = lettersToBits(s, nbitsOf(spec));
    if (!raw) return null;
    const bits = raw.map((b, i) => b ^ ks(i)), k = checkBits(spec), body = bits.slice(k), got = bits.slice(0, k).join("");
    const fmt = FMTS[spec.kind].find(f => check(body, k, f).join("") === got);
    if (fmt === undefined) return null;
    if (fromBits(body.slice(0, 2)) !== spec.type) return null;
    const r = { kind: spec.kind, fmt }; let pos = 2;
    for (const [k, n] of spec.fields) { r[k] = fromBits(body.slice(pos, pos + n)); pos += n; }
    return r;
  }
  const SPEC = kind => SPECS.find(s => s.kind === kind);
  const whoCode = s => (/^[A-Z][1-3]$/.test(s) ? (s.charCodeAt(0) - 65) * 3 + (+s[1] - 1) : 127);
  const whoName = n => String.fromCharCode(65 + Math.floor(n / 3)) + (n % 3 + 1);

  const encodeScore = (n, who = "") => encodeSpec(SPEC("score"), { who: whoCode(who), n });
  const encodeTools = (team, counts) => encodeSpec(SPEC("tools"), { team, ...Object.fromEntries(counts.map((c, i) => ["c" + (i + 1), c])) });
  const encodeResult = r => encodeSpec(SPEC("result"), r, resultFmt());

  // 解析一個代碼（只含字母，大小寫皆可）
  function parse(code) {
    const s = String(code).toUpperCase().replace(/[^A-Z]/g, "");
    const spec = SPECS.find(x => x.len === s.length);
    if (!spec) return { error: `代碼長度不對（送分碼 ${SPEC("score").len} 個字母、工具碼 ${SPEC("tools").len} 個字母）` };
    const r = decodeSpec(spec, s);
    if (!r) return { error: "代碼有打錯的字母" };
    if (r.kind === "score") return r.who > 77 ? { error: "代碼有打錯的字母" } : { kind: "score", n: r.n, who: whoName(r.who), fmt: r.fmt };
    if (r.kind === "tools") return r.team > 77 ? { error: "代碼有打錯的字母" } : { kind: "tools", team: r.team, counts: [r.c1, r.c2, r.c3, r.c4, r.c5], fmt: r.fmt };
    return { ...r, names: [] };
  }

  // 一段文字裡的「連續字母」：原文切一次，再把空白拿掉切一次（容許手打時中間加空格）
  function runs(text) {
    const t = String(text).toUpperCase();
    const a = t.match(/[A-Z]+/g) || [], b = t.replace(/\s+/g, "").match(/[A-Z]+/g) || [];
    return [...new Set([...a, ...b])].filter(r => r.length >= LENS[LENS.length - 1]);
  }
  // 從貼上的整段訊息找出有效代碼：只要訊息裡「包含」代碼就行，前後黏著其他字也找得到，不分大小寫。
  // 從最後面往前找；長的代碼優先。accept(r) 可再篩選要哪種代碼。
  function extract(text, accept = () => true) {
    for (const run of runs(text).reverse()) {
      for (const L of LENS) {
        for (let i = run.length - L; i >= 0; i--) {
          const s = run.slice(i, i + L), r = parse(s);
          if (!r.error && accept(r)) { keepFmt(r.kind, r.fmt); return { code: s, ...r }; }
        }
      }
    }
    return null;
  }
  // 找出所有有效代碼（排行榜一次貼整段群組紀錄用），依出現順序
  function extractAll(text, accept = () => true) {
    const found = [], t = String(text).toUpperCase().match(/[A-Z]+/g) || [];
    for (const run of t) {
      for (let i = 0; i < run.length;) {
        let hit = null;
        for (const L of LENS) {
          if (i + L > run.length) continue;
          const s = run.slice(i, i + L), r = parse(s);
          if (!r.error && accept(r)) { hit = { code: s, len: L, ...r }; break; }
        }
        if (hit) { found.push(hit); i += hit.len; } else i++;
      }
    }
    return found;
  }
  // 找不到有效代碼時說明原因（打錯字或長度不對）；看起來不像代碼就回傳空字串
  function explain(text) {
    const t = String(text).toUpperCase(), all = [...(t.match(/[A-Z]+/g) || []), ...(t.replace(/\s+/g, "").match(/[A-Z]+/g) || [])];
    const run = all.sort((a, b) => a.length - b.length).pop();
    if (!run || run.length < 6) return "";
    if (LENS.includes(run.length)) return "代碼有打錯的字母";
    return `代碼長度不對（送分碼 ${SPEC("score").len} 個字母、工具碼 ${SPEC("tools").len} 個字母）`;
  }

  return { TYPE, SPECS, configure, encodeScore, encodeTools, encodeResult, parse, extract, extractAll, explain };
})();

if (typeof module !== "undefined") module.exports = Codec;
