/**
 * pages/order.js — 注文画面（A案：1画面＋下に固定した注文ボタン / C案：注文済みカード）
 *
 * 画面の構成（上から）:
 *   お知らせ1行（タップで全文） → 注文する人1行（タップで代理の選択） → お店のタブ → お弁当（2列）
 *   → オプション → 下に固定：日付・選んだ内容・金額・「不要」「注文する」
 * 今日の注文が済んでいる人には、フォームの代わりに注文済みカード（受付番号・取消）を出す。
 */
import {
  state, member, shop, menu, menusOf, visibleShops, isLocked, hasOrder, ordersOn,
  isShopHoliday, riceOption, isAdminDevice
} from '../store.js';
import { write, sync } from '../api.js';
import { esc, todayKey, monthStart, parseKey, fmtFull, fmtMD, WEEK, yen, shortName, noticeMatchesDate, menuLabel } from '../util.js';
import { icon } from '../icons.js';
import { openSheet, alertBox, confirmBox, withBusy, retryProgress, showError, toast } from '../ui.js';
import { optTags } from './shared.js';

let el = null;
const sel = { memberId: '', shopId: '', menuId: '', noFried: false, riceChange: false };
const res = { on: false, dates: [], opts: {} };   // 予約（明日以降）
let formForced = false;   // 注文済みでも予約のためにフォームを出す
let goSummary = null;

export const orderPage = {
  id: 'order',
  init(root, opts) {
    el = root;
    goSummary = opts && opts.goSummary;
    el.addEventListener('click', onClick);
  },
  show() { resetAll(); tickerSig = null; render(); },
  refresh() { render(); },
  resetForNewDay() { resetAll(); }
};

function resetAll() {
  sel.memberId = isAdminDevice() ? '' : (state.me || '');
  resetForm();
}

function resetForm() {
  sel.shopId = ''; sel.menuId = ''; sel.noFried = false; sel.riceChange = false;
  res.on = false; res.dates = []; res.opts = {};
  formForced = false;
}

function targetDates() { return res.on ? res.dates : [todayKey()]; }
function todayOrderOf(memberId) { return memberId ? ordersOn(todayKey()).find((o) => o.memberId === memberId) : null; }

/* ---------- 描画 ---------- */

function render() {
  if (!el || !state.snap) return;
  if (sel.shopId && !shop(sel.shopId)) { sel.shopId = ''; sel.menuId = ''; }
  if (sel.menuId && !menu(sel.menuId)) sel.menuId = '';
  if (!state.settings.reservation && res.on) { res.on = false; res.dates = []; res.opts = {}; }

  // お知らせ（電光掲示板）は中身が変わったときだけ描き直す（操作のたびに最初から流れ直さないように）
  if (!el.querySelector('.order-body')) el.innerHTML = '<div class="ticker-slot"></div><div class="order-body"></div>';
  renderTicker(el.querySelector('.ticker-slot'));
  const done = todayOrderOf(sel.memberId);
  const showCard = done && !formForced;
  el.querySelector('.order-body').innerHTML = whoLine() +
    (showCard ? `<div class="order-scroll">${doneCard(done)}</div>` : form() + footBar());
}

/** 今日のお知らせ。kind: info=お知らせ / sch=予定（スケジュール） / hol=店の休み */
const KIND_LABEL = { info: 'お知らせ', sch: '予定', hol: '休業' };
function noticeItems() {
  const t = todayKey();
  const items = [];
  if (state.settings.announcement && state.settings.announcement.trim()) items.push({ text: state.settings.announcement, kind: 'info' });
  state.notices.filter((n) => noticeMatchesDate(n, t)).forEach((n) => items.push({ text: n.text, kind: n.shopId ? 'hol' : 'sch' }));
  return items;
}

