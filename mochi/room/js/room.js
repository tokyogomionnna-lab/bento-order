/* room.js — へや（カメラ・もっちー・物をタップ・ずかん・★・ガチャの確認） */
/* =========================================================
 * 13. もっちーのへや
 *   ・画面いっぱいのへや。ガチャ・本（ずかん）・クローゼット・とびら
 *   ・物をタップすると、そこへカメラが寄って、下のパネルで操作できる（とびらは注文画面へ：enter-leave.js）
 *   ・入口は2つ：マイページの「もっちーのへや」カード／もっちーのメニュー「へやに入る」（お弁当アプリの mochiHost.js が開く）
 *   ・管理者の端末：もちコインは無限、アイテムはぜんぶ持っている。NEWは「出したことがあるか」で決める
 * ========================================================= */
function hasItem(id) { return S.admin || S.owned.has(id); }
/** ガチャで出したことがあるか（NEWかどうか）：管理者は、ガチャで出した物の記録を別に持つ */
function gotBefore(id) { return S.admin ? S.pulled.has(id) : S.owned.has(id); }
S.admin = !!MochiWallet.who.admin; S.pulled = new Set(); S.busyNav = false; S.page = 'room';
S.tab = 'all';

/* ---- 日付（日本時間。無料ガチャは1日1回） ---- */
S.freeUsed = '';
function today() { return MochiWallet.today(); }
const dailyFree = () => S.freeUsed !== today();

/* ---- ★（ダブると上がる。★3のあとだけ1コイン） ---- */
S.stars = {}; S.starsA = {};
function starOf(id) { const st = S.admin ? S.starsA : S.stars; return st[id] || (hasItem(id) ? 1 : 0); }
/** まわす前に、それぞれが「NEW／★アップ／コイン」のどれになるかを決める（同じ10連の中のダブりも数える） */
function planStars(items) {
  const rec = new Set(S.admin ? S.pulled : S.owned), st = Object.assign({}, S.admin ? S.starsA : S.stars);
  return items.map((it) => {
    if (!rec.has(it.id)) { rec.add(it.id); st[it.id] = 1; return { k: 'new' }; }
    const n = st[it.id] || 1; if (n < 3) { st[it.id] = n + 1; return { k: 'up', n: n + 1 }; }
    return { k: 'coin' };
  });
}
/** 決めた結果を記録する。もどってくるコインの数を返す */
function applyStars(items, plan) {
  const rec = S.admin ? S.pulled : S.owned, st = S.admin ? S.starsA : S.stars; let coin = 0;
  items.forEach((it, i) => { const p = plan[i] || { k: 'coin' }; rec.add(it.id); if (p.k === 'new') st[it.id] = 1; else if (p.k === 'up') st[it.id] = p.n; else coin += CFG.dupRefund; });
  S.lastPlan = plan; pushWallet(); return coin;
}
const starText = (n) => n >= 3 ? '★3になった！ 金のキラキラがつくよ' : '★2になった！ つけるとキラキラが出るよ';
/** もっちーが今つけている物の★（キラキラを描くのに使う） */
function lookStars(look) { const m = {}; if (!look) return m; if (look.color && look.color !== 'white') m.color = starOf(look.color); Object.keys(look.acc || {}).forEach((k) => { const id = look.acc[k]; if (id) m[k] = starOf(id); }); return m; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const easeO = (u) => 1 - Math.pow(1 - u, 3);
const appR = () => $('app').getBoundingClientRect();
const ROOM = $('pgRoom');

/* ---- ずかん ---- */
function renderZukan() {
  const all = ITEMS.slice().sort((a, b) => RORDER.indexOf(a.r) - RORDER.indexOf(b.r) || (a.kind === b.kind ? 0 : a.kind === 'color' ? -1 : 1));
  const got = all.filter((i) => hasItem(i.id)).length;
  const per = RORDER.map((r) => { const l = all.filter((i) => i.r === r); return `<span><b class="rr ${r}">${r}</b> ${l.filter((i) => hasItem(i.id)).length}/${l.length}</span>`; }).join('');
  $('zhead').innerHTML = `<div class="zbar">あつめた数 <b>${got}</b> / ${all.length}</div><div class="zprog"><i style="width:${(got / all.length * 100).toFixed(1)}%"></i></div><div class="zrate">${per}</div>`;
  $('zg').innerHTML = all.map((it) => hasItem(it.id)
    ? `<button class="zc r-${it.r}" data-z="${it.id}"><canvas data-zt="${it.id}"></canvas><div class="rr ${it.r}">${it.r}</div><div class="n">${it.name}</div></button>`
    : `<button class="zc no" data-z="${it.id}"><div class="q">？</div><div class="rr ${it.r}" style="opacity:.55">${it.r}</div><div class="n">？？？</div></button>`).join('');
  $('zg').querySelectorAll('[data-zt]').forEach((cv) => { const it = byId(cv.dataset.zt); stillMochi(cv, withItem({ color: 'white', acc: {} }, it), { aR: it.slot === 'hand' ? 0.9 : 0 }); });
}
$('zg').addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (!b) return; const it = byId(b.dataset.z); if (!hasItem(it.id)) { toast('ガチャで出ると、ずかんにのるよ'); return; } SFX.tap(); openDetail(it); });
function showPanel(k) { ['kise', 'gacha', 'zukan'].forEach((x) => { $('rp-' + x).hidden = x !== k; }); if (k === 'kise') renderCloset(); if (k === 'zukan') renderZukan(); if (k === 'gacha') document.querySelectorAll('#rp-gacha [data-coin]').forEach(drawCoin); }

