/**
 * pages/order.js — 注文画面
 */
import {
  state, member, shop, menu, menusOf, visibleShops, isLocked, hasOrder, ordersOn,
  isShopHoliday, riceOption, isAdminDevice
} from '../store.js';
import { write, sync } from '../api.js';
import {
  esc, todayKey, monthStart, parseKey, fmtFull, fmtMD, WEEK, yen, shortName, noticeMatchesDate, menuLabel
} from '../util.js';
import { icon } from '../icons.js';
import { openSheet, alertBox, withBusy, retryProgress, showError, toast } from '../ui.js';
import { optTags } from './shared.js';

let el = null;
const sel = { memberId: '', shopId: '', menuId: '', noFried: false, riceChange: false };
const res = { on: false, dates: [], opts: {}, month: '' };
let proxyOpen = false;

export const orderPage = {
  id: 'order',
  init(root) {
    el = root;
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
  },
  show() {
    resetAll();
    render();
  },
  refresh() { render(); },
  resetForNewDay() { resetAll(); }
};

function resetAll() {
  sel.memberId = isAdminDevice() ? '' : (state.me || '');
  sel.shopId = ''; sel.menuId = ''; sel.noFried = false; sel.riceChange = false;
  res.on = false; res.dates = []; res.opts = {}; res.month = monthStart(todayKey(), 0);
  proxyOpen = false;
}

function targetDates() { return res.on ? res.dates : [todayKey()]; }

/* ---------- 描画 ---------- */

function render() {
  if (!el || !state.snap) return;
  // 選択中のものがデータ更新で消えていたら選択を外す
  if (sel.shopId && !shop(sel.shopId)) { sel.shopId = ''; sel.menuId = ''; }
  if (sel.menuId && !menu(sel.menuId)) sel.menuId = '';
  if (!state.settings.reservation && res.on) { res.on = false; res.dates = []; res.opts = {}; }

  el.innerHTML = [
    renderNotices(),
    renderStatus(),
    renderShops(),
    renderMenus(),
    renderOptions(),
    renderReservation(),
    renderButtons()
  ].join('');
}

function renderNotices() {
  const t = todayKey();
  const items = [];
  if (state.settings.announcement && state.settings.announcement.trim()) {
    items.push(`<div class="item pre">${esc(state.settings.announcement)}</div>`);
  }
  state.notices.filter((n) => noticeMatchesDate(n, t)).forEach((n) => {
    items.push(`<div class="item sch">${icon('calendar', 'sm')}<span class="pre">${esc(n.text)}</span></div>`);
  });
  if (!items.length) return '';
  return `<div class="notice"><div class="head">${icon('megaphone', 'sm')}お知らせ</div>${items.join('')}</div>`;
}

function memberChip(m, todays) {
  const o = todays.find((x) => x.memberId === m.id);
  const st = !o ? '' : o.isNone ? `<span class="st none">${icon('x')}</span>` : `<span class="st">${icon('check')}</span>`;
  return `<button type="button" class="member-chip ${m.id === sel.memberId ? 'sel' : ''}" data-act="member" data-id="${esc(m.id)}">
      <span class="nm">${esc(shortName(m.name))}</span>${st || '<span class="st"></span>'}</button>`;
}

function renderStatus() {
  if (!state.members.length) return `<div class="card"><div class="empty">メンバーが登録されていません</div></div>`;
  const t = todayKey();
  const todays = ordersOn(t);
  const visible = state.members.filter((m) => !m.hidden || todays.some((o) => o.memberId === m.id));
  const admin = isAdminDevice();
  const me = member(state.me);
  const title = admin ? '注文する人を選んでください' : (me ? shortName(me.name) + ' さんの注文' : 'あなたの注文');
  const mine = admin ? visible : visible.filter((m) => m.id === state.me);
  const others = admin ? [] : visible.filter((m) => m.id !== state.me);
  return `<div class="card">
      <div class="card-title">${icon('user')}${esc(title)}<span class="right small muted">${fmtMD(t)}</span></div>
      <div class="status-grid">${mine.map((m) => memberChip(m, todays)).join('') || '<span class="muted small">（自分の名前が非表示になっています）</span>'}</div>
      ${others.length ? `
        <button type="button" class="accordion-head" data-act="proxy">${icon(proxyOpen ? 'chevronUp' : 'chevronDown', 'sm')}他の人の注文を代理で行う</button>
        ${proxyOpen ? `<div class="status-grid" style="margin-top:10px">${others.map((m) => memberChip(m, todays)).join('')}</div>` : ''}` : ''}
      <div class="legend"><span class="ok">${icon('check', 'sm')}注文済</span><span class="ng">${icon('x', 'sm')}注文なし</span></div>
    </div>`;
}

