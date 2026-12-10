/**
 * app.js — 起動・画面の切り替え・定期的な更新確認
 */
import { NET, KEYS } from './config.js';
import {
  state, loadLocalState, onChange, member, setMe, isAdminDevice, cleanOldChecks, local
} from './store.js';
import { sync, resolvePending, login } from './api.js';
import { todayKey, esc, shortName } from './util.js';
import { icon } from './icons.js';
import { openSheet, alertBox, withBusy, promptPin, closeAllSheets } from './ui.js';
import { ensureAdmin } from './guard.js';
import { orderPage } from './pages/order.js';
import { summaryPage } from './pages/summary.js';
import { historyPage } from './pages/history.js';
import { adminPage } from './pages/admin.js';
import { helpPage } from './pages/help.js';

const FIT_PAGES = ['order', 'summary', 'history'];
const PAGES = { order: orderPage, summary: summaryPage, history: historyPage, admin: adminPage, help: helpPage };
let current = '';
let lastDay = todayKey();
let fullEl = null;           // 登録画面・メンテナンス画面
let autoLoggedOut = false;
let online = true;

/* ---------- ヘッダー・下部メニュー ---------- */

function renderHeader() {
  const who = isAdminDevice() ? '管理者' : (member(state.me) ? shortName(member(state.me).name) : '');
  document.getElementById('appHeader').innerHTML = `<div class="inner">
      <h1>${icon('bento', 'lg')}お弁当注文</h1>
      ${who ? `<span class="who"><span class="sync-dot ${online ? '' : 'off'}"></span>${icon(isAdminDevice() ? 'key' : 'user')}${esc(who)}</span>` : ''}
      <button type="button" class="icon-btn" data-nav="help" aria-label="使い方">${icon('help')}</button>
    </div>`;
  measureHeader();
}

function renderNav() {
  const items = [['order', 'bento', '注文'], ['summary', 'clipboard', '発注一覧'], ['history', 'wallet', '履歴'], ['qr', 'qr', '共有']];
  if (isAdminDevice()) items.push(['admin', 'sliders', '設定']);
  document.getElementById('bottomNav').innerHTML = '<div class="inner">' + items.map(([id, ic, label]) =>
    `<button type="button" data-nav="${id}" class="${current === id ? 'on' : ''}">${icon(ic)}<span>${label}</span></button>`).join('') + '</div>';
}

document.addEventListener('click', (ev) => {
  const a = ev.target.closest('[data-nav]');
  if (!a) return;
  const id = a.getAttribute('data-nav');
  if (id === 'qr') showQr();
  else showPage(id);
});

async function showPage(id) {
  if (!PAGES[id]) id = 'order';
  checkDay();
  if (current && current !== id && PAGES[current].hide) PAGES[current].hide();
  if (id === 'admin' && !isAdminDevice()) id = 'order';
  if (id === 'admin') {
    const ok = await PAGES.admin.show();
    if (ok === false) return;
  }
  current = id;
  document.body.classList.toggle('fit', FIT_PAGES.includes(id)); // 1画面に収める画面（ページ全体はスクロールしない）
  Object.keys(PAGES).forEach((k) => { document.getElementById('page-' + k).hidden = k !== id; });
  if (id !== 'admin') PAGES[id].show();
  renderNav();
  window.scrollTo(0, 0);
  sync().catch(() => {});
}

/* ---------- 登録・メンテナンス ---------- */

function setFull(html) {
  if (!html) { if (fullEl) { fullEl.remove(); fullEl = null; } return; }
  if (!fullEl) { fullEl = document.createElement('div'); fullEl.className = 'fullscreen'; document.body.appendChild(fullEl); }
  fullEl.innerHTML = html;
}

function needsRegistration() {
  if (!state.me) return true;
  if (state.me === 'ADMIN') return false;
  return !member(state.me);
}