/* =========================================================
 * へやのカメラ（へや全体＝390×720 の絵を、画面いっぱいに。物をタップすると寄る）
 * ========================================================= */
const RW = { cur: null, focus: null };
const HOME = { x: 182, y: 664 };            // もっちーのいつもの場所（足もと）
const DOOR = { x: 62, y: 418 };             // へやのとびら（足もと）
/** 奥（かべの近く）ほど、もっちーを小さく見せる */
const depthS = (y) => 0.6 + 0.4 * Math.max(0, Math.min(1, (y - 418) / (664 - 418)));
const FOCUS = {
  closet: { rect: { x: 96, y: 222, w: 250, h: 300 }, mochi: { x: 182, y: 506 }, ph: 0.46, title: 'クローゼット', panel: 'kise', obj: 'oCloset', line: 'どれにしようかな〜' },
  book: { rect: { x: 0, y: 512, w: 290, h: 172 }, mochi: { x: 204, y: 664 }, ph: 0.6, title: 'ずかん', panel: 'zukan', obj: 'oBook', line: 'あつめたもの、見てみる？' },
  gacha: { rect: { x: 116, y: 436, w: 264, h: 242 }, mochi: { x: 178, y: 664 }, ph: 0.4, title: 'ガチャ', panel: 'gacha', obj: null, line: 'まわしてみる？' },
};
const stR = () => $('stage').getBoundingClientRect();
function baseT() { const st = stR(), s = Math.max(st.width / 390, st.height / 720); return { s, tx: (st.width - 390 * s) / 2, ty: st.height - 720 * s }; }
function focusT(r, ph) {
  const st = stR(), b = baseT(), availH = st.height * (1 - ph);
  const s = Math.max(b.s, Math.min(st.width * 0.94 / r.w, availH * 0.92 / r.h));
  let tx = st.width / 2 - s * (r.x + r.w / 2), ty = availH / 2 - s * (r.y + r.h / 2);
  tx = Math.min(0, Math.max(st.width - 390 * s, tx)); ty = Math.min(0, Math.max(availH - 720 * s, ty));
  return { s, tx, ty };
}
function setWorld(t, ms, ease) {
  const w = $('world');
  w.style.transition = ms ? `transform ${ms}ms ${ease || 'cubic-bezier(.45,0,.2,1)'}` : 'none';
  w.style.transform = `translate(${t.tx.toFixed(1)}px, ${t.ty.toFixed(1)}px) scale(${t.s.toFixed(4)})`;
  if (!ms) void w.offsetWidth;
}
/** ガチャの演出：取り出し口へ寄る（今の寄り具合から、そのまま寄っていく） */
function camera(on) {
  const w = $('world');
  if (!on) { w.classList.remove('cam'); setWorld(RW.cur || baseT(), 0); return; }
  const st = stR(), a = appR();
  const MX = 240, MY = 452, MW = 130, MH = 192;
  const cx = MX + 112 * MW / 224, cy = MY + 287 * MH / 332, cw = 68 * MW / 224;
  const s = (st.width * 0.45) / cw;
  w.classList.add('cam');
  setWorld({ s, tx: st.width / 2 - s * cx, ty: (a.top + a.height * CU.CY - st.top) - s * cy }, 500, 'cubic-bezier(.6,0,.9,.6)');
}

