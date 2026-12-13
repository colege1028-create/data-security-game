// A、B、C 共用：遊戲參數、組別選擇、複製、答題元件。

// 職位名稱：要改名只改這裡（頁面標題、訊息都會跟著變）
const ROLES = {
  A: { title: "資安分析師", short: "分析師", job: "答題送分" },
  B: { title: "密碼破譯師", short: "破譯師", job: "破解密文、結算" },
  C: { title: "防禦工程師", short: "工程師", job: "答題、查陷阱、買工具" },
};
const roleTitle = k => `${k}・${ROLES[k].title}`;

const GAME = {
  B_START: 0,          // B 開場就有的互動次數（0：開局全靠分析師送分）
  B_PER_CORRECT: 50,   // A 答對一題，B 得到的互動次數
  C_CORRECT_PER_POINT: 1,   // C 每答對幾題得到 1 行動點
  C_OPENING: { n: 3, points: 5 },   // 開局：C 前 n 題每題給 points 點（新手教學買齊開場陷阱的工具用）
  COST_STEP: 1, COST_WRONG: 3, ONE_CLICK_MULT: 5, COST_UNDO: 3,
  LOG_STEP: 5,         // Log 分析每切一次篩選的代價（其他題型每步 COST_STEP）
  RANSOM_SECONDS: 60,
  TRAP_FIX_PAY: 250,   // 每種陷阱都能付這麼多互動次數直接解除
  DOS_MULT: 3,         // DoS 作用中，B 所有操作的代價倍數
  TAMPER_EVERY: 20,    // 竄改作用中，每幾次操作（旋鈕、後悔）就打亂一次目前這題
  INTEL_COST: 1,       // C 查情報：依序查下一個陷阱的種類（不告知在第幾題）
  // 陷阱種類：B 進到陷阱題時觸發，各組相同；效果都持續到解除為止
  TRAP_TYPES: {
    1: { name: "DoS", desc: "操作代價 ×3", tool: 1 },
    2: { name: "竄改", desc: "每 20 次操作打亂這題", tool: 2 },
    3: { name: "Ransomware", desc: "每題先鎖 60 秒", tool: 3 },
    4: { name: "病毒", desc: "一鍵解決的價格被遮住", tool: 4 },
  },
  // 解危工具：C 買，B 輸入。編號 1–4 對應同編號的陷阱種類；UNIVERSAL_TOOL 對任何陷阱都有效。當下有對應陷阱就立刻解除，沒有就預先拆除下一個同種陷阱。B 也可以付 TRAP_FIX_PAY 次直接解除
  TOOLS: {
    1: { name: "防火牆", cost: 2, desc: "解除 DoS" },
    2: { name: "備份還原", cost: 2, desc: "解除竄改並還原這題" },
    3: { name: "解密工具", cost: 2, desc: "解除 Ransomware" },
    4: { name: "防毒軟體", cost: 2, desc: "清除病毒" },
    5: { name: "萬能防禦", cost: 6, desc: "對任何陷阱都有效" },
  },
  UNIVERSAL_TOOL: 5,
  // 陷阱位置（題號從 1 起算）與種類；寫死在遊戲裡，各組相同
  // 前期：零星的固定位置；後期依 LATE 分段變密，種類固定亂數（各組相同），不會連續兩個同種
  LATE: [{ from: 40, to: 60, every: 2 }, { from: 61, to: 100, every: 1 }],   // 40–60 每兩題一個，61 起每題一個
  LATE_SEED: 20261213,
  TRAPS: [
    { at: 2, type: 1 }, { at: 3, type: 2 }, { at: 4, type: 4 }, { at: 5, type: 3 },   // 開場：四種各一個（新手教學）
    { at: 16, type: 1 }, { at: 20, type: 3 }, { at: 24, type: 2 }, { at: 28, type: 4 },
    { at: 33, type: 3 }, { at: 38, type: 1 },
  ],
};
// 後期陷阱：依 LATE 分段產生；種類用固定種子抽，和前一個陷阱不同種
{ let seed = GAME.LATE_SEED, prev = GAME.TRAPS[GAME.TRAPS.length - 1].type;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (const seg of GAME.LATE) for (let at = seg.from; at <= seg.to; at += seg.every) {
    const pool = [1, 2, 3, 4].filter(t => t !== prev);
    prev = pool[Math.floor(rnd() * pool.length)];
    GAME.TRAPS.push({ at, type: prev });
  } }

