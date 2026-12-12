// A、B、C 共用：遊戲參數、組別選擇、複製、答題元件。

// 職位名稱：要改名只改這裡（頁面標題、訊息都會跟著變）
const ROLES = {
  A: { title: "資安分析師", short: "分析師", job: "答題，提供破譯所需的資源" },
  B: { title: "密碼破譯師", short: "破譯師", job: "破解密文，處理陷阱，負責結算" },
  C: { title: "防禦工程師", short: "工程師", job: "答題賺點數，查陷阱情報，準備解危工具" },
};
const roleTitle = k => `${k}・${ROLES[k].title}`;

const GAME = {
  B_START: 100,        // B 開場就有的互動次數
  B_PER_CORRECT: 20,   // A 答對一題，B 得到的互動次數
  C_CORRECT_PER_POINT: 2,   // C 每答對幾題得到 1 行動點
  COST_STEP: 1, COST_WRONG: 3, ONE_CLICK_MULT: 5, COST_UNDO: 3,
  RANSOM_SECONDS: 60,
  TRAP_FIX_PAY: 100,   // 每種陷阱都能付這麼多互動次數直接解除
  DOS_MULT: 3,         // DoS 作用中，B 所有操作的代價倍數
  TAMPER_EVERY: 20,    // 竄改作用中，每幾次操作（旋鈕、後悔）就打亂一次目前這題
  INTEL_COST: { pos: 1, type: 1 },   // C 查情報：下一個陷阱在第幾題、是什麼
  // 陷阱種類：B 進到陷阱題時觸發，各組相同；效果都持續到解除為止
  TRAP_TYPES: {
    1: { name: "DoS", desc: "所有操作的代價變三倍", tool: 1 },
    2: { name: "竄改", desc: "每 20 次操作，目前這題的 key、rotation 就被打亂一次", tool: 2 },
    3: { name: "Ransomware", desc: "每進到新的一題都先被鎖 60 秒", tool: 3 },
    4: { name: "病毒", desc: "一鍵解決的價格被遮住", tool: 4 },
  },
  // 解危工具：C 買，B 輸入。當下有對應陷阱就立刻解除，沒有就備著，遇到時自動擋下。B 也可以付 TRAP_FIX_PAY 次直接解除
  TOOLS: {
    1: { name: "防火牆", cost: 1, desc: "解除 DoS" },
    2: { name: "備份還原", cost: 2, desc: "解除竄改，並把目前這題還原到最近一次被打亂前" },
    3: { name: "解密工具", cost: 2, desc: "解除 Ransomware" },
    4: { name: "防毒軟體", cost: 2, desc: "清除病毒" },
  },
  // 陷阱位置（題號從 1 起算）與種類；寫死在遊戲裡
  TRAPS: [
    { at: 3, type: 1 }, { at: 6, type: 2 }, { at: 9, type: 4 }, { at: 12, type: 3 },
    { at: 16, type: 1 }, { at: 20, type: 3 }, { at: 24, type: 2 }, { at: 28, type: 4 },
    { at: 33, type: 3 }, { at: 38, type: 1 }, { at: 44, type: 2 }, { at: 50, type: 4 }, { at: 56, type: 3 },
    { at: 62, type: 1 }, { at: 68, type: 2 }, { at: 74, type: 4 }, { at: 80, type: 3 },
    { at: 86, type: 1 }, { at: 92, type: 2 }, { at: 98, type: 4 },
  ],
};

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function setMsg(el, text, kind) { el.textContent = text; el.className = "msg" + (kind ? " " + kind : ""); }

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