let tickerSig = null;
/** 電光掲示板：お知らせを横に流す。文字が収まるときは流さない。動きを減らす設定の端末では流さない */
function renderTicker(slot) {
  const items = noticeItems();
  const sig = JSON.stringify(items);
  if (sig === tickerSig && slot.firstChild) return;
  tickerSig = sig;
  if (!items.length) { slot.innerHTML = ''; return; }
  const seg = items.map((n) => `<span class="tk-item ${n.kind}"><span class="tk-lb">${KIND_LABEL[n.kind]}</span>${esc(n.text.replace(/\s+/g, ' '))}</span>`).join('<span class="tk-sep" aria-hidden="true"></span>');
  slot.innerHTML = `<button type="button" class="ticker" data-act="notice" aria-label="お知らせ ${items.length}件（タップで一覧）">
      <span class="tk-view"><span class="tk-track"><span class="tk-seg">${seg}</span></span></span>
      <span class="tk-count">${items.length}件${icon('chevronRight', 'sm')}</span></button>`;
  requestAnimationFrame(() => {
    const view = slot.querySelector('.tk-view'), track = slot.querySelector('.tk-track'), one = slot.querySelector('.tk-seg');
    if (!view || !one) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (one.scrollWidth <= view.clientWidth || reduce) { track.classList.add('static'); return; }
    track.insertAdjacentHTML('beforeend', `<span class="tk-seg" aria-hidden="true">${one.innerHTML}</span>`);
    const w = one.getBoundingClientRect().width;
    track.style.setProperty('--tk-w', w + 'px');
    track.style.animationDuration = Math.max(8, w / 55) + 's'; // 1秒に約55px流れる
    track.classList.add('run');
  });
}

function statusBadge(o) {
  if (!o) return '<span class="st-badge none">未注文</span>';
  if (o.isNone) return `<span class="st-badge no">${icon('x', 'sm')}注文なし</span>`;
  return `<span class="st-badge ok">${icon('check', 'sm')}注文済</span>`;
}

function whoLine() {
  const admin = isAdminDevice();
  if (!sel.memberId) {
    return `<button type="button" class="one-line" data-act="pickMember">${icon('users', 'sm')}<span class="txt"><b>注文する人を選んでください</b></span><span class="lnk">選ぶ${icon('chevronRight', 'sm')}</span></button>`;
  }
  const m = member(sel.memberId);
  const isMe = sel.memberId === state.me;
  const o = todayOrderOf(sel.memberId);
  const label = admin ? '人を変える' : (isMe ? '代理で注文' : '自分に戻す');
  return `<button type="button" class="one-line" data-act="${!admin && !isMe ? 'backToMe' : 'pickMember'}">${icon(isMe ? 'user' : 'users', 'sm')}
      <span class="txt"><b>${esc(shortName(m ? m.name : ''))}</b> さん ${statusBadge(o)}${!admin && !isMe ? '<span class="st-badge proxy">代理</span>' : ''}</span>
      <span class="lnk">${label}${icon('chevronRight', 'sm')}</span></button>`;
}

/* C案：注文済みカード */
function doneCard(o) {
  const canCancel = !isLocked(o.date);
  const nm = shortName(o.name);
  let h;
  if (o.isNone) {
    h = `<div class="done-card none">${icon('ban', 'xl')}<div class="m">${esc(nm)} さんは今日は「注文なし」です</div>
        ${o.receipt && o.receipt !== '移行' ? `<div class="small">受付番号 <b>${esc(o.receipt)}</b></div>` : ''}</div>
      <div class="row" style="margin-top:10px">${canCancel ? `<button type="button" class="btn outline grow" data-act="cancelToday" data-id="${esc(o.id)}">${icon('x', 'sm')}取り消して注文する</button>` : ''}</div>`;
  } else {
    h = `<div class="done-card">${icon('checkCircle', 'xl')}<div class="t">今日の注文は受け付け済みです</div>
        <div class="m">${esc(o.shopName)}　${esc(o.menu)}${optTags(o.options)}</div>
        <div class="price" style="font-size:18px">${yen(o.price)}</div>
        ${o.receipt && o.receipt !== '移行' ? `<div class="small" style="margin-top:6px">受付番号</div><div class="rc">${esc(o.receipt)}</div>` : ''}</div>
      <div class="row" style="margin-top:10px">
        ${canCancel ? `<button type="button" class="btn outline grow" data-act="cancelToday" data-id="${esc(o.id)}">${icon('x', 'sm')}取り消す</button>` : ''}
        <button type="button" class="btn outline grow" data-act="toSummary">${icon('clipboard', 'sm')}発注一覧</button></div>`;
  }
  h += canCancel
    ? '<p class="small muted center">変更したいときは、取り消してから注文し直してください。</p>'
    : `<p class="small muted center">${icon('lock', 'sm')} 今日の注文は締め切られています。</p>`;
  if (state.settings.reservation) h += `<button type="button" class="btn ghost block" data-act="reserveFromCard">${icon('calendar', 'sm')}明日以降の注文を予約する</button>`;
  return h;
}