function renderShops() {
  const shops = visibleShops();
  const t = todayKey();
  const tiles = shops.map((s) => {
    const hol = !res.on && isShopHoliday(s.id, t);
    return `<button type="button" class="tile ${s.id === sel.shopId ? 'sel' : ''} ${hol ? 'off' : ''}" data-act="shop" data-id="${esc(s.id)}">
        <span>${esc(s.name)}</span>${hol ? `<span class="tag">${icon('ban', 'sm')}本日休業</span>` : ''}</button>`;
  }).join('');
  return `<div class="sec-label"><span class="num">1</span>お店を選ぶ</div>
    <div class="tiles c2">${tiles || '<div class="empty">お店が登録されていません</div>'}</div>`;
}

function renderMenus() {
  if (!sel.shopId) return '';
  const list = menusOf(sel.shopId);
  const tiles = list.map((m) => `<button type="button" class="tile menu ${m.id === sel.menuId ? 'sel' : ''}" data-act="menu" data-id="${esc(m.id)}">
      <span>${esc(m.name)}</span><span class="price">${yen(m.price)}</span></button>`).join('');
  return `<div class="sec-label"><span class="num">2</span>お弁当を選ぶ</div>
    <div class="tiles c3">${tiles || '<div class="empty" style="grid-column:1/-1">メニューが登録されていません</div>'}</div>`;
}

function renderOptions() {
  if (res.on || !sel.shopId || !sel.menuId) return '';
  const s = shop(sel.shopId), m = menu(sel.menuId);
  let h = '';
  if (s && s.noFried) {
    h += `<label class="check-row">${icon('noFry')}<input type="checkbox" data-opt="noFried" ${sel.noFried ? 'checked' : ''}>揚げ物抜きにする</label>`;
  } else sel.noFried = false;
  const r = riceOption(s, m, todayKey());
  if (r) {
    const text = r === '白ご飯' ? '白ご飯に変更する（基本は炊き込み）' : '炊き込みご飯に変更する（基本は白ご飯）';
    h += `<label class="check-row warm">${icon('rice')}<input type="checkbox" data-opt="riceChange" ${sel.riceChange ? 'checked' : ''}>${text}</label>`;
  } else sel.riceChange = false;
  return h;
}

function renderReservation() {
  if (!state.settings.reservation) return '';
  let h = `<div style="margin-top:18px">
    <button type="button" class="btn ${res.on ? 'outline-danger' : 'outline'} block res-toggle" data-act="toggleRes">
      ${icon(res.on ? 'x' : 'calendar')}${res.on ? '予約をやめて「今日の注文」にする' : '明日以降の注文を予約する'}</button>`;
  if (res.on) {
    h += `<div class="card" style="margin-top:10px">
        <p class="small muted center" style="margin:0 0 10px">配達日をタップしてください（複数選べます。もう一度タップで解除）</p>
        ${renderResCalendar()}
        ${renderDateChips()}
      </div>`;
  }
  return h + '</div>';
}

function renderResCalendar() {
  const t = todayKey();
  const minM = monthStart(t, -1), maxM = monthStart(t, 1);
  const m0 = res.month;
  const d0 = parseKey(m0);
  const y = d0.getFullYear(), mo = d0.getMonth();
  const first = new Date(y, mo, 1).getDay();
  const last = new Date(y, mo + 1, 0).getDate();
  let h = `<div class="cal-nav">
      ${m0 > minM ? `<button type="button" class="icon-btn" data-act="resMonth" data-d="-1" aria-label="前の月">${icon('chevronLeft')}</button>` : '<span class="spacer"></span>'}
      <b>${y}年 ${mo + 1}月</b>
      ${m0 < maxM ? `<button type="button" class="icon-btn" data-act="resMonth" data-d="1" aria-label="次の月">${icon('chevronRight')}</button>` : '<span class="spacer"></span>'}
    </div><div class="cal">`;
  h += WEEK.map((w, i) => `<div class="h ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('');
  for (let i = 0; i < first; i++) h += '<div class="c blank"></div>';
  for (let d = 1; d <= last; d++) {
    const k = `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    let cls = 'c', mk = '', act = '';
    if (k <= t) cls += ' dim';
    else if (isLocked(k)) { cls += ' dim'; mk = `<span class="mk lock">${icon('lock', 'sm')}</span>`; }
    else if (sel.memberId && hasOrder(sel.memberId, k)) { cls += ' dim'; mk = '<span class="mk ok">済</span>'; }
    else if (sel.shopId && isShopHoliday(sel.shopId, k)) { cls += ' dim'; mk = '<span class="mk ng">休</span>'; }
    else {
      cls += ' btn-cell';
      act = `data-act="resDate" data-k="${k}"`;
      if (res.dates.includes(k)) { cls += ' sel'; mk = `<span class="mk sel">${icon('check', 'sm')}</span>`; }
    }
    h += `<button type="button" class="${cls}" ${act} ${act ? '' : 'disabled'}><span class="d">${d}</span>${mk}</button>`;
  }
  return h + '</div>';
}

