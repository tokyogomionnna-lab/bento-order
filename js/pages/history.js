/**
 * pages/history.js — 履歴（個人別・店舗別・支払・請求）
 */
import { state, shop, member, visibleShops, isAdmin, isAdminDevice, paymentPaid } from '../store.js';
import { write } from '../api.js';
import { esc, todayKey, ymOf, fmtMD, fmtFull, yen, shortName, parseKey, WEEK, monthStart } from '../util.js';
import { icon } from '../icons.js';
import { openSheet, confirmBox, withBusy, retryProgress, showError, toast, alertBox, animate } from '../ui.js';
import { ensureAdmin } from '../guard.js';
import { optTags, calendarHtml, monthSeg, monthKeyOfIdx } from './shared.js';
import { reelSwap, reelHtml, pad2 } from '../reel.js';
import { countTotal } from '../countUp.js';
import { playRank, keepShining } from '../rankFx.js';

let el = null;
let tab = 'personal';
let monthIdx = 1;
let memberId = '';
let storeShopId = '';
let pendingPay = [];   // 支払・請求の未保存の変更
// 次の描画で付けるアニメーション（操作したときだけ）
const fx = { scroll: '', pop: '' };

export const historyPage = {
  id: 'history',
  init(root) {
    el = root;
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
  },
  show() {
    if (!isAdminDevice()) memberId = state.me || '';
    if (tab === 'pay' && !isAdmin()) tab = 'personal';
    render();
  },
  refresh() { render(); }
};

const isPPO = (shopId) => { const s = shop(shopId); return !!(s && s.ppo); };

function render() {
  if (!el || !state.snap) return;
  let h = `<div class="seg">
      <button type="button" class="${tab === 'personal' ? 'on' : ''}" data-act="tab" data-t="personal">${icon('user', 'sm')}個人別</button>
      <button type="button" class="${tab === 'store' ? 'on' : ''}" data-act="tab" data-t="store">${icon('store', 'sm')}店舗別</button>
      ${isAdminDevice() ? `<button type="button" class="${tab === 'pay' ? 'on' : ''}" data-act="tab" data-t="pay">${icon('yen', 'sm')}支払・請求</button>` : ''}
    </div>`;
  if (tab === 'personal') h += renderPersonal();
  else if (tab === 'store') h += renderStore();
  else h += renderPay();
  el.innerHTML = h;
  afterRender();
}

/** 人・お店を選んだとき：画面全体は描き直さない。上の並び（横スクロール）はそのまま残し、選んだ印と下の部分だけ入れ替える */
function renderBelowPicker() {
  if (!el || !state.snap || tab === 'pay') { render(); return; }
  const tmp = document.createElement('div');
  tmp.innerHTML = tab === 'personal' ? renderPersonal() : renderStore();
  const isPicker = (n) => n.classList && (n.classList.contains('pick-row') || n.classList.contains('scroll-x'));
  const olds = [...el.children].slice(1); // 先頭は 個人別・店舗別 のタブ
  const news = [...tmp.children];
  if (olds.length !== news.length || !olds.length || !isPicker(olds[0]) || !isPicker(news[0])) { render(); return; }
  const sel = tab === 'personal' ? memberId : storeShopId;
  olds[0].querySelectorAll('.pill[data-id]').forEach((b) => b.classList.toggle('sel', b.getAttribute('data-id') === sel));
  for (let i = 1; i < olds.length; i++) el.replaceChild(news[i], olds[i]);
  // 選んだ人・お店が端で切れているときだけ、見えるところまで少し寄せる
  const sx = olds[0].classList.contains('scroll-x') ? olds[0] : olds[0].querySelector('.scroll-x');
  const pill = sx && sx.querySelector('.pill.sel');
  if (pill) {
    const a = sx.getBoundingClientRect(), b = pill.getBoundingClientRect();
    const d = b.left < a.left + 8 ? b.left - a.left - 8 : b.right > a.right - 8 ? b.right - a.right + 8 : 0;
    if (Math.abs(d) > 1) sx.scrollBy({ left: d, behavior: 'smooth' });
  }
  afterRender();
}

function afterRender() {
  countTotals();
  updateFaceBtn();
  faceBusy = false;
  // 新しい形：月の文字はスロットのリールのように縦に入れ替わる（次の月＝下から上がる）
  if (prevMonIdx !== null && prevMonIdx !== monthIdx) reelSwap(el.querySelector('.mn-m'), [pad2(monthNoOf(prevMonIdx)), '月'], [pad2(monthNoOf(monthIdx)), '月'], monthIdx > prevMonIdx ? 1 : -1);
  prevMonIdx = monthIdx;
  const rankFace = tab !== 'pay' && el.querySelector('.face.rank .rk-list');
  const nuRank = rankFace && isNewUi();
  if (nuRank && !rankSeen.has(tab)) revealRank(rankFace, 120); // 新しい形：アプリを開いて初回だけ
  else if (nuRank) keepShining(rankFace, 0);
  else if (fx.scroll && rankFace && !nuRank) revealRank(rankFace, 120); // ランキング面で月や人を変えたときは、もう一度下から出す
  else if (fx.scroll) { animate(el.querySelector('.page-scroll'), fx.scroll); animate(el.querySelector('.sum-mini'), 'swap'); }
  if (fx.pop) animate(el.querySelector(fx.pop), 'pop');
  fx.scroll = ''; fx.pop = '';
}

