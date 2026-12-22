/* closet.js — 着せかえ */
/* =========================================================
 * 10. 着せかえ
 * ========================================================= */
function withItem(look, it) { const L = { color: look.color, acc: Object.assign({}, look.acc) }; if (!it) return L; if (it.kind === 'color') L.color = it.id; else L.acc[it.slot] = it.id; return L; }
function isWorn(it) { return it.kind === 'color' ? S.look.color === it.id : S.look.acc[it.slot] === it.id; }
function equip(id) {
  const it = byId(id); if (!it) return; SFX.boing(); S.buddyAct = { k: 'hop', t0: performance.now() };
  if (isWorn(it)) { if (it.kind === 'color') S.look.color = 'white'; else delete S.look.acc[it.slot]; toast(`${it.name}をはずしたよ`); }
  else { if (it.kind === 'color') S.look.color = it.id; else S.look.acc[it.slot] = it.id; toast(`${it.name}を着たよ！`); }
  markWorn(); if (RW.focus === 'book') renderZukan();
}
/** 着がえたとき：一覧の絵は描き直さず、選んでいる印だけ付け直す（一覧の絵は「しろいもっちー＋その品」なので、着がえても変わらない） */
function markWorn() {
  pushWallet();
  $('cg').querySelectorAll('.ci[data-id]').forEach((b) => { const it = byId(b.dataset.id); b.classList.toggle('sel', !!it && isWorn(it)); });
  const none = $('cg').querySelector('.ci[data-none]');
  if (none) none.classList.toggle('sel', S.tab === 'color' ? S.look.color === 'white' : (S.tab === 'head' ? ['head', 'aura'] : [S.tab]).every((k) => !S.look.acc[k]));
}
const TABS = [['all', 'ぜんぶ'], ['color', 'いろ'], ['head', 'あたま'], ['brow', 'まゆ'], ['eye', 'め'], ['cheek', 'ほっぺ'], ['neck', 'くび'], ['back', 'せなか'], ['hand', 'て']];
function renderCloset() {
  pushWallet();   // 着がえたら財布（サーバー）にも覚える（変わっていなければ何もしない）
  $('tabs').innerHTML = TABS.map(([k, n]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('');
  const all = S.tab === 'all', slots = all ? null : S.tab === 'head' ? ['head', 'aura'] : [S.tab];
  const SO = TABS.map((t) => t[0]);
  const list = ITEMS.filter((i) => (all || slots.includes(i.slot)) && hasItem(i.id)).sort((a, b) => (all ? SO.indexOf(a.slot === 'aura' ? 'head' : a.slot) - SO.indexOf(b.slot === 'aura' ? 'head' : b.slot) : 0) || RORDER.indexOf(a.r) - RORDER.indexOf(b.r));
  const none = all ? false : S.tab === 'color' ? S.look.color === 'white' : slots.every((k) => !S.look.acc[k]);
  const stars = (id) => { const n = starOf(id); return n >= 2 ? `<span class="cst">${'★'.repeat(n)}</span>` : ''; };
  $('cg').innerHTML = (all ? '' : `<button class="ci ${none ? 'sel' : ''}" data-none="1"><span class="none">∅</span><div class="n">${S.tab === 'color' ? 'しろ（もと）' : 'はずす'}</div></button>`)
    + list.map((it) => `<button class="ci ${isWorn(it) ? 'sel' : ''}" data-id="${it.id}">${stars(it.id)}<canvas data-t="${it.id}"></canvas><div class="rr ${it.r}">${it.r}</div><div class="n">${it.name}</div></button>`).join('')
    + (list.length ? '' : '<div class="cg-empty">まだ持っていないよ。ガチャで出るかも！</div>');
  $('cg').querySelectorAll('[data-t]').forEach((cv) => { const it = byId(cv.dataset.t); stillMochi(cv, withItem({ color: 'white', acc: {} }, it), { aR: it.slot === 'hand' ? 0.9 : 0 }); });
}
$('tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { SFX.tap(); S.tab = b.dataset.tab; renderCloset(); } });
$('cg').addEventListener('click', (e) => {
  const b = e.target.closest('.ci'); if (!b) return;
  if (b.dataset.none) { SFX.tap(); if (S.tab === 'color') S.look.color = 'white'; else (S.tab === 'head' ? ['head', 'aura'] : [S.tab]).forEach((k) => delete S.look.acc[k]); markWorn(); return; }
  if (!hasItem(b.dataset.id)) { toast('ガチャで出たら着られるよ'); return; }
  equip(b.dataset.id);
});
