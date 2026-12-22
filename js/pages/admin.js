/**
 * pages/admin.js — 設定（管理者）: お知らせ / 情報修正 / システム
 */
import { state, shop, menusOf, setAuth, isAdminDevice, uiPref, setUiPref } from '../store.js';
import { write, read } from '../api.js';
import { MOCHI_API_URL } from '../config.js';
import { esc, todayKey, WEEK, noticeLabel, noticeMatchesDate, fmtMD, shortName, yen } from '../util.js';
import { icon } from '../icons.js';
import { confirmBox, alertBox, withBusy, retryProgress, showError, toast, animate } from '../ui.js';
import { onSwipe } from '../swipe.js';
import { openColorPicker } from '../colorPicker.js';
import { loadCustomSlots, saveCustomSlot, customSlotOf, fourColorsOf, buildCustomTheme, themeList, setTheme, themeOf, currentThemeId, DEFAULT_THEME, CUSTOM_SLOTS } from '../themes.js';
import { ensureAdmin } from '../guard.js';
import { migrateCardHtml, migrateInput, migrateAct } from './migrate.js';
import { mochiDragCardHtml, bindMochiDrag, resetMochiDrag, mochiDragValue, endMochiDrag } from './mochiDrag.js';
import { previewMochiLine } from '../mochi.js';
import { chatLines, sceneLines, sceneLine, defaultLine, SCENES, POSE_NAMES, LINE_LEN } from '../mochiLines.js';
import { fadeSettings, saveFadeSettings, fadeUpList, FADE_DEFAULT } from '../fadeUp.js';
import { rankSettings, saveRankSettings, playRank, keepShining, RANK_DEFAULT, RANK_PATTERNS } from '../rankFx.js';

let el = null;
let tab = 'notice';
let lockTimer = null;
let holdingLock = false;
let announceDraft = null;   // 入力中のお知らせ（null のときは保存済みの値を表示）
let annImpDraft = null;     // 同じく「重要」のスイッチ
let lineDraft = null;
let menuShopId = '';
const nf = blankNotice();
const mf = { id: '', name: '', hidden: false };
const sf = { id: '', name: '', phone: '', noFried: false, ppo: false, hidden: false, riceDays: [] };
const lf = blankLine();     // もっちーのせりふ
const nmf = { id: '', name: '', price: '', riceBase: '' };

/* 修正・追加の入力欄は、押した行のすぐ下（修正）か、「＋追加」のすぐ下（追加）に開く。同時に開くのは1つだけ */
let adding = ''; // 'notice' | 'member' | 'shop' | 'menu' | 'line'
/* 修正（えんぴつ）・「＋追加」を押したときのスクロール位置。保存・やめるのあとは、この位置に戻す
   （入力欄を開いている間は一覧の枠を広げているので、閉じると画面が短くなり、位置がずれて見えるため）。
   入力欄を開いたまま別の行の修正を押したときは、最初に押したときの位置のまま */
let formOrigin = null;
function rememberOrigin() {
  if (formOrigin || !el) return;
  const lists = {};
  el.querySelectorAll('.admin-list[id]').forEach((l) => { lists[l.id] = l.scrollTop; });
  formOrigin = { st: el.scrollTop, wy: window.scrollY, lists };
}
function renderBack() {
  const o = formOrigin;
  formOrigin = null;
  render();
  if (!o) return;
  el.querySelectorAll('.admin-list[id]').forEach((l) => { if (o.lists[l.id] != null) l.scrollTop = o.lists[l.id]; });
  el.scrollTop = o.st;
  window.scrollTo(0, o.wy);
}
function closeForms() {
  Object.assign(nf, blankNotice());
  Object.assign(mf, { id: '', name: '', hidden: false });
  Object.assign(sf, { id: '', name: '', phone: '', noFried: false, ppo: false, hidden: false, riceDays: [] });
  Object.assign(nmf, { id: '', name: '', price: '', riceBase: '' });
  Object.assign(lf, blankLine());
  adding = '';
}
const editLi = (form) => `<li class="edit-li">${form}</li>`;
const addSlot = (kind, label, form) => adding === kind
  ? `<div class="add-slot">${form}</div>`
  : `<button type="button" class="btn outline block add-btn" data-act="openAdd" data-k="${kind}">${icon('plus', 'sm')}${label}</button>`;
/** 開いた入力欄の見出し（修正中・追加） */
const formHead = (editing, what) => `<div class="editing-banner ${editing ? '' : 'add'}">${icon(editing ? 'edit' : 'plus', 'sm')}${editing ? `${what}を修正中です` : `${what}を追加`}</div>`;

function blankNotice() { return { id: '', type: 'weekly', days: [], monthly: '', specific: '', start: '', end: '', shopId: '', text: '', imp: false }; }
function blankLine() { return { id: '', scene: 'chat', text: '', pose: 'happy', type: '', days: [], monthly: '', specific: '', start: '', end: '' }; }

/** 一覧の「修正」ボタン。その行の入力欄を開いている間は「✕」に変わり、押すと保存せずに閉じる（入力欄の「やめる」と同じ） */
const editBtn = (k, id, open) => `<button type="button" class="btn sm outline ${open ? 'closing' : ''}" data-act="${k}${open ? 'Cancel' : 'Edit'}" data-id="${esc(id)}" data-ed="${k}:${esc(id)}" aria-label="${open ? '修正をやめる' : '修正'}"><span class="nb-ic">${icon(open ? 'x' : 'edit', 'sm')}</span><span class="nb-t">${open ? 'やめる' : '修正'}</span></button>`;

export const adminPage = {
  id: 'admin',
  init(root) {
    el = root;
    el.addEventListener('click', onClick);
    el.addEventListener('input', onInput);
    onSwipe(el, { end: (dir) => { if (dir) swipeTab(dir); } });
    el.addEventListener('change', onInput);
    bindMochiDrag(el);
  },
  async show() {
    if (!await ensureAdmin()) return false;
    await switchTab(tab === 'notice' ? 'notice' : tab, true);
    return true;
  },
  hide() { releaseLock(); endMochiDrag(); },
  refresh() { refreshLists(); },
  /** 画面を離れたとき（安全のため情報修正・システムは抜ける）。抜けた場合 true */
  autoLogout() {
    const wasEditing = tab === 'edit' || tab === 'system';
    releaseLock();
    if (wasEditing) tab = 'notice';
    return wasEditing;
  }
};

/* ---------- 情報修正の排他ロック ---------- */

async function acquireLock() {
  try {
    const d = await read('editLock', { mode: 'acquire' });
    if (!d.acquired) return false;
    holdingLock = true;
    clearInterval(lockTimer);
    lockTimer = setInterval(() => { read('editLock', { mode: 'acquire' }, { noSync: true }).catch(() => {}); }, 15000); // 15秒ごとの合図では取り直さない
    return true;
  } catch (e) {
    await showError(e);
    return false;
  }
}

function releaseLock() {
  clearInterval(lockTimer);
  lockTimer = null;
  if (holdingLock) { holdingLock = false; read('editLock', { mode: 'release' }).catch(() => {}); }
}

async function switchTab(t, force) {
  if (t === tab && !force) return;
  if (t === 'ui' || t === 'mochi') { if (!await ensureAdmin()) return; releaseLock(); }
  else if (t === 'edit' || t === 'system') {
    if (!await ensureAdmin()) return;
    if (!holdingLock) {
      const r = await withBusy('入室状況を確認中...', () => acquireLock());
      if (!r.data) { if (!r.err) await alertBox('現在、他の管理者が情報修正を行っています。しばらくしてからお試しください。', { icon: 'lock' }); tab = 'notice'; render(); return; }
    }
  } else releaseLock();
  const changed = t !== tab;
  tab = t;
  render();
  if (changed) Array.from(el.children).slice(1).forEach((c) => animate(c, 'swap'));
}

/* ---------- 描画 ---------- */

function render() {
  if (!el || !state.snap) return;
  let h = `<div class="sticky-tabs"><div class="seg five">
      <button type="button" class="${tab === 'notice' ? 'on' : ''}" data-act="tab" data-t="notice">${icon('megaphone', 'sm')}お知らせ</button>
      <button type="button" class="${tab === 'edit' ? 'on' : ''}" data-act="tab" data-t="edit">${icon('edit', 'sm')}情報修正</button>
      <button type="button" class="${tab === 'system' ? 'on' : ''}" data-act="tab" data-t="system">${icon('sliders', 'sm')}システム</button>
      <button type="button" class="${tab === 'ui' ? 'on' : ''}" data-act="tab" data-t="ui">${icon('sparkle', 'sm')}UI</button>
      <button type="button" class="${tab === 'mochi' ? 'on' : ''}" data-act="tab" data-t="mochi">${icon('mochi', 'sm')}もっちー</button>
    </div></div>`;
  if (tab === 'notice') h += renderNoticeTab();
  else if (tab === 'edit') h += renderEditTab();
  else if (tab === 'ui') h += renderUiTab();
  else if (tab === 'mochi') h += renderMochiTab();
  else h += renderSystemTab();
  el.innerHTML = h;
  pinSubTabs();
  const rl = el.querySelector('.rk-tune .rk-prev .rk-list');
  if (rl) keepShining(rl, 0); // ランキングの出方の見本：1位の光は表示中ずっと一定の間隔で走る
  refreshLists();
}

/** 中のタブ（メンバー・お店・メニュー など）は、上のタブのすぐ下に固定する。
 *  ほかの画面から戻るときは、画面が出る前に描くので高さがまだ 0。出たとき・幅が変わったときに測り直す（0 のままだと固定がはずれる） */
let stkObs = null;
function pinSubTabs() {
  const st = el.querySelector('.sticky-tabs');
  const set = () => { if (st.offsetHeight) el.style.setProperty('--stk-h', st.offsetHeight + 'px'); };
  if (stkObs) stkObs.disconnect();
  set();
  if (window.ResizeObserver) { stkObs = new ResizeObserver(set); stkObs.observe(st); }
}

