// 代碼編碼／解碼：A、B、C 共用。
// 格式：byte0 = salt；byte1 = header（ver 2 bit、type 4 bit、保留 2 bit）；byte2 起 = payload（數值用 varint）。
// header 與 payload 都和 keystream(salt) 做 XOR，再用 Base64url（不補 =）輸出。
const Codec = (() => {
  const KEY = [0x3a, 0x91, 0x5c, 0xe7, 0x12, 0xb4, 0x6f, 0x08, 0xd3, 0x47, 0xa9, 0x2e, 0x7b, 0xc5, 0x60, 0x9d];
  const VERSION = 1;
  const TYPE = { SCORE: 0, ATTACK: 1, TRADE: 2, PHASE: 3 };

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

  const encodeScore = n => encode(TYPE.SCORE, varint(n));

  function decodeScore(code) {
    const r = decode(code);
    if (r.error) return r;
    if (r.type !== TYPE.SCORE) return { error: "這不是送分代碼" };
    const v = readVarint(r.payload, 0);
    if (!v) return { error: "代碼不完整" };
    return { n: v.value };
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

  return { TYPE, encode, decode, encodeScore, decodeScore, extractScore, varint, readVarint };
})();

if (typeof module !== "undefined") module.exports = Codec;