function renderDateChips() {
  if (!res.dates.length) return '';
  const s = shop(sel.shopId), m = menu(sel.menuId);
  let h = '<div class="date-chips">';
  let year = '';
  res.dates.forEach((k) => {
    if (k.substring(0, 4) !== year) { year = k.substring(0, 4); h += `<div class="year-sep">${year}年</div>`; }
    const o = res.opts[k] || {};
    let opts = '';
    if (s && m) {
      if (s.noFried) opts += `<label><input type="checkbox" data-resopt="noFried" data-k="${k}" ${o.noFried ? 'checked' : ''}>揚げ物抜き</label>`;
      const r = riceOption(s, m, k);
      if (r) opts += `<label><input type="checkbox" data-resopt="riceChange" data-k="${k}" ${o.riceChange ? 'checked' : ''}>${r}</label>`;
    }
    h += `<div class="date-chip"><div class="top"><span>${fmtMD(k)}</span>
        <button type="button" class="rm" data-act="resRemove" data-k="${k}" aria-label="外す">${icon('x')}</button></div>
        ${opts ? `<div class="opts">${opts}</div>` : ''}</div>`;
  });
  return h + '</div>';
}

/** 注文ボタンの状態（押せない理由があれば reason に入る） */
function buttonState() {
  const dates = targetDates();
  if (res.on && dates.length === 0) return { main: { text: '日付を選んでください', disabled: true }, none: { disabled: true } };
  if (dates.some(isLocked)) {
    const r = '選んだ日付の中に、すでに締め切られた日が含まれています。';
    return { main: { text: '締め切り済の日が含まれています', reason: r, icon: 'lock' }, none: { reason: r } };
  }
  if (sel.memberId && dates.some((k) => hasOrder(sel.memberId, k))) {
    const r = '選んだ日付の中に、すでに注文（または注文なし）済みの日が含まれています。\n変更する場合は「発注一覧」から一度取り消してください。';
    return { main: { text: '注文済の日が含まれています', reason: r, icon: 'check' }, none: { reason: r } };
  }
  if (sel.shopId && dates.some((k) => isShopHoliday(sel.shopId, k))) {
    const s = shop(sel.shopId);
    return { main: { text: (s ? s.name : '') + ' は休業日です', reason: `選んだ日付の中に「${s ? s.name : ''}」の休業日が含まれています。`, icon: 'ban' }, none: {} };
  }
  return { main: { text: res.on ? '予約する' : '注文する', ok: true }, none: {} };
}

function renderButtons() {
  const b = buttonState();
  const noneText = res.on ? '選んだ日は注文しない（不要）' : '今日は注文しない（不要）';
  return `<div style="margin:22px 0 10px; display:grid; gap:10px">
      <button type="button" class="btn xl block ${b.main.ok ? 'primary' : 'muted-state'}" data-act="submit" ${b.main.disabled ? 'disabled' : ''}>
        ${icon(b.main.icon || 'send', 'lg')}${esc(b.main.text)}</button>
      <button type="button" class="btn ghost block" data-act="noOrder" ${b.none.disabled ? 'disabled' : ''} ${b.none.reason ? 'style="opacity:.6"' : ''}>${icon('ban')}${noneText}</button>
    </div>`;
}

/* ---------- 操作 ---------- */