/** 左右に払うと上のタブを移動（お知らせ → 情報修正 → システム → UI → もっちー → お知らせ と一周）。タブを押したのと同じ扱い */
const TAB_ORDER = ['notice', 'edit', 'system', 'ui', 'mochi'];
function swipeTab(dir) {
  if (!el || el.querySelector('.fade-tune.editing input[type="range"]:active')) return; // カード・ランキングの出方のバーを動かしている途中
  const i = TAB_ORDER.indexOf(tab);
  const next = TAB_ORDER[(i + (dir < 0 ? 1 : -1) + TAB_ORDER.length) % TAB_ORDER.length];
  const b = el.querySelector(`.sticky-tabs [data-act="tab"][data-t="${next}"]`);
  if (b) b.click();
}

/** 今開いている修正欄の行の、修正ボタン（描き直しの前後で同じ場所に置いておく目印） */
function openAnchor() {
  const q = (k, id) => id ? `[data-ed="${k}:${CSS.escape(id)}"]` : '';
  return q('n', nf.id) || q('m', mf.id) || q('s', sf.id) || q('nm', nmf.id) || q('l', lf.id) || '';
}
function scrollPage(d) {
  const own = getComputedStyle(el).overflowY;
  if ((own === 'auto' || own === 'scroll') && el.scrollHeight > el.clientHeight) el.scrollTop += d;
  else window.scrollBy(0, d);
}
/** 描き直しても、スクロールの位置はそのまま（iPhone で一瞬上に戻ってからスクロールし始めないように）。
 *  anchor（CSS セレクター）があれば、その要素が画面の同じ位置に残るように合わせる（一覧の枠が広がっても、押した行が動かない） */
function renderKeep(anchor) {
  const st = el ? el.scrollTop : 0, wy = window.scrollY;
  const lists = {};
  el.querySelectorAll('.admin-list[id]').forEach((l) => { lists[l.id] = l.scrollTop; });
  const b0 = anchor ? el.querySelector(anchor) : null;
  const y0 = b0 ? b0.getBoundingClientRect().top : null;
  render();
  if (el.scrollTop !== st) el.scrollTop = st;
  if (window.scrollY !== wy) window.scrollTo(0, wy);
  el.querySelectorAll('.admin-list[id]').forEach((l) => { if (lists[l.id]) l.scrollTop = lists[l.id]; });
  const b1 = anchor ? el.querySelector(anchor) : null;
  if (!b1 || y0 === null) return;
  let d = b1.getBoundingClientRect().top - y0;
  const list = b1.closest('.admin-list');
  if (list && Math.abs(d) > 1 && list.scrollHeight > list.clientHeight + 1) { list.scrollTop += d; d = b1.getBoundingClientRect().top - y0; }
  if (Math.abs(d) > 1) scrollPage(d);
}

/** 修正（えんぴつ）を押したら、修正する項目がぜんぶ画面に入るように自動でスクロールする。
 *  入りきらないほど長いときは、上のタブのすぐ下に項目の頭をそろえる */
function revealEditForm() {
  const form = el && el.querySelector('.iform');
  if (!form) return;
  requestAnimationFrame(() => {
    const own = getComputedStyle(el).overflowY;
    const box = (own === 'auto' || own === 'scroll') && el.scrollHeight > el.clientHeight ? el : null;
    const br = box ? box.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    let top = br.top, bottom = br.bottom;
    el.querySelectorAll('.sticky-tabs, .edit-sub').forEach((x) => {
      const p = getComputedStyle(x).position;
      if (p === 'sticky' || p === 'fixed') top = Math.max(top, x.getBoundingClientRect().bottom);
    });
    const nav = document.querySelector('.bottom-nav');
    if (nav) { const nr = nav.getBoundingClientRect(); if (nr.height && nr.top < bottom) bottom = nr.top; }
    const r = form.getBoundingClientRect();
    const pad = 12, padB = 44; // 下はスクロール案内（↓とぼかし）の分も空ける
    let d = 0;
    if (r.height > bottom - top - pad - padB || r.top < top + pad) d = r.top - top - pad;
    else if (r.bottom > bottom - padB) d = r.bottom - bottom + padB;
    if (Math.abs(d) < 2) return;
    if (box) box.scrollBy({ top: d, behavior: 'smooth' });
    else window.scrollBy({ top: d, behavior: 'smooth' });
  });
}

function refreshLists() {
  if (!el || !state.snap) return;
  // 入力欄が開いている一覧は書き換えない（入力中の文字が消えないように）
  const set = (id, html) => { const x = el.querySelector('#' + id); if (x && !x.querySelector('.edit-li')) x.innerHTML = html; };
  if (tab === 'notice') {
    set('admNoticeList', noticeListHtml());
    const sel = el.querySelector('#nfShop');
    if (sel) sel.innerHTML = shopOptions(nf.shopId);
    if (announceDraft === null) { const ta = el.querySelector('#annText'); if (ta) ta.value = state.settings.announcement || ''; }
    if (annImpDraft === null) { const c = el.querySelector('#annImp'); if (c) c.checked = !!state.settings.announceImportant; }
  } else if (tab === 'edit') {
    set('admMemberList', memberListHtml());
    set('admShopList', shopListHtml());
    set('admMenuShops', menuShopPills());
    set('admMenuList', menuListHtml());
  } else if (tab === 'system') {
    const m = el.querySelector('#sysMaint'); if (m) m.checked = state.settings.maintenance;
    if (lineDraft === null) { const l = el.querySelector('#lineText'); if (l) l.value = state.settings.lineHeader || ''; }
  } else if (tab === 'mochi') {
    set('admMochiOpts', mochiOptsHtml());      // 切り替えた結果を、選択の枠に出す
    set('admRoomOpts', roomOptsHtml());
    set('admResetInfo', resetInfo());
    set('admLineChat', chatListHtml());
    set('admLineScene', sceneListHtml());
  }
}

/* お知らせ */

function shopOptions(selected) {
  return `<option value="">（休み設定なし・お知らせのみ）</option>` + state.shops.map((s) =>
    `<option value="${esc(s.id)}" ${s.id === selected ? 'selected' : ''}>${esc(s.name)} を休みにする</option>`).join('');
}

function noticeListHtml() {
  if (!state.notices.length) return '<li><span class="faint">なし</span></li>';
  return state.notices.map((n) => {
    const s = n.shopId ? shop(n.shopId) : null;
    const ed = nf.id === n.id;
    return `<li class="${ed ? 'editing' : ''}"><div class="grow"><span class="tag-mini blue">${esc(noticeLabel(n))}</span>${n.imp ? '<span class="tag-mini hol">重要</span>' : ''}${n.shopId ? `<span class="tag-mini hol">${esc(s ? s.name : '削除された店')} 休</span>` : ''}
        <div style="font-weight:700;margin-top:3px" class="pre">${esc(n.text)}</div></div>
        <div class="acts">${editBtn('n', n.id, nf.id === n.id)}
        <button type="button" class="btn sm outline-danger" data-act="nDel" data-id="${esc(n.id)}" aria-label="削除"><span class="nb-ic">${icon('trash', 'sm')}</span><span class="nb-t">削除</span></button></div></li>${ed ? editLi(noticeForm()) : ''}`;
  }).join('');
}

