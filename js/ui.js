/**
 * ui.js — 通知・確認ダイアログ・処理中表示などの共通部品
 */
import { esc } from './util.js';
import { icon } from './icons.js';

const root = () => document.getElementById('overlayRoot');

/* ---------- 画面下の短い通知 ---------- */

const TOAST_MAX = 2; // 一度に出しておくお知らせは2つまで。それより多くなったら古いものから消す
function dropToast(t) {
  if (t.__gone) return;
  t.__gone = true;
  clearTimeout(t.__timer);
  t.classList.remove('show');
  setTimeout(() => t.remove(), 300);
}
export function toast(message, kind) {
  const area = document.getElementById('toastArea');
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || '');
  const ic = kind === 'error' ? 'alert' : kind === 'ok' ? 'checkCircle' : kind === 'cancel' ? 'xCircle' : 'info';
  el.innerHTML = icon(ic) + '<span>' + esc(message) + '</span>';
  area.appendChild(el);
  const live = [...area.children].filter((t) => !t.__gone);
  live.slice(0, Math.max(0, live.length - TOAST_MAX)).forEach(dropToast);
  requestAnimationFrame(() => el.classList.add('show'));
  el.__timer = setTimeout(() => dropToast(el), kind === 'error' ? 4500 : 2600);
}

/* ---------- ダイアログ（下からせり上がるシート） ---------- */

const stack = [];

/**
 * openSheet({ title, html, actions:[{label, kind, value}], dismissible, onAction(value, el), wide })
 * actions を押すと onAction が呼ばれる。onAction が false を返すと閉じない。
 * 中身の要素に data-act="名前" を付けると onAction(名前, 要素) で受け取れる。
 */
export function openSheet(opt) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-backdrop';
  const acts = (opt.actions || []).map((a, i) =>
    `<button type="button" class="btn ${a.kind || 'ghost'}" data-sheet-action="${i}" ${a.disabled ? 'disabled' : ''}>${a.icon ? icon(a.icon) : ''}<span>${esc(a.label)}</span></button>`).join('');
  wrap.innerHTML = `
    <div class="sheet ${opt.wide ? 'wide' : ''} ${opt.cls || ''}" role="dialog" aria-modal="true">
      ${opt.title ? `<div class="sheet-head"><h3>${opt.titleHtml || esc(opt.title)}</h3>${opt.dismissible === false ? '' : `<button type="button" class="icon-btn" data-sheet-close aria-label="閉じる">${icon('x')}</button>`}</div>` : ''}
      <div class="sheet-body">${opt.html || ''}</div>
      ${acts ? `<div class="sheet-actions ${(opt.actions || []).length > 2 ? 'stack' : ''}">${acts}</div>` : ''}
    </div>`;
  const handle = { el: wrap, close };
  function close(result) {
    if (wrap.classList.contains('closing')) return; // 2回閉じない（onClose も1回だけ）
    const i = stack.indexOf(handle);
    if (i >= 0) stack.splice(i, 1);
    wrap.classList.add('closing'); // 下へ沈んで閉じる
    wrap.classList.remove('show');
    setTimeout(() => wrap.remove(), 240);
    if (opt.onClose) opt.onClose(result);
  }
  wrap.addEventListener('click', (ev) => {
    // 閉じ始めたシートのボタンは受け付けない（「確定する」を素早く2回押しても1回分だけ）
    if (wrap.classList.contains('closing')) return;
    if (ev.target === wrap && opt.dismissible !== false) { close(null); return; }
    const closeBtn = ev.target.closest('[data-sheet-close]');
    if (closeBtn) { close(null); return; }
    const ab = ev.target.closest('[data-sheet-action]');
    if (ab && !ab.disabled) {
      const a = opt.actions[Number(ab.getAttribute('data-sheet-action'))];
      const r = opt.onAction ? opt.onAction(a.value, ab, handle) : undefined;
      if (r !== false) close(a.value);
      return;
    }
    const act = ev.target.closest('[data-act]');
    if (act && opt.onAction) opt.onAction(act.getAttribute('data-act'), act, handle);
  });
  root().appendChild(wrap);
  stack.push(handle);
  void wrap.offsetHeight; // 最初の位置を確定させてから動かす（でないと、下から出ずにパッと出ることがある）
  requestAnimationFrame(() => wrap.classList.add('show'));
  return handle;
}

export function closeAllSheets() {
  stack.slice().forEach((h) => h.close(null));
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) {
    const top = stack[stack.length - 1];
    if (!top.el.querySelector('[data-sheet-close]')) return;
    top.close(null);
  }
});

export function alertBox(message, opt) {
  const o = opt || {};
  return new Promise((resolve) => {
    openSheet({
      title: o.title || 'お知らせ',
      html: `${o.icon ? `<div class="sheet-icon ${o.iconKind || ''}">${icon(o.icon, 'xl')}</div>` : ''}<p class="pre">${esc(message)}</p>`,
      actions: [{ label: 'OK', kind: 'primary', value: true }],
      onClose: () => resolve()
    });
  });
}

