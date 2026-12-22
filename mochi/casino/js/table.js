/* table.js — テーブルの共通部分（コイン・チップ・難易度・1日の上限・結果の出し方） */
/* =========================================================
 * テーブルの共通部分
 * ========================================================= */
let coins = 0;                // もちコイン（財布とそろえる：wallet-link.js）。管理者の端末は数えない（∞）
const G = { id: null, lv: 0, bet: 0, tok: 0, busy: false, tap: null, cfg: {} };
const alive = (tok) => tok === G.tok;
let HOLD = 0;                 // いまの勝負にかけて、まだ結果の出ていないコイン（途中でカジノが止まったら返す：room-link.js の stop）
let STOPPED = false;          // カジノが止まった（このあとの勝ち負けは数えない）
const setCoins = (v) => { if (STOPPED) return; coins = v; $('coins').textContent = WALLET_ADMIN ? '∞' : v; pushCoins(); $('coin').classList.remove('bump'); void $('coin').offsetWidth; $('coin').classList.add('bump'); };
const dsay = (t) => { $('dsay').textContent = t; };
let dlT = 0; const react = (ex, ms, shake) => { DL.ex = ex; DL.shake = shake ? 1 : 0; clearTimeout(dlT); dlT = setTimeout(() => { DL.ex = null; DL.shake = 0; }, ms || 1200); };
const chipColor = (v) => (v >= 500 ? '#8a3fd1' : v >= 100 ? '#262330' : v >= 50 ? '#f08a24' : v >= 10 ? '#2e9e63' : v >= 5 ? '#e8434f' : '#3f85d6');
/** 出すチップ：1・5・10 はいつも。50・100・500 は、その枚数以上コインを持っているときだけ */
const CHIPS = (max = Infinity) => [1, 5, 10, 50, 100, 500].filter((v) => v <= max && (v <= 10 || coins >= v));
/* ---- 1日にふやせる上限（難易度ごと）と、1回にかけられる上限 ----
 * かんたん＋30・ふつう＋60 までは、全部の遊びで共通の1つの枠（勝って増えた分だけ数える）。
 * むずかしい・げきむず、もっちーレース・ルーレット・Mカードは上限なし。
 * この数は財布（その日の記録 day.cap・day.free）に日付つきで保存する（wallet-link.js） */
