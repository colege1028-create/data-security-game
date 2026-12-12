// 代碼編碼／解碼：A、B、C 共用。
// 格式：byte0 = salt；byte1 = header（ver 2 bit、type 4 bit、保留 2 bit）；byte2 起 = payload（數值用 varint）。
// header 與 payload 都和 keystream(salt) 做 XOR，再用 Base64url（不補 =）輸出。
const Codec = (() => {
  const KEY = [0x3a, 0x91, 0x5c, 0xe7, 0x12, 0xb4, 0x6f, 0x08, 0xd3, 0x47, 0xa9, 0x2e, 0x7b, 0xc5, 0x60, 0x9d];
  const VERSION = 1;
  const TYPE = { SCORE: 0, ATTACK: 1, TRADE: 2, PHASE: 3, DEFENSE: 4, RESULT: 5, TOOLS: 6 };

  const ks = (s, i) => KEY[(s + i) & 15] ^ ((s * 31 + i * 17) & 255);

  function varint(n) {
    const out = [];
    do {
      const b = n % 128;
      n = Math.floor(n / 128);
      out.push(n ? b | 128 : b);
    } while (n);
    return out;
  }

  function readVarint(bytes, pos) {
    let n = 0, mul = 1, b;
    do {
      if (pos >= bytes.length) return null;
      b = bytes[pos++];
      n += (b & 127) * mul;
      mul *= 128;
    } while (b & 128);
    return { value: n, pos };
  }

  const toB64url = bytes =>
    btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  function fromB64url(str) {
    let s = str.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    return Array.from(atob(s), c => c.charCodeAt(0));
  }

  function encode(type, payload) {
    const s = crypto.getRandomValues(new Uint8Array(1))[0];
    const body = [(VERSION << 6) | (type << 2), ...payload].map((b, i) => b ^ ks(s, i));
    return toB64url([s, ...body]);
  }

  function decode(code) {
    let raw;
    try { raw = fromB64url(code); } catch (e) { return { error: "代碼格式錯誤" }; }
    if (raw.length < 2) return { error: "代碼太短" };
    const s = raw[0];
    const b = raw.slice(1).map((x, i) => x ^ ks(s, i));
    const ver = b[0] >> 6, type = (b[0] >> 2) & 15;
    if (ver !== VERSION) return { error: "代碼版本不符，請重新整理網頁" };
    return { type, payload: b.slice(1) };
  }

  // 字串：UTF-8 長度（varint）＋內容；用來帶送出者的名字
  const encStr = s => { const u = [...new TextEncoder().encode(String(s || "").slice(0, 20))]; return [...varint(u.length), ...u]; };
  function decStr(p, pos) {
    const len = readVarint(p, pos);
    if (!len || len.pos + len.value > p.length) return null;
    return { value: new TextDecoder().decode(new Uint8Array(p.slice(len.pos, len.pos + len.value))), pos: len.pos + len.value };
  }

  // 送分碼：累計題數，後面接送出者名字（舊版只讀題數，多出的位元組會被忽略）
  const encodeScore = (n, who = "") => encode(TYPE.SCORE, [...varint(n), ...encStr(who)]);

  function decodeScore(code) {
    const r = decode(code);
    if (r.error) return r;
    if (r.type !== TYPE.SCORE) return { error: "這不是送分代碼" };
    const v = readVarint(r.payload, 0);
    if (!v) return { error: "代碼不完整" };
    return { n: v.value };
  }

  // 攻擊碼：payload = [攻擊方 4 bit｜目標 4 bit, 每個攻擊 1 byte（道具 4 bit｜延遲 4 bit）…]，最多 3 個
  const encodeAttack = (from, to, attacks) =>
    encode(TYPE.ATTACK, [((from & 15) << 4) | (to & 15), ...attacks.slice(0, 3).map(a => ((a.item & 15) << 4) | (a.delay & 15))]);

  // 防禦碼：payload = [組別, 道具]
  const encodeDefense = (team, item, who = "") => encode(TYPE.DEFENSE, [team & 255, item & 255, ...encStr(who)]);

  // 工具同步碼：payload = [工程師代號, 工具種類數 n, 工具 1…n 的累計購買數（varint）]
  // 和送分碼一樣帶累計值，破譯師只套用比上次多出來的部分；長度要剛好吻合
  const encodeTools = (team, counts) => encode(TYPE.TOOLS, [team & 255, counts.length, ...counts.flatMap(c => varint(c))]);
  function decodeTools(p) {
    if (p.length < 2 || p[1] > 15) return { error: "代碼不完整" };
    let pos = 2; const counts = [];
    for (let i = 0; i < p[1]; i++) {
      const v = readVarint(p, pos);
      if (!v) return { error: "代碼不完整" };
      counts.push(v.value); pos = v.pos;
    }
    if (pos !== p.length) return { error: "代碼不完整" };
    return { kind: "tools", team: p[0], counts };
  }

  // 結算碼：依 RESULT_FIELDS 順序寫入 varint，最後接隊員名字（每個名字：UTF-8 長度＋內容）
  // 要加欄位時只能接在 RESULT_FIELDS 最後面，舊代碼缺的欄位會讀成 0
  // team = 破譯師代號；aCode、cCode = 分析師、工程師代號＋1（0 表示沒收到過他們的代碼）
  // toolDefenses = 靠工程師的工具抵禦陷阱的次數（解除作用中的陷阱，或備著的工具擋下陷阱）
  const RESULT_FIELDS = ["team", "solved", "lastSolveSec", "totalSec", "energy", "aCorrect", "toolsUsed", "trapsHit", "fixesPaid", "aCode", "cCode", "toolDefenses"];
  function encodeResult(r) {
    const bytes = RESULT_FIELDS.flatMap(k => varint(Math.max(0, Math.round(r[k] || 0))));
    const names = (r.names || []).slice(0, 3);
    bytes.push(names.length);
    names.forEach(n => { const u = [...new TextEncoder().encode(String(n).slice(0, 20))]; bytes.push(...varint(u.length), ...u); });
    return encode(TYPE.RESULT, [RESULT_FIELDS.length, ...bytes]);
  }
  function decodeResult(p) {
    let pos = 1, n = p[0];
    if (!n || n > 32) return { error: "不是結算碼" };
    const r = {};
    for (let i = 0; i < n; i++) {
      const v = readVarint(p, pos);
      if (!v) return { error: "結算碼不完整" };
      if (i < RESULT_FIELDS.length) r[RESULT_FIELDS[i]] = v.value;
      pos = v.pos;
    }
    RESULT_FIELDS.forEach(k => { if (r[k] === undefined) r[k] = 0; });
    r.names = [];
    const count = p[pos++];
    if (count === undefined || count > 3) return { error: "不是結算碼" };
    for (let i = 0; i < count; i++) {
      const len = readVarint(p, pos);
      if (!len || len.pos + len.value > p.length) return { error: "不是結算碼" };
      r.names.push(new TextDecoder().decode(new Uint8Array(p.slice(len.pos, len.pos + len.value))));
      pos = len.pos + len.value;
    }
    if (pos !== p.length) return { error: "不是結算碼" };  // 長度要剛好吻合，避免把一般字串誤認成結算碼
    return { kind: "result", ...r };
  }

  // 解析任一種代碼
  function parse(code) {
    const r = decode(code);
    if (r.error) return r;
    const p = r.payload;
    if (r.type === TYPE.SCORE) {
      const v = readVarint(p, 0);
      if (!v) return { error: "代碼不完整" };
      // 送分碼要剛好是「題數＋分析師代號（字母＋1–3）」，避免把隨便一段字誤認成送分
      const who = decStr(p, v.pos);
      if (!who || who.pos !== p.length || !/^[A-Z][1-3]$/.test(who.value)) return { error: "代碼不完整" };
      return { kind: "score", n: v.value, who: who.value };
    }
    if (r.type === TYPE.ATTACK) {
      if (p.length < 2) return { error: "代碼不完整" };
      return { kind: "attack", from: p[0] >> 4, to: p[0] & 15, attacks: p.slice(1, 4).map(b => ({ item: b >> 4, delay: b & 15 })) };
    }
    if (r.type === TYPE.DEFENSE) {
      if (p.length < 2) return { error: "代碼不完整" };
      const who = p.length > 2 ? decStr(p, 2) : null;
      return { kind: "defense", team: p[0], item: p[1], who: who ? who.value : "" };
    }
    if (r.type === TYPE.RESULT) return p.length ? decodeResult(p) : { error: "代碼不完整" };
    if (r.type === TYPE.TOOLS) return decodeTools(p);
    return { error: "目前不支援這種代碼，請重新整理網頁" };
  }

  // 從貼上的整段訊息找出有效代碼：只要訊息裡「包含」代碼就行，前後黏著其他英數字也找得到。
  // 從最後面往前找；同一段英數字裡先試最長的。accept(r) 可再篩選要哪種代碼。
  function extract(text, accept = () => true) {
    const runs = (String(text).match(/[A-Za-z0-9_-]{4,}/g) || []).reverse();
    for (const run of runs) {
      for (let len = Math.min(run.length, 64); len >= 4; len--) {
        for (let i = run.length - len; i >= 0; i--) {
          const t = run.slice(i, i + len), r = parse(t);
          if (!r.error && accept(r)) return { code: t, ...r };
        }
      }
    }
    return null;
  }

  // 從貼上的整段訊息找出送分代碼（取最後一個有效的）。
  function extractScore(text) {
    const tokens = (text.match(/[A-Za-z0-9_-]{4,}/g) || []).reverse();
    for (const t of tokens) {
      const r = decodeScore(t);
      if (!r.error) return { code: t, n: r.n };
    }
    return null;
  }

  return { TYPE, encode, decode, encodeScore, decodeScore, extractScore, encodeAttack, encodeDefense, encodeTools, encodeResult, parse, extract, varint, readVarint };
})();

if (typeof module !== "undefined") module.exports = Codec;