/** 新しい形：大きな合計をカウントアップ（タブごとに、アプリを開いて初回だけ。取消などで変わったら短く。月・人・お店を変えたときは動かさない） */
function countTotals() {
  const num = (n) => Number(String(n.textContent).replace(/[^\d-]/g, '')) || 0;
  const node = tab === 'pay' ? el.querySelector('.pay-total .price') : el.querySelector('.face .sum-mini .price.big');
  if (!node) return;
  const ctx = monthIdx + '|' + (tab === 'personal' ? memberId : tab === 'store' ? storeShopId : '');
  countTotal(node, 'history:' + tab, ctx, num(node));
}

/* ---------- 新しい形（お試し）だけで使う部品。今の形では CSS で隠す ---------- */
let prevMonIdx = null;
function monthNoOf(i) { return parseKey(monthStart(todayKey(), i - 1)).getMonth() + 1; }
/** 「‹ 12月 ›」：前月・今月・翌月の3つの中を矢印で動く（今の形の月の切り替えと同じ data-act="month"） */
function monthNavNew() {
  const t = todayKey();
  const m = parseKey(monthStart(t, monthIdx - 1)).getMonth() + 1;
  const arrow = (i, dir) => i < 0 || i > 2
    ? `<span class="mn-ar off">${icon(dir < 0 ? 'chevronLeft' : 'chevronRight')}</span>`
    : `<button type="button" class="mn-ar" data-act="month" data-i="${i}" aria-label="${dir < 0 ? '前の月' : '次の月'}">${icon(dir < 0 ? 'chevronLeft' : 'chevronRight')}</button>`;
  return `<div class="mnav">${arrow(monthIdx - 1, -1)}<b class="mn-m">${reelHtml([pad2(m), '月'])}</b>${arrow(monthIdx + 1, 1)}</div>`;
}
/** カレンダー／ランキングの切り替え（アイコン2つ） */
function faceSwitchNew() {
  const f = faces[tab === 'store' ? 'store' : 'personal'];
  return `<div class="fsw" data-mv-key="history-fsw-${tab}"><button type="button" class="${f === 'cal' ? 'on' : ''}" data-act="faceTo" data-f="cal" aria-label="カレンダー">${icon('calendar', 'sm')}</button><button type="button" class="${f === 'rank' ? 'on' : ''}" data-act="faceTo" data-f="rank" aria-label="ランキング">${icon('barChart', 'sm')}</button></div>`;
}

/* ---------- 個人別 ---------- */

function renderPersonal() {
  let h = '';
  if (isAdminDevice()) {
    h += `<div class="pick-row"><button type="button" class="list-btn" data-act="memberList">${icon('list', 'sm')}一覧</button>
      <div class="scroll-x tight">${state.members.map((m) => `<button type="button" class="pill ${m.id === memberId ? 'sel' : ''}" data-act="member" data-id="${esc(m.id)}">${esc(shortName(m.name))}</button>`).join('')}</div></div>`;
  }
  // 月の切り替えは店舗別と同じ大きさ・位置。右にランキング⇔カレンダーの切り替え
  h += `<div class="toolbar">${monthSeg('month', monthIdx)}${monthNavNew()}<div class="tb-right">${memberId ? '<button type="button" class="btn sm outline face-btn" data-act="faceBtn"></button>' + faceSwitchNew() : ''}</div></div>`;
  if (!memberId) return h + `<div class="page-scroll"><div class="empty">${icon('user')}名前を選んでください</div></div>`;
  return h + `<div class="face-vp">${faceHtml(faces.personal)}</div>`;
}

/** 個人別の表示中の月の注文 */
function personalData() {
  const m = member(memberId);
  const mk = monthKeyOfIdx(monthIdx);
  const ym = ymOf(mk);
  const list = state.orders.filter((o) => o.memberId === memberId && ymOf(o.date) === ym);
  return { m, mk, ym, list, monthNo: parseKey(mk).getMonth() + 1 };
}

