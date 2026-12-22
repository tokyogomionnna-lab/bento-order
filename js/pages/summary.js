/**
 * pages/summary.js — 発注一覧（店ごとの集計・電話注文の確認・締め切り・取消）
 */
import { state, shop, ordersOn, isAdmin, isAdminDevice, loadChecks, saveChecks, local } from '../store.js';
import { KEYS } from '../config.js';
import { write } from '../api.js';
import { onSwipe } from '../swipe.js';
import { reelSwap, reelHtml, pad2 } from '../reel.js';
import { esc, todayKey, monthStart, monthEnd, addDays, fmtFull, fmtMD, yen, shortName, parseKey, WEEK } from '../util.js';
import { icon } from '../icons.js';
import { openSheet, confirmBox, alertBox, withBusy, retryProgress, showError, toast, animate } from '../ui.js';
import { ensureAdmin } from '../guard.js';
import { countTotal } from '../countUp.js';
import { optTags, calendarHtml } from './shared.js';

let el = null;
let date = '';
let bulkMode = false;
let bulkSel = new Set();
const tempUnlocked = new Set();
// 新しい形：「名前を全部出す」（全部の行を裏返して注文した人を出す）。日付を変えたり、ほかのタブへ移ったら元に戻す
let allNames = false;
let gids = new Map(); // 描画ごとの短い番号 → お弁当のキー
// 次の描画で付けるアニメーション（操作したときだけ）
const fx = { scroll: '', foot: false, pop: '' };

export const summaryPage = {
  id: 'summary',
  init(root) {
    el = root;
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    // 左右に払って日付を1日ずつ変える（中身が指について動き、横にスライドして入れ替わる）
    onSwipe(el, {
      move: (dx) => {
        const sc = el.querySelector('.page-scroll');
        if (!sc) return;
        const can = dx < 0 ? canDay(1) : canDay(-1);
        sc.style.transition = 'none';
        sc.style.transform = `translateX(${can ? dx : dx * 0.25}px)`;
      },
      end: (dir) => {
        const sc = el.querySelector('.page-scroll');
        if (!sc) return;
        const step = -dir; // 左へ払う → 次の日
        if (!dir || !canDay(step)) {
          sc.style.transition = 'transform .22s var(--ease-out)';
          sc.style.transform = '';
          return;
        }
        sc.style.transition = 'transform .16s ease-in, opacity .16s';
        sc.style.transform = `translateX(${dir * 100}%)`;
        sc.style.opacity = '0';
        setTimeout(() => { fx.scroll = step > 0 ? 'slide-in-r' : 'slide-in-l'; setDate(addDays(date, step)); }, 160);
      }
    });
  },
  show() { allNames = false; setDate(todayKey()); },
  refresh() { render(); },
  setDate
};

function setDate(k) {
  if (k !== date) {
    bulkMode = false; bulkSel = new Set(); allNames = false;
    if (!fx.scroll) fx.scroll = date ? (k > date ? 'slide-r' : 'slide-l') : '';
  }
  date = k;
  render();
}

/** 前後の日へ動けるか（矢印のボタンと同じ範囲） */
function canDay(step) {
  const t = todayKey();
  const k = addDays(date, step);
  return step < 0 ? k >= monthStart(t, -1) : k <= monthEnd(t, 1);
}