export function confirmBox(message, opt) {
  const o = opt || {};
  return new Promise((resolve) => {
    let decided = false;
    openSheet({
      title: o.title || '確認',
      html: (o.html || '') + (message ? `<p class="pre">${esc(message)}</p>` : ''),
      actions: [
        { label: o.cancelLabel || 'キャンセル', kind: 'ghost', value: false },
        { label: o.okLabel || '実行する', kind: o.danger ? 'danger' : 'primary', value: true }
      ],
      onAction: (v) => { decided = true; resolve(!!v); },
      onClose: () => { if (!decided) resolve(false); }
    });
  });
}

/** PIN入力。入力された文字列か、キャンセルなら null */
export function promptPin(message) {
  return new Promise((resolve) => {
    let done = false;
    const h = openSheet({
      title: 'パスワード',
      html: `<div class="sheet-icon">${icon('lock', 'xl')}</div>
        <p class="center">${esc(message || 'パスワードを入力してください')}</p>
        <div class="pin-wrap">
          <input type="password" inputmode="numeric" autocomplete="off" class="pin-input" maxlength="8" aria-label="パスワード">
          <button type="button" class="icon-btn" data-act="toggle" aria-label="表示切替">${icon('eye')}</button>
        </div>`,
      actions: [{ label: 'キャンセル', kind: 'ghost', value: null }, { label: 'OK', kind: 'primary', value: 'ok' }],
      onAction: (v, el) => {
        const input = h.el.querySelector('.pin-input');
        if (v === 'toggle') {
          input.type = input.type === 'password' ? 'text' : 'password';
          el.innerHTML = icon(input.type === 'password' ? 'eye' : 'eyeOff');
          return false;
        }
        done = true;
        resolve(v === 'ok' ? input.value.trim() : null);
        return true;
      },
      onClose: () => { if (!done) resolve(null); }
    });
    const input = h.el.querySelector('.pin-input');
    setTimeout(() => input.focus(), 250);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { done = true; resolve(input.value.trim()); h.close('ok'); }
    });
  });
}

/* ---------- アニメーションの小さな道具 ---------- */

/** 要素に一度だけアニメーション用のクラスを付ける（終わったら外す） */
export function animate(el, cls) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth; // もう一度最初から動かすため
  el.classList.add(cls);
  el.addEventListener('animationend', function done(e) {
    if (e.target !== el) return;
    el.classList.remove(cls);
    el.removeEventListener('animationend', done);
  });
}

/** 受付番号を1文字ずつ出すための HTML */
export function receiptHtml(no) {
  return String(no || '').split('').map((c, i) => `<span class="ch" style="--i:${i}">${esc(c)}</span>`).join('');
}

/* ---------- 処理中の表示（画面全体を覆い、二重操作を防ぐ） ---------- */

let busyEl = null;
let busyCount = 0;

export function showBusy(text) {
  busyCount++;
  if (!busyEl) {
    busyEl = document.createElement('div');
    busyEl.className = 'busy';
    busyEl.innerHTML = '<div class="busy-box"><div class="spinner"></div><p class="busy-text"></p><p class="busy-sub"></p></div>';
    document.body.appendChild(busyEl);
  }
  busyEl.querySelector('.busy-text').textContent = text || '処理中...';
  busyEl.querySelector('.busy-sub').textContent = '';
  busyEl.classList.add('show');
}

export function updateBusy(sub) {
  if (busyEl) busyEl.querySelector('.busy-sub').textContent = sub || '';
}

export function hideBusy() {
  busyCount = Math.max(0, busyCount - 1);
  if (busyCount === 0 && busyEl) busyEl.classList.remove('show');
}

export function isBusy() { return busyCount > 0; }

/**
 * 処理中表示を出して fn を実行し、表示を消してから { data } か { err } を返す。
 * （結果のダイアログは必ず処理中表示を消した後に出す。重なると操作できなくなるため）
 */
export async function withBusy(text, fn) {
  showBusy(text);
  try {
    return { data: await fn() };
  } catch (e) {
    return { err: e };
  } finally {
    hideBusy();
  }
}

/** 書き込み中の再送表示（api.write の onProgress に渡す） */
export function retryProgress(attempt) {
  updateBusy(`混み合っています。自動で再送しています（${attempt}回目）\nこのままお待ちください。`);
}

/** よくあるエラーの見せ方 */
export function showError(e) {
  const msg = (e && e.message) || 'エラーが発生しました。';
  const title = e && e.code === 'UNCERTAIN' ? '確認できませんでした' : 'できませんでした';
  return alertBox(msg, { title, icon: 'alert', iconKind: 'warn' });
}