/** 面（カレンダー／ランキング）の中身。横にスライドさせるのは、この中（名前・合計の帯も含む） */
function faceHtml(f) {
  if (tab === 'store') {
    const d = storeData();
    return f === 'rank' ? `<div class="face rank">${storeRankHtml(d)}</div>` : `<div class="face">${storeCalendarHtml(d)}</div>`;
  }
  const d = personalData();
  return f === 'rank' ? `<div class="face rank">${personalRankHtml(d)}</div>` : `<div class="face">${calendarFaceHtml(d)}</div>`;
}

function calendarFaceHtml({ m, mk, ym, list, monthNo }) {
  const total = list.reduce((a, o) => a + o.price, 0);
  const ppo = list.filter((o) => isPPO(o.shopId)).reduce((a, o) => a + o.price, 0);
  const monthly = total - ppo;
  const paid = paymentPaid(ym, '個人', memberId);
  // 合計は2行に詰める（総合計・月払い・都度払い・集金状況）
  let h = `<div class="sum-mini">
      <div class="r1">${icon('user', 'sm')}<b>${esc(shortName(m ? m.name : (list[0] || {}).name || ''))}</b><span class="muted">${monthNo}月 ${list.filter((o) => !o.isNone).length}個</span><span class="grow"></span><span class="muted small">合計</span><b class="price big">${yen(total)}</b></div>
      <div class="r2"><span>${icon('wallet', 'sm')}月払い <b>${yen(monthly)}</b> ${paid ? `<span class="badge ok">${icon('check')}集金済</span>` : '<span class="badge ng">未集金</span>'}</span>
        <span>${icon('yen', 'sm')}都度払い <b>${yen(ppo)}</b> <span class="badge gray">支払済</span></span></div></div>`;
  let body;
  if (!list.length) body = `<div class="empty">${icon('calendar')}この月の注文はありません</div>`;
  else {
    const byDay = {};
    list.forEach((o) => { (byDay[o.date] = byDay[o.date] || []).push(o); });
    body = calendarHtml(mk, (k) => {
      const os = byDay[k];
      if (!os) return {};
      const o = os[0];
      const html = o.isNone ? `<span class="mk ng">${icon('x', 'sm')}</span><span class="cnt">なし</span>`
        : `<span class="shop">${esc(o.shopName)}</span><span class="menu">${esc(o.menu)}</span><span class="yen">${o.price}円</span>${os.length > 1 ? `<span class="multi">${os.length}</span>` : ''}`;
      return { html, act: `data-act="personalDay" data-k="${k}"` };
    });
  }
  return h + `<div class="page-scroll">${body}</div>`;
}

/* ---------- ランキング面（その月のお弁当を全部、多い順。同じ回数は同じ順位） ---------- */
function personalRankHtml({ list, monthNo }) {
  const cnt = {};
  list.forEach((o) => {
    if (o.isNone) return;
    const k = o.shopId + '|' + o.menu;
    (cnt[k] = cnt[k] || { n: 0, menu: o.menu, sub: o.shopName }).n++;
  });
  return rankListHtml(Object.values(cnt), `${monthNo}月に頼んだお弁当`, '個');
}

/** 店舗別：そのお店のその月のお弁当（全員分）。小さい字は注文した人数 */
function storeRankHtml(d) {
  const cnt = {};
  d.list.forEach((o) => {
    if (o.isNone) return;
    const c = (cnt[o.menu] = cnt[o.menu] || { n: 0, menu: o.menu, people: new Set() });
    c.n++; c.people.add(o.memberId);
  });
  const rows = Object.values(cnt).map((c) => ({ n: c.n, menu: c.menu, sub: `${c.people.size}人が注文` }));
  const s = shop(storeShopId);
  return rankListHtml(rows, `${parseKey(d.mk).getMonth() + 1}月の${esc(s ? s.name : '')}の人気`, '個');
}

function rankListHtml(rows, title, unit) {
  rows.sort((a, b) => b.n - a.n);
  if (!rows.length) return `<div class="page-scroll"><div class="empty">${icon('barChart')}この月の注文はありません</div></div>`;
  let rank = 0, prev = -1;
  rows.forEach((r, i) => { if (r.n !== prev) { rank = i + 1; prev = r.n; } r.rank = rank; });
  const max = rows[0].n;
  const sum = rows.reduce((a, r) => a + r.n, 0);
  return `<div class="page-scroll"><div class="rk-head">${icon('barChart', 'sm')}${title}<span>${rows.length}種類・${sum}${unit}</span></div>
    <div class="rk-list">${rows.map((r) => `<div class="rk-row ${r.rank <= 3 ? 'top r' + r.rank : ''}" data-rank="${r.rank}">
      ${r.rank === 1 ? '<span class="rk-shn" aria-hidden="true"></span>' : ''}<span class="no">${r.rank}</span><span class="nm"><b>${esc(r.menu)}</b><small>${esc(r.sub)}</small></span>
      <span class="bar"><i style="width:${Math.max(6, Math.round(r.n / max * 100))}%"></i></span><span class="cnt">${r.n}回</span></div>`).join('')}</div></div>`;
}