function form() {
  const t = todayKey();
  const tabs = visibleShops().map((s) => {
    const hol = !res.on && isShopHoliday(s.id, t);
    return `<button type="button" class="shop-tab ${s.id === sel.shopId ? 'sel' : ''} ${hol ? 'off' : ''}" data-act="shop" data-id="${esc(s.id)}">${esc(s.name)}${hol ? '<small>休</small>' : ''}</button>`;
  }).join('');
  let body;
  if (!visibleShops().length) body = '<div class="empty">お店が登録されていません</div>';
  else if (!sel.shopId) body = `<div class="empty">${icon('store')}上のタブからお店を選んでください</div>`;
  else {
    const list = menusOf(sel.shopId);
    body = list.length ? `<div class="menu-grid">${list.map((m) => `<button type="button" class="tile menu ${m.id === sel.menuId ? 'sel' : ''}" data-act="menu" data-id="${esc(m.id)}">
        ${m.id === sel.menuId ? `<span class="chk">${icon('check', 'sm')}</span>` : ''}<span>${esc(m.name)}</span><span class="price">${yen(m.price)}</span></button>`).join('')}</div>`
      : '<div class="empty">メニューが登録されていません</div>';
  }
  return `<div class="shop-tabs">${tabs}</div><div class="order-scroll">${body}</div>${optionChips()}`;
}

/** オプション（予約のときは選んだ日すべてに一括で付け外し。日ごとの調整は日付の画面で） */
function optionChips() {
  if (!sel.shopId || !sel.menuId) return '';
  const s = shop(sel.shopId), m = menu(sel.menuId);
  const chips = [];
  if (s.noFried) {
    const on = res.on ? (res.dates.length > 0 && res.dates.every((k) => res.opts[k] && res.opts[k].noFried)) : sel.noFried;
    chips.push(`<button type="button" class="opt-chip ${on ? 'on' : ''}" data-act="opt" data-opt="noFried">${icon('noFry', 'sm')}揚げ物抜き</button>`);
  }
  if (res.on) {
    const ok = res.dates.filter((k) => riceOption(s, m, k));
    if (ok.length) {
      const on = ok.every((k) => res.opts[k] && res.opts[k].riceChange);
      chips.push(`<button type="button" class="opt-chip ${on ? 'on' : ''}" data-act="opt" data-opt="riceChange">${icon('rice', 'sm')}${riceOption(s, m, ok[0])}に変更（${ok.length}日）</button>`);
    }
  } else {
    const r = riceOption(s, m, todayKey());
    if (r) chips.push(`<button type="button" class="opt-chip ${sel.riceChange ? 'on' : ''}" data-act="opt" data-opt="riceChange">${icon('rice', 'sm')}${r === '白ご飯' ? '白ご飯に変更（基本は炊き込み）' : '炊き込みに変更（基本は白ご飯）'}</button>`);
  }
  return chips.length ? `<div class="opt-row">${chips.join('')}</div>` : '';
}