/* ---- へやのもっちー（へやの絵の座標で動かす） ---- */
const BD = { x: HOME.x, y: HOME.y, s: 1, lift: 0 };
function bdPlace() { $('buddy').style.transform = `translate(${(BD.x - 75).toFixed(1)}px, ${(BD.y - 137 - BD.lift).toFixed(1)}px) scale(${BD.s.toFixed(3)})`; }
async function bdHopTo(x1, y1, n, ms, s1) {
  const x0 = BD.x, y0 = BD.y, sa = BD.s, sb = s1 == null ? depthS(y1) : s1;
  if (Math.hypot(x1 - x0, y1 - y0) < 2 && sa === sb) return;
  S.buddyAct = { k: 'hop', t0: performance.now() };
  await tween(ms, (u) => { const k = (u * n) % 1; BD.x = x0 + (x1 - x0) * easeO(u); BD.y = y0 + (y1 - y0) * easeO(u); BD.s = sa + (sb - sa) * easeO(u); BD.lift = Math.sin(k * Math.PI) * 22 * BD.s; bdPlace(); });
  BD.x = x1; BD.y = y1; BD.s = sb; BD.lift = 0; bdPlace();
}
/* 吹き出しは、もっちーの頭の上についていく */
function placeSay() {
  if (S.page === 'room') {
    const st = stR(), b = $('buddyCv').getBoundingClientRect(), sy = $('say');
    const h = sy.offsetHeight || 34, w = sy.offsetWidth || 120;
    let x = b.left - st.left + b.width * 0.36, y = b.top - st.top + b.height * 0.24 - h - 2;   // ツノなし・体のすぐ上
    x = Math.max(6, Math.min(st.width - w - 6, x)); y = Math.max(6, y);
    sy.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
  requestAnimationFrame(placeSay);
}
requestAnimationFrame(placeSay);

/* ---- 物をタップ → そこへ寄る ---- */
async function focusObj(k) {
  if (RW.focus === k || S.busyNav || S.playing) return;
  if (RW.focus) await unfocus(true);
  const F = FOCUS[k]; S.busyNav = true;
  try {
    RW.focus = k; SFX.tap();
    ROOM.classList.add('focused', 'f-' + k);
    if (F.obj) $(F.obj).classList.add('open');
    $('fpanel').style.setProperty('--ph', (F.ph * 100) + '%');
    $('fTitle').textContent = F.title; showPanel(F.panel);
    RW.cur = focusT(F.rect, F.ph); setWorld(RW.cur, 560);
    bdHopTo(F.mochi.x, F.mochi.y, 2, 560);
    await sleep(140); $('fpanel').classList.add('on');
    setMood('happy', F.line); setTimeout(() => { if (!S.playing && RW.focus === k) setMood('normal'); }, 1800);
    await sleep(480);
  } finally { S.busyNav = false; }
}
async function unfocus(quick) {
  if (!RW.focus || S.playing) return;
  const F = FOCUS[RW.focus]; S.busyNav = true;
  try {
    $('fpanel').classList.remove('on');
    if (F.obj) $(F.obj).classList.remove('open');
    ROOM.classList.remove('focused', 'f-' + RW.focus); RW.focus = null;
    if (quick) return;
    RW.cur = baseT(); setWorld(RW.cur, 520);
    await bdHopTo(HOME.x, HOME.y, 2, 520);
  } finally { S.busyNav = false; }
}
$('oCloset').addEventListener('click', (e) => { e.stopPropagation(); focusObj('closet'); });
$('oBook').addEventListener('click', (e) => { e.stopPropagation(); focusObj('book'); });
$('machine').addEventListener('click', (e) => { e.stopPropagation(); if (RW.focus !== 'gacha') focusObj('gacha'); });
$('handle').addEventListener('click', (e) => { e.stopPropagation(); if (RW.focus !== 'gacha') focusObj('gacha'); else askPull('one'); });
$('handle').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (RW.focus === 'gacha') askPull('one'); else focusObj('gacha'); } });
$('rDoor').addEventListener('click', (e) => { e.stopPropagation(); leaveRoom(); });
$('fBack').addEventListener('click', () => { SFX.tap(); unfocus(); });
$('world').addEventListener('click', (e) => { if (RW.focus && !S.busyNav && !e.target.closest('.obj,.buddy,.machine')) unfocus(); });