const DAYCAP = [30, 60, 0, 0], BETMAX = [10, 50, 100, 500], NOCAP = ['race', 'roul', 'mcard'], FREE_MAX = 10;
const DAY = { c: 0, free: 0 };   // 今日の分（財布の day から入れる：dayRefresh()）
const HL_FREE = 5;   // ハイ＆ローは5回以上つづけて受け取ると、その回は上限なし
const lvOf = () => (GAMES[G.id].hl ? 1 : G.lv);                                    // ハイ＆ローは「ふつう」あつかい
const capOf = (lv = lvOf()) => (NOCAP.includes(G.id) ? 0 : DAYCAP[lv]);
const capRem = (lv = lvOf()) => { const c = capOf(lv); return c ? Math.max(0, c - DAY.c) : Infinity; };
/** いまの遊び・難易度で、1回にかけられる枚数（上限の残りで、勝っても増えない分はかけられない） */
function betMax() {
  if (G.id === 'race' || G.id === 'roul') return Infinity;
  if (GAMES[G.id].hl) return BETMAX[1];   // ハイ＆ローは上限に届いても、5回つづけて上限なしをねらえる
  const lv = lvOf(), r = capRem(lv); let mx = BETMAX[lv];
  if (r !== Infinity) { const m = GAMES[G.id].hl ? 2 : multOf(); mx = Math.min(mx, r <= 0 ? 0 : Math.ceil(r / Math.max(1, m - 1))); }
  return mx;
}
/** 勝って増える分を、上限の残りまでにして数える。かえすのは、実際に増える分 */
function capGain(gain) { dayRefresh(); const r = capRem(); if (r === Infinity) return gain; const g = Math.min(gain, r); DAY.c += g; pushDay('cap', g); return g; }
/** むりょうで勝ったときの＋1（1日10回まで）。もらえたら true */
function freeOne() { dayRefresh(); if (DAY.free >= FREE_MAX) return false; DAY.free++; pushDay('free', 1); return true; }
const capFull = () => capOf() > 0 && capRem() <= 0;
const CAPSAY = 'きょうの上限に とどいたよ！ ここからは、むずかしいで勝負だよ！';
const HLCAPSAY = 'きょうの上限に とどいたよ！ ここからは5回つづけないと 受け取れないよ';
const multOf = () => { const g = GAMES[G.id]; return g.hl ? 32 : g.mult[g.mult.length > 1 ? G.lv : 0]; };
/** テーブルの面の上の点が、画面のどこに見えるか */
function onScreen(x, y) {
  const a = document.createElement('i'); a.className = 'anc'; a.style.left = x + 'px'; a.style.top = y + 'px'; $('felt').appendChild(a);
  const r = a.getBoundingClientRect(), ar = APP.getBoundingClientRect(); a.remove();
  return [(r.left + r.width / 2 - ar.left) / SC, (r.top + r.height / 2 - ar.top) / SC];
}
function feltHtml(extra) {
  return `<div class="print">MOCHI CASINO<small>${GAMES[G.id].name}</small></div><div class="betc">BET</div><div class="stack" id="stack"></div><div class="betv" id="betv"></div>${extra || ''}`;
}
function drawStack() {
  const st = $('stack'); if (!st) return; st.className = 'stack'; let left = G.bet, h = '', i = 0;
  [500, 100, 50, 10, 5, 1].forEach((v) => { while (left >= v && i < 14) { h += `<span class="chip" style="--c:${chipColor(v)};top:${-i * 5}px"><b>${v}</b></span>`; left -= v; i++; } });
  st.innerHTML = h; $('betv').textContent = G.bet ? G.bet : '';
  const ga = document.querySelector('.rail .gain'); if (ga) ga.innerHTML = gainHtml();
}
function gainHtml() {
  const g = GAMES[G.id];
  if (g.gain) return g.gain();
  if (!G.bet) return capFull() ? `★むりょう<br>勝つと <b>＋1</b>` : `むりょう<br>勝つと <b>＋1</b>`;
  const r = capRem();
  if (g.hl) return `かける ${G.bet}まい<br>最大 <b>＋${G.bet * 32 - G.bet}</b>`;
  return `勝つと <b>＋${Math.min(r, Math.floor(G.bet * multOf()) - G.bet)}</b><br>負けると <b class="dn">−${G.bet}</b>`;
}
function railHtml() {
  const mx = betMax(), cs = CHIPS(mx);
  if (mx <= 0) return `<div class="rail capd"><div class="capmsg"><b>きょうの${LV4[lvOf()]}は 上限（＋${capOf()}）</b><small>★むりょうで あそべるよ。むずかしい・げきむずは 上限なし</small></div><div class="gain">${gainHtml()}</div></div>`;
  return `<div class="rail n${cs.length}">${cs.map((v) => `<button class="chip${v >= 100 ? ' hi' : ''}" style="--c:${chipColor(v)}" data-chip="${v}"><b>${v}</b></button>`).join('')}<button class="clr" data-chip="0">もどす</button><div class="gain">${gainHtml()}</div></div>`;
}
/** 難易度ボタンの下の「きょうあと＋18」「上限なし」 */
function capTag(i) { if (NOCAP.includes(G.id)) return ''; const c = DAYCAP[i]; if (!c) return '<em class="cp nc">上限なし</em>'; const r = Math.max(0, c - DAY.c); return r ? `<em class="cp">あと＋${r}</em>` : '<em class="cp full">上限</em>'; }
function lvHtml() {
  const g = GAMES[G.id]; if (!(g.mult && g.mult.length > 1)) return '';
  return `<div class="lvsub">${g.sub[G.lv]}<b>×${g.mult[G.lv]}</b><small class="bm">1回 ${BETMAX[G.lv]}まいまで</small></div><div class="seg">${LV4.map((n, i) => `<button data-lv="${i}" class="${i === G.lv ? 'on' : ''}">${n}<i>×${g.mult[i]}</i>${capTag(i)}</button>`).join('')}</div>`;
}
const LVSAY = [['happy', 'かんたんだね。まずは小手しらべ〜'], ['normal', 'ふつうでいくんだね！'], ['surprise', 'むずかしいよ〜？ だいじょうぶ？'], ['surprise', 'げきむず！？ ほんきだね…！']];
$('ctl').addEventListener('click', (e) => {
  const c = e.target.closest('[data-chip],[data-lv],[data-go]'); if (!c || G.busy) return;
  if (c.dataset.chip != null) {
    const v = +c.dataset.chip;
    if (!v) { G.bet = 0; drawStack(); react('normal'); dsay('むりょうで あそぶんだね'); return; }
    if (G.bet + v > coins) { toast('コインがたりないよ'); return; }
    const mx = betMax(); if (G.bet + v > mx) { toast(mx < BETMAX[lvOf()] ? `きょうの上限まで あと＋${capRem()}。いまは ${mx}まいまで かけられるよ` : `${GAMES[G.id].hl ? 'ハイ＆ロー' : LV4[lvOf()]}は 1回${mx}まいまで`); return; }
    G.bet += v; drawStack();
    if (G.bet >= 20) { react('surprise', 1400, true); dsay(`${G.bet}まい！？ だいじょうぶ！？`); }
    else if (G.bet >= 10) { react('surprise'); dsay(`${G.bet}まいも！ ほんきだね…！`); }
    else { react('happy'); dsay(`${G.bet}まい、うけたまわりました〜`); }
    return;
  }
  if (c.dataset.lv != null) { G.lv = +c.dataset.lv; G.bet = Math.min(G.bet, betMax()); const [ex, t] = LVSAY[G.lv]; react(ex, 1400, G.lv === 3); dsay(capFull() ? CAPSAY : t); $('ctl').innerHTML = GAME[G.id].setupHtml ? GAME[G.id].setupHtml() : setupHtml(); drawStack(); if (GAME[G.id].draw) GAME[G.id].draw(); return; }
  if (c.dataset.go != null) startRound();
});
function setupHtml() { return `${lvHtml()}${railHtml()}<button class="mbtn go" data-go="1">スタート</button>`; }
function showSetup(msg) {
  G.bet = Math.min(G.bet, betMax());
  $('ctl').className = 'ctl'; $('ctl').style.bottom = ''; $('ctl').innerHTML = setupHtml(); drawStack(); dsay(capFull() ? CAPSAY : msg);
}
function hideCtl() { $('ctl').classList.add('off'); }
function payBet() { if (G.bet && G.bet > coins) G.bet = 0; G.bet = Math.min(G.bet, betMax()); if (G.bet) setCoins(coins - G.bet); G.paid = G.bet; HOLD = G.paid; }

