/**
 * pages/history.js — 履歴（個人別・店舗別・支払・請求）
 */
import { state, shop, member, visibleShops, isAdmin, isAdminDevice, paymentPaid } from '../store.js';
import { write } from '../api.js';
import { esc, todayKey, ymOf, fmtMD, fmtFull, yen, shortName, parseKey, WEEK } from '../util.js';
import { icon } from '../icons.js';
import { openSheet, confirmBox, withBusy, retryProgress, showError, toast, alertBox } from '../ui.js';
import { ensureAdmin } from '../guard.js';
import { optTags, calendarHtml, monthSeg, monthKeyOfIdx } from './shared.js';

let el = null;
let tab = 'personal';
let monthIdx = 1;
let memberId = '';
let storeShopId = '';
let storeView = 'calendar';
let pendingPay = [];   // 支払・請求の未保存の変更

export const historyPage = {
  id: 'history',
  init(root) {
    el = root;
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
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
}

/* ---------- 個人別 ---------- */

function renderPersonal() {
  let h = '';
  if (isAdminDevice()) {
    h += `<div class="scroll-x tight">${state.members.map((m) => `<button type="button" class="pill ${m.id === memberId ? 'sel' : ''}" data-act="member" data-id="${esc(m.id)}">${esc(shortName(m.name))}</button>`).join('')}</div>`;
  }
  h += monthSeg('month', monthIdx);
  if (!memberId) return h + `<div class="page-scroll"><div class="empty">${icon('user')}名前を選んでください</div></div>`;
  const m = member(memberId);
  const mk = monthKeyOfIdx(monthIdx);
  const ym = ymOf(mk);
  const list = state.orders.filter((o) => o.memberId === memberId && ymOf(o.date) === ym);
  const total = list.reduce((a, o) => a + o.price, 0);
  const ppo = list.filter((o) => isPPO(o.shopId)).reduce((a, o) => a + o.price, 0);
  const monthly = total - ppo;
  const paid = paymentPaid(ym, '個人', memberId);
  const monthNo = parseKey(mk).getMonth() + 1;
  // 合計は2行に詰める（総合計・月払い・都度払い・集金状況）
  h += `<div class="sum-mini">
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
  toast(r.data.message, 'ok');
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
  h += `<div class="toolbar">${monthSeg('month', monthIdx)}
      <button type="button" class="icon-btn boxed" data-act="storeView" aria-label="${storeView === 'calendar' ? 'リスト表示' : 'カレンダー表示'}" title="${storeView === 'calendar' ? 'リスト表示' : 'カレンダー表示'}">${icon(storeView === 'calendar' ? 'list' : 'calendar')}</button>
      <button type="button" class="icon-btn boxed" data-act="print" aria-label="印刷" title="印刷">${icon('printer')}</button></div>`;
  if (!storeShopId) return h + '<div class="page-scroll"><div class="empty">お店がありません</div></div>';
  const s = shop(storeShopId);
  const paid = paymentPaid(d.ym, '店舗', storeShopId);
  h += `<div class="sum-mini"><div class="r1">${icon('store', 'sm')}<b class="shopname">${esc(s.name)}</b><span class="muted small">${d.list.length}個</span><span class="grow"></span><b class="price big">${yen(d.total)}</b>
      ${paid ? `<span class="badge ok">${icon('check')}支払済</span>` : '<span class="badge ng">未支払</span>'}</div></div>`;
  let body;
  if (storeView === 'calendar') {
    body = calendarHtml(d.mk, (k) => {
      const os = d.byDay[k];
      if (!os) return {};
      return { html: `<span class="cnt">${os.length}件</span><span class="yen">${os.reduce((a, o) => a + o.price, 0).toLocaleString()}円</span>`, act: `data-act="storeDay" data-k="${k}"` };
    });
  } else {
    const days = Object.keys(d.byDay).sort();
    body = `<table class="inv"><thead><tr><th>日付</th><th>お弁当</th><th class="p">小計</th></tr></thead><tbody>`;
    if (!days.length) body += `<tr><td colspan="3" class="center faint" style="padding:20px">注文がありません</td></tr>`;
    days.forEach((k) => {
      const os = d.byDay[k];
      body += `<tr><td class="d">${fmtMD(k)}</td><td>${groupByLabel(os).map((g) => `<div>${esc(g.menu)}${optTags(g.options)} (${g.price}円) × ${g.count}個</div>`).join('')}</td><td class="p price">${yen(os.reduce((a, o) => a + o.price, 0))}</td></tr>`;
    });
    body += '</tbody></table>';
  }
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
  let h = monthSeg('month', monthIdx);
  h += '<div class="page-scroll">';
  h += `<div class="card"><div class="card-title">${icon('users')}メンバー集金一覧（${monthNo}月）<span class="right badge gray">都度払い除外</span></div>
      ${mem.size ? `<ul class="list">${Array.from(mem.entries()).sort(sortByName).map(([id, v]) => row('個人', id, v, '集金済')).join('')}</ul>` : '<div class="empty">データなし</div>'}</div>`;
  h += `<div class="card"><div class="card-title">${icon('store')}店舗支払一覧（${monthNo}月）<span class="right badge gray">都度払い除外</span></div>
      ${shp.size ? `<ul class="list">${Array.from(shp.entries()).sort(sortByName).map(([id, v]) => row('店舗', id, v, '支払済')).join('')}</ul>` : '<div class="empty">データなし</div>'}</div>`;
  h += '</div>';
  if (pendingPay.length) h += `<div class="page-foot"><button type="button" class="btn primary block xl" data-act="savePay">${icon('save', 'lg')}変更を保存する（${pendingPay.length}件）</button></div>`;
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
}

function onClick(ev) {
  const a = ev.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const act = a.getAttribute('data-act');
  if (act === 'tab') {
    const t = a.getAttribute('data-t');
    if (t === 'pay' && !isAdmin()) { ensureAdmin().then((ok) => { if (ok) { tab = 'pay'; render(); } }); return; }
    tab = t; render();
  } else if (act === 'month') { monthIdx = Number(a.getAttribute('data-i')); render(); }
  else if (act === 'member') { memberId = a.getAttribute('data-id'); render(); }
  else if (act === 'personalDay') {
    const k = a.getAttribute('data-k');
    dayDetails(fmtFull(k) + ' の注文', state.orders.filter((o) => o.memberId === memberId && o.date === k));
  } else if (act === 'storeShop') { storeShopId = a.getAttribute('data-id'); render(); }
  else if (act === 'storeView') { storeView = storeView === 'calendar' ? 'list' : 'calendar'; render(); }
  else if (act === 'storeDay') {
    const k = a.getAttribute('data-k');
    const s = shop(storeShopId);
    dayDetails(fmtFull(k) + '　' + (s ? s.name : ''), state.orders.filter((o) => o.shopId === storeShopId && o.date === k));
  } else if (act === 'print') openPrint();
  else if (act === 'savePay') savePay();
}