/** 注文ボタンの状態（押せない理由があれば reason に入る） */
function buttonState() {
  const dates = targetDates();
  if (res.on && dates.length === 0) return { main: { text: '日付を選んでください', reason: '「日付」を押して、予約する日を選んでください。' }, none: { reason: '「日付」を押して、予約する日を選んでください。' } };
  if (dates.some(isLocked)) {
    const r = '選んだ日付の中に、すでに締め切られた日が含まれています。';
    return { main: { text: '締め切り済みです', reason: r, icon: 'lock' }, none: { reason: r } };
  }
  if (sel.memberId && dates.some((k) => hasOrder(sel.memberId, k))) {
    const r = '選んだ日付の中に、すでに注文（または注文なし）済みの日が含まれています。\n変更する場合は、一度取り消してください。';
    return { main: { text: '注文済の日があります', reason: r, icon: 'check' }, none: { reason: r } };
  }
  if (sel.shopId && dates.some((k) => isShopHoliday(sel.shopId, k))) {
    const s = shop(sel.shopId);
    return { main: { text: '休業日です', reason: `選んだ日付の中に「${s ? s.name : ''}」の休業日が含まれています。`, icon: 'ban' }, none: {} };
  }
  return { main: { text: res.on ? '予約する' : '注文する', ok: true }, none: {} };
}

function footBar() {
  const b = buttonState();
  const s = shop(sel.shopId), m = menu(sel.menuId);
  const dates = targetDates();
  const dateText = res.on ? (dates.length ? `予約 ${dates.length}日分` : '予約：日付を選ぶ') : `今日 ${fmtMD(todayKey())}`;
  let summary;
  if (s && m) {
    const opts = res.on ? [] : [sel.noFried && s.noFried ? '揚抜' : '', sel.riceChange && riceOption(s, m, todayKey()) ? 'ご飯変更' : ''].filter(Boolean);
    summary = `<span class="t">${esc(m.name)}${opts.length ? '・' + opts.join('・') : ''}</span><span class="price">${yen(m.price * Math.max(1, dates.length))}</span>`;
  } else summary = '<span class="t faint">お店とお弁当を選んでください</span>';
  const ready = b.main.ok && s && m && sel.memberId;
  return `<div class="foot-bar">
      <div class="sum">${state.settings.reservation
        ? `<button type="button" class="date-chip-btn ${res.on ? 'on' : ''}" data-act="dates">${icon('calendar', 'sm')}${dateText}${icon('chevronDown', 'sm')}</button>`
        : `<span class="date-chip-btn static">${icon('calendar', 'sm')}${dateText}</span>`}${summary}</div>
      <div class="row">
        <button type="button" class="btn ghost" data-act="noOrder" ${b.none.reason ? 'style="opacity:.55"' : ''}>${icon('ban', 'sm')}不要</button>
        <button type="button" class="btn xl grow ${ready ? 'primary' : 'muted-state'}" data-act="submit">${icon(b.main.icon || 'send', 'lg')}${esc(b.main.text)}</button>
      </div></div>`;
}

/* ---------- 操作 ---------- */

function onClick(ev) {
  const a = ev.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const act = a.getAttribute('data-act');
  const id = a.getAttribute('data-id');
  if (act === 'notice') showNotices();
  else if (act === 'pickMember') memberSheet();
  else if (act === 'backToMe') { sel.memberId = state.me; resetForm(); render(); }
  else if (act === 'shop') selectShop(id);
  else if (act === 'menu') { sel.menuId = sel.menuId === id ? '' : id; sel.riceChange = false; Object.keys(res.opts).forEach((k) => { res.opts[k].riceChange = false; }); render(); }
  else if (act === 'opt') toggleOpt(a.getAttribute('data-opt'));
  else if (act === 'dates') datesSheet();
  else if (act === 'submit') onSubmit();
  else if (act === 'noOrder') onNoOrder();
  else if (act === 'cancelToday') cancelToday(id);
  else if (act === 'toSummary') { if (goSummary) goSummary(); }
  else if (act === 'reserveFromCard') { formForced = true; res.on = true; res.dates = []; res.opts = {}; render(); datesSheet(); }
}

function showNotices() {
  const html = noticeItems().map((n) => `<div class="notice-row ${n.kind}"><span class="nl">${KIND_LABEL[n.kind]}</span><span class="pre">${esc(n.text)}</span></div>`).join('');
  openSheet({ title: '今日のお知らせ', html, actions: [{ label: '閉じる', kind: 'primary', value: true }] });
}