// 隊伍：英文字母＋數字 1–3（例如 A1、B2），方便跨組組隊。存在這支手機上，A、B、C 頁共用。
const Team = {
  KEY: "dsg-team",
  MAX_NUM: 3,
  normalize: s => String(s || "").trim().toUpperCase().replace(/\s+/g, ""),
  valid(s) { return new RegExp(`^[A-Z][1-${this.MAX_NUM}]$`).test(s); },
  get() { const t = this.normalize(localStorage.getItem(this.KEY)); return this.valid(t) ? t : ""; },
  set(t) { localStorage.setItem(this.KEY, this.normalize(t)); },
  // 代碼裡用數字表示隊伍：A1 = 0、A2 = 1 … Z3 = 77
  code(t) { return (t.charCodeAt(0) - 65) * this.MAX_NUM + (+t[1] - 1); },
  name(n) { return String.fromCharCode(65 + Math.floor(n / this.MAX_NUM)) + (n % this.MAX_NUM + 1); },
  // 個人名字：每個角色各存一份（測試台三個畫面共用儲存空間也不會互相覆蓋）
  meKey: role => `dsg-me-${role}`,
  me(role) { return role ? String(localStorage.getItem(this.meKey(role)) || "").trim() : ""; },
  setMe(role, name) { localStorage.setItem(this.meKey(role), String(name).trim().slice(0, 10)); },
  pick(onPick, role) {
    const box = document.createElement("div");
    box.className = "overlay";
    box.innerHTML = `<div class="card"><h2>輸入隊伍與名字</h2>
      <p class="hint">隊伍：英文字母加數字 1–${this.MAX_NUM}，例如 A1、B2，同隊三人要輸入一樣的。</p>
      <input type="text" class="t" maxlength="4" autocapitalize="characters" autocomplete="off" placeholder="A1" value="${this.get()}">
      ${role ? `<p class="hint" style="margin-top:10px">你的名字或學號（${roleTitle(role)}），會記錄在送給隊友的代碼裡。</p>
      <input type="text" class="n" maxlength="10" autocomplete="off" placeholder="王小明" value="${esc(this.me(role))}">` : ""}
      <div class="row"><button>確定</button></div><div class="msg"></div></div>`;
    const t = box.querySelector(".t"), n = box.querySelector(".n"), msg = box.querySelector(".msg");
    const submit = () => {
      const team = this.normalize(t.value);
      if (!this.valid(team)) { setMsg(msg, `隊伍格式不對：要是英文字母加 1–${this.MAX_NUM}，例如 A1。請重新輸入`, "bad"); t.select(); return; }
      if (n && !n.value.trim()) { setMsg(msg, "請輸入你的名字或學號", "bad"); n.focus(); return; }
      this.set(team);
      if (n) this.setMe(role, n.value);
      box.remove(); onPick(team);
    };
    box.querySelector("button").onclick = submit;
    box.querySelectorAll("input").forEach(el => { el.onkeydown = e => { if (e.key === "Enter") submit(); }; });
    document.body.appendChild(box);
    (this.get() && n ? n : t).focus();
  },
  // 綁定頁首的隊伍按鈕；隊伍或名字還沒設定時先跳出輸入框
  bind(btn, onChange, role) {
    const show = () => { btn.textContent = role && this.me(role) ? `${this.get()}・${this.me(role)}` : this.get(); };
    const ready = () => this.get() && (!role || this.me(role));
    btn.onclick = () => this.pick(() => { show(); onChange(); }, role);
    if (ready()) { show(); onChange(); } else this.pick(() => { show(); onChange(); }, role);
  },
};

// 答題元件：A、C 共用同一套題目與順序，方便兩人討論。
// 答錯：暫停 WRONG_PAUSE 秒，錯的選項不能再選，不會跳下一題。
// 題目出現 REVEAL_AFTER 秒後公開答案與理由，並照樣給分；答得快就能多答幾題。A、C 各自計時，不強制同步。
const QUIZ_RULES = { WRONG_PAUSE: 5, REVEAL_AFTER: 30 };
const QUIZ_LEVELS = { easy: "送分題", trivia: "冷知識", pro: "專業題" };
const QUIZ_PATTERN = ["easy", "easy", "easy", "trivia", "pro"];  // 每 5 題的難度順序
const QUIZ_ROUNDS = 3;  // 題庫答完就從頭再來，最多幾輪

// 依 QUIZ_PATTERN 交錯排出一輪（各難度內用固定種子打亂，A、C 順序相同），再重複 QUIZ_ROUNDS 輪
function quizOrder() {
  const pools = {}, used = {};
  Object.keys(QUIZ_LEVELS).forEach((d, k) => {
    pools[d] = shuffleSeeded(QUESTIONS.map((_, i) => i).filter(i => QUESTIONS[i].d === d), 500 + k);
    used[d] = 0;
  });
  const round = [];
  for (let added = true; added;) {
    added = false;
    for (const d of QUIZ_PATTERN) if (used[d] < pools[d].length) { round.push(pools[d][used[d]++]); added = true; }
  }
  return Array.from({ length: QUIZ_ROUNDS }, () => round).flat();
}

// getState() 回傳含 { order, pos, cur } 的狀態物件；onCorrect() 加分；onChange() 存檔並更新頁面
function mountQuiz(el, getState, { onCorrect, onChange }) {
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
      <div class="msg"></div>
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
    if (i === 0) { c.done = "correct"; onCorrect(); }
    else { c.wrong.push(i); c.lockUntil = now + QUIZ_RULES.WRONG_PAUSE * 1000; }
    onChange(); tick();
  }
  function next() { S().pos++; S().cur = null; onChange(); tick(); }
  function tick() {
    if (built !== (ended() ? "end" : S().pos)) build();
    if (ended()) return;
    const c = cur(), now = Date.now(), q = QUESTIONS[S().order[S().pos]];
    if (!c.done && now - c.start >= QUIZ_RULES.REVEAL_AFTER * 1000) { c.done = "revealed"; onCorrect(); onChange(); }
    const lockLeft = Math.ceil((c.lockUntil - now) / 1000);
    el.querySelectorAll(".opt").forEach(b => {
      const i = +b.dataset.i;
      b.disabled = !!c.done || lockLeft > 0 || c.wrong.includes(i);
      b.classList.toggle("right", !!c.done && i === 0);
      b.classList.toggle("wrong", c.wrong.includes(i));
    });
    if (c.done === "correct") setMsg(statusEl, `答對！${q.e}`, "ok");
    else if (c.done === "revealed") setMsg(statusEl, `時間到，公開答案：${q.o[0]}（照樣得分）。${q.e}`, "ok");
    else if (lockLeft > 0) setMsg(statusEl, `答錯，暫停 ${lockLeft} 秒`, "bad");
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
