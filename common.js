// A、B、C 共用：遊戲參數、組別選擇、複製、答題元件。

const GAME = {
  TEAM_COUNT: 9,
  B_PER_CORRECT: 15,   // A 答對一題，B 得到的互動次數
  C_PER_CORRECT: 1,    // C 答對一題得到的行動點
  COST_STEP: 1, COST_WRONG: 3, ONE_CLICK_MULT: 3, COST_UNDO: 3,
  RANSOM_SECONDS: 60, RANSOM_PAY: 15,
  INTEL_COST: { pos: 1, type: 1 },   // C 查情報：下一個陷阱在第幾題、是什麼
  // 陷阱種類：B 進到陷阱題時觸發，各組相同
  TRAP_TYPES: {
    1: { name: "DoS", desc: "之後每次旋鈕、後悔都多花 1 次", tool: 1 },
    2: { name: "竄改", desc: "這題的 key、rotation 被打亂", tool: 2 },
    3: { name: "Ransomware", desc: "這題被鎖 60 秒，或付 15 次解鎖", tool: 3 },
    4: { name: "病毒", desc: "之後題目有部分字母被遮住", tool: 4 },
  },
  // 解危工具：C 買，B 輸入。當下有對應陷阱就立刻解除，沒有就備著，遇到時自動擋下
  TOOLS: {
    1: { name: "防火牆", cost: 1, desc: "解除 DoS" },
    2: { name: "備份還原", cost: 2, desc: "把被竄改的題目還原" },
    3: { name: "解密工具", cost: 2, desc: "解鎖被勒索的題目" },
    4: { name: "防毒軟體", cost: 2, desc: "清除病毒" },
  },
  // 陷阱位置（題號從 1 起算）與種類；寫死在遊戲裡
  TRAPS: [
    { at: 3, type: 1 }, { at: 6, type: 2 }, { at: 9, type: 4 }, { at: 12, type: 3 },
    { at: 16, type: 1 }, { at: 20, type: 3 }, { at: 24, type: 2 }, { at: 28, type: 4 },
    { at: 33, type: 3 }, { at: 38, type: 1 }, { at: 44, type: 2 }, { at: 50, type: 4 }, { at: 56, type: 3 },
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

// 組別：存在這支手機上，A、B、C 頁共用
const Team = {
  KEY: "dsg-team",
  get() { const t = +localStorage.getItem(this.KEY); return t >= 1 && t <= GAME.TEAM_COUNT ? t : 0; },
  pick(onPick) {
    const box = document.createElement("div");
    box.className = "overlay";
    box.innerHTML = `<div class="card"><h2>你是第幾組？</h2><div class="teams">${
      Array.from({ length: GAME.TEAM_COUNT }, (_, i) => `<button data-t="${i + 1}">${i + 1}</button>`).join("")}</div></div>`;
    box.onclick = e => {
      const b = e.target.closest("button[data-t]");
      if (!b) return;
      localStorage.setItem(this.KEY, b.dataset.t);
      box.remove();
      onPick(+b.dataset.t);
    };
    document.body.appendChild(box);
  },
  // 綁定頁首的組別按鈕；尚未選組時先跳出選單
  bind(btn, onChange) {
    const show = () => { btn.textContent = `第 ${this.get()} 組`; };
    btn.onclick = () => this.pick(() => { show(); onChange(); });
    if (this.get()) { show(); onChange(); } else this.pick(() => { show(); onChange(); });
  },
};

// 答題元件：st = { order: [題目索引…], pos }；答完呼叫 onAnswer(答對與否, 題目)
function renderQuiz(el, st, onAnswer) {
  if (st.pos >= st.order.length) { el.innerHTML = '<p class="hint">題目都答完了。</p>'; return; }
  const qi = st.order[st.pos], q = QUESTIONS[qi];
  const opts = shuffleSeeded(q.o.map((t, i) => ({ t, i })), 1000 + qi);
  el.innerHTML = `<div class="module">${esc(q.m)}　第 ${st.pos + 1}／${st.order.length} 題</div>
    <p class="q">${esc(q.q)}</p>
    <div class="opts">${opts.map(o => `<button class="ghost opt" data-i="${o.i}">${esc(o.t)}</button>`).join("")}</div>`;
  el.querySelectorAll(".opt").forEach(b => {
    b.onclick = () => { st.pos++; onAnswer(+b.dataset.i === 0, q); };
  });
}

// 測試介面：電腦測試台（console.html）只透過 window.DSG 和各頁溝通，不碰頁面內部元素。
//   outgoing() → 這台目前要送出的訊息（沒有就回傳 null）
//   receive(text) → 收下一段訊息，回傳結果文字
function exposeTestHooks(hooks) {
  window.DSG = Object.assign({ version: 1 }, hooks);
}