/* 新しい形：ランキングはアプリを開いて初回だけ動かす（個人別・店舗別それぞれ）。
   ランキングのところをタップすると、もう一度再生する（再生中のタップは受け付けない） */
const isNewUi = () => document.documentElement.classList.contains('ui-new');
const rankSeen = new Set();
let rankBusyUntil = 0;
/** 新しい形：順位の丸いバッジを下の順位から叩きつけるように置き、お弁当名が遅れて出る。1位は溜めてから出て光が走る（rankFx.js） */
function revealRankNew(listEl, base) {
  rankSeen.add(tab);
  const ms = playRank(listEl, base);
  rankBusyUntil = Date.now() + ms;
  keepShining(listEl, ms);
}

/** 下の順位から順に出す。4位以下はさっと、3位→2位→1位はゆっくり（1位の前は少しためる） */
function revealRank(listEl, base) {
  if (!listEl) return;
  if (isNewUi()) { revealRankNew(listEl, base); return; }
  const rows = [...listEl.querySelectorAll('.rk-row')];
  const low = rows.filter((r) => Number(r.dataset.rank) > 3).reverse();
  const gap = low.length ? Math.min(90, Math.round(900 / low.length)) : 0;
  let t = base;
  low.forEach((r, i) => { r.style.setProperty('--d', (t + i * gap) + 'ms'); });
  t += low.length * gap + (low.length ? 250 : 0);
  [3, 2, 1].forEach((k) => {
    const g = rows.filter((r) => Number(r.dataset.rank) === k);
    if (!g.length) return;
    if (k === 1) t += 300;
    g.forEach((r) => r.style.setProperty('--d', t + 'ms'));
    t += 700;
  });
  listEl.classList.remove('rk-reveal');
  void listEl.offsetWidth;
  listEl.classList.add('rk-reveal');
}

/** カレンダー ⇔ ランキング を横スライドで切り替える。dir='l' は右から入ってくる（左へ流れる）、'r' はその逆 */
const faces = { personal: 'cal', store: 'cal' };
let faceBusy = false;
function switchFace(to, dir) {
  const key = tab === 'store' ? 'store' : 'personal';
  if (to === faces[key] || faceBusy) return;
  dir = dir || (to === 'rank' ? 'l' : 'r');
  faces[key] = to;
  updateFaceBtn();
  const vp = el.querySelector('.face-vp');
  if (!vp) { render(); return; }
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const old = vp.firstElementChild;
  const tmp = document.createElement('div');
  tmp.innerHTML = faceHtml(to);
  const nf = tmp.firstElementChild;
  const play = to === 'rank' && (!isNewUi() || !rankSeen.has(tab));
  if (reduce || !old) {
    vp.innerHTML = ''; vp.appendChild(nf);
    if (play) revealRank(nf.querySelector('.rk-list'), 0);
    else if (to === 'rank' && isNewUi()) keepShining(nf.querySelector('.rk-list'), 0);
    return;
  }
  faceBusy = true;
  vp.appendChild(nf);
  old.classList.add('face-out-' + dir);
  nf.classList.add('face-in-' + dir);
  if (play) revealRank(nf.querySelector('.rk-list'), 280); // 滑り終わる頃から出し始める
  else if (to === 'rank' && isNewUi()) keepShining(nf.querySelector('.rk-list'), 0);
  let finished = false;
  const done = () => { if (finished) return; finished = true; old.remove(); nf.classList.remove('face-in-' + dir); faceBusy = false; };
  nf.addEventListener('animationend', (ev) => { if (ev.target === nf) done(); });
  setTimeout(done, 600); // 念のため
}

/** 切り替えボタン：カレンダーを見ているときは「ランキング」、ランキングのときは「カレンダー」（個人別・店舗別とも） */
function updateFaceBtn() {
  const b = el.querySelector('[data-act="faceBtn"]');
  if (!b) return;
  const rank = faces[tab === 'store' ? 'store' : 'personal'] === 'rank';
  b.innerHTML = icon(rank ? 'calendar' : 'barChart') + `<span>${rank ? 'カレンダー' : 'ランキング'}</span>`;
  el.querySelectorAll('[data-act="faceTo"]').forEach((x) => x.classList.toggle('on', (x.getAttribute('data-f') === 'rank') === rank));
  b.setAttribute('aria-label', rank ? 'カレンダーにする' : 'ランキングにする');
}