// 代碼設定：工具種類數要和工具碼的欄位一致
if (typeof Codec !== "undefined") Codec.configure({ tools: Object.keys(GAME.TOOLS).length });

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function setMsg(el, text, kind) {
  const cls = "msg" + (kind ? " " + kind : "");
  if (el.textContent !== text) el.textContent = text;
  if (el.className !== cls) el.className = cls;
}

function seeded(seed) {  // mulberry32
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffleSeeded(arr, seed) {
  const a = arr.slice(), R = seeded(seed);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// 複製（clipboard API，不支援時改用選取文字）
async function copyText(text, el) {
  try { await navigator.clipboard.writeText(text); setMsg(el, "已複製，貼到群組吧", "ok"); }
  catch (e) {
    const t = document.createElement("textarea");
    t.value = text; document.body.appendChild(t); t.select();
    try { document.execCommand("copy"); setMsg(el, "已複製，貼到群組吧", "ok"); }
    catch (e2) { setMsg(el, "請長按代碼手動複製", "bad"); }
    t.remove();
  }
}

// 個人代號：組別字母＋座號 1–3（例如 A1、B2），一隊三人可以來自不同組。
// 每個角色頁各存一份（測試台三個畫面共用儲存空間也不會互相覆蓋）。
const Team = {
  MAX_NUM: 3,
  key: role => `dsg-code-${role}`,
  normalize: s => String(s || "").trim().toUpperCase().replace(/\s+/g, ""),
  valid(s) { return new RegExp(`^[A-Z][1-${this.MAX_NUM}]$`).test(s); },
  get(role) { const t = this.normalize(localStorage.getItem(this.key(role))); return this.valid(t) ? t : ""; },
  set(role, t) { localStorage.setItem(this.key(role), this.normalize(t)); },
  // 代碼裡用數字表示代號：A1 = 0、A2 = 1 … Z3 = 77
  code(t) { return (t.charCodeAt(0) - 65) * this.MAX_NUM + (+t[1] - 1); },
  name(n) { return String.fromCharCode(65 + Math.floor(n / this.MAX_NUM)) + (n % this.MAX_NUM + 1); },
  // 隊伍顯示：固定 A、B、C 順序；三人同組就只顯示組別字母
  label(codes) {
    const c = codes.map(x => x || "?");
    if (c.every(x => x !== "?") && c.every(x => x[0] === c[0][0])) return c[0][0];
    return c.join(" ");
  },
  pick(onPick, role) {
    const box = document.createElement("div");
    box.className = "overlay";
    box.innerHTML = `<div class="card"><h2>輸入你的代號</h2>
      <p class="hint">組別字母加座號 1–${this.MAX_NUM}，例如 A1、B2。</p>
      <input type="text" maxlength="4" autocapitalize="characters" autocomplete="off" placeholder="A1" value="${this.get(role)}">
      <div class="row"><button>確定</button></div><div class="msg"></div></div>`;
    const input = box.querySelector("input"), msg = box.querySelector(".msg");
    const submit = () => {
      const t = this.normalize(input.value);
      if (!this.valid(t)) { setMsg(msg, "格式不對，例如 A1", "bad"); input.select(); return; }
      this.set(role, t); box.remove(); onPick(t);
    };
    box.querySelector("button").onclick = submit;
    input.onkeydown = e => { if (e.key === "Enter") submit(); };
    document.body.appendChild(box);
    input.focus();
  },
  // 頁首的代號只顯示、不能點（改代號要用頁面最底下的「重選」）；還沒設定時先跳出輸入框（直接開角色頁或測試台時）
  bind(btn, onChange, role) {
    const show = () => { btn.textContent = this.get(role); };
    btn.onclick = null; btn.style.cursor = "default";
    if (this.get(role)) { show(); onChange(); } else this.pick(() => { show(); onChange(); }, role);
    mountRegret(role);
  },
};

// 統一入口（index.html）記下這支手機的身分：{ code: "A1", role: "B" }
const Player = {
  KEY: "dsg-player",
  get() { try { const p = JSON.parse(localStorage.getItem(this.KEY)); return p && Team.valid(p.code) && ROLES[p.role] ? p : null; } catch (e) { return null; } },
  set(code, role) { localStorage.setItem(this.KEY, JSON.stringify({ code, role })); Team.set(role, code); },
  clear() { localStorage.removeItem(this.KEY); },
  page: role => `${role.toLowerCase()}.html`,
};

// 後悔：放在頁面最底下的小字，點開後還要輸入「重選」才會生效，平常不會誤觸
function mountRegret(role) {
  if (document.getElementById("regret")) return;
  const box = document.createElement("div");
  box.id = "regret";
  box.style.cssText = "text-align:center;margin:40px 0 24px;font-size:12px;color:#b6bdcc";
  box.innerHTML = `<span class="open" style="text-decoration:underline;cursor:pointer">選錯代號或角色？</span>
    <div class="form" style="display:none;margin-top:10px;text-align:left" >
      <p class="hint">輸入「重選」回入口（進度保留）。</p>
      <div class="row"><input type="text" placeholder="重選"><button class="ghost">確定</button></div>
      <div class="msg"></div>
    </div>`;
  const form = box.querySelector(".form"), input = box.querySelector("input"), msg = box.querySelector(".msg");
  box.querySelector(".open").onclick = () => { form.style.display = form.style.display ? "" : "none"; };
  box.querySelector("button").onclick = () => {
    if (input.value.trim() !== "重選") return setMsg(msg, "請輸入「重選」", "bad");
    Player.clear(); localStorage.removeItem(Team.key(role));
    location.href = "./index.html";
  };
  (document.querySelector("main") || document.body).appendChild(box);
  mountWipe();
}

// 清除這支手機上所有遊戲紀錄：放在最底下、隔一大段空白，並警告不要點；要輸入「清除全部」才生效
function mountWipe() {
  if (document.getElementById("wipe")) return;
  const box = document.createElement("div");
  box.id = "wipe";
  box.style.cssText = "margin:240px 0 40px;padding:12px;border:1px dashed #fca5a5;border-radius:10px;text-align:center;font-size:12px;color:#dc2626";
  box.innerHTML = `<div style="margin-bottom:8px">⚠ 主持人要求才按：清除本機所有紀錄，無法復原</div>
    <span class="open" style="text-decoration:underline;cursor:pointer">清除所有遊戲紀錄</span>
    <div class="form" style="display:none;margin-top:10px;text-align:left">
      <p class="hint">輸入「清除全部」</p>
      <div class="row"><input type="text" placeholder="清除全部"><button style="background:#dc2626">清除</button></div>
      <div class="msg"></div>
    </div>`;
  const form = box.querySelector(".form"), input = box.querySelector("input"), msg = box.querySelector(".msg");
  box.querySelector(".open").onclick = () => { form.style.display = form.style.display ? "" : "none"; };
  box.querySelector("button").onclick = () => {
    if (input.value.trim() !== "清除全部") return setMsg(msg, "請輸入「清除全部」", "bad");
    Object.keys(localStorage).filter(k => k.startsWith("dsg-")).forEach(k => localStorage.removeItem(k));
    location.href = "./index.html";
  };
  (document.querySelector("main") || document.body).appendChild(box);
}

// 答題元件：A、C 共用同一套題目與順序，方便兩人討論。
// 答錯：暫停 WRONG_PAUSE 秒，錯的選項不能再選，不會跳下一題。
// 題目出現 REVEAL_AFTER 秒後公開答案與理由，並照樣給分；答得快就能多答幾題。A、C 各自計時，不強制同步。
const QUIZ_RULES = { WRONG_PAUSE: 5, REVEAL_AFTER: 30 };
const QUIZ_LEVELS = { easy: "送分題", trivia: "冷知識", pro: "專業題" };
// 題庫分批（題目的 b 欄位，沒寫就是第 1 批）；先出完第 1 批，再出第 2 批。後面的批次冷知識、專業題比例較高
const QUIZ_BATCHES = [
  { b: 1, pattern: ["easy", "easy", "easy", "trivia", "pro"] },   // 第 1–100 題：3:1:1
  { b: 2, pattern: ["easy", "easy", "trivia", "pro"] },            // 第 101–200 題：2:1:1
];
const QUIZ_ROUNDS = 3;  // 題庫答完就從頭再來，最多幾輪

// 每一批依 pattern 交錯排出（各難度內用固定種子打亂，A、C 順序相同），各批依序接起來，再重複 QUIZ_ROUNDS 輪
function quizOrder() {
  const round = [];
  QUIZ_BATCHES.forEach(({ b, pattern }, bi) => {
    const pools = {}, used = {};
    Object.keys(QUIZ_LEVELS).forEach((d, k) => {
      pools[d] = shuffleSeeded(QUESTIONS.map((_, i) => i).filter(i => QUESTIONS[i].d === d && (QUESTIONS[i].b || 1) === b), 500 + k + bi * 10);
      used[d] = 0;
    });
    for (let added = true; added;) {
      added = false;
      for (const d of pattern) if (used[d] < pools[d].length) { round.push(pools[d][used[d]++]); added = true; }
    }
  });
  return Array.from({ length: QUIZ_ROUNDS }, () => round).flat();
}

// 僅顯示本次變動；不寫入遊戲存檔。
function showStat(id, value) {
  const el = $(id), prev = el.dataset.last;
  el.textContent = value;
  el.dataset.last = value;
  const diff = value - Number(prev);
  if (prev === undefined || !diff) return;
  const slot = el.parentElement;
  slot.querySelector(".delta")?.remove();
  const badge = document.createElement("span");
  badge.className = diff > 0 ? "delta" : "delta cost";
  badge.textContent = (diff > 0 ? "+" : "") + diff;
  badge.setAttribute("aria-hidden", "true");
  slot.append(badge);
  setTimeout(() => badge.remove(), 850);
}

// getState() 回傳含 { order, pos, cur } 的狀態物件；onCorrect() 加分；onChange() 存檔並更新頁面
// paused()：回傳 true 時不自動公開答案（新手教學中），計時從暫停結束才開始
function mountQuiz(el, getState, { onCorrect, onChange, paused }) {
  let streak = 0; // 只計本頁連續一次答對，不加分
  let built = null, statusEl = null, nextBtn = null;
  const S = () => getState();
  const ended = () => S().pos >= S().order.length;
  function cur() {
    const st = S();
    if (!st.cur || st.cur.pos !== st.pos) st.cur = { pos: st.pos, start: Date.now(), wrong: [], lockUntil: 0, done: null };
    return st.cur;
  }
  function build() {
    if (ended()) { el.innerHTML = '<p class="hint">題目都答完了。</p>'; built = "end"; return; }
    const st = S(), qi = st.order[st.pos], q = QUESTIONS[qi];
    const opts = shuffleSeeded(q.o.map((t, i) => ({ t, i })), 1000 + qi);
    const round = Math.floor(st.pos / QUESTIONS.length) + 1;
    el.innerHTML = `<div class="module"><span class="level ${q.d}">${QUIZ_LEVELS[q.d] || ""}</span>${esc(q.m)}　第 ${st.pos + 1} 題${round > 1 ? `（第 ${round} 輪）` : ""}</div>
      <p class="q">${esc(q.q)}</p>
      <div class="opts">${opts.map(o => `<button class="ghost opt" data-i="${o.i}">${esc(o.t)}</button>`).join("")}</div>
      <div class="msg" role="status"></div>
      <div class="row"><button>下一題 →</button></div>`;
    el.querySelectorAll(".opt").forEach(b => { b.onclick = () => choose(+b.dataset.i); });
    statusEl = el.querySelector(".msg");
    nextBtn = el.querySelector(".row button");
    nextBtn.onclick = next;
    built = st.pos;
  }
  function choose(i) {
    const c = cur(), now = Date.now();
    if (c.done || now < c.lockUntil || c.wrong.includes(i)) return;
    if (i === 0) { if (!c.wrong.length) streak++; c.done = "correct"; onCorrect(); }
    else { streak = 0; c.wrong.push(i); c.lockUntil = now + QUIZ_RULES.WRONG_PAUSE * 1000; }
    onChange(); tick();
  }
  function next() { S().pos++; S().cur = null; onChange(); tick(); }
  function tick() {
    if (built !== (ended() ? "end" : S().pos)) build();
    if (ended()) return;
    const c = cur(), now = Date.now(), q = QUESTIONS[S().order[S().pos]];
    if (paused && paused()) c.start = now;
    if (!c.done && now - c.start >= QUIZ_RULES.REVEAL_AFTER * 1000) { streak = 0; c.done = "revealed"; onCorrect(); onChange(); }
    const lockLeft = Math.ceil((c.lockUntil - now) / 1000);
    el.querySelectorAll(".opt").forEach(b => {
      const i = +b.dataset.i;
      b.disabled = !!c.done || lockLeft > 0 || c.wrong.includes(i);
      b.classList.toggle("right", !!c.done && i === 0);
      b.classList.toggle("wrong", c.wrong.includes(i));
    });
    if (c.done === "correct") setMsg(statusEl, `${streak > 1 ? `連對 ${streak} 題！` : "答對了！"}${q.e}`, "ok");
    else if (c.done === "revealed") setMsg(statusEl, `時間到：${q.o[0]}（照樣得分）。${q.e}`, "ok");
    else if (lockLeft > 0) setMsg(statusEl, `再想一下，${lockLeft} 秒後可以重選`, "bad");
    else setMsg(statusEl, "");  // 不顯示公開答案的倒數，避免分心
    nextBtn.style.display = c.done ? "" : "none";
  }
  tick();
  setInterval(tick, 250);
  return { refresh() { built = null; tick(); } };
}

// 測試介面：電腦測試台（console.html）只透過 window.DSG 和各頁溝通，不碰頁面內部元素。
//   outgoing() → 這台目前要送出的訊息（沒有就回傳 null）
//   receive(text) → 收下一段訊息，回傳結果文字
function exposeTestHooks(hooks) {
  window.DSG = Object.assign({ version: 1 }, hooks);
}

// ===== 新手教學 =====
// 疊在正式遊戲上：畫面底部固定一條步驟提示，一次只交代一個動作，做完自動換下一步；可以跳過。
// 教學中只有目前步驟的卡片能操作（橘框），其他卡片變淡、點不到。
// steps：[{ text, focus: ["元素 id"], done: () => bool, next: true, urgent: true }]
//   text、focus 可以是函式（依目前狀態變化）
//   next：說明型步驟，按「下一步」才算完成
//   urgent：插隊步驟（例如踩到陷阱），未完成時優先顯示，不算進步驟編號；title 是插隊時的標題
// 頁面每次 render 後呼叫 tut.update()；tut.flag(k, v) 記錄頁面狀態以外的動作（例如按過複製）
// tut.onEnd：教學完成、關閉或跳過時呼叫（頁面可設成 render，解除教學中的限制）
function mountTutorial(role, steps, finalText) {
  const KEY = "dsg-tut-" + role;
  let st; try { st = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { st = {}; }
  const save = () => localStorage.setItem(KEY, JSON.stringify(st));
  const val = v => (typeof v === "function" ? v() : v);
  const main = steps.filter(s => !s.urgent);
  steps.forEach((s, n) => { if (s.next) s.done = () => !!api.flag("next" + n); });
  let lastKey = "", curStep = null;
  const bar = document.createElement("div");
  bar.className = "tut";
  document.body.appendChild(bar);
  bar.onclick = e => {
    const a = e.target.closest("[data-tut]");
    if (!a) return;
    const t = a.dataset.tut;
    if (t.startsWith("next")) return api.flag(t, true);
    if (t === "skip" && !confirm("跳過新手教學？跳過後不會再出現。")) return;
    st.end = t === "skip" ? "skip" : "closed"; save(); api.update();
    if (api.onEnd) api.onEnd();
  };
  const api = {
    active: () => !st.end,
    current: () => (st.end ? null : curStep),   // 目前顯示的步驟
    flag(k, v) { if (v === undefined) return (st.f || {})[k]; st.f = { ...(st.f || {}), [k]: v }; save(); api.update(); },
    update() {
      document.querySelectorAll(".tut-focus").forEach(e => e.classList.remove("tut-focus"));
      document.body.classList.remove("tut-lock");
      curStep = null;
      if (st.end === "skip" || st.end === "closed") { bar.style.display = "none"; document.body.classList.remove("has-tut"); return; }
      bar.style.display = ""; document.body.classList.add("has-tut");
      if (!st.end) {
        const urgent = steps.find(s => s.urgent && !s.done());
        const k = main.findIndex(s => !s.done());
        const cur = urgent || main[k];
        curStep = cur || null;
        if (!cur) { st.end = "done"; save(); if (api.onEnd) setTimeout(api.onEnd); }
        else {
          const focus = val(cur.focus) || [];
          const els = focus.map($).filter(Boolean).map(el => el.closest(".card") || el);
          els.forEach(el => el.classList.add("tut-focus"));
          // 換步驟時把橘框捲進畫面（不在畫面內才捲）
          const key = steps.indexOf(cur) + ":" + focus.join(",");
          if (key !== lastKey && els[0] && els[0].closest("main")) {
            const r = els[0].getBoundingClientRect();
            if (r.top < 60 || r.bottom > innerHeight - bar.offsetHeight) els[0].scrollIntoView({ block: "center", behavior: "smooth" });
          }
          lastKey = key;
          if (focus.length) document.body.classList.add("tut-lock");
          const n = steps.indexOf(cur);
          bar.innerHTML = `<div class="tut-head"><b>${urgent ? `新手教學・${urgent.title || "注意"}` : `新手教學 ${k + 1}/${main.length}`}</b><span data-tut="skip">跳過教學</span></div>
            <p>${val(cur.text)}</p>${cur.next ? `<div class="row"><button data-tut="next${n}">${typeof cur.next === "string" ? cur.next : "下一步"}</button></div>` : ""}`;
          return;
        }
      }
      bar.innerHTML = `<div class="tut-head"><b>新手教學完成 🎉</b></div><p>${finalText}</p><div class="row"><button data-tut="close">知道了</button></div>`;
    },
  };
  return api;
}
