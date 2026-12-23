/**
 * pages/order.js — 注文画面（A案：1画面＋下に固定した注文ボタン / C案：注文済みカード）
 *
 * 画面の構成（上から）:
 *   お知らせ1行（タップで全文） → 注文する人1行（タップで代理の選択） → お店のタブ → お弁当（2列）
 *   → オプション → 下に固定：日付・選んだ内容・金額・「不要」「注文する」
 * 今日の注文が済んでいる人には、フォームの代わりに注文済みカード（受付番号・取消）を出す。
 */
import { fadeUpList } from '../fadeUp.js';
import {
  state, member, shop, menu, menusOf, visibleShops, isLocked, hasOrder, ordersOn,
  isShopHoliday, riceOption, isAdminDevice, uiPref
} from '../store.js';
import { write } from '../api.js';
import { esc, todayKey, monthStart, parseKey, fmtFull, fmtMD, WEEK, yen, shortName, noticeMatchesDate, menuLabel, addDays } from '../util.js';
import { icon } from '../icons.js';
import { openSheet, alertBox, confirmBox, withBusy, retryProgress, showError, toast, animate, receiptHtml } from '../ui.js';
import { optTags } from './shared.js';

let el = null;
const sel = { memberId: '', shopId: '', menuId: '', noFried: false, riceChange: false, step: 1 };
const res = { on: false, dates: [], opts: {} };   // 予約（明日以降）
let formForced = false;   // 注文済みでも予約のためにフォームを出す
let goSummary = null;
// 次の描画で付けるアニメーション（操作したときだけ。定期的なデータ更新では動かさない）
const fx = { stagger: false, shopIn: '', optIn: false, pop: '', swap: false, cardIn: false, lastSum: null, slide: '' };

export const orderPage = {
  id: 'order',
  init(root, opts) {
    el = root;
    goSummary = opts && opts.goSummary;
    el.addEventListener('click', onClick);
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
  },
  show() {
    resetAll(); tickerSig = null;
    // 他のタブから戻ったとき（画面が横から入ってくるとき）は、入り終わるのを待ってから出す
    fx.shopIn = el.classList.contains('anim-r') || el.classList.contains('anim-l') ? 'late' : 'now';
    render();
  },
  refresh() { render(); },
  resetForNewDay() { resetAll(); }
};

function resetAll() {
  sel.memberId = isAdminDevice() ? '' : (state.me || '');
  resetForm();
}

function resetForm() {
  sel.shopId = ''; sel.menuId = ''; sel.noFried = false; sel.riceChange = false; sel.step = 1; sel.optPane = false;
  res.on = false; res.dates = []; res.opts = {}; res.tpl = null;
  formForced = false;
  Object.keys(slideScroll).forEach((k) => delete slideScroll[k]);
}

function targetDates() { return res.on ? res.dates : [todayKey()]; }
function todayOrderOf(memberId) { return memberId ? ordersOn(todayKey()).find((o) => o.memberId === memberId) : null; }

/* ---------- 描画 ---------- */

function render() {
  if (!el || !state.snap) return;
  if (sel.shopId && !shop(sel.shopId)) { sel.shopId = ''; sel.menuId = ''; }
  if (sel.menuId && !menu(sel.menuId)) sel.menuId = '';

  // お知らせ（電光掲示板）は中身が変わったときだけ描き直す（操作のたびに最初から流れ直さないように）
  if (!el.querySelector('.order-body')) el.innerHTML = '<div class="ticker-slot"></div><div class="order-body"></div>';
  renderTicker(el.querySelector('.ticker-slot'));
  const done = todayOrderOf(sel.memberId);
  const showCard = done && !formForced;
  const body = el.querySelector('.order-body');
  const slideMode = orderMode() === 'slide';
  body.innerHTML = whoLine() +
    (showCard ? `<div class="order-scroll">${doneCard(done)}</div>` : (slideMode ? slideForm() : form() + footBar()));
  if (showCard || !slideMode) slideFrom = null;
  else afterSlide(body);
  playFx(body, showCard);
}

/**
 * 見出しの札の左右（上下の真ん中）から線が伸びて、お店のカード全体をぐるっと囲む。
 * 線は SVG で描く（大きさが変わったら描き直す）。animate=true のときは、カードが出たあとに線を伸ばす
 */
function drawShopFrame(body, animate) {
  const fr = body.querySelector('.shop-frame');
  if (!fr) return;
  const svg = fr.querySelector('.sf-line'), pill = fr.querySelector('.pill-hl');
  const draw = (anim) => {
    const W = fr.clientWidth, Hh = fr.clientHeight;
    if (!W || !Hh || !pill) return;
    const fb = fr.getBoundingClientRect(), pb = pill.getBoundingClientRect();
    const y = pb.top - fb.top + pb.height / 2, l = pb.left - fb.left - 4, rr = pb.right - fb.left + 4;
    const r = 14, s = 1.5, b = Hh - s, e = W - s;
    const left = `M${l},${y} H${s + r} Q${s},${y} ${s},${y + r} V${b - r} Q${s},${b} ${s + r},${b} H${W / 2}`;
    const right = `M${rr},${y} H${e - r} Q${e},${y} ${e},${y + r} V${b - r} Q${e},${b} ${e - r},${b} H${W / 2}`;
    svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    svg.innerHTML = `<path d="${left}"/><path d="${right}"/>`;
    svg.querySelectorAll('path').forEach((p) => {
      const len = p.getTotalLength();
      p.style.strokeDasharray = len;
      p.style.strokeDashoffset = anim ? len : 0;
    });
    if (anim) {
      void svg.getBoundingClientRect();
      svg.classList.add('anim');
      svg.querySelectorAll('path').forEach((p) => { p.style.strokeDashoffset = 0; });
    }
  };
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => draw(animate && !reduce));
  if (window.ResizeObserver && !fr.__ro) {
    let first = true;
    fr.__ro = new ResizeObserver(() => { if (first) { first = false; return; } svg.classList.remove('anim'); draw(false); });
    fr.__ro.observe(fr);
  }
}

/** 注文画面の表示（端末ごと。前の「ステップ式」を選んでいた端末は横スライド式にする） */
function orderMode() { return uiPref('orderMode', 'slide') === 'normal' ? 'normal' : 'slide'; }