function onClick(ev) {
  const a = ev.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const act = a.getAttribute('data-act');
  const id = a.getAttribute('data-id');
  if (act === 'member') selectMember(id);
  else if (act === 'proxy') { proxyOpen = !proxyOpen; render(); }
  else if (act === 'shop') selectShop(id);
  else if (act === 'menu') { sel.menuId = sel.menuId === id ? '' : id; sel.riceChange = false; render(); }
  else if (act === 'toggleRes') toggleRes();
  else if (act === 'resMonth') { res.month = monthStart(res.month, Number(a.getAttribute('data-d'))); render(); }
  else if (act === 'resDate') toggleResDate(a.getAttribute('data-k'));
  else if (act === 'resRemove') toggleResDate(a.getAttribute('data-k'));
  else if (act === 'submit') onSubmit();
  else if (act === 'noOrder') onNoOrder();
}

function onChange(ev) {
  const t = ev.target;
  if (t.hasAttribute('data-opt')) { sel[t.getAttribute('data-opt')] = t.checked; return; }
  if (t.hasAttribute('data-resopt')) {
    const k = t.getAttribute('data-k');
    res.opts[k] = res.opts[k] || {};
    res.opts[k][t.getAttribute('data-resopt')] = t.checked;
  }
}

function selectMember(id) {
  sel.memberId = sel.memberId === id ? '' : id;
  if (res.on && sel.memberId) {
    const removed = res.dates.filter((k) => hasOrder(sel.memberId, k));
    res.dates = res.dates.filter((k) => !removed.includes(k));
    removed.forEach((k) => delete res.opts[k]);
  }
  render();
}

function selectShop(id) {
  sel.shopId = sel.shopId === id ? '' : id;
  sel.menuId = ''; sel.noFried = false; sel.riceChange = false;
  if (res.on && sel.shopId) {
    const hol = res.dates.filter((k) => isShopHoliday(sel.shopId, k));
    if (hol.length) {
      res.dates = res.dates.filter((k) => !hol.includes(k));
      hol.forEach((k) => delete res.opts[k]);
      toast(`「${shop(sel.shopId).name}」の休業日（${hol.map(fmtMD).join('、')}）を選択から外しました`);
    }
  }
  render();
}

function toggleRes() {
  res.on = !res.on;
  res.dates = []; res.opts = {}; res.month = monthStart(todayKey(), 0);
  sel.noFried = false; sel.riceChange = false;
  render();
}

function toggleResDate(k) {
  if (res.dates.includes(k)) { res.dates = res.dates.filter((d) => d !== k); delete res.opts[k]; }
  else { res.dates.push(k); res.dates.sort(); res.opts[k] = { noFried: false, riceChange: false }; }
  render();
}

function proxyBanner() {
  if (!sel.memberId || sel.memberId === state.me) return '';
  const opName = isAdminDevice() ? '管理者' : shortName((member(state.me) || {}).name || '');
  const target = shortName((member(sel.memberId) || {}).name || '');
  return `<div class="banner warn">${icon('alert')}<span>代理操作です。あなた（${esc(opName)}）が ${esc(target)} さんの分を登録します。</span></div>`;
}