function memberSheet() {
  const t = todayKey();
  const todays = ordersOn(t);
  const list = state.members.filter((m) => !m.hidden || todays.some((o) => o.memberId === m.id));
  const html = `<p class="small muted center" style="margin-top:0">注文する人をタップしてください</p><div class="member-pick">${list.map((m) => {
    const o = todays.find((x) => x.memberId === m.id);
    const st = !o ? '<span class="s none">未注文</span>' : o.isNone ? '<span class="s no">注文なし</span>' : '<span class="s ok">注文済</span>';
    return `<button type="button" class="pick ${m.id === sel.memberId ? 'sel' : ''}" data-act="pick" data-id="${esc(m.id)}">${esc(shortName(m.name))}${m.id === state.me ? '<span class="me">自分</span>' : ''}${st}</button>`;
  }).join('')}</div>`;
  openSheet({
    title: 'だれの注文？',
    html,
    onAction: (v, btn, h) => {
      if (v !== 'pick') return false;
      const id = btn.getAttribute('data-id');
      if (id !== sel.memberId) { sel.memberId = id; resetForm(); }
      h.close();
      render();
      return false;
    }
  });
}

function selectShop(id) {
  sel.shopId = sel.shopId === id ? '' : id;
  sel.menuId = ''; sel.noFried = false; sel.riceChange = false;
  Object.keys(res.opts).forEach((k) => { res.opts[k] = { noFried: false, riceChange: false }; });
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

function toggleOpt(name) {
  const s = shop(sel.shopId), m = menu(sel.menuId);
  if (!res.on) { sel[name] = !sel[name]; render(); return; }
  const valid = res.dates.filter((k) => name === 'noFried' ? s.noFried : !!riceOption(s, m, k));
  const allOn = valid.length > 0 && valid.every((k) => res.opts[k] && res.opts[k][name]);
  valid.forEach((k) => { res.opts[k] = res.opts[k] || {}; res.opts[k][name] = !allOn; });
  render();
}

/** 予約する日の選択（カレンダー＋日ごとのオプション） */
function datesSheet() {
  const t = todayKey();
  const minM = monthStart(t, 0), maxM = monthStart(t, 1);
  let month = minM;
  if (res.dates.length && monthStart(res.dates[0], 0) > minM) month = monthStart(res.dates[0], 0);
  const was = { on: res.on, dates: res.dates.slice(), opts: JSON.parse(JSON.stringify(res.opts)) };
  const s = shop(sel.shopId), m = menu(sel.menuId);

  const body = () => {
    const d0 = parseKey(month);
    const y = d0.getFullYear(), mo = d0.getMonth();
    const first = new Date(y, mo, 1).getDay(), last = new Date(y, mo + 1, 0).getDate();
    let h = `<p class="small muted center" style="margin:0 0 8px">予約する日をタップしてください（複数選べます。もう一度タップで解除）</p>
      <div class="cal-nav">
        ${month > minM ? `<button type="button" class="icon-btn" data-act="m" data-d="-1" aria-label="前の月">${icon('chevronLeft')}</button>` : '<span class="spacer"></span>'}
        <b>${y}年 ${mo + 1}月</b>
        ${month < maxM ? `<button type="button" class="icon-btn" data-act="m" data-d="1" aria-label="次の月">${icon('chevronRight')}</button>` : '<span class="spacer"></span>'}
      </div><div class="cal">` + WEEK.map((w, i) => `<div class="h ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('');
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
        act = `data-act="d" data-k="${k}"`;
        if (res.dates.includes(k)) { cls += ' sel'; mk = `<span class="mk sel">${icon('check', 'sm')}</span>`; }
      }
      h += `<button type="button" class="${cls}" ${act} ${act ? '' : 'disabled'}><span class="d">${d}</span>${mk}</button>`;
    }
    h += '</div>';
    if (res.dates.length) {
      h += '<div class="date-chips">';
      res.dates.forEach((k) => {
        const o = res.opts[k] || {};
        let opts = '';
        if (s && m) {
          if (s.noFried) opts += `<label><input type="checkbox" data-resopt="noFried" data-k="${k}" ${o.noFried ? 'checked' : ''}>揚げ物抜き</label>`;
          const r = riceOption(s, m, k);
          if (r) opts += `<label><input type="checkbox" data-resopt="riceChange" data-k="${k}" ${o.riceChange ? 'checked' : ''}>${r}</label>`;
        }
        h += `<div class="date-chip"><div class="top"><span>${fmtMD(k)}</span><button type="button" class="rm" data-act="d" data-k="${k}" aria-label="外す">${icon('x')}</button></div>${opts ? `<div class="opts">${opts}</div>` : ''}</div>`;
      });
      h += '</div>';
      if (!s || !m) h += '<p class="small muted" style="margin-top:8px">お店とお弁当を選ぶと、日ごとに揚げ物抜きなどを選べます。</p>';
    }
    return h;
  };

  let decided = false;
  const h = openSheet({
    title: '予約する日',
    html: body(),
    actions: [{ label: '今日の注文に戻す', kind: 'ghost', value: 'today' }, { label: '決定', kind: 'primary', value: 'ok' }],
    onAction: (v, btn) => {
      if (v === 'm') { month = monthStart(month, Number(btn.getAttribute('data-d'))); h.el.querySelector('.sheet-body').innerHTML = body(); return false; }
      if (v === 'd') {
        const k = btn.getAttribute('data-k');
        if (res.dates.includes(k)) { res.dates = res.dates.filter((x) => x !== k); delete res.opts[k]; }
        else { res.dates.push(k); res.dates.sort(); res.opts[k] = { noFried: false, riceChange: false }; }
        h.el.querySelector('.sheet-body').innerHTML = body();
        return false;
      }
      if (v === 'today') { decided = true; res.on = false; res.dates = []; res.opts = {}; formForced = false; render(); return true; }
      if (v === 'ok') { decided = true; res.on = res.dates.length > 0; if (!res.on) formForced = false; render(); return true; }
      return false;
    },
    onClose: () => {
      if (!decided) { res.on = was.on; res.dates = was.dates; res.opts = was.opts; render(); }
    }
  });
  h.el.addEventListener('change', (e) => {
    const t2 = e.target;
    if (!t2.hasAttribute('data-resopt')) return;
    const k = t2.getAttribute('data-k');
    res.opts[k] = res.opts[k] || {};
    res.opts[k][t2.getAttribute('data-resopt')] = t2.checked;
  });
  res.on = true; // 開いている間は予約として扱う（日付の判定のため）
}

function proxyBanner() {
  if (!sel.memberId || sel.memberId === state.me) return '';
  const opName = isAdminDevice() ? '管理者' : shortName((member(state.me) || {}).name || '');
  const target = shortName((member(sel.memberId) || {}).name || '');
  return `<div class="banner warn">${icon('alert')}<span>代理操作です。あなた（${esc(opName)}）が ${esc(target)} さんの分を登録します。</span></div>`;
}

function onSubmit() {
  if (!sel.memberId) { memberSheet(); return; }
  const b = buttonState();
  if (b.main.reason) { alertBox(b.main.reason); return; }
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
  if (!sel.memberId) { memberSheet(); return; }
  const b = buttonState();
  if (b.none.reason) { alertBox(b.none.reason); return; }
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
  const keep = sel.memberId; // 注文した人のまま、注文済みカードを表示する
  resetForm();
  sel.memberId = keep;
  render();
}

async function cancelToday(orderId) {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) return;
  const isProxy = o.memberId !== state.me;
  const html = (isProxy ? `<div class="banner warn">${icon('alert')}<span>代理取消です。${esc(shortName(o.name))} さんの注文を取り消します。</span></div>` : '') +
    `<div class="confirm-box"><dl><dt>日付</dt><dd>${fmtMD(o.date)}</dd><dt>名前</dt><dd>${esc(o.name)}</dd>${o.isNone ? '<dt>内容</dt><dd>注文なし</dd>' : `<dt>お店</dt><dd>${esc(o.shopName)}</dd><dt>お弁当</dt><dd>${esc(o.menu)}${optTags(o.options)}</dd>`}</dl></div>`;
  if (!await confirmBox('', { title: '取消の確認', html, okLabel: '取り消す', danger: true })) return;
  const r = await withBusy('取消中...', () => write('cancelOrder', { orderId, operatorId: state.me }, { label: '取消', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  toast(r.data.message, 'ok');
  resetForm();
  render();
}