/** 「重要」のスイッチ：アプリを開いたときに、もっちーがその内容を話す */
const impSwitch = (f, on, attr) => `<label class="toggle-row warm"><input type="checkbox" data-f="${f}" ${attr || ''} ${on ? 'checked' : ''}><span>${icon('mochi')} 重要<small class="muted" style="display:block;font-weight:500">アプリを開いたときに、もっちーが知らせます</small></span></label>`;
/** いつ（毎週・毎月・特定日・期間）の入力欄。p は data-f の頭の文字（n：スケジュール、l：せりふ） */
function whenFields(f, p) {
  if (f.type === 'weekly') return `<div class="wd-group">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label><input type="checkbox" data-f="${p}Day" value="${d}" ${f.days.includes(String(d)) ? 'checked' : ''}>${WEEK[d]}</label>`).join('')}</div>`;
  if (f.type === 'monthly') return `<div class="field"><input type="text" data-f="${p}Monthly" value="${esc(f.monthly)}" placeholder="例: 1, 15, -1"><div class="small muted">-1 で末日、-2 で末日の前日</div></div>`;
  if (f.type === 'specific') return `<input type="date" data-f="${p}Specific" value="${esc(f.specific)}">`;
  if (f.type === 'period') return `<div class="row"><input type="date" data-f="${p}Start" value="${esc(f.start)}"><span>〜</span><input type="date" data-f="${p}End" value="${esc(f.end)}"></div>`;
  return '';
}
function whenValues(f) {
  if (f.type === 'weekly') return { v1: f.days.join(',') };
  if (f.type === 'monthly') return { v1: f.monthly };
  if (f.type === 'specific') return { v1: f.specific };
  if (f.type === 'period') return { v1: f.start, v2: f.end };
  return {};
}
function whenFrom(n) {
  if (n.type === 'weekly') return { days: String(n.v1).split(',').filter(Boolean) };
  if (n.type === 'monthly') return { monthly: n.v1 };
  if (n.type === 'specific') return { specific: n.v1 };
  if (n.type === 'period') return { start: n.v1, end: n.v2 };
  return {};
}

function renderNoticeTab() {
  return `<div class="card"><div class="card-title">${icon('megaphone')}トップのお知らせ</div>
      <div class="form"><textarea id="annText" rows="3" data-f="announce">${esc(announceDraft !== null ? announceDraft : state.settings.announcement)}</textarea>
      ${impSwitch('annImp', annImpDraft !== null ? annImpDraft : !!state.settings.announceImportant, 'id="annImp"')}
      <button type="button" class="btn ok" data-act="saveAnnounce">${icon('save')}更新する</button></div></div>
    <div class="card"><div class="card-title">${icon('calendar')}スケジュール（定期のお知らせ・店の休み）</div>
      ${addSlot('notice', 'スケジュールを追加', noticeForm())}
      <ul class="list admin-list" id="admNoticeList"></ul>
    </div>`;
}

function noticeForm() {
  const types = [['weekly', '毎週'], ['monthly', '毎月'], ['specific', '特定日'], ['period', '期間']];
  return `<div class="form iform">
        ${formHead(!!nf.id, 'スケジュール')}
        <div class="seg sm" style="margin:0">${types.map(([v, l]) => `<button type="button" class="${nf.type === v ? 'on' : ''}" data-act="nType" data-v="${v}">${l}</button>`).join('')}</div>
        ${whenFields(nf, 'n')}
        <div class="field"><label>店の休み設定（任意）</label><select id="nfShop" data-f="nShop">${shopOptions(nf.shopId)}</select>
          <div class="small muted">店を選ぶと、該当日はその店の注文が止まります</div></div>
        <textarea rows="2" data-f="nText" placeholder="メッセージ（店の休み設定があれば空欄でも自動で入ります）">${esc(nf.text)}</textarea>
        ${impSwitch('nImp', nf.imp)}
        <div class="row"><button type="button" class="btn ok grow" data-act="nSave">${icon(nf.id ? 'save' : 'plus')}${nf.id ? '更新する' : '追加する'}</button>
          <button type="button" class="btn ghost" data-act="nCancel">やめる</button></div>
      </div>`;
}

/* 情報修正 */

function memberListHtml() {
  return state.members.map((m) => `<li class="${mf.id === m.id ? 'editing' : ''}"><span class="nm">${esc(m.name)}${m.hidden ? '<span class="tag-mini gray">非表示</span>' : ''}</span>
      <div class="acts">${editBtn('m', m.id, mf.id === m.id)}
      <button type="button" class="btn sm outline-danger" data-act="mDel" data-id="${esc(m.id)}" aria-label="削除"><span class="nb-ic">${icon('trash', 'sm')}</span><span class="nb-t">削除</span></button></div></li>${mf.id === m.id ? editLi(memberForm()) : ''}`).join('') || '<li class="faint">なし</li>';
}

function shopListHtml() {
  return state.shops.map((s) => `<li class="${sf.id === s.id ? 'editing' : ''}"><span class="nm">${esc(s.name)} <span class="meta">${esc(s.phone)}</span><br>
      ${s.noFried ? '<span class="tag-mini fry">揚げ物抜きOK</span>' : ''}${s.ppo ? '<span class="tag-mini ppo">都度払い</span>' : ''}${s.riceDays.length ? `<span class="tag-mini rice">ご飯変更 ${s.riceDays.map((d) => WEEK[Number(d)]).join('・')}</span>` : ''}${s.hidden ? '<span class="tag-mini gray">非表示</span>' : ''}</span>
      <div class="acts">${editBtn('s', s.id, sf.id === s.id)}
      <button type="button" class="btn sm outline-danger" data-act="sDel" data-id="${esc(s.id)}" aria-label="削除"><span class="nb-ic">${icon('trash', 'sm')}</span><span class="nb-t">削除</span></button></div></li>${sf.id === s.id ? editLi(shopForm()) : ''}`).join('') || '<li class="faint">なし</li>';
}

function menuShopPills() {
  if (!menuShopId || !shop(menuShopId)) menuShopId = state.shops.length ? state.shops[0].id : '';
  return state.shops.map((s) => `<button type="button" class="pill ${s.id === menuShopId ? 'sel' : ''}" data-act="menuShop" data-id="${esc(s.id)}">${esc(s.name)}${s.hidden ? '（非）' : ''}</button>`).join('');
}

function menuListHtml() {
  if (!menuShopId) return '<li class="faint">先にお店を登録してください</li>';
  return menusOf(menuShopId).map((m) => `<li class="${nmf.id === m.id ? 'editing' : ''}"><span class="nm">${esc(m.name)} <span class="price">${yen(m.price)}</span>${m.riceBase ? `<span class="tag-mini rice">基本:${esc(m.riceBase)}</span>` : ''}</span>
      <div class="acts">${editBtn('nm', m.id, nmf.id === m.id)}
      <button type="button" class="btn sm outline-danger" data-act="nmDel" data-id="${esc(m.id)}" aria-label="削除"><span class="nb-ic">${icon('trash', 'sm')}</span><span class="nb-t">削除</span></button></div></li>${nmf.id === m.id ? editLi(menuForm()) : ''}`).join('') || '<li class="faint">メニューなし</li>';
}

/* 情報修正の中のタブ（メンバー／お店／メニュー）。最後に開いていたタブを端末ごとに覚える */
function editSub() {
  const v = uiPref('adminEditTab', 'member');
  return ['member', 'shop', 'menu'].includes(v) ? v : 'member';
}

function renderEditTab() {
  const sub = editSub();
  const tabs = `<div class="seg sm edit-sub">
      <button type="button" class="${sub === 'member' ? 'on' : ''}" data-act="etab" data-t="member">${icon('users', 'sm')}メンバー</button>
      <button type="button" class="${sub === 'shop' ? 'on' : ''}" data-act="etab" data-t="shop">${icon('store', 'sm')}お店</button>
      <button type="button" class="${sub === 'menu' ? 'on' : ''}" data-act="etab" data-t="menu">${icon('bento', 'sm')}メニュー</button></div>`;
  const parts = editCards();
  return tabs + `<div class="edit-body">${parts[sub]}</div>`;
}

function memberForm() {
  return `<div class="form iform">${formHead(!!mf.id, 'メンバー')}
        <input type="text" data-f="mName" value="${esc(mf.name)}" placeholder="名前（例: 山田 太郎）">
        <label class="toggle-row warm"><input type="checkbox" data-f="mHidden" ${mf.hidden ? 'checked' : ''}>${icon('eyeOff')}一時的に非表示（ゲスト等）</label>
        <div class="row"><button type="button" class="btn ok grow" data-act="mSave">${icon(mf.id ? 'save' : 'plus')}${mf.id ? '修正を保存' : '追加'}</button><button type="button" class="btn ghost" data-act="mCancel">やめる</button></div>
      </div>`;
}
function shopForm() {
  return `<div class="form iform">${formHead(!!sf.id, 'お店')}
        <input type="text" data-f="sName" value="${esc(sf.name)}" placeholder="店名">
        <input type="tel" data-f="sPhone" value="${esc(sf.phone)}" placeholder="電話番号">
        <label class="toggle-row"><input type="checkbox" data-f="sNoFried" ${sf.noFried ? 'checked' : ''}>${icon('noFry')}揚げ物抜きに対応</label>
        <label class="toggle-row"><input type="checkbox" data-f="sPpo" ${sf.ppo ? 'checked' : ''}>${icon('yen')}都度払い（月の集金から除外）</label>
        <label class="toggle-row warm"><input type="checkbox" data-f="sHidden" ${sf.hidden ? 'checked' : ''}>${icon('eyeOff')}一時的に非表示</label>
        <div class="field"><span class="lb">ご飯を変更できる曜日（任意）</span>
          <div class="wd-group">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label><input type="checkbox" data-f="sRice" value="${d}" ${sf.riceDays.includes(String(d)) ? 'checked' : ''}>${WEEK[d]}</label>`).join('')}</div>
          <div class="small muted">選んだ曜日は、メニューの「基本のご飯」が設定されたお弁当で、白ご飯⇔炊き込みご飯の変更ができます。</div></div>
        <div class="row"><button type="button" class="btn ok grow" data-act="sSave">${icon(sf.id ? 'save' : 'plus')}${sf.id ? '修正を保存' : '追加'}</button><button type="button" class="btn ghost" data-act="sCancel">やめる</button></div>
      </div>`;
}
function menuForm() {
  const s = shop(menuShopId);
  return `<div class="form iform">${formHead(!!nmf.id, 'メニュー')}
        <input type="text" data-f="nmName" value="${esc(nmf.name)}" placeholder="弁当名">
        <input type="number" inputmode="numeric" min="0" step="1" data-f="nmPrice" value="${esc(nmf.price)}" placeholder="価格（円）">
        <div class="field"><label>基本のご飯（ご飯変更をする場合のみ）</label>
          <select data-f="nmRice"><option value="">設定しない</option><option value="白" ${nmf.riceBase === '白' ? 'selected' : ''}>白ご飯（変更すると炊き込み）</option><option value="炊き込み" ${nmf.riceBase === '炊き込み' ? 'selected' : ''}>炊き込み（変更すると白ご飯）</option></select>
          ${s && !s.riceDays.length ? '<div class="small muted">このお店はご飯変更の曜日が設定されていないため、この項目は使われません。</div>' : ''}</div>
        <div class="row"><button type="button" class="btn ok grow" data-act="nmSave" ${menuShopId ? '' : 'disabled'}>${icon(nmf.id ? 'save' : 'plus')}${nmf.id ? '修正を保存' : '追加'}</button><button type="button" class="btn ghost" data-act="nmCancel">やめる</button></div>
      </div>`;
}

function editCards() {
  const out = {};
  out.member = `<div class="card"><div class="card-title">${icon('users')}メンバー</div>
      ${addSlot('member', 'メンバーを追加', memberForm())}
      <ul class="list admin-list" id="admMemberList"></ul></div>`;
  out.shop = `<div class="card"><div class="card-title">${icon('store')}お店</div>
      ${addSlot('shop', 'お店を追加', shopForm())}
      <ul class="list admin-list" id="admShopList"></ul></div>`;
  out.menu = `<div class="card"><div class="card-title">${icon('bento')}メニュー</div>
      <div class="scroll-x" id="admMenuShops"></div>
      ${menuShopId ? addSlot('menu', 'メニューを追加', menuForm()) : ''}
      <ul class="list admin-list" id="admMenuList"></ul></div>`;
  return out;
}

/* システム */

