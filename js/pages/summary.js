/**
 * pages/summary.js — 発注一覧（店ごとの集計・電話注文の確認・締め切り・取消）
 */
import { state, shop, ordersOn, isAdmin, isAdminDevice, loadChecks, saveChecks, local } from '../store.js';
import { KEYS } from '../config.js';
import { write } from '../api.js';
import { esc, todayKey, monthStart, monthEnd, addDays, fmtFull, fmtMD, yen, shortName, parseKey, WEEK } from '../util.js';
import { icon } from '../icons.js';
import { openSheet, confirmBox, alertBox, withBusy, retryProgress, showError, toast } from '../ui.js';
import { ensureAdmin } from '../guard.js';
import { optTags, calendarHtml } from './shared.js';

let el = null;
let date = '';
let bulkMode = false;
let bulkSel = new Set();
const tempUnlocked = new Set();

export const summaryPage = {
  id: 'summary',
  init(root) {
    el = root;
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
  },
  show() { setDate(todayKey()); },
  refresh() { render(); },
  setDate
};

function setDate(k) {
  if (k !== date) { bulkMode = false; bulkSel = new Set(); }
  date = k;
  render();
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

function render() {
  if (!el || !state.snap) return;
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
      <button type="button" class="date-btn ${date === t ? '' : 'other'}" data-act="pickDate">${icon('calendar', 'sm')}${date === t ? '今日 ' : ''}${fmtFull(date)}</button>
      <button type="button" class="icon-btn boxed" data-act="nextDay" ${addDays(date, 1) > maxD ? 'disabled' : ''} aria-label="次の日">${icon('chevronRight')}</button>
    </div>
    <div class="info-row">${icon('clipboard', 'sm')}<span class="grow">合計 <b>${shopOrders.length}個</b>・${yen(shopOrders.reduce((a, o) => a + o.price, 0))}${noneOrders.length ? `・注文なし ${noneOrders.length}人` : ''}</span>
      ${locked ? `<span class="badge gray">${icon('lock')}締め切り済み</span>` : ''}
      ${!locked && orders.length && isAdminDevice() && !bulkMode ? `<button type="button" class="btn sm outline-danger" data-act="bulkOn">${icon('trash', 'sm')}まとめて取消</button>` : ''}
    </div>`;

  // 中：店ごと → 弁当（オプション込み・価格）ごと
  let body = '';
  if (!orders.length) body = `<div class="empty">${icon('clipboard')}注文はありません</div>`;
  const byShop = new Map();
  shopOrders.forEach((o) => {
    if (!byShop.has(o.shopId)) byShop.set(o.shopId, { name: o.shopName, list: [] });
    byShop.get(o.shopId).list.push(o);
  });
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
    const done = g.list.filter((o) => checks[o.id]).length;
    body += `<div class="shop-card">
        <div class="sc-head"><span class="nm"><span class="n1">${icon('store', 'sm')}${esc(s ? s.name : g.name)}</span>
            ${s && s.phone ? `<a class="tel" href="tel:${esc(s.phone.replace(/[^\d+]/g, ''))}">${icon('phone', 'sm')}${esc(s.phone)}</a>` : ''}</span>
          <span class="sc-r"><span class="sc-sum">${g.list.length}個 ${yen(total)}</span>
            ${!locked && !bulkMode ? `<span class="badge ${done === g.list.length ? 'ok' : 'gray'}">確認 ${done}/${g.list.length}</span>` : ''}</span>
          <button type="button" class="btn sm outline" data-act="copy" data-id="${esc(sid)}" aria-label="LINE用の文章をコピー">${icon('copy', 'sm')}コピー</button></div>`;
    groups.forEach((gr) => {
      body += `<div class="sc-group"><div class="bh"><span class="t">${esc(gr.menu)}${optTags(gr.options)} <span class="small muted">${yen(gr.price)}</span></span><span class="n">×${gr.list.length}</span></div><div class="people">`;
      gr.list.forEach((o) => { body += personChip(o, checks, locked); });
      body += '</div></div>';
    });
    body += '</div>';
  });
  if (noneOrders.length) {
    body += `<div class="shop-card none"><div class="sc-head"><span class="nm muted">${icon('ban', 'sm')}注文なし</span></div><div class="people">`;
    noneOrders.forEach((o) => { body += personChip(o, null, locked); });
    body += '</div></div>';
  }
  h += `<div class="page-scroll">${body}</div>`;

  // 下：締め切り・まとめて取消
  if (bulkMode) {
    h += `<div class="page-foot bulk"><div class="ttl">取り消す人をタップして選んでください</div>
        <div class="row"><button type="button" class="btn ghost sm grow" data-act="bulkAll">全員選択</button><button type="button" class="btn ghost sm grow" data-act="bulkNone">選択解除</button><button type="button" class="btn ghost sm grow" data-act="bulkOff">やめる</button></div>
        <button type="button" class="btn danger block" data-act="bulkExec" ${bulkSel.size ? '' : 'disabled'}>${icon('trash')}${bulkSel.size ? `選んだ${bulkSel.size}件を取り消す` : '取り消す人を選んでください'}</button></div>`;
  } else if (locked) {
    h += `<div class="page-foot"><div class="row"><span class="grow small muted">${icon('lock', 'sm')} 過去・締め切り済みの記録です（閲覧のみ）</span>
        <button type="button" class="btn outline" data-act="unlock">${icon('unlock', 'sm')}締め切りを解除</button></div></div>`;
  } else {
    h += `<div class="page-foot"><button type="button" class="btn ok block xl" data-act="lock">${icon('phone', 'lg')}電話注文を完了する</button></div>`;
  }
  el.innerHTML = h;
}

function personChip(o, checks, locked) {
  const proxy = o.operator ? `<span class="proxy">[${esc(o.operator)}]</span>` : '';
  if (bulkMode) {
    const on = bulkSel.has(o.id);
    return `<span class="person bulk ${on ? 'on' : ''}" data-act="bulkToggle" data-id="${esc(o.id)}">${icon(on ? 'checkSquare' : 'square')}<b>${esc(shortName(o.name))}</b>${proxy}</span>`;
  }
  const del = locked ? '' : `<button type="button" class="del" data-act="cancel" data-id="${esc(o.id)}" aria-label="取り消す">${icon('x', 'sm')}</button>`;
  if (!checks) return `<span class="person"><b style="padding:3px 0">${esc(shortName(o.name))}</b>${proxy}${del}</span>`;
  const c = checks[o.id];
  return `<span class="person ${c ? 'checked' : ''}"><label><input type="checkbox" data-check="${esc(o.id)}" ${c ? 'checked' : ''} ${locked ? 'disabled' : ''}>${esc(shortName(o.name))}</label>${proxy}${del}</span>`;
}

/* ---------- 操作 ---------- */

function onChange(ev) {
  const t = ev.target;
  if (!t.hasAttribute('data-check')) return;
  const orders = ordersOn(date);
  const map = checksFor(orders);
  map[t.getAttribute('data-check')] = t.checked;
  saveChecks(date, map);
  const sc = el.querySelector('.page-scroll');
  const top = sc ? sc.scrollTop : 0;
  render(); // 店ごとの「確認 n/m」も更新する
  const sc2 = el.querySelector('.page-scroll');
  if (sc2) sc2.scrollTop = top;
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
  else if (act === 'bulkOn') ensureAdmin().then((ok) => { if (ok) { bulkMode = true; bulkSel = new Set(); render(); } });
  else if (act === 'bulkOff') { bulkMode = false; bulkSel = new Set(); render(); }
  else if (act === 'bulkAll') { ordersOn(date).forEach((o) => bulkSel.add(o.id)); render(); }
  else if (act === 'bulkNone') { bulkSel = new Set(); render(); }
  else if (act === 'bulkToggle') { if (bulkSel.has(id)) bulkSel.delete(id); else bulkSel.add(id); render(); }
  else if (act === 'bulkExec') bulkCancel();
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
      html: days.has(k) ? `<span class="mk ok">${icon('dot', 'sm')}</span>` : ''
    })) + `<p class="small muted center" style="margin-top:8px">${icon('dot', 'sm')} は注文がある日</p>`;
  };
  const h = openSheet({
    title: '日付を選ぶ',
    html: body(),
    actions: [{ label: '今日にする', kind: 'ghost', value: 'today' }],
    onAction: (v, btn) => {
      if (v === 'today') { setDate(t); return true; }
      if (v === 'm') { month = monthStart(month, Number(btn.getAttribute('data-d'))); h.el.querySelector('.sheet-body').innerHTML = body(); return false; }
      if (v === 'pick') { setDate(btn.getAttribute('data-k')); h.close(); }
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
  const r = await withBusy('取消中...', () => write('cancelOrder', { orderId, operatorId: state.me }, { label: '取消', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  toast(r.data.message, 'ok');
  render();
}

async function lockDay() {
  const orders = ordersOn(date);
  const checks = checksFor(orders);
  const n = Object.values(checks).filter(Boolean).length;
  if (!await confirmBox(`電話注文を完了し、${fmtMD(date)} を締め切りますか？\n（確認チェック ${n}/${orders.length} 件を保存します）`, { title: '電話注文の完了', okLabel: '完了する' })) return;
  const r = await withBusy('保存中...', () => write('lockDate', { date, checks, operatorId: state.me }, { label: '締め切り', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  local.remove(KEYS.checksPrefix + date);
  tempUnlocked.delete(date);
  toast(r.data.message, 'ok');
  render();
}

async function unlockDay() {
  if (!await ensureAdmin('締め切りを解除するには管理者パスワードが必要です')) return;
  const r = await withBusy('解除中...', () => write('unlockDate', { date }, { label: '締め切り解除', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  if (date < todayKey()) tempUnlocked.add(date);
  toast(r.data.message, 'ok');
  render();
}

async function bulkCancel() {
  const list = ordersOn(date).filter((o) => bulkSel.has(o.id));
  if (!list.length) return;
  const lines = list.slice(0, 15).map((o) => `・${shortName(o.name)}さん：${o.isNone ? '注文なし' : o.shopName + ' ' + o.label}`);
  if (list.length > 15) lines.push(`…ほか${list.length - 15}件`);
  const msg = `${fmtFull(date)} の注文を ${list.length}件 取り消します。\n\n${lines.join('\n')}\n\n` +
    (list.some((o) => o.memberId !== state.me) ? '他の方の注文を含みます。\n' : '') + 'この操作は元に戻せません。よろしいですか？';
  if (!await confirmBox(msg, { title: 'まとめて取消の確認', okLabel: '取り消す', danger: true })) return;
  if (!await ensureAdmin()) return;
  const r = await withBusy('取消中...', () => write('cancelBulk', { orderIds: list.map((o) => o.id) }, { label: 'まとめて取消', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  bulkMode = false; bulkSel = new Set();
  await alertBox(r.data.message, { title: '取り消しました', icon: 'checkCircle', iconKind: 'ok' });
  render();
}

