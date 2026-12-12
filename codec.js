// 代碼編碼／解碼：A、B、C 共用。
// 代碼以英文單字顯示：每個 byte 對應 WORDS 裡的一個單字（256 個），單字之間用空白分隔；輸入不分大小寫。
// 位元組格式：[header, ...payload, check1, check2]
//   header：ver 2 bit、type 4 bit、保留 2 bit；payload：數值用 varint；check：header＋payload 的 CRC-16（2 個字），打錯字就對不上
//   全部和固定的 keystream 做 XOR，讓相近的數值也會變成很不一樣的單字
const Codec = (() => {
  const WORDS = [
    "apple", "arrow", "atom", "baby", "bacon", "badge", "bag", "ball", "banana", "band", "bank", "barn",
    "bath", "beach", "bean", "bed", "bell", "belt", "bench", "berry", "bike", "bird", "boat", "bone", "book",
    "boot", "bottle", "bowl", "box", "boy", "bread", "brick", "bridge", "brush", "bus", "butter", "cake",
    "camel", "camera", "candy", "cap", "car", "card", "carrot", "cat", "chair", "cheese", "cherry", "chess",
    "circle", "city", "clock", "cloud", "coat", "coffee", "coin", "comet", "cookie", "corn", "cow", "crab",
    "crown", "cup", "desk", "dice", "dinner", "dog", "doll", "door", "dragon", "dream", "drum", "duck",
    "eagle", "earth", "egg", "engine", "eye", "face", "farm", "fence", "field", "finger", "fish", "flag",
    "flute", "fog", "forest", "fork", "fox", "frog", "fruit", "garden", "ghost", "gift", "glass", "glove",
    "goat", "gold", "grape", "grass", "guitar", "hammer", "hand", "hat", "heart", "hill", "honey", "horse",
    "house", "island", "jacket", "jam", "jar", "jelly", "juice", "kettle", "king", "kite", "kitten", "knife",
    "ladder", "lake", "lamp", "leaf", "lemon", "lion", "lizard", "magnet", "mango", "map", "maple", "marble",
    "melon", "milk", "mirror", "monkey", "moon", "mouse", "mud", "music", "nest", "net", "noodle", "nose",
    "ocean", "olive", "onion", "orange", "owl", "panda", "paper", "park", "parrot", "peach", "pencil",
    "pepper", "piano", "pie", "pig", "pillow", "pilot", "pizza", "planet", "plant", "plate", "pocket",
    "pony", "potato", "pumpkin", "puzzle", "queen", "rabbit", "radio", "rain", "rainbow", "river", "road",
    "robot", "rock", "rocket", "rope", "ruler", "salad", "salt", "sand", "scarf", "school", "seed", "shark",
    "sheep", "shell", "ship", "shirt", "shoe", "silver", "skate", "sky", "snail", "snake", "snow", "soap",
    "sock", "sofa", "soup", "spider", "spoon", "star", "stone", "storm", "sugar", "swan", "table", "taxi",
    "tent", "tiger", "toast", "tomato", "tooth", "tower", "train", "tree", "truck", "tulip", "turtle",
    "valley", "violin", "wagon", "wall", "watch", "water", "whale", "wheel", "window", "wolf", "wood",
    "worm", "yogurt", "zebra", "zoo", "anchor", "apron", "basket", "blanket", "button", "candle", "canoe",
    "cactus", "castle", "chalk", "cliff", "cotton", "daisy", "eraser", "falcon", "ferry"
  ];
  const INDEX = new Map(WORDS.map((w, i) => [w, i]));
  const KEY = [0x3a, 0x91, 0x5c, 0xe7, 0x12, 0xb4, 0x6f, 0x08, 0xd3, 0x47, 0xa9, 0x2e, 0x7b, 0xc5, 0x60, 0x9d];
  const VERSION = 2;
  const TYPE = { SCORE: 0, ATTACK: 1, TRADE: 2, PHASE: 3, DEFENSE: 4, RESULT: 5, TOOLS: 6 };
  const MAX_WORDS = 40;
  const ks = i => KEY[i & 15] ^ ((i * 17 + 0x5a) & 255);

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
  function crc16(bytes) {   // CRC-16/CCITT
    let c = 0xffff;
    for (const b of bytes) { c ^= b << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; }
    return [c >> 8, c & 255];
  }

  function encode(type, payload) {
    const body = [(VERSION << 6) | (type << 2), ...payload];
    return [...body, ...crc16(body)].map((b, i) => WORDS[b ^ ks(i)]).join(" ");
  }
  // words：單字陣列（已轉小寫）
  function decodeWords(words) {
    if (words.length < 4) return { error: "代碼太短" };
    const raw = words.map(w => INDEX.get(w));
    if (raw.some(b => b === undefined)) return { error: "代碼裡有不認得的單字" };
    const b = raw.map((x, i) => x ^ ks(i)), body = b.slice(0, -2), c = crc16(body);
    if (c[0] !== b[b.length - 2] || c[1] !== b[b.length - 1]) return { error: "代碼有打錯的單字" };
    if (body[0] >> 6 !== VERSION) return { error: "代碼版本不符，請重新整理網頁" };
    return { type: (body[0] >> 2) & 15, payload: body.slice(1) };
  }
  const tokens = text => String(text).toLowerCase().match(/[a-z]+/g) || [];
  const decode = text => decodeWords(tokens(text));

  // 代號（A1–Z3）和數字互轉：A1 = 0、A2 = 1 … Z3 = 77
  const whoCode = s => (/^[A-Z][1-3]$/.test(s) ? (s.charCodeAt(0) - 65) * 3 + (+s[1] - 1) : 255);
  const whoName = n => String.fromCharCode(65 + Math.floor(n / 3)) + (n % 3 + 1);

  // 送分碼：[分析師代號, 累計題數 varint]
  const encodeScore = (n, who = "") => encode(TYPE.SCORE, [whoCode(who), ...varint(n)]);

  // 工具同步碼：[工程師代號, 工具 1…n 的累計購買數（varint）]；破譯師只套用比上次多出來的部分
  const encodeTools = (team, counts) => encode(TYPE.TOOLS, [team & 255, ...counts.flatMap(c => varint(c))]);
  function decodeTools(p) {
    if (p.length < 2 || p[0] > 77) return { error: "代碼不完整" };
    let pos = 1; const counts = [];
    while (pos < p.length) {
      const v = readVarint(p, pos);
      if (!v) return { error: "代碼不完整" };
      counts.push(v.value); pos = v.pos;
    }
    return { kind: "tools", team: p[0], counts };
  }

  // 結算碼：[欄位數, 依 RESULT_FIELDS 順序的 varint…]
  // 要加欄位時只能接在 RESULT_FIELDS 最後面，舊代碼缺的欄位會讀成 0
  // team = 破譯師代號；aCode、cCode = 分析師、工程師代號＋1（0 表示沒收到過他們的代碼）
  // toolDefenses = 靠工程師的工具抵禦陷阱的次數（解除作用中的陷阱，或預先拆除）
  const RESULT_FIELDS = ["team", "solved", "lastSolveSec", "totalSec", "energy", "aCorrect", "toolsUsed", "trapsHit", "fixesPaid", "aCode", "cCode", "toolDefenses"];
  const encodeResult = r => encode(TYPE.RESULT, [RESULT_FIELDS.length, ...RESULT_FIELDS.flatMap(k => varint(Math.max(0, Math.round(r[k] || 0))))]);
  function decodeResult(p) {
    let pos = 1;
    const n = p[0];
    if (!n || n > 32) return { error: "不是結算碼" };
    const r = {};
    for (let i = 0; i < n; i++) {
      const v = readVarint(p, pos);
      if (!v) return { error: "結算碼不完整" };
      if (i < RESULT_FIELDS.length) r[RESULT_FIELDS[i]] = v.value;
      pos = v.pos;
    }
    if (pos !== p.length) return { error: "不是結算碼" };
    RESULT_FIELDS.forEach(k => { if (r[k] === undefined) r[k] = 0; });
    return { kind: "result", names: [], ...r };
  }

  // 解析一個代碼（字串或單字陣列）
  function parse(code) {
    const r = Array.isArray(code) ? decodeWords(code) : decode(code);
    if (r.error) return r;
    const p = r.payload;
    if (r.type === TYPE.SCORE) {
      if (p.length < 2 || p[0] > 77) return { error: "代碼不完整" };
      const v = readVarint(p, 1);
      if (!v || v.pos !== p.length) return { error: "代碼不完整" };
      return { kind: "score", n: v.value, who: whoName(p[0]) };
    }
    if (r.type === TYPE.RESULT) return p.length ? decodeResult(p) : { error: "代碼不完整" };
    if (r.type === TYPE.TOOLS) return decodeTools(p);
    return { error: "目前不支援這種代碼，請重新整理網頁" };
  }

  // 把整段文字切成「連續的代碼單字」：不在字表裡的字會切斷
  function runs(text) {
    const out = []; let cur = [];
    for (const t of tokens(text)) {
      if (INDEX.has(t)) cur.push(t);
      else { if (cur.length) out.push(cur); cur = []; }
    }
    if (cur.length) out.push(cur);
    return out;
  }
  // 從貼上的整段訊息找出有效代碼：只要訊息裡「包含」代碼就行，不分大小寫。
  // 從最後面往前找；同一段裡先試最長的。accept(r) 可再篩選要哪種代碼。
  function extract(text, accept = () => true) {
    for (const run of runs(text).reverse()) {
      for (let len = Math.min(run.length, MAX_WORDS); len >= 4; len--) {
        for (let i = run.length - len; i >= 0; i--) {
          const w = run.slice(i, i + len), r = parse(w);
          if (!r.error && accept(r)) return { code: w.join(" "), ...r };
        }
      }
    }
    return null;
  }
  // 找不到有效代碼時，說明最後一段單字哪裡不對（例如打錯字）；沒有像代碼的內容就回傳空字串
  function explain(text) {
    const tail = tokens(text).slice(-MAX_WORDS);
    const unknown = tail.filter(t => !INDEX.has(t));
    const run = runs(text).filter(r => r.length >= 4).pop();
    if (run) { const r = parse(run); if (r.error) return r.error + (unknown.length ? `（看不懂：${unknown.slice(-3).join("、")}）` : ""); }
    return unknown.length && tail.length >= 4 ? `代碼裡有不認得的單字：${unknown.slice(-3).join("、")}` : "";
  }

  // 找出所有有效代碼（排行榜一次貼整段群組紀錄用），依出現順序
  function extractAll(text, accept = () => true) {
    const found = [];
    for (const run of runs(text)) {
      for (let i = 0; i < run.length;) {
        let hit = null;
        for (let len = Math.min(run.length - i, MAX_WORDS); len >= 4 && !hit; len--) {
          const w = run.slice(i, i + len), r = parse(w);
          if (!r.error && accept(r)) hit = { code: w.join(" "), len, ...r };
        }
        if (hit) { found.push(hit); i += hit.len; } else i++;
      }
    }
    return found;
  }

  return { TYPE, WORDS, encode, decode, encodeScore, encodeTools, encodeResult, parse, extract, extractAll, explain, varint, readVarint };
})();

if (typeof module !== "undefined") module.exports = Codec;