/* 面を左右のフリックで切り替える。どちら向きでも入れ替わり、フリックした向きに流れる（画面の端からは拾わない＝スマホの「戻る」操作） */
let fl = null;
function onTouchStart(e) {
  fl = null;
  // 上のタブ・名前やお店の札（横にスクロールする）・入力欄の上では、タブの移動にしない
  if (e.touches.length !== 1 || e.target.closest('.seg, .scroll-x, input, select, textarea, .sheet-backdrop')) return;
  const x = e.touches[0].clientX;
  if (x < 24 || x > window.innerWidth - 24) return;
  fl = { x, y: e.touches[0].clientY, t: Date.now() };
}
function onTouchEnd(e) {
  if (!fl || e.changedTouches.length !== 1) { fl = null; return; }
  const dx = e.changedTouches[0].clientX - fl.x, dy = e.changedTouches[0].clientY - fl.y;
  const quick = Date.now() - fl.t < 700;
  fl = null;
  if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  // 左右に払うと上のタブを移動（個人別 → 店舗別 → 支払・請求 → 個人別 と一周。支払・請求は管理者の端末だけ）
  const tabs = ['personal', 'store'].concat(isAdminDevice() ? ['pay'] : []);
  const i = tabs.indexOf(tab);
  const next = tabs[(i + (dx < 0 ? 1 : -1) + tabs.length) % tabs.length];
  const b = el.querySelector(`#page-history > .seg [data-t="${next}"], .seg [data-act="tab"][data-t="${next}"]`);
  if (b) b.click(); // タブを押したのと同じ（支払・請求の管理者確認・印の動きも同じ）
}

function dayDetails(title, list) {
  const t = todayKey();
  const html = list.map((o) => {
    const canCancel = !state.locked.has(o.date) && (o.date >= t || isAdmin());
    return `<div class="detail-item ${o.isNone ? 'none' : ''}">
        <div class="grow">${o.isNone ? `<div class="m">${icon('ban', 'sm')} 注文なし</div><div class="s">${esc(shortName(o.name))}</div>`
          : `<div class="s">${esc(shortName(o.name))}・${esc(o.shopName)}</div><div class="m">${esc(o.menu)}${optTags(o.options)}</div><div class="price">${yen(o.price)}</div>`}</div>
        ${canCancel ? `<button type="button" class="btn sm outline-danger" data-act="cancel" data-id="${esc(o.id)}">取消</button>` : ''}
      </div>`;
  }).join('');
  const total = list.reduce((a, o) => a + o.price, 0);
  openSheet({
    title,
    html: html + `<div class="total-line" style="font-size:16px">合計 ${list.filter((o) => !o.isNone).length}個 / ${yen(total)}</div>`,
    actions: [{ label: '閉じる', kind: 'ghost', value: true }],
    onAction: (v, btn, handle) => {
      if (v === 'cancel') { handle.close(); cancelOrder(btn.getAttribute('data-id')); return false; }
      return true;
    }
  });
}