/* ---- ガチャの確認 ---- */
function askPull(kind, again) {
  if ((S.playing && !(again && S.resultReady)) || S.busyNav) return;
  const cost = kind === 'ten' ? CFG.cost10 : CFG.cost1, daily = kind === 'one' && dailyFree();
  if (!daily && !S.admin && S.coins < cost) { toast(`もちコインがたりないよ（あと${cost - S.coins}コイン）`); return; }
  SFX.tap();
  $('cfT').textContent = daily ? '今日の無料ガチャをまわしますか？' : kind === 'ten' ? '10連まわしますか？' : '1回まわしますか？';
  $('cfD').innerHTML = daily ? '1日1回、シングルが無料！<br>もちコインはつかいません。' : S.admin ? '管理者の端末なので、もちコインはへりません。' : `<b>${cost}もちコイン</b>をつかいます。<br>のこり ${S.coins} → <b>${S.coins - cost}</b>`;
  $('cfYes').textContent = daily ? '無料でまわす！' : kind === 'ten' ? '10連まわす！' : 'まわす！';
  S.cfKind = kind; S.cfDaily = daily; S.cfAgain = !!again; $('mConfirm').classList.add('on');
}
$('cfNo').addEventListener('click', () => { SFX.tap(); $('mConfirm').classList.remove('on'); });
$('cfYes').addEventListener('click', async () => {
  $('mConfirm').classList.remove('on'); if (S.cfDaily) { S.freeUsed = today(); pushWallet(); }
  S.againRun = S.cfAgain && S.resultReady;
  if (S.againRun) softAgainReset();
  try { await start({ kind: S.cfKind, daily: S.cfDaily }); } finally { S.againRun = false; }
});
/** 「1回まわす」ボタン：今日の無料が残っていれば「今日は無料！」 */
function updDaily() { const b = $('pull1'); if (!b) return; const f = dailyFree(); b.classList.toggle('free', f); b.querySelector('small').innerHTML = f ? '今日は無料！' : '<canvas class="cm" data-coin></canvas>' + CFG.cost1; if (!f) b.querySelectorAll('[data-coin]').forEach(drawCoin); }
$('pull1').addEventListener('click', () => askPull('one'));
$('pull10').addEventListener('click', () => askPull('ten'));
// 結果から「もう1回」：取り出し口アップの画面のまま、確認してからまわす（やめたら結果の画面のまま）
$('srAgain').addEventListener('click', () => askPull('one', true));
$('prAgain').addEventListener('click', () => askPull('ten', true));