function renderGate() {
  if (!state.snap) return;
  if (needsRegistration()) {
    const wasDeleted = state.me && state.me !== 'ADMIN';
    const tiles = state.members.filter((m) => !m.hidden).map((m) =>
      `<button type="button" class="tile" data-reg="${esc(m.id)}">${esc(shortName(m.name))}</button>`).join('');
    setFull(`<div class="box"><div class="big" style="color:var(--primary)">${icon('user', 'xl')}</div>
        <h2>利用者登録</h2>
        <p class="muted">${wasDeleted ? '登録されていた名前が見つかりません。もう一度選んでください。' : 'ご本人の名前をタップしてください。'}</p>
        <div class="reg-grid">${tiles || '<p class="faint">メンバーが登録されていません</p>'}</div>
        <button type="button" class="btn ghost" data-reg-admin>${icon('key')}管理者として登録</button></div>`);
    return;
  }
  if (state.settings.maintenance && !state.maintenanceBypass) {
    setFull(`<div class="box"><div class="big">${icon('tool', 'xl')}</div><h2>システムメンテナンス中</h2>
        <p class="muted">現在、設定変更やデータ更新を行っています。<br>しばらくお待ちください。</p>
        <button type="button" class="btn ghost" data-retry>${icon('refresh')}再読み込み</button>
        <button type="button" class="icon-btn corner-btn" data-bypass aria-label="管理者">${icon('lock')}</button></div>`);
    return;
  }
  setFull(null);
}

document.addEventListener('click', async (ev) => {
  const reg = ev.target.closest('[data-reg]');
  if (reg) {
    setMe(reg.getAttribute('data-reg'));
    setFull(null);
    showPage('order');
    return;
  }
  if (ev.target.closest('[data-reg-admin]')) {
    const pin = await promptPin('管理者パスワードを入力してください');
    if (pin === null) return;
    const r = await withBusy('確認中...', () => login(pin, true));
    if (r.err) { await alertBox(r.err.message, { title: 'できませんでした', icon: 'alert', iconKind: 'warn' }); return; }
    setMe('ADMIN');
    setFull(null);
    showPage('order');
    alertBox('この端末を管理者として登録しました。', { icon: 'checkCircle', iconKind: 'ok' });
    return;
  }
  if (ev.target.closest('[data-bypass]')) {
    if (await ensureAdmin('管理者パスワードを入力してください')) {
      state.maintenanceBypass = true;
      renderGate();
      alertBox('管理者モードで入室しました。');
    }
    return;
  }
  if (ev.target.closest('[data-retry]')) {
    withBusy('確認中...', () => sync(true));
  }
});

/* ---------- 共有（QRコード） ---------- */

function appUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }

function showQr() {
  let svg = '';
  try {
    const qr = window.qrcode(0, 'M');
    qr.addData(appUrl());
    qr.make();
    svg = qr.createSvgTag(5, 2);
  } catch (e) { svg = '<p class="faint">QRコードを作成できませんでした</p>'; }
  openSheet({
    title: 'アプリを共有',
    html: `<p class="center muted small">カメラで読み取ってアクセスできます</p><div class="qr-box">${svg}</div><p class="center small" style="word-break:break-all">${esc(appUrl())}</p>`,
    actions: [{ label: '閉じる', kind: 'primary', value: true }]
  });
}

/* ---------- 新しい版のお知らせ ---------- */

let versionShown = false;
function checkAppVersion() {
  if (!state.appVersion) return;
  const saved = local.load(KEYS.appVersion);
  if (!saved) { local.save(KEYS.appVersion, state.appVersion); return; }
  if (saved === state.appVersion || versionShown) return;
  versionShown = true;
  closeAllSheets();
  openSheet({
    title: 'アップデートのお知らせ',
    dismissible: false,
    html: `<div class="sheet-icon">${icon('refresh', 'xl')}</div><p class="center">アプリが新しくなりました。<br>ボタンを押して最新の画面を読み込みます。</p>`,
    actions: [{ label: '最新の画面にする', kind: 'primary', value: true }],
    onAction: () => {
      local.save(KEYS.appVersion, state.appVersion);
      location.replace(appUrl() + '?v=' + encodeURIComponent(state.appVersion));
    }
  });
}