function onSubmit() {
  const b = buttonState();
  if (b.main.reason) { alertBox(b.main.reason); return; }
  if (!sel.memberId) { alertBox('名前を選んでください。'); return; }
  if (!sel.shopId || !sel.menuId) { alertBox('お店とお弁当を選んでください。'); return; }
  const s = shop(sel.shopId), m = menu(sel.menuId), mem = member(sel.memberId);
  const items = targetDates().map((k) => {
    const o = res.on ? (res.opts[k] || {}) : sel;
    const options = [];
    if (o.noFried && s.noFried) options.push('揚げ物抜き');
    const r = o.riceChange ? riceOption(s, m, k) : '';
    if (r) options.push(r);
    return { date: k, noFried: options.includes('揚げ物抜き'), riceChange: !!r, label: menuLabel(m.name, options), options };
  });
  const total = items.length * m.price;

  let html = proxyBanner();
  if (res.on) {
    html += `<div class="banner warn">${icon('calendar')}<span>予約 ${items.length}日分</span></div>
      <div class="confirm-box"><dl><dt>名前</dt><dd>${esc(shortName(mem.name))} さん</dd><dt>お店</dt><dd>${esc(s.name)}</dd></dl></div>
      <ul class="res-lines">${items.map((it) => `<li><span>${fmtMD(it.date)}<br><span class="small muted">${esc(m.name)}${optTags(it.options)}</span></span><span class="price">${yen(m.price)}</span></li>`).join('')}</ul>
      <div class="total-line">合計 ${yen(total)}</div>`;
  } else {
    html += `<div class="banner blue">${icon('calendar')}<span>今日の注文　${fmtFull(items[0].date)}</span></div>
      <div class="confirm-box"><dl>
        <dt>名前</dt><dd>${esc(shortName(mem.name))} さん</dd>
        <dt>お店</dt><dd>${esc(s.name)}</dd>
        <dt>お弁当</dt><dd>${esc(m.name)}${optTags(items[0].options)}</dd>
        <dt>金額</dt><dd class="price" style="font-size:20px">${yen(m.price)}</dd>
      </dl></div>`;
  }
  openSheet({
    title: res.on ? '予約内容の確認' : '注文内容の確認',
    html,
    actions: [{ label: 'キャンセル', kind: 'ghost', value: 'cancel' }, { label: '確定する', kind: 'primary', value: 'ok', icon: 'send' }],
    onAction: (v) => { if (v === 'ok') send({ memberId: sel.memberId, operatorId: state.me, shopId: s.id, menuId: m.id, items: items.map((it) => ({ date: it.date, noFried: it.noFried, riceChange: it.riceChange })) }, items, s, m, mem); }
  });
}

function onNoOrder() {
  const b = buttonState();
  if (b.none.reason) { alertBox(b.none.reason); return; }
  if (!sel.memberId) { alertBox('名前を選んでください。'); return; }
  const mem = member(sel.memberId);
  const dates = targetDates();
  const html = proxyBanner() +
    (res.on
      ? `<div class="banner warn">${icon('calendar')}<span>予約 ${dates.length}日分：${dates.map(fmtMD).join('、')}</span></div>`
      : `<div class="banner blue">${icon('calendar')}<span>今日　${fmtFull(dates[0])}</span></div>`) +
    `<p><b>${esc(shortName(mem.name))}</b> さんは、上記の日について<br><b>お弁当を注文しない（不要）</b>でよろしいですか？</p>`;
  openSheet({
    title: '注文なしの確認',
    html,
    actions: [{ label: 'キャンセル', kind: 'ghost', value: 'cancel' }, { label: '確定する', kind: 'primary', value: 'ok' }],
    onAction: (v) => { if (v === 'ok') send({ memberId: sel.memberId, operatorId: state.me, shopId: '_NONE', menuId: '', items: dates.map((k) => ({ date: k })) }, null, null, null, mem); }
  });
}

async function send(params, items, s, m, mem) {
  const r = await withBusy('送信中...', () => write('placeOrder', params, { label: '注文', onProgress: retryProgress }));
  if (r.err) {
    if (['DUPLICATE', 'LOCKED', 'HOLIDAY', 'NOT_FOUND', 'NO_RESERVATION', 'BAD_OPTION'].includes(r.err.code)) sync(true).catch(() => {});
    await showError(r.err);
    render();
    return;
  }
  const d = r.data;
  const isNone = params.shopId === '_NONE';
  let html = `<div class="sheet-icon ok">${icon('checkCircle', 'xl')}</div>
    <p class="center" style="font-weight:800;font-size:17px">${esc(d.message)}</p>
    <div class="receipt"><div class="lb">受付番号</div><div class="no">${esc(d.receipt || '')}</div></div>`;
  if (d.recovered) html += `<div class="banner blue">${icon('info')}<span>通信が途切れましたが、受け付けられていたことを確認しました。</span></div>`;
  html += `<div class="confirm-box"><dl><dt>名前</dt><dd>${esc(shortName(mem.name))} さん</dd>`;
  if (!isNone) html += `<dt>お店</dt><dd>${esc(s.name)}</dd><dt>内容</dt><dd>${items.map((it) => (items.length > 1 ? fmtMD(it.date) + ' ' : '') + esc(m.name) + optTags(it.options)).join('<br>')}</dd><dt>合計</dt><dd class="price">${yen(d.total)}</dd>`;
  else html += `<dt>日付</dt><dd>${params.items.map((it) => fmtMD(it.date)).join('、')}</dd>`;
  html += '</dl></div>';
  openSheet({ title: '受け付けました', html, actions: [{ label: '閉じる', kind: 'primary', value: true }] });
  resetAll();
  render();
}
