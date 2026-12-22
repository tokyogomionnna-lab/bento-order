/**
 * pages/share.js — 共有（アプリのQRコード・URL・URLのコピー）
 */
import { esc } from '../util.js';
import { icon } from '../icons.js';
import { toast } from '../ui.js';

let el = null;

/** アプリのURL（index.html は付けない） */
export function appUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }

export const sharePage = {
  id: 'share',
  init(root) {
    el = root;
    el.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-act="copyUrl"]')) copyUrl(el);
    });
  },
  show() { render(); },
  refresh() {}
};

function render() { el.innerHTML = shareCardHtml(); }

/** アプリのQRコード・URL・コピーのカード（マイページでも使う） */
export function shareCardHtml() {
  let svg = '';
  try {
    const qr = window.qrcode(0, 'M');
    qr.addData(appUrl());
    qr.make();
    svg = qr.createSvgTag(5, 2);
  } catch (e) { svg = '<p class="faint">QRコードを作成できませんでした</p>'; }
  return `<div class="card share-card">
      <h3 class="card-title">${icon('qr')}アプリを共有</h3>
      <p class="center muted small">カメラで読み取ってアクセスできます</p>
      <div class="qr-box">${svg}</div>
      <div class="url-box"><span class="lb">アプリのURL</span><span class="url">${esc(appUrl())}</span></div>
      <button type="button" class="btn ok block" data-act="copyUrl">${icon('copy')}URLをコピー</button>
    </div>`;
}

export async function copyUrl(root) {
  const box = root || el;
  const text = appUrl();
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; }
  } catch (e) { ok = false; }
  if (!ok) {
    // 古い仕組みでもう一度試す
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    ta.remove();
  }
  if (ok) toast('URLをコピーしました', 'ok');
  else {
    toast('自動でコピーできませんでした。URLを長押ししてコピーしてください', 'error');
    const u = box && box.querySelector('.url');
    if (u) { const r = document.createRange(); r.selectNodeContents(u); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }
  }
}