/* ---------- 日付の切り替わり・定期確認 ---------- */

function checkDay() {
  const t = todayKey();
  if (t === lastDay) return false;
  lastDay = t;
  cleanOldChecks(t);
  orderPage.resetForNewDay();
  sync(true).catch(() => {});
  return true;
}

function refreshActive() {
  renderHeader();
  renderNav();
  renderGate();
  checkAppVersion();
  if (current && PAGES[current].refresh) PAGES[current].refresh();
}

async function poll() {
  if (document.visibilityState !== 'visible') return;
  try { await sync(); online = true; } catch (e) { online = false; }
  renderHeader();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (current === 'admin' && adminPage.autoLogout()) { autoLoggedOut = true; showPage('order'); }
    return;
  }
  if (checkDay() && current && current !== 'admin') PAGES[current].show();
  poll();
  if (autoLoggedOut) { autoLoggedOut = false; alertBox('安全のため、情報修正・システム設定から自動で抜けました。'); }
});
window.addEventListener('online', poll);

/* ヘッダーの高さを測って、1画面に収める画面の上端に使う（高さが変わるたびに測り直す） */
function measureHeader() {
  const h = document.getElementById('appHeader').offsetHeight;
  if (h) document.documentElement.style.setProperty('--hdr-h', h + 'px');
}
if (window.ResizeObserver) new ResizeObserver(measureHeader).observe(document.getElementById('appHeader'));
window.addEventListener('resize', measureHeader);
// 再読み込み時に前の画面のスクロール位置を戻さない
try { history.scrollRestoration = 'manual'; } catch (e) { /* 古いブラウザは無視 */ }

/* ---------- 起動 ---------- */

async function showPendingResults() {
  const results = await resolvePending();
  for (const r of results) {
    if (r.found) {
      await alertBox(`前回の操作（${r.item.label || '送信'}）は受け付けられていました。${r.data && r.data.receipt ? '\n受付番号：' + r.data.receipt : ''}`, { title: '受付の確認', icon: 'checkCircle', iconKind: 'ok' });
    } else {
      await alertBox(`前回の操作（${r.item.label || '送信'}）は通信が途切れたため受け付けられていませんでした。お手数ですが、もう一度お試しください。`, { title: '受付の確認', icon: 'alert', iconKind: 'warn' });
    }
  }
}

async function boot() {
  loadLocalState();
  cleanOldChecks(todayKey());
  Object.keys(PAGES).forEach((k) => PAGES[k].init(document.getElementById('page-' + k), { onReset: () => { renderGate(); refreshActive(); }, goSummary: () => showPage('summary') }));
  onChange(refreshActive);

  const bootEl = document.getElementById('boot');
  if (state.snap) {
    bootEl.remove();
    renderHeader();
    renderGate();
    showPage('order');
    sync().catch(() => { online = false; renderHeader(); });
  } else {
    renderHeader();
    try {
      await sync(true);
      bootEl.remove();
      renderGate();
      showPage('order');
    } catch (e) {
      bootEl.innerHTML = `<div class="empty">${icon('wifiOff')}データを読み込めませんでした。<br><span class="small">${esc(e.message || '')}</span></div>
        <button type="button" class="btn primary" onclick="location.reload()">${icon('refresh')}もう一度読み込む</button>`;
      return;
    }
  }
  checkAppVersion();
  setInterval(poll, NET.pollMs + Math.floor(Math.random() * 10000));
  showPendingResults().catch(() => {});
}

boot();

// ホーム画面に追加（インストール）できるようにする。登録に失敗してもアプリの動作には影響しない
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