function renderSystemTab() {
  return `${officeHolidayCard()}
    <div class="card"><div class="card-title">${icon('tool')}メンテナンスモード</div>
      <label class="toggle-row warm"><input type="checkbox" id="sysMaint" data-f="sysMaint" ${state.settings.maintenance ? 'checked' : ''}>一般ユーザーの操作を止める</label></div>
    <div class="card"><div class="card-title">${icon('copy')}LINE注文用ヘッダー</div>
      <p class="small muted" style="margin:0 0 8px">LINE注文文の一番上に入る宛先です。</p>
      <div class="form"><textarea id="lineText" rows="4" data-f="line">${esc(lineDraft !== null ? lineDraft : state.settings.lineHeader)}</textarea>
      <button type="button" class="btn accent" data-act="saveLine">${icon('save')}更新する</button></div></div>
    <div class="card"><div class="card-title">${icon('key')}管理者パスワードの変更</div>
      <div class="form"><input type="password" inputmode="numeric" maxlength="8" id="pin1" placeholder="新しいパスワード（4〜8桁の数字）" autocomplete="new-password">
      <input type="password" inputmode="numeric" maxlength="8" id="pin2" placeholder="もう一度入力" autocomplete="new-password">
      <button type="button" class="btn outline" data-act="savePin">${icon('key')}変更する</button>
      <p class="small muted" style="margin:0">変更すると、他の管理者端末ではもう一度パスワードの入力が必要になります。</p></div></div>
    <div class="card"><div class="card-title">${icon('refresh')}画面の更新通知</div>
      <p class="small muted" style="margin:0 0 8px">アプリのファイルを新しくしたときに押すと、全員の画面に「新しい版があります」と表示して読み込み直してもらいます。</p>
      <button type="button" class="btn accent block" data-act="forceReload">${icon('refresh')}全ユーザーの画面を最新にする</button></div>
    ${migrateCardHtml()}`;
}

/* ---------- 入力 ---------- */

function onInput(ev) {
  const t = ev.target;
  if (t.hasAttribute('data-cc')) { // 自分の色：見本だけすぐ変える（使うのは「この色を使う」を押したとき）
    ccDraft = Object.assign({}, ccDraft, { [t.getAttribute('data-cc')]: t.value });
    const pv = el.querySelector('.cc-prev');
    if (pv) pv.innerHTML = ccPreviewHtml(ccDraft);
    return;
  }
  if (t.hasAttribute('data-fade')) { setFade(t.getAttribute('data-fade'), Number(t.value), ev.type === 'change'); return; }
  if (t.hasAttribute('data-rk')) { if (rkEdit) setRk(t.getAttribute('data-rk'), Number(t.value), ev.type === 'change'); return; }
  const f = t.getAttribute('data-f');
  if (!f) return;
  const v = t.type === 'checkbox' ? t.checked : t.value;
  if (migrateInput(f, v)) return;
  switch (f) {
    case 'announce': announceDraft = t.value; break;
    case 'line': lineDraft = t.value; break;
    case 'annImp': annImpDraft = v; break;
    case 'nImp': nf.imp = v; break;
    case 'lDay': lf.days = Array.from(el.querySelectorAll('[data-f="lDay"]:checked')).map((x) => x.value); break;
    case 'lMonthly': lf.monthly = v; break;
    case 'lSpecific': lf.specific = v; break;
    case 'lStart': lf.start = v; break;
    case 'lEnd': lf.end = v; break;
    case 'lText': lf.text = v; break;
    case 'lPose': lf.pose = v; break;
    case 'nDay': nf.days = Array.from(el.querySelectorAll('[data-f="nDay"]:checked')).map((x) => x.value); break;
    case 'nMonthly': nf.monthly = v; break;
    case 'nSpecific': nf.specific = v; break;
    case 'nStart': nf.start = v; break;
    case 'nEnd': nf.end = v; break;
    case 'nShop':
      nf.shopId = v;
      if (v && !nf.text.trim()) { nf.text = `本日は「${shop(v).name}」はお休みです。`; const ta = el.querySelector('[data-f="nText"]'); if (ta) ta.value = nf.text; }
      break;
    case 'nText': nf.text = v; break;
    case 'mName': mf.name = v; break;
    case 'mHidden': mf.hidden = v; break;
    case 'sName': sf.name = v; break;
    case 'sPhone': sf.phone = v; break;
    case 'sNoFried': sf.noFried = v; break;
    case 'sPpo': sf.ppo = v; break;
    case 'sHidden': sf.hidden = v; break;
    case 'sRice': sf.riceDays = Array.from(el.querySelectorAll('[data-f="sRice"]:checked')).map((x) => x.value); break;
    case 'nmName': nmf.name = v; break;
    case 'nmPrice': nmf.price = v; break;
    case 'nmRice': nmf.riceBase = v; break;
    case 'sysMaint': if (ev.type === 'change') setSetting('maintenance', t); break;
    default: break;
  }
}

/* ---------- 保存 ---------- */