async function cancelOrder(orderId) {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) return;
  const isProxy = o.memberId !== state.me;
  const html = (isProxy ? `<div class="banner warn">${icon('alert')}<span>代理取消です。${esc(shortName(o.name))} さんの注文を取り消します。</span></div>` : '') +
    `<div class="confirm-box"><dl><dt>日付</dt><dd>${fmtMD(o.date)}</dd><dt>名前</dt><dd>${esc(o.name)}</dd>${o.isNone ? '<dt>内容</dt><dd>注文なし</dd>' : `<dt>お店</dt><dd>${esc(o.shopName)}</dd><dt>お弁当</dt><dd>${esc(o.menu)}${optTags(o.options)}</dd>`}</dl></div>`;
  if (!await confirmBox('', { title: '取消の確認', html, okLabel: '取り消す', danger: true })) return;
  const r = await withBusy('取消中...', () => write('cancelOrder', { orderId, operatorId: state.me }, { label: '取消', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  toast(r.data.message, 'cancel');
  render();
}

/* ---------- 店舗別 ---------- */

function storeData() {
  const shops = visibleShops();
  if (!storeShopId || !shops.some((s) => s.id === storeShopId)) storeShopId = shops.length ? shops[0].id : '';
  const mk = monthKeyOfIdx(monthIdx);
  const ym = ymOf(mk);
  const list = state.orders.filter((o) => o.shopId === storeShopId && ymOf(o.date) === ym);
  const byDay = {};
  list.forEach((o) => { (byDay[o.date] = byDay[o.date] || []).push(o); });
  return { shops, mk, ym, list, byDay, total: list.reduce((a, o) => a + o.price, 0) };
}

function groupByLabel(list) {
  const g = new Map();
  list.forEach((o) => {
    const key = o.label + '\u0001' + o.price;
    if (!g.has(key)) g.set(key, { menu: o.menu, label: o.label, options: o.options, price: o.price, count: 0 });
    g.get(key).count++;
  });
  return Array.from(g.values());
}

function renderStore() {
  const d = storeData();
  let h = `<div class="scroll-x tight">${d.shops.map((x) => `<button type="button" class="pill ${x.id === storeShopId ? 'sel' : ''}" data-act="storeShop" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>`;
  h += `<div class="toolbar">${monthSeg('month', monthIdx)}${monthNavNew()}
      <div class="tb-right"><button type="button" class="btn sm outline face-btn" data-act="faceBtn"></button>${faceSwitchNew()}
      <button type="button" class="icon-btn boxed" data-act="print" aria-label="印刷" title="印刷">${icon('printer')}</button></div></div>`;
  if (!storeShopId) return h + '<div class="page-scroll"><div class="empty">お店がありません</div></div>';
  return h + `<div class="face-vp">${faceHtml(faces.store)}</div>`;
}

function storeCalendarHtml(d) {
  const s = shop(storeShopId);
  const paid = paymentPaid(d.ym, '店舗', storeShopId);
  const h = `<div class="sum-mini"><div class="r1">${icon('store', 'sm')}<b class="shopname">${esc(s.name)}</b><span class="muted small">${d.list.length}個</span><span class="grow"></span><b class="price big">${yen(d.total)}</b>
      ${paid ? `<span class="badge ok">${icon('check')}支払済</span>` : '<span class="badge ng">未支払</span>'}</div></div>`;
  const body = calendarHtml(d.mk, (k) => {
    const os = d.byDay[k];
    if (!os) return {};
    return { html: `<span class="cnt">${os.length}件</span><span class="yen">${os.reduce((a, o) => a + o.price, 0).toLocaleString()}円</span>`, act: `data-act="storeDay" data-k="${k}"` };
  });
  return h + `<div class="page-scroll">${body}</div>`;
}

function openPrint() {
  const d = storeData();
  if (!storeShopId) { alertBox('お店を選んでください。'); return; }
  const s = shop(storeShopId);
  const dm = parseKey(d.mk);
  const y = dm.getFullYear(), m = dm.getMonth() + 1;
  const days = Object.keys(d.byDay).sort();
  const rows = days.length ? days.map((k) => {
    const os = d.byDay[k];
    const dd = parseKey(k);
    const items = groupByLabel(os).map((g) => `<div class="item-row"><span>${esc(g.label)} (${g.price.toLocaleString()}円)</span><span class="item-qty">× ${g.count}個</span></div>`).join('');
    return `<tr><td class="col-date">${m}月${dd.getDate()}日 (${WEEK[dd.getDay()]})</td><td class="col-items">${items}</td><td class="col-count">${os.length}個</td><td class="col-subtotal">${os.reduce((a, o) => a + o.price, 0).toLocaleString()}円</td></tr>`;
  }).join('') : '<tr><td colspan="4" style="text-align:center;padding:20px;color:#777">注文データがありません</td></tr>';
  const now = new Date();
  const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>${y}年${m}月_${esc(s.name)}_注文集計表</title><style>
  @page { size: A4 portrait; margin: 12mm 15mm; }
  body { font-family: "Hiragino Kaku Gothic ProN", "Meiryo", sans-serif; color: #222; margin: 0; padding: 20px; background: #f0f2f5; }
  .page { max-width: 180mm; margin: 0 auto; background: #fff; padding: 15mm; box-shadow: 0 4px 12px rgba(0,0,0,.1); border-radius: 4px; }
  .bar { max-width: 180mm; margin: 0 auto 15px; display: flex; justify-content: space-between; align-items: center; background: #333; color: #fff; padding: 10px 16px; border-radius: 8px; }
  .bar button { background: #2563c9; color: #fff; border: none; padding: 8px 18px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 14px; }
  .bar button.close { background: #666; margin-left: 8px; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #333; padding-bottom: 8px; margin-bottom: 12px; }
  h1 { font-size: 18pt; margin: 0; }
  .meta { font-size: 9.5pt; color: #444; }
  .sum { display: flex; justify-content: space-between; align-items: center; background: #f8f9fa; border: 1px solid #ccc; padding: 8px 14px; margin-bottom: 12px; border-radius: 4px; }
  .shop { font-size: 13pt; font-weight: bold; } .total { font-size: 12pt; font-weight: bold; } .total span { font-size: 14pt; color: #c00; margin-left: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
  th, td { border: 1px solid #888; padding: 5px 8px; vertical-align: middle; }
  th { background: #e9ecef; }
  .col-date { width: 20%; white-space: nowrap; text-align: center; font-weight: bold; } .col-items { width: 52%; }
  .col-count { width: 12%; text-align: right; white-space: nowrap; } .col-subtotal { width: 16%; text-align: right; font-weight: bold; white-space: nowrap; }
  .item-row { display: flex; justify-content: space-between; line-height: 1.35; } .item-qty { font-weight: bold; margin-left: 10px; white-space: nowrap; }
  tfoot td { background: #f8f9fa; font-weight: bold; font-size: 10.5pt; }
  @media print { body { background: #fff; padding: 0; } .page { max-width: 100%; margin: 0; padding: 0; box-shadow: none; } .bar { display: none; } tr { page-break-inside: avoid; } }
  </style></head><body>
  <div class="bar"><span>A4縦サイズに合わせてレイアウトされています</span><div><button onclick="window.print()">印刷 / PDF保存</button><button class="close" onclick="window.close()">閉じる</button></div></div>
  <div class="page"><div class="head"><h1>${y}年 ${m}月度 店舗別注文集計表</h1><div class="meta">発行日: ${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}</div></div>
  <div class="sum"><div class="shop">${esc(s.name)} <span style="font-size:9.5pt;font-weight:normal;color:#555;margin-left:8px">(TEL: ${esc(s.phone || '未登録')})</span></div>
  <div class="total">月間合計: ${d.list.length}個 / <span>${d.total.toLocaleString()}円</span></div></div>
  <table><thead><tr><th class="col-date">日付</th><th class="col-items">注文内訳（お弁当名・単価・数量）</th><th class="col-count">日計個数</th><th class="col-subtotal">日計金額</th></tr></thead>
  <tbody>${rows}</tbody><tfoot><tr><td colspan="2" style="text-align:right">${m}月度 総合計</td><td class="col-count">${d.list.length}個</td><td class="col-subtotal" style="color:#c00">${d.total.toLocaleString()}円</td></tr></tfoot></table></div></body></html>`;
  const w = window.open('', '_blank');
  if (!w) { alertBox('ポップアップがブロックされました。ブラウザの設定でポップアップを許可してください。'); return; }
  w.document.open(); w.document.write(html); w.document.close();
}

/* ---------- 支払・請求（管理者） ---------- */

function staged(ym, type, id) {
  const p = pendingPay.find((x) => x.ym === ym && x.type === type && x.targetId === id);
  return p ? p.paid : paymentPaid(ym, type, id);
}

function renderPay() {
  const mk = monthKeyOfIdx(monthIdx);
  const ym = ymOf(mk);
  const monthNo = parseKey(mk).getMonth() + 1;
  const list = state.orders.filter((o) => ymOf(o.date) === ym && !o.isNone && !isPPO(o.shopId));
  const mem = new Map(), shp = new Map();
  list.forEach((o) => {
    const m = mem.get(o.memberId) || { name: (member(o.memberId) || {}).name || o.name, total: 0 };
    m.total += o.price; mem.set(o.memberId, m);
    const s = shp.get(o.shopId) || { name: (shop(o.shopId) || {}).name || o.shopName, total: 0 };
    s.total += o.price; shp.set(o.shopId, s);
  });
  const row = (type, id, v, label) => `<li><span class="nm">${esc(v.name)}</span><span class="price">${yen(v.total)}</span>
      <label class="pay-check"><input type="checkbox" data-pay="${type}" data-id="${esc(id)}" data-name="${esc(v.name)}" ${staged(ym, type, id) ? 'checked' : ''}>${label}</label></li>`;
  const sortByName = (a, b) => a[1].name.localeCompare(b[1].name, 'ja');
  const total = list.reduce((a, o) => a + o.price, 0);
  // 月の切り替えを3/4ほどにして左に寄せ、右にその月の合計（下の一覧と同じく都度払いは除く）
  let h = `<div class="pay-top">${monthSeg('month', monthIdx)}${monthNavNew()}<div class="pay-total"><small>${monthNo}月の合計</small><b class="price">${yen(total)}</b></div></div>`;
  h += '<div class="page-scroll">';
  h += `<div class="card"><div class="card-title">${icon('users')}メンバー集金一覧（${monthNo}月）<span class="right badge gray">都度払い除外</span></div>
      ${mem.size ? `<ul class="list">${Array.from(mem.entries()).sort(sortByName).map(([id, v]) => row('個人', id, v, '集金済')).join('')}</ul>` : '<div class="empty">データなし</div>'}</div>`;
  h += `<div class="card"><div class="card-title">${icon('store')}店舗支払一覧（${monthNo}月）<span class="right badge gray">都度払い除外</span></div>
      ${shp.size ? `<ul class="list">${Array.from(shp.entries()).sort(sortByName).map(([id, v]) => row('店舗', id, v, '支払済')).join('')}</ul>` : '<div class="empty">データなし</div>'}</div>`;
  h += '</div>';
  if (pendingPay.length) h += `<div class="page-foot"><button type="button" class="btn ok block xl" data-act="savePay">${icon('save', 'lg')}変更を保存する（${pendingPay.length}件）</button></div>`;
  return h;
}

async function savePay() {
  if (!pendingPay.length) return;
  if (!await ensureAdmin()) return;
  const r = await withBusy('保存中...', () => write('savePayments', { changes: pendingPay }, { label: '支払保存', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  pendingPay = [];
  toast(r.data.message, 'ok');
  render();
}

/* ---------- 操作 ---------- */

function onChange(ev) {
  const t = ev.target;
  if (!t.hasAttribute('data-pay')) return;
  const ym = ymOf(monthKeyOfIdx(monthIdx));
  const type = t.getAttribute('data-pay'), id = t.getAttribute('data-id');
  const orig = paymentPaid(ym, type, id);
  pendingPay = pendingPay.filter((x) => !(x.ym === ym && x.type === type && x.targetId === id));
  if (t.checked !== orig) pendingPay.push({ ym, type, targetId: id, targetName: t.getAttribute('data-name'), paid: t.checked });
  const sc = el.querySelector('.page-scroll');
  const top = sc ? sc.scrollTop : 0;
  render();
  const sc2 = el.querySelector('.page-scroll');
  if (sc2) sc2.scrollTop = top;
  animate(el.querySelector(`[data-pay="${type}"][data-id="${id}"]`), 'pop');
  const foot = el.querySelector('.page-foot');
  if (foot && pendingPay.length === 1 && t.checked !== orig) animate(foot, 'card-in');
}

function onClick(ev) {
  const a = ev.target.closest('[data-act]');
  // 新しい形：ランキングのところをタップすると、もう一度再生（再生中は受け付けない）
  if (!a && isNewUi()) {
    const face = ev.target.closest('.face.rank');
    const list = face && face.querySelector('.rk-list');
    if (list && Date.now() >= rankBusyUntil && !faceBusy) revealRankNew(list, 0);
    return;
  }
  if (!a || a.disabled) return;
  const act = a.getAttribute('data-act');
  if (act === 'tab') {
    const t = a.getAttribute('data-t');
    if (t === 'pay' && !isAdmin()) { ensureAdmin().then((ok) => { if (ok) { tab = 'pay'; fx.scroll = 'swap'; render(); } }); return; }
    if (t !== tab) fx.scroll = 'swap';
    tab = t; render();
  } else if (act === 'month') {
    const i = Number(a.getAttribute('data-i'));
    if (i !== monthIdx) fx.scroll = i > monthIdx ? 'slide-r' : 'slide-l';
    monthIdx = i; render();
  }
  else if (act === 'member') { memberId = a.getAttribute('data-id'); fx.scroll = 'swap'; fx.pop = `.pill[data-id="${memberId}"]`; renderBelowPicker(); }
  else if (act === 'memberList') memberListSheet();
  else if (act === 'personalDay') {
    const k = a.getAttribute('data-k');
    dayDetails(fmtFull(k) + ' の注文', state.orders.filter((o) => o.memberId === memberId && o.date === k));
  } else if (act === 'storeShop') { storeShopId = a.getAttribute('data-id'); fx.scroll = 'swap'; fx.pop = `.pill[data-id="${storeShopId}"]`; renderBelowPicker(); }
  else if (act === 'faceTo') switchFace(a.getAttribute('data-f'));
  else if (act === 'faceBtn') { const k = tab === 'store' ? 'store' : 'personal'; switchFace(faces[k] === 'cal' ? 'rank' : 'cal'); }
  else if (act === 'storeDay') {
    const k = a.getAttribute('data-k');
    const s = shop(storeShopId);
    dayDetails(fmtFull(k) + '　' + (s ? s.name : ''), state.orders.filter((o) => o.shopId === storeShopId && o.date === k));
  } else if (act === 'print') openPrint();
  else if (act === 'savePay') savePay();
}

/** 管理者：メンバーを一覧から選ぶ（人数が多いと横に並んだ名前を探しにくいため） */
function memberListSheet() {
  // 表示中の月に注文がある人は緑にする
  const ym = ymOf(monthKeyOfIdx(monthIdx));
  const has = new Set(state.orders.filter((o) => !o.isNone && ymOf(o.date) === ym).map((o) => o.memberId));
  const html = `<p class="small muted center" style="margin-top:0">履歴を見る人をタップしてください（色が付いているのは、この月に注文がある人）</p><div class="member-pick">${state.members.map((m) =>
    `<button type="button" class="pick ${has.has(m.id) ? 'st-ok' : ''} ${m.id === memberId ? 'sel' : ''}" data-act="pick" data-id="${esc(m.id)}">${esc(shortName(m.name))}</button>`).join('')}</div>`;
  openSheet({
    title: 'だれの履歴？',
    html,
    onAction: (v, btn, h) => {
      if (v !== 'pick') return false;
      memberId = btn.getAttribute('data-id');
      fx.scroll = 'swap';
      fx.pop = `.pill[data-id="${memberId}"]`;
      h.close();
      renderBelowPicker(); // 選んだ名前が横の並びの中で見えるところまで寄せる
      return false;
    }
  });
}