function playFx(body, showCard) {
  if (fx.swap) animate(body, 'swap');
  if (fx.cardIn && showCard) animate(body.querySelector('.order-scroll'), 'card-in');
  if (fx.stagger) {
    // お弁当のカードを1枚ずつフェードアップで出す（スライド式は横に滑り終わる頃から）
    const g = body.querySelector(orderMode() === 'slide' ? '.sl-pane:nth-child(2) .menu-grid' : '.menu-grid');
    fadeUpList(g, orderMode() === 'slide');
  }
  drawShopFrame(body, !!fx.shopIn && !showCard);
  if (fx.shopIn && !showCard) {
    // お店のカードも同じようにフェードアップ（アプリを開いたとき・他のタブから戻ったとき・お弁当からお店に戻ったとき）
    const g = body.querySelector(orderMode() === 'slide' ? '.sl-pane:nth-child(1) .shop-grid' : '.shop-tabs');
    fadeUpList(g, fx.shopIn === 'late');
    fadeUpList(body.querySelector('.sl-pane:nth-child(1) .quick'), fx.shopIn === 'late');
  }
  if (fx.pop) animate(body.querySelector(fx.pop), 'pop');
  // 下の注文バーの内容が変わったら、ふわっと入れ替える
  const sum = body.querySelector('.foot-bar .sum');
  const sig = sum ? sum.textContent : null;
  if (sum && fx.lastSum !== null && sig !== fx.lastSum) sum.querySelectorAll('.t, .price').forEach((x) => animate(x, 'swap'));
  fx.lastSum = sig;
  fx.stagger = false; fx.shopIn = ''; fx.pop = ''; fx.swap = false; fx.cardIn = false; fx.slide = '';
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
let rotTimer = null;
const TK_SPEED = 55; // 1秒に流れる幅（px）

/**
 * お知らせ：1件ずつ切り替えて表示する。
 * 種類のラベル（お知らせ・予定・休業）は左に固定し、文章だけを動かす（長い文は少し止めてから横に流す）。
 */
function renderTicker(slot) {
  const items = noticeItems();
  const sig = JSON.stringify(items);
  if (sig === tickerSig && slot.firstChild) return;
  tickerSig = sig;
  clearTimeout(rotTimer);
  if (!items.length) { slot.innerHTML = ''; return; }
  slot.innerHTML = `<button type="button" class="ticker rotate" data-act="notice" aria-label="お知らせ ${items.length}件（タップで一覧）">
    <span class="tk-lb"></span><span class="tk-view"><span class="tk-one"></span></span>
    <span class="tk-count">${items.length > 1 ? '<b class="tk-no">1</b>/' : ''}${items.length}件${icon('chevronRight', 'sm')}</span></button>`;
  let i = 0;
  const show = () => {
    const btn = slot.querySelector('.ticker');
    if (!btn) return;
    const n = items[i];
    const lb = btn.querySelector('.tk-lb'), view = btn.querySelector('.tk-view');
    lb.className = 'tk-lb ' + n.kind;
    lb.textContent = KIND_LABEL[n.kind];
    view.innerHTML = `<span class="tk-one in">${esc(n.text.replace(/\s+/g, ' '))}</span>`;
    if (items.length > 1) animate(lb, 'tk-lb-in');
    const no = btn.querySelector('.tk-no');
    if (no) no.textContent = String(i + 1);
    const one = view.firstChild;
    const over = one.scrollWidth - view.clientWidth + 12;
    let wait = 3500;
    if (over > 0) {
      // 長い文は、少し止めてから最後まで横に流し、また少し止める（読むための動きなので、端末の「動きを減らす」がオンでも流す）
      const dur = over / TK_SPEED;
      setTimeout(() => { one.style.setProperty('transition', `transform ${dur}s linear`, 'important'); one.style.transform = `translateX(${-over}px)`; }, 1200);
      wait = 1200 + dur * 1000 + 1500;
    }
    if (items.length > 1 || over > 0) {
      rotTimer = setTimeout(() => {
        one.classList.add('out');
        rotTimer = setTimeout(() => { i = (i + 1) % items.length; show(); }, 260);
      }, wait);
    }
  };
  requestAnimationFrame(show);
}

/* ---------- 人気ランキング（お店ごと。先月1日〜今日の、このアプリでの注文数） ---------- */
const CROWN_NAME = ['', '金', '銀', '銅'];
/** { 弁当名: 順位(1〜3) }。同じ数は同じ順位（1位が2つあれば次は2位） */
function popularRanks(shopId) {
  const from = monthStart(todayKey(), -1), to = todayKey();
  const cnt = {};
  state.orders.forEach((o) => {
    if (o.isNone || o.shopId !== shopId || o.date < from || o.date > to) return;
    cnt[o.menu] = (cnt[o.menu] || 0) + 1;
  });
  const levels = [...new Set(Object.values(cnt))].sort((a, b) => b - a).slice(0, 3);
  const out = {};
  Object.keys(cnt).forEach((name) => { const i = levels.indexOf(cnt[name]); if (i >= 0) out[name] = i + 1; });
  return out;
}
/** お店の丸いアイコン（新しい形）：名前の頭文字と、名前から決まる色 */
function shopInitial(name) { return [...String(name || '').replace(/^[\s（(【「]+/, '')][0] || '?'; }
function shopHue(name) {
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

function crownHtml(rank) {
  if (!rank) return '';
  return `<span class="crown r${rank}" title="人気${rank}位" aria-label="人気${rank}位（${CROWN_NAME[rank]}）">${icon('crown')}</span>`;
}

function statusBadge(o) {
  if (!o) return '<span class="st-badge none">未注文</span>';
  if (o.isNone) return `<span class="st-badge no">${icon('x', 'sm')}注文なし</span>`;
  return `<span class="st-badge ok">${icon('check', 'sm')}注文済</span>`;
}

function whoLine() {
  const admin = isAdminDevice();
  if (!sel.memberId) {
    return `<button type="button" class="one-line" data-act="pickMember">${icon('users', 'sm')}<span class="txt"><b>注文する人を選んでください</b></span><span class="lnk call">選ぶ${icon('chevronRight', 'sm')}</span></button>`;
  }
  const m = member(sel.memberId);
  const isMe = sel.memberId === state.me;
  if (res.on && orderMode() === 'slide') {
    // 予約中：名前の行が黄色い「予約モード」の行になる（帯の代わり）
    return `<div class="one-line res-who"><span class="rt">${icon('calendar', 'sm')}予約モード</span>${icon(isMe ? 'user' : 'users', 'sm')}
      <span class="txt"><b>${esc(shortName(m ? m.name : ''))}</b> さん</span>
      <button type="button" class="stop" data-act="stopRes">やめる</button></div>`;
  }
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
        ${o.receipt && o.receipt !== '移行' ? `<div class="rc-box"><div class="small" style="margin-top:6px">受付番号</div><div class="rc">${esc(o.receipt)}</div></div>` : ''}</div>
      <div class="row done-acts" style="margin-top:10px">
        ${canCancel ? `<button type="button" class="btn outline grow" data-act="cancelToday" data-id="${esc(o.id)}">${icon('x', 'sm')}取り消す</button>` : ''}
        <button type="button" class="btn outline grow" data-act="toSummary">${icon('clipboard', 'sm')}発注一覧</button></div>`;
  }
  h += canCancel
    ? '<p class="small muted center">変更したいときは、取り消してから注文し直してください。</p>'
    : `<p class="small muted center">${icon('lock', 'sm')} 今日の注文は締め切られています。</p>`;
  h += `<button type="button" class="btn em block res-btn" data-act="reserveFromCard">${icon('calendar', 'sm')}明日以降の予約はこちら</button>`;
  return h;
}

function form() {
  const t = todayKey();
  const tabs = visibleShops().map((s, i) => {
    const hol = !res.on && isShopHoliday(s.id, t);
    return `<button type="button" class="shop-tab ${s.id === sel.shopId ? 'sel' : ''} ${hol ? 'off' : ''}" style="--i:${i}" data-act="${hol ? 'holShop' : 'shop'}" data-id="${esc(s.id)}" ${hol ? 'aria-disabled="true"' : ''}>${esc(s.name)}${hol ? '<small>休</small>' : ''}</button>`;
  }).join('');
  let body;
  if (!visibleShops().length) body = '<div class="empty">お店が登録されていません</div>';
  else if (!sel.shopId) body = `<div class="empty">${icon('store')}上のタブからお店を選んでください</div>`;
  else {
    const list = menusOf(sel.shopId);
    const rank = popularRanks(sel.shopId);
    body = list.length ? `<div class="menu-grid">${list.map((m, i) => `<button type="button" class="tile menu ${m.id === sel.menuId ? 'sel' : ''}" style="--i:${i}" data-act="menu" data-id="${esc(m.id)}">
        ${m.id === sel.menuId ? `<span class="chk">${icon('check', 'sm')}</span>` : ''}${crownHtml(rank[m.name])}<span>${esc(m.name)}</span><span class="price">${yen(m.price)}</span></button>`).join('')}</div>`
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
      <div class="sum"><button type="button" class="date-chip-btn ${res.on ? 'on' : ''}" data-act="dates">${icon('calendar', 'sm')}${dateText}${icon('chevronDown', 'sm')}</button>${summary}</div>
      <div class="row">
        <button type="button" class="btn ghost" data-act="noOrder" ${b.none.reason ? 'style="opacity:.55"' : ''}>${icon('ban', 'sm')}不要</button>
        <button type="button" class="btn xl grow ${ready ? 'ok' : 'muted-state'}" data-act="submit">${icon(b.main.icon || 'send', 'lg')}${esc(b.main.text)}</button>
      </div></div>`;
}

/* ---------- 横スライド式（① お店 → ② お弁当 → ③ 確認。左右にスワイプでも移動） ---------- */

let slideFrom = null;          // 前回描いたときの段（段が変わったときだけ横に滑らせる）
const slideScroll = {};        // 段ごとのスクロール位置（データ更新で描き直しても戻らないように）

function canGo(n) { return n === 1 || (n === 2 && !!shop(sel.shopId)) || (n === 3 && !!shop(sel.shopId) && !!menu(sel.menuId)); }

function dateRowHtml() {
  const t = todayKey();
  if (!res.on) return `<div class="cf-row"><span class="k">${icon('calendar', 'sm')}日付</span><span class="v"><b>今日 ${fmtFull(t)}</b></span></div>`;
  const dates = res.dates;
  const val = dates.length ? `<b>予約 ${dates.length}日分</b><span class="small">${dates.map(fmtMD).join('・')}</span>` : '<b class="need">予約する日を選んでください</b>';
  return `<button type="button" class="cf-row date res" data-act="dates"><span class="k">${icon('calendar', 'sm')}予約日</span><span class="v">${val}</span>
    <span class="lnk">日付を変える${icon('chevronRight', 'sm')}</span></button>`;
}

/** 予約できる（予約ボタンを出す）か */
function canReserve() { return true; } // 予約はいつでも使える（「予約注文モード」の設定は無くした）

/** 予約を始める（お店の画面の「予約はこちら」・注文済みカードの「予約」）。お店から選び直す */
function startReserve() {
  formForced = true;
  res.on = true; res.dates = []; res.opts = {}; res.tpl = null;
  sel.shopId = ''; sel.menuId = ''; sel.noFried = false; sel.riceChange = false; sel.step = 1; sel.optPane = false;
  fx.shopIn = 'now';
  render();
}
function stopReserve() {
  res.on = false; res.dates = []; res.opts = {}; res.tpl = null; formForced = false;
  sel.shopId = ''; sel.menuId = ''; sel.noFried = false; sel.riceChange = false; sel.step = 1; sel.optPane = false;
  fx.shopIn = 'now';
  render();
}

/** 確認画面へ進む。予約でまだ日付が無ければ、そのままカレンダーを出す */
function goConfirm() {
  // 予約で日付がまだ：今の画面のまま、カレンダーを下から出す。決定したら確認画面へスライド（動きを1つずつ）
  if (res.on && !res.dates.length) { datesSheet(null, true); return; }
  sel.optPane = false; sel.step = 3;
  render();
}

function slideForm() {
  const t = todayKey();
  const s = shop(sel.shopId), m = menu(sel.menuId);
  if (!canGo(sel.step)) sel.step = s ? 2 : 1;
  const labels = ['お店', 'お弁当', '確認'];
  const bar = `<div class="steps">${labels.map((l, i) => {
    const n = i + 1;
    const cls = sel.step === n ? 'on' : sel.step > n ? 'done' : canGo(n) ? 'can' : '';
    // ② は、オプションの画面にいる間「オプション」に切り替わる（文字がくるっと回る。afterSlide で動かす）
    const label = n === 2 ? `<span class="roll-w"><span class="roll ${rollFrom ? 'alt' : ''}"><b>お弁当</b><b>オプション</b></span></span>` : l;
    return `<button type="button" class="step ${cls}" data-act="slideGo" data-n="${n}"><span class="no">${sel.step > n ? icon('check', 'sm') : n}</span>${label}</button>`;
  }).join('')}</div>`;

  // ① お店
  const shops = visibleShops();
  const quick = quickHtml();
  const p1 = `<section class="sl-pane"><div class="sl-scroll">${quick}<div class="shop-frame"><svg class="sf-line" aria-hidden="true"></svg><div class="shop-hl sticky-in"><span class="pill-hl">${icon('store', 'sm')}${res.on ? '予約するお店を選んでください' : 'まずはお店を選んでください'}</span></div><div class="shop-grid">${quickPickHtml()}${shops.map((x, i) => {
    const hol = !res.on && isShopHoliday(x.id, t);
    return `<button type="button" class="shop-pick ${x.id === sel.shopId ? 'sel' : ''} ${hol ? 'off' : ''}" style="--i:${i}" data-act="${hol ? 'holShop' : 'slideShop'}" data-id="${esc(x.id)}" ${hol ? 'aria-disabled="true"' : ''}>
      <span class="sh-ic" style="--h:${shopHue(x.name)}" aria-hidden="true">${esc(shopInitial(x.name))}</span><span class="nm">${esc(x.name)}</span><span class="sub">${hol ? '本日休業' : menusOf(x.id).length + '品'}</span></button>`;
  }).join('') || '<div class="empty">お店が登録されていません</div>'}</div></div></div>
    <div class="sl-foot home-foot">${res.on
    ? `<button type="button" class="btn ghost no-sm" data-act="noOrder">${icon('ban', 'sm')}予約する日は不要</button><button type="button" class="btn ghost grow" data-act="stopRes">${icon('x', 'sm')}予約をやめる</button>`
    : `<button type="button" class="btn ghost no-sm" data-act="noOrder">${icon('ban', 'sm')}今日は注文しない</button>${canReserve() ? `<button type="button" class="btn em grow res-btn" data-act="startRes">${icon('calendar', 'sm')}明日以降の予約はこちら</button>` : ''}`}</div></section>`;

  // ② お弁当
  let p2 = '<section class="sl-pane"></section>';
  if (s) {
    const list = menusOf(s.id);
    const rank = popularRanks(s.id);
    p2 = `<section class="sl-pane"><div class="sl-head"><button type="button" class="btn sm outline" data-act="slideGo" data-n="1">${icon('chevronLeft', 'sm')}お店</button><b>${esc(s.name)}</b>
        ${Object.keys(rank).length ? `<span class="rank-note">${crownHtml(1)}先月からの人気順</span>` : ''}</div>
      <div class="sl-scroll"><div class="menu-grid">${list.map((x, i) => `<button type="button" class="tile menu ${x.id === sel.menuId ? 'sel' : ''}" style="--i:${i}" data-act="slideMenu" data-id="${esc(x.id)}">
        ${x.id === sel.menuId ? `<span class="chk">${icon('check', 'sm')}</span>` : ''}${crownHtml(rank[x.name])}${hasOptFor(x) ? '<span class="opt-badge">オプションあり</span>' : ''}<span>${esc(x.name)}</span><span class="price">${yen(x.price)}</span></button>`).join('') || '<div class="empty">メニューが登録されていません</div>'}</div></div>
      ${m ? `<div class="sl-foot"><button type="button" class="btn outline block" data-act="slideGo" data-n="3">確認へ進む${icon('chevronRight', 'sm')}</button></div>` : '<p class="sl-hint">お弁当をタップすると確認に進みます</p>'}</section>`;
  }

  // ②' オプション（オプションのあるお弁当を選んだときだけ。② お弁当の中で横に進む）
  let p2o = '<section class="sl-pane"></section>';
  const ol = s && m ? optList() : [];
  if (ol.length) {
    const multi = ol.length > 1;
    const anyOn = ol.some((o) => optOn(o.key));
    p2o = `<section class="sl-pane opt-pane"><div class="sl-head"><button type="button" class="btn sm outline" data-act="optBack">${icon('chevronLeft', 'sm')}お弁当</button><b>${esc(m.name)}</b></div>
      <div class="sl-scroll"><p class="opt-lead">${multi ? '必要なものをタップして選んでください（複数可）' : `どちらかを押すと${res.on && !res.dates.length ? '日付を選ぶ画面' : '確認画面'}に進みます`}</p>
        ${res.on ? `<div class="res-note">${icon('calendar', 'sm')}<span>選んだオプションは、${res.dates.length ? `予約する${res.dates.length}日すべて` : 'このあと選ぶ予約の日すべて'}に付きます</span></div>` : ''}
        <div class="menu-grid opt-grid">
          <button type="button" class="tile opt-none" style="--i:0" data-act="optNone">${icon('ban', 'sm')}<span>オプションなし</span><small>そのまま進む</small></button>
          ${ol.map((o, i) => `<button type="button" class="tile opt ${multi && anyOn && optOn(o.key) ? 'sel' : ''}" style="--i:${i + 1}" data-act="${multi ? 'optT' : 'optOne'}" data-k="${o.key}">
            <span class="chk">${icon('check', 'sm')}</span>${icon(o.ic, 'sm')}<span>${esc(o.label)}</span><small>${esc(o.sub)}</small></button>`).join('')}
        </div></div>
      ${multi ? `<div class="sl-foot opt-foot ${anyOn ? 'ready' : ''}"><button type="button" class="btn xl block primary go-conf" data-act="optGo">${res.on && !res.dates.length ? '日付を選ぶ' : '確認へ'}${icon('chevronRight', 'lg')}</button></div>` : ''}</section>`;
  }

  // ③ 確認（日付＝予約もここで選ぶ）
  let p3 = '<section class="sl-pane"></section>';
  if (s && m) {
    const o = buildOrder();
    const mem = member(sel.memberId);
    const dates = targetDates();
    void o;
    const b = buttonState();
    const ready = b.main.ok && !!sel.memberId;
    const n = Math.max(1, dates.length);
    const mainText = !sel.memberId ? '注文する人を選ぶ' : b.main.ok ? (res.on ? `予約する（${n}日分）` : '注文する') : b.main.text;
    p3 = `<section class="sl-pane"><div class="sl-head"><button type="button" class="btn sm outline nowrap" data-act="confBack">${icon('chevronLeft', 'sm')}${optList().length ? 'オプション' : 'お弁当'}</button><b>内容の確認</b>
        <span class="total-tag" aria-label="合計金額"><span class="lb">合計</span>${yen(m.price * n)}${res.on && n > 1 ? `<small>（${n}日分）</small>` : ''}</span></div>
      <div class="sl-scroll">
        <div class="big-total" aria-hidden="true"><span class="lb">合計${res.on && n > 1 ? `（${n}日分）` : ''}</span><b>${yen(m.price * n)}</b></div>
        <div class="cf-card">
          ${dateRowHtml()}
          ${nameRowHtml(mem)}
          <div class="cf-row"><span class="k">お店</span><span class="v"><b>${esc(s.name)}</b></span></div>
          <div class="cf-row"><span class="k">お弁当</span><span class="v"><b>${esc(m.name)}</b></span></div>
          ${optRowHtml()}
        </div>
      </div>
      <div class="sl-foot"><button type="button" class="btn xl block ${ready ? 'ok ripple' : 'muted-state'}" data-act="slideSend">${icon(!sel.memberId ? 'users' : (b.main.icon || 'send'), 'lg')}${esc(mainText)}</button></div></section>`;
  }

  if (sel.optPane && (sel.step !== 2 || !ol.length)) sel.optPane = false;
  const from = slideFrom !== null && slideFrom >= 0 && slideFrom <= 3 && !(slideFrom === 2 && !ol.length) ? slideFrom : paneIdx();
  return bar + `<div class="sl-vp"><div class="sl-track" data-step="${sel.step}" data-pane="${paneIdx()}" style="transform:translate3d(${-from * 25}%,0,0)">${p1}${p2}${p2o}${p3}</div></div>`;
}

/** 描いたあと：スクロール位置を戻し、段が変わっていれば横に滑らせる */
function afterSlide(body) {
  const track = body.querySelector('.sl-track');
  if (!track) { slideFrom = null; return; }
  const panes = track.querySelectorAll('.sl-pane');
  panes.forEach((p, i) => {
    const sc = p.querySelector('.sl-scroll');
    if (sc && slideScroll[i]) sc.scrollTop = slideScroll[i];
    if (sc) sc.addEventListener('scroll', () => { slideScroll[i] = sc.scrollTop; }, { passive: true });
    p.inert = i !== paneIdx();
  });
  const cur = paneIdx();
  const to = `translate3d(${-cur * 25}%,0,0)`;
  if (slideFrom !== null && slideFrom !== cur && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    void track.offsetWidth;
    track.classList.add('anim');
    track.style.transform = to;
  } else track.style.transform = to;
  slideFrom = cur;
  // ② の文字（お弁当 ⇔ オプション）を回す
  const roll = body.querySelector('.steps .roll');
  const alt = sel.step === 2 && sel.optPane;
  if (roll && rollFrom !== alt) { void roll.offsetWidth; roll.classList.add('anim'); }
  if (roll) roll.classList.toggle('alt', alt);
  rollFrom = alt;
  if (fx.optIn && cur === 2) fadeUpList(body.querySelector('.opt-pane .opt-grid'), true);
  fx.optIn = false;
}

/** いま見せる画面の番号（0:お店 1:お弁当 2:オプション 3:確認） */
function paneIdx() { return sel.step === 1 ? 0 : sel.step === 3 ? 3 : sel.optPane ? 2 : 1; }
let rollFrom = false;

function slideGo(n) {
  if (!canGo(n)) {
    if (n === 2) alertBox('先にお店を選んでください。');
    else if (n === 3) alertBox(shop(sel.shopId) ? 'お弁当を選んでください。' : '先にお店を選んでください。');
    return;
  }
  if (n === sel.step && !(n === 2 && sel.optPane)) return;
  if (n === 2 && (sel.step !== 2 || sel.optPane)) fx.stagger = true; // お店から進んだときも、確認やオプションから戻ったときも
  sel.optPane = false;
  if (n === 1 && sel.step > 1) fx.shopIn = 'late';
  sel.step = n;
  render();
}

/** お店を選ぶ（予約で選んだ日の中にそのお店の休業日があれば外す） */
function applyShop(id) {
  if (sel.shopId !== id) {
    sel.shopId = id; sel.menuId = ''; sel.noFried = false; sel.riceChange = false;
    Object.keys(res.opts).forEach((k) => { res.opts[k] = { noFried: false, riceChange: false }; });
    res.tpl = null;
    delete slideScroll[1];
  }
  if (res.on) {
    const hol = res.dates.filter((k) => isShopHoliday(id, k));
    if (hol.length) {
      res.dates = res.dates.filter((k) => !hol.includes(k));
      hol.forEach((k) => delete res.opts[k]);
      toast(`「${shop(id).name}」の休業日（${hol.map(fmtMD).join('、')}）を選択から外しました`);
    }
  }
}

function onSlideShop(id) {
  if (!res.on && isShopHoliday(id, todayKey())) { holidayShop(id); return; } // 今日休みのお店は選べない（予約は「明日以降の予約はこちら」から）
  applyShop(id);
  fx.pop = `.shop-pick[data-id="${id}"]`;
  slideGo(2);
}

function onSlideMenu(id) {
  sel.menuId = id;
  clearOpts();
  fx.pop = `.tile.menu[data-id="${id}"]`;
  if (optList().length) { sel.step = 2; sel.optPane = true; fx.optIn = true; render(); } // オプションを選ぶ画面へ
  else goConfirm();
}

/* ---------- オプション（揚げ物抜き・ご飯の変更） ---------- */
/** 今のお店・お弁当・日付で選べるオプション */
function optList() {
  const s = shop(sel.shopId), m = menu(sel.menuId);
  return s && m ? optListFor(s, m) : [];
}
function optListFor(s, m) {
  const out = [];
  if (s.noFried) out.push({ key: 'noFried', label: '揚げ物抜き', sub: '揚げ物を抜きます', ic: 'noFry' });
  if (res.on) {
    // 予約：曜日で決まるので、日付を選ぶ前でも「○曜の分だけ」と出せる
    const rw = riceWeekdays(s, m);
    if (rw.name) out.push({ key: 'riceChange', label: `${rw.name}に変更`, sub: rw.days.length === 7 ? '予約した日すべて' : `${rw.days.map((w) => WEEK[w]).join('・')}曜の分だけ`, ic: 'rice', rice: rw.name, weekly: true });
  } else {
    const r = riceOption(s, m, todayKey());
    if (r) out.push({ key: 'riceChange', label: `${r}に変更`, sub: r === '白ご飯' ? 'いつもは炊き込みご飯' : 'いつもは白ご飯', ic: 'rice', rice: r });
  }
  return out;
}
/** ご飯を変えられる曜日とその名前（これから2週間を調べる） */
function riceWeekdays(s, m) {
  const days = []; let name = '';
  for (let i = 1; i <= 14; i++) {
    const k = addDays(todayKey(), i);
    const r = riceOption(s, m, k);
    if (r) { name = name || r; const w = parseKey(k).getDay(); if (!days.includes(w)) days.push(w); }
  }
  return { name, days: days.sort() };
}
function hasOptFor(m) { const s = shop(sel.shopId); return !!s && optListFor(s, m).length > 0; }
function optOn(key) {
  if (!res.on) return !!sel[key];
  // 予約：選んだオプション（res.tpl）が、選んだ日すべてに付く
  return !!(res.tpl && (key === 'noFried' ? res.tpl.noFried : res.tpl.rice.length));
}
/** オプションを入れる／外す（予約のときは選んだ日すべてと、あとで選ぶ日にも） */
function setOpt(key, on) {
  sel[key] = on;
  if (!res.on) return;
  const s = shop(sel.shopId), m = menu(sel.menuId);
  res.dates.forEach((k) => {
    if (key === 'noFried' ? s.noFried : riceOption(s, m, k)) { res.opts[k] = res.opts[k] || {}; res.opts[k][key] = on; }
  });
  res.tpl = res.tpl || { noFried: false, rice: [] };
  if (key === 'noFried') res.tpl.noFried = on;
  else { const o = optList().find((x) => x.key === 'riceChange'); res.tpl.rice = on && o ? [o.rice] : []; }
}
function clearOpts() {
  sel.noFried = false; sel.riceChange = false;
  res.dates.forEach((k) => { res.opts[k] = { noFried: false, riceChange: false }; });
  res.tpl = null;
}

/** 確認画面の「オプション」の行（予約のときは、何日分に付いているか） */
function optRowHtml() {
  const s = shop(sel.shopId), m = menu(sel.menuId);
  if (!s || !m || !optList().length) return '';
  let tags = [];
  if (!res.on) tags = optList().filter((o) => sel[o.key]).map((o) => o.label);
  else {
    const tp = res.tpl || { noFried: false, rice: [] };
    if (tp.noFried && s.noFried) tags.push(`揚げ物抜き${res.dates.length ? `（${res.dates.length}日）` : ''}`);
    if (tp.rice.length) {
      const rd = res.dates.filter((k) => res.opts[k] && res.opts[k].riceChange);
      tags.push(rd.length ? `${tp.rice[0]}に変更（${rd.map(fmtMD).join('・')}）` : res.dates.length ? `!${tp.rice[0]}に変更（対象の日がありません）` : `${tp.rice[0]}に変更`);
    }
  }
  return `<button type="button" class="cf-row optrow" data-act="editOpt"><span class="k">オプション</span>
    <span class="v">${tags.length ? `<span class="otags">${tags.map((t) => t[0] === '!' ? `<span class="otag none">${esc(t.slice(1))}</span>` : `<span class="otag">${esc(t)}</span>`).join('')}</span>` : '<span class="muted">なし</span>'}</span>
    <span class="lnk">変える${icon('chevronRight', 'sm')}</span></button>`;
}

function onSlideSend() {
  if (!sel.memberId) { memberSheet(); return; }
  if (res.on && !res.dates.length) { datesSheet(); return; }
  if (checkReady()) sendOrder(buildOrder());
}

/* ---------- 前回の注文・よく頼むお弁当（お店の画面の上。押すと内容が入った状態で確認画面へ） ---------- */
let quickList = {};

/** その人の注文（注文なし・明日以降の予約を除く）から候補を作る。今日休みのお店・今は無いお弁当は出さない */
function quickCandidates() {
  const t = todayKey();
  const shops = visibleShops();
  const usable = (o, allowHol) => {
    const s = shops.find((x) => x.id === o.shopId);
    const hol = !!s && !res.on && isShopHoliday(s.id, t);
    if (!s || (hol && !allowHol)) return null;
    const m = menusOf(s.id).find((x) => x.name === o.menu);
    return m ? { s, m, hol } : null;
  };
  const mine = state.orders.filter((o) => o.memberId === sel.memberId && !o.isNone && o.date <= t)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  let last = null;
  if (mine.length) { const u = usable(mine[0], true); if (u) last = Object.assign({ o: mine[0] }, u); }
  const cnt = {};
  mine.forEach((o) => {
    const key = o.shopId + '|' + o.menu;
    if (!cnt[key]) cnt[key] = { n: 0, o }; // mine は新しい順なので、最初に見つかったものが最後に頼んだときの内容
    cnt[key].n++;
  });
  const rank = Object.values(cnt).sort((a, b) => b.n - a.n).slice(0, 3)
    .map((c) => { const u = usable(c.o); return u ? Object.assign({ n: c.n, o: c.o }, u) : null; })
    .filter(Boolean);
  return { last, rank };
}

/** 新しい形：前回の注文を、お店のボタンの1つ（一番左上）として出す。今日休みならグレーで押せない */
function quickPickHtml() {
  if (!sel.memberId) return '';
  const { last } = quickCandidates();
  if (!last) return '';
  quickList.last = last;
  if (!document.documentElement.classList.contains('ui-new')) return ''; // 今の形では出さない（上の「前回」のカードを使う）
  return `<button type="button" class="quick-pick ${last.hol ? 'off' : ''}" ${last.hol ? 'disabled' : 'data-act="quick" data-k="last"'}>
      <span class="sh-ic" aria-hidden="true">${icon('history')}</span><span class="nm"><small class="qp-lb">前回</small>${esc(last.m.name)}</span>
      <span class="sub">${last.hol ? '本日休業' : `${esc(last.s.name)}・${yen(last.m.price)}`}</span></button>
    <div class="qp-hint" aria-hidden="true">${last.hol
      ? '<span class="qp-t">前回のお店は、今日はお休みです</span>'
      : `<span class="qp-arr">${icon('chevronLeft')}${icon('chevronLeft')}</span><span class="qp-t">押すと、前回と同じ注文ができます</span>`}</div>`;
}

function quickHtml() {
  quickList = {};
  if (!sel.memberId) return '';
  const { last } = quickCandidates(); // 「よく頼む」は履歴の個人別に移した
  if (!last || last.hol) return ''; // 今の形：前回のお店が今日休みなら出さない（新しい形はお店のボタンの中でグレーで出す）
  let h = '<div class="quick">';
  if (last) {
    quickList.last = last;
    const opts = last.o.options.filter(Boolean);
    h += `<button type="button" class="quick-last" style="--i:0" data-act="quick" data-k="last">
      <span class="ql-lb">${icon('history', 'sm')}前回</span>
      <span class="ql-main"><b>${esc(last.m.name)}</b><small>${esc(last.s.name)}${opts.length ? '・' + esc(opts.join('・')) : ''}・${fmtMD(last.o.date)}</small></span>
      <span class="price">${yen(last.m.price)}</span><span class="ql-go">これにする${icon('chevronRight', 'sm')}</span></button>`;
  }
  return h + '</div>';
}

/** 候補の内容（お店・お弁当・オプション）を入れて、確認画面へ */
function onQuick(k) {
  const q = quickList[k];
  if (!q) return;
  applyShop(q.s.id);
  sel.menuId = q.m.id;
  const want = (o, date) => {
    const fry = q.s.noFried && q.o.options.includes('揚げ物抜き');
    const r = riceOption(q.s, q.m, date);
    return { noFried: fry, riceChange: !!r && q.o.options.includes(r) }; // 前回と同じご飯になるときだけ変更をON
  };
  if (res.on) {
    res.dates.forEach((d) => { res.opts[d] = want(q.o, d); });
    // まだ日付を選んでいないときは、あとで選んだ日にも同じオプションを入れる
    res.tpl = { noFried: q.s.noFried && q.o.options.includes('揚げ物抜き'), rice: q.o.options.filter((x) => x !== '揚げ物抜き') };
  }
  const w = want(q.o, todayKey());
  sel.noFried = w.noFried; sel.riceChange = w.riceChange;
  sel.step = 3;
  render();
}

/* 左右のスワイプで段を移動（画面の端からのスワイプは、スマホの「戻る」操作なので拾わない） */
let swipe = null;
function onTouchStart(e) {
  swipe = null;
  if (e.touches.length !== 1 || !e.target.closest('.sl-vp')) return;
  const x = e.touches[0].clientX;
  if (x < 24 || x > window.innerWidth - 24) return;
  swipe = { x, y: e.touches[0].clientY, t: Date.now() };
}
function onTouchEnd(e) {
  if (!swipe || e.changedTouches.length !== 1) { swipe = null; return; }
  const dx = e.changedTouches[0].clientX - swipe.x, dy = e.changedTouches[0].clientY - swipe.y;
  const quick = Date.now() - swipe.t < 700;
  swipe = null;
  if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  if (dx > 0) {
    if (sel.step === 3) confBack();
    else if (sel.step === 2 && sel.optPane) { sel.optPane = false; fx.stagger = true; render(); }
    else if (sel.step > 1) slideGo(sel.step - 1);
  } else if (dx < 0) {
    if (sel.step === 2 && sel.optPane) { sel.optPane = false; sel.step = 3; render(); } // オプション → 確認（今の選択のまま）
    else if (sel.step === 2 && menu(sel.menuId) && optList().length) { sel.optPane = true; fx.optIn = true; render(); } // お弁当 → オプション
    else if (sel.step < 3 && canGo(sel.step + 1)) slideGo(sel.step + 1);
  }
}

/** 確認画面から戻る：オプションのあるお弁当ならオプションの画面へ、ないならお弁当の画面へ */
function confBack() {
  if (optList().length) { sel.step = 2; sel.optPane = true; fx.optIn = true; render(); }
  else slideGo(2);
}

/** 注文の途中（お弁当・オプション・確認の画面）か。他の画面へ移るときの確認に使う */
export function orderInProgress() {
  // お店を一度でも選んだあと（確認まで行ってお店に戻った場合も）・予約の日付を選んだあと
  return orderMode() === 'slide' && !!el && !el.hidden && (!!sel.shopId || res.dates.length > 0) && !el.querySelector('.done-card');
}

/* ---------- 操作 ---------- */

function onClick(ev) {
  const a = ev.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const act = a.getAttribute('data-act');
  const id = a.getAttribute('data-id');
  if (act === 'notice') showNotices();
  else if (act === 'pickMember') memberSheet();
  else if (act === 'backToMe') { sel.memberId = state.me; resetForm(); fx.swap = true; render(); }
  else if (act === 'shop') selectShop(id);
  else if (act === 'holShop') holidayShop(id);
  else if (act === 'menu') {
    sel.menuId = sel.menuId === id ? '' : id; sel.riceChange = false;
    Object.keys(res.opts).forEach((k) => { res.opts[k].riceChange = false; });
    if (sel.menuId) fx.pop = `.tile.menu[data-id="${id}"]`;
    render();
  }
  else if (act === 'opt') { fx.pop = `[data-act="opt"][data-opt="${a.getAttribute('data-opt')}"] .sw, .opt-chip[data-opt="${a.getAttribute('data-opt')}"]`; toggleOpt(a.getAttribute('data-opt')); }
  else if (act === 'dates') datesSheet();
  else if (act === 'submit') onSubmit();
  else if (act === 'slideGo') slideGo(Number(a.getAttribute('data-n')));
  else if (act === 'slideShop') onSlideShop(id);
  else if (act === 'slideMenu') onSlideMenu(id);
  else if (act === 'slideSend') onSlideSend();
  else if (act === 'optNone') { clearOpts(); goConfirm(); }
  else if (act === 'optOne') { clearOpts(); setOpt(a.getAttribute('data-k'), true); a.classList.add('sel'); goConfirm(); }
  else if (act === 'startRes') startReserve();
  else if (act === 'stopRes') stopReserve();
  else if (act === 'optT') {
    // 画面は描き直さず、その場で色と「確認へ」だけ切り替える（「確認へ」は1つでも選ぶと下から出てくる）
    const k = a.getAttribute('data-k');
    setOpt(k, !optOn(k));
    a.classList.toggle('sel', optOn(k));
    if (optOn(k)) animate(a, 'pop');
    const foot = el.querySelector('.opt-foot');
    if (foot) foot.classList.toggle('ready', optList().some((o) => optOn(o.key)));
  }
  else if (act === 'optGo') { if (!optList().some((o) => optOn(o.key))) return; goConfirm(); }
  else if (act === 'optBack') { sel.optPane = false; fx.stagger = true; render(); }
  else if (act === 'editOpt') { sel.step = 2; sel.optPane = true; fx.optIn = true; render(); }
  else if (act === 'confBack') confBack();
  else if (act === 'quick') onQuick(a.getAttribute('data-k'));
  else if (act === 'noOrder') onNoOrder();
  else if (act === 'cancelToday') cancelToday(id);
  else if (act === 'toSummary') { if (goSummary) goSummary(); }
  else if (act === 'reserveFromCard') {
    if (orderMode() === 'slide') { startReserve(); toast('お店とお弁当を選ぶと、予約する日を選べます'); return; }
    formForced = true; res.on = true; res.dates = []; res.opts = {}; res.tpl = null;
    render(); datesSheet(); // 1画面は今までどおり
  }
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
    return `<button type="button" class="pick ${!o ? '' : o.isNone ? 'st-no' : 'st-ok'} ${m.id === sel.memberId ? 'sel' : ''}" data-act="pick" data-id="${esc(m.id)}">${esc(shortName(m.name))}${m.id === state.me ? '<span class="me">自分</span>' : ''}${st}</button>`;
  }).join('')}</div>`;
  openSheet({
    title: 'だれの注文？',
    html,
    onAction: (v, btn, h) => {
      if (v !== 'pick') return false;
      const id = btn.getAttribute('data-id');
      // 選んだお店・お弁当・日付はそのまま残す（管理者端末で、人を選ばずに進めて最後に選んでもやり直しにならないように）
      if (id !== sel.memberId) { sel.memberId = id; fx.swap = true; }
      h.close();
      render();
      return false;
    }
  });
}

/** 今日休みのお店を押したとき：選ばずに、短いお知らせと「予約はここから」の案内を出す。
 *  スライド式は「明日以降の予約はこちら」、1画面は日付のボタンの上に下向きの矢印が出て、ボタンが跳ねる（次に画面を押すまで） */
function holidayShop(id) {
  const s = shop(id);
  const target = el.querySelector('[data-act="startRes"]') || el.querySelector('[data-act="dates"]');
  toast(`今日は「${s ? s.name : ''}」はお休みです。予約は「${target && target.getAttribute('data-act') === 'dates' ? '日付' : '明日以降の予約はこちら'}」から`);
  if (target) pointHint(target);
}
function pointHint(btn) {
  clearHint();
  const r = btn.getBoundingClientRect();
  if (r.bottom > window.innerHeight || r.top < 0) btn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  btn.classList.add('hint-hop');
  const arrow = document.createElement('span');
  arrow.className = 'hint-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.innerHTML = icon('chevronDown') + icon('chevronDown');
  btn.appendChild(arrow);
  // 次に画面を押したら消す（今の押した操作では消さない）
  setTimeout(() => document.addEventListener('pointerdown', clearHint, { capture: true, once: true }), 0);
}
function clearHint() {
  document.querySelectorAll('.hint-hop').forEach((b) => b.classList.remove('hint-hop'));
  document.querySelectorAll('.hint-arrow').forEach((a) => a.remove());
}

function selectShop(id) {
  sel.shopId = sel.shopId === id ? '' : id;
  sel.menuId = ''; sel.noFried = false; sel.riceChange = false;
  if (sel.shopId) { fx.stagger = true; fx.pop = `.shop-tab[data-id="${id}"]`; }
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
function datesSheet(after, toConfirm) {
  const t = todayKey();
  const minM = monthStart(t, 0), maxM = monthStart(t, 1);
  let month = minM;
  if (res.dates.length && monthStart(res.dates[0], 0) > minM) month = monthStart(res.dates[0], 0);
  const was = { on: res.on, dates: res.dates.slice(), opts: JSON.parse(JSON.stringify(res.opts)) };
  const s = shop(sel.shopId), m = menu(sel.menuId);

  /** その日が予約できないわけ（できるなら ''） */
  const block = (k) => {
    if (k <= t) return 'past';
    if (isLocked(k)) return 'lock';
    if (sel.memberId && hasOrder(sel.memberId, k)) return 'done';
    if (state.settings.officeHolidays.includes(k)) return 'office';
    if (state.holidays[k]) return 'holiday';
    if (sel.shopId && isShopHoliday(sel.shopId, k)) return 'shop';
    return '';
  };
  const LABEL = { lock: '締', done: '済', office: '休', holiday: '祝', shop: '休業' };
  const riceOn = !!(res.tpl && res.tpl.rice.length) && s && m;

  const body = () => {
    const d0 = parseKey(month);
    const y = d0.getFullYear(), mo = d0.getMonth();
    const first = new Date(y, mo, 1).getDay(), last = new Date(y, mo + 1, 0).getDate();
    let h = `<div class="res-note">${icon('calendar', 'sm')}<span>同じお弁当なら、何日分でもまとめて予約できます。予約する日をタップしてください（もう一度タップで解除）</span></div>
      <div class="quick-days">
        <button type="button" class="qd" data-act="q" data-q="next">来週の平日</button>
        <button type="button" class="qd" data-act="q" data-q="month">今月の残りの平日</button>
        <button type="button" class="qd clear" data-act="q" data-q="clear">全部外す</button>
      </div>
      <div class="cal-nav">
        ${month > minM ? `<button type="button" class="icon-btn" data-act="m" data-d="-1" aria-label="前の月">${icon('chevronLeft')}</button>` : '<span class="spacer"></span>'}
        <b>${y}年 ${mo + 1}月</b>
        ${month < maxM ? `<button type="button" class="icon-btn" data-act="m" data-d="1" aria-label="次の月">${icon('chevronRight')}</button>` : '<span class="spacer"></span>'}
      </div><div class="cal">` + WEEK.map((w, i) => `<div class="h ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('');
    for (let i = 0; i < first; i++) h += '<div class="c blank"></div>';
    for (let d = 1; d <= last; d++) {
      const k = `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const why = block(k);
      const red = new Date(y, mo, d).getDay() === 0 || !!state.holidays[k];
      let cls = 'c' + (red ? ' red' : ''), mk = '', act = '';
      if (why) {
        cls += ' dim';
        if (why === 'lock') mk = `<span class="mk lock">${icon('lock', 'sm')}</span>`;
        else if (why === 'done') mk = '<span class="mk ok">済</span>';
        else if (why !== 'past') mk = `<span class="mk ng">${LABEL[why]}</span>`;
      } else {
        cls += ' btn-cell';
        act = `data-act="d" data-k="${k}"`;
        if (res.dates.includes(k)) { cls += ' sel'; mk = `<span class="mk sel">${icon('check', 'sm')}</span>`; }
        if (riceOn && riceOption(s, m, k)) cls += ' rice-day';
      }
      const title = state.holidays[k] ? ` title="${esc(state.holidays[k])}"` : '';
      h += `<button type="button" class="${cls}" ${act} ${act ? '' : 'disabled'}${title}><span class="d">${d}</span>${mk}</button>`;
    }
    h += '</div>';
    h += `<div class="cal-legend"><span><i class="lg-sel"></i>選んだ日</span><span><i class="lg-dim"></i>選べない日（祝・休・休業・済）</span>${riceOn ? `<span><i class="lg-rice"></i>${esc(res.tpl.rice[0])}になる日</span>` : ''}</div>`;
    h += res.dates.length
      ? `<div class="date-chips">${res.dates.map((k) => `<div class="date-chip"><div class="top"><span>${fmtMD(k)}</span><button type="button" class="rm" data-act="d" data-k="${k}" aria-label="外す">${icon('x')}</button></div></div>`).join('')}</div>`
      : '<p class="small muted center" style="margin-top:14px">予約する日をタップすると、ここに追加されます</p>';
    return h;
  };
  /** 日付を足す（オプションは、選んであるものを付ける） */
  const addDate = (k) => {
    if (res.dates.includes(k)) return;
    res.dates.push(k); res.dates.sort();
    const tp = res.tpl || (sel.noFried || sel.riceChange ? { noFried: sel.noFried, rice: sel.riceChange && s && m ? [riceOption(s, m, todayKey())].filter(Boolean) : [] } : null);
    const r = tp && s && m ? riceOption(s, m, k) : '';
    res.opts[k] = { noFried: !!(tp && tp.noFried && s && s.noFried), riceChange: !!(r && tp.rice.includes(r)) };
  };
  /** まとめて選ぶ（選べない日は自動で外す） */
  const quickPick = (q) => {
    if (q === 'clear') { res.dates = []; res.opts = {}; return 0; }
    const days = [];
    const t0 = parseKey(t);
    if (q === 'next') {
      const mon = new Date(t0); mon.setDate(t0.getDate() + ((8 - t0.getDay()) % 7 || 7));
      for (let i = 0; i < 5; i++) { const d = new Date(mon); d.setDate(mon.getDate() + i); days.push(d); }
    } else {
      for (let d = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + 1); d.getMonth() === t0.getMonth(); d.setDate(d.getDate() + 1)) {
        if (d.getDay() > 0 && d.getDay() < 6) days.push(new Date(d));
      }
    }
    let n = 0;
    days.forEach((d) => {
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (!block(k) && !res.dates.includes(k)) { addDate(k); n++; }
    });
    if (days.length) { const last = days[days.length - 1]; const lm = monthStart(`${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-01`, 0); if (lm >= minM && lm <= maxM) month = lm; }
    return n;
  };

  let decided = false;
  const h = openSheet({
    title: '予約する日',
    cls: 'fixed-h', // 日付を足していっても高さが変わらない＝カレンダーが動かない（続けて押しやすい）
    html: body(),
    actions: [orderMode() === 'slide' ? { label: '戻る', kind: 'ghost', value: 'back' } : { label: '今日の注文に戻す', kind: 'ghost', value: 'today' }, { label: '決定', kind: 'ok', value: 'ok' }],
    onAction: (v, btn) => {
      if (v === 'm') {
        const dd = Number(btn.getAttribute('data-d'));
        month = monthStart(month, dd);
        h.el.querySelector('.sheet-body').innerHTML = body();
        animate(h.el.querySelector('.cal'), dd > 0 ? 'slide-r' : 'slide-l');
        return false;
      }
      if (v === 'q') {
        const q = btn.getAttribute('data-q');
        const n = quickPick(q);
        h.el.querySelector('.sheet-body').innerHTML = body();
        if (q !== 'clear') toast(n ? `${n}日を選びました（選べない日は外しています）` : '新しく選べる日はありませんでした');
        return false;
      }
      if (v === 'd') {
        const k = btn.getAttribute('data-k');
        if (res.dates.includes(k)) { res.dates = res.dates.filter((x) => x !== k); delete res.opts[k]; }
        else addDate(k);
        const sb = h.el.querySelector('.sheet-body');
        const top = sb.scrollTop;
        sb.innerHTML = body();
        sb.scrollTop = top;
        animate(sb.querySelector(`.cal [data-k="${k}"] .mk`), 'pop'); // マスの中の印だけ弾ませる（マスごとだと端で切れるため）
        return false;
      }
      if (v === 'back') return true; // 閉じるだけ（選んだ日は元に戻る）
      if (v === 'today') { decided = true; if (orderMode() === 'slide') { stopReserve(); return true; } res.on = false; res.dates = []; res.opts = {}; formForced = false; render(); return true; }
      if (v === 'ok') {
        if (orderMode() === 'slide' && !res.dates.length) { toast('予約する日を選んでください', 'error'); return false; }
        decided = true; res.on = orderMode() === 'slide' ? true : res.dates.length > 0; if (!res.on) formForced = false;
        if (toConfirm) { setTimeout(() => { sel.optPane = false; sel.step = 3; render(); }, 260); return true; } // カレンダーが下がってから確認画面へ
        render();
        if (res.on && after) setTimeout(after, 260);
        return true;
      }
      return false;
    },
    onClose: () => {
      if (!decided) { res.on = was.on; res.dates = was.dates; res.opts = was.opts; render(); }
    }
  });
  res.on = true; // 開いている間は予約として扱う（日付の判定のため）
}

/** 確認画面の名前の行。代理のときは帯を出さず、この行に「代理」の札と登録する人を小さく出す */
function nameRowHtml(mem) {
  const proxy = !!mem && sel.memberId !== state.me;
  const opName = isAdminDevice() ? '管理者' : shortName((member(state.me) || {}).name || '');
  const v = mem
    ? `<b>${esc(shortName(mem.name))} さん${proxy ? '<span class="st-badge proxy">代理</span>' : ''}</b>${proxy ? `<small class="op">登録する人：${esc(opName)}</small>` : ''}`
    : '<b><span class="need">注文する人を選んでください</span></b>';
  if (isAdminDevice() || !mem) {
    return `<button type="button" class="cf-row pick ${proxy ? 'proxy' : ''}" data-act="pickMember"><span class="k">名前</span><span class="v">${v}</span><span class="lnk ${mem ? '' : 'call'}">${mem ? '変える' : '選ぶ'}${icon('chevronRight', 'sm')}</span></button>`;
  }
  return `<div class="cf-row ${proxy ? 'proxy' : ''}"><span class="k">名前</span><span class="v">${v}</span></div>`;
}

function proxyBanner() {
  if (!sel.memberId || sel.memberId === state.me) return '';
  const opName = isAdminDevice() ? '管理者' : shortName((member(state.me) || {}).name || '');
  const target = shortName((member(sel.memberId) || {}).name || '');
  return `<div class="banner warn">${icon('alert')}<span>代理操作です。あなた（${esc(opName)}）が ${esc(target)} さんの分を登録します。</span></div>`;
}

/** 注文できる状態か確かめ、できなければ理由を出して false */
function checkReady() {
  if (!sel.memberId) { memberSheet(); return false; }
  const b = buttonState();
  if (b.main.reason) { alertBox(b.main.reason); return false; }
  if (!sel.shopId || !sel.menuId) { alertBox('お店とお弁当を選んでください。'); return false; }
  return true;
}

/** 送る内容（日付ごとのオプション込み） */
function buildOrder() {
  const s = shop(sel.shopId), m = menu(sel.menuId), mem = member(sel.memberId);
  const items = targetDates().map((k) => {
    const o = res.on ? (res.opts[k] || {}) : sel;
    const options = [];
    if (o.noFried && s.noFried) options.push('揚げ物抜き');
    const r = o.riceChange ? riceOption(s, m, k) : '';
    if (r) options.push(r);
    return { date: k, noFried: options.includes('揚げ物抜き'), riceChange: !!r, label: menuLabel(m.name, options), options };
  });
  return { s, m, mem, items, total: items.length * m.price };
}

function confirmHtml(o) {
  const { s, m, mem, items, total } = o;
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
  return html;
}

function sendOrder(o) {
  send({ memberId: sel.memberId, operatorId: state.me, shopId: o.s.id, menuId: o.m.id, items: o.items.map((it) => ({ date: it.date, noFried: it.noFried, riceChange: it.riceChange })) }, o.items, o.s, o.m, o.mem);
}

function onSubmit() {
  if (!checkReady()) return;
  const o = buildOrder();
  openSheet({
    title: res.on ? '予約内容の確認' : '注文内容の確認',
    html: confirmHtml(o),
    actions: [{ label: 'キャンセル', kind: 'ghost', value: 'cancel' }, { label: '確定する', kind: 'ok', value: 'ok', icon: 'send' }],
    onAction: (v) => { if (v === 'ok') sendOrder(o); }
  });
}

function onNoOrder() {
  if (!sel.memberId) { memberSheet(); return; }
  if (res.on && !res.dates.length) { datesSheet(onNoOrder); return; }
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
    actions: [{ label: 'キャンセル', kind: 'ghost', value: 'cancel' }, { label: '確定する', kind: 'ok', value: 'ok' }],
    onAction: (v) => { if (v === 'ok') send({ memberId: sel.memberId, operatorId: state.me, shopId: '_NONE', menuId: '', items: dates.map((k) => ({ date: k })) }, null, null, null, mem); }
  });
}

/** 本当に終わったことを知らせる（もっちーの案内が、これを見て「できたよ」と言う） */
function tellResult(kind, memberId, reserve) {
  const m = member(memberId);
  document.dispatchEvent(new CustomEvent('order-result', { detail: { kind, reserve: !!reserve, proxy: memberId !== state.me, name: m ? shortName(m.name) : '' } }));
}

async function send(params, items, s, m, mem) {
  const r = await withBusy('送信中...', () => write('placeOrder', params, { label: '注文', onProgress: retryProgress }));
  if (r.err) {
    // 断られたときの最新の取り直しは api.write が行う（どの操作でも共通）
    await showError(r.err);
    render();
    return;
  }
  const d = r.data;
  const isNone = params.shopId === '_NONE';
  let html = `<div class="sheet-icon ok">${icon('checkCircle', 'xl').replace('class="ic', 'class="draw ic')}</div>
    <p class="center" style="font-weight:800;font-size:17px">${esc(d.message)}</p>
    <div class="receipt"><div class="lb">受付番号</div><div class="no">${receiptHtml(d.receipt)}</div></div>`;
  if (d.recovered) html += `<div class="banner blue">${icon('info')}<span>通信が途切れましたが、受け付けられていたことを確認しました。</span></div>`;
  html += `<div class="confirm-box"><dl><dt>名前</dt><dd>${esc(shortName(mem.name))} さん</dd>`;
  if (!isNone) html += `<dt>お店</dt><dd>${esc(s.name)}</dd><dt>内容</dt><dd>${items.map((it) => (items.length > 1 ? fmtMD(it.date) + ' ' : '') + esc(m.name) + optTags(it.options)).join('<br>')}</dd><dt>合計</dt><dd class="price">${yen(d.total)}</dd>`;
  else html += `<dt>日付</dt><dd>${params.items.map((it) => fmtMD(it.date)).join('、')}</dd>`;
  html += '</dl></div>';
  tellResult(isNone ? 'none' : res.on ? 'res' : 'order', params.memberId, res.on);
  openSheet({ title: '受け付けました', html, actions: [{ label: '閉じる', kind: 'primary', value: true }] });
  const keep = sel.memberId; // 注文した人のまま、注文済みカードを表示する
  resetForm();
  sel.memberId = keep;
  fx.cardIn = true;
  render();
}

async function cancelToday(orderId) {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) return;
  const isProxy = o.memberId !== state.me;
  const html = (isProxy ? `<div class="banner warn">${icon('alert')}<span>代理取消です。${esc(shortName(o.name))} さんの注文を取り消します。</span></div>` : '') +
    `<div class="confirm-box"><dl><dt>日付</dt><dd>${fmtMD(o.date)}</dd><dt>名前</dt><dd>${esc(o.name)}</dd>${o.isNone ? '<dt>内容</dt><dd>注文なし</dd>' : `<dt>お店</dt><dd>${esc(o.shopName)}</dd><dt>お弁当</dt><dd>${esc(o.menu)}${optTags(o.options)}</dd>`}</dl></div>`;
  if (!await confirmBox('', { title: '取消の確認', html, okLabel: '取り消す', danger: true })) return;
  const sc = el.querySelector('.order-scroll');
  if (sc) sc.classList.add('leaving-down'); // カードが下へ沈んで消える
  const r = await withBusy('取消中...', () => write('cancelOrder', { orderId, operatorId: state.me }, { label: '取消', onProgress: retryProgress }));
  if (r.err) { await showError(r.err); render(); return; }
  tellResult('cancel', o.memberId, false);
  toast(r.data.message, 'cancel');
  resetForm();
  fx.swap = true;
  render();
}