async function run(text, action, params, okMsg) {
  if (!await ensureAdmin()) return null;
  const r = await withBusy(text, () => write(action, params, { label: '設定', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); return null; }
  toast(okMsg || r.data.message, 'ok');
  return r.data;
}

/** 職場の休み（予約カレンダーで選べなくなる日） */
/** 登録している休み（期間）。GASが古くて期間が来ないときは、1日ずつの日付を1日の期間として扱う */
function ohRanges() {
  const r = state.settings.officeHolidayRanges;
  if (Array.isArray(r)) return r;
  return (state.settings.officeHolidays || []).map((k) => ({ from: k, to: k }));
}
const ohToken = (r) => (r.from === r.to ? r.from : `${r.from}~${r.to}`);
function officeHolidayCard() {
  const t = todayKey();
  const list = ohRanges().filter((r) => r.to >= t); // 終わった休みは出さない
  return `<div class="card"><div class="card-title">${icon('calendar')}職場の休み</div>
      <p class="small muted" style="margin:0 0 8px">年末年始など、職場がお休みの日です。予約カレンダーで選べなくなります（国の祝日は自動で入ります）。</p>
      <div class="oh-box"><div class="oh-add"><input type="date" id="ohFrom" min="${t}" aria-label="開始日"><span class="oh-sep">〜</span><input type="date" id="ohTo" min="${t}" aria-label="終了日"></div>
      <p class="small muted" style="margin:6px 0 0">1日だけのときは、右（終了日）は空欄のまま</p>
      <button type="button" class="btn primary block" data-act="ohAdd" style="margin-top:8px">${icon('plus', 'sm')}追加</button></div>
      ${list.length ? `<div class="oh-list">${list.map((r) => `<span class="oh-chip">${fmtMD(r.from)}${r.to !== r.from ? `〜${fmtMD(r.to)}` : ''}<button type="button" data-act="ohDel" data-k="${ohToken(r)}" aria-label="外す">${icon('x', 'sm')}</button></span>`).join('')}</div>` : '<p class="small muted" style="margin:8px 0 0">登録している休みはありません</p>'}</div>`;
}
async function saveOfficeHolidays(list) {
  const d = await run('保存中...', 'setSetting', { key: 'officeHolidays', value: list });
  if (d) render();
}

async function setSetting(key, checkbox) {
  // 押された直後の状態が「変更したい値」。保存に成功するまでは元の表示に戻しておく
  const target = checkbox.checked;
  checkbox.checked = !target;
  if (key === 'maintenance' && target) {
    if (!await confirmBox('メンテナンスモードにすると、一般の利用者は操作できなくなります。よろしいですか？', { okLabel: 'メンテナンスにする', danger: true })) return;
    state.maintenanceBypass = true; // 自分は操作を続けられるように
  }
  const d = await run('保存中...', 'setSetting', { key, value: target });
  if (d) checkbox.checked = target;
}

function noticeConflicts(notice) {
  const t = todayKey();
  return state.orders.filter((o) => o.date >= t && o.shopId === notice.shopId && noticeMatchesDate(notice, o.date));
}

async function saveNotice() {
  const values = Object.assign({ type: nf.type, shopId: nf.shopId, text: nf.text.trim(), important: nf.imp }, whenValues(nf));
  const d = await run('保存中...', 'notice', { op: nf.id ? 'update' : 'add', id: nf.id, values });
  if (!d) return;
  const saved = state.notices.find((n) => n.id === d.id);
  closeForms();
  renderBack();
  if (saved && saved.shopId) {
    const conflicts = noticeConflicts(saved);
    if (conflicts.length) {
      const s = shop(saved.shopId);
      const lines = conflicts.slice(0, 8).map((o) => `・${fmtMD(o.date)} ${shortName(o.name)}さん（${o.label}）`).join('\n') + (conflicts.length > 8 ? `\n…ほか${conflicts.length - 8}件` : '');
      const ok = await confirmBox(`休業日になった日に「${s ? s.name : ''}」の予約が ${conflicts.length}件 入っています。\n\n${lines}\n\nこれらの予約を今すぐまとめて取り消しますか？\n（キャンセルを選ぶと予約はそのまま残ります）`, { title: '既存の予約があります', okLabel: 'まとめて取り消す', danger: true });
      if (ok) await run('取消中...', 'cancelBulk', { orderIds: conflicts.map((o) => o.id), reason: 'holiday' });
    }
  }
}

async function masterSave(entity, form, values, reset) {
  const d = await run('保存中...', 'master', { entity, op: form.id ? 'update' : 'add', id: form.id, values });
  if (d) { reset(); renderBack(); }
}

async function masterDelete(entity, id, name) {
  const extra = entity === 'shop' ? '\n（このお店のメニューは表示されなくなります。過去の注文記録は残ります）' : entity === 'member' ? '\n（過去の注文記録は残ります）' : '';
  if (!await confirmBox(`「${name}」を削除しますか？${extra}`, { okLabel: '削除する', danger: true })) return;
  const d = await run('削除中...', 'master', { entity, op: 'delete', id });
  if (d) render();
}

async function savePin() {
  const p1 = el.querySelector('#pin1').value.trim(), p2 = el.querySelector('#pin2').value.trim();
  if (!/^\d{4,8}$/.test(p1)) { alertBox('パスワードは4〜8桁の数字にしてください。'); return; }
  if (p1 !== p2) { alertBox('2回の入力が一致しません。'); return; }
  if (!await ensureAdmin()) return;
  const r = await withBusy('変更中...', () => read('changePin', { newPin: p1, longTerm: true }));
  if (r.err) { await showError(r.err); return; }
  setAuth(r.data.auth, isAdminDevice());
  el.querySelector('#pin1').value = ''; el.querySelector('#pin2').value = '';
  toast(r.data.message, 'ok');
}

/* ---------- クリック ---------- */

function onClick(ev) {
  const a = ev.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const act = a.getAttribute('data-act');
  const id = a.getAttribute('data-id');
  switch (act) {
    case 'tab': fadeEdit = false; rkEdit = false; ccDraft = null; ccSlot = null; closeForms(); formOrigin = null; switchTab(a.getAttribute('data-t')); break;
    case 'ohAdd': {
      const f = (el.querySelector('#ohFrom') || {}).value || '';
      let to = (el.querySelector('#ohTo') || {}).value || '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) { toast('開始日を選んでください', 'error'); break; }
      if (to && !/^\d{4}-\d{2}-\d{2}$/.test(to)) to = '';
      if (to && to < f) { toast('終了日は開始日より後にしてください', 'error'); break; }
      const tk = ohToken({ from: f, to: to || f });
      const cur = ohRanges().map(ohToken);
      if (cur.includes(tk)) { toast('その休みはもう登録されています'); break; }
      saveOfficeHolidays(cur.concat(tk));
      break;
    }
    case 'ohDel': saveOfficeHolidays(ohRanges().map(ohToken).filter((k) => k !== a.getAttribute('data-k'))); break;
    case 'fadeEdit': fadeEdit = !fadeEdit; render(); break;
    case 'ccSlot': ccSlot = Number(a.getAttribute('data-v')); ccDraft = ccInit(ccSlot); render(); break;
    case 'designSet': {
      const v = a.getAttribute('data-v');
      const cur = state.settings.design === 'classic' ? 'classic' : 'new';
      if (v === cur) break;
      confirmBox(`全員の画面のデザインを「${v === 'new' ? '新しい形' : '今の形'}」にします。よろしいですか？`, { title: '画面のデザイン', okLabel: '変更する' }).then((ok) => {
        if (ok) run('変更中...', 'setSetting', { key: 'design', value: v }, `画面のデザインを「${v === 'new' ? '新しい形' : '今の形'}」にしました`);
      });
      break;
    }
    case 'mochiSet': {
      const v = a.getAttribute('data-v');
      if ((v === 'TRUE') === (state.settings.mochi !== false)) break;
      confirmBox(v === 'TRUE' ? '全員の画面にもっちーを表示します。よろしいですか？' : '全員の画面からもっちーを消します。よろしいですか？', { title: 'もっちー（全員）', okLabel: '変更する' }).then((ok) => {
        if (ok) run('変更中...', 'setSetting', { key: 'mochi', value: v }, v === 'TRUE' ? 'もっちーを全員に表示します' : 'もっちーを全員分止めました');
      });
      break;
    }
    case 'mochiReset':
      confirmBox('全員のもちコイン・装飾品・★・着せかえを、はじめの状態に戻します。よろしいですか？', { title: 'コインと持ち物のリセット', okLabel: '次へ', danger: true })
        .then((ok) => ok && confirmBox('この操作は全員に効きます。本当にリセットしますか？', { title: '最後の確認', okLabel: 'リセットする', danger: true }))
        .then((ok) => { if (ok) run('リセット中...', 'setSetting', { key: 'mochiReset', value: 'NOW' }, '全員のコインと持ち物をリセットしました'); });
      break;
    case 'roomSet': {
      const v = a.getAttribute('data-v'), m = ROOM_MODES.find((x) => x[0] === v);
      if (!m || v === roomModeNow()) break;
      confirmBox({ ON: '全員が、もっちーのへやとカジノを使えるようにします。よろしいですか？', NOCASINO: '全員のもちカジノを止めます（へやは使えます）。よろしいですか？', OFF: '全員のもっちーのへやを止めます。よろしいですか？' }[v], { title: 'もっちーのへや（全員）', okLabel: '変更する' }).then((ok) => {
        if (ok) run('変更中...', 'setSetting', { key: 'mochiRoom', value: v }, `もっちーのへやを「${m[1]}」にしました`);
      });
      break;
    }
    case 'mdReset': resetMochiDrag(el); break;
    case 'mdSave': {
      const v = mochiDragValue();
      run('保存中...', 'setSetting', { key: 'mochiDrag', value: v }, 'つまんだときの位置を、全員の分として保存しました').then((ok) => { if (ok) { endMochiDrag(); renderKeep(); } });
      break;
    }
    case 'ccPick': {
      if (!ccDraft) break;
      const k = a.getAttribute('data-k');
      const names = { pri: 'ヘッダー・メイン', em: '強調色（金額）', ok: '決定ボタン', bg: '背景' };
      openColorPicker({ title: names[k] || '色を選ぶ', value: ccDraft[k], onPick: (hex) => { ccDraft = Object.assign({}, ccDraft, { [k]: hex }); render(); } });
      break;
    }
    case 'ccBase': {
      const b = a.getAttribute('data-v');
      ccDraft = Object.assign(fourColorsOf(b), { base: b });
      render();
      break;
    }
    case 'ccReset': {
      if (!ccDraft) break;
      const saved = loadCustomSlots()[ccSlot];
      if (ccDraft.base) ccDraft = Object.assign(fourColorsOf(ccDraft.base), { base: ccDraft.base });
      else if (saved) ccDraft = Object.assign({}, saved, { base: '' });
      render();
      toast(ccDraft.base ? `「${themeOf(ccDraft.base).name}」の色に戻しました` : '保存していた色に戻しました', 'ok');
      break;
    }
    case 'ccUse': {
      if (!ccDraft) break;
      saveCustomSlot(ccSlot, ccDraft);
      setTheme('custom' + (ccSlot + 1));
      toast(`「自分の色${ccSlot + 1}」にしました（マイページのテーマにも出ます）`, 'ok');
      render();
      break;
    }
    case 'fadeStep': {
      if (!fadeEdit) break;
      const k = a.getAttribute('data-k'), d = Number(a.getAttribute('data-d'));
      const r = el.querySelector(`[data-fade="${k}"]`);
      setFade(k, Math.min(Number(r.max), Math.max(Number(r.min), fadeSettings()[k] + d)), true);
      break;
    }
    case 'fadeDemo': playFadeDemo(); break;
    case 'rkEdit': rkEdit = !rkEdit; render(); break;
    case 'rkPat': if (rkEdit) { saveRankSettings(Object.assign(rankSettings(), { pat: a.getAttribute('data-v') })); render(); playRankDemo(); } break;
    case 'rkStep': {
      if (!rkEdit) break;
      const k = a.getAttribute('data-k'), d = Number(a.getAttribute('data-d'));
      const r = el.querySelector(`[data-rk="${k}"]`);
      setRk(k, Math.min(Number(r.max), Math.max(Number(r.min), rankSettings()[k] + d)), true);
      break;
    }
    case 'rkDemo': playRankDemo(); break;
    case 'rkReset': saveRankSettings(null); render(); playRankDemo(); toast('はじめの出方に戻しました', 'ok'); break;
    case 'orderMode': setUiPref('orderMode', a.getAttribute('data-v')); render(); toast('注文画面の表示を切り替えました', 'ok'); break;
    case 'fadeReset': saveFadeSettings(null); render(); playFadeDemo(); toast('はじめの速さに戻しました', 'ok'); break;
    case 'utab': {
      const t = a.getAttribute('data-t');
      if (t === uiSub()) break;
      const order = UI_SUBS.map(([k]) => k);
      const dir = order.indexOf(t) > order.indexOf(uiSub()) ? 'slide-r' : 'slide-l';
      setUiPref('adminUiTab', t);
      fadeEdit = false; rkEdit = false;
      render();
      const b = el.querySelector('.edit-body');
      if (b) animate(b, dir);
      break;
    }
    case 'mtab': {
      const t = a.getAttribute('data-t');
      if (t === mochiSub()) break;
      const order = MOCHI_SUBS.map(([k]) => k);
      const dir = order.indexOf(t) > order.indexOf(mochiSub()) ? 'slide-r' : 'slide-l';
      setUiPref('adminMochiTab', t);
      closeForms(); formOrigin = null;
      render();
      const b = el.querySelector('.edit-body');
      if (b) animate(b, dir);
      break;
    }
    case 'etab': {
      const t = a.getAttribute('data-t');
      if (t === editSub()) break;
      const order = ['member', 'shop', 'menu'];
      const dir = order.indexOf(t) > order.indexOf(editSub()) ? 'slide-r' : 'slide-l';
      setUiPref('adminEditTab', t);
      closeForms(); formOrigin = null;
      render();
      const b = el.querySelector('.edit-body');
      if (b) animate(b, dir);
      break;
    }
    case 'saveAnnounce': {
      const text = el.querySelector('#annText').value;
      run('更新中...', 'setSetting', { key: 'announcement', value: text, important: el.querySelector('#annImp').checked }).then((d) => { if (d) { announceDraft = null; annImpDraft = null; } });
      break;
    }
    case 'saveLine': {
      const text = el.querySelector('#lineText').value;
      run('更新中...', 'setSetting', { key: 'lineHeader', value: text }).then((d) => { if (d) lineDraft = null; });
      break;
    }
    case 'savePin': savePin(); break;
    case 'migCheck': case 'migRun': migrateAct(act, () => renderKeep()); break;
    case 'forceReload':
      confirmBox('全ユーザーの画面に更新を通知し、読み込み直してもらいます。よろしいですか？').then((ok) => {
        if (ok) run('通知中...', 'forceReload', {});
      });
      break;
    case 'nType': nf.type = a.getAttribute('data-v'); renderKeep(); break;
    case 'nSave': saveNotice(); break;
    case 'nCancel': closeForms(); renderBack(); break;
    case 'nEdit': {
      const n = state.notices.find((x) => x.id === id);
      if (!n) break;
      rememberOrigin();
      closeForms();
      Object.assign(nf, blankNotice(), { id: n.id, type: n.type, shopId: n.shopId, text: n.text, imp: !!n.imp }, whenFrom(n));
      renderKeep(openAnchor());
      revealEditForm();
      break;
    }
    case 'nDel':
      confirmBox('このスケジュールを削除しますか？', { okLabel: '削除する', danger: true }).then((ok) => {
        if (ok) run('削除中...', 'notice', { op: 'delete', id }).then((d) => { if (d) render(); });
      });
      break;
    case 'mSave': masterSave('member', mf, { name: mf.name, hidden: mf.hidden }, closeForms); break;
    case 'mCancel': closeForms(); renderBack(); break;
    case 'mEdit': { const m = state.members.find((x) => x.id === id); if (m) { rememberOrigin(); closeForms(); Object.assign(mf, { id: m.id, name: m.name, hidden: m.hidden }); renderKeep(openAnchor()); revealEditForm(); } break; }
    case 'mDel': { const m = state.members.find((x) => x.id === id); if (m) masterDelete('member', id, m.name); break; }
    case 'sSave': masterSave('shop', sf, { name: sf.name, phone: sf.phone, noFried: sf.noFried, payPerOrder: sf.ppo, hidden: sf.hidden, riceDays: sf.riceDays }, closeForms); break;
    case 'sCancel': closeForms(); renderBack(); break;
    case 'sEdit': { const s = shop(id); if (s) { rememberOrigin(); closeForms(); Object.assign(sf, { id: s.id, name: s.name, phone: s.phone, noFried: s.noFried, ppo: s.ppo, hidden: s.hidden, riceDays: s.riceDays.slice() }); renderKeep(openAnchor()); revealEditForm(); } break; }
    case 'sDel': { const s = shop(id); if (s) masterDelete('shop', id, s.name); break; }
    case 'menuShop': menuShopId = id; closeForms(); formOrigin = null; renderKeep(); break;
    case 'nmSave': masterSave('menu', nmf, { shopId: menuShopId, name: nmf.name, price: Number(nmf.price), riceBase: nmf.riceBase }, closeForms); break;
    case 'nmCancel': closeForms(); renderBack(); break;
    case 'nmEdit': { const m = state.menus.find((x) => x.id === id); if (m) { rememberOrigin(); closeForms(); menuShopId = m.shopId; Object.assign(nmf, { id: m.id, name: m.name, price: String(m.price), riceBase: m.riceBase }); renderKeep(openAnchor()); revealEditForm(); } break; }
    case 'lType': lf.type = a.getAttribute('data-v'); renderKeep(); break;
    case 'lCancel': closeForms(); renderBack(); break;
    case 'lEdit': {
      const l = chatLines().find((x) => x.id === id) || (SCENES[id] ? sceneLine(id) : null);
      if (!l) break;
      rememberOrigin(); closeForms();
      Object.assign(lf, blankLine(), { id: l.id, scene: l.scene, text: l.text, pose: l.pose, type: l.type }, whenFrom(l));
      renderKeep(openAnchor()); revealEditForm();
      break;
    }
    case 'lTry': {
      const text = lf.text.trim();
      if (!text) { toast('せりふを入力してください', 'error'); break; }
      if (!previewMochiLine(text, lf.pose)) toast('下のメニューの「もっちー」を押して、呼んでから試してください', 'error');
      break;
    }
    case 'lDefault': {
      const d = defaultLine(lf.id); if (!d) break;
      lf.text = d.text; lf.pose = d.pose; renderKeep();
      toast('はじめの文章を入れました。「更新する」で保存されます');
      break;
    }
    case 'lSave':
      run('保存中...', 'mochiLine', { op: lf.id ? 'update' : 'add', id: lf.id, values: Object.assign({ text: lf.text.trim(), pose: lf.pose, type: lf.type }, whenValues(lf)) })
        .then((d) => { if (d) { closeForms(); renderBack(); } });
      break;
    case 'lDel':
      confirmBox('このせりふを削除しますか？', { okLabel: '削除する', danger: true }).then((ok) => {
        if (ok) run('削除中...', 'mochiLine', { op: 'delete', id }).then((d) => { if (d) render(); });
      });
      break;
    case 'openAdd': rememberOrigin(); closeForms(); adding = a.getAttribute('data-k'); renderKeep(); revealEditForm(); break;
    case 'nmDel': { const m = state.menus.find((x) => x.id === id); if (m) masterDelete('menu', id, m.name); break; }
    default: break;
  }
}

/* ---------- UI（この端末の見た目の調整・管理者のみ） ---------- */

const FADE_ROWS = [
  ['dur', '動く時間', 50, 900, 10, '1枚が浮き上がりきるまで'],
  ['gap', '1枚ずつの間隔', 0, 120, 5, '次のカードが動き出すまでのずれ'],
  ['wait', '画面が滑った後の待ち', 0, 500, 10, '横に滑り終わってから出始めるまで']
];

function fmtMs(v) { return (v / 1000).toFixed(v % 100 === 0 ? 1 : v % 10 === 0 ? 2 : 3).replace(/0+$/, '').replace(/\.$/, '.0') + '秒'; }

/** カードの出方は「編集」を押したときだけ変えられる（スクロールしようとして触れても値が変わらないように） */
let fadeEdit = false;

function renderUiTab() {
  const f = fadeSettings();
  const off = fadeEdit ? '' : 'disabled';
  const rows = FADE_ROWS.map(([k, label, min, max, step, note]) => `<div class="tune">
      <div class="tune-head"><b>${label}</b><small>${note}</small><output data-out="${k}">${fmtMs(f[k])}</output></div>
      <div class="tune-ctl">
        <button type="button" class="step-btn" data-act="fadeStep" data-k="${k}" data-d="${-step}" aria-label="${label}を短く" ${off}>${icon('minus', 'sm')}</button>
        <input type="range" min="${min}" max="${max}" step="${step}" value="${f[k]}" data-fade="${k}" aria-label="${label}" ${off}>
        <button type="button" class="step-btn" data-act="fadeStep" data-k="${k}" data-d="${step}" aria-label="${label}を長く" ${off}>${icon('plus', 'sm')}</button>
      </div></div>`).join('');
  const om = uiPref('orderMode', 'slide') === 'normal' ? 'normal' : 'slide';
  const sub = uiSub();
  const subs = UI_SUBS.filter(([k]) => k !== 'rank' || isNewDesign());
  const tabs = `<div class="seg sm edit-sub ui-sub">${subs.map(([k, l, ic]) => `<button type="button" class="${sub === k ? 'on' : ''}" data-act="utab" data-t="${k}">${icon(ic, 'sm')}${l}</button>`).join('')}</div>`;
  const parts = {};
  parts.order = `<div class="card"><div class="card-title">${icon('bento')}注文画面の表示（この端末だけ）</div>
      <div class="seg sm" style="margin:0">
        <button type="button" class="${om === 'slide' ? 'on' : ''}" data-act="orderMode" data-v="slide">スライド式</button>
        <button type="button" class="${om === 'normal' ? 'on' : ''}" data-act="orderMode" data-v="normal">1画面</button></div></div>`;
  parts.card = `<div class="card fade-tune ${fadeEdit ? 'editing' : ''}"><div class="card-title">${icon('sparkle')}カードの出方（この端末だけ）
        <button type="button" class="btn sm ${fadeEdit ? 'primary' : 'outline'} fade-edit" data-act="fadeEdit">${icon(fadeEdit ? 'check' : 'edit', 'sm')}${fadeEdit ? '完了' : '編集'}</button></div>
      <p class="small muted" style="margin-top:0">お店・お弁当のカードが浮き上がって出てくる速さです。短いほど速くなります。</p>
      ${fadeEdit ? `<p class="fade-note on">${icon('edit', 'sm')}編集中：−／＋かバーで変えられます。終わったら「完了」</p>` : `<p class="fade-note">${icon('lock', 'sm')}右上の「編集」を押すと変えられます</p>`}
      ${rows}
      <div class="demo-grid">${Array.from({ length: 6 }, (_, i) => `<span style="--i:${i}"></span>`).join('')}</div>
      <div class="row"><button type="button" class="btn outline grow" data-act="fadeDemo">${icon('refresh', 'sm')}もう一度見る</button>
        ${fadeEdit ? '<button type="button" class="btn ghost" data-act="fadeReset">はじめに戻す</button>' : ''}</div>
      <p class="small muted" style="margin-bottom:0">はじめの値：${FADE_ROWS.map(([k]) => fmtMs(FADE_DEFAULT[k])).join('・')}</p>
    </div>`;
  parts.rank = rankTuneCard();
  parts.theme = designCard() + customColorCard();
  return tabs + `<div class="edit-body ui-body">${parts[sub]}</div>`;
}

/** 画面のデザイン（今の形／新しい形）。管理者が全員分を決める（サーバーの設定。全員の画面がこの形になる） */
function designCard() {
  const cur = state.settings.design === 'classic' ? 'classic' : 'new';
  return `<div class="card"><div class="card-title">${icon('layout')}画面のデザイン（全員）</div>
      <p class="small muted" style="margin-top:0">全員の画面の形を決めます。変えると、みんなの画面が次に更新されたときにこの形になります。</p>
      <div class="design-sw">
        ${[['new', '新しい形', '箱を減らしてメリハリ'], ['classic', '今の形', '角丸の箱で区切る']].map(([id, nm, sub]) =>
          `<button type="button" class="ds-opt ${cur === id ? 'on' : ''}" data-act="designSet" data-v="${id}" aria-pressed="${cur === id}"><b>${nm}</b><span>${sub}</span></button>`).join('')}
      </div></div>`;
}

/** もっちー（案内キャラ）を全員に出すか。止めると全員の画面から消え、下のメニューの「もっちー」もなくなる（サーバーの設定） */
function mochiOptsHtml() {
  const on = state.settings.mochi !== false;
  return [['TRUE', '表示する', '一人ひとりが下のメニューで消せます'], ['FALSE', '全員分止める', '下のメニューからも消えます']].map(([v, nm, sub]) =>
    `<button type="button" class="ds-opt ${(v === 'TRUE') === on ? 'on' : ''}" data-act="mochiSet" data-v="${v}" aria-pressed="${(v === 'TRUE') === on}"><b>${nm}</b><span>${sub}</span></button>`).join('');
}
function mochiCardAdmin() {
  return `<div class="card"><div class="card-title">${icon('mochi')}もっちー（全員）</div>
      <p class="small muted" style="margin-top:0">案内キャラ「もっちー」を全員の画面に出すかを決めます。止めると、みんなの画面が次に更新されたときに消えます。</p>
      <div class="design-sw" id="admMochiOpts">${mochiOptsHtml()}</div></div>`;
}

/** もっちーのへや・カジノを使えるか（全員）。もっちー用サーバーを設置していないとき（MOCHI_API_URL が空）は出さない */
const ROOM_MODES = [['ON', '使える', 'へやもカジノも'], ['NOCASINO', 'カジノだけ止める', 'ガチャ・着せかえは使える'], ['OFF', 'へやごと止める', '入口のアイコンも消えます']];
const roomModeNow = () => ({ off: 'OFF', nocasino: 'NOCASINO' })[state.settings.mochiRoom] || 'ON';
function roomOptsHtml() {
  const cur = roomModeNow();
  return ROOM_MODES.map(([v, nm, sub]) => `<button type="button" class="ds-opt ${v === cur ? 'on' : ''}" data-act="roomSet" data-v="${v}" aria-pressed="${v === cur}"><b>${nm}</b><span>${sub}</span></button>`).join('');
}
function mochiRoomCard() {
  if (!MOCHI_API_URL) return '';
  return `<div class="card"><div class="card-title">${icon('mochi')}もっちーのへや（全員）</div>
      <p class="small muted" style="margin-top:0">止めると、使っている人には案内を出して、もとの画面にもどします（みんなの画面が次に更新されたとき。1分ほど）。コインと持ち物は消えません。止めている間の注文の分のコインは、翌月末までに再開すればあとから付きます。</p>
      <div class="design-sw three" id="admRoomOpts">${roomOptsHtml()}</div></div>`;
}

/** コイン・持ち物を全員はじめからにする。前の記録は消さず、リセットした日時ごとに別の記録にする（js/mochi.js の mochiUserId） */
function resetInfo() {
  const r = state.settings.mochiReset;
  return r ? `前回のリセット：20${r.slice(0, 2)}/${r.slice(2, 4)}/${r.slice(4, 6)} ${r.slice(6, 8)}:${r.slice(8, 10)}` : 'まだ一度もリセットしていません。';
}
function mochiResetCard() {
  if (!MOCHI_API_URL) return '';
  return `<div class="card"><div class="card-title">${icon('refresh')}コインと持ち物のリセット（全員）</div>
      <p class="small muted" style="margin-top:0">もちコイン・装飾品・★・着せかえ・今日の無料ガチャを、全員（管理者の端末も）はじめの状態に戻します。リセットした日より前の日の注文には、コインは付きません。お弁当の注文や設定は変わりません。</p>
      <p class="small" id="admResetInfo">${resetInfo()}</p>
      <button type="button" class="btn outline-danger block" data-act="mochiReset">${icon('refresh')}全員分をリセットする</button></div>`;
}

/* もっちーの中のタブ（表示・へや／せりふ／つまむ位置）。最後に開いていたタブを端末ごとに覚える */
const MOCHI_SUBS = [['show', '表示・へや', 'eye'], ['lines', 'せりふ', 'megaphone'], ['drag', 'つまむ位置', 'sliders']];
function mochiSub() {
  const v = uiPref('adminMochiTab', 'show');
  return MOCHI_SUBS.some(([k]) => k === v) ? v : 'show';
}
function renderMochiTab() {
  const sub = mochiSub();
  const tabs = `<div class="seg sm edit-sub ui-sub">${MOCHI_SUBS.map(([k, l, ic]) => `<button type="button" class="${sub === k ? 'on' : ''}" data-act="mtab" data-t="${k}">${icon(ic, 'sm')}${l}</button>`).join('')}</div>`;
  const body = sub === 'lines' ? linesCards() : sub === 'drag' ? mochiDragCardHtml() : mochiCardAdmin() + mochiRoomCard() + mochiResetCard();
  return tabs + `<div class="edit-body ui-body">${body}</div>`;
}

/* せりふ（全員）。おしゃべりは追加・修正・削除、決まった場面は文章と動きの修正だけ。中身は js/mochiLines.js、しゃべる条件は js/mochi.js */
function linesCards() {
  return `<div class="card"><div class="card-title">${icon('mochi')}おしゃべり（全員）</div>
      <p class="small muted" style="margin-top:0">「おしゃべりする」を押したときや、しばらく操作がないときに、この中からひとつ話します。日や曜日を決めたものは、その日だけ、多めに話します。</p>
      ${addSlot('line', 'おしゃべりを追加', lineForm())}
      <ul class="list admin-list" id="admLineChat"></ul></div>
    <div class="card"><div class="card-title">${icon('mochi')}決まった場面のせりふ（全員）</div>
      <p class="small muted" style="margin-top:0">文章と動きを変えられます。使い方の案内の説明は、ボタンと合わせてあるので、ここにはありません。</p>
      <ul class="list admin-list" id="admLineScene"></ul></div>`;
}
const poseName = (p) => (POSE_NAMES.find(([k]) => k === p) || ['', ''])[1];
const hasPose = (scene) => scene !== 'helloEnd';   // 「あいさつの続き」は、あいさつと一緒に言うので動きは決めない
function lineRow(l) {
  const ed = lf.id === l.id, chat = l.scene === 'chat';
  return `<li class="${ed ? 'editing' : ''}"><div class="grow">${chat ? (l.type ? `<span class="tag-mini blue">${esc(noticeLabel(l))}</span>` : '') : `<span class="tag-mini blue">${SCENES[l.id]}</span>`}${hasPose(l.scene) ? `<span class="tag-mini gray">${poseName(l.pose)}</span>` : ''}
      <div style="font-weight:700;margin-top:3px">${esc(l.text)}</div></div>
      <div class="acts">${editBtn('l', l.id, ed)}${chat ? `
      <button type="button" class="btn sm outline-danger" data-act="lDel" data-id="${esc(l.id)}" aria-label="削除"><span class="nb-ic">${icon('trash', 'sm')}</span><span class="nb-t">削除</span></button>` : ''}</div></li>${ed ? editLi(lineForm()) : ''}`;
}
const chatListHtml = () => chatLines().map(lineRow).join('') || '<li class="faint">なし</li>';
const sceneListHtml = () => sceneLines().map(lineRow).join('');
function lineForm() {
  const chat = lf.scene === 'chat', types = [['', 'いつでも'], ['weekly', '毎週'], ['monthly', '毎月'], ['specific', '特定日'], ['period', '期間']];
  return `<div class="form iform">
        ${formHead(!!lf.id, 'せりふ')}
        <textarea rows="2" maxlength="${LINE_LEN}" data-f="lText" placeholder="例: よいお年を！">${esc(lf.text)}</textarea>
        ${lf.scene === 'holiday' ? '<div class="small muted">{祝日} の所に、祝日の名前が入ります</div>' : ''}
        ${hasPose(lf.scene) ? `<div class="field"><label>動き</label><select data-f="lPose">${POSE_NAMES.map(([k, l]) => `<option value="${k}" ${lf.pose === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}
        ${chat ? `<div class="field"><label>いつ話すか</label><div class="seg sm" style="margin:0">${types.map(([v, l]) => `<button type="button" class="${lf.type === v ? 'on' : ''}" data-act="lType" data-v="${v}">${l}</button>`).join('')}</div></div>${whenFields(lf, 'l')}` : ''}
        <div class="row"><button type="button" class="btn outline grow" data-act="lTry">${icon('mochi', 'sm')}試す</button>
          ${chat ? '' : `<button type="button" class="btn ghost" data-act="lDefault">はじめの文章に戻す</button>`}</div>
        <div class="row"><button type="button" class="btn ok grow" data-act="lSave">${icon(lf.id ? 'save' : 'plus')}${lf.id ? '更新する' : '追加する'}</button>
          <button type="button" class="btn ghost" data-act="lCancel">やめる</button></div>
      </div>`;
}

/* UI の中のタブ（注文画面／カード／ランキング／テーマ）。最後に開いていたタブを端末ごとに覚える。ランキングは新しい形だけ */
const UI_SUBS = [['order', '注文画面', 'bento'], ['card', 'カード', 'sparkle'], ['rank', 'ランキング', 'barChart'], ['theme', 'テーマ', 'palette']];
const isNewDesign = () => document.documentElement.classList.contains('ui-new');
function uiSub() {
  const v = uiPref('adminUiTab', 'order');
  if (v === 'rank' && !isNewDesign()) return 'order';
  return UI_SUBS.some(([k]) => k === v) ? v : 'order';
}

/* ---------- 新しい形：ランキングの出方（この端末だけ）。カードの出方と同じく「編集」を押したときだけ変えられる ---------- */
let rkEdit = false;
const RK_ROWS = [
  ['gap', '基本の間隔', 'バッジを1枚ずつ置く間隔', 20, 300, 10],
  ['lag', 'バッジ→お弁当', 'バッジが置かれてからお弁当名が出るまで', 100, 1200, 50],
  ['hold', '1位の溜め', '2位まで出てから1位が出るまで', 200, 2000, 100]
];
const RK_DEMO = [[1, '唐揚げ弁当', '5人が注文', 14], [2, 'のり弁', '4人が注文', 9], [3, '幕の内弁当', '3人が注文', 7], [4, '日替り弁当', '3人が注文', 5], [5, 'ハンバーグ弁当', '2人が注文', 3]];
function rankTuneCard() {
  if (!document.documentElement.classList.contains('ui-new')) return '';
  const r = rankSettings();
  const off = rkEdit ? '' : 'disabled';
  const rows = RK_ROWS.map(([k, label, note, min, max, step]) => `<div class="tune">
      <div class="tune-head"><b>${label}</b><small>${note}</small><output data-rkout="${k}">${fmtMs(r[k])}</output></div>
      <div class="tune-ctl">
        <button type="button" class="step-btn" data-act="rkStep" data-k="${k}" data-d="${-step}" aria-label="${label}を短く" ${off}>${icon('minus', 'sm')}</button>
        <input type="range" min="${min}" max="${max}" step="${step}" value="${r[k]}" data-rk="${k}" aria-label="${label}" ${off}>
        <button type="button" class="step-btn" data-act="rkStep" data-k="${k}" data-d="${step}" aria-label="${label}を長く" ${off}>${icon('plus', 'sm')}</button>
      </div></div>`).join('');
  const patName = (k) => (RANK_PATTERNS.find(([x]) => x === k) || [, ''])[1];
  return `<div class="card fade-tune rk-tune ${rkEdit ? 'editing' : ''}"><div class="card-title">${icon('barChart')}ランキングの出方（この端末だけ）
        <button type="button" class="btn sm ${rkEdit ? 'primary' : 'outline'} fade-edit" data-act="rkEdit">${icon(rkEdit ? 'check' : 'edit', 'sm')}${rkEdit ? '完了' : '編集'}</button></div>
      <p class="small muted" style="margin-top:0">履歴のランキングで、順位のバッジを下から1枚ずつ置いていき、お弁当名が遅れて出ます。1位は溜めてから出て、光が走ります。</p>
      ${rkEdit ? `<p class="fade-note on">${icon('edit', 'sm')}編集中：−／＋かバーで変えられます。終わったら「完了」</p>` : `<p class="fade-note">${icon('lock', 'sm')}右上の「編集」を押すと変えられます</p>`}
      <div class="tune"><div class="tune-head"><b>置く間隔の変わり方</b></div>
        <div class="seg sm rk-pat" style="margin:4px 0 0">${RANK_PATTERNS.map(([k, l]) => `<button type="button" class="${r.pat === k ? 'on' : ''}" data-act="rkPat" data-v="${k}" ${off}>${l}</button>`).join('')}</div></div>
      ${rows}
      <div class="rk-prev"><div class="rk-list">${RK_DEMO.map(([rank, menu, sub, n]) => `<div class="rk-row ${rank <= 3 ? 'top r' + rank : ''}" data-rank="${rank}">${rank === 1 ? '<span class="rk-shn" aria-hidden="true"></span>' : ''}<span class="no">${rank}</span><span class="nm"><b>${menu}</b><small>${sub}</small></span><span class="bar"><i style="width:${Math.round(n / 14 * 100)}%"></i></span><span class="cnt">${n}回</span></div>`).join('')}</div></div>
      <div class="row"><button type="button" class="btn outline grow" data-act="rkDemo">${icon('refresh', 'sm')}もう一度見る</button>
        ${rkEdit ? '<button type="button" class="btn ghost" data-act="rkReset">はじめに戻す</button>' : ''}</div>
      <p class="small muted" style="margin-bottom:0">はじめの値：${patName(RANK_DEFAULT.pat)}・${RK_ROWS.map(([k]) => fmtMs(RANK_DEFAULT[k])).join('・')}</p>
    </div>`;
}
function setRk(k, v, demo) {
  const r = rankSettings();
  r[k] = v;
  saveRankSettings(r);
  const inp = el.querySelector(`[data-rk="${k}"]`);
  if (inp && Number(inp.value) !== v) inp.value = v;
  const out = el.querySelector(`[data-rkout="${k}"]`);
  if (out) out.textContent = fmtMs(v);
  if (demo) playRankDemo();
}
function playRankDemo() {
  const list = el.querySelector('.rk-tune .rk-prev .rk-list');
  if (!list) return;
  playRank(list, 0);
  keepShining(list, 0);
}

/** 自分の色：3つまで（枠1〜3）。もとにするテーマを選び、4色を変える（ほかの色は自動で作る）。
 *  「元に戻す」は、いま選んでいる「もとにするテーマ」の色に戻す。マイページのテーマに「自分の色1〜3」として出る（この端末だけ） */
function ccFirstSlot() {
  const k = customSlotOf(currentThemeId());
  if (k >= 0) return k;
  const e = loadCustomSlots().findIndex((v) => !v);
  return e >= 0 ? e : 0;
}
function ccInit(slot) {
  const saved = loadCustomSlots()[slot];
  if (saved) return Object.assign({}, saved, { base: saved.base || '' });
  const cur = currentThemeId();
  const base = customSlotOf(cur) === slot ? DEFAULT_THEME : cur;
  return Object.assign(fourColorsOf(base), { base });
}
function customColorCard() {
  if (ccSlot === null) ccSlot = ccFirstSlot();
  if (!ccDraft) ccDraft = ccInit(ccSlot);
  const v = ccDraft;
  const slots = loadCustomSlots();
  const myId = 'custom' + (ccSlot + 1);
  const using = currentThemeId() === myId;
  const bases = themeList().filter((t) => t.id !== myId);
  return `<div class="card cc-card"><div class="card-title">${icon('sparkle')}自分の色（この端末だけ）</div>
      <p class="small muted" style="margin-top:0">3つまで作れます。もとにするテーマを選んで、4つの色を変えます（薄い色・濃い色は自動で作ります）。マイページのテーマに「自分の色」として出ます。</p>
      <div class="seg sm cc-slots" style="margin:0 0 10px">${Array.from({ length: CUSTOM_SLOTS }, (_, i) => {
        const sv = slots[i];
        const use = currentThemeId() === 'custom' + (i + 1);
        return `<button type="button" class="${i === ccSlot ? 'on' : ''}" data-act="ccSlot" data-v="${i}">${sv ? `<i class="cc-dot" style="background:${sv.pri}"></i>` : ''}自分の色${i + 1}${sv ? (use ? '<span class="cc-use-tag">使用中</span>' : '') : '<span class="cc-empty">（空き）</span>'}</button>`;
      }).join('')}</div>
      <div class="cc-lb">もとにするテーマ</div>
      <div class="theme-grid cc-bases">${bases.map((t) => ccBaseSwatch(t, t.id === v.base)).join('')}</div>
      <div class="cc-lb">色を変える</div>
      <div class="cc-grid">${[['pri', 'ヘッダー・メイン'], ['em', '強調色（金額）'], ['ok', '決定ボタン'], ['bg', '背景']].map(([k, l]) =>
        `<button type="button" class="cc-pick" data-act="ccPick" data-k="${k}" aria-label="${l}を選ぶ"><span class="cc-sw" data-cc="${k}" style="background:${v[k]}"></span><span class="cc-pl">${l}<small>${v[k].toUpperCase()}</small></span></button>`).join('')}</div>
      <div class="cc-prev">${ccPreviewHtml(v)}</div>
      <div class="row cc-reset-row"><button type="button" class="btn sm ghost" data-act="ccReset" ${v.base || slots[ccSlot] ? '' : 'disabled'}>${icon('refresh', 'sm')}元に戻す</button>
        <span class="small muted">${v.base ? `いま選んでいるテーマ「${esc(themeOf(v.base).name)}」の色に戻します` : '保存していた色に戻します'}</span></div>
      <div class="cc-use">${using ? `<div class="cc-using">${icon('checkCircle', 'sm')}いま「自分の色${ccSlot + 1}」を使っています</div>` : ''}
        <button type="button" class="btn ok block xl" data-act="ccUse">${icon('check')}${using ? 'この色に変える' : `自分の色${ccSlot + 1}として使う`}</button></div>
    </div>`;
}
function ccBaseSwatch(t, on) {
  const c = t.c;
  return `<button type="button" class="theme-sw ${on ? 'on' : ''}" data-act="ccBase" data-v="${t.id}" aria-pressed="${on}">
    <span class="ts-prev" style="background:${c.bg};border-color:${c.line}">
      <span class="ts-hd" style="background:${c.hd}"></span>
      <span class="ts-row"><i style="background:${c.pr}"></i><i style="background:${c.okBtn || c.ok}"></i><i style="background:${c.em}"></i></span>
      <span class="ts-card" style="background:${c.card};border-color:${c.line}"><b style="color:${c.em}">450円</b></span>
    </span>
    <span class="ts-nm">${on ? icon('check', 'sm') : ''}${esc(t.name)}</span></button>`;
}
function ccPreviewHtml(v) {
  const c = buildCustomTheme(v, ccSlot || 0).c;
  return `<div class="cc-ph" style="background:${c.hd};color:${c.hi}">見本：お弁当注文</div>
    <div class="cc-pb" style="background:${c.bg};color:${c.ink}"><span style="font-size:12px;color:${c.sub}">合計</span><b style="color:${c.em};font-size:18px">3,250円</b>
      <span class="cc-btn" style="background:${c.okBtn};color:${c.onOkBtn}">注文する</span></div>`;
}
let ccDraft = null;
let ccSlot = null;

/** 値を保存してすぐ反映（画面は描き直さない＝スライダーを動かしている途中でも止まらない） */
function setFade(k, v, demo) {
  const f = fadeSettings();
  f[k] = v;
  saveFadeSettings(f);
  const r = el.querySelector(`[data-fade="${k}"]`);
  if (r && Number(r.value) !== v) r.value = v;
  const out = el.querySelector(`[data-out="${k}"]`);
  if (out) out.textContent = fmtMs(v);
  if (demo) playFadeDemo();
}

function playFadeDemo() { fadeUpList(el.querySelector('.fade-tune .demo-grid'), false); }