/** 新しい形の日付：12月12日（土） */
function mdSegs(k) { const d = parseKey(k); return [pad2(d.getMonth() + 1), '月', pad2(d.getDate()), '日（', WEEK[d.getDay()], '）']; }
let prevMd = null, prevMdKey = '';
/** お店の色（注文画面のお店のアイコンと同じ計算） */
function shopHue(name) {
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

function lockedView() {
  return state.locked.has(date) || (date < todayKey() && !tempUnlocked.has(date));
}

/** 確認チェック（端末に保存した値 → なければサーバーの値） */
function checksFor(orders) {
  const saved = loadChecks(date);
  const map = {};
  orders.forEach((o) => { map[o.id] = Object.prototype.hasOwnProperty.call(saved, o.id) ? !!saved[o.id] : !!o.confirmed; });
  return map;
}

/* ---------- 新しい形：お弁当ごとの確認チェック ----------
 * チェックしたとき、そのお弁当の個数（と表示に使う名前など）を端末に覚えておく（checks のキー「日付|g」）。
 * いまの個数がチェックしたときの個数と違えば、チェックを外した状態にして「個数が変わりました」と出す。
 * 全員が取り消して 0個 になったお弁当も、チェックしてあれば「0個」の行として残して知らせる。
 * 人ごとのチェック（締め切りでサーバーに送る形）も、お弁当のチェックに合わせて付け外しする。 */
const isNew = () => document.documentElement.classList.contains('ui-new');
const gStoreKey = () => date + '|g';
const loadG = () => loadChecks(gStoreKey());
const saveG = (m) => saveChecks(gStoreKey(), m);
const gKeyOf = (o) => o.shopId + '\u0001' + o.label + '\u0001' + o.price;
function groupState(key, list, checks, gmap, locked) {
  if (locked) return { on: list.length > 0 && list.every((o) => checks[o.id]) };
  const rec = gmap[key];
  if (rec) return rec.n === list.length ? { on: true } : { on: false, changed: true, was: rec.n };
  return { on: list.length > 0 && list.every((o) => checks[o.id]) };
}
function gid(key) {
  const id = 'g' + gids.size;
  gids.set(id, key);
  return id;
}

/** 右下の名前ボタン：下の操作（電話注文を完了する など）のすぐ上に置き、一覧をスクロールしている間は薄くする */
let fabTimer = 0;
function placeFab() {
  const b = el.querySelector('.names-fab');
  if (!b) return;
  const ft = el.querySelector('.page-foot');
  b.style.bottom = ((ft ? ft.offsetHeight : 0) + 12) + 'px';
  const sc = el.querySelector('.page-scroll');
  if (sc) sc.addEventListener('scroll', () => { b.classList.add('dim'); clearTimeout(fabTimer); fabTimer = setTimeout(() => b.classList.remove('dim'), 650); }, { passive: true });
}

function render() {
  if (!el || !state.snap) return;
  gids = new Map();
  const nu = isNew();
  const gmap = nu ? loadG() : {};
  const t = todayKey();
  const locked = lockedView();
  const orders = ordersOn(date);
  if (bulkMode && locked) { bulkMode = false; bulkSel = new Set(); }
  bulkSel.forEach((id) => { if (!orders.some((o) => o.id === id)) bulkSel.delete(id); });
  const checks = checksFor(orders);
  const shopOrders = orders.filter((o) => !o.isNone);
  const noneOrders = orders.filter((o) => o.isNone);
  const minD = monthStart(t, -1), maxD = monthEnd(t, 1);

  // 上：日付（前日・翌日は1タップ）と合計
  let h = `<div class="date-row">
      <button type="button" class="icon-btn boxed" data-act="prevDay" ${addDays(date, -1) < minD ? 'disabled' : ''} aria-label="前の日">${icon('chevronLeft')}</button>
      <button type="button" class="date-btn ${date === t ? '' : 'other'}" data-act="pickDate">${icon('calendar', 'sm')}${date === t ? '<span class="d-today">今日 </span>' : ''}<span class="d-full">${fmtFull(date)}</span><span class="d-md">${reelHtml(mdSegs(date))}</span><span class="d-today2 ${date === t ? 'is' : ''}" data-t="今日" aria-hidden="true"></span><span class="d-dd">${icon('chevronDown', 'sm')}</span></button>
      <button type="button" class="icon-btn boxed" data-act="nextDay" ${addDays(date, 1) > maxD ? 'disabled' : ''} aria-label="次の日">${icon('chevronRight')}</button>
    </div>
    <div class="info-row">${icon('clipboard', 'sm')}<span class="grow"><span class="i-lb">合計</span> <b class="i-n">${shopOrders.length}個</b><span class="i-sep">・</span><span class="i-y">${yen(shopOrders.reduce((a, o) => a + o.price, 0))}</span>${noneOrders.length ? `<span class="i-none">・注文なし ${noneOrders.length}人</span>` : ''}</span>
      ${locked ? `<span class="badge gray">${icon('lock')}締め切り済み</span>` : ''}
      ${!locked && orders.length && isAdminDevice() && !bulkMode ? `<button type="button" class="btn sm outline-danger" data-act="bulkOn" aria-label="まとめて取消">${icon('trash', 'sm')}まとめて取消</button>` : ''}
    </div>`;

  // 中：店ごと → 弁当（オプション込み・価格）ごと
  let body = '';
  if (!orders.length) body = `<div class="empty">${icon('clipboard')}注文はありません</div>`;
  const byShop = new Map();
  shopOrders.forEach((o) => {
    if (!byShop.has(o.shopId)) byShop.set(o.shopId, { name: o.shopName, list: [] });
    byShop.get(o.shopId).list.push(o);
  });
  // 新しい形：チェックした後に全員が取り消したお弁当（0個）も、お店の中に残して知らせる
  const ghosts = new Map();
  if (nu && !locked) {
    const live = new Set(shopOrders.map(gKeyOf));
    Object.keys(gmap).forEach((k) => {
      if (live.has(k)) return;
      const r = gmap[k];
      if (!r || !r.shopId) return;
      if (!byShop.has(r.shopId)) byShop.set(r.shopId, { name: r.shopName, list: [] });
      if (!ghosts.has(r.shopId)) ghosts.set(r.shopId, []);
      ghosts.get(r.shopId).push(Object.assign({ key: k }, r));
    });
  }
  const shopOrder = state.shops.map((x) => x.id);
  Array.from(byShop.keys()).sort((a, b) => {
    const ia = shopOrder.indexOf(a), ib = shopOrder.indexOf(b);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  }).forEach((sid) => {
    const g = byShop.get(sid);
    const s = shop(sid);
    const groups = new Map();
    g.list.forEach((o) => {
      const key = o.label + '\u0001' + o.price;
      if (!groups.has(key)) groups.set(key, { menu: o.menu, options: o.options, price: o.price, list: [] });
      groups.get(key).list.push(o);
    });
    const total = g.list.reduce((a, o) => a + o.price, 0);
    const gh = ghosts.get(sid) || [];
    // 確認の数：今の形は人ごと、新しい形はお弁当ごと
    const allN = nu ? groups.size + gh.length : g.list.length;
    const done = nu ? Array.from(groups.entries()).filter(([k, gr]) => groupState(sid + '\u0001' + k, gr.list, checks, gmap, locked).on).length
      : g.list.filter((o) => checks[o.id]).length;
    body += `<div class="shop-card" style="--h:${shopHue(s ? s.name : g.name)}">
        <div class="sc-head"><span class="nm"><span class="n1">${icon('store', 'sm')}${esc(s ? s.name : g.name)}</span>
            ${s && s.phone ? `<a class="tel" href="tel:${esc(s.phone.replace(/[^\d+]/g, ''))}">${icon('phone', 'sm')}${esc(s.phone)}</a>` : ''}</span>
          <span class="sc-r"><span class="sc-sum"><span class="ss-n">${g.list.length}個</span> <span class="ss-y">${yen(total)}</span></span>
            ${!locked && !bulkMode && allN ? `<span class="badge ${done === allN ? 'ok' : 'gray'}" data-badge="${esc(sid)}">確認 ${done}/${allN}</span><span class="sc-prog" data-prog="${esc(sid)}"><i style="width:${Math.round(done / allN * 100)}%"></i></span>` : ''}</span>
          <button type="button" class="btn sm outline" data-act="copy" data-id="${esc(sid)}" aria-label="LINE用の文章をコピー">${icon('copy', 'sm')}コピー</button></div>`;
    if (nu) {
      groups.forEach((gr, k) => { body += bentoRow(sid + '\u0001' + k, gr, checks, gmap, locked); });
      gh.forEach((r) => { body += ghostRow(r); });
      body += '</div>';
      return;
    }
    groups.forEach((gr) => {
      body += `<div class="sc-group"><div class="bh"><span class="t">${esc(gr.menu)}${optTags(gr.options)} <span class="small muted">${yen(gr.price)}</span></span><span class="n">×${gr.list.length}</span></div><div class="people">`;
      gr.list.forEach((o) => { body += personChip(o, checks, locked); });
      body += '</div></div>';
    });
    body += '</div>';
  });
  if (noneOrders.length) {
    body += `<div class="shop-card none"><div class="sc-head"><span class="nm muted">${icon('ban', 'sm')}注文なし<span class="none-n">${noneOrders.length}人</span></span></div><div class="people">`;
    noneOrders.forEach((o) => { body += personChip(o, null, locked); });
    body += '</div></div>';
  }
  const fab = nu && shopOrders.length;
  h += `<div class="page-scroll ${fab ? 'has-fab' : ''}">${body}</div>`;
  // 新しい形：名前を出すボタンは右下に浮かせる（親指で押しやすい位置。下の操作の上）
  if (fab) h += `<button type="button" class="names-fab ${allNames ? 'on' : ''}" data-act="namesAll" aria-pressed="${allNames}" aria-label="${allNames ? 'お弁当の表示に戻す' : '注文した人の名前を全部出す'}">${icon('users')}<span>名前</span></button>`;

  // 下：締め切り・まとめて取消
  if (bulkMode) {
    h += `<div class="page-foot bulk"><div class="ttl">${nu ? '取り消すお弁当（四角）か人（👥）を選んでください' : '取り消す人をタップして選んでください'}</div>
        <div class="row"><button type="button" class="btn ghost sm grow" data-act="bulkAll">全員選択</button><button type="button" class="btn ghost sm grow" data-act="bulkNone">選択解除</button><button type="button" class="btn ghost sm grow" data-act="bulkOff">やめる</button></div>
        <button type="button" class="btn danger block" data-act="bulkExec" ${bulkSel.size ? '' : 'disabled'}>${icon('trash')}${bulkSel.size ? `選んだ${bulkSel.size}件を取り消す` : '取り消す人を選んでください'}</button></div>`;
  } else if (locked) {
    h += `<div class="page-foot"><div class="row"><span class="grow small muted">${icon('lock', 'sm')} 過去・締め切り済みの記録です（閲覧のみ）</span>
        <button type="button" class="btn outline" data-act="unlock">${icon('unlock', 'sm')}締め切りを解除</button></div></div>`;
  } else {
    h += `<div class="page-foot"><button type="button" class="btn ok block xl" data-act="lock">${icon('phone', 'lg')}電話注文を完了する</button></div>`;
  }
  el.innerHTML = h;
  placeFab();
  // 新しい形：大きな合計をカウントアップ（アプリを開いて初回だけ。取消などで変わったら短く。日付を変えたときは動かさない）
  countTotal(el.querySelector('.info-row .i-y'), 'summary', date, shopOrders.reduce((a, o) => a + o.price, 0));
  if (fx.scroll) {
    animate(el.querySelector('.page-scroll'), fx.scroll);
    // 今の形だけ、日付のボタン全体を入れ替える動き（新しい形は変わった数字だけがリールで動き、ほかは一切動かない）
    if (!document.documentElement.classList.contains('ui-new')) animate(el.querySelector('.date-btn'), 'swap');
  }
  // 新しい形：日付の文字はスロットのリールのように、変わった文字だけ縦に入れ替わる（次の日＝下から上がる）
  const segsNow = mdSegs(date);
  if (prevMd && prevMd.join('') !== segsNow.join('')) reelSwap(el.querySelector('.date-btn .d-md'), prevMd, segsNow, prevMdKey < date ? 1 : -1);
  prevMd = segsNow; prevMdKey = date;
  if (fx.foot) animate(el.querySelector('.page-foot'), 'swap');
  if (fx.pop) animate(el.querySelector(fx.pop), 'pop');
  fx.scroll = ''; fx.foot = false; fx.pop = '';
  if (nu) fitPeople(el);
}

/** 新しい形：お弁当の行。表＝チェック・お弁当名・個数（行のどこを押してもチェックが付く・外れる）、
 *  裏＝お弁当名・オプション・金額と注文した人（×で取消）。「名前を全部出す」で全部の行が同時に裏返る。行の高さは変わらない。
 *  名前を出しているときは、行を押してもチェックは変わらない（×を押そうとして変わらないように） */
function bentoRow(key, gr, checks, gmap, locked) {
  const id = gid(key);
  const st = groupState(key, gr.list, checks, gmap, locked);
  const n = gr.list.length;
  const ck = `<span class="bx-ck ${st.on ? 'on' : ''}" aria-hidden="true">${icon('check')}</span>`;
  const sub = st.changed
    ? `<span class="bx-chg">${icon('alert', 'sm')}チェック後に${st.was}個→${n}個に変わりました</span>`
    : `<span class="bx-s">${optTags(gr.options)}<span class="bx-p">${yen(gr.price)}</span></span>`;
  const people = gr.list.map((o) => bentoPerson(o, locked)).join('') + `<button type="button" class="bp bp-more gone" data-act="gAll" data-g="${id}"></button>`;
  const front = locked
    ? `<div class="bx-f">${ck}`
    : `<div class="bx-f" data-act="gCheck" data-g="${id}" role="button" tabindex="0" aria-pressed="${st.on}" aria-label="${esc(gr.menu)}の確認チェック">${ck}`;
  return `<div class="bx ${allNames ? 'flip' : ''} ${st.on ? 'on' : ''} ${st.changed ? 'chg' : ''}" data-g="${id}">
      ${front}<div class="bx-t"><b class="bx-m">${esc(gr.menu)}</b>${sub}</div>
        <span class="bx-n">${n}<small>個</small></span></div>
      <div class="bx-b"><div class="bx-bl"><b class="bx-bm">${esc(gr.menu)}</b><span class="bx-s">${optTags(gr.options)}<span class="bx-p">${yen(gr.price)}</span></span></div>
        <div class="bx-ppl">${people}</div></div>
    </div>`;
}
function bentoPerson(o, locked) {
  const proxy = o.operator ? `<span class="proxy">[${esc(o.operator)}]</span>` : '';
  const del = locked ? '' : `<button type="button" class="del" data-act="cancel" data-id="${esc(o.id)}" aria-label="${esc(shortName(o.name))}さんの注文を取り消す">${icon('x', 'sm')}</button>`;
  return `<span class="bp ${del ? '' : 'nodel'}" data-chip="${esc(o.id)}"><b>${esc(shortName(o.name))}</b>${proxy}${del}</span>`;
}
/** チェックした後に全員が取り消して 0個 になったお弁当。お店への連絡を直したら、チェックを押すと消える */
function ghostRow(r) {
  const id = gid(r.key);
  return `<div class="bx ghost chg" data-g="${id}">
      <div class="bx-f" data-act="gCheck" data-g="${id}" role="button" tabindex="0" aria-label="確認した（この行を消す）"><span class="bx-ck" aria-hidden="true">${icon('check')}</span>
        <div class="bx-t"><b class="bx-m">${esc(r.menu || '')}${r.options ? optTags(r.options) : ''}</b><span class="bx-chg">${icon('alert', 'sm')}チェック後に${r.n}個→0個に変わりました</span></div>
        <span class="bx-n">0<small>個</small></span></div></div>`;
}
/** 裏（名前）に入りきらない人は隠して「ほか○人」にする。押すと全員の一覧が出る */
function fitPeople(root) {
  root.querySelectorAll('.bx-ppl').forEach((box) => {
    const chips = [...box.querySelectorAll('.bp:not(.bp-more)')];
    const more = box.querySelector('.bp-more');
    chips.forEach((c) => c.classList.remove('gone'));
    more.classList.add('gone');
    if (!box.clientHeight) return;
    const over = (c) => c.offsetTop + c.offsetHeight > box.clientHeight + 1;
    if (!chips.some(over)) return;
    more.classList.remove('gone');
    let hidden = 0;
    for (let i = chips.length - 1; i >= 0; i--) {
      more.textContent = `ほか${hidden}人`;
      if (!chips.some((c) => !c.classList.contains('gone') && over(c)) && !over(more)) break;
      chips[i].classList.add('gone'); hidden++;
      more.textContent = `ほか${hidden}人`;
    }
    more.textContent = `ほか${hidden}人`;
  });
}
/**
 * 新しい形：名前を選んで取り消す別ページ。
 *  key あり＝「ほか○人」から（そのお弁当を頼んだ人だけ）。key なし＝まとめて取消（全部のお店・お弁当・注文なしの人）。
 *  名前そのものがボタンで、押すと選ぶ・もう一度で外す。上に「全員選択」「選択解除」、下に「キャンセル」「選んだ○人を取り消す」。
 *  締め切った日は見るだけ（選べない）。
 */
function openPeoplePage(key) {
  const orders = ordersOn(date);
  const locked = lockedView();
  const shopOrders = orders.filter((o) => !o.isNone && (!key || gKeyOf(o) === key));
  const noneOrders = key ? [] : orders.filter((o) => o.isNone);
  if (!shopOrders.length && !noneOrders.length) return;
  const sel = new Set();
  const ids = shopOrders.concat(noneOrders).map((o) => o.id);
  const chip = (o) => `<button type="button" class="pp-n" data-act="ppTog" data-id="${esc(o.id)}" ${locked ? 'disabled' : ''}><b>${esc(shortName(o.name))}</b>${o.operator ? `<small>[${esc(o.operator)}]</small>` : ''}</button>`;
  let body = '';
  const byShop = new Map();
  shopOrders.forEach((o) => { if (!byShop.has(o.shopId)) byShop.set(o.shopId, { name: o.shopName, groups: new Map() }); const g = byShop.get(o.shopId).groups; const k = gKeyOf(o); if (!g.has(k)) g.set(k, []); g.get(k).push(o); });
  byShop.forEach((s) => {
    if (!key) body += `<div class="pp-shop">${icon('store', 'sm')}${esc(s.name)}</div>`;
    s.groups.forEach((list) => {
      const o = list[0];
      body += `<div class="pp-g"><div class="pp-gh"><b>${esc(o.menu)}</b>${optTags(o.options)}<span class="pp-p">${yen(o.price)}</span><span class="pp-c">${list.length}個</span></div><div class="pp-ns">${list.map(chip).join('')}</div></div>`;
    });
  });
  if (noneOrders.length) body += `<div class="pp-shop none">${icon('ban', 'sm')}注文なし</div><div class="pp-g"><div class="pp-ns">${noneOrders.map(chip).join('')}</div></div>`;
  const title = key ? `${shopOrders[0].menu}（${shopOrders.length}個）` : `${fmtMD(date)} の注文を取り消す`;
  const top = locked ? `<p class="small muted" style="margin-top:0">${icon('lock', 'sm')} 締め切り済みのため、見るだけです</p>`
    : `<div class="pp-top"><span class="pp-cnt">選んだ人 <b>0</b>人</span><button type="button" class="btn sm ghost" data-act="ppAll">全員選択</button><button type="button" class="btn sm ghost" data-act="ppNone">選択解除</button></div>`;
  const handle = openSheet({
    title,
    cls: 'pp-sheet',
    html: top + `<div class="pp">${body}</div>`,
    actions: locked ? [{ label: '閉じる', kind: 'ghost', value: false }]
      : [{ label: 'キャンセル', kind: 'ghost', value: false }, { label: '名前を選んでください', kind: 'danger', value: 'exec', disabled: true }],
    onAction: (v, btn, h) => {
      if (v === 'ppTog') { const id = btn.getAttribute('data-id'); if (sel.has(id)) sel.delete(id); else sel.add(id); paint(); return false; }
      if (v === 'ppAll') { ids.forEach((id) => sel.add(id)); paint(); return false; }
      if (v === 'ppNone') { sel.clear(); paint(); return false; }
      if (v === 'exec') { if (sel.size) peopleCancel([...sel], h); return false; }
      return true;
    }
  });
  function paint() {
    const r = handle.el;
    r.querySelectorAll('.pp-n').forEach((b) => { const on = sel.has(b.getAttribute('data-id')); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const c = r.querySelector('.pp-cnt b'); if (c) c.textContent = sel.size;
    const ex = r.querySelector('.sheet-actions .btn.danger');
    if (ex) { ex.disabled = !sel.size; ex.querySelector('span').textContent = sel.size ? `${sel.size}人を取り消す` : '名前を選んでください'; }
  }
  paint();
}
/** 別ページで選んだ人を取り消す。1人なら1件の取消（確認の画面つき）、2人以上ならまとめて取消（管理者） */
async function peopleCancel(idList, handle) {
  if (idList.length === 1) { handle.close(); cancelOne(idList[0]); return; }
  bulkSel = new Set(idList);
  const ok = await bulkCancel();
  if (ok) handle.close();
}
/** お弁当のチェックを付ける・外す（人ごとのチェックも合わせる） */
function toggleGroup(key) {
  const orders = ordersOn(date);
  const list = orders.filter((o) => !o.isNone && gKeyOf(o) === key);
  const gmap = loadG();
  const map = checksFor(orders);
  if (!list.length) { delete gmap[key]; saveG(gmap); render(); return; } // 0個の行：確認したので消す
  const on = groupState(key, list, map, gmap, false).on;
  if (on) {
    delete gmap[key];
    list.forEach((o) => { map[o.id] = false; });
  } else {
    const o = list[0];
    gmap[key] = { n: list.length, shopId: o.shopId, shopName: o.shopName, menu: o.menu, options: o.options || [], price: o.price };
    list.forEach((x) => { map[x.id] = true; });
  }
  saveG(gmap);
  saveChecks(date, map);
  fx.pop = `.bx[data-g="${[...gids].find(([, k]) => k === key)?.[0] || ''}"] .bx-ck`;
  render();
}

function personChip(o, checks, locked) {
  const proxy = o.operator ? `<span class="proxy">[${esc(o.operator)}]</span>` : '';
  if (bulkMode) {
    const on = bulkSel.has(o.id);
    return `<span class="person bulk ${on ? 'on' : ''}" data-act="bulkToggle" data-id="${esc(o.id)}" data-chip="${esc(o.id)}">${icon(on ? 'checkSquare' : 'square')}<b>${esc(shortName(o.name))}</b>${proxy}</span>`;
  }
  const del = locked ? '' : `<button type="button" class="del" data-act="cancel" data-id="${esc(o.id)}" aria-label="取り消す">${icon('x', 'sm')}</button>`;
  if (!checks) return `<span class="person" data-chip="${esc(o.id)}"><b style="padding:3px 0">${esc(shortName(o.name))}</b>${proxy}${del}</span>`;
  const c = checks[o.id];
  return `<span class="person ${c ? 'checked' : ''}" data-chip="${esc(o.id)}"><label><input type="checkbox" data-check="${esc(o.id)}" ${c ? 'checked' : ''} ${locked ? 'disabled' : ''}>${esc(shortName(o.name))}</label>${proxy}${del}</span>`;
}

/* ---------- 操作 ---------- */

function onChange(ev) {
  const t = ev.target;
  if (!t.hasAttribute('data-check')) return;
  const orders = ordersOn(date);
  const map = checksFor(orders);
  map[t.getAttribute('data-check')] = t.checked;
  saveChecks(date, map);
  t.closest('.person').classList.toggle('checked', t.checked);
  animate(t, 'pop');
  // 店ごとの「確認 n/m」を更新する（画面全体は描き直さない）
  const o = orders.find((x) => x.id === t.getAttribute('data-check'));
  const badge = o && el.querySelector(`[data-badge="${o.shopId}"]`);
  if (badge) {
    const list = orders.filter((x) => !x.isNone && x.shopId === o.shopId);
    const done = list.filter((x) => map[x.id]).length;
    badge.textContent = `確認 ${done}/${list.length}`;
    const bar = el.querySelector(`[data-prog="${o.shopId}"] i`);
    if (bar) bar.style.width = Math.round(done / list.length * 100) + '%';
    badge.className = 'badge ' + (done === list.length ? 'ok' : 'gray');
    animate(badge, 'pop');
  }
}

function onClick(ev) {
  const a = ev.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const act = a.getAttribute('data-act');
  const id = a.getAttribute('data-id');
  if (act === 'pickDate') openDatePicker();
  else if (act === 'prevDay') setDate(addDays(date, -1));
  else if (act === 'nextDay') setDate(addDays(date, 1));
  else if (act === 'copy') copyLine(id);
  else if (act === 'cancel') cancelOne(id);
  else if (act === 'lock') lockDay();
  else if (act === 'unlock') unlockDay();
  else if (act === 'bulkOn') ensureAdmin().then((ok) => {
    if (!ok) return;
    if (isNew()) { openPeoplePage(null); return; } // 新しい形：全部のお店・お弁当・注文なしの人を別ページで選んで取り消す
    bulkMode = true; bulkSel = new Set(); fx.foot = true; render();
  });
  else if (act === 'namesAll') {
    // 名前を全部出す／戻す：全部の行が同時に裏返る
    allNames = !allNames;
    a.classList.toggle('on', allNames);
    a.setAttribute('aria-pressed', String(allNames));
    a.setAttribute('aria-label', allNames ? 'お弁当の表示に戻す' : '注文した人の名前を全部出す');
    el.querySelectorAll('.bx:not(.ghost)').forEach((r) => r.classList.toggle('flip', allNames));
    if (allNames) fitPeople(el);
  }
  else if (act === 'bulkOff') { bulkMode = false; bulkSel = new Set(); fx.foot = true; render(); }
  else if (act === 'bulkAll') { ordersOn(date).forEach((o) => bulkSel.add(o.id)); render(); }
  else if (act === 'bulkNone') { bulkSel = new Set(); render(); }
  else if (act === 'bulkToggle') { if (bulkSel.has(id)) bulkSel.delete(id); else bulkSel.add(id); fx.pop = `[data-chip="${id}"]`; render(); }
  else if (act === 'bulkExec') bulkCancel();
  else if (act === 'gCheck' || act === 'gAll') {
    const key = gids.get(a.getAttribute('data-g'));
    if (!key) return;
    if (act === 'gCheck') { if (!a.closest('.bx.flip')) toggleGroup(key); } // 名前を出しているときは変えない
    else openPeoplePage(key);
  }
}

function openDatePicker() {
  const t = todayKey();
  const minM = monthStart(t, -1), maxM = monthStart(t, 1);
  let month = monthStart(date, 0);
  if (month < minM) month = minM;
  if (month > maxM) month = maxM;
  const body = () => {
    const days = new Set(state.orders.filter((o) => !o.isNone).map((o) => o.date));
    const d0 = parseKey(month);
    return `<div class="cal-nav">
        ${month > minM ? `<button type="button" class="icon-btn" data-act="m" data-d="-1">${icon('chevronLeft')}</button>` : '<span class="spacer"></span>'}
        <b>${d0.getFullYear()}年 ${d0.getMonth() + 1}月</b>
        ${month < maxM ? `<button type="button" class="icon-btn" data-act="m" data-d="1">${icon('chevronRight')}</button>` : '<span class="spacer"></span>'}
      </div>` + calendarHtml(month, (k) => ({
      cls: k === date ? 'sel' : '',
      act: `data-act="pick" data-k="${k}"`,
      html: days.has(k) ? '<span class="mk big-dot"></span>' : ''
    })) + '<p class="small muted center" style="margin-top:8px"><span class="big-dot inline"></span> は注文がある日</p>';
  };
  const h = openSheet({
    title: '日付を選ぶ',
    html: body(),
    actions: [{ label: '今日にする', kind: 'ghost', value: 'today' }],
    onAction: (v, btn) => {
      if (v === 'today') { setDate(t); return true; }
      if (v === 'm') {
        const d = Number(btn.getAttribute('data-d'));
        month = monthStart(month, d);
        h.el.querySelector('.sheet-body').innerHTML = body();
        animate(h.el.querySelector('.cal'), d > 0 ? 'slide-r' : 'slide-l');
        return false;
      }
      if (v === 'pick') { fx.scroll = 'swap'; setDate(btn.getAttribute('data-k')); h.close(); }
      return false;
    }
  });
}

/** LINE注文用の文章（全角スペースは旧アプリと同じ書式） */
export function buildLineText(k, shopId) {
  const list = ordersOn(k).filter((o) => o.shopId === shopId);
  const groups = new Map();
  list.forEach((o) => {
    const key = o.label + '\u0001' + o.price;
    if (!groups.has(key)) groups.set(key, { label: o.label, price: o.price, count: 0 });
    groups.get(key).count++;
  });
  const d = parseKey(k);
  const lines = Array.from(groups.values()).map((g) => `${g.price}円の${g.label.replace(' (', '(')}　${g.count}個`);
  return [state.settings.lineHeader, '', `${d.getMonth() + 1}/${d.getDate()}(${WEEK[d.getDay()]})分注文`, lines.join('\n'), '', `合計　${list.length}個`, '', 'よろしくお願いします。'].join('\n');
}

async function copyLine(shopId) {
  const text = buildLineText(date, shopId);
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
    else throw new Error('no clipboard');
    toast('コピーしました', 'ok');
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    ta.remove();
    if (ok) toast('コピーしました', 'ok');
    else openSheet({ title: 'LINE注文文', html: `<p class="small muted">自動でコピーできませんでした。下の文を長押ししてコピーしてください。</p><textarea readonly rows="10">${esc(text)}</textarea>`, actions: [{ label: '閉じる', kind: 'primary', value: true }] });
  }
}

async function cancelOne(orderId) {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) return;
  const isProxy = o.memberId !== state.me;
  const html = (isProxy ? `<div class="banner warn">${icon('alert')}<span>代理取消です。${esc(shortName(o.name))} さんの注文を取り消します。</span></div>` : '') +
    `<div class="confirm-box"><dl><dt>日付</dt><dd>${fmtMD(o.date)}</dd><dt>名前</dt><dd>${esc(o.name)}</dd>${o.isNone ? '<dt>内容</dt><dd>注文なし</dd>' : `<dt>お店</dt><dd>${esc(o.shopName)}</dd><dt>お弁当</dt><dd>${esc(o.menu)}${optTags(o.options)}</dd>`}</dl></div>`;
  if (!await confirmBox('', { title: '取消の確認', html, okLabel: '取り消す', danger: true })) return;
  const chip = el.querySelector(`[data-chip="${orderId}"]`);
  if (chip) chip.classList.add('leaving'); // 縮みながら消える
  const r = await withBusy('取消中...', () => write('cancelOrder', { orderId, operatorId: state.me }, { label: '取消', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  toast(r.data.message, 'cancel');
  render();
}

async function lockDay() {
  const orders = ordersOn(date);
  const checks = checksFor(orders);
  // チェックが付いていない人がいれば、完了するときに全員に自動で付ける（確認の画面で伝える）
  const shopOrders = orders.filter((o) => !o.isNone);
  const left = shopOrders.filter((o) => !checks[o.id]).length;
  if (isNew()) {
    // 新しい形：お弁当ごとに数える。個数が変わったお弁当があれば、お店への連絡を確かめてもらう
    const gmap = loadG();
    const groups = new Map();
    shopOrders.forEach((o) => { const k = gKeyOf(o); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); });
    const st = Array.from(groups.entries()).map(([k, l]) => groupState(k, l, checks, gmap, false));
    const leftG = st.filter((x) => !x.on).length;
    const chg = st.filter((x) => x.changed).length + Object.keys(gmap).filter((k) => !groups.has(k)).length;
    let m = `電話注文を完了し、${fmtMD(date)} を締め切りますか？`;
    if (chg) m += `\n\nチェックした後に個数が変わったお弁当が ${chg}種類 あります。お店への注文の個数を確かめてください。`;
    if (leftG) m += `\n\nまだチェックが付いていないお弁当が ${leftG}種類 あります。完了すると、すべてに自動でチェックが付きます。`;
    else if (!chg) m += `\n（確認チェック ${groups.size}/${groups.size} 種類を保存します）`;
    if (!await confirmBox(m, { title: '電話注文の完了', okLabel: '完了する' })) return;
  } else {
  const msg = left
    ? `電話注文を完了し、${fmtMD(date)} を締め切りますか？\n\nまだチェックが付いていない人が ${left}人 います。完了すると、全員に自動でチェックが付きます。`
    : `電話注文を完了し、${fmtMD(date)} を締め切りますか？\n（確認チェック ${shopOrders.length}/${shopOrders.length} 件を保存します）`;
  if (!await confirmBox(msg, { title: '電話注文の完了', okLabel: '完了する' })) return;
  }
  shopOrders.forEach((o) => { checks[o.id] = true; });
  saveChecks(date, checks);
  const r = await withBusy('保存中...', () => write('lockDate', { date, checks, operatorId: state.me }, { label: '締め切り', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  local.remove(KEYS.checksPrefix + date);
  local.remove(KEYS.checksPrefix + gStoreKey());
  tempUnlocked.delete(date);
  toast(r.data.message, 'ok');
  fx.foot = true;
  render();
}

async function unlockDay() {
  if (!await ensureAdmin('締め切りを解除するには管理者パスワードが必要です')) return;
  const r = await withBusy('解除中...', () => write('unlockDate', { date }, { label: '締め切り解除', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  if (date < todayKey()) tempUnlocked.add(date);
  toast(r.data.message, 'ok');
  fx.foot = true;
  render();
}

async function bulkCancel() {
  const list = ordersOn(date).filter((o) => bulkSel.has(o.id));
  if (!list.length) return false;
  const lines = list.slice(0, 15).map((o) => `・${shortName(o.name)}さん：${o.isNone ? '注文なし' : o.shopName + ' ' + o.label}`);
  if (list.length > 15) lines.push(`…ほか${list.length - 15}件`);
  const msg = `${fmtFull(date)} の注文を ${list.length}件 取り消します。\n\n${lines.join('\n')}\n\n` +
    (list.some((o) => o.memberId !== state.me) ? '他の方の注文を含みます。\n' : '') + 'この操作は元に戻せません。よろしいですか？';
  if (!await confirmBox(msg, { title: 'まとめて取消の確認', okLabel: '取り消す', danger: true })) return false;
  if (!await ensureAdmin()) return false;
  list.forEach((o) => { const c = el.querySelector(`[data-chip="${o.id}"]`); if (c) c.classList.add('leaving'); });
  const r = await withBusy('取消中...', () => write('cancelBulk', { orderIds: list.map((o) => o.id) }, { label: 'まとめて取消', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return false; }
  bulkMode = false; bulkSel = new Set();
  fx.foot = true;
  await alertBox(r.data.message, { title: '取り消しました', icon: 'checkCircle', iconKind: 'ok' });
  render();
  return true;
}