async function openGame(id) {
  dayRefresh();
  G.id = id; G.cfg[id] = G.cfg[id] || { lv: 0, bet: 0 }; G.lv = G.cfg[id].lv; G.bet = Math.min(G.cfg[id].bet, coins); if (GAMES[id].mult || GAMES[id].hl || id === 'mcard') G.bet = Math.min(G.bet, betMax());
  resetTable(); GAME[id].setup();
}
function resetTable() {
  G.tok++; G.busy = false; G.tap = null; HOLD = 0; DL.ex = null; DL.aL = 0; DL.aR = 0; DL.bob = 0; DL.shake = 0;
  $('res').className = 'res'; $('after').classList.remove('on'); $('objs').innerHTML = ''; $('hand').className = 'hand off'; $('hand').innerHTML = '';
  document.querySelectorAll('#game .gx').forEach((e) => e.remove()); $('after').classList.remove('top');
  $('tapw').className = 'tapw off'; $('tapw').innerHTML = ''; $('ctl').className = 'ctl off'; $('ctl').innerHTML = '';
  document.querySelectorAll('.hlbar').forEach((e) => e.remove());
}
function startRound() { dayRefresh(); G.cfg[G.id] = { lv: G.lv, bet: G.bet }; payBet(); G.busy = true; hideCtl(); GAME[G.id].start(G.tok); }
/** 勝ち負け。opt.mult：倍率の上書き、opt.note：ひとこと */
async function finish(win, opt = {}) {
  G.tap = null; G.busy = true;
  let line;
  const m = opt.mult || multOf();
  if (win) {
    if (G.paid) {
      const raw = Math.floor(G.paid * m) - G.paid, gain = opt.nocap ? raw : capGain(raw);
      line = gain < raw ? `＋${gain}コイン！（きょうの上限まで）` : `＋${gain}コイン！`; HOLD = G.paid + gain; await chipsWin(); setCoins(coins + G.paid + gain); HOLD = 0;
    } else if (freeOne()) line = `＋1コイン！（むりょう ${DAY.free}/${FREE_MAX}）`, setCoins(coins + 1);
    else line = 'むりょうの＋1は、きょうはおしまい';
    rain(14); react('sad', 2200); dsay(opt.dl || 'まけちゃった〜！ さすが！');
  } else {
    HOLD = 0;
    line = G.paid ? `−${G.paid}コイン` : 'コインはへらないよ';
    if (G.paid) $('stack').classList.add('toD');
    react('happy', 2200); dsay(opt.dl || 'ボクのかち〜！ ふふふ');
  }
  $('resB').textContent = win ? (m >= 6 && G.paid ? 'BIG WIN' : 'WIN') : 'LOSE'; $('resE').textContent = opt.note || ''; $('resS').textContent = line;
  $('res').style.top = (opt.resTop || 300) + 'px'; $('res').className = 'res on ' + (win ? 'win' : 'lose');
  await sleep(700); $('after').classList.add('on'); G.busy = false;
  if (win && G.paid && capFull()) setTimeout(() => { react('surprise', 1600); dsay(GAMES[G.id].hl ? HLCAPSAY : CAPSAY); }, 1400);
}
async function chipsWin() {
  const st = $('stack'); if (!st) return; const n = st.children.length, add = Math.min(n, 8);
  DL.aR = 0.9;
  for (let i = 0; i < add; i++) { const c = st.children[i].cloneNode(true); c.style.top = (-(n + i) * 5) + 'px'; c.style.transform = 'translate(-160px,-280px) scale(.7)'; c.style.opacity = '0'; st.appendChild(c); void c.offsetWidth; c.style.transform = ''; c.style.opacity = '1'; await sleep(60); }
  await sleep(300); DL.aR = 0;
}
function rain(n) { for (let i = 0; i < n; i++) { const e = document.createElement('i'); e.className = 'grain'; e.style.left = (8 + Math.random() * 84) + '%'; e.style.animationDelay = (Math.random() * 0.5).toFixed(2) + 's'; $('game').appendChild(e); setTimeout(() => e.remove(), 2200); } }
/** テーブルの上のカードをめくる（横にちぢめて、うらから表へ） */
async function flip(el, faceHtml) {
  el.classList.add('half'); await sleep(175);
  el.classList.remove('back'); el.classList.add('face'); el.innerHTML = faceHtml; void el.offsetWidth;
  el.classList.remove('half'); await sleep(180);
}
$('again').onclick = () => { if (G.busy) return; resetTable(); GAME[G.id].setup(); };
async function backHall() {
  clearTimeout(hallT); $('hall').classList.remove('zoom'); $('game').classList.remove('on'); await sleep(420); resetTable(); $('ttl').textContent = 'もちカジノ'; $('hs').textContent = 'どれにしようかな〜？';
}
$('toHall').onclick = () => { if (!G.busy) backHall(); };
$('back').onclick = () => { if ($('game').classList.contains('on')) { if (!G.busy || G.tap) backHall(); } else askExit(); };
$('hExit').onclick = () => askExit();
// 画面のどこをタップしてもよい遊び
$('game').addEventListener('pointerdown', (e) => {
  if (!G.tap) return; if (e.target.closest('#back,.ctl,.after,.hlbtns,.take,.cup,.hc')) return;
  e.preventDefault(); G.tap();
});

/* =========================================================
 * 遊びごと
 * ========================================================= */
const NAMES = ['グー', 'チョキ', 'パー'];
const GAME = {};
